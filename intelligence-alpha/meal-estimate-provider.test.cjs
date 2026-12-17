'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {authorizeEstimate,buildEstimateRequest,parseEstimate,requestMealEstimate}=require('./meal-estimate-provider.cjs');
const email='tester@example.invalid',auth={uid:'owner',token:{email,email_verified:true,firebase:{sign_in_provider:'google.com'}}};
const food="Wendy's spicy chicken sandwich and medium fries";
test('food estimate requires verified tester and explicit consent, no planner or arbitrary fields',()=>{
 assert.equal(authorizeEstimate(auth,{description:food,consent:'meal-estimate-v1'},email),food);
 assert.throws(()=>authorizeEstimate(null,{description:food,consent:'meal-estimate-v1'},email),{code:'unauthenticated'});
 for(const payload of [{description:food},{description:food,consent:'meal-estimate-v1',date:'2026-12-15'},{description:email,consent:'meal-estimate-v1'}])assert.throws(()=>authorizeEstimate(auth,payload,email));
 const body=buildEstimateRequest(food);assert.deepEqual(JSON.parse(body.input),{mealDescription:food});assert.equal(body.store,false);assert.equal(body.tools,undefined);
});
test('estimate output accepts only bounded numeric totals, null means missing, no prose or unsupported keys',()=>{
 assert.deepEqual(parseEstimate('{"calories":900,"protein":30,"carbs":null,"fat":40}'),{source:'estimated',calories:900,protein:30,fat:40});
 for(const bad of ['not json','{"calories":900,"protein":30,"carbs":20,"fat":40,"note":"bad"}','{"calories":-1,"protein":30,"carbs":20,"fat":40}','{"calories":"900","protein":30,"carbs":20,"fat":40}','{"calories":null,"protein":null,"carbs":null,"fat":null}'])assert.throws(()=>parseEstimate(bad),{code:'invalid-estimate'});
});
test('mock provider estimate returns validated totals only, never a planner write',async()=>{
 let payload;const result=await requestMealEstimate(food,{apiKey:'dummy',fetchImpl:async(_url,options)=>{payload=JSON.parse(options.body);return {ok:true,json:async()=>({status:'completed',output:[{type:'message',role:'assistant',content:[{type:'output_text',text:'{"calories":900,"protein":30,"carbs":90,"fat":40}'}]}]})};}});
 assert.deepEqual(JSON.parse(payload.input),{mealDescription:food});assert.deepEqual(result,{mode:'meal-estimate',nutrition:{source:'estimated',calories:900,protein:30,carbs:90,fat:40}});
});
test('v2 consent allows approximate named foods without claiming verified menu values',async()=>{
 const description='Chipotle chicken rice bowl';
 assert.equal(authorizeEstimate(auth,{description,consent:'meal-estimate-v2'},email),description);
 assert.throws(()=>authorizeEstimate(auth,{description,consent:'meal-estimate-v2',uid:'someone-else'},email));
 const request=buildEstimateRequest(description,undefined,true);
 assert.match(request.instructions,/typical serving of only the named foods/);assert.match(request.instructions,/Do not assume other toppings/);
 assert.deepEqual(JSON.parse(request.input),{mealDescription:description});assert.equal(request.store,false);
 assert.match(buildEstimateRequest(description).instructions,/return null rather than fabricate/);
});

