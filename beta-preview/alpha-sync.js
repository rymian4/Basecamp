// The parent owns the Firestore reference. Nothing in the editor can submit a write.
import {confirmedCopy,STORAGE_KEYS} from './alpha-sandbox.js?build=11.4';
import {decodePlanner,encodePlanner} from './alpha-codec.js?build=11.4';
import {mergePlanner,EDITABLE_FIELDS} from './alpha-merge.js?build=11.4';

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
// Automatic delivery respects any truthy exclusion. Reserve one exact value
// for scheduled rest so removing rest never clears a user-created exclusion.
// Only the wire record carries it. The editor must see the date as planned
// rest, not as a removed workout, so it can move, clear or log the rest day.
const restMarker='basecamp:planned-rest:v1';
const protectedRest=new WeakMap();
function isoDate(s){
 return typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
}
const freeRest=(p,date)=>isoDate(date)&&map(p.trainingRestDays)&&map(p.trainingRestDays[date])&&!p.workoutLogs?.[date];
function unpackRest(planner){
 const protectedDates=new Set();
 for(const [date,value] of Object.entries(planner.workoutRemovedDates||{})){
  if(value!==restMarker||!isoDate(date))continue;
  delete planner.workoutRemovedDates[date];
  if(freeRest(planner,date))protectedDates.add(date);
 }
 protectedRest.set(planner,protectedDates);
 return planner;
}
export function unprotectedRestDates(planner,today){
 if(!planner||!isoDate(today))return [];
 return Object.keys(planner.trainingRestDays||{}).filter(date=>date>=today&&freeRest(planner,date)&&
  !planner.workoutRemovedDates?.[date]&&!protectedRest.get(planner)?.has(date)).sort();
}
function wireRest(remote,planner,dates){
 const protect=new Set(protectedRest.get(remote));
 for(const date of dates)protect.add(date);
 if(!protect.size)return planner;
 const removed={...planner.workoutRemovedDates};
 for(const date of protect){
  if(freeRest(planner,date)&&!removed[date])removed[date]=restMarker;
 }
 return Object.keys(removed).length?{...planner,workoutRemovedDates:removed}:planner;
}
// A queued file can still be delivered after the user moves the imported
// workout away. Pause that source only when this edit moved its exact delivery
// to another date. A deleted plan is governed by its own removal setting.
function protectMovedSources(base,desired){
 if(!map(base)||!map(desired)||equal(base.workoutLogs,desired.workoutLogs))return desired;
 let paused;
 for(const [date,log] of Object.entries(base.workoutLogs||{})){
  if(!isoDate(date)||log?.importSource!=='chatgpt'||!log.sourceSha||
     base.workoutImportReceipts?.[date]?.sha!==log.sourceSha||
     desired.workoutLogs?.[date]||desired.trainingRestDays?.[date]||desired.workoutRemovedDates?.[date])continue;
  const moved=Object.entries(desired.workoutLogs||{}).some(([other,next])=>
   other!==date&&isoDate(other)&&next?.importSource==='chatgpt'&&next.sourceSha===log.sourceSha&&
   base.workoutLogs?.[other]?.sourceSha!==log.sourceSha);
  if(moved){
   paused??={...desired.workoutRemovedDates};
   paused[date]=true;
  }
 }
 return paused?{...desired,workoutRemovedDates:paused}:desired;
}
export function readPlanner(snapshot){
 // The live app stores JSON records. Reject a lossy round-trip in any writable
 // subtree. Server-only fields (including timestamps) never enter the mask.
 const copy=confirmedCopy(snapshot),raw=snapshot.data().data;
 for(const k of EDITABLE_FIELDS)check(equal(raw[k],copy[k]));
 return unpackRest(decodePlanner(copy));
}
// A separate, explicit repair for older saved schedules. Never sweep unrelated
// dates into an edit or override a newly logged, replaced or manually paused day.
export async function protectRestDates({db,ref,runTransaction,serverTimestamp,current,base,today}){
 check(current(),'stale');
 const requested=new Set(unprotectedRestDates(base,today));
 if(!requested.size)return {planner:base,protectedDates:[]};
 return runTransaction(db,async tx=>{
  check(current(),'stale');
  const snapshot=await tx.get(ref);
  check(current(),'stale');
  check(snapshot.exists(),'missing');
  const remote=readPlanner(snapshot);
  const protectedDates=unprotectedRestDates(remote,today).filter(date=>requested.has(date)&&
   equal(base.trainingRestDays[date],remote.trainingRestDays[date]));
  if(!protectedDates.length)return {planner:remote,protectedDates};
  const wire=wireRest(remote,remote,protectedDates);
  const encoded=encodePlanner(wire);
  check(current(),'stale');
  tx.update(ref,{'data.workoutRemovedDates':encoded.workoutRemovedDates,updatedAt:serverTimestamp()});
  return {planner:unpackRest(wire),protectedDates};
 });
}
export function describeChanges(base,desired){
 const result=[];
 if(protectMovedSources(base,desired)!==desired)result.push(['Workout delivery','Paused on the original date']);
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
  if(k==='workoutRemovedDates'){
   for(const date of keys(base[k],value))if(!equal(base[k]?.[date],value[date]))check(value[date]!==restMarker);
  }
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
 desired=protectMovedSources(base,desired);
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
  const restEdits=keys(base.trainingRestDays,desired.trainingRestDays).filter(date=>
   !equal(base.trainingRestDays?.[date],desired.trainingRestDays?.[date]));
  const wire=wireRest(remote,planner,restEdits);
  const encoded=encodePlanner(wire);
  const written=touched(remote,planner),patch={};
  for(const key of written){
   check(authorized.includes(key)&&Object.hasOwn(encoded,key));
   patch['data.'+key]=encoded[key];
  }
  // The suppression and the rest assignment commit atomically, including
  // undo, moving a program slot or swapping a rest date with a session.
  if(restEdits.length&&!written.includes('workoutRemovedDates')&&
     !equal(snapshot.data().data.workoutRemovedDates,encoded.workoutRemovedDates)){
   written.push('workoutRemovedDates');
   patch['data.workoutRemovedDates']=encoded.workoutRemovedDates;
  }
  check(current(),'stale');
  if(written.length)tx.update(ref,{...patch,updatedAt:serverTimestamp()});
  return {planner:unpackRest(wire),written};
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
 const base=recover(saved.base),desired=protectMovedSources(base,recover(saved.desired));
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
