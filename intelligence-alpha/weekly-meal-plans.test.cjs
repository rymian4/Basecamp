'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {authorizeMealPlan,buildMealPlanRequest,parseMealPlan,requestMealPlan}=require('./meal-plan-provider.cjs');
const {authorizeMealContextPreview,buildMealContext,digest,verifyMealContext}=require('./meal-plan-context.cjs');
const {validateCommand,fieldsFor,createReview,confirmPlan}=require('./action-provider.cjs');
const today='2026-12-15',date='2026-12-16',end='2026-12-18',dates=[date,'2026-12-17',end],now=Date.parse(today+'T18:00:00Z'),id='12345678-1234-4234-9234-123456789abc';
const email='tester@example.invalid',auth={uid:'owner',token:{email,email_verified:true,firebase:{sign_in_provider:'google.com'}}};
const mealTypes=['Lunch','Dinner'],payload={message:'Plan three days of meals.',date,end,today,mealTypes,consent:'daily-meal-plan-v1'};
const recipe={servings:2,portion:1,ingredients:[{name:'Rice',quantity:2,unit:'cup',category:'Bread & grains'}],instructions:'Cook and serve.'};
const saved={name:'Saved soup',mealType:'Lunch',recipe,notes:'Private directions',calories:430,macroSource:'label'};
const draft={kind:'plan',recipes:[{name:'Rice bowl',recipe},{name:'Vegetable soup',recipe}],days:dates.map(date=>({date,meals:mealTypes.map((mealType,choice)=>({mealType,choice}))}))};
const command=parseMealPlan(JSON.stringify(draft),payload,now).command;
const planner={groceries:[],mealLibrary:{saved},mealEntries:{[date+'|1']:{name:'Existing eaten lunch',status:'eaten'},[date+'|3']:{name:'Existing dinner',status:'planned'},[dates[1]+'|1']:{name:'Prepared lunch',status:'planned'},[dates[1]+'|3']:{name:'Original dinner',status:'planned'},[end+'|1']:{name:'Another lunch',status:'planned'}},prepMealChecks:{[dates[1]+'|1']:'prep-marker'}};
test('weekly authorization validates two to seven dates, preserves daily bounds and model input contains only approved fields',()=>{
 const p=authorizeMealPlan(auth,payload,email,now);assert.deepEqual(p,{message:payload.message,date,end,today,mealTypes});
 for(const value of [{...payload,end:date},{...payload,end:'2026-12-23'},{...payload,date:'2026-12-28',end:'2026-12-29'},{...payload,end:'2026-02-31'},{...payload,mealTypes:['Lunch','Lunch']},{...payload,planner:{}},{...payload,message:'Plan a weight loss diet'}])assert.throws(()=>authorizeMealPlan(auth,value,email,now));
 const next={...payload,date:'2026-12-21',end:'2026-12-27'};assert.equal(authorizeMealPlan(auth,next,email,now).end,next.end);
 assert.throws(()=>authorizeMealPlan(null,payload,email,now),{code:'unauthenticated'});
 const body=buildMealPlanRequest(p);assert.deepEqual(JSON.parse(body.input),{request:payload.message,dates,mealTypes,mode:'fill'});assert.equal(body.store,false);assert.equal(body.tools,undefined);assert.equal(body.max_output_tokens,10000);
});
test('catalog draft expands reviewed dates and exact slots, no injected recipe fields or unapproved saved meals',()=>{
 assert.equal(command.type,'plan_weekly_meals');assert.equal(command.mode,'fill');assert.equal(command.days.length,3);assert.deepEqual(command.days[0].meals[0],{mealType:'Lunch',name:'Rice bowl',recipe});
 const bad=structuredClone(draft);bad.days[1].meals[1].choice=100;
 for(const value of [bad,{...draft,days:draft.days.slice(1)},{...draft,days:[...draft.days].reverse()},{...draft,recipes:[...draft.recipes,{savedMeal:'Saved soup'}]},{...draft,recipes:[{savedMeal:'Saved soup'},draft.recipes[1]]},{...draft,recipes:[{...draft.recipes[0],calories:100},draft.recipes[1]]},{...draft,recipes:[{...draft.recipes[0],recipe:{...recipe,instructions:'Restrict calories.'}},draft.recipes[1]]}])assert.throws(()=>parseMealPlan(JSON.stringify(value),payload,now),{code:'invalid-plan'});
 const c=buildMealContext(planner,{...payload,scopes:['library']});
 const reused=parseMealPlan(JSON.stringify({...draft,recipes:[{savedMeal:'Saved soup'},draft.recipes[1]]}),payload,now,c);
 assert.deepEqual(reused.command.days[2].meals[0],{mealType:'Lunch',savedMeal:'Saved soup'});
 assert.deepEqual(fieldsFor(reused.command),['data.mealEntries','data.mealLibrary']);
});
test('weekly reviewed context binds the end date and statuses while omitting notes/macros/record IDs',()=>{
 const choice={date,end,today,mealTypes,scopes:['library','schedule']};
 assert.deepEqual(authorizeMealContextPreview(auth,{...choice,review:true},email,now),choice);
 const c=buildMealContext(planner,choice),serialized=JSON.stringify(c);assert.equal(c.end,end);assert.equal(c.groups[1].category,'Meals on selected dates');assert.ok(serialized.includes('2026-12-18 · Lunch'));assert.ok(!serialized.includes('Private directions'));assert.ok(!serialized.includes('430'));
 for(const change of [{...choice,end:dates[1]},{...choice,mode:'replace'}])assert.throws(()=>verifyMealContext(buildMealContext(planner,change),digest(c)),{code:'failed-precondition'});
 const changed=structuredClone(planner);changed.mealEntries[end+'|1'].status='eaten';assert.throws(()=>verifyMealContext(buildMealContext(changed,choice),digest(c)),{code:'failed-precondition'});
});
test('one reviewed multi-day fill appends missing slots only; mode replacement protects eaten/prepared/missing',()=>{
 const r=createReview(command,planner,now,id);assert.equal(r.summary.days.length,3);assert.equal(r.summary.days[0].meals[0].kind,'keep');
 const result=confirmPlan(r.record,id,command,planner,now+1);assert.equal(result.writes.length,1);assert.match(result.writes[0].path[2],/^2026-12-18\|extra-/);assert.equal(result.writes[0].value.status,'planned');assert.equal(result.writes[0].value.calories,undefined);
 assert.deepEqual(confirmPlan(result.record,id,command,planner,now+2),{replayed:true});
 const replace=validateCommand({...command,mode:'replace'},now),p=createReview(replace,planner,now,id);
 assert.deepEqual(p.summary.days.map(d=>d.meals.map(m=>m.kind)),[['keep','replace'],['keep','replace'],['replace','keep']]);
 assert.deepEqual(confirmPlan(p.record,id,replace,planner,now+1).writes.map(w=>w.path[2]),[date+'|3',dates[1]+'|3',end+'|1']);
 assert.throws(()=>confirmPlan(p.record,id,replace,{...planner,prepMealChecks:{...planner.prepMealChecks,[date+'|3']:'prep'}},now+1),{code:'failed-precondition'});
 const changed=structuredClone(planner);changed.mealEntries[end+'|3']={name:'Intervening dinner',status:'planned'};
 assert.throws(()=>confirmPlan(r.record,id,command,changed,now+1),{code:'failed-precondition'});
 assert.throws(()=>createReview(command,changed,now,id),{code:'already-exists'});
});
test('weekly command cannot inject fields or change the reviewed dates, duplicate slots or omit days',()=>{
 for(const c of [{...command,days:command.days.slice(1)},{...command,days:[...command.days].reverse()},{...command,mode:'overwrite'},{...command,days:command.days.map(d=>({...d,meals:[{...d.meals[0],status:'eaten'},d.meals[1]]}))},{...command,days:command.days.map(d=>({...d,meals:[d.meals[0],d.meals[0]]}))}])assert.throws(()=>validateCommand(c,now),{code:'invalid-argument'});
});
test('single provider call expands catalog and does not forward full planner records',async()=>{
 let calls=0;
 const response=await requestMealPlan(payload,{now,apiKey:'fake-key',fetchImpl:async(url,o)=>{
  calls++;assert.deepEqual(JSON.parse(JSON.parse(o.body).input).dates,dates);
  return {ok:true,json:async()=>({status:'completed',output:[{type:'message',role:'assistant',content:[{type:'output_text',text:JSON.stringify(draft)}]}]})};
 }});
 assert.equal(calls,1);assert.equal(response.result.command.days.length,3);
});
