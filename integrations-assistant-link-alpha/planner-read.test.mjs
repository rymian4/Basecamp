import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createLiveReader,ownerToday,masks} from './planner-read.mjs';
const now=Date.parse('2026-12-19T02:00:00Z'),date='2026-12-18',uid='verified-owner';
const path='projects/basecamp-app-beta/databases/(default)/documents/users/'+uid+'/planner/main';
const grant={uid,status:{realDataEnabled:true,selectedCategories:['life','fitness','nutrition','wellness']}};
const fixture={
 todoItems:{task:{id:'task',type:'task',title:'Sample task',date:'2026-12-17',notes:'PRIVATE_NOTE'},habit:{id:'habit',type:'habit',title:'Sample habit',date:'2026-12-01',interval:1,frequency:'days'},recurring:{id:'recurring',type:'recurring',title:'Sample recurrence',date,frequency:'days',interval:1}},
 todoCompletions:{['habit|'+date]:'timestamp'},habitMissed:{},
 workoutLogs:{[date]:{title:'Sample workout',status:'planned',notes:'PRIVATE_NOTE',exercises:[{name:'Sample press',id:'EXERCISE_ID',block:'Main',sets:2,trackingType:'weight_reps',reps:'8–12',rest:'60 sec'},{name:'Sample jog',id:'B',block:'Cardio',sets:1,skipped:true}],sets:{EXERCISE_ID:[{done:true,weight:100,actualReps:8,private:'PRIVATE_NOTE'},{done:false,weight:90,actualReps:99}]}}},
 mealEntries:{[date+'|1']:{name:'Sample lunch',mealType:'Lunch',status:'eaten',calories:500,protein:25,notes:'PRIVATE_NOTE',recipe:{servings:2,portion:0.5,instructions:'PRIVATE_NOTE',ingredients:[{name:'Sample ingredient',quantity:1.25,unit:'cup',category:'PRIVATE_NOTE'}]}},[date+'|2']:{name:'Sample dinner',mealType:'Dinner',status:'planned',calories:700},['2026-12-17|1']:{name:'OTHER_DATE',status:'eaten'}},
 healthSnapshot:{series:{steps:[{date,value:4500},{date:'2026-12-17',value:77777}],restingHR:[{date,value:60}],unknown:[{date,value:999}]}},
 goals:{weeklyWorkouts:4,habitPercent:80,calories:2200,protein:150,steps:8000,sleepHours:7.5,weightLow:160,milestone:'PRIVATE_NOTE'},performanceGoals:{ID:{id:'PERFORMANCE_ID',exerciseName:'Sample press',kind:'weight_reps',target:120,qualifier:8,unit:'kg',qualUnit:'reps',start:'2026-12-01',notes:'PRIVATE_NOTE'}},dailyCheckins:{[date]:{sleepMinutes:420,notes:'PRIVATE_NOTE'}},preferences:{secret:'PROFILE_PRIVATE'},bodyMeasurements:{weight:170}
};
function encode(v){if(v===null)return {nullValue:null};if(typeof v==='string')return {stringValue:v};if(typeof v==='boolean')return {booleanValue:v};if(typeof v==='number')return Number.isInteger(v)?{integerValue:String(v)}:{doubleValue:v};if(Array.isArray(v))return {arrayValue:{values:v.map(encode)}};return {mapValue:{fields:Object.fromEntries(Object.entries(v).map(([k,x])=>[k,encode(x)]))}}}
function setup(over={}){const calls=[];let tokens=0;const r=createLiveReader({ownerUid:uid,clock:()=>now,getToken:async()=>{tokens++;return 'test-token'},fetchImpl:async(url,opts)=>{calls.push([url,opts]);return new Response(JSON.stringify({name:path,fields:{data:encode(fixture)}}))},...over});return {r,calls,tokenCount:()=>tokens}}
test('Denver local yesterday before UTC midnight, exact dates and date guard',async()=>{assert.equal(ownerToday(now),date);const f=setup();for(const bad of ['2026-02-30','2026-12-18/x','2026-08-01','2026-12-26'])await assert.rejects(f.r(grant,'life',bad));assert.equal(f.calls.length,0);assert.equal((await f.r(grant,'life')).date,date)});
test('UID pin, category scope and known enum validated before credentials or Firestore',async()=>{const f=setup();for(const g of [{...grant,uid:'other'},{...grant,status:{...grant.status,selectedCategories:['fitness']}},{...grant,status:{...grant.status,realDataEnabled:false}}])await assert.rejects(f.r(g,'life',date));await assert.rejects(f.r(grant,'constructor',date));assert.equal(f.calls.length,0);assert.equal(f.tokenCount(),0)});
test('all categories get exact owner path with selected masks; no arbitrary data, IDs or notes',async()=>{const f=setup();for(const category of grant.status.selectedCategories){const result=await f.r(grant,category,date);const [url,opts]=f.calls.at(-1);assert.equal(url.origin,'https://firestore.googleapis.com');assert.equal(url.pathname,'/v1/'+path);assert.deepEqual(url.searchParams.getAll('mask.fieldPaths'),masks(category,date));assert.equal(opts.method,'GET');assert.equal(opts.redirect,'error');assert.doesNotMatch(JSON.stringify(result),/PRIVATE_NOTE|PROFILE_PRIVATE|EXERCISE_ID|verified-owner|OTHER_DATE|77777/);assert.equal(result.readOnly,true);assert.equal(result.category,category)}});
test('correct native completion, meal coverage, checked sets and no invented wellness readings',async()=>{const f=setup();const l=(await f.r(grant,'life')).records;assert.equal(l.oneOffOpen,1);assert.equal(l.tasks[0].status,'overdue');assert.equal(l.habitsDone,1);assert.equal(l.tasks[1].status,'scheduled_occurrence');const w=(await f.r(grant,'fitness')).records;assert.equal(w.checkedSets,1);assert.equal(w.totalSets,3);assert.equal(w.exercises[1].skipped,true);assert.equal(w.exercises[0].weight,undefined);const n=(await f.r(grant,'nutrition')).records;assert.equal(n.mealCount,2);assert.equal(n.loggedCount,1);assert.equal(n.loggedTotals.calories.value,500);assert.equal(n.loggedTotals.fat.value,null);assert.equal(n.loggedTotals.protein.recordedMeals,1);const h=(await f.r(grant,'wellness')).records;assert.equal(h.readings.steps.value,4500);assert.equal(h.readings.sleepMinutes.source,'manual');assert.equal(h.readings.hrv,undefined);assert.equal(h.readings.unknown,undefined)});
test('wrong path, malformed response, forbidden or missing document fail closed',async()=>{for(const res of [()=>new Response('{}',{status:403}),()=>new Response('{}',{status:404}),()=>new Response('not-json'),()=>new Response(JSON.stringify({name:path.replace(uid,'other'),fields:{data:encode(fixture)}}))]){const {r}=setup({fetchImpl:async()=>res()});await assert.rejects(r(grant,'life'),e=>e.code==='temporarily_unavailable')}});

