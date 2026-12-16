'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {CONSENT,SCOPES,validateSelection,authorizePreview,authorizeQuestion,buildContext,digest,verifyReview,buildPersonalRequest,requestPersonal}=require('./awareness-provider.cjs');
const date='2026-01-15',today=new Date().toISOString().slice(0,10);
const auth={uid:'fixture-user',token:{email:'tester@example.invalid',email_verified:true,firebase:{sign_in_provider:'google.com'}}};
const privateText='PRIVATE NOTE NOT FOR AI';
const planner={
 workoutLogs:{[date]:{title:'Upper body',importSource:'manual',notes:privateText,exercises:[{id:'e1',name:'Bench press',block:'Main',sets:3,reps:'10'}],sets:{e1:{0:{done:true,weight:100,actualReps:10,notes:privateText}}}}},
 mealEntries:{[date+'|0']:{name:'Oats',status:'eaten',calories:300,protein:20,notes:privateText},[date+'|1']:{name:'Wrap',status:'planned',protein:15},[date+'|2']:{name:'mailto:test@example.invalid',status:'planned'}},
 healthSnapshot:{series:{steps:[{date,value:5120},{date:'2026-01-14',value:3000}],exerciseMinutes:[{date,value:40}],restingHR:[{date,value:50}]}},
 todoItems:{a:{id:'a',type:'task',date,title:'Buy groceries',notes:privateText},b:{id:'b',type:'habit',date:'2026-01-13',frequency:'days',interval:2,title:'Stretch'},c:{id:'c',type:'task',date:'2026-01-17',title:'Future task'}},todoCompletions:{['b|'+date]:'2026-01-15T12:00:00Z'},
 goals:{steps:8000,exerciseMinutes:45,weeklyWorkouts:4,habitPercent:85,weightLow:150,calories:2000},private:privateText
};
test('auth, exact selection, and affirmative review required before read',()=>{
 assert.deepEqual(authorizePreview(auth,{scope:'activity',date:today,review:true},auth.token.email),{scope:'activity',date:today});
 for(const data of [{scope:'all',date:today,review:true},{scope:'activity',date:today,review:false},{scope:'activity',date:today,review:true,uid:'other'}])assert.throws(()=>authorizePreview(auth,data,auth.token.email));
 assert.throws(()=>authorizePreview(null,{scope:'activity',date:today,review:true},auth.token.email),{code:'unauthenticated'});
 assert.throws(()=>authorizePreview(auth,{scope:'activity',date:today,review:true},'other@example.invalid'),{code:'permission-denied'});
 assert.throws(()=>validateSelection('activity','2026-02-30',Date.parse(date)),{code:'invalid-argument'});
});
test('each category selects bounded rows, excludes notes, IDs, other scopes and medical readings',()=>{
 for(const scope of Object.keys(SCOPES)){const c=buildContext(planner,scope,date);assert.equal(c.date,date);assert.ok(c.rows.length);assert.ok(c.rows.length<=55);const str=JSON.stringify(c);assert.ok(!str.includes(privateText));assert.ok(!str.includes('fixture-user'));assert.ok(!str.includes('test@example.invalid'));assert.ok(!str.includes('weightLow'));assert.ok(!str.includes('restingHR'));}
 const fitness=JSON.stringify(buildContext(planner,'fitness',date));assert.ok(fitness.includes('Bench press'));assert.ok(fitness.includes('100 lb'));assert.ok(!fitness.includes('Oats'));
 const nutrition=JSON.stringify(buildContext(planner,'nutrition',date));assert.ok(nutrition.includes('300 kcal'));assert.ok(nutrition.includes('1 logged / 3 saved'));assert.ok(nutrition.includes('Private detail omitted'));assert.ok(!nutrition.includes('Bench press'));
 const activity=JSON.stringify(buildContext(planner,'activity',date));assert.ok(activity.includes('5120'));assert.ok(activity.includes('8000'));assert.ok(!activity.includes('3000'));assert.ok(activity.includes('No reading'));
 const life=JSON.stringify(buildContext(planner,'life',date));assert.ok(life.includes('Buy groceries'));assert.ok(life.includes('Stretch'));assert.ok(life.includes('done'));assert.ok(!life.includes('Future task'));
});
test('does not infer workout from untouched template or missing readings',()=>{
 assert.ok(buildContext({workoutLogs:{[date]:{title:'Untouched',exercises:[{name:'Template'}]}}},'fitness',date).rows[0].value.includes('unverified'));
 assert.ok(buildContext({},'activity',date).rows.every(r=>r.value.includes('No reading')));
});
test('personal question requires digest, explicit consent and no arbitrary fields',()=>{
 const sample={scope:'activity',date:today,digest:'a'.repeat(64),consent:CONSENT,question:'How many steps remain?'};
 assert.equal(authorizeQuestion(auth,sample,auth.token.email).question,sample.question);
 for(const v of [{...sample,consent:false},{...sample,digest:'junk'},{...sample,context:planner},{...sample,question:'private@example.invalid'},{...sample,question:'x'.repeat(801)}])assert.throws(()=>authorizeQuestion(auth,v,auth.token.email));
});
test('digest matches exactly reviewed context, changes require re-review',()=>{
 const a=buildContext(planner,'activity',date);assert.equal(verifyReview(a,digest(a)),a);
 const modified={...planner,healthSnapshot:{series:{steps:[{date,value:5121}]}}};assert.throws(()=>verifyReview(buildContext(modified,'activity',date),digest(a)),{code:'failed-precondition'});
 assert.throws(()=>verifyReview(buildContext(planner,'fitness',date),digest(a)),{code:'failed-precondition'});
});
test('provider gets only displayed reduced context and question; no tools or stored response',async()=>{
 const c=buildContext(planner,'activity',date),q='How many remain?',body=buildPersonalRequest(c,q);
 assert.deepEqual(JSON.parse(body.input),{reviewedContext:c,question:q});assert.equal(body.store,false);assert.equal(body.tools,undefined);
 const result=await requestPersonal(c,q,{apiKey:'fake-test',fetchImpl:async(_url,opt)=>{assert.deepEqual(JSON.parse(opt.body),body);return{ok:true,json:async()=>({status:'completed',output:[{type:'message',role:'assistant',content:[{type:'output_text',text:'2,880 steps remain.'}]}]})}}});
 assert.equal(result.mode,'live-awareness');
});
