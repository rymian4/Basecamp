import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCalendarActions,createCalendarClient} from './calendar-actions.mjs';
import {fixture,owner,verifier} from './test-fixture.mjs';
import {ALL_SCOPE,SCOPE,CALLBACKS,RESOURCE,EXTENSION_SCOPES} from './oauth.mjs';
import {createHandler} from './http.mjs';
import {createServer} from 'node:http';
import {Client,StreamableHTTPClientTransport} from '@modelcontextprotocol/client';
const command={type:'create_calendar_event',calendarId:'a'.repeat(64),title:'Fixture event',allDay:false,start:'2026-12-20T15:00:00Z',end:'2026-12-20T16:00:00Z'};
const preview={action:'Create event',calendar:'Fixture calendar',calendarId:command.calendarId,timeZone:'America/Denver',date:'2026-12-20',previousValue:null,newValue:{title:command.title,allDay:false,start:command.start,end:command.end}};
async function link(f,p='chatgpt',who=owner,categories=['calendar'],writes={calendar:true},scope=ALL_SCOPE){
 const s=f.start(p,f.register(p),{scope}),r=await f.oauth.decide(s.request,who,true,categories,3,false,undefined,false,false,undefined,false,false,false,undefined,'America/Denver',false,false,undefined,writes,1);
 const tokens=await f.oauth.token({grant_type:'authorization_code',client_id:s.id,code:new URL(r.redirect).searchParams.get('code'),redirect_uri:CALLBACKS[p],resource:RESOURCE,code_verifier:verifier});const get=()=>f.oauth.access(tokens.access_token);return {tokens,get,grant:await get()};
}
const callStub=(calls,unknown=false)=>async data=>{calls.push(data);if(data.op==='read')return {category:'calendar',readOnly:true,sources:[]};if(data.op==='preview')return {command:data.command,preview,proof:{resource:'b'.repeat(64),etag:null,rawHash:null},connectionRevision:'1'};if(unknown)throw Error('unknown');return {state:'saved',action:preview}};
test('calendar is optional, owner-only, scope bound; existing grants remain active',async()=>{
 const f=fixture(),invited={...owner,uid:'fixture-invite',accountMode:'confirmed',enrollment:'e'.repeat(43)};
 const s=f.start('chatgpt',f.register('chatgpt'),{scope:ALL_SCOPE});
 const context=await f.oauth.context(s.request,invited);assert.ok(!context.categories.includes('calendar'));assert.equal(context.extensionOffered.calendar,false);
 await assert.rejects(link(f,'claude',invited));await assert.rejects(link(f,'claude',owner,['calendar'],{calendar:true},SCOPE));
 const read=await link(f,'chatgpt',owner,['calendar'],{},SCOPE);assert.equal(read.grant.status.extensionActions.calendar,false);
 const written=await link(f,'claude');assert.equal(written.grant.status.extensionActions.calendar,true);assert.ok(written.tokens.scope.includes(EXTENSION_SCOPES.calendar));
 assert.equal(written.grant.status.workflowActions,false);
});
test('read, preview, confirmation, exact binding and single consumption',async()=>{
 const f=fixture(),a=await link(f),calls=[],svc=createCalendarActions({store:f.store,call:callStub(calls),clock:()=>Date.parse('2026-12-19T18:00:00Z')});
 await svc.read(a.grant,{days:1},a.get);assert.equal(calls[0].from,'2026-12-19');
 const p=await svc.preview(a.grant,command,a.get);assert.equal(p.readOnlyPreview,true);assert.equal(calls.filter(c=>c.op==='commit').length,0);
 const args={reviewId:p.reviewId,command:p.command,confirmed:true};
 await assert.rejects(svc.confirm(a.grant,{...args,command:{...command,title:'changed'}},a.get));
 const results=await Promise.allSettled([svc.confirm(a.grant,args,a.get),svc.confirm(a.grant,args,a.get)]);assert.equal(results.filter(x=>x.status==='fulfilled').length,1);assert.equal(calls.filter(c=>c.op==='commit').length,1);
 assert.equal(calls.at(-1).expected.connectionRevision,'1');
});
test('scope removal, grant changes, expiry, other assistant, and unknown outcomes fail closed',async()=>{
 const f=fixture(),a=await link(f),b=await link(f,'claude'),calls=[];let now=Date.parse('2026-12-19T18:00:00Z');
 const svc=createCalendarActions({store:f.store,call:callStub(calls,true),clock:()=>now});
 const p=await svc.preview(a.grant,command,a.get),args={reviewId:p.reviewId,command:p.command,confirmed:true};
 await assert.rejects(svc.confirm(b.grant,args,b.get));await assert.rejects(svc.confirm(a.grant,args,async()=>({...a.grant,grantRevision:'changed'})));
 const expired=await svc.preview(a.grant,command,a.get);now+=300001;await assert.rejects(svc.confirm(a.grant,{reviewId:expired.reviewId,command,confirmed:true},a.get));
 const fresh=await svc.preview(a.grant,command,a.get);await assert.rejects(svc.confirm(a.grant,{reviewId:fresh.reviewId,command,confirmed:true},a.get));await assert.rejects(svc.confirm(a.grant,{reviewId:fresh.reviewId,command,confirmed:true},a.get));
 assert.equal(calls.filter(c=>c.op==='commit').length,1);
});
test('private bridge destination and two audience-specific identities; no automatic write retry',async()=>{
 const url='https://basecampapplecalendaractions-r7jeoiky6a-uc.a.run.app',calls=[];
 assert.throws(()=>createCalendarClient({url:'https://example.invalid'}));
 const client=createCalendarClient({url,fetchImpl:async(u,o)=>{calls.push({u,o});if(u.startsWith('http://metadata.google.internal/'))return new Response('a.b.c',{headers:{'Metadata-Flavor':'Google'}});throw Error('network')}});
 await assert.rejects(client({op:'commit'}),e=>e.code==='calendar_outcome_unknown');assert.equal(calls.filter(c=>c.u===url).length,1);
 assert.ok(calls[0].u.includes(encodeURIComponent(url)));assert.ok(calls[1].u.includes('cloudfunctions.net'));assert.equal(calls.at(-1).o.redirect,'error');
});
test('actual MCP owner discovery and confirmations on both transports',async()=>{
 const f=fixture(),a=await link(f),b=await link(f,'claude'),calls=[],calendar=createCalendarActions({store:f.store,call:callStub(calls),clock:()=>Date.parse('2026-12-19T18:00:00Z')});
 const handler=createHandler({oauth:f.oauth,identity:f.identity,reader:async()=>{throw Error('planner must not be accessed')},calendar});
 const server=createServer(async(req,res)=>{let chunks=[];for await(const c of req)chunks.push(c);req.rawBody=Buffer.concat(chunks);await handler(req,res)});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{for(const [link,protocol] of [[a,'auto'],[b,'legacy']]){
  const client=new Client({name:'fixture',version:'1.0.0'}),transport=new StreamableHTTPClientTransport(new URL('http://127.0.0.1:'+server.address().port+'/mcp'),{requestInit:{headers:{Authorization:'Bearer '+link.tokens.access_token}},protocolVersion:protocol==='legacy'?'2025-03-26':undefined});
  await client.connect(transport);
  const names=(await client.listTools()).tools.map(t=>t.name);assert.ok(names.includes('basecamp_read_calendar'));assert.ok(names.includes('basecamp_calendar_preview_action'));assert.ok(names.includes('basecamp_calendar_confirm_action'));
  const r=await client.callTool({name:'basecamp_calendar_preview_action',arguments:{command}});assert.equal(r.structuredContent.state,'review_required');
  const c=await client.callTool({name:'basecamp_calendar_confirm_action',arguments:{reviewId:r.structuredContent.reviewId,command:r.structuredContent.command,confirmed:true}});assert.equal(c.structuredContent.state,'saved');
  await client.close();
 }}finally{await new Promise(r=>server.close(r));}
});
