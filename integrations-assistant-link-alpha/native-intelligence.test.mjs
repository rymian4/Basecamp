import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createNativeIntelligence,createNativeRouter} from './native-intelligence.mjs';
import {createNativeHandler} from './native-http.mjs';
import {createCalendarActions} from './calendar-actions.mjs';
import {fixture} from './test-fixture.mjs';
const now0=Date.parse('2026-12-19T23:45:00Z'),owner={uid:'fixture-owner',accountMode:'owner',authTime:Math.floor(now0/1000)},invited={...owner,uid:'fixture-invite',accountMode:'confirmed'};
const input=(read=[],write=[],workflows=false)=>({read,write,workflows,timeZone:'America/Denver',consent:'native-session-v1',confirmed:true});
function setup(){
 const f=fixture(),calls=[];let now=now0,answer={kind:'answer',text:'Fixture'},active=owner;
 const calendar=createCalendarActions({store:f.store,clock:()=>now,call:async b=>{
  calls.push(['calendar',b]);
  if(b.op==='read')return {sources:[{id:'a'.repeat(64),name:'Personal test',writeSelected:true,events:[{eventId:'b'.repeat(64),title:'Test event',date:'2026-12-19'}]}]};
  if(b.op==='preview')return {command:b.command,preview:{action:'Review',calendar:'Personal test',date:'2026-12-19',newValue:b.command},proof:{resource:'p'},connectionRevision:'1'};
  return {state:'saved',action:{title:'Test event'}}
 }});
 const actions={async readGroceries(g){calls.push(['groceries',g]);return {items:[]}},async preview(g,c,recheck){calls.push(['preview',g,c]);await recheck();return {state:'review_required',command:c}},async confirm(){throw Error('unexpected')}};
 const svc=createNativeIntelligence({store:f.store,clock:()=>now,calendar,actions,reader:async(g,k,...args)=>{calls.push(['read',g,k,...args]);return {record:'fixture'}},route:async p=>{calls.push(['model',p]);return answer}});
 const run=(path,body,who=owner)=>svc({path,body,who,verify:async()=>active});
 const start=async(r,w,flows)=>run('session',input(r,w,flows));
 const ask=(sid,message='Show my records')=>run('ask',{session:sid,message,consent:'native-prompt-v1'});
 return {f,run,start,ask,calls,answer:a=>answer=a,advance:n=>now+=n,disable:()=>active=null};
}
test('explicit native session: no OAuth, owner only, scope subset, exact consent and expiry',async()=>{
 const t=setup();
 await assert.rejects(t.run('session',input(['life'],['life']),invited),e=>e.code==='insufficient_scope');
 await assert.rejects(t.run('session',{...input(['life'],[]),uid:'someone'}));
 await assert.rejects(t.start([],['life']));
 await assert.rejects(t.start(['life'],['life','life']));
 await assert.rejects(t.start(['wellness'],['wellness']));
 const s=await t.start(['life'],[]);assert.equal(s.version,'12.9.0');assert.equal(t.calls.length,0);
 await assert.rejects(t.run('read',{session:s.session,request:{kind:'read',category:'life'}},{...owner,authTime:owner.authTime+1}));
 t.advance(600001);await assert.rejects(t.ask(s.session),e=>e.code==='native_session_expired');assert.equal(t.calls.length,0)
});
test('model gets typed prompt, date, permissions and schema only; unauthorized output never reads or previews',async()=>{
 const t=setup(),s=await t.start(['fitness'],[]);
 t.answer({kind:'read',category:'fitness',date:'2026-12-19'});
 assert.equal((await t.ask(s.session)).state,'read');
 const p=t.calls[0][1];assert.deepEqual(Object.keys(p).sort(),['message','read','schema','timeZone','today','workflows','write'].sort());assert.equal(p.today,'2026-12-19');assert.equal(p.timeZone,'America/Denver');assert.equal(t.calls[1][1].status.provider,'native');
 t.answer({kind:'read',category:'life'});await assert.rejects(t.ask(s.session),e=>e.code==='insufficient_scope');
 t.answer({kind:'action',command:{type:'add_task',title:'Test',date:'2026-12-19'}});await assert.rejects(t.ask(s.session));
 assert.equal(t.calls.filter(c=>c[0]==='preview').length,0);
});
test('no real planner read for general request; independent read-only grocery scopes',async()=>{
 const t=setup(),s=await t.start(['groceries'],[]);
 assert.equal((await t.ask(s.session)).state,'answer');assert.equal(t.calls.length,1);
 const d=await t.run('read',{session:s.session,request:{kind:'read',category:'groceries'}});assert.equal(d.state,'read');
 assert.equal(t.calls.at(-1)[1].groceryScope,false);
 await assert.rejects(t.run('read',{session:s.session,request:{kind:'read',category:'nutrition'}}));
});
test('expanded commands are validated and only previewed, explicit workflow permission and revoke',async()=>{
 const t=setup(),s=await t.start(['customLists','life','groceries'],['customLists','life','groceries'],false);
 t.answer({kind:'action',command:{type:'create_custom_list',name:'Fixture checklist',listType:'checklist'}});
 // Validate supported concrete listType using actual schema rather than bypassing.
 const {extensionOptions}=await import('./extended-actions.mjs');
 const listType=extensionOptions.customLists[0].shape.listType.options[0];
 t.answer({kind:'action',command:{type:'create_custom_list',name:'Fixture checklist',listType}});
 assert.equal((await t.ask(s.session)).state,'review_required');assert.equal(t.calls.at(-1)[0],'preview');
 t.answer({kind:'action',command:{type:'workflow',commands:[{type:'add_task',title:'A',date:'2026-12-19'},{type:'add_grocery',name:'B'}]}});await assert.rejects(t.ask(s.session));
 await t.run('revoke',{session:s.session});await assert.rejects(t.ask(s.session),e=>e.code==='native_session_expired');
});
test('calendar resolves selected calendar and exact title server-side; confirmation is one-time, exact and session-bound',async()=>{
 const t=setup(),s=await t.start(['calendar'],['calendar']),other=await t.start(['calendar'],['calendar']);
 t.answer({kind:'action',command:{type:'cancel_calendar_event',targetTitle:'Test event',date:'2026-12-19'}});
 const p=await t.ask(s.session),command=p.command;assert.equal(command.calendarId,'a'.repeat(64));assert.equal(command.eventId,'b'.repeat(64));assert.equal(t.calls.filter(c=>c[0]==='calendar'&&c[1].op==='commit').length,0);
 const req={session:s.session,reviewId:p.reviewId,command,confirmed:true};
 await assert.rejects(t.run('confirm',{...req,session:other.session}));
 await assert.rejects(t.run('confirm',{...req,command:{...command,eventId:'c'.repeat(64)}}));
 await assert.rejects(t.run('confirm',{...req,confirmed:false}));
 const both=await Promise.allSettled([t.run('confirm',req),t.run('confirm',req)]);assert.equal(both.filter(x=>x.status==='fulfilled').length,1);
 assert.equal(t.calls.filter(c=>c[0]==='calendar'&&c[1].op==='commit').length,1);
});
test('calendar ambiguous target, model extra ID, revoked identity fail closed',async()=>{
 const t=setup(),s=await t.start(['calendar'],['calendar']);
 t.answer({kind:'action',command:{type:'cancel_calendar_event',targetTitle:'Wrong title',date:'2026-12-19'}});
 await assert.rejects(t.ask(s.session),e=>e.code==='calendar_target_not_unique');
 t.answer({kind:'action',command:{type:'cancel_calendar_event',targetTitle:'Test event',date:'2026-12-19',calendarId:'x'}});
 await assert.rejects(t.ask(s.session));t.disable();await assert.rejects(t.ask(s.session),e=>e.code==='insufficient_scope');
 assert.equal(t.calls.filter(c=>c[0]==='calendar'&&c[1].op==='preview').length,0)
});
test('provider request stores false, no retrieval or tools; all supported schema combinations serialize',async()=>{
 const t=setup(),read=['life','fitness','nutrition','wellness','profile','goals','fitnessLibrary','nutritionLibrary','customLists','habits','checkins','calendar','groceries'],s=await t.start(read,read.filter(k=>k!=='wellness'),true);
 await t.ask(s.session,'Hello');const p=t.calls[0][1];let request;
 const route=createNativeRouter({apiKey:()=> 'test-key',fetchImpl:async(url,opts)=>{request=JSON.parse(opts.body);assert.equal(url,'https://api.openai.com/v1/responses');return new Response(JSON.stringify({status:'completed',output:[{type:'message',content:[{type:'output_text',text:'{"kind":"answer","text":"Hello"}'}]}]}))}});
 assert.deepEqual(await route(p),{kind:'answer',text:'Hello'});assert.equal(request.store,false);assert.equal(request.tools,undefined);assert.deepEqual(JSON.parse(request.input),{message:'Hello',today:'2026-12-19',timeZone:'America/Denver',read,write:read.filter(k=>k!=='wellness'),workflows:true});assert.ok(request.instructions.includes('create_custom_list'));
});
test('native actual HTTP rejects connector token, unknown origin, extra path/query, unverified account',async()=>{
 const t=setup(),handler=createNativeHandler({native:async x=>t.run(x.path,x.body,x.who),identity:{verify:async v=>v==='fixture-firebase'?owner:v==='invited'?invited:null}});
 const server=createServer(async(req,res)=>{const chunks=[];for await(const c of req)chunks.push(c);req.rawBody=Buffer.concat(chunks);await handler(req,res)});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
 const post=(p,token='fixture-firebase',origin='https://rymian4.github.io')=>fetch(url+p,{method:'POST',headers:{Origin:origin,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(input(['life'],[]))});
 try{assert.equal((await post('/session','oauth-token')).status,403);assert.equal((await post('/session','invited')).status,403);assert.equal((await post('/session','fixture-firebase','https://evil.invalid')).status,403);assert.equal((await post('/session?uid=other')).status,403);assert.equal((await post('/session')).status,200);assert.equal((await fetch(url+'/healthz')).status,200)}finally{await new Promise(r=>server.close(r))}
});

test('obvious credentials and account identifiers never enter the model',async()=>{
 const t=setup(),s=await t.start([],[]);
 for(const message of ['email fixture@example.invalid','SSN 123-45-6789','sk-proj-abcdefghijklmnopqrstuv','-----BEGIN PRIVATE KEY-----','https://example.invalid/private'])await assert.rejects(t.ask(s.session,message));
 assert.equal(t.calls.length,0);
});
