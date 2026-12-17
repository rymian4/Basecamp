'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const base='releases/6.1.10/',source=fs.readFileSync(base+'alpha-connected.js','utf8'),h=JSON.parse(fs.readFileSync('planner-6.1.10.json','utf8')).editor;
const code=source.slice(source.indexOf('function mobileScrollEditor('),source.indexOf('function status(message='));
const lib=['briefing.js','guide.js'].map(f=>fs.readFileSync(base+f,'utf8').replaceAll('export ','')).join('\n');
const api=new Function(lib+'\n'+code+';return {releaseWorkoutPreviewEditor,releaseWorkoutImportEditor,releaseBriefingEditor,releaseGuidedEditor,mobileScrollEditor,releaseSettingsEditor,releaseListHeadersEditor,releaseNutritionGroceriesEditor}')();
const out=api.releaseWorkoutPreviewEditor(api.releaseWorkoutImportEditor(api.releaseBriefingEditor(api.releaseNutritionGroceriesEditor(api.releaseListHeadersEditor(api.releaseSettingsEditor(api.mobileScrollEditor(api.releaseGuidedEditor(h)),'6.1.10'))))));
const native=out.match(/<script id="private-source" type="text\/plain">([\s\S]*?)<\/script>/)[1];
test('manual import is composed in real Train options and the no-workout screen, inside the private editor',()=>{
 assert.match(source,/return releaseHomeGridEditor\(releaseAuditEditor\(releaseWorkoutPreviewEditor\(releaseWorkoutImportEditor\(releaseBriefingEditor/);
 assert.match(out,/<details[^>]*id="workout-more-options"[\s\S]*?onclick="bcOpenWorkoutImport\(\)">Paste workout JSON<\/button>/);
 assert.match(native,/No workout planned for this date\.[\s\S]*?onclick="bcOpenWorkoutImport\(\)">Paste workout JSON/);
 assert.equal((out.match(/id="bc-workout-import"/g)||[]).length,1);
 assert.doesNotThrow(()=>new vm.Script(native));
});
function harness(){
 const date='2026-12-17',state={workoutLogs:{},workoutRemovedDates:{},trainingRestDays:{}},calls=[],els={};
 const context={state,workoutDate:date,workoutTimer:{running:false},localDate:()=>date,mealValidDate:date=>typeof date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(date)&&!isNaN(Date.parse(date))&&new Date(date).toISOString().slice(0,10)===date,
  dayForDate:()=> 'Thursday',formatWorkoutDate:d=>d,ensureWorkoutState(){},isNonWorkoutDay:l=>['rest','activity'].includes(l.dayType),
  b53142HasActual:sets=>Object.values(sets).some(s=>s?.done||s?.weight!=null),a610RestFor:(p,d)=>p.trainingRestDays[d],
  a643BuildPlan:(ex,mode)=>{assert.equal(mode,'manual');if(!Array.isArray(ex)||!ex.length||ex.length>40)throw Error('Invalid exercises');return ex.map(e=>{if(typeof e.name!=='string'||!Number.isInteger(e.sets)||e.sets<1||e.sets>20)throw Error('Invalid exercise');return {name:e.name,sets:e.sets,id:'new-id',block:e.block}})},
  clone:structuredClone,save:()=>calls.push('save'),a643ShowWorkout:d=>calls.push(d),confirm:()=>true,
  document:{getElementById:id=>els[id]??=( {textContent:'',value:'',close(){calls.push('close')},focus(){},showModal(){this.open=true}} )}};
 const helpers=native.slice(native.indexOf('function a643ReplaceReason('),native.indexOf('function a643ShowWorkout('));
 const importCode=native.slice(native.indexOf('function bcWorkoutImportPlan('),native.indexOf('function isLoadTrackable('));
 vm.createContext(context);vm.runInContext(helpers+'\n'+importCode,context);return {context,els,state,calls,date};
}
const sample={date:'2026-12-17',title:'Morning training',exercises:[{name:'Walk',sets:1,block:'Warmup'}],notes:'Easy pace'};
test('pasted plain JSON and fenced GPT JSON use explicit date or selected date; only plan fields reach native commit',()=>{
 const {context,state,calls,els,date}=harness();const d={...sample};delete d.date;
 const p=context.bcWorkoutImportPlan('\x60\x60\x60json\n'+JSON.stringify(d)+'\n\x60\x60\x60',date);
 assert.equal(p.date,date);assert.equal(p.plan.source,'manual');
 els['bc-workout-import-text']={value:JSON.stringify({...sample,sets:{evil:[{done:true}]},status:'finished'})};context.bcImportWorkout();
 assert.equal(state.workoutLogs[date].title,sample.title);assert.equal(state.workoutLogs[date].notes,sample.notes);
 assert.equal(Object.keys(state.workoutLogs[date].sets).length,0);assert.equal(state.workoutLogs[date].status,undefined);
 assert.deepEqual(calls,['save','close',date]);assert.equal(els['bc-workout-import-text'].value,'');
});
test('invalid JSON, invalid dates, empty workouts, paused/rest/finished/logged dates and running timers cannot save',()=>{
 const {context,state,calls,date}=harness();const parse=d=>context.bcWorkoutImportPlan(JSON.stringify(d),date);
 assert.throws(()=>context.bcWorkoutImportPlan('oops',date),/Invalid JSON/);
 assert.throws(()=>parse({...sample,date:'2026-02-30'}),/valid YYYY-MM-DD/);
 assert.throws(()=>parse({...sample,exercises:[]}),/Invalid exercises/);
 state.workoutRemovedDates[date]=true;assert.throws(()=>parse(sample),/paused/);delete state.workoutRemovedDates[date];
 state.trainingRestDays[date]={};assert.throws(()=>parse(sample),/Rest is planned/);delete state.trainingRestDays[date];
 state.workoutLogs[date]={status:'finished'};assert.throws(()=>parse(sample),/finished/);
 state.workoutLogs[date]={sets:{a:[{done:true}]}};assert.throws(()=>parse(sample),/logged sets/);
 state.workoutLogs[date]={dayType:'rest'};assert.throws(()=>parse(sample),/rest or activity/);
 delete state.workoutLogs[date];context.workoutTimer.running=true;assert.throws(()=>parse(sample),/Stop the workout timer/);assert.deepEqual(calls,[]);
});
test('replacement needs confirmation, preserves prior notes and leaves other dates untouched',()=>{
 const {context,state,els,calls,date}=harness();state.workoutLogs[date]={title:'Existing',notes:'Existing note',sets:{},exercises:[]};state.workoutLogs['2026-12-16']={title:'Prior'};
 els['bc-workout-import-text']={value:JSON.stringify(sample)};context.confirm=()=>false;context.bcImportWorkout();assert.equal(state.workoutLogs[date].title,'Existing');assert.deepEqual(calls,[]);
 context.confirm=()=>true;context.bcImportWorkout();assert.equal(state.workoutLogs[date].notes,'Existing note\n\nEasy pace');assert.equal(state.workoutLogs['2026-12-16'].title,'Prior');assert.deepEqual(calls,['save','close',date]);
});
