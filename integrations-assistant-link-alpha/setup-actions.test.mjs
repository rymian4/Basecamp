import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture,owner,other,verifier} from './test-fixture.mjs';
import {ALL_SCOPE,SCOPE,PROFILE_SCOPE,GOALS_SCOPE,CALLBACKS,RESOURCE} from './oauth.mjs';
import {createScopedActions,createScopedReader} from './scope-routing.mjs';
import {normalizeSetup} from './setup-actions.mjs';
const now=Date.parse('2026-12-19T19:00:00Z'),version='2026-12-19T18:00:00.123456Z';
const encode=v=>typeof v==='string'?{stringValue:v}:typeof v==='number'?Number.isInteger(v)?{integerValue:String(v)}:{doubleValue:v}:Array.isArray(v)?{arrayValue:{values:v.map(encode)}}:{mapValue:{fields:Object.fromEntries(Object.entries(v).map(([k,x])=>[k,encode(x)]))}};
const config=()=>({preferences:{basecampSetup:{version:1,choices:{focus:['fitness'],location:'gym',style:['strength'],equipment:['bodyweight'],duration:'45',fitnessNote:'NEVER_SHARE'}},basecampPrivateProfile:{ageYears:43,weightKg:70}},goals:{weeklyWorkouts:4,habitPercent:80,steps:8000,exerciseMinutes:30,sleepHours:7.5,calories:2300,weightLow:123},unrelated:'NEVER_SHARE'});
async function link(f,provider='chatgpt',who=owner,categories=['profile','goals'],profile=true,goals=true,scope=ALL_SCOPE){
 const s=f.start(provider,f.register(provider),{scope});
 const r=await f.oauth.decide(s.request,who,true,categories,3,false,undefined,false,false,undefined,false,false,false,undefined,'America/Denver',profile,goals,1);
 const tokens=await f.oauth.token({grant_type:'authorization_code',client_id:s.id,code:new URL(r.redirect).searchParams.get('code'),redirect_uri:CALLBACKS[provider],resource:RESOURCE,code_verifier:verifier});
 const recheck=()=>f.oauth.access(tokens.access_token);return {tokens,recheck,grant:await recheck()}
}
async function setup(){
 const f=fixture(),a=await link(f),b=await link(f,'claude',other),data={[owner.uid]:config(),[other.uid]:config()},reads=[],patches=[];
 const options={store:f.store,clock:()=>now,getToken:async()=> 'fixture-token',fetchImpl:async(url,opt)=>{
  const uid=/\/users\/([^/]+)\/planner\/main$/.exec(url.pathname)?.[1],name=url.pathname.slice(4);assert.ok(Object.hasOwn(data,uid));
  assert.equal(url.origin,'https://firestore.googleapis.com');assert.equal(opt.headers.Authorization,'Bearer fixture-token');
  if(opt.method==='GET'){reads.push({uid,mask:url.searchParams.getAll('mask.fieldPaths')});return Response.json({name,updateTime:version,fields:{data:encode(data[uid])}})}
  assert.equal(opt.method,'PATCH');assert.equal(url.searchParams.get('currentDocument.updateTime'),version);
  const body=JSON.parse(opt.body);assert.equal(body.name,name);
  patches.push({uid,mask:url.searchParams.getAll('updateMask.fieldPaths'),body});
  return Response.json({name,updateTime:version})
 }};
 return {f,a,b,data,reads,patches,actions:createScopedActions(options),reader:createScopedReader(options)}
}
test('new OAuth permissions independently opt in and legacy registrations cannot enable new writes',async()=>{
 const f=fixture(),legacy=await link(f,'chatgpt',owner,['profile','goals'],false,false,SCOPE);
 assert.deepEqual(legacy.grant.status.selectedCategories,['profile','goals']);assert.equal(legacy.grant.status.writesEnabled,false);
 const c=(await f.oauth.status(owner))[0];
 const req={provider:'chatgpt',categories:['profile','goals'],expectedRevision:c.permissionRevision,approved:true,consentVersion:3,writeProfile:true,setupConsentVersion:1};
 await assert.rejects(f.oauth.editPermissions(owner,req),e=>e.code==='write_reauthorization_required');
 for(const [categories,p,g,scope] of [[['life'],true,false,ALL_SCOPE],[['profile'],true,false,SCOPE],[['goals'],false,true,SCOPE],[['profile'],false,true,ALL_SCOPE]])await assert.rejects(link(f,'claude',owner,categories,p,g,scope));
 const a=await link(f,'chatgpt',owner,['profile'],true,false);
 assert.equal(a.tokens.scope,SCOPE+' '+PROFILE_SCOPE);assert.equal(a.grant.status.profileActions,true);assert.equal(a.grant.status.goalsActions,false);assert.equal(a.grant.status.workflowActions,false);
 const b=await link(f,'claude',owner,['goals'],false,true);assert.equal(b.tokens.scope,SCOPE+' '+GOALS_SCOPE);assert.equal(b.grant.status.goalsActions,true);
 const row=(await f.oauth.status(owner)).find(c=>c.provider==='chatgpt');
 await f.oauth.editPermissions(owner,{provider:'chatgpt',categories:['profile'],expectedRevision:row.permissionRevision,approved:true,consentVersion:3,writeProfile:false,setupConsentVersion:1});
 assert.equal((await a.recheck()).status.profileActions,false);assert.equal((await b.recheck()).status.goalsActions,true)
});
test('profile and goals read only allowlisted native values and masks; no private records or other account',async()=>{
 const s=await setup(),p=await s.reader(s.a.grant,'profile'),g=await s.reader(s.a.grant,'goals');
 assert.equal(p.preferences.duration,'45');assert.deepEqual(p.preferences.focus,['fitness']);assert.equal(g.goals.sleepHours.value,7.5);
 assert.doesNotMatch(JSON.stringify([p,g,s.reads]),/NEVER_SHARE|fitnessNote|basecampPrivateProfile|weightLow|calories|ageYears/);
 assert.equal(s.reads.length,2);assert.ok(s.reads[0].mask.every(k=>k.startsWith('data.preferences.basecampSetup.')));assert.ok(s.reads[1].mask.every(k=>k.startsWith('data.goals.')));
 await assert.rejects(s.reader({...s.a.grant,status:{...s.a.grant.status,selectedCategories:['goals']}},'profile'));
 assert.equal(s.reads.length,2);
 assert.equal((await s.reader(s.b.grant,'goals')).goals.steps.value,8000);assert.equal(s.reads.at(-1).uid,other.uid);
 assert.equal(s.patches.length,0)
});
test('confirmed profile and goal writes use exact native leaves, before and after and one-time review',async()=>{
 for(const [command,mask,old,next] of [[{type:'set_profile_preference',preference:'duration',value:'60'},'data.preferences.basecampSetup.choices.duration','45','60'],[{type:'set_profile_preference',preference:'style',value:['mobility','cardio']},'data.preferences.basecampSetup.choices.style',['strength'],['cardio','mobility']],[{type:'set_goal',goal:'sleepHours',value:8.5},'data.goals.sleepHours',7.5,8.5]]){
  const s=await setup(),r=await s.actions.preview(s.a.grant,command,s.a.recheck);
  assert.deepEqual(r.preview.previousValue,old);assert.deepEqual(r.preview.newValue,next);assert.equal(s.patches.length,0);
  assert.ok(s.reads[0].mask.includes(mask));assert.equal(s.reads[0].mask.length,command.type==='set_goal'?1:2);
  const args={reviewId:r.reviewId,command:r.command,confirmed:true};
  await assert.rejects(s.actions.confirm(s.b.grant,args,s.b.recheck),e=>e.code==='review_invalid_expired_or_used');
  await assert.rejects(s.actions.confirm(s.a.grant,{...args,confirmed:false},s.a.recheck));
  assert.equal((await s.actions.confirm(s.a.grant,args,s.a.recheck)).state,'saved');
  assert.deepEqual(s.patches[0].mask,[mask,'updatedAt']);assert.equal(s.patches[0].uid,owner.uid);assert.doesNotMatch(JSON.stringify(s.patches[0]),/NEVER_SHARE|weightLow|calories|basecampPrivateProfile/);
  await assert.rejects(s.actions.confirm(s.a.grant,args,s.a.recheck));assert.equal(s.patches.length,1)
 }
});
test('unsafe, unknown or injected settings, read-only, unconsented, stale and combined setup changes fail closed',async()=>{
 const s=await setup(),c={type:'set_goal',goal:'weeklyWorkouts',value:5};
 for(const bad of [{...c,goal:'calories'},{...c,goal:'weightLow'},{...c,value:8},{...c,value:'5'},{...c,uid:other.uid},{type:'set_profile_preference',preference:'fitnessNote',value:'note'},{type:'set_profile_preference',preference:'__proto__',value:'anything'},{type:'set_profile_preference',preference:'style',value:['strength','strength']},{type:'set_profile_preference',preference:'duration',value:'90'}])assert.throws(()=>normalizeSetup(bad));
 for(const g of [{...s.a.grant,goalsScope:false},{...s.a.grant,status:{...s.a.grant.status,goalsActions:false}},{...s.a.grant,status:{...s.a.grant.status,accountMode:'read-only'}}])await assert.rejects(s.actions.preview(g,c,s.a.recheck));
 await assert.rejects(s.actions.preview({...s.a.grant,status:{...s.a.grant.status,workflowActions:true}},{type:'workflow',commands:[c,{type:'set_profile_preference',preference:'duration',value:'60'}]},s.a.recheck));
 assert.equal(s.reads.length,0);
 const r=await s.actions.preview(s.a.grant,c,s.a.recheck);s.data[owner.uid].goals.weeklyWorkouts=3;
 await assert.rejects(s.actions.confirm(s.a.grant,{reviewId:r.reviewId,command:r.command,confirmed:true},s.a.recheck),e=>e.code==='planner_changed_review_again');
 delete s.data[owner.uid].preferences.basecampSetup;await assert.rejects(s.actions.preview(s.a.grant,{type:'set_profile_preference',preference:'duration',value:'60'},s.a.recheck),e=>e.code==='profile_setup_required');
 assert.equal(s.patches.length,0)
});
test('both MCP transports discover individually authorized profile/goal tools and review confirmed writes',async()=>{
 const {createServer}=await import('node:http'),{Client,StreamableHTTPClientTransport}=await import('@modelcontextprotocol/client'),{createHandler}=await import('./http.mjs');
 const s=await setup(),handler=createHandler({oauth:s.f.oauth,identity:s.f.identity,reader:s.reader,actions:s.actions});
 const server=createServer(async(req,res)=>{const chunks=[];for await(const c of req)chunks.push(c);req.rawBody=Buffer.concat(chunks);await handler(req,res)});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 try{
  for(const [who,mode] of [[s.a,'auto'],[s.b,'legacy']]){
   const client=new Client({name:'setup-fixture',version:'1.0.0'});
   try{
    await client.connect(new StreamableHTTPClientTransport(new URL(base+'/mcp'),{protocolVersion:mode==='legacy'?'2025-03-26':undefined,requestInit:{headers:{authorization:'Bearer '+who.tokens.access_token}}}));
    const names=(await client.listTools()).tools.map(t=>t.name);
    for(const n of ['basecamp_read_profile','basecamp_read_goals','basecamp_profile_preview_action','basecamp_profile_confirm_action','basecamp_goals_preview_action','basecamp_goals_confirm_action'])assert.ok(names.includes(n),n);
    assert.ok(!names.includes('basecamp_workflow_preview_action'));
    const p=await client.callTool({name:'basecamp_read_profile',arguments:{}});assert.equal(p.structuredContent.preferences.duration,'45');
    const r=await client.callTool({name:'basecamp_goals_preview_action',arguments:{command:{type:'set_goal',goal:'habitPercent',value:85}}});assert.equal(r.structuredContent.state,'review_required',JSON.stringify(r));
    const saved=await client.callTool({name:'basecamp_goals_confirm_action',arguments:{command:r.structuredContent.command,reviewId:r.structuredContent.reviewId,confirmed:true}});assert.equal(saved.structuredContent.state,'saved',JSON.stringify(saved));
   }finally{await client.close()}
  }
  assert.equal(s.patches.length,2);assert.deepEqual(s.patches.map(p=>p.uid),[owner.uid,other.uid])
 }finally{await new Promise(r=>server.close(r))}
});
