'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {COLLECTION,defaultConfig,validateConfig,localClock,due,settings,claim,finish,makeResult,dispatch}=require('./automation-provider.cjs');
const {MEMBERS}=require('./beta-membership.cjs');
const now=Date.parse('2026-12-16T13:15:00Z'),owner='owner@example.com',allow=owner+',friend@example.com,other@example.com';
const auth=(uid,email)=>({uid,token:{email,email_verified:true,firebase:{sign_in_provider:'google.com'}}});
function fake(){
 const map=new Map(),reads=[],writes=[];
 class Ref{
  constructor(path){this.path=path;this.id=path.split('/').at(-1);}
  collection(name){return new Col(this.path+'/'+name);}
 }
 class Col{
  constructor(path){this.path=path;}
  doc(id){return new Ref(this.path+'/'+id);}
  where(field,op,val){assert.equal(op,'==');return {limit:n=>({get:async()=>({docs:[...map].filter(([k,v])=>k.startsWith(this.path+'/')&&v[field]===val).slice(0,n).map(([k])=>snap(new Ref(k)))})})};}
 }
 const snap=r=>({ref:r,exists:map.has(r.path),data:()=>structuredClone(map.get(r.path))});
 const db={collection:n=>new Col(n),runTransaction:async f=>f({get:async r=>{reads.push(r.path);return snap(r)},set:(r,value)=>{writes.push(r.path);map.set(r.path,structuredClone(value));}}),getAll:async(r,opts)=>{reads.push([r.path,opts.fieldMask]);return [snap(r)]}};
 return {db,map,reads,writes};
}
const cfg=()=>{const c=defaultConfig();c.timeZone='America/Denver';c.workout={enabled:true,days:[3],hour:6,message:'45 minute dumbbell workout',history:true};c.focus={enabled:true,hour:6,scopes:['life']};return c;};
const save=(db,a,config,revision=0)=>settings({db,auth:a,data:{op:'save',consent:'automation-v1',revision,config},allow,owner,now});
const get=(db,a)=>settings({db,auth:a,data:{op:'get'},allow,owner,now});
const key=uid=>COLLECTION+'/'+uid;
const exercise={name:'Stationary bike',block:'Warmup',sets:1,reps:'5 min',rest:'-',trackingType:'duration',completionMode:'single',superset:''};
const draft=(payload)=>({mode:'workout-draft',result:{kind:'plan',command:{type:'plan_workout',...payload,title:'Easy session',exercises:[exercise]}}});
const workoutDraft=(p)=>({mode:'workout-draft',result:{kind:'plan',command:{type:'plan_workout',date:p.date,today:p.today,mode:p.mode,title:'Easy session',exercises:[exercise]}}});
test('time-zone dates and duplicate local hours including DST fall-back, settings bounds',()=>{
 assert.deepEqual(localClock(now,'America/Denver'),{date:'2026-12-16',hour:6,day:3});
 const c=validateConfig(cfg(),now);assert.equal(due(c,null,'workout',now),'2026-12-16');assert.equal(due(c,{key:'2026-12-16'},'workout',now),null);
 assert.equal(due(c,{key:'2026-12-17'},'workout',now),null);
 const fall=cfg();fall.workout.hour=1;fall.workout.days=[0];
 const first=Date.parse('2026-11-01T07:15:00Z'),second=Date.parse('2026-11-01T08:15:00Z');
 assert.equal(due(fall,null,'workout',first),'2026-11-01');assert.equal(due(fall,{key:'2026-11-01'},'workout',second),null);
 assert.throws(()=>validateConfig({...cfg(),timeZone:'not/a_zone'},now));assert.throws(()=>validateConfig({...cfg(),uid:'victim'},now));
 const bad=cfg();bad.meals.enabled=true;bad.meals.message='fasting and eat as little as possible';assert.throws(()=>validateConfig(bad,now));
 bad.meals.message='Pasta and vegetables';bad.meals.days=[0,1];assert.throws(()=>validateConfig(bad,now));
});
test('settings require verified invite and active membership, use only token UID, prevent stale edits',async()=>{
 const {db,map}=fake(),friend=auth('friend','friend@example.com'),other=auth('other','other@example.com');
 await assert.rejects(get(db,friend),{code:'permission-denied'});map.set(MEMBERS+'/friend',{active:true});map.set(MEMBERS+'/other',{active:true});
 const empty=await get(db,friend);assert.equal(empty.revision,0);assert.ok(Object.values(empty.config).filter(v=>typeof v==='object').every(v=>!v.enabled));
 await assert.rejects(settings({db,auth:{...friend,token:{...friend.token,email_verified:false}},data:{op:'get'},allow,owner,now}),{code:'permission-denied'});
 await assert.rejects(settings({db,auth:friend,data:{op:'get',uid:'other'},allow,owner,now}),{code:'invalid-argument'});
 const saved=await save(db,friend,cfg());assert.equal(saved.revision,1);assert.equal(saved.config.workout.enabled,true);assert.equal((await get(db,other)).revision,0);assert.equal(map.has(key('other')),false);
 await assert.rejects(save(db,friend,cfg(),0),{code:'failed-precondition'});assert.equal(map.get(key('friend')).email,'friend@example.com');
});
test('dispatch never changes a planner; separate user, selected records, one run for each date, skip existing workouts',async()=>{
 const {db,map,reads,writes}=fake(),friend=auth('friend','friend@example.com'),other=auth('other','other@example.com');
 map.set(MEMBERS+'/friend',{active:true});map.set(MEMBERS+'/other',{active:true});
 const p='users/friend/planner/main',o='users/other/planner/main';
 map.set(p,{data:{todoItems:{a:{id:'a',title:'Friend task',type:'task',dueDate:'2026-12-16'}},workoutLogs:{},workoutRemovedDates:{},trainingRestDays:{}}});
 map.set(o,{data:{workoutLogs:{'2026-12-16':{title:'Existing'}}}});
 const before=structuredClone(map.get(p)),beforeOther=structuredClone(map.get(o));
 await save(db,friend,cfg());await save(db,other,cfg());
 let calls=0,reserves=0,contextReads=[];
 const deps={accountCurrent:async()=>true,reserve:async a=>{assert.equal(a.uid,'friend');reserves++;},workoutContext:async(uid,selection)=>{contextReads.push([uid,selection.scopes]);return {groups:[]};},mealContext:async()=>assert.fail(),workout:async (payload,extra)=>{calls++;assert.equal(extra.context.groups.length,0);return workoutDraft(payload);},meal:async()=>assert.fail()};
 const r=await dispatch({db,allow,owner,dependencies:deps,clock:()=>now});
 assert.equal(r.processed,4);assert.equal(calls,1);assert.equal(reserves,1);assert.deepEqual(contextReads,[['friend',['history']]]);
 const state=await get(db,friend);assert.equal(state.runs.workout.status,'ready');assert.equal(state.runs.workout.command.mode,'create');assert.equal(state.runs.focus.status,'ready');
 assert.equal((await get(db,other)).runs.workout.status,'existing');assert.deepEqual(map.get(p),before);assert.deepEqual(map.get(o),beforeOther);assert.ok(writes.every(w=>w.startsWith(COLLECTION+'/')));
 assert.ok(reads.some(r=>Array.isArray(r)&&r[0]===p&&r[1].includes('data.todoItems')&&!r[1].includes('data.mealEntries')));
 await dispatch({db,allow,owner,dependencies:deps,clock:()=>now+15*60000});assert.equal(calls,1);
});
test('claim fencing and revocation before provider call or result storage',async()=>{
 const {db,map}=fake(),a=auth('friend','friend@example.com');map.set(MEMBERS+'/friend',{active:true});map.set('users/friend/planner/main',{data:{}});
 const config=cfg();await save(db,a,config);const ref=db.collection(COLLECTION).doc('friend');
 const job=await claim({db,ref,kind:'workout',allow,owner,now});assert.ok(job);
 assert.equal(await claim({db,ref,kind:'workout',allow,owner,now}),null);
 let provider=0;const off=structuredClone(config);off.workout.enabled=false;
 const denied=await makeResult(job,{db,now,accountCurrent:async()=>false,reserve:async()=>assert.fail(),workout:async()=>assert.fail()});assert.equal(denied.status,'changed');
 const result=await makeResult(job,{db,now,accountCurrent:async()=>true,workoutContext:async()=>({}),reserve:async()=>{await save(db,a,off,1)},workout:async()=>{provider++;return workoutDraft({date:job.key,today:job.key,mode:'create'});}});
 assert.equal(result.status,'changed');assert.equal(provider,0);assert.equal(await finish({db,job,result:{status:'ready',command:{bad:true}},now}),false);
 const state=await get(db,a);assert.equal(state.runs.workout,undefined);
 await save(db,a,config,2);assert.equal(await claim({db,ref,kind:'workout',allow,owner,now}),null);
 map.set(MEMBERS+'/friend',{active:false});assert.equal(await claim({db,ref,kind:'focus',allow,owner,now}),null);
});
test('weekly meal draft generation selects tomorrow through seven days, existing quota and no history unless opted in',async()=>{
 const {db,map}=fake(),a=auth('friend','friend@example.com');map.set(MEMBERS+'/friend',{active:true});map.set('users/friend/planner/main',{data:{}});
 const c=defaultConfig();c.timeZone='America/Denver';c.meals={enabled:true,days:[3],hour:6,message:'Simple pasta dinners',weekly:true,mealTypes:['Dinner'],history:false};await save(db,a,c);
 const job=await claim({db,ref:db.collection(COLLECTION).doc('friend'),kind:'meals',allow,owner,now});
 let called=0;const result=await makeResult(job,{db,now,accountCurrent:async()=>true,reserve:async()=>{},mealContext:async()=>assert.fail(),meal:async(payload,extra)=>{
  called++;assert.equal(extra.context,null);assert.equal(payload.date,'2026-12-17');assert.equal(payload.end,'2026-12-23');assert.equal(payload.mode,'fill');return {result:{kind:'clarify',reason:'details'}};
 }});assert.equal(result.status,'clarify');assert.equal(called,1);
});

