'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {validateCommand,createReview,confirmPlan,fieldsFor}=require('./action-provider.cjs');
const date='2026-12-15',now=Date.parse(date+'T18:00:00Z'),id='12345678-1234-4234-9234-123456789abc';
const workout=()=>({workoutRemovedDates:{},workoutLogs:{[date]:{title:'Upper body',importSource:'manual',notes:'Keep this note',exercises:[
 {id:'bench',name:'Bench Press',sets:3,block:'Lift',reps:'8–12',superset:'A'},
 {id:'row',name:'Row',sets:3,block:'Lift',superset:'A'},
 {id:'mobility',name:'Mobility Session',sets:1,block:'Warmup',trackingType:'completion'},
 {id:'treadmill',name:'Treadmill',sets:1,block:'Cardio',trackingType:'distance_duration'}
 ],sets:{bench:[{done:true,weight:115,actualReps:10},null,{done:false,weight:120,actualReps:8}],row:[{done:true,weight:50}],treadmill:[]}}}});
const cmd=(fields={})=>validateCommand({type:'log_workout_set',exercise:'bench press',date,today:date,setNumber:2,actuals:{weight:{value:135,unit:'lb'},reps:10},...fields},now);
const review=(c,p)=>createReview(c,p,now,id);
const commit=(r,c,p)=>confirmPlan(r.record,id,c,p,now+1000);
test('log a set updates only native exercise array, protects neighbors, shows exact values and unit',()=>{
 const p=workout(),c=cmd(),r=review(c,p),out=commit(r,c,p);
 assert.deepEqual(fieldsFor(c),['data.workoutLogs','data.workoutRemovedDates']);
 assert.equal(r.summary.title,'Bench Press');assert.equal(r.summary.list,'Train');assert.ok(r.summary.rows.some(x=>x.value.includes('135 lb · 10 reps')));
 assert.deepEqual(out.writes,[{path:['data','workoutLogs',date,'sets','bench'],value:[{done:true,weight:115,actualReps:10},{done:true,weight:135,weightUnit:'lb',actualReps:10},{done:false,weight:120,actualReps:8}]}]);
 assert.equal(p.workoutLogs[date].sets.bench[1],null);
});
test('next set selects first unchecked and rejects stale updates, duplicate names, finished and removed workouts',()=>{
 const p=workout(),c=cmd({setNumber:null,actuals:null}),r=review(c,p);
 assert.equal(r.summary.rows.find(x=>x.label==='Set').value,'2');
 p.workoutLogs[date].sets.bench[1]={done:true};assert.throws(()=>commit(r,c,p),/target changed/i);
 for(const change of [l=>l.exercises.push({...l.exercises[0],id:'dup'}),l=>l.status='finished',l=>l.exercises[0].skipped=true,l=>{l.exercises[0].id='__proto__';},l=>{l.exercises[0].sets=0;}]){
  const q=workout();change(q.workoutLogs[date]);assert.throws(()=>review(c,q));
 }
 const q=workout();q.workoutRemovedDates[date]=true;assert.throws(()=>review(c,q),/No saved workout/);
});
test('unlog keeps performance, removes empty native set marks; does not modify checked sibling exercises',()=>{
 const p=workout(),c=validateCommand({type:'unlog_workout_set',exercise:'bench press',setNumber:1,date,today:date},now),r=review(c,p);
 assert.deepEqual(commit(r,c,p).writes[0].value[0],{done:false,weight:115,actualReps:10});
 p.workoutLogs[date].sets.mobility=[{done:true}];const m=validateCommand({type:'unlog_exercise',exercise:'Mobility Session',date,today:date},now);
 assert.deepEqual(commit(review(m,p),m,p).writes,[{path:['data','workoutLogs',date,'sets','mobility'],remove:true}]);
});
test('complete exercise checks only unfinished sets, retains old actuals; no inferred weights or reps',()=>{
 const p=workout(),c=validateCommand({type:'complete_exercise',exercise:'bench press',date,today:date},now),r=review(c,p);
 assert.deepEqual(commit(r,c,p).writes[0].value,[{done:true,weight:115,actualReps:10},{done:true},{done:true,weight:120,actualReps:8}]);
});
test('native measurement conversions and tracking limits; no workout value or date hallucination',()=>{
 const p=workout(),c=cmd({exercise:'Treadmill',setNumber:1,actuals:{distance:{value:5,unit:'km'},durationSeconds:1200}}),out=commit(review(c,p),c,p).writes[0].value[0];
 assert.equal(out.durationSeconds,1200);assert.equal(out.distanceValue,5);assert.equal(out.distanceUnit,'km');assert.ok(Math.abs(out.distanceMiles-3.10685596)<0.00001);
 const kg=cmd({actuals:{weight:{value:60,unit:'kg'},reps:10}});assert.ok(Math.abs(commit(review(kg,p),kg,p).writes[0].value[1].weight-132.277357)<0.00001);
 assert.throws(()=>review(cmd({exercise:'Mobility Session',setNumber:1}),p),/tracking type/);
 for(const invalid of [{actuals:{weight:{value:1,unit:['kg']}}},{actuals:{weight:{value:-1,unit:'lb'}}},{actuals:{durationSeconds:86401}},{actuals:{anything:1}},{date:'2026-12-16'},{date:'2026-12-01'},{setNumber:0},{setNumber:1.5},{uid:'owner'}])assert.throws(()=>cmd(invalid));
});
test('independent exercise changes survive a reviewed exercise write; duplicate and unverified placeholder fail safely',()=>{
 const p=workout(),c=cmd(),r=review(c,p);
 p.workoutLogs[date].sets.row[0].weight=55;
 assert.deepEqual(commit(r,c,p).writes[0].path,['data','workoutLogs',date,'sets','bench']);
 assert.throws(()=>review(cmd({setNumber:1}),p),/already checked/);
 const q=workout();delete q.workoutLogs[date].importSource;q.workoutLogs[date].notes='';q.workoutLogs[date].sets={};assert.throws(()=>review(c,q),/No saved workout/);
});
