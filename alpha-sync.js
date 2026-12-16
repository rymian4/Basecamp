// The parent owns the Firestore reference. Nothing in the editor can submit a write.
import {confirmedCopy,STORAGE_KEYS} from './alpha-sandbox.js?build=11.2';
import {decodePlanner,encodePlanner} from './alpha-codec.js?build=11.2';
import {mergePlanner,EDITABLE_FIELDS} from './alpha-merge.js?build=11.2';

const map=v=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.getPrototypeOf(v)===Object.prototype;
function check(ok,code='planner-invalid'){
 if(!ok)throw Object.assign(new Error('Planner synchronization stopped.'),{code});
}
export function equal(a,b){
 if(a===b)return true;
 if(Array.isArray(a))return Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>equal(v,b[i]));
 if(!map(a)||!map(b))return false;
 const keys=Object.keys(a);
 return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&equal(a[k],b[k]));
}
const names={
 alphaStorage:'Library & layout',bodyMeasurements:'Measurements',customListEntries:'List items',customLists:'Lists',
 dailyCheckins:'Daily check-ins',foodLibrary:'Foods',goals:'Goals',habitCategories:'Habit categories',
 habitCategoryOrder:'Habit category order',habitOrder:'Habit order',mealEntries:'Meals',mealLibrary:'Saved meals',
 mealOrder:'Meal order',mealWeekPlans:'Weekly meal plans',nutritionFavorites:'Nutrition favorites',
 performanceGoals:'Performance goals',preferences:'Preferences',prepMealChecks:'Meal prep',recipeLibrary:'Recipes',
 todoCategories:'Task categories',trainingPrograms:'Training programs',trainingProgramRuns:'Scheduled programs',
 todoItems:'Tasks & habits',workoutLogs:'Workouts',workoutRemovedDates:'Workout exclusions',trainingRestDays:'Rest days',
 todoCompletions:'Completed items',habitMissed:'Skipped habits',recurringCompletionDays:'Recurring check-ins',
 groceries:'Groceries',mealGroceryReview:'Grocery review',mealLibraryLayout:'Meal library layout',prep:'Prep checklist',prepTasks:'Prep tasks'
};
const storageNames=['Workout templates','Exercises','Navigation','Modules','List order','Default task view','Home layout','Shopping preferences'];
const keys=(a,b)=>[...new Set([...Object.keys(a||{}),...Object.keys(b||{})])];
const touched=(base,desired)=>EDITABLE_FIELDS.filter(k=>!equal(base[k],desired[k]));
export function readPlanner(snapshot){
 // The live app stores JSON records. Reject a lossy round-trip in any writable
 // subtree. Server-only fields (including timestamps) never enter the mask.
 const copy=confirmedCopy(snapshot),raw=snapshot.data().data;
 for(const k of EDITABLE_FIELDS)check(equal(raw[k],copy[k]));
 return decodePlanner(copy);
}
export function describeChanges(base,desired){
 const result=[];
 for(const k of touched(base,desired)){
  const old=base[k],now=desired[k];
  if(k==='alphaStorage'){
   for(const id of STORAGE_KEYS)if(!equal(old?.[id],now?.[id]))result.push([storageNames[STORAGE_KEYS.indexOf(id)],'Updated']);
   continue;
  }
  if(k!=='groceries'&&(!map(now)||old!=null&&!map(old)||['mealGroceryReview','mealLibraryLayout'].includes(k))){
   result.push([names[k],'Updated']);continue;
  }
  const index=v=>k==='groceries'?Object.fromEntries((v||[]).map(row=>[row.id,row])):v||{};
  const a=index(old),b=index(now),counts=[0,0,0];
  for(const id of keys(a,b))if(!equal(a[id],b[id]))counts[!Object.hasOwn(a,id)?0:!Object.hasOwn(b,id)?2:1]++;
  result.push([names[k],counts.map((n,i)=>n?n+' '+['added','changed','removed'][i]:'').filter(Boolean).join(' · ')||'Updated']);
 }
 return result;
}
export function validateEdit(base,desired){
 check(map(base)&&map(desired));
 for(const k of keys(base,desired)){
  if(equal(base[k],desired[k]))continue;
  check(EDITABLE_FIELDS.includes(k)&&Object.hasOwn(desired,k));
  const value=desired[k];
  if(['groceries','prep','prepTasks'].includes(k))check(Array.isArray(value));
  else check(map(value));
  if(k==='groceries')check(value.every(row=>map(row)&&typeof row.name==='string'&&typeof row.id==='string'&&row.id)&&new Set(value.map(r=>r.id)).size===value.length);
  if(k==='alphaStorage'){
   for(const id of keys(base[k],value)){
    if(equal(base[k]?.[id],value[id]))continue;
    check(STORAGE_KEYS.includes(id)&&(value[id]===undefined||typeof value[id]==='string'));
    if(value[id]===undefined)continue;
    if(id==='basecamp-hide-purchased'){check(['0','1'].includes(value[id]));continue}
    if(id==='basecamp-todo-tab-default-v1'){check(value[id].length<=64);continue}
    let item;
    try{item=JSON.parse(value[id])}catch{check(false)}
    if(STORAGE_KEYS.indexOf(id)<3)check(Array.isArray(item));
    else check(map(item));
   }
  }
 }
 encodePlanner(desired);
 return touched(base,desired);
}
export function proposedPlanner(base,initial,edited,committed=base){
 check(map(edited)&&map(initial));
 const desired={...base};
 for(const key of keys(initial,edited)){
  if(equal(initial[key],edited[key]))continue;
  check(EDITABLE_FIELDS.includes(key)&&Object.hasOwn(edited,key));
  desired[key]=edited[key];
 }
 // The frame omits empty legacy defaults until first use. After a successful
 // save, clearing the final record should store an empty map, not remove a field.
 for(const k of ['workoutLogs','workoutRemovedDates','alphaStorage','prep']){
  if(!Object.hasOwn(desired,k)&&Object.hasOwn(committed,k))desired[k]=k==='prep'?[]:{};
 }
 validateEdit(committed,desired);
 return desired;
}
export async function syncPlanner({db,ref,runTransaction,serverTimestamp,current,base,desired}){
 const authorized=validateEdit(base,desired);
 check(current(),'stale');
 if(!authorized.length)return {planner:base,written:[]};
 return runTransaction(db,async tx=>{
  check(current(),'stale');
  const snapshot=await tx.get(ref);
  check(current(),'stale');
  check(snapshot.exists(),'missing');
  const remote=readPlanner(snapshot);
  const planner=mergePlanner(remote,base,desired);
  const encoded=encodePlanner(planner);
  const written=touched(remote,planner),patch={};
  for(const key of written){
   check(authorized.includes(key)&&Object.hasOwn(encoded,key));
   patch['data.'+key]=encoded[key];
  }
  check(current(),'stale');
  if(written.length)tx.update(ref,{...patch,updatedAt:serverTimestamp()});
  return {planner,written};
 });
}

