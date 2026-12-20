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
 const s=await t.start(['life'],[]);assert.equal(s.version,'6.2.0');assert.equal(t.calls.length,0);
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
 const route=createNativeRouter({apiKey:()=> 'test-key',fetchImpl:async(url,opts)=>{request=JSON.parse(opts.body);assert.equal(url,'https://api.openai.com/v1/responses');if(request.text.format.type==='json_object'&&!/json/i.test(request.input))return Response.json({error:{param:'input'}},{status:400});return new Response(JSON.stringify({status:'completed',output:[{type:'message',content:[{type:'output_text',text:'{"kind":"answer","text":"Hello"}'}]}]}))}});
 assert.deepEqual(await route(p),{kind:'answer',text:'Hello'});assert.equal(request.store,false);assert.equal(request.tools,undefined);assert.ok(request.input.startsWith('Return only a JSON object. Input data: '));assert.deepEqual(JSON.parse(request.input.slice('Return only a JSON object. Input data: '.length)),{message:'Hello',today:'2026-12-19',timeZone:'America/Denver',read,write:read.filter(k=>k!=='wellness'),workflows:true});assert.ok(request.instructions.includes('create_custom_list'));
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

test('exact read prompts bypass provider and use local date, not UTC, with permission checks',async()=>{
 const t=setup(),s=await t.start(['fitness','calendar','goals','life'],[]);
 assert.equal((await t.ask(s.session,"Show me tomorrow's workout.")).state,'read');
 assert.equal(t.calls.at(-1)[2],'fitness');assert.equal(t.calls.at(-1)[3],'2026-12-20');
 assert.equal((await t.ask(s.session,"What's on my calendar tomorrow?")).state,'read');
 assert.equal(t.calls.at(-1)[1].from,'2026-12-20');
 await t.ask(s.session,'Show me my current goals.');assert.equal(t.calls.at(-1)[2],'goals');
 await t.ask(s.session,'Show me my incomplete to-dos.');assert.equal(t.calls.at(-1)[2],'life');
 assert.equal(t.calls.filter(c=>c[0]==='model').length,0);
 const f=await t.start(['life'],[]);await assert.rejects(t.ask(f.session,"Show me tomorrow's workout."),e=>e.code==='insufficient_scope');
 assert.equal(t.calls.filter(c=>c[0]==='model').length,0);
});
test('exact direct reads handle date boundaries and never swallow compound or write instructions',async()=>{
 const {directRead}=await import('./native-intelligence.mjs');
 assert.deepEqual(directRead("Show me tomorrow’s workout.",'2026-12-31'),{kind:'read',category:'fitness',date:'2027-01-01'});
 assert.equal(directRead("Show me tomorrow's workout and cancel it.",'2026-12-31'),null);
 assert.equal(directRead("Don't show me tomorrow's workout.",'2026-12-31'),null);
 assert.equal(directRead('Show me tomorrow’s workout, then log it','2026-12-31'),null);
 assert.equal(directRead('If you could show me tomorrow’s workout','2026-12-31'),null);
});
test('provider diagnostics distinguish failure types and never log prompt, key, or arbitrary upstream details',async()=>{
 const t=setup(),s=await t.start(['fitness'],[]);
 await t.ask(s.session,'Hello');const p=t.calls[0][1],logs=[];
 const sensitive='fixture secret private prompt';
 const cases=[
  [async()=>new Response(JSON.stringify({error:{code:'invalid_api_key',param:sensitive,type:'invalid_request_error',message:sensitive}}),{status:401,headers:{'content-type':'application/json'}}),'native_provider_auth','http_rejected'],
  [async()=>new Response('<html>'+sensitive+'</html>',{status:403,headers:{'content-type':'text/html'}}),'native_provider_auth','http_rejected'],
  [async()=>{throw new TypeError(sensitive)},'native_provider_transport','transport_failure'],
  [async()=>{throw new DOMException(sensitive,'TimeoutError')},'native_provider_timeout','transport_timeout'],
  [async()=>Response.json({status:'incomplete',incomplete_details:{reason:'max_output_tokens'}}),'native_provider_incomplete','incomplete'],
  [async()=>Response.json({status:'completed',output:'invalid'}),'native_provider_invalid_output','missing_or_oversized_output'],
  [async()=>Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({kind:'bad',sensitive})}]}]}),'native_provider_invalid_output','schema_mismatch']
 ];
 for(const [fetchImpl,code,stage] of cases){
  const route=createNativeRouter({apiKey:()=> 'fake-secret',fetchImpl,log:x=>logs.push(x)});
  await assert.rejects(route(p),e=>e.code===code);assert.equal(logs.at(-1).stage,stage);
 }
 assert.equal(JSON.stringify(logs).includes(sensitive),false);assert.equal(JSON.stringify(logs).includes('fake-secret'),false);
 assert.equal(logs[0].parameter,'unknown');assert.equal(logs[0].providerCode,'invalid_api_key');assert.equal(logs[1].format,'html');
 const empty=createNativeRouter({apiKey:()=>'',log:x=>logs.push(x),fetchImpl:async()=>assert.fail('no network')});
 await assert.rejects(empty(p),e=>e.code==='native_provider_not_configured');
 const working=createNativeRouter({apiKey:()=> ' fake-secret\n',log:x=>logs.push(x),fetchImpl:async(_,opt)=>{assert.equal(opt.headers.Authorization,'Bearer fake-secret');return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:'{"kind":"answer","text":"Hello"}'}]}]})}});
 assert.deepEqual(await working(p),{kind:'answer',text:'Hello'});
});

