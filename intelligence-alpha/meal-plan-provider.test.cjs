'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {authorizeMealPlan,buildMealPlanRequest,parseMealPlan,requestMealPlan}=require('./meal-plan-provider.cjs');
const today='2026-12-15',date='2026-12-16',now=Date.parse(today+'T18:00:00Z'),email='tester@example.invalid',auth={uid:'owner',token:{email,email_verified:true,firebase:{sign_in_provider:'google.com'}}};
const payload={message:'Plan tomorrow’s breakfast and lunch, easy recipes',date,today,mealTypes:['Breakfast','Lunch'],consent:'daily-meal-plan-v1'};
const recipe={servings:2,portion:1,ingredients:[{name:'Oats',quantity:1,unit:'cup',category:'Bread & grains'},{name:'Milk',quantity:2,unit:'cup',category:'Dairy & eggs'}],instructions:'Stir oats into milk and cook until tender.'};
const meals=[{mealType:'Breakfast',name:'Oatmeal',recipe},{mealType:'Lunch',name:'Soup',recipe:{...recipe,instructions:'Prepare soup and serve warm.'}}];
test('daily meal recipe generation requires verified owner, one date, explicit slots and consent; blocks restrictive requests',()=>{
 const approved=authorizeMealPlan(auth,payload,email,now);
 assert.deepEqual(approved,{message:payload.message,date,today,mealTypes:payload.mealTypes});
 for(const bad of [{...payload,consent:'no'},{...payload,planner:{secret:true}},{...payload,date:'2026-12-14'},{...payload,mealTypes:['Lunch','Lunch']},{...payload,mealTypes:['Snack']},{...payload,message:'test@example.invalid'},{...payload,message:'Create a restrictive calorie deficit plan'},{...payload,message:'Build a weight loss diet'}])assert.throws(()=>authorizeMealPlan(auth,bad,email,now));
 assert.throws(()=>authorizeMealPlan(null,payload,email,now));
 const body=buildMealPlanRequest({...approved,planner:{secret:true}});assert.deepEqual(JSON.parse(body.input),{request:payload.message,date,mealTypes:payload.mealTypes});assert.equal(body.store,false);assert.equal(body.tools,undefined);
 assert.doesNotThrow(()=>authorizeMealPlan(auth,{...payload,message:'Make a fast dinner'},email,now));
});
test('recipe draft is exact, slots authoritative, no nutrition estimates, eaten status or arbitrary records',()=>{
 const v={kind:'plan',meals},r=parseMealPlan(JSON.stringify(v),payload,now);
 assert.deepEqual(r,{kind:'plan',command:{type:'plan_meals',today,date,meals}});
 assert.deepEqual(parseMealPlan(JSON.stringify({kind:'clarify',reason:'unsupported'}),payload,now),{kind:'clarify',reason:'unsupported'});
 for(const bad of [{...v,date:today},{...v,meals:meals.slice(0,1)},{...v,meals:[meals[0],{...meals[1],mealType:'Dinner'}]},{...v,meals:[{...meals[0],status:'eaten'},meals[1]]},{...v,meals:[{...meals[0],calories:100},meals[1]]},{...v,meals:[{...meals[0],recipe:{...recipe,portion:.25}},meals[1]]},{...v,meals:[{...meals[0],recipe:{...recipe,instructions:'Restrict calories.'}},meals[1]]},{...v,meals:[{...meals[0],recipe:{...recipe,ingredients:[{...recipe.ingredients[0],quantity:0}]}},meals[1]]}])assert.throws(()=>parseMealPlan(JSON.stringify(bad),payload,now),{code:'invalid-plan'});
});
test('provider adapter sends only the selected meal request and returns a validated plan',async()=>{
 const result=await requestMealPlan(payload,{now,apiKey:'fake-test-key',fetchImpl:async(url,options)=>{
  assert.equal(url,'https://api.openai.com/v1/responses');assert.deepEqual(JSON.parse(JSON.parse(options.body).input),{request:payload.message,date,mealTypes:payload.mealTypes});
  return {ok:true,json:async()=>({status:'completed',output:[{type:'message',role:'assistant',content:[{type:'output_text',text:JSON.stringify({kind:'plan',meals})}]}]})};
 }});
 assert.equal(result.mode,'meal-plan-draft');assert.equal(result.result.command.meals[0].recipe.servings,2);
});