// Store only modified sections and necessary comparison fields, scoped to a tab
// and Firebase UID. An old draft never runs a transaction on its own.
const families=[
 ['workoutLogs','workoutRemovedDates','trainingRestDays','trainingProgramRuns'],
 ['todoItems','todoCompletions','habitMissed','recurringCompletionDays'],
 ['mealEntries','prepMealChecks','mealOrder'],['prep','prepTasks']
];
export function draftText(uid,base,desired){
 const dirty=touched(base,desired);
 if(!dirty.length)return '';
 const fields=[...new Set([...dirty,...families.filter(list=>list.some(k=>dirty.includes(k))).flat()])];
 const subset=doc=>Object.fromEntries(fields.filter(k=>Object.hasOwn(doc,k)).map(k=>[k,doc[k]]));
 return JSON.stringify({v:1,uid,fields,base:subset(base),desired:subset(desired)});
}
export function recoverDraft(text,uid,cloud){
 if(!text)return {base:cloud,desired:cloud};
 const saved=JSON.parse(text);
 check(saved?.v===1&&saved.uid===uid&&Array.isArray(saved.fields)&&saved.fields.every(k=>EDITABLE_FIELDS.includes(k))&&map(saved.base)&&map(saved.desired));
 const recover=values=>{
  const doc={...cloud};
  for(const k of saved.fields)if(Object.hasOwn(values,k))doc[k]=values[k];else delete doc[k];
  return doc;
 };
 const base=recover(saved.base),desired=recover(saved.desired);
 encodePlanner(base);
 validateEdit(base,desired);
 // A conflict keeps the user's original comparison and edits visible.
 // The same transaction checks will prevent blindly overwriting the server.
 try{
  const merged=mergePlanner(cloud,base,desired);
  validateEdit(cloud,merged);
  return {base:cloud,desired:merged};
 }catch(error){if(error.code==='conflict')return {base,desired,conflict:true};throw error}
}
