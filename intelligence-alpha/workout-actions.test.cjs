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
test('combined named exercise check-ins preserve actuals, reject overlapping writes and require exact sets',()=>{
 const p=workout(),set=cmd(),mobility={type:'complete_exercise',exercise:'Mobility Session',date,today:date};
 const command=validateCommand({type:'batch_actions',commands:[set,mobility]},now),r=review(command,p),out=commit(r,command,p);
 assert.deepEqual(out.writes.map(w=>w.path),[['data','workoutLogs',date,'sets','bench'],['data','workoutLogs',date,'sets','mobility']]);
 assert.equal(out.writes[0].value[1].weight,135);assert.deepEqual(out.writes[1].value,[{done:true}]);
 assert.ok(r.summary.actions[0].rows.some(x=>x.value.includes('135 lb')));
 assert.throws(()=>review(validateCommand({type:'batch_actions',commands:[set,cmd({setNumber:3})]},now),p),/overlapping changes/);
 assert.throws(()=>validateCommand({type:'batch_actions',commands:[cmd({setNumber:null}),mobility]},now),/Specify the set number/);
 p.workoutLogs[date].sets.mobility=[{done:true}];assert.throws(()=>commit(r,command,p),/target changed/);
});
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

const modify=(type,extra={})=>validateCommand({type,date,today:date,...extra},now);
test('swap retains position, section, grouping and reviewed plan settings, uses a new native ID, never moves previous actuals',()=>{
 const p=workout(),log=p.workoutLogs[date];
 log.exercises[1]={id:'row',name:'Superset A2 — Row',sets:3,block:'Lift',superset:'A2',reps:'8–12',rest:'60s',trackingType:'weight_reps',completionMode:'sets',setTargets:[{weight:50},null,null]};
 log.sets.row=[null,{done:false}];
 const c=modify('swap_exercise',{exercise:'Row',replacement:'Cable Row'}),r=review(c,p),out=commit(r,c,p);
 assert.deepEqual(out.writes[0].path,['data','workoutLogs',date,'exercises']);
 assert.deepEqual(out.writes[0].value[1],{id,name:'Cable Row',sets:3,reps:'8–12',rest:'60s',block:'Lift',sectionExplicit:true,superset:'Superset A',completionMode:'sets',trackingType:'weight_reps'});
 assert.deepEqual(out.writes[0].value[0],log.exercises[0]);
 assert.deepEqual(out.writes[1],{path:['data','workoutLogs',date,'sets','row'],remove:true});
 assert.ok(r.summary.rows.some(x=>x.value.includes('Original per-set targets removed')));
 assert.ok(r.summary.rows.some(x=>x.value.includes('Superset A')));
 assert.equal(log.exercises[1].name,'Superset A2 — Row');
});
test('swap fails with recorded work, duplicate name, future out of bounds, finished workout or stale array',()=>{
 const c=modify('swap_exercise',{exercise:'Row',replacement:'Cable Row'});
 assert.throws(()=>review(c,workout()),/recorded sets/);
 const p=workout(),log=p.workoutLogs[date];log.sets.row=[];log.exercises[1].reps='10';
 assert.throws(()=>review(modify('swap_exercise',{exercise:'Row',replacement:'Bench Press'}),p),/already in this workout/);
 assert.throws(()=>review(modify('swap_exercise',{exercise:'Row',replacement:'row'}),p),/different replacement/);
 const r=review(c,p);log.exercises.reverse();assert.throws(()=>commit(r,c,p),/target changed/i);
 assert.doesNotThrow(()=>modify('swap_exercise',{exercise:'Row',replacement:'Cable Row',date:'2026-12-16'}));
 assert.throws(()=>modify('swap_exercise',{exercise:'Row',replacement:'Cable Row',date:'2026-12-23'}));
 log.status='finished';assert.throws(()=>review(c,p),/finished/);
});
test('skip and restore preserve all actuals, change only exercise array; stale logged sets block confirmation',()=>{
 const p=workout(),c=modify('skip_exercise',{exercise:'Bench Press'}),r=review(c,p),out=commit(r,c,p);
 assert.deepEqual(out.writes[0].path,['data','workoutLogs',date,'exercises']);assert.equal(out.writes[0].value[0].skipped,true);
 assert.equal(out.writes.length,1);assert.ok(r.summary.rows.some(x=>x.value==='Skip 2 remaining sets'));
 p.workoutLogs[date].exercises=out.writes[0].value;
 const restore=modify('restore_exercise',{exercise:'Bench Press'}),r2=review(restore,p);
 assert.equal(Object.hasOwn(commit(r2,restore,p).writes[0].value[0],'skipped'),false);
 assert.deepEqual(p.workoutLogs[date].sets.bench,workout().workoutLogs[date].sets.bench);
 p.workoutLogs[date].sets.bench[1]={done:true,actualReps:8};assert.throws(()=>commit(r2,restore,p),/target changed/i);
});
test('finishing shows checked, skipped and unchecked sets, preserves notes/actuals, stamps native session; reopen deletes only state',()=>{
 const p=workout(),log=p.workoutLogs[date];log.exercises[0].skipped=true;
 const c=modify('finish_workout'),r=review(c,p),out=commit(r,c,p);
 assert.deepEqual(r.summary.rows.slice(0,3),[{label:'Checked sets',value:'2 of 8'},{label:'Skipped sets',value:'2'},{label:'Remaining unchecked',value:'4'}]);
 assert.deepEqual(out.writes,[{path:['data','workoutLogs',date,'status'],value:'finished'},{path:['data','workoutLogs',date,'finishedAt'],value:new Date(now+1000).toISOString()}]);
 log.status='finished';log.finishedAt=new Date(now+1000).toISOString();assert.throws(()=>review(c,p),/already finished/);
 const reopen=modify('reopen_workout');assert.deepEqual(commit(review(reopen,p),reopen,p).writes,[{path:['data','workoutLogs',date,'status'],remove:true},{path:['data','workoutLogs',date,'finishedAt'],remove:true}]);
 assert.equal(log.notes,'Keep this note');
 assert.throws(()=>modify('finish_workout',{date:'2026-12-16'}));
 assert.throws(()=>review(reopen,workout()),/not finished/);
});
test('finish confirmation refuses stale checked sets or plan changes and rest/activity records',()=>{
 const p=workout(),c=modify('finish_workout'),r=review(c,p);p.workoutLogs[date].sets.bench[1]={done:true};
 assert.throws(()=>commit(r,c,p),/target changed/);
 p.workoutLogs[date].dayType='rest';assert.throws(()=>review(c,p),/No saved workout/);
});

