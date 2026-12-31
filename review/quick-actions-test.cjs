const assert=require('node:assert/strict'),fs=require('node:fs');
const src=fs.readFileSync(process.argv[2]||'releases/6.2.6/quick-actions.js','utf8').replace('export function','function');
const log={exercises:['Cardio','Core','Cardio'].map((block,i)=>({name:'Item '+i,id:'e'+i,block,sets:2})),sets:{}};
let addingExerciseIn,workoutDate='2026-12-31',id=0,a71AddContext;
const state={mealEntries:{},mealLibrary:{x:{name:'Egg bites',mealType:'Breakfast',protein:15}}};
const window={},document={getElementById:()=>({close(){}})},localDate=()=> '2026-12-31',getWorkoutLog=()=>log,homeWorkoutStats=()=>({}),demoUUID=()=>String(++id),WORKOUT_ADD_DEFAULTS={},workoutSection=e=>e.block,a642Default=()=> 'reps',a641HasValues=r=>!!r.actualReps;
const noop=()=>{},save=noop,renderWorkouts=noop,renderWorkoutHistory=noop,saveMealChanges=noop,selectMealDate=noop;
const mealDateKey=(d,s)=>d+'|'+s,mealSlotLabel=(s,r)=>r.mealType,scheduleMealSlot=demoUUID,mealMacroText=r=>String(r.protein||''),mealDayEntries=(state,d)=>Object.entries(state.mealEntries).filter(([k])=>k.startsWith(d+'|')).map(([k,r])=>({...r,slot:k.split('|')[1]}));
const order=fs.readFileSync(process.argv[3]||'releases/6.2.5/workout-order.js','utf8');
const WORKOUT_BLOCKS=['Cardio','Core'],a6427Label=()=>'';
const slice=(a,b)=>order.slice(order.indexOf(a),order.indexOf(b,order.indexOf(a)));
const install=src+'\n'+slice('`function a6427Units','function bcWorkoutRunExercises').slice(1)+slice('function bcWorkoutRunExercises','\n')+'\n'+slice('function insertExerciseAtBlockEnd(log,ex,block,key)','function toggleAddWorkoutExercise')+'\nbcQuickInstall();return window.bcQuickPreview';
eval(install.split("return window.bcQuickPreview")[0]);const preview=window.bcQuickPreview;
function run(value,food=false,valid=true){
 addingExerciseIn='Cardio-1';a71AddContext={date:workoutDate};
 const button={dataset:{}},note={},toggle={},box={dataset:{},closest:s=>s==='#a71-add-dialog'?food:{dataset:{block:'Cardio',sectionRun:addingExerciseIn}},querySelector:s=>s==='small'?note:s==='.primary'?button:toggle};
 const input={value,closest:()=>box};preview(input);
 assert.equal(!button.hidden,valid,value+' '+note.textContent);
 if(valid){console.log(button.textContent);preview(input,true);assert.equal(note.textContent,'',note.textContent)}
}
run('I want 3 sets of 100 jump rope swings');
assert.equal(log.exercises.length,4);assert.equal(log.exercises.at(-1).name,'Jump rope');assert.deepEqual(log.sets,{});
run('I just did 3 sets of 100 jump rope swings');
assert.equal(log.exercises.length,4);assert.deepEqual(log.sets['1'],Array(3).fill({done:true,actualReps:100}));
run('Change jump rope to 4 sets');assert.equal(log.exercises.at(-1).sets,4);
run('Change jump rope to 2 sets',false,false);run('I did 3x100 jump rope',false,false);
run('I did 10 minutes of cycling');assert.equal(log.sets['2'][0].durationSeconds,600);
run('Plan two eggs for breakfast',true);
run('I had two eggs for breakfast, 140 calories, 12g protein',true);
assert.deepEqual(Object.values(state.mealEntries),[{name:'Two eggs',notes:'',mealType:'Breakfast',status:'eaten',calories:140,protein:12}]);
run('I ate two eggs for breakfast',true,false);
run('I ate egg bites',true);assert.equal(Object.values(state.mealEntries)[1].protein,15);
workoutDate='2027-01-01';run('I did 15 squats',false,false);run('I had cereal',true,false);
