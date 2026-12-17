'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {days,rangeContext,MAX_CHARS}=require('./range-context.cjs');
const {authorizedReview,authorizedContextChat,buildReviewedContexts,verifyContextGroup,buildContextualRequest}=require('./contextual-provider.cjs');
const now=Date.now(),today=new Date(now).toISOString().slice(0,10),shift=n=>new Date(Date.parse(today)+n*86400000).toISOString().slice(0,10),start=shift(-6),end=shift(1),earlier=shift(-2);
const auth={uid:'user-one',token:{email:'one@example.invalid',email_verified:true,firebase:{sign_in_provider:'google.com'}}};
const messages=[{role:'user',text:'How is my progress this week?'}];
function workout(title,weight){return {title,status:'finished',importSource:'record',notes:'PRIVATE NOTES',exercises:[{id:'PRIVATE ID',name:'Bench press',sets:2,reps:'8',block:'Main'}],sets:{'PRIVATE ID':{0:{done:true,weight,actualReps:8},1:{done:false,weight:999,actualReps:8}}}};}
const planner={workoutLogs:{[start]:workout('Upper body',100),[earlier]:workout('Upper body',105),[shift(-8)]:workout('OUTSIDE RANGE',500)},mealEntries:{[start+'|0']:{name:'Oats',status:'eaten',calories:300,protein:10,notes:'PRIVATE NOTES'},[earlier+'|0']:{name:'Sandwich',status:'eaten',protein:20},[end+'|0']:{name:'Future dinner',status:'planned',calories:2000}},goals:{steps:8000,weeklyWorkouts:4,bodyWeight:150},healthSnapshot:{series:{steps:[{date:start,value:6000},{date:earlier,value:9000}],heartRate:[{date:today,value:60}]}},todoItems:{task:{id:'task',title:'Call dentist',date:end,type:'task'},habit:{id:'habit',title:'Read',date:start,type:'habit',frequency:'days',interval:1}},todoCompletions:{['habit|'+start]:'done'}};
test('range is inclusive, limited, rejects invalid dates and excessive spans; backward-compatible authorization',()=>{
 assert.equal(days(start,end).length,8);assert.equal(days(shift(-90),shift(-60)).length,31);assert.equal(days(shift(14),shift(14)).length,1);
 for(const [a,b] of [[shift(-92),today],[today,shift(16)],[shift(-31),today],[end,start],['2026-02-30',today],[today,null]])assert.throws(()=>days(a,b),{code:'invalid-argument'});
 assert.deepEqual(authorizedReview(auth,{scopes:['nutrition','fitness'],date:start,endDate:end,review:true},auth.token.email),{scopes:['fitness','nutrition'],date:start,endDate:end});
 for(const payload of [{scopes:['fitness'],date:start,endDate:null,review:true},{scopes:['fitness'],date:start,endDate:undefined,review:true},{scopes:['fitness'],date:start,endDate:end,review:true,uid:'another'},{scopes:['all'],date:start,endDate:end,review:true},{scopes:['fitness'],date:start,endDate:end,review:false}])assert.throws(()=>authorizedReview(auth,payload,auth.token.email));
 assert.throws(()=>authorizedReview({...auth,token:{...auth.token,email:'uninvited@example.invalid'}},{scopes:['fitness'],date:start,endDate:end,review:true},auth.token.email),{code:'permission-denied'});
});
test('fitness dates, actual checked progress and missing days; no previous date or unchecked actuals',()=>{
 const c=rangeContext(planner,'fitness',start,end),s=JSON.stringify(c);
 assert.equal(c.endDate,end);assert.match(s,/2 finished/);assert.match(s,/100 lb/);assert.match(s,/105 lb/);assert.match(s,/6 unknown/);assert.doesNotMatch(s,/999 lb|OUTSIDE RANGE|PRIVATE NOTES|PRIVATE ID|Sandwich/);
});
test('nutrition logged totals exclude plans and preserve coverage; upcoming meals visible',()=>{
 const c=rangeContext(planner,'nutrition',start,end),s=JSON.stringify(c);
 assert.match(s,/300 kcal from 1\/2 logged meals/);assert.match(s,/30 g protein from 2\/2 logged meals/);assert.match(s,/Future dinner/);assert.doesNotMatch(s,/2300 kcal|PRIVATE NOTES|Bench press/);
});
test('activity averages use readings only; life upcoming tasks and habits; goals current and masked',()=>{
 const a=JSON.stringify(rangeContext(planner,'activity',start,end));assert.match(a,/15000 steps total/);assert.match(a,/7500 average on 2\/8/);assert.doesNotMatch(a,/heartRate|Call dentist/);
 const l=JSON.stringify(rangeContext(planner,'life',start,end));assert.match(l,/Call dentist/);assert.match(l,/1 done/);assert.match(l,/7 pending/);assert.doesNotMatch(l,/Oats/);
 const g=JSON.stringify(rangeContext(planner,'goals',start,end));assert.match(g,/8000 steps/);assert.match(g,/4 sessions/);assert.doesNotMatch(g,/150 lb|bodyWeight|Call dentist/);
});
test('review proof binds exact dates and data, selected category only, no tools or storage',()=>{
 const reviewed=buildReviewedContexts(planner,['fitness','nutrition'],start,end),one=buildReviewedContexts(planner,['fitness'],start,end);
 assert.equal(reviewed[0].digest,one[0].digest);assert.notEqual(reviewed[0].digest,buildReviewedContexts(planner,['fitness'],start,today)[0].digest);
 const changed=structuredClone(planner);changed.workoutLogs[earlier].sets['PRIVATE ID'][0].weight=110;
 assert.throws(()=>verifyContextGroup(buildReviewedContexts(changed,['fitness'],start,end),{fitness:one[0].digest}),{code:'failed-precondition'});
 const input={scopes:['fitness'],date:start,endDate:end,digests:{fitness:one[0].digest},consent:'context-chat-v1',messages};assert.equal(authorizedContextChat(auth,input,auth.token.email).endDate,end);
 const body=buildContextualRequest(verifyContextGroup(one,input.digests),messages);assert.equal(body.store,false);assert.equal(body.tools,undefined);assert.doesNotMatch(body.input,/Oats|PRIVATE ID|Call dentist/);assert.match(body.input,/105 lb/);
});
test('range payload is bounded even with many long meal names and proof changes on visible edits',()=>{
 const big={mealEntries:Object.fromEntries(days(shift(-30),today).flatMap(d=>Array.from({length:55},(_,i)=>[d+'|'+i,{name:'Meal '+i+' '+'x'.repeat(120),status:'planned'}])))};
 const c=rangeContext(big,'nutrition',shift(-30),today);assert.ok(JSON.stringify(c).length<=MAX_CHARS);assert.match(c.limitations.join(' '),/shortened/);
});
