'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const base='releases/6.0.45/',source=fs.readFileSync(base+'alpha-connected.js','utf8'),editor=JSON.parse(fs.readFileSync('planner-6.0.45.json','utf8')).editor;
const code=source.slice(source.indexOf('function mobileScrollEditor('),source.indexOf('function status(message='));
const lib=['briefing.js','guide.js'].map(f=>fs.readFileSync(base+f,'utf8').replaceAll('export ','')).join('\n');
const api=new Function(lib+'\n'+code+';return {releaseWorkoutPreviewEditor,releaseWorkoutImportEditor,releaseBriefingEditor,releaseGuidedEditor,mobileScrollEditor,releaseSettingsEditor,releaseListHeadersEditor,releaseNutritionGroceriesEditor}')();
const html=api.releaseWorkoutPreviewEditor(api.releaseWorkoutImportEditor(api.releaseBriefingEditor(api.releaseNutritionGroceriesEditor(api.releaseListHeadersEditor(api.releaseSettingsEditor(api.mobileScrollEditor(api.releaseGuidedEditor(editor)),'6.0.45'))))));
const native=html.match(/<script id="private-source" type="text\/plain">([\s\S]*?)<\/script>/)[1];
test('full private editor composes and compiles; gym focus removed, JSON import and finished summary retained',()=>{
 assert.doesNotThrow(()=>new vm.Script(native));assert.match(html,/id="bc-train-preview"/);assert.match(html,/id="bc-train-preview-toggle"/);
 assert.match(html,/<button type="button" onclick="bcOpenWorkoutImport\(\)">Paste workout JSON/);
 assert.doesNotMatch(html,/id="b533-gym-toggle"/);assert.doesNotMatch(native,/b533ToggleGym\(/);
 assert.match(html,/bc-train-preview :is\(#workout-exercises,#b53-workout-focus/);
 assert.match(native,/summary\.innerHTML=summary\.hidden\?'':bcFinishedWorkoutMarkup\(log,st\)/);
 assert.match(native,/bcTrainActiveDates\.add\(workoutDate\);bcTrainStartedDates\.add\(workoutDate\);renderedWorkoutDate=null;save\(true\)/);
 assert.match(native,/function a643ShowWorkout\(date\)\{bcTrainResetDate\(date\)/);
});
function harness(){
 const today='2026-12-17',state={log:{title:'Full body',exercises:[{id:'w',name:'Walk',sets:1,reps:'5 min',block:'Warmup',completionMode:'single'},
 {id:'a',name:'Press <safe>',sets:3,reps:'8 reps',rest:'60 sec',block:'Lift',superset:'Superset A',setTargets:[{weightLb:50}]},
 {id:'b',name:'Row',sets:3,reps:'10 reps',block:'Lift',superset:'Superset A'}],sets:{}}};
 const nodes=new Map(),calls=[];
 function node(id){if(!nodes.has(id)){const classes=new Set();nodes.set(id,{hidden:true,innerHTML:'',open:false,classList:{toggle(k,v){if(v)classes.add(k);else classes.delete(k)},contains:k=>classes.has(k),remove:(...k)=>k.forEach(x=>classes.delete(x))},querySelectorAll:()=>[],querySelector:()=>null})}return nodes.get(id)}
 const context={workoutDate:today,localDate:()=>today,getWorkoutLog:()=>state.log,workoutTimer:{running:false},b5313EditExercises:false,editingWorkout:false,showEmptyWorkoutSections:false,addingExerciseIn:null,workoutLogReview:false,
  document:{getElementById:node,querySelector:()=>null},requestAnimationFrame:f=>f(),alert:m=>calls.push(m),closeSetLog(){},closeExerciseEditor(){},renderWorkouts:()=>{calls.push('render');context.bcTrainRefresh(state.log)},
  homeWorkoutStats:l=>({status:!l?'empty':l.dayType||l.status||(Object.values(l.sets||{}).flat().some(x=>x?.done)?'progress':'planned')}),
  WORKOUT_BLOCKS:['Warmup','Lift'],WORKOUT_SECTION_LABELS:{Warmup:'Warm-up',Lift:'Main workout'},workoutSection:e=>e.block,
  a6427Units:(ex,section)=>{const units=[];for(const block of ['Warmup','Lift']){const groups=new Map();ex.forEach((e,i)=>{if(section(e)!==block)return;const label=e.superset||'';if(label&&groups.has(label))groups.get(label).indices.push(i);else{const u={block,label,letter:label?'A':'',indices:[i]};units.push(u);if(label)groups.set(label,u)}})}return units},
  b5313ClusterStats:(log,rows)=>({total:rows.reduce((n,e)=>n+e.sets,0)}),
  a6422Mode:e=>e.completionMode||'sets',a644RecordsFor:(log,e)=>Array.from({length:e.sets},(_,i)=>log.sets?.[e.id]?.[i]||{}),
  setTargetLabel:(e,i)=>e.setTargets?.[i]?e.setTargets[i].weightLb+' lb':'',cleanMobilityReps:s=>s,flSwapName:s=>s,workoutExerciseDisplayName:e=>e.name,
  esc:s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')};
 vm.createContext(context);vm.runInContext(native.slice(native.indexOf('const bcTrainActiveDates='),native.indexOf('function b533RefreshGym(log)')),context);
 return {state,context,node,calls,today};
}
test('preview renders section counts, supersets and prescribed sets/reps without rest, target weight or logging controls',()=>{
 const {state,context,node}=harness();const before=JSON.stringify(state.log);context.bcTrainRefresh(state.log);
 const content=node('bc-train-preview').innerHTML;
 assert.equal(node('bc-train-preview').hidden,false);assert.match(content,/Start workout/);
 assert.match(content,/Warm-up/);assert.match(content,/Main workout/);assert.match(content,/Superset A/);
 assert.match(content,/A1 · Press &lt;safe&gt;/);assert.match(content,/3 sets × 8 reps/);assert.doesNotMatch(content,/Rest:|60 sec|50 lb|bc-train-targets/);
 assert.doesNotMatch(content,/set-check|updateWorkoutSet|<safe>/);assert.equal(JSON.stringify(state.log),before);
});
test('start, preview, resume, date navigation, editing, and finishing only change local display mode',()=>{
 const {state,context,node,today,calls}=harness();const before=JSON.stringify(state.log);
 const panel=node('workouts'),preview=node('bc-train-preview'),back=node('bc-train-preview-toggle');
 context.bcTrainRefresh(state.log);context.bcTrainStart();assert.equal(preview.hidden,true);assert.equal(back.hidden,false);assert.equal(panel.classList.contains('bc-train-preview'),false);
 context.workoutDate='2026-12-18';context.bcTrainRefresh(state.log);assert.equal(preview.hidden,false);assert.doesNotMatch(preview.innerHTML,/Start workout|Resume workout/);context.bcTrainStart();assert.equal(preview.hidden,false);
 context.workoutDate=today;context.bcTrainRefresh(state.log);assert.equal(preview.hidden,true);
 context.workoutTimer.running=true;context.bcTrainBackToPreview();assert.equal(preview.hidden,true);assert.match(calls.at(-1),/Stop the timer/);
 context.workoutTimer.running=false;context.bcTrainBackToPreview();assert.equal(preview.hidden,false);assert.match(preview.innerHTML,/Resume workout/);
 context.b5313EditExercises=true;context.bcTrainRefresh(state.log);assert.equal(panel.classList.contains('bc-train-edit-only'),true);assert.equal(preview.hidden,true);
 context.b5313EditExercises=false;context.bcTrainRefresh(state.log);assert.equal(preview.hidden,false);
 assert.equal(JSON.stringify(state.log),before);
 state.log.status='finished';context.bcTrainRefresh(state.log);assert.equal(preview.hidden,true);assert.equal(back.hidden,true);
 delete state.log.status;context.bcTrainRefresh(state.log);assert.match(preview.innerHTML,/Start workout/);
 state.log.sets.a=[{done:true}];context.bcTrainRefresh(state.log);assert.match(preview.innerHTML,/Resume workout/);assert.match(preview.innerHTML,/1\/3 checked/);
 state.log={dayType:'rest',exercises:[]};context.bcTrainRefresh(state.log);assert.equal(preview.hidden,true);assert.equal(back.hidden,true);
 state.log=null;context.bcTrainRefresh(null);assert.equal(preview.hidden,true);assert.equal(back.hidden,true);
});
