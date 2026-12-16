'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {authorizePlanContextPreview,fieldsFor,buildPlanContext,digest,verifyPlanContext}=require('./workout-plan-context.cjs');
const {authorizeWorkoutPlan,buildWorkoutPlanRequest}=require('./workout-plan-provider.cjs');
const today='2026-12-15',date='2026-12-16',now=Date.parse(today+'T18:00:00Z'),email='tester@example.invalid',auth={uid:'owner',token:{email,email_verified:true,firebase:{sign_in_provider:'google.com'}}};
const choice={today,date,mode:'create',scopes:['history','schedule']};
const exercise={id:'internal-bench-id',name:'Bench press',sets:4,reps:'10 reps',block:'Lift',notes:'PRIVATE notes'};
const planner={workoutLogs:{'2026-12-14':{title:'Push',status:'finished',notes:'PRIVATE personal notes',exercises:[exercise,{name:99,sets:1},{id:'private-ex',name:'test@example.invalid',sets:1}],sets:{'internal-bench-id':[{done:true,weight:135,actualReps:10,notes:'PRIVATE set'},{done:false,weight:999},{done:true,weight:140,actualReps:8}],'private-ex':[{done:true}]}},'2026-12-13':{title:'Not logged',exercises:[exercise],sets:{}},'2026-12-12':{dayType:'rest',exercises:[],status:'finished'},'2026-12-16':{title:'Pull upcoming',exercises:[{name:'Cable row',sets:3,reps:'12 reps'}],sets:{}},'2026-12-17':{title:'Paused secret',exercises:[exercise]},'2026-11-30':{title:'Old secret',status:'finished',exercises:[exercise]}},workoutRemovedDates:{'2026-12-17':true},trainingRestDays:{'2026-12-18':{private:'PRIVATE'}},workoutTemplates:{Wednesday:{title:'Upper body',exercises:[exercise]}},healthSnapshot:{sensitive:'PRIVATE'},groceries:['PRIVATE']};
test('context review owner-only, exact consent and selection with narrow masks',()=>{
 assert.deepEqual(authorizePlanContextPreview(auth,{...choice,review:true},email,now),choice);
 for(const bad of [{...choice,review:false},{...choice,review:true,uid:'other'},{...choice,scopes:['nutrition'],review:true},{...choice,scopes:['history','history'],review:true}])assert.throws(()=>authorizePlanContextPreview(auth,bad,email,now));
 assert.throws(()=>authorizePlanContextPreview(null,{...choice,review:true},email,now));
 assert.deepEqual(fieldsFor(['history']),['data.workoutLogs','data.workoutRemovedDates']);
 assert.deepEqual(fieldsFor(['schedule']),['data.workoutLogs','data.workoutRemovedDates','data.trainingRestDays','data.workoutTemplates']);
});
test('bounded history uses checked actuals only and distinguishes the dated schedule from recorded training',()=>{
 const ctx=buildPlanContext(planner,choice),s=JSON.stringify(ctx);
 for(const text of ['Bench press','135 lb','140 lb','10 reps','Recorded rest','Push','Pull upcoming','Scheduled rest','Workout delivery paused','Wednesday starting template','Upper body'])assert.ok(s.includes(text),text);
 for(const text of ['PRIVATE','internal-bench-id','test@example.invalid','999','Not logged','Paused secret','Old secret'])assert.ok(!s.includes(text),text);
 assert.ok(!JSON.stringify(ctx.groups[0]).includes('Pull upcoming'));assert.ok(!JSON.stringify(ctx.groups[1]).includes('135 lb'));
 assert.equal(ctx.groups.length,2);
 const history=buildPlanContext(planner,{...choice,scopes:['history']});assert.equal(history.groups.length,1);assert.ok(!JSON.stringify(history).includes('Pull upcoming'));
});
test('digest binds date/mode and exact reduced records, not excluded notes and unrelated modules',()=>{
 const before=buildPlanContext(planner,choice),hash=digest(before),changed=structuredClone(planner);
 changed.workoutLogs['2026-12-14'].notes='changed';changed.groceries=[];assert.equal(digest(buildPlanContext(changed,choice)),hash);
 changed.workoutLogs['2026-12-14'].sets['internal-bench-id'][0].weight=150;
 assert.throws(()=>verifyPlanContext(buildPlanContext(changed,choice),hash),{code:'failed-precondition'});
 assert.throws(()=>verifyPlanContext(buildPlanContext(planner,{...choice,mode:'replace'}),hash),{code:'failed-precondition'});
 assert.throws(()=>verifyPlanContext(buildPlanContext(planner,{...choice,date:'2026-12-17'}),hash),{code:'failed-precondition'});
 assert.equal(verifyPlanContext(before,hash),before);
});
test('provider only receives the reviewed reduced context, request and selected date/mode; no client-supplied records',()=>{
 const ctx=buildPlanContext(planner,choice),payload={...choice,message:'Plan a workout based on my recent training',consent:'workout-plan-context-v1',digest:digest(ctx)};
 const approved=authorizeWorkoutPlan(auth,payload,email,now);
 for(const bad of [{...payload,digest:'fake'},{...payload,context:planner},{...payload,scopes:[]},{...payload,consent:'workout-plan-v1'}])assert.throws(()=>authorizeWorkoutPlan(auth,bad,email,now));
 const body=buildWorkoutPlanRequest(approved,undefined,ctx);
 assert.deepEqual(JSON.parse(body.input),{request:payload.message,date,mode:'create',reviewedTraining:ctx});assert.equal(body.store,false);assert.equal(body.tools,undefined);
 assert.ok(!body.input.includes('PRIVATE'));assert.ok(!body.input.includes(payload.digest));
});
test('record volume is bounded and unknown logs are not treated as completed',()=>{
 const p={workoutLogs:{},workoutTemplates:{}};
 for(let i=0;i<14;i++){
  const d=new Date(Date.parse(today+'T00:00:00Z')-i*86400000).toISOString().slice(0,10);
  p.workoutLogs[d]={status:'finished',exercises:Array.from({length:24},(_,j)=>({id:String(j),name:'Exercise '+j,sets:20})),sets:Object.fromEntries(Array.from({length:24},(_,j)=>[String(j),Array.from({length:20},()=>({done:true,weight:1,actualReps:2}))]))};
 }
 const c=buildPlanContext(p,{...choice,scopes:['history']});assert.equal(c.groups[0].rows.length,60);assert.ok(!JSON.stringify(c).includes('set 17:'));assert.ok(JSON.stringify(c).length<15000);
});