function analysisFixture({revokeDuringRead=false,failContext=false}={}){
 const f=fixture(),calls=[];let active=owner,routeResult={kind:'analyze',category:'fitness',date:'2026-12-19'},contextResult={kind:'answer',text:'Two checked sets out of three.'},count=0;
 const svc=createNativeIntelligence({store:f.store,clock:()=>now0,actions:{async preview(){calls.push(['write']);throw Error('unexpected write')}},calendar:{},reader:async(g,k,date,endDate)=>{
  calls.push(['read',k,date,endDate]);count++;
  if(revokeDuringRead)active=null;
  return {category:k,readOnly:true,...(endDate?{startDate:date,endDate}:{date}),records:{title:'Fixture session',checkedSets:count,totalSets:3,exercises:[{name:'Sample exercise',sets:3,checked:count,notes:'PRIVATE NOTES',id:'private-exercise-id',actuals:[{set:1,actualReps:8,private:'hidden'}]}]},uid:'private-uid',currentGoals:{private:'hidden'}}
 },route:async p=>{calls.push([p.context?'analysis':'route',p]);return p.context?(failContext?{kind:'action',command:{type:'add_task',title:'bad'}}:contextResult):routeResult}});
 const run=(path,body,who=owner)=>svc({path,body,who,verify:async()=>active});
 return {f,calls,run,start:(read=['fitness'],analysis=['fitness'],extra={})=>run('session',{...input(read,[]),analysis,analysisConsent:'native-context-v1',...extra}),ask:(sid,message,previousRead)=>run('ask',{session:sid,message,consent:'native-prompt-v1',...(previousRead?{previousRead}:{})}),route:x=>routeResult=x};
}
test('AI analysis requires distinct exact consent and selected read permission before real data or second provider call',async()=>{
 const t=analysisFixture();
 await assert.rejects(t.start(['fitness'],['fitness'],{analysisConsent:undefined}));
 await assert.rejects(t.start(['life'],['fitness']));
 await assert.rejects(t.start(['fitness'],['fitness','fitness']));
 await assert.rejects(t.start(['calendar'],['calendar']));
 const s=await t.start(['fitness'],[]);
 await assert.rejects(t.ask(s.session,'Summarize my workout'),e=>e.code==='native_analysis_permission_required');
 assert.deepEqual(t.calls.map(x=>x[0]),['route']);
 await assert.rejects(t.ask(s.session,'What is left?',{category:'fitness',date:'2026-12-19'}),e=>e.code==='native_analysis_permission_required');
 await assert.rejects(t.ask(s.session,'What is left?',{category:'fitness',date:'2026-12-19',records:{hidden:true}}));
 assert.deepEqual(t.calls.map(x=>x[0]),['route']);
});
test('context analysis first routes without records, fetches one exact day and sends only the masked snapshot; followup re-reads',async()=>{
 const t=analysisFixture(),s=await t.start();
 assert.deepEqual(s.analysis,['fitness']);
 const a=await t.ask(s.session,'Analyze my workout');
 assert.equal(a.state,'answer');assert.equal(a.text,'Two checked sets out of three.');
 assert.deepEqual(a.followUp,{category:'fitness',date:'2026-12-19'});
 assert.deepEqual(t.calls.map(x=>x[0]),['route','read','analysis']);
 assert.equal(t.calls[0][1].context,undefined);
 const p=t.calls[2][1];assert.deepEqual(Object.keys(p).sort(),['context','message','schema','timeZone','today'].sort());
 assert.equal(p.context.records.checkedSets,1);
 for(const forbidden of ['PRIVATE NOTES','private-exercise-id','private-uid','currentGoals','hidden'])assert.ok(!JSON.stringify(p.context).includes(forbidden));
 t.route({kind:'followup'});
 const b=await t.ask(s.session,'How many sets are left?',a.followUp);
 assert.deepEqual(b.followUp,a.followUp);
 assert.equal(t.calls.at(-1)[1].context.records.checkedSets,2);
 assert.equal(t.calls.filter(x=>x[0]==='write').length,0);
 await assert.rejects(t.ask(s.session,'Tell me more',a.followUp),e=>e.code==='action_rate_limited');
 assert.equal(t.calls.filter(x=>x[0]==='read').length,2);
});
test('direct read provides only date hint, no model call; no prior record or malformed dates cannot trigger follow-up analysis',async()=>{
 const t=analysisFixture(),s=await t.start();
 const a=await t.ask(s.session,"Show me today's workout.");
 assert.deepEqual(a.followUp,{category:'fitness',date:'2026-12-19'});assert.deepEqual(t.calls.map(x=>x[0]),['read']);
 t.route({kind:'followup'});
 await assert.rejects(t.ask(s.session,'How many?'),e=>e.code==='native_followup_required');
 await assert.rejects(t.ask(s.session,'How many?',{category:'fitness',date:'2026-02-30'}));
 await assert.rejects(t.ask(s.session,'How many?',{category:'fitness',date:'2026-12-01',endDate:'2026-12-09'}));
 assert.equal(t.calls.filter(x=>x[0]==='analysis').length,0);
});
test('revocation during retrieval prevents contextual provider call, and analysis output cannot trigger writes',async()=>{
 const t=analysisFixture({revokeDuringRead:true}),s=await t.start();
 await assert.rejects(t.ask(s.session,'Analyze my workout'),e=>e.code==='insufficient_scope');
 assert.deepEqual(t.calls.map(x=>x[0]),['route','read']);
 const u=analysisFixture({failContext:true}),us=await u.start();
 await assert.rejects(u.ask(us.session,'Analyze my workout'));
 assert.deepEqual(u.calls.map(x=>x[0]),['route','read','analysis']);
});
test('contextual wire request uses JSON mode, no stored response, tools, write schema, user identifiers or raw records',async()=>{
 const t=analysisFixture(),s=await t.start();await t.ask(s.session,'Analyze my workout');
 const p=t.calls.at(-1)[1];let body;
 const provider=createNativeRouter({apiKey:()=> 'fixture-key',fetchImpl:async(_,o)=>{body=JSON.parse(o.body);return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:'{"kind":"answer","text":"Checked sets"}'}]}]})}});
 await provider(p);
 assert.equal(body.store,false);assert.equal(body.tools,undefined);assert.equal(body.text.format.type,'json_object');
 assert.ok(body.instructions.includes('read-only analysis mode'));assert.ok(!body.instructions.includes('create_custom_list'));
 const data=JSON.parse(body.input.slice('Return only a JSON object. Input data: '.length));
 assert.deepEqual(Object.keys(data).sort(),['context','message','timeZone','today'].sort());assert.equal(data.context.records.checkedSets,1);
});

