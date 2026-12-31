// node review/fitness632-test.cjs releases/6.3.2/fitness632.js
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
(async()=>{
 const read=f=>fs.readFileSync(f,'utf8');
 const apply=new Function(read(process.argv[2]||'fitness632.js').replaceAll('export ','')+';return polishFitness')();
 const html=apply(fs.existsSync('built631')?read('built631'):(await require('./test631.cjs')()).html);
 for(const m of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi))new vm.Script(m[1]);
 function between(start,end){
  const i=html.indexOf(start),j=html.indexOf(end,i+start.length);
  assert.ok(i>=0&&j>i,start);return html.slice(i,j);
 }
 const source=[
  between('function a6427Canonical(','function a6426PrepareGroups('),
  between('function a6428SupersetOrder(','function a6426MoveGroup('),
  between('function workoutSupersetLabel(','const WORKOUT_ADD_DEFAULTS='),
  between('function bcSectionRunForId(','function bcSectionEditable('),
  between('function moveWorkoutExerciseTo(','function moveExerciseWithKeys('),
  between('function b5313NextSet(','function b5313ClusterStats('),
  between('function getSetTarget(','function setTargetLabel('),
  between('const a641FieldMap=','function a641HasValues('),
  between('function bc632Targets(','function renderPerformanceSet(')
 ].join('\n');
 const nodes={};
 const document={getElementById:id=>nodes[id]??={classList:{contains:()=>true},showModal(){this.open=true}}};
 const fields=['a','b','c','d','e'];
 const log={exercises:fields.map((id,i)=>({id,name:id,block:i===3?'Core':'Lift',sets:2,trackingType:'reps',superset:i<2?'A':''})),sets:{a:[{done:true,actualReps:6}]}};
 const calls=[];
 const api=new Function('document','log','calls',source+'\n'+[
  "const a64TrackingType=e=>e.trackingType,workoutDate='2026-12-31',localDate=()=>workoutDate;",
  "const bcSectionEditable=()=>log,getWorkoutLog=()=>log,isNonWorkoutDay=()=>false;",
  "const openSetLog=(...args)=>calls.push(args),updateWorkoutSet=(...args)=>calls.push(args);",
  "function save(){} function renderWorkouts(){} function renderWorkoutHistory(){}",
  "return {targets:bc632Targets,show:bc632ShowOrder,step:bc632Step,log:bc632LogNext,reset:bc632ResetFilters};",
  "function a644ResetHistory(){}"
 ].join('\n'))(document,log,calls);
 const reps='100',tracked={trackingType:'reps',reps};
 assert.deepEqual(api.targets(tracked,0),{actualReps:100});
 for(const reps of ['6–8','10 each','10 per side','AMRAP','0','10001','30 sec'])assert.deepEqual(api.targets({...tracked,reps},0),{});
 assert.deepEqual(api.targets({trackingType:'weight_reps',reps:'6–8',setTargets:[null,{weightLb:135,reps:5}]},1),{weight:135,actualReps:5});
 assert.deepEqual(api.targets({trackingType:'duration',reps:'3 minutes'},0),{durationSeconds:180});
 const action={isConnected:true,dataset:{nextDate:'2026-12-31',nextId:'b',nextIndex:'0'}};
 api.log(action);assert.deepEqual(calls,[['b',0]]);
 log.exercises[1].trackingType='completion';api.log(action);assert.deepEqual(calls.at(-1),['b',0,'done',true]);
 log.status='finished';api.log(action);delete log.status;action.dataset.nextDate='2026-12-30';api.log(action);assert.equal(calls.length,2);
 api.show('a',false);api.step(true);
 assert.deepEqual(log.exercises.map(e=>e.id),['b','a','c','d','e']);
 api.step(true);assert.equal(nodes['bc632-down'].disabled,true);
 api.show('b',true);api.step(true);
 assert.deepEqual(log.exercises.map(e=>e.id),['c','b','a','d','e']);
 assert.deepEqual(log.sets,{a:[{done:true,actualReps:6}]});
 api.show('e',false);assert.ok(nodes['bc632-up'].disabled&&nodes['bc632-down'].disabled);
 api.reset();assert.equal(nodes['a644-history-period'].value,'past');
 console.log('Fitness targets, next set guards, tap reordering and history filters passed');
})().catch(e=>{console.error(e);process.exitCode=1});