const newExercise=(extra={})=>modify('add_exercise',{exercise:'Lateral Raises',section:'Lift',completionMode:'sets',sets:3,target:'12 reps',rest:'60 sec',trackingType:'weight_reps',...extra});
test('exercise addition inserts after the last exercise in selected section, not inside a superset, and never creates actuals',()=>{
 const p=workout(),log=p.workoutLogs[date],c=newExercise(),r=review(c,p),out=commit(r,c,p);
 assert.equal(out.writes.length,1);assert.deepEqual(out.writes[0].path,['data','workoutLogs',date,'exercises']);
 const next=out.writes[0].value;assert.deepEqual(next.map(e=>e.id),['bench','row',id,'mobility','treadmill']);
 assert.deepEqual(next[2],{id,name:'Lateral Raises',block:'Lift',sectionExplicit:true,sets:3,reps:'12 reps',rest:'60 sec',trackingType:'weight_reps',completionMode:'sets',superset:''});
 assert.deepEqual(next[0],log.exercises[0]);assert.deepEqual(next[1],log.exercises[1]);assert.equal(log.sets[id],undefined);
 assert.ok(r.summary.rows.some(x=>x.value.includes('3 sets · 12 reps')));
});
test('add exercise to an empty section, future dates, and single completion; refuse unknown settings, duplicate names, and finished sessions',()=>{
 const p=workout(),c=newExercise({exercise:'Stretching',section:'Stretching',completionMode:'single',sets:1,target:'Complete',rest:'',trackingType:'completion'}),r=review(c,p);
 const added=commit(r,c,p).writes[0].value.at(-1);assert.equal(added.rest,'—');assert.equal(added.sets,1);assert.equal(added.completionMode,'single');
 assert.doesNotThrow(()=>newExercise({date:'2026-12-16'}));
 for(const extra of [{sets:0},{sets:21},{section:'unknown'},{trackingType:'automatic'},{completionMode:'single'},{target:''},{date:'2026-12-23'},{extra:'bad'}])assert.throws(()=>newExercise(extra));
 assert.throws(()=>review(newExercise({exercise:'Bench Press'}),p),/already in the workout/);
 p.workoutLogs[date].status='finished';assert.throws(()=>review(c,p),/finished/);
});
test('prescription edit increases sets and changes plan target/rest while keeping ID, order, group, flags and all actuals',()=>{
 const p=workout(),log=p.workoutLogs[date],c=modify('edit_exercise_prescription',{exercise:'Bench Press',changes:{sets:4,target:'10',rest:'90 sec'}});
 const r=review(c,p),out=commit(r,c,p);
 assert.equal(out.writes.length,1);assert.deepEqual(out.writes[0].path,['data','workoutLogs',date,'exercises']);
 assert.equal(out.writes[0].value[0].id,'bench');assert.equal(out.writes[0].value[0].superset,'A');assert.equal(out.writes[0].value[0].sets,4);assert.equal(out.writes[0].value[0].reps,'10');assert.equal(out.writes[0].value[0].rest,'90 sec');
 assert.deepEqual(log.sets.bench,workout().workoutLogs[date].sets.bench);
 assert.ok(r.summary.rows.some(x=>x.label==='Before'&&x.value.includes('3 sets')));assert.ok(r.summary.rows.some(x=>x.label==='After'&&x.value.includes('4 sets')));
});
test('cannot reduce through checked or unchecked actuals, change tracking after recording, silently override per-set reps, or change arbitrary fields',()=>{
 const p=workout(),c=changes=>modify('edit_exercise_prescription',{exercise:'Bench Press',changes});
 assert.throws(()=>review(c({sets:2}),p),/hide a logged set/);
 assert.throws(()=>review(c({trackingType:'reps'}),p),/recorded sets or actuals/);
 assert.throws(()=>c({section:'Cardio'}));assert.throws(()=>c({done:true}));assert.throws(()=>c({}));assert.throws(()=>c({sets:3,completionMode:'single'}));
 p.workoutLogs[date].exercises[0].setTargets=[{reps:10},null,null];assert.throws(()=>review(c({target:'12'}),p),/individual set targets/);
 const r=review(c({sets:4}),p);assert.deepEqual(commit(r,c({sets:4}),p).writes[0].value[0].setTargets,[{reps:10},null,null,null]);
});
test('safe reduction drops only unlogged prescribed sets; stale review rejects concurrent exercise edit or new actuals',()=>{
 const p=workout(),log=p.workoutLogs[date];log.sets.bench[2]=null;log.exercises[0].setTargets=[{weightLb:100},null,{weightLb:120}];
 const c=modify('edit_exercise_prescription',{exercise:'Bench Press',changes:{sets:2}}),r=review(c,p);
 assert.deepEqual(commit(r,c,p).writes[0].value[0].setTargets,[{weightLb:100},null]);
 log.sets.bench[2]={done:false,weight:125};assert.throws(()=>commit(r,c,p),/target changed/);
 const add=newExercise(),r2=review(add,p);log.exercises.reverse();assert.throws(()=>commit(r2,add,p),/target changed/);
});