function multiFixture({failCategory=null,revokeCategory=null}={}){
 const f=fixture(),calls=[];let active=owner,out={kind:'analyze_multi',categories:['fitness','wellness'],date:'2026-12-13',endDate:'2026-12-19'};
 const svc=createNativeIntelligence({store:f.store,clock:()=>now0,calendar:{},actions:{async preview(){calls.push(['write']);throw Error('unexpected write')}},reader:async(g,category,date,endDate)=>{
  calls.push(['read',category,date,endDate]);if(category===failCategory)throw Error('fixture failure');if(category===revokeCategory)active=null;
  const rec=category==='fitness'?{summary:{checkedSets:7,prescribedSets:9}}:category==='wellness'?{summary:{steps:{average:8000,daysRecorded:6,unit:'steps'}}}:{summary:{loggedMeals:4,daysWithLoggedMeals:3}};
  return {category,readOnly:true,...(endDate?{startDate:date,endDate}:{date}),records:{...rec,notes:'PRIVATE-DO-NOT-SEND'},uid:'private-uid'}
 },route:async p=>{calls.push([p.context?'analysis':'route',p]);return p.context?{kind:'answer',text:'Reviewed the selected records.'}:out}});
 const run=(path,body)=>svc({path,body,who:owner,verify:async()=>active});
 const start=(read,analysis)=>run('session',{...input(read,[]),analysis,analysisConsent:'native-context-v1'});
 const ask=(session,previousRead)=>run('ask',{session,message:'Compare my workout and health progress.',consent:'native-prompt-v1',...(previousRead?{previousRead}:{})});
 return {calls,start,ask,route:x=>out=x}
}
test('cross-module analysis authorizes all distinct modules and dates first, compares aligned masked records in one answer-only call',async()=>{
 const t=multiFixture(),s=await t.start(['fitness','wellness'],['fitness','wellness']),result=await t.ask(s.session);
 assert.deepEqual(result.followUp,{categories:['fitness','wellness'],date:'2026-12-13',endDate:'2026-12-19'});
 assert.deepEqual(t.calls.filter(c=>c[0]==='read').map(x=>x.slice(1)).sort(),[['fitness','2026-12-13','2026-12-19'],['wellness','2026-12-13','2026-12-19']]);
 assert.equal(t.calls[0][1].context,undefined);
 const context=t.calls.at(-1)[1].context;assert.deepEqual(context.snapshots.map(x=>x.category),['fitness','wellness']);assert.equal(context.snapshots[0].records.summary.checkedSets,7);assert.equal(context.snapshots[1].records.summary.steps.daysRecorded,6);
 assert.ok(!JSON.stringify(context).includes('PRIVATE-DO-NOT-SEND'));assert.ok(!JSON.stringify(context).includes('private-uid'));
 assert.equal(t.calls.filter(c=>c[0]==='analysis').length,1);assert.equal(t.calls.filter(c=>c[0]==='write').length,0);
 t.route({kind:'followup'});
 const follow=await t.ask(s.session,result.followUp);assert.deepEqual(follow.followUp,result.followUp);
 assert.equal(t.calls.filter(c=>c[0]==='read').length,4);assert.equal(t.calls.filter(c=>c[0]==='analysis').length,2)
});
test('multi-module requests fail before any read for denied module, duplicate category, malformed dates, old range or injected records',async()=>{
 for(const [route,read,analysis] of [
  [{kind:'analyze_multi',categories:['fitness','wellness']},['fitness','wellness'],['fitness']],
  [{kind:'analyze_multi',categories:['fitness','fitness']},['fitness'],['fitness']],
  [{kind:'analyze_multi',categories:['fitness','wellness'],date:'2026-02-30'},['fitness','wellness'],['fitness','wellness']],
  [{kind:'analyze_multi',categories:['fitness','wellness'],date:'2025-12-01'},['fitness','wellness'],['fitness','wellness']],
  [{kind:'analyze_multi',categories:['fitness','wellness'],date:'2026-12-01',endDate:'2026-12-10'},['fitness','wellness'],['fitness','wellness']],
  [{kind:'analyze_multi',categories:['fitness','wellness'],records:{fixture:true}},['fitness','wellness'],['fitness','wellness']]
 ]){
  const t=multiFixture(),s=await t.start(read,analysis);t.route(route);
  await assert.rejects(t.ask(s.session));assert.equal(t.calls.filter(c=>c[0]==='read'||c[0]==='analysis').length,0)
 }
 const t=multiFixture(),s=await t.start(['fitness','wellness'],['fitness']);
 await assert.rejects(t.ask(s.session,{categories:['fitness','wellness'],date:'2026-12-19'}),e=>e.code==='native_analysis_permission_required');assert.equal(t.calls.length,0);
});
test('read failure or identity revocation in any category blocks combined analysis delivery',async()=>{
 for(const options of [{failCategory:'wellness'},{revokeCategory:'wellness'}]){
  const t=multiFixture(options),s=await t.start(['fitness','wellness'],['fitness','wellness']);
  await assert.rejects(t.ask(s.session));assert.equal(t.calls.filter(c=>c[0]==='analysis'||c[0]==='write').length,0);
 }
});

