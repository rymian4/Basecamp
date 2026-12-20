import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createNativeIntelligence,createNativeRouter} from './native-intelligence.mjs';
import {createScopedActions,createScopedReader} from './scope-routing.mjs';
import {fixture} from './test-fixture.mjs';
import {conversationSchema} from './native-conversation.mjs';
const today='2026-12-19',tomorrow='2026-12-20',now=Date.parse(today+'T23:00:00Z'),who={uid:'fixture-owner',accountMode:'owner',authTime:Math.floor(now/1000)};
const recipe={servings:1,portion:1,ingredients:[{name:'Rice',quantity:1,unit:'cup',category:'Bread & grains'}],instructions:'Cook rice.'},meal={mealType:'Lunch',name:'Rice bowl',recipe};
const daySpec={kind:'draft_plan',domain:'nutrition',date:tomorrow,mode:'fill',mealTypes:['Lunch'],history:['nutrition']};
const weeklySpec={kind:'draft_week',domain:'nutrition',date:tomorrow,end:'2026-12-22',mode:'fill',mealTypes:['Lunch'],history:['nutrition']};
const workout={kind:'draft_plan',domain:'fitness',date:tomorrow,mode:'create',history:['fitness']};
const exercise={name:'Walk',block:'Warmup',sets:1,reps:'5 min',rest:'',trackingType:'completion',completionMode:'single',superset:''};
const encode=v=>v===null?{nullValue:null}:typeof v==='string'?{stringValue:v}:typeof v==='boolean'?{booleanValue:v}:typeof v==='number'?Number.isInteger(v)?{integerValue:String(v)}:{doubleValue:v}:Array.isArray(v)?{arrayValue:{values:v.map(encode)}}:{mapValue:{fields:Object.fromEntries(Object.entries(v).map(([k,x])=>[k,encode(x)]))}};
function setup({spec=daySpec,changeDuringRevision=false,invalidRevision=false}={}){
 const f=fixture(),calls=[],patches=[],data={mealEntries:{[today+'|1']:{name:'Previous lunch',mealType:'Lunch',status:'eaten',calories:500,recipe,notes:'PRIVATE NOTES'}},prepMealChecks:{},workoutLogs:{},workoutRemovedDates:{},trainingRestDays:{}};let selection=spec,active=who,time=now;
 const path='projects/basecamp-app-beta/databases/(default)/documents/users/'+who.uid+'/planner/main',updateTime=today+'T22:00:00Z';
 const fetchImpl=async(u,o)=>{assert.equal(u.pathname,'/v1/'+path);if(o.method==='GET')return Response.json({name:path,updateTime,fields:{data:encode(data)}});patches.push({mask:u.searchParams.getAll('updateMask.fieldPaths'),fields:JSON.parse(o.body).fields});return Response.json({name:path,updateTime})};
 const actions=createScopedActions({store:f.store,getToken:async()=> 'fixture',clock:()=>time,fetchImpl});
 const reader=createScopedReader({getToken:async()=> 'fixture',clock:()=>time,fetchImpl});
 const route=async p=>{calls.push(p);if(p.revision){
  if(changeDuringRevision)data.mealEntries[tomorrow+'|1']={name:'Newly saved lunch',mealType:'Lunch',status:'planned'};
  if(invalidRevision)return {kind:'draft',plan:{meals:[{...meal,mealType:'Dinner'}]}};
  const plan=structuredClone(p.revision.plan);if(plan.meals)plan.meals[0].name='Revised rice bowl';else if(plan.exercises)plan.exercises[0].reps='7 min';else if(plan.days[0].meals)plan.days[0].meals[0].name='Revised weekly meal';else plan.days[0].exercises[0].reps='7 min';return {kind:'draft',plan}
 }
 if(p.planning){if(selection.kind==='draft_workout_week')return {kind:'draft',plan:{days:Array.from({length:3},()=>({title:'Fixture workout',exercises:[exercise]}))}};if(selection.kind==='draft_week')return {kind:'draft',plan:{days:Array.from({length:3},()=>({meals:[meal]}))}};if(selection.domain==='fitness')return {kind:'draft',plan:{title:'Fixture workout',exercises:[exercise]}};return {kind:'draft',plan:{meals:[meal]}}}
 return selection};
 const svc=createNativeIntelligence({store:f.store,reader,actions,calendar:{},route,clock:()=>time});
 const run=(path,body)=>svc({path,body,who,verify:async()=>active});
 const start=(opts={})=>run('session',{read:['nutrition','fitness'],write:['nutrition','fitness'],analysis:['nutrition','fitness'],analysisConsent:'native-context-v1',contextPlanning:true,planningConsent:'native-planning-v1',workflows:false,confirmed:true,timeZone:'America/Denver',consent:'native-session-v1',...opts});
 const ask=(s,message='Draft a meal plan for review',extra={})=>run('ask',{session:s.session,message,consent:'native-prompt-v1',...extra});
 const review=(s,r)=>({session:s.session,reviewId:r.reviewId,command:r.command});
 return {data,calls,patches,f,start,ask,run,review,select:x=>selection=x,disable:()=>active=null,advance:n=>time+=n,
 revise:(s,r,over={})=>run('revise',{...review(s,r),message:'Revise the draft',consent:'native-revision-v1',...over}),confirm:(s,r)=>run('confirm',{...review(s,r),confirmed:true})}
}
test('conversation is explicit, bounded, not stored by server, and never adds scopes or confirmation',async()=>{
 const t=setup({spec:{kind:'answer',text:'Helpful answer'}}),history=[{user:'Explain meal prep',assistant:'A general explanation'}];
 await assert.rejects(t.start({conversation:true}));
 const s=await t.start();await assert.rejects(t.ask(s,'Tell me more',{conversation:history}),e=>e.code==='native_conversation_permission_required');assert.equal(t.calls.length,0);
 const u=setup({spec:{kind:'answer',text:'Helpful answer'}}),us=await u.start({conversation:true,conversationConsent:'native-conversation-v1'});assert.equal(us.conversation,true);
 const a=await u.ask(us,'Tell me more',{conversation:history});assert.equal(a.state,'answer');assert.deepEqual(u.calls[0].conversation,history);assert.equal(u.patches.length,0);
 assert.ok(!JSON.stringify([...u.f.data.values()]).includes('Explain meal prep'));
 for(const h of [[{user:'x',assistant:'y',records:{}}],Array(5).fill(history[0]),[{user:'password: secret',assistant:'ok'}],[{user:'x',assistant:'y'.repeat(801)}]])assert.equal(conversationSchema.safeParse(h).success,false);
 let body;const provider=createNativeRouter({apiKey:()=> 'fixture',fetchImpl:async(_,o)=>{body=JSON.parse(o.body);return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:'{"kind":"answer","text":"Helpful answer"}'}]}]})}});
 await provider(u.calls[0]);assert.equal(body.store,false);assert.equal(body.tools,undefined);assert.deepEqual(JSON.parse(body.input.split('Input data: ')[1]).conversation,history);
});
test('native actual scoped action adapter retires exact unsaved meal/workout review and only new draft can save',async()=>{
 for(const spec of [daySpec,workout]){
  const t=setup({spec}),s=await t.start(),r=await t.ask(s);assert.equal(r.refinable,true);assert.equal(t.patches.length,0);
  const revised=await t.revise(s,r);assert.equal(revised.revised,true);assert.notEqual(revised.reviewId,r.reviewId);assert.equal(revised.command.date,r.command.date);assert.notDeepEqual(revised.command,r.command);assert.equal(t.patches.length,0);
  assert.equal(t.calls.at(-1).revision.date,r.command.date);assert.equal(t.calls.at(-1).revision.plan.type,undefined);
  await assert.rejects(t.confirm(s,r),e=>e.code==='review_invalid_expired_or_used');await assert.rejects(t.revise(s,r));
  assert.equal((await t.confirm(s,revised)).state,'saved');assert.equal(t.patches.length,1);await assert.rejects(t.confirm(s,revised));
 }
});
test('revision rejects foreign session, injected command, concurrent change, failed output; discard invalidates exact old review',async()=>{
 const t=setup(),s=await t.start(),r=await t.ask(s);const other=await t.start();
 await assert.rejects(t.revise(other,r));await assert.rejects(t.revise(s,r,{command:{...r.command,date:today}}));
 assert.equal((await t.run('discard',t.review(s,r))).state,'discarded');await assert.rejects(t.confirm(s,r));assert.equal(t.patches.length,0);
 for(const opt of [{changeDuringRevision:true},{invalidRevision:true}]){
  const u=setup(opt),us=await u.start(),ur=await u.ask(us);await assert.rejects(u.revise(us,ur));await assert.rejects(u.confirm(us,ur));assert.equal(u.patches.length,0)
 }
});
test('weekly plan creates exact dated slots in a single patch preserving existing meals and other dates; revision keeps same range',async()=>{
 const t=setup({spec:weeklySpec});t.data.mealEntries[tomorrow+'|1']={name:'Existing lunch',mealType:'Lunch',status:'planned'};
 const s=await t.start(),r=await t.ask(s,'Draft lunches for three days');assert.equal(r.command.type,'plan_weekly_meals');assert.equal(r.preview.days[0].meals[0].kind,'keep');assert.equal(r.preview.days[1].meals[0].kind,'add');
 const planning=t.calls[1].planning;assert.equal(planning.target.records.days[0].meals[0].name,'Existing lunch');assert.ok(!JSON.stringify(planning).includes('PRIVATE NOTES'));assert.ok(!JSON.stringify(planning).includes('500'));
 assert.equal(planning.history[0].records.days.at(-1).meals[0].name,'Previous lunch');
 const v=await t.revise(s,r);assert.deepEqual(v.command.days.map(d=>d.date),r.command.days.map(d=>d.date));assert.equal(v.command.mode,'fill');await assert.rejects(t.confirm(s,r));
 await t.confirm(s,v);assert.equal(t.patches.length,1);const mask=t.patches[0].mask;assert.equal(mask.length,3);assert.ok(mask[0].includes('2026-12-21|'));assert.ok(mask[1].includes('2026-12-22|'));assert.equal(mask[2],'updatedAt');
});
test('weekly target stale during generation or after review prevents writes; no consent means no data or draft call',async()=>{
 const t=setup({spec:weeklySpec}),s=await t.start({contextPlanning:false,planningConsent:undefined});await assert.rejects(t.ask(s),e=>e.code==='native_planning_permission_required');assert.equal(t.calls.length,1);assert.equal(t.patches.length,0);
 const u=setup({spec:weeklySpec}),us=await u.start(),r=await u.ask(us);u.data.mealEntries['2026-12-21|1']={name:'New lunch',mealType:'Lunch',status:'eaten'};await assert.rejects(u.confirm(us,r));assert.equal(u.patches.length,0);
});
test('week and revision wire payloads contain only pinned selections plus approved draft or contextual projection',async()=>{
 const t=setup({spec:weeklySpec}),s=await t.start(),r=await t.ask(s,'Draft three lunches');await t.revise(s,r);
 for(const request of [t.calls[1],t.calls[2]]){
  let body;
  const provider=createNativeRouter({apiKey:()=> 'fixture',fetchImpl:async(_,o)=>{body=JSON.parse(o.body);return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:'{"kind":"answer","text":"Clarify"}'}]}]})}});
  await provider(request);assert.equal(body.store,false);assert.equal(body.tools,undefined);assert.equal(body.max_output_tokens,7000);
  const data=JSON.parse(body.input.split('Input data: ')[1]);assert.deepEqual(Object.keys(data).sort(),['message',request.revision?'revision':'planning','timeZone','today'].sort());
  assert.ok(!JSON.stringify(data).includes('fixture-owner'));assert.ok(!JSON.stringify(data).includes('PRIVATE NOTES'));assert.ok(!JSON.stringify(data).includes(r.reviewId));
 }
});
test('concurrent revision and confirmation cannot both obtain the same review',async()=>{
 const t=setup(),s=await t.start(),r=await t.ask(s);
 const results=await Promise.allSettled([t.revise(s,r),t.confirm(s,r)]);assert.equal(results.filter(x=>x.status==='fulfilled').length,1);assert.ok(t.patches.length<=1);
});
test('multi-day workout creation, refinement and one atomic write to exact empty dates only',async()=>{
 const spec={kind:'draft_workout_week',domain:'fitness',date:tomorrow,end:'2026-12-22',mode:'create',history:['fitness']};
 const t=setup({spec}),s=await t.start(),r=await t.ask(s,'Draft three days of workouts');
 assert.equal(r.command.type,'plan_weekly_workouts');assert.equal(r.preview.days.length,3);assert.equal(t.patches.length,0);
 const rev=await t.revise(s,r);assert.equal(rev.command.days[0].exercises[0].reps,'7 min');assert.deepEqual(rev.command.days.map(d=>d.date),r.command.days.map(d=>d.date));
 await assert.rejects(t.confirm(s,r));await t.confirm(s,rev);
 assert.equal(t.patches.length,1);assert.deepEqual(t.patches[0].mask,['data.workoutLogs.`2026-12-20`','data.workoutLogs.`2026-12-21`','data.workoutLogs.`2026-12-22`','updatedAt']);
 for(const protectedKind of ['rest','planned','removed']){
  const u=setup({spec}),us=await u.start();
  if(protectedKind==='rest')u.data.trainingRestDays['2026-12-21']=true;
  if(protectedKind==='planned')u.data.workoutLogs['2026-12-21']={title:'Existing workout',status:'planned',exercises:[{...exercise,id:'a'}],sets:{}};
  if(protectedKind==='removed')u.data.workoutRemovedDates['2026-12-21']=true;
  await assert.rejects(u.ask(us,'Draft three days of workouts'));assert.equal(u.patches.length,0)
 }
 const u=setup({spec}),us=await u.start(),ur=await u.ask(us);u.data.trainingRestDays['2026-12-22']=true;await assert.rejects(u.confirm(us,ur));assert.equal(u.patches.length,0);
});
