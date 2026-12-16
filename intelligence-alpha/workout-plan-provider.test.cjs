'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {authorizeWorkoutPlan,buildWorkoutPlanRequest,parseWorkoutPlan,requestWorkoutPlan}=require('./workout-plan-provider.cjs');
const today='2026-12-15',now=Date.parse(today+'T18:00:00Z'),email='tester@example.invalid',auth={uid:'owner',token:{email,email_verified:true,firebase:{sign_in_provider:'google.com'}}};
const payload={message:'Plan a 30-minute push workout',date:today,today,mode:'create',consent:'workout-plan-v1'};
const e={name:'Easy walk',block:'Warmup',sets:1,reps:'5 min',rest:'—',trackingType:'duration',completionMode:'single',superset:''};
test('workout plan generation requires owner, explicit exact consent and current/future date; only request/date/mode sent',()=>{
 const selected=authorizeWorkoutPlan(auth,payload,email,now);assert.deepEqual(selected,{message:payload.message,date:today,today,mode:'create'});
 for(const invalid of [{...payload,consent:'no'},{...payload,planner:{secret:true}},{...payload,date:'2026-12-14'},{...payload,message:'email me at test@example.invalid'},{...payload,mode:'upsert'}])assert.throws(()=>authorizeWorkoutPlan(auth,invalid,email,now));
 assert.throws(()=>authorizeWorkoutPlan(null,payload,email,now));
 const body=buildWorkoutPlanRequest({...selected,planner:{secret:true}});assert.deepEqual(JSON.parse(body.input),{request:payload.message,date:today,mode:'create'});assert.equal(body.store,false);assert.equal(body.tools,undefined);
});
test('workout draft validates exact schema, cannot inject writes or alter date/mode, and returns safe clarification enums',()=>{
 const good={kind:'plan',title:'Push',exercises:[e]},result=parseWorkoutPlan(JSON.stringify(good),payload,now);
 assert.equal(result.command.type,'plan_workout');assert.equal(result.command.date,today);assert.equal(result.command.mode,'create');assert.equal(result.command.exercises[0].name,e.name);
 assert.deepEqual(parseWorkoutPlan(JSON.stringify({kind:'clarify',reason:'saved_template'}),payload,now),{kind:'clarify',reason:'saved_template'});
 for(const bad of [{...good,date:'2026-12-14'},{...good,confirm:true},{...good,exercises:[{...e,done:true}]},{...good,exercises:[{...e,sets:0}]},{kind:'clarify',reason:'arbitrary'}])assert.throws(()=>parseWorkoutPlan(JSON.stringify(bad),payload,now),{code:'invalid-plan'});
});
test('provider adapter returns a validated workout draft only',async()=>{
 const result=await requestWorkoutPlan(payload,{now,apiKey:'fake-test-key',fetchImpl:async(url,options)=>{
  assert.equal(url,'https://api.openai.com/v1/responses');assert.deepEqual(JSON.parse(JSON.parse(options.body).input),{request:payload.message,date:today,mode:'create'});
  return {ok:true,json:async()=>({status:'completed',output:[{type:'message',role:'assistant',content:[{type:'output_text',text:JSON.stringify({kind:'plan',title:'Push',exercises:[e]})}]}]})};
 }});
 assert.equal(result.mode,'workout-draft');assert.equal(result.result.command.exercises[0].sets,1);
});
