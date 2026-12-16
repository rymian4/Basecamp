'use strict';
// Run against an Alpha wrapper or a decoded, standalone version of Basecamp.
const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
const h=fs.readFileSync(process.argv[2]||'alpha.html','utf8'),match=h.match(/const snapshot=("(?:\\.|[^"\\])*");/s),s=match?JSON.parse(match[1]):h;
function part(a,b){const start=s.indexOf(a),end=s.indexOf(b,start+a.length);assert.ok(start>=0&&end>start,a);return s.slice(start,end)}
const fn=(name,end)=>part('function '+name+'(',end||'\nfunction ');
for(const m of s.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi))if(!/type=["']module|src=/.test(m[1]))new vm.Script(m[2]);
const {a11TemplateIssue,flPlan}=new Function('const WORKOUT_BLOCKS=["Lift","Cardio"];const workoutSection=e=>e.block;'+fn('a6422TemplateMode')+fn('a6422ValidMode')+fn('a11TemplateIssue')+fn('flPlan','\n\n')+part('const a64TrackingTypes=', 'function a64TrackingType(')+fn('a64SetTracking','\n//')+';return {a11TemplateIssue,flPlan}')();
const ok={block:'Lift',name:'Curl',sets:'3',reps:'10',completionMode:'sets',trackingType:'weight_reps'};
assert.equal(a11TemplateIssue(ok),null);
for(const [key,value] of [['name',' '],['name','a'.repeat(121)],['sets',0],['sets',''],['sets',100],['sets',1.5],['block',''],['reps',' '],['reps','a'.repeat(81)],['rest','x'.repeat(81)]])assert.equal(a11TemplateIssue({...ok,[key]:value})[0],key);
const single={...ok,completionMode:'single',sets:''};
assert.equal(a11TemplateIssue(single),null);assert.equal(flPlan(single).sets,1);
assert.equal(flPlan({...ok,reps:' 12 ',rest:' 15 sec '}).reps,'12');
let unit='kg';
const target=new Function('a6411Prefs',part('const a6412MassPerLb=','\n')+fn('a6411Number')+fn('a6411WeightFromLb')+fn('a6411WeightLabel')+fn('getSetTarget')+fn('setTargetLabel','\n//')+';return setTargetLabel')(()=>({weight:unit}));
assert.equal(target({setTargets:[{weightLb:100,reps:5}]},0),'45.36 kg × 5 reps');
unit='lb';assert.equal(target({setTargets:[{weightLb:100,reps:5}]},0),'100 lb × 5 reps');
let t={mode:'stopwatch',running:true,elapsed:7250,duration:60,done:false};
const timer=new Function('workoutTimer','refreshWorkoutTimer',fn('setWorkoutTimerMode')+';return setWorkoutTimerMode')(t,()=>{});
timer('stopwatch');assert.equal(t.running,true);assert.equal(t.elapsed,7250);timer('countdown');assert.equal(t.running,false);assert.equal(t.elapsed,60000);
for(const sets of [{a:{0:{done:false,weight:10}}},{a:[{done:true,weight:15}]},undefined]){
 let confirmed=false,warning='',saves=0;const log={exercises:[{id:'a',name:'Press'},{id:'b',name:'Bench'}],sets};
 const remove=new Function('getWorkoutLog','save','confirm','renderWorkouts','renderWorkoutHistory','a641HasValues','workoutDate','formatWorkoutDate',fn('removeWorkoutExercise')+';return removeWorkoutExercise')(()=>log,()=>saves++,v=>{warning=v;return confirmed},()=>{},()=>{},r=>!!r?.weight,'2026-12-16',d=>d);
 remove('a');assert.equal(log.exercises.length,2);assert.equal(saves,0);if(sets)assert.ok(warning.includes('actuals'));
 confirmed=true;remove('a');assert.equal(saves,1);assert.equal(log.exercises.length,1);assert.equal(log.sets?.a,undefined);assert.equal(log.exercises[0].id,'b');
}
const els={apply:{},error:{}},swap={id:'a',reviewTemplate:'{}',valid:true};let refreshed=0,items=[{id:'a',name:'Changed'}];
const applyTemplate=new Function('a643WorkoutSwap','flRead','a643W','a643WorkoutStep',fn('a643ApplyWorkoutTemplate')+';return a643ApplyWorkoutTemplate')(swap,()=>items,id=>els[id],()=>refreshed++);
applyTemplate();assert.equal(refreshed,1);assert.match(els.error.textContent,/changed/);items=[];applyTemplate();assert.equal(els.apply.disabled,true);assert.match(els.error.textContent,/unavailable/);
assert.ok(s.includes('#workouts:is(.a610-future,.workout-removed) .b53131-timer'));assert.ok(s.includes('Exercise options for ${esc(ex.name)}'));
assert.ok(s.includes("document.getElementById('b53142-skip').hidden=workoutDate>localDate()"));
console.log('PASS Fitness: field-specific template validation, single-completion sets, preferred target units, timer state, safe exercise removal, stale template review and date controls.');
const lib=new Function([
 part('const workoutDays=','\n'),part('const dayForDate=','\n'),fn('mealShift'),fn('mealValidDate'),fn('a6422ValidMode'),fn('a6422Mode'),fn('a641HasValues'),fn('hasPerformanceValue'),fn('flSwapName'),fn('b53142HasActual'),fn('b53142ExerciseKey'),fn('flExId'),fn('a6421Aliases'),
 part('function a643IdentityIndex(', 'function flExCatalog('),part('function workoutSupersetLabel(', 'const WORKOUT_SECTION_LABELS='),part('function a6427Canonical(', 'function a6426MoveGroup('),
 fn('b5313NextSet'),fn('isNonWorkoutDay'),fn('homeWorkoutFor'),fn('homeWorkoutStats'),fn('isUntouchedTemplate','\n//'),fn('a644RecordsFor'),fn('a643ReplaceReason'),
 part('const a65Kinds=','const a65StatusLabel='),part('const a66StrengthBlocks=','function a66Format('),
 part('const a610Weekdays=','function a610Refresh('),
 'return {a643IdentityIndex,a6427Move,workoutSection,b5313NextSet,a66Dataset,a65Evaluate,a610MovePatch,a610Preview,a610CancelPatch};'
].join('\n'))();
const timed={id:'t',name:'Bike',block:'Cardio',sets:1,completionMode:'single'},pair=(name,id,letter)=>({name,id,block:'Lift',superset:'Superset '+letter,sets:2,completionMode:'sets'});
const grouped=[pair('Press','a1','A'),pair('Curl','a2','A'),pair('Pulldown','b1','B'),pair('Row','b2','B')];
assert.equal(lib.a6427Move(grouped,grouped[2],grouped[0],'Lift',false,true,lib.workoutSection),true);
assert.deepEqual(grouped.map(x=>[x.id,x.superset]),[['b1','Superset A'],['b2','Superset A'],['a1','Superset B'],['a2','Superset B']]);
const log={status:'planned',exercises:grouped,sets:{b1:[{done:true}]}};
assert.equal(lib.b5313NextSet(log).ex.id,'b2');log.sets.b2=[{done:true}];assert.equal(lib.b5313NextSet(log).index,1);
const today='2026-12-14',next='2026-12-15',later='2026-12-16',lift={...ok,id:'l',name:'Bench press',sets:2};
const planner={workoutLogs:{[today]:{status:'finished',exercises:[lift,timed],sets:{l:[{done:true,weight:100,actualReps:8},{done:false,weight:200,actualReps:8}],t:[{done:true,distanceMiles:2,durationSeconds:600}]}},[next]:{status:'planned',exercises:[lift],title:'Gym',sets:{}}},trainingRestDays:{[later]:{createdAt:'2026-12-12'}}};
const idx=lib.a643IdentityIndex([{name:'Bench press',aliases:['Bench']}]),data=lib.a66Dataset(planner,today,idx);
assert.equal(data.days.length,1);assert.equal(data.days[0].volume,800);assert.equal(data.days[0].cardioDistance,2);assert.equal(data.days[0].cardioTime,600);
const goal={kind:'weight_reps',target:150,qualifier:8,start:today,exerciseName:'Bench'};
assert.equal(lib.a65Evaluate(planner,goal,today,idx).status,'active');assert.equal(lib.a65Evaluate(planner,{...goal,target:100},today,idx).status,'reached');
const moved=lib.a610MovePatch(planner,next,later,today);assert.equal(moved.workoutLogs[later].title,'Gym');assert.ok(moved.trainingRestDays[next]);assert.equal(planner.workoutLogs[next].title,'Gym');
assert.throws(()=>lib.a610MovePatch(planner,next,today,today),/finished/);
assert.throws(()=>lib.a610MovePatch(planner,next,later,today,true),/timer/);
const wk=[{kind:'workout',templateId:'gym'},{kind:'rest'},{kind:'rest'},null,null,null,null];
const pre=lib.a610Preview(planner,{weeks:[wk]},today,2,today,[{id:'gym',name:'Gym',exercises:[lift]}]);
assert.equal(pre.ready.length,3);assert.equal(pre.skipped.length,3);
const cancelled=lib.a610CancelPatch(planner,{id:'unrelated'},today);assert.equal(cancelled.count,0);assert.deepEqual(cancelled.patch.workoutLogs,planner.workoutLogs);
assert.ok(!s.includes('b533AddFeedback('));assert.ok(!s.includes("updateWorkoutSet('${ex.id}'"));
console.log('PASS Fitness: superset relettering and rounds, analytics excluding unchecked values, goal aliases, calendar swaps and protected days, scheduling and cancellation.');
