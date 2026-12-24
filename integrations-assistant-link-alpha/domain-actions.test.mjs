import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createActionService} from './planner-actions.mjs';
import {fixture,owner} from './test-fixture.mjs';
const day='2026-12-19',path='projects/basecamp-app-beta/databases/(default)/documents/users/'+owner.uid+'/planner/main',updateTime=day+'T18:00:00Z';
const enc=v=>v===null?{nullValue:null}:typeof v==='string'?{stringValue:v}:typeof v==='boolean'?{booleanValue:v}:typeof v==='number'?Number.isInteger(v)?{integerValue:String(v)}:{doubleValue:v}:Array.isArray(v)?{arrayValue:{values:v.map(enc)}}:{mapValue:{fields:Object.fromEntries(Object.entries(v).map(([k,x])=>[k,enc(x)]))}};
const exercise={name:'Cable row',block:'Lift',sets:2,reps:'10',rest:'60 sec',trackingType:'weight_reps',completionMode:'sets',superset:''};
const workout={type:'plan_workout',date:day,mode:'create',title:'Fixture workout',exercises:[exercise]};
const meal={type:'log_new_meal',date:day,name:'Fixture sandwich',mealType:'Lunch',nutrition:{calories:420,protein:20.5}};
const logged={title:'Fixture session',importSource:'intelligence',exercises:[{...exercise,id:'e'}],sets:{e:[{weight:20,actualReps:8,done:false},{done:true,weight:25,actualReps:10}]}};
function setup(){
 const f=fixture(),grant={uid:owner.uid,grantRevision:'a'.repeat(43),writeScope:true,groceryScope:true,fitnessScope:true,nutritionScope:true,status:{provider:'chatgpt',realDataEnabled:true,writesEnabled:true,selectedCategories:['life','fitness','nutrition'],selectedWriteCategories:['life','groceries','fitness','nutrition'],fitnessActions:true,nutritionActions:true,workflowActions:true,groceryActions:true,expandedTaskActions:true}};
 const data={workoutLogs:{},workoutRemovedDates:{},trainingRestDays:{},mealEntries:{},todoItems:{},todoCompletions:{},habitMissed:{},recurringCompletionDays:{},groceries:[],prepMealChecks:{}},patches=[],reads=[];
 const service=createActionService({ownerUid:owner.uid,store:f.store,getToken:async()=> 'fixture',clock:()=>Date.parse(day+'T19:00:00Z'),fetchImpl:async(u,o)=>{
  assert.equal(u.pathname,'/v1/'+path);
  if(o.method==='GET'){reads.push(u.searchParams.getAll('mask.fieldPaths'));return Response.json({name:path,updateTime,fields:{data:enc(data)}})}
  assert.equal(u.searchParams.get('currentDocument.updateTime'),updateTime);patches.push({mask:u.searchParams.getAll('updateMask.fieldPaths'),fields:JSON.parse(o.body).fields});
  return Response.json({name:path,updateTime})
 }});
 return {data,grant,patches,reads,preview:c=>service.preview(grant,c,async()=>grant),confirm:r=>service.confirm(grant,{reviewId:r.reviewId,command:r.command,confirmed:true},async()=>grant)};
}
test('workout create shows exact exercises and writes only one dated native record',async()=>{
 const s=setup(),r=await s.preview(workout);assert.equal(s.patches.length,0);assert.equal(r.preview.exercises.length,1);await s.confirm(r);
 assert.deepEqual(s.patches[0].mask,['data.workoutLogs.`'+day+'`','updatedAt']);
 assert.equal(s.patches[0].fields.data.mapValue.fields.workoutLogs.mapValue.fields[day].mapValue.fields.title.stringValue,workout.title);
 await assert.rejects(s.confirm(r));
});
test('logged set changes preserve untouched actuals and reject protected replacement',async()=>{
 const s=setup();s.data.workoutLogs[day]=structuredClone(logged);
 await assert.rejects(s.preview({...workout,mode:'replace'}));
 const r=await s.preview({type:'log_workout_set',date:day,exercise:'Cable row',setNumber:1,actuals:{reps:9,weight:{value:22.5,unit:'lb'}}});await s.confirm(r);
 assert.deepEqual(s.patches[0].mask,['data.workoutLogs.`'+day+'`.sets.e','updatedAt']);
 const records=s.patches[0].fields.data.mapValue.fields.workoutLogs.mapValue.fields[day].mapValue.fields.sets.mapValue.fields.e.arrayValue.values;
 assert.deepEqual(records[1],enc(logged.sets.e[1]));assert.equal(records[0].mapValue.fields.weight.doubleValue,22.5);
});
test('new meal keeps explicit macros; daily plan fills only empty types; existing meal log is a status leaf',async()=>{
 const s=setup(),r=await s.preview(meal);await s.confirm(r);const p=s.patches[0],entry=Object.values(p.fields.data.mapValue.fields.mealEntries.mapValue.fields)[0].mapValue.fields;
 assert.equal(entry.protein.doubleValue,20.5);assert.equal(entry.status.stringValue,'eaten');assert.equal(entry.fat,undefined);
 s.data.mealEntries[day+'|1']={name:'Fixture lunch',mealType:'Lunch',status:'planned'};
 const plan=await s.preview({type:'plan_meals',date:day,meals:[{mealType:'Dinner',name:'Fixture meal',recipe:{servings:1,portion:1,ingredients:[{name:'Rice',quantity:1,unit:'cup',category:'Bread & grains'}],instructions:'Cook rice.'}}]});assert.equal(plan.preview.meals[0].kind,'add');await s.confirm(plan);
 const log=await s.preview({type:'log_meal',date:day,target:'Fixture lunch'});await s.confirm(log);assert.deepEqual(s.patches[2].mask,['data.mealEntries.`'+day+'|1`.status','updatedAt']);
});
test('workflow is one exact conditional patch, stale and revoked grants fail, duplicate domains rejected',async()=>{
 for(const scenario of ['saved','changed','revoked']){
  const s=setup(),command={type:'workflow',commands:[workout,meal,{type:'add_task',title:'Fixture task',date:day},{type:'add_grocery',name:'Fixture grocery',quantity:'1'}]};
  const r=await s.preview(command);assert.equal(r.preview.actions.length,4);assert.equal(s.patches.length,0);
  if(scenario==='changed')s.data.trainingRestDays[day]=true;
  if(scenario==='revoked')s.grant.status.nutritionActions=false;
  if(scenario==='saved'){await s.confirm(r);assert.equal(s.patches.length,1);assert.equal(s.patches[0].mask.length,5)}else{await assert.rejects(s.confirm(r));assert.equal(s.patches.length,0)}
 }
 const s=setup();await assert.rejects(s.preview({type:'workflow',commands:[workout,workout]}));await assert.rejects(s.preview({...meal,date:'2026-12-20'}));await assert.rejects(s.preview({...workout,today:day}));assert.equal(s.patches.length,0);
});
test('only consented native meal refinement can replace one unlogged unprepared slot; exact patch and stale prep protection',async()=>{
 const command={type:'replace_planned_meals',date:day,meals:[{mealType:'Lunch',name:'New rice bowl',recipe:{servings:1,portion:1,ingredients:[{name:'Rice',quantity:1,unit:'cup',category:'Bread & grains'}],instructions:'Cook rice.'}}]};
 const key=day+'|1',meal={name:'Old lunch',mealType:'Lunch',status:'planned',calories:300};
 const native=s=>{s.grant.status.provider='native';s.grant.status.accountMode='owner';s.grant.status.contextPlanning=true;s.data.mealEntries[key]=structuredClone(meal);return s};
 const external=setup();external.data.mealEntries[key]=meal;await assert.rejects(external.preview(command));assert.equal(external.reads.length,0);
 for(const type of ['prepared','eaten','duplicate','permission','missing']){
  const s=native(setup());if(type==='prepared')s.data.prepMealChecks[key]=true;if(type==='eaten')s.data.mealEntries[key].status='eaten';if(type==='duplicate')s.data.mealEntries[day+'|2']={...meal,name:'Second lunch'};if(type==='permission')s.grant.status.contextPlanning=false;if(type==='missing')delete s.data.mealEntries[key];
  await assert.rejects(s.preview(command));assert.equal(s.patches.length,0)
 }
 const stale=native(setup()),old=await stale.preview(command);stale.data.prepMealChecks[key]=true;await assert.rejects(stale.confirm(old));assert.equal(stale.patches.length,0);
 const s=native(setup()),r=await s.preview(command);assert.equal(r.preview.meals[0].kind,'replace');assert.equal(r.preview.meals[0].previous,'Old lunch');assert.ok(s.reads[0].includes('data.prepMealChecks'));assert.equal(s.patches.length,0);
 await s.confirm(r);assert.deepEqual(s.patches[0].mask,['data.mealEntries.`'+key+'`','updatedAt']);const result=s.patches[0].fields.data.mapValue.fields.mealEntries.mapValue.fields[key].mapValue.fields;assert.equal(result.name.stringValue,'New rice bowl');assert.equal(result.calories,undefined);assert.ok(result.recipe);
});
test('bulk plans are native-only, require contextual consent, and cannot use saved refs or replacement mode',async()=>{
 const weekly={type:'plan_weekly_workouts',date:day,end:'2026-12-20',mode:'create',days:[{date:day,title:'A',exercises:[exercise]},{date:'2026-12-20',title:'B',exercises:[exercise]}]};
 const mealWeekly={type:'plan_weekly_meals',date:day,end:'2026-12-20',mode:'fill',days:[{date:day,meals:[{mealType:'Lunch',savedMeal:'Saved meal'}]},{date:'2026-12-20',meals:[{mealType:'Lunch',savedMeal:'Saved meal'}]}]};
 const s=setup();await assert.rejects(s.preview(weekly));await assert.rejects(s.preview(mealWeekly));assert.equal(s.reads.length,0);
 s.grant.status.provider='native';s.grant.status.accountMode='owner';s.grant.status.contextPlanning=true;
 for(const c of [{...weekly,mode:'replace'},{...weekly,days:[weekly.days[1],weekly.days[0]]},mealWeekly,{...mealWeekly,mode:'replace'}])await assert.rejects(s.preview(c));
 assert.equal(s.reads.length,0);assert.equal(s.patches.length,0);
});