function planningFixture({changed=false,revoke=false,badDraft=false}={}){
 const f=fixture(),calls=[];let active=owner,reads=0;
 const selection={kind:'draft_plan',domain:'fitness',date:'2026-12-20',mode:'create',history:['fitness']};
 let out=selection;
 const draft={kind:'draft',plan:{title:'Fixture session',exercises:[{name:'Walk',block:'Warmup',sets:1,reps:'5 min',rest:'',trackingType:'completion',completionMode:'single',superset:''}]}};
 const svc=createNativeIntelligence({store:f.store,clock:()=>now0,calendar:{},actions:{async preview(g,c,check){await check();calls.push(['preview',c,g.status.contextPlanning]);return {state:'review_required',command:c}}},reader:async(g,k,date,endDate)=>{
  calls.push(['read',k,date,endDate]);if(revoke)active=null;
  const records=endDate?{summary:{checkedSets:7,prescribedSets:9},notes:'PRIVATE NOTES'}:{status:changed&&++reads===2?'planned':'no_record',exercises:[],notes:'PRIVATE NOTES'};
  return {category:k,readOnly:true,...(endDate?{startDate:date,endDate}:{date}),records}
 },route:async p=>{calls.push([p.planning?'planning':'route',p]);return p.planning?(badDraft?{...draft,date:'2026-12-21'}:draft):out}});
 const run=(path,body)=>svc({path,body,who:owner,verify:async()=>active});
 const start=(opts={})=>run('session',{...input(['fitness'],['fitness']),analysis:['fitness'],analysisConsent:'native-context-v1',contextPlanning:true,planningConsent:'native-planning-v1',...opts});
 const ask=(s,message='Draft tomorrow’s workout using my workout history')=>run('ask',{session:s.session,message,consent:'native-prompt-v1'});
 return {start,ask,calls,selection:x=>out=x,route:selection}
}
test('contextual workout draft pins date, mode, history and exact review; two model calls and no confirmation',async()=>{
 const t=planningFixture(),s=await t.start(),r=await t.ask(s);
 assert.equal(s.contextPlanning,true);assert.equal(r.state,'review_required');assert.equal(r.contextDraft,true);
 assert.deepEqual(t.calls.map(x=>x[0]),['route','read','read','planning','read','preview']);
 assert.equal(t.calls[0][1].planning,undefined);
 assert.deepEqual(t.calls.filter(x=>x[0]==='read').map(x=>x.slice(1)),[['fitness','2026-12-20',undefined],['fitness','2026-12-13','2026-12-19'],['fitness','2026-12-20',undefined]]);
 const p=t.calls[3][1];assert.deepEqual(Object.keys(p).sort(),['message','planning','schema','timeZone','today'].sort());
 assert.equal(p.planning.history[0].records.summary.checkedSets,7);assert.ok(!JSON.stringify(p.planning).includes('PRIVATE NOTES'));
 assert.equal(r.command.type,'plan_workout');assert.equal(r.command.date,'2026-12-20');assert.equal(r.command.mode,'create');assert.equal(r.command.exercises[0].name,'Walk');assert.equal(t.calls.at(-1)[2],true);
 let body;const provider=createNativeRouter({apiKey:()=> 'fixture-key',fetchImpl:async(_,o)=>{body=JSON.parse(o.body);return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:'{"kind":"answer","text":"Clarify"}'}]}]})}});
 await provider(p);assert.equal(body.store,false);assert.equal(body.tools,undefined);assert.equal(body.max_output_tokens,4500);assert.ok(body.instructions.includes('contextual planning draft mode'));
 const payload=JSON.parse(body.input.slice('Return only a JSON object. Input data: '.length));assert.deepEqual(Object.keys(payload).sort(),['message','planning','timeZone','today'].sort());
});
test('planning opt-in, missing history consent, stale target, revoked owner, and injected draft fail before any preview',async()=>{
 const t=planningFixture();
 await assert.rejects(t.start({planningConsent:undefined}));await assert.rejects(t.start({write:[]}));await assert.rejects(t.start({analysis:[]}));
 const s=await t.start({contextPlanning:false,planningConsent:undefined});await assert.rejects(t.ask(s),e=>e.code==='native_planning_permission_required');assert.deepEqual(t.calls.map(x=>x[0]),['route']);
 const u=planningFixture(),us=await u.start();u.selection({...u.route,history:['wellness']});await assert.rejects(u.ask(us),e=>e.code==='native_planning_permission_required');assert.deepEqual(u.calls.map(x=>x[0]),['route']);
 for(const opts of [{changed:true},{revoke:true},{badDraft:true}]){
  const v=planningFixture(opts),vs=await v.start();await assert.rejects(v.ask(vs));assert.equal(v.calls.filter(c=>c[0]==='preview').length,0);
  if(opts.revoke)assert.equal(v.calls.filter(c=>c[0]==='planning').length,0);
 }
});