const planExercise=(name,block='Lift',superset='',options={})=>({name,block,sets:3,reps:'10 reps',rest:'60 sec',trackingType:'weight_reps',completionMode:'sets',superset,...options});
const sessionExercises=()=>[planExercise('Bench press','Lift','Superset C'),planExercise('Easy walk','Warmup','',{sets:1,reps:'5 min',rest:'—',trackingType:'duration',completionMode:'single'}),planExercise('Cable row','Lift','Superset C'),planExercise('Crunches','Core','',{trackingType:'reps'})];
const newPlan=(extra={})=>validateCommand({type:'plan_workout',date,today:date,mode:'create',title:'Upper body',exercises:sessionExercises(),...extra},now);
test('full workout planning normalizes sections and groups, creates an unlogged native session for one date only',()=>{
 const p={workoutLogs:{'2026-12-14':{title:'Keep'}},workoutRemovedDates:{},trainingRestDays:{}},c=newPlan(),r=review(c,p),out=commit(r,c,p);
 assert.deepEqual(fieldsFor(c),['data.workoutLogs','data.workoutRemovedDates','data.trainingRestDays']);
 assert.deepEqual(c.exercises.map(e=>e.name),['Easy walk','Bench press','Cable row','Crunches']);assert.equal(c.exercises[1].superset,'Superset A');assert.equal(c.exercises[2].superset,'Superset A');
 assert.deepEqual(validateCommand(c,now),c);
 assert.equal(r.summary.replacement,false);assert.equal(r.summary.exercises.length,4);
 assert.deepEqual(out.writes[0].path,['data','workoutLogs',date]);assert.equal(out.writes.length,1);
 const next=out.writes[0].value;assert.equal(next.day,'Tuesday');assert.equal(next.importSource,'intelligence');assert.deepEqual(next.sets,{});assert.equal(next.notes,'');assert.equal(next.exercises[0].id,id+'-1');assert.equal(next.exercises[2].id,id+'-3');
 assert.equal(next.exercises[2].superset,'Superset A');assert.equal(p.workoutLogs['2026-12-14'].title,'Keep');
});
test('replace existing unstarted workout requires explicit mode, preserves notes and training association, clears no unrelated data',()=>{
 const p=workout(),log=p.workoutLogs[date];log.sets={};log.trainingPlan={runId:'run',day:3};
 assert.throws(()=>review(newPlan(),p),/already saved/);
 const c=newPlan({mode:'replace'}),r=review(c,p),out=commit(r,c,p);
 assert.equal(r.summary.replacement,true);assert.ok(r.summary.rows.find(x=>x.label==='Change').value.includes(log.title));
 assert.equal(out.writes[0].value.notes,'Keep this note');assert.deepEqual(out.writes[0].value.trainingPlan,log.trainingPlan);assert.deepEqual(out.writes[0].value.sets,{});
 assert.throws(()=>review(c,{workoutLogs:{}}),/No workout is saved/);
});
test('full replacement protects recorded checked or unchecked actuals, skipped/finished sessions, scheduled rest, removed dates and rest/activity records',()=>{
 const c=newPlan({mode:'replace'});
 assert.throws(()=>review(c,workout()),/recorded sets/);
 for(const mutation of [
  l=>{l.sets={bench:[{done:false,weight:120}]};},l=>{l.sets={};l.exercises[0].skipped=true;},l=>{l.sets={};l.status='finished';},l=>{l.sets={};l.finishedAt=new Date(now).toISOString();},l=>{l.sets={};l.dayType='rest';}
 ]){const p=workout();mutation(p.workoutLogs[date]);assert.throws(()=>review(c,p));}
 assert.throws(()=>review(newPlan(),{workoutLogs:{},trainingRestDays:{[date]:{runId:'r'}}}),/scheduled rest/);
 assert.throws(()=>review(newPlan(),{workoutLogs:{},workoutRemovedDates:{[date]:true}}),/paused workout/);
});
test('full plan validation rejects hidden mutation fields, duplicate names, singleton group, unsupported tracking, excessive sets and dates',()=>{
 for(const extra of [
  {date:'2026-12-14'},{date:'2026-12-23'},{mode:'upsert'},{title:''},{exercises:[]},
  {exercises:[planExercise('x','Lift','Superset A')]},{exercises:[planExercise('x'),planExercise('X')]},
  {exercises:[planExercise('x','Lift','',{done:true})]},{exercises:[planExercise('x','Lift','',{trackingType:'automatic'})]},
  {exercises:[planExercise('x','Lift','',{completionMode:'single'})]},{exercises:[planExercise('x','Lift','',{sets:21})]},
  {exercises:Array.from({length:5},(_,i)=>planExercise('x'+i,'Lift','',{sets:20}))},{exercises:[planExercise('x','Lift','',{superset:'Not a group'})]}
 ])assert.throws(()=>newPlan(extra));
 assert.doesNotThrow(()=>newPlan({date:'2026-12-22'}));
});
test('stale workout generation review cannot overwrite intervening logs or a newly paused/rest date',()=>{
 const p={workoutLogs:{},workoutRemovedDates:{},trainingRestDays:{}},c=newPlan(),r=review(c,p);
 p.workoutLogs[date]=workout().workoutLogs[date];assert.throws(()=>commit(r,c,p),/target changed/);
 delete p.workoutLogs[date];p.trainingRestDays[date]={runId:'r'};assert.throws(()=>commit(r,c,p),/target changed/);
 const old=workout();old.workoutLogs[date].sets={};const replace=newPlan({mode:'replace'}),rr=review(replace,old);
 old.workoutLogs[date].notes='changed';assert.throws(()=>commit(rr,replace,old),/target changed/);
});