test('detailed domain goals, canonical checked set actuals and structured recipe detail; no private metadata',async()=>{
 const f=setup(),fitness=await f.r(grant,'fitness');
 assert.deepEqual(fitness.records.exercises[0].actuals,[{set:1,weightLb:100,actualReps:8}]);
 assert.equal(fitness.records.exercises[0].prescribedReps,'8–12');assert.equal(fitness.records.exercises[1].recordedSets,0);
 assert.deepEqual(fitness.currentGoals.weeklyWorkouts,{value:4,unit:'sessions/week'});
 assert.deepEqual(fitness.currentGoals.performance[0].target,{value:120,unit:'lb'});assert.deepEqual(fitness.currentGoals.performance[0].qualifier,{value:8,unit:'reps'});
 assert.equal(fitness.currentGoals.protein,undefined);
 const n=await f.r(grant,'nutrition');assert.deepEqual(n.records.meals[0].recipe,{servings:2,portion:.5,ingredients:[{name:'Sample ingredient',quantity:1.25,unit:'cup'}],ingredientsTruncated:false});
 assert.deepEqual(n.currentGoals.protein,{value:150,unit:'g/day'});assert.equal(n.currentGoals.steps,undefined);
 const h=await f.r(grant,'wellness');assert.deepEqual(h.currentGoals.sleepHours,{value:7.5,unit:'h/night'});assert.equal(h.currentGoals.weightLow,undefined);
 assert.deepEqual((await f.r(grant,'life')).currentGoals,{habitPercent:{value:80,unit:'%'}});
 assert.doesNotMatch(JSON.stringify([fitness,n,h]),/PRIVATE_NOTE|PERFORMANCE_ID|EXERCISE_ID|PROFILE_PRIVATE|weightLow|milestone/);
});
test('range is inclusive, one masked exact-owner GET, rejects invalid and unauthorized before credentials',async()=>{
 const f=setup();for(const [start,end,exercise] of [['2026-12-19','2026-12-18'],['2026-12-10','2026-12-18'],['2026-12-01','2026-12-32'],['2026-08-01','2026-08-02'],[date,date,'Sample']])await assert.rejects(f.r(grant,'wellness',start,end,exercise));
 await assert.rejects(f.r({...grant,status:{...grant.status,selectedCategories:['life']}},'wellness','2026-12-17',date));
 assert.equal(f.tokenCount(),0);
 const result=await f.r(grant,'wellness','2026-12-16',date);
 assert.equal(f.calls.length,1);assert.equal(f.tokenCount(),1);
 assert.deepEqual(f.calls[0][0].searchParams.getAll('mask.fieldPaths'),[...new Set(['2026-12-16','2026-12-17',date].flatMap(d=>masks('wellness',d)))]);
 assert.deepEqual(result.records.days.map(d=>d.date),['2026-12-16','2026-12-17',date]);
 assert.deepEqual(result.records.summary.steps,{daysRecorded:2,average:41138.5,unit:'steps'});
 assert.deepEqual(result.records.summary.hrv,{daysRecorded:0,average:null,unit:'ms'});
 assert.equal(result.records.summary.sleepMinutes.average,420);
 assert.equal(result.records.days[0].readings.steps,undefined);
});
test('range fitness summaries, exact named exercise history, and nutrition totals preserve coverage',async()=>{
 const f=setup(),w=await f.r(grant,'fitness','2026-12-17',date);
 assert.equal(w.records.days[0].status,'no_record');assert.equal(w.records.days[1].exercises,undefined);assert.equal(w.records.summary.checkedSets,1);
 const named=await f.r(grant,'fitness','2026-12-17',date,'sample PRESS');assert.equal(named.records.days[1].exercises.length,1);assert.equal(named.records.days[1].exercises[0].actuals[0].weightLb,100);
 const absent=await f.r(grant,'fitness',date,date,'press');assert.deepEqual(absent.records.days[0].exercises,[]);
 const n=await f.r(grant,'nutrition','2026-12-17',date);assert.equal(n.records.days[1].meals,undefined);assert.equal(n.records.summary.loggedMeals,2);assert.deepEqual(n.records.summary.loggedTotals.calories,{recordedMeals:1,daysRecorded:1,value:500});assert.equal(n.records.summary.loggedTotals.fat.value,null);
});
test('detail has explicit bounds on checked-set actuals and recipe ingredients',async()=>{
 const huge=structuredClone(fixture);const workout=huge.workoutLogs[date];workout.exercises[0].sets=100;workout.sets.EXERCISE_ID=Array.from({length:100},()=>({done:true,weight:50,actualReps:10}));
 huge.mealEntries[date+'|1'].recipe.ingredients=Array.from({length:60},()=>({name:'Sample',quantity:1,unit:'g'}));
 const f=setup({fetchImpl:async()=>new Response(JSON.stringify({name:path,fields:{data:encode(huge)}}))});
 const w=(await f.r(grant,'fitness',date)).records.exercises[0];assert.equal(w.checked,100);assert.equal(w.recordedSets,100);assert.equal(w.actuals.length,20);assert.equal(w.actualsTruncated,true);
 const m=(await f.r(grant,'nutrition',date)).records.meals[0].recipe;assert.equal(m.ingredients.length,16);assert.equal(m.ingredientsTruncated,true);
});
test('only native context-planning consent permits detailed history projection; no saved recipes or actuals and ordinary external ranges unchanged',async()=>{
 const f=setup();await assert.rejects(f.r(grant,'nutrition','2026-12-17',date,undefined,true));assert.equal(f.calls.length,0);
 const g={...grant,status:{...grant.status,provider:'native',contextPlanning:true,selectedAnalysisCategories:['fitness','nutrition']}};
 const n=await f.r(g,'nutrition','2026-12-17',date,undefined,true);assert.equal(n.records.days[1].meals[0].name,'Sample lunch');assert.equal(n.records.days[1].meals[0].recipe,undefined);assert.equal(n.records.days[1].meals[0].calories,undefined);
 const w=await f.r(g,'fitness','2026-12-17',date,undefined,true);assert.equal(w.records.days[1].exercises[0].name,'Sample press');assert.equal(w.records.days[1].exercises[0].actuals,undefined);assert.equal(w.records.days[1].exercises[1].trackingType,undefined);
 assert.equal((await f.r(grant,'nutrition','2026-12-17',date)).records.days[1].meals,undefined);
 assert.doesNotMatch(JSON.stringify([n,w]),/PRIVATE_NOTE|EXERCISE_ID|PROFILE_PRIVATE/);
});
