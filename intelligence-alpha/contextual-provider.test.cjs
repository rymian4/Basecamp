'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {CONSENT,HISTORY_VERSION,canonicalScopes,authorizedReview,authorizedContextChat,fieldsForScopes,reduceContext,buildReviewedContexts,verifyContextGroup,buildContextualRequest,requestContextual}=require('./contextual-provider.cjs');
const date=new Date().toISOString().slice(0,10);
const auth={uid:'fixture',token:{email:'tester@example.invalid',email_verified:true,firebase:{sign_in_provider:'google.com'}}};
const planner={healthSnapshot:{series:{steps:[{date,value:5120}],exerciseMinutes:[{date,value:45}]}},goals:{steps:8000},mealEntries:{[date+'|0']:{name:'Oats',status:'eaten'}},privateNotes:'DO NOT SEND'};
const messages=[{role:'user',text:'How many steps today?'},{role:'assistant',text:'5,120 steps.'},{role:'user',text:'How many remain?'}];
test('review requires authorized owner and exact valid distinct categories',()=>{
 assert.deepEqual(authorizedReview(auth,{scopes:['activity','nutrition'],date,review:true},auth.token.email),{scopes:['nutrition','activity'],date});
 assert.throws(()=>authorizedReview(null,{scopes:['activity'],date,review:true},auth.token.email),{code:'unauthenticated'});
 for(const data of [{scopes:['activity'],date,review:false},{scopes:['all'],date,review:true},{scopes:['activity','activity'],date,review:true},{scopes:['activity'],date,review:true,uid:'other'},{scopes:[],date,review:true}])assert.throws(()=>authorizedReview(auth,data,auth.token.email));
});
test('only union of requested field masks, no unselected modules',()=>{
 const fields=fieldsForScopes(['activity','nutrition']);assert.ok(fields.includes('data.mealEntries'));assert.ok(fields.includes('data.healthSnapshot.series.steps'));assert.ok(!fields.includes('data.todoItems'));assert.ok(!fields.includes('data.workoutLogs'));assert.equal(fields.length,new Set(fields).size);
});
test('per-category digest is stable for subset reuse, drift fails closed',()=>{
 const grouped=buildReviewedContexts(planner,['nutrition','activity'],date),subset=buildReviewedContexts(planner,['activity'],date);
 assert.equal(grouped[1].digest,subset[0].digest);assert.equal(verifyContextGroup(subset,{activity:grouped[1].digest})[0].scope,'activity');
 const changed={...planner,healthSnapshot:{series:{steps:[{date,value:5121}]}}};
 assert.throws(()=>verifyContextGroup(buildReviewedContexts(changed,['activity'],date),{activity:grouped[1].digest}),{code:'failed-precondition'});
});
test('context sizes bounded, truncation declared, no private notes',()=>{
 const big={...planner,mealEntries:Object.fromEntries(Array.from({length:50},(_,i)=>[date+'|'+i,{name:'Meal '+i+' '+('x'.repeat(100)),status:'planned',notes:'DO NOT SEND'}]))};
 const c=reduceContext(big,'nutrition',date);
 assert.ok(c.rows.length<=16);assert.ok(JSON.stringify(c).length<=5000);assert.ok(c.limitations.some(x=>x.includes('bounded subset')));assert.ok(!JSON.stringify(c).includes('DO NOT SEND'));
});
test('scope-specific review proofs, explicit consent and bounded histories',()=>{
 const a=buildReviewedContexts(planner,['activity'],date)[0];
 const data={scopes:['activity'],date,digests:{activity:a.digest},consent:CONSENT,messages};
 assert.deepEqual(authorizedContextChat(auth,data,auth.token.email).messages,messages);
 for(const bad of [{...data,consent:false},{...data,scopes:['activity','life']},{...data,digests:{activity:a.digest,life:'a'.repeat(64)}},{...data,uid:'other'},{...data,messages:[{role:'system',text:'hello'}]}])assert.throws(()=>authorizedContextChat(auth,bad,auth.token.email));
});
test('provider receives reduced selected records and recent conversation only',async()=>{
 const reviewed=buildReviewedContexts(planner,['activity'],date),contexts=verifyContextGroup(reviewed,{activity:reviewed[0].digest}),body=buildContextualRequest(contexts,messages);
 const input=JSON.parse(body.input);assert.deepEqual(input.conversation,messages);assert.equal(input.reviewedContexts.length,1);
 assert.ok(!body.input.includes('Oats'));assert.ok(!body.input.includes('DO NOT SEND'));assert.equal(body.tools,undefined);assert.equal(body.store,false);
 const result=await requestContextual(contexts,messages,{apiKey:'fake-test',fetchImpl:async(_url,opt)=>{assert.deepEqual(JSON.parse(opt.body),body);return{ok:true,json:async()=>({status:'completed',output:[{type:'message',role:'assistant',content:[{type:'output_text',text:'2,880 steps remain.'}]}]})}}});
 assert.equal(result.mode,'live-contextual');assert.equal(result.historyVersion,HISTORY_VERSION);
});

test('expanded history accepts seven complete prior exchanges without weakening consent or validation',()=>{
 const a=buildReviewedContexts(planner,['activity'],date)[0];
 const long=Array.from({length:15},(_,i)=>({role:i%2?'assistant':'user',text:i===1?'x'.repeat(6500):'turn '+i}));
 const data={scopes:['activity'],date,digests:{activity:a.digest},consent:CONSENT,messages:long};
 assert.deepEqual(authorizedContextChat(auth,data,auth.token.email).messages,long);
 const body=buildContextualRequest([{scope:'activity',context:a.context}],long);
 assert.deepEqual(JSON.parse(body.input).conversation,long);
 assert.equal(body.store,false);assert.equal(body.tools,undefined);assert.equal(body.max_output_tokens,1800);
 assert.match(body.instructions,/different date or category/);assert.match(body.instructions,/missing or partial inputs/);
 for(const bad of [
  [...long,{role:'assistant',text:'x'},{role:'user',text:'next'}],
  long.map((m,i)=>i===1?{...m,text:'x'.repeat(7001)}:m),
  long.map((m,i)=>i%2?{...m,text:'x'.repeat(6000)}:m),
  long.map((m,i)=>i===1?{...m,text:'abc\u0000'}:m),
  long.map((m,i)=>i===1?{...m,text:'private@example.invalid'}:m),
 ]) assert.throws(()=>authorizedContextChat(auth,{...data,messages:bad},auth.token.email),{code:'invalid-argument'});
 assert.throws(()=>authorizedContextChat(auth,{...data,uid:'other'},auth.token.email));
 assert.throws(()=>authorizedContextChat(auth,{...data,consent:'wrong'},auth.token.email));
});
