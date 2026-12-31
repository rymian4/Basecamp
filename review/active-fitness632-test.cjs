'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
function check(html){
 for(const part of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi))new vm.Script(part[1]);
 const between=(a,b)=>{
  const start=html.indexOf(a),end=html.indexOf(b,start+a.length);
  assert.ok(start>=0&&end>start,a);return html.slice(start,end);
 };
 const fn=name=>{
  const start=html.indexOf('function '+name+'(');assert.ok(start>=0,name);
  const first=html.slice(start,html.indexOf('\n',start));
  return first.trimEnd().endsWith('}')?first:html.slice(start,html.indexOf('\n}',start)+2);
 };
 const script=[
  between('function normalizeSetTargets(','function setTargetLabel('),
  between('const a641FieldMap=','function a641HasValues('),
  ...['a641Duration','a641ActualLabel','b53142HasActual','hasPerformanceValue','bcFitness'].map(fn),
  between('function bc632Targets(','function bc632UseTarget('),
  between('function saveSetLog(','function uncheckSetLog('),
  between('let bcAdaptive632=null;','function renderPerformanceSet(')
 ].join('\n');
 const day='2026-12-31';
 function workout(options={},rows=[]){
  const ex={id:'lift',name:'Bench press',sets:3,reps:'10',trackingType:'reps',...options};
  const log={title:'Push',notes:'Leave notes intact',exercises:[ex,{id:'other',name:'Row',sets:2,reps:5}],sets:{lift:rows,other:[{done:true,actualReps:5}]}};
  const calls=[];
  const api=new Function('log','ex','calls','day',script+`
   let workoutDate=day;
   const localDate=()=>day,bcTrainActiveDates=new Set([day]),workoutTimer={running:false},getWorkoutLog=()=>log;
   const a64TrackingType=x=>x.trackingType,a6411WeightLabel=lb=>Number(lb.toFixed(2))+' lb',esc=String;
   const state={},homeWorkoutFor=()=>log,isNonWorkoutDay=()=>false,homeWorkoutStats=()=>({status:'progress'});
   const requestAnimationFrame=()=>{},closeSetLog=()=>{},renderWorkouts=()=>{},renderWorkoutHistory=()=>{},b5313AfterSet=()=>{};
   const save=()=>calls.push('save'),manuallyExpandedExercises=new Set(),getSetLogEntry=()=>({log,ex,index:0});
   const document={getElementById:id=>({classList:{contains:()=>true},value:'7',checkValidity:()=>true})};
   const click=adjust=>bcAdaptiveChoose({dataset:{adjust},isConnected:true,closest:()=>({remove(){}})});
   return {log,ex,click,calls,manual:saveSetLog,card:()=>bcAdaptiveCard(log,ex),plan:()=>bcAdaptivePlan(log,ex,0),
    target:i=>bc632Targets(ex,i),summary:()=>bcAdaptiveSeries(ex),observe:()=>bcAdaptiveObserve(day,ex.id,0),
    changeDate:d=>{workoutDate=d},quick:t=>bcFitness({date:()=>day}).parse(t,{kind:'exercise',date:day,id:ex.id})[0]};
  `)(log,ex,calls,day);
  return api;
 }
 const manual=workout();
 manual.manual();
 assert.deepEqual(manual.log.sets.lift,[{done:true,actualReps:7}]);
 assert.equal(manual.ex.setTargets,undefined);
 assert.match(manual.card(),/7 of 10 reps/);assert.match(manual.card(),/Sets 2–3 → 7 reps/);
 manual.click('keep');assert.equal(manual.card(),'');assert.equal(manual.calls.length,1);
 manual.observe();const snapshot=structuredClone(manual.log);
 manual.click('apply');assert.equal(manual.calls.length,2);
 assert.equal(manual.target(0).actualReps,10);
 for(const i of [1,2])assert.equal(manual.target(i).actualReps,7);
 assert.equal(manual.summary(),'10 / 7 / 7 reps');
 assert.deepEqual(manual.log.sets,snapshot.sets);assert.match(manual.card(),/Undo/);
 manual.click('undo');assert.deepEqual(manual.log,snapshot);
 const quick=workout({sets:4,reps:'8–10'});
 const command=quick.quick('9, 6 reps');assert.equal(quick.card(),'');
 command.apply();command.after();assert.match(quick.card(),/Sets 3–4 → 6 reps/);quick.click('apply');
 assert.deepEqual(quick.ex.setTargets,[null,null,{weightLb:null,reps:6},{weightLb:null,reps:6}]);
 const completed={done:true,actualReps:8,weight:75};
 const weight=workout({trackingType:'weight_reps',setTargets:[{reps:8,weightLb:90},{reps:8,weightLb:90},{reps:5,weightLb:100}]},[completed]);
 weight.observe();assert.match(weight.card(),/Set 2 → 75 lb/);
 weight.click('apply');assert.deepEqual(weight.ex.setTargets,[{reps:8,weightLb:90},{reps:8,weightLb:75},{reps:5,weightLb:100}]);
 weight.log.sets.lift.push({done:true,weight:75,actualReps:8});weight.click('undo');
 assert.equal(weight.ex.setTargets[1].weightLb,75);
 const heavy=workout({trackingType:'weight_reps',setTargets:[{reps:8,weightLb:90},{reps:8,weightLb:90},null]},[{...completed,weight:120}]);
 assert.equal(heavy.plan().targets,undefined);
 const assisted=workout({name:'Assisted pull-up',trackingType:'weight_reps',setTargets:[{reps:8,weightLb:90},{reps:8,weightLb:90},null]},[completed]);
 assert.equal(assisted.plan().targets,undefined);
 for(const actualReps of [10,12])assert.equal(workout({},[{done:true,actualReps}]).plan().targets,undefined);
 for(const reps of ['8 per side','AMRAP','8 × 4','0','12-8','15 sec'])assert.equal(workout({reps},[completed]).plan(),null);
 for(const row of [{actualReps:5},{weight:0},{done:true},{memo:'saved'}])assert.equal(workout({},[completed,row]).plan(),null);
 const duration=workout({trackingType:'duration',reps:'1 min'},[{done:true,durationSeconds:45}]);
 duration.observe();duration.click('apply');assert.equal(duration.target(1).durationSeconds,45);
 for(const mutate of [
  t=>t.ex.skipped=true,t=>t.log.status='finished',t=>t.ex.reps='11',t=>t.changeDate('2027-01-01'),
  t=>t.log.sets.lift.push({actualReps:3}),t=>t.log.sets.lift[0].done=false
 ]){
  const t=workout({},[structuredClone(completed)]);t.observe();mutate(t);t.click('apply');
  assert.equal(t.ex.setTargets,undefined);assert.equal(t.calls.length,0);
 }
 console.log('Active workout suggestions passed manual and quick logs, target follow-through, undo, load, duration and stale-state checks.');
}
module.exports=check;
if(require.main===module){
 if(fs.existsSync('built632')){
  const html=fs.readFileSync('built632','utf8');
  check(html.includes('function bcAdaptivePlan(')?html:new Function(fs.readFileSync('active-fitness632.js','utf8').replace('export ','')+';return adaptFitness')()(html));
 }else require('./test632.cjs')().then(({html})=>check(html)).catch(e=>{console.error(e);process.exitCode=1});
}