test('account choices are explicit CAS-only templates, expire, revoke existing sessions and never send planner data',async()=>{
 const t=setup(),choices={version:1,read:['life','fitness'],write:['life'],analysis:['fitness'],contextPlanning:false,conversation:false,workflows:false};
 const blank=await t.run('preferences',{});assert.deepEqual(blank,{state:'preferences',version:'6.2.0',revision:null,choices:null,expiresAt:null});
 const prior=await t.start(['life'],['life']);
 const save={choices,expectedRevision:null,confirmed:true,consent:'native-preferences-v1'};
 for(const bad of [{...save,confirmed:false},{...save,uid:'other'},{...save,choices:{...choices,analysis:['wellness']}},{...save,choices:{...choices,read:['life','life']}},{...save,choices:{...choices,contextPlanning:true}}])await assert.rejects(t.run('preferences-save',bad));
 await assert.rejects(t.run('preferences-save',save,invited),e=>e.code==='insufficient_scope');
 const result=await t.run('preferences-save',save);assert.deepEqual(result.choices,choices);assert.equal(result.expiresAt,now0+30*86400000);
 assert.deepEqual(await t.run('preferences',{}),result);
 assert.equal(t.calls.length,0);
 await assert.rejects(t.ask(prior.session),e=>e.code==='native_session_expired');
 await assert.rejects(t.run('preferences-save',save),e=>e.code==='native_preferences_changed');
 const empty=await t.start([],[]);await assert.rejects(t.run('read',{session:empty.session,request:{kind:'read',category:'life'}}),e=>e.code==='insufficient_scope');
 const current=await t.start(['life'],[]);
 const next={...save,expectedRevision:result.revision,choices:null};
 const both=await Promise.allSettled([t.run('preferences-save',next),t.run('preferences-save',next)]);
 assert.equal(both.filter(x=>x.status==='fulfilled').length,1);
 assert.equal((await t.run('preferences',{})).choices,null);await assert.rejects(t.ask(current.session),e=>e.code==='native_session_expired');
 const forgotten=await t.run('preferences',{}),saved=await t.run('preferences-save',{...save,expectedRevision:forgotten.revision});t.advance(30*86400000+1);
 const expired=await t.run('preferences',{});assert.equal(expired.choices,null);assert.equal(expired.revision,saved.revision);
 assert.equal(t.calls.length,0);
});
test('existing verified owner authentication may start a new bounded session days later',async()=>{
 const t=setup();t.advance(3*86400000);
 const s=await t.start(['life'],[]);assert.equal(s.expiresAt,now0+3*86400000+600000);
 assert.equal((await t.run('read',{session:s.session,request:{kind:'read',category:'life'}})).state,'read');
 t.advance(600001);await assert.rejects(t.ask(s.session),e=>e.code==='native_session_expired');
});
