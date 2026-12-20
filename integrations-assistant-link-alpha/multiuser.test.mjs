import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomBytes} from 'node:crypto';
import {firebaseIdentity,inviteKey} from './identity.mjs';
import {createOAuth,CALLBACKS,RESOURCE,ALL_SCOPE,SCOPE} from './oauth.mjs';
import {createScopedReader,createScopedActions} from './scope-routing.mjs';
import {fixture,verifier} from './test-fixture.mjs';
import {createHandler} from './http.mjs';
import {createServer} from 'node:http';
import {Client,StreamableHTTPClientTransport} from '@modelcontextprotocol/client';
const now=Date.parse('2026-12-20T05:30:00Z'),uidA='invited-a',uidB='invited-b',uidC='invited-read',owner='original-owner';
const email=uid=>uid+'@example.invalid',word=()=>randomBytes(32).toString('base64url');
const encode=v=>typeof v==='string'?{stringValue:v}:typeof v==='boolean'?{booleanValue:v}:typeof v==='number'?{integerValue:String(v)}:Array.isArray(v)?{arrayValue:{values:v.map(encode)}}:{mapValue:{fields:Object.fromEntries(Object.entries(v).map(([k,x])=>[k,encode(x)]))}};
async function setup(){
 const f=fixture(),store=f.store,disabled=new Set(),changed=new Set(),patches=[],reads=[];
 let clock=now;
 const auth={async verifyIdToken(uid,checkRevoked){assert.equal(checkRevoked,true);return {uid,email:email(uid),email_verified:true,auth_time:Math.floor(clock/1000),firebase:{sign_in_provider:'google.com',...(uid==='tenant'?{tenant:'example'}:{})}}},async getUser(uid){return {email:changed.has(uid)?'changed@example.invalid':email(uid),emailVerified:true,disabled:disabled.has(uid),tokensValidAfterTime:new Date(now-1000).toISOString()}}};
 const identity=firebaseIdentity(auth,email(owner),owner,()=>clock,{readInvite:k=>store.read(k)});
 const oauth=createOAuth({key:word(),store,identity,clock:()=>clock});
 async function invite(uid,mode='confirmed',expiresAt=now+86400000){
  const k=inviteKey(uid),old=await store.read(k),entry={version:1,uid,email:email(uid),active:true,enrollment:word(),mode,expiresAt};
  assert.equal(await store.write(k,entry,old?.generation||0),true);return entry;
 }
 async function revoke(uid){const k=inviteKey(uid),old=await store.read(k);assert.equal(await store.write(k,{version:1,active:false},old.generation),true)}
 async function connect(uid,provider='chatgpt',zone='America/Denver',writes=true){const who=await identity.verify(uid);assert.ok(who);const client_id=oauth.register({redirect_uris:[CALLBACKS[provider]],token_endpoint_auth_method:'none'}).client_id;
  const request=new URLSearchParams(new URL(oauth.authorize({client_id,response_type:'code',redirect_uri:CALLBACKS[provider],code_challenge_method:'S256',code_challenge:createHash('sha256').update(verifier).digest('base64url'),state:'state',resource:RESOURCE,scope:ALL_SCOPE})).hash.slice(1)).get('request');
  const result=await oauth.decide(request,who,true,['life','nutrition','fitness'],3,writes,1,writes,writes,1,writes,writes,writes,1,zone);
  const tokens=await oauth.token({grant_type:'authorization_code',client_id,code:new URL(result.redirect).searchParams.get('code'),redirect_uri:CALLBACKS[provider],resource:RESOURCE,code_verifier:verifier});
  return {...tokens,client_id};
 }
 const options={store,clock:()=>clock,getToken:async()=> 'mock',fetchImpl:async(url,opt)=>{
  const uid=/\/users\/([^/]+)\/planner\/main$/.exec(url.pathname)?.[1];assert.ok([owner,uidA,uidB,uidC].includes(uid));const path=url.pathname.slice(4),updateTime='2026-12-19T18:00:00Z';
  if(opt.method==='GET'){reads.push(uid);const data={todoItems:{t:{id:'t',type:'task',title:'Only '+uid,date:'2026-12-19',listId:'builtin-todos'}},todoCompletions:{},habitMissed:{},recurringCompletionDays:{},groceries:[]};return Response.json({name:path,updateTime,fields:{data:encode(data)}})}
  assert.equal(opt.method,'PATCH');assert.equal(JSON.parse(opt.body).name,path);assert.equal(url.searchParams.get('currentDocument.updateTime'),updateTime);patches.push({uid,mask:url.searchParams.getAll('updateMask.fieldPaths')});return Response.json({name:path,updateTime})
 }};
 const reader=createScopedReader(options),actions=createScopedActions(options);
 return {invite,revoke,connect,oauth,identity,store,reader,actions,disabled,changed,patches,reads,advance:ms=>clock+=ms};
}
test('invitation policy denies unknown, tenant, wrong email, disabled and expired accounts; owner is still pinned',async()=>{
 const s=await setup();assert.equal(await s.identity.verify(uidA),null);assert.equal((await s.identity.verify(owner)).accountMode,'owner');assert.equal(await s.identity.active(owner,now/1000),true);
 const a=await s.invite(uidA);assert.equal((await s.identity.verify(uidA)).enrollment,a.enrollment);assert.equal(await s.identity.active(uidA,now/1000,a.enrollment,'confirmed'),true);assert.equal(await s.identity.active(uidA,now/1000),false);
 s.changed.add(uidA);assert.equal(await s.identity.verify(uidA),null);assert.equal(await s.identity.active(uidA,now/1000,a.enrollment,'confirmed'),false);s.changed.clear();s.disabled.add(uidA);assert.equal(await s.identity.verify(uidA),null);
 await s.invite(uidB,'confirmed',now);assert.equal(await s.identity.verify(uidB),null);await s.invite('tenant');assert.equal(await s.identity.verify('tenant'),null);
});
test('two invited accounts use isolated actual MCP reads and scoped confirmed writes; cross-account review fails',async()=>{
 const s=await setup();await s.invite(uidA);await s.invite(uidB);
 const a=await s.connect(uidA,'chatgpt','America/New_York'),b=await s.connect(uidB,'claude','America/Denver');
 const aGrant=()=>s.oauth.access(a.access_token),bGrant=()=>s.oauth.access(b.access_token);
 const handler=createHandler({oauth:s.oauth,identity:s.identity,reader:s.reader,actions:s.actions});const server=createServer(async(req,res)=>{const chunks=[];for await(const c of req)chunks.push(c);req.rawBody=Buffer.concat(chunks);await handler(req,res)});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base='http://127.0.0.1:'+server.address().port;
 const clients=[];
 try{
  for(const token of [a.access_token,b.access_token]){const client=new Client({name:'isolation-test',version:'1'},{versionNegotiation:{mode:'auto'}});clients.push(client);await client.connect(new StreamableHTTPClientTransport(new URL(base+'/mcp'),{requestInit:{headers:{authorization:'Bearer '+token}}}))}
  for(const [i,uid,date] of [[0,uidA,'2026-12-20'],[1,uidB,'2026-12-19']]){
   const r=await clients[i].callTool({name:'basecamp_read_day',arguments:{category:'life'}});assert.equal(r.isError??false,false);assert.equal(r.structuredContent.date,date);assert.match(JSON.stringify(r.structuredContent),new RegExp('Only '+uid));assert.doesNotMatch(JSON.stringify(r.structuredContent),new RegExp('Only '+(i===0?uidB:uidA)));
   const status=await clients[i].callTool({name:'basecamp_link_status',arguments:{}});assert.equal(status.structuredContent.accountMode,'confirmed');assert.doesNotMatch(JSON.stringify(status.structuredContent),/invited-[ab]@|invited-[ab]"/);
  }
  const injected=await clients[0].callTool({name:'basecamp_read_day',arguments:{category:'life',uid:uidB}});assert.equal(injected.isError,true);
  const command={type:'add_task',title:'Disposable multiuser test',date:'2026-12-20'};
  const preview=await s.actions.preview(await aGrant(),command,aGrant);assert.equal(s.patches.length,0);
  const confirmation={reviewId:preview.reviewId,command:preview.command,confirmed:true};
  await assert.rejects(s.actions.confirm(await bGrant(),confirmation,bGrant));assert.equal(s.patches.length,0);
  assert.equal((await s.actions.confirm(await aGrant(),confirmation,aGrant)).state,'saved');
  const previewB=await s.actions.preview(await bGrant(),command,bGrant);assert.equal((await s.actions.confirm(await bGrant(),{reviewId:previewB.reviewId,command:previewB.command,confirmed:true},bGrant)).state,'saved');
  assert.deepEqual(s.patches.map(x=>x.uid),[uidA,uidB]);assert.ok(s.patches.every(x=>x.mask.length===2&&x.mask[0].startsWith('data.todoItems.')));
  assert.equal((await s.oauth.status(await s.identity.verify(uidA))).find(x=>x.provider==='claude').linked,false);
  const pending=await s.actions.preview(await aGrant(),{type:'add_task',title:'Revocation test',date:'2026-12-20'},aGrant);
  const old=await aGrant();await s.revoke(uidA);await assert.rejects(aGrant());await assert.rejects(s.actions.confirm(old,{reviewId:pending.reviewId,command:pending.command,confirmed:true},aGrant));assert.equal(s.patches.length,2);
  await s.invite(uidA);await assert.rejects(aGrant());await assert.rejects(s.oauth.token({grant_type:'refresh_token',client_id:a.client_id,refresh_token:a.refresh_token,resource:RESOURCE}));assert.equal((await bGrant()).uid,uidB);
  const fresh=await s.connect(uidA);assert.equal((await s.oauth.access(fresh.access_token)).uid,uidA);
 }finally{await Promise.all(clients.map(c=>c.close()));await new Promise(resolve=>server.close(resolve))}
});
test('read-only invitation cannot escalate or accept explicit write consent, expires fail closed',async()=>{
 const s=await setup();await s.invite(uidC,'read-only',now+60000);await assert.rejects(s.connect(uidC,'chatgpt','America/Denver',true));const link=await s.connect(uidC,'chatgpt','America/Denver',false);assert.equal(link.scope,SCOPE);
 const grant=await s.oauth.access(link.access_token);assert.equal(grant.status.writesEnabled,false);assert.equal(grant.status.accountMode,'read-only');assert.equal((await s.reader(grant,'life')).date,'2026-12-19');
 await assert.rejects(s.actions.preview(grant,{type:'add_task',title:'Denied',date:'2026-12-19'},()=>s.oauth.access(link.access_token)));assert.equal(s.patches.length,0);s.advance(60001);await assert.rejects(s.oauth.access(link.access_token));
});