test('assistant workout plan uses supplied section runs and never sorts or reunites them',async()=>{
 const s=setup(),blocks=['Warmup','Core','Cardio','Lift','Core','Cardio'],exercises=blocks.map((block,i)=>({...exercise,block,name:'Fixture '+i}));
 const r=await s.preview({...workout,exercises});assert.deepEqual(r.command.exercises.map(e=>e.name),exercises.map(e=>e.name));assert.deepEqual(r.command.exercises.map(e=>e.block),blocks);assert.equal(s.patches.length,0);
 await s.confirm(r);const value=s.patches[0].fields.data.mapValue.fields.workoutLogs.mapValue.fields[day].mapValue.fields.exercises.arrayValue.values;assert.deepEqual(value.map(x=>x.mapValue.fields.block.stringValue),blocks);
 const invalid=setup();await assert.rejects(invalid.preview({...workout,exercises:exercises.map((e,i)=>({...e,superset:[1,4].includes(i)?'Superset A':''}))}));assert.equal(invalid.patches.length,0);
 const supersets=setup(),ordered=[{...exercise,name:'Start',block:'Core',superset:''},{...exercise,name:'First',superset:'Superset B'},{...exercise,name:'Second',superset:'Superset B'},{...exercise,name:'Finish',block:'Core',superset:''}];
 const p=await supersets.preview({...workout,exercises:ordered});assert.deepEqual(p.command.exercises,ordered);
});
