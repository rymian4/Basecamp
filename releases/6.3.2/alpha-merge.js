// Alpha 11.2. Three-way reconciliation on decoded JSON, sharing the live
// planner's rules for task schedules, recurrence, set identity and finishes.
// Only known editable fields participate. Everything else comes from the server.
const keyed = [
  'alphaStorage','bodyMeasurements','customListEntries','customLists','dailyCheckins',
  'foodLibrary','goals','habitCategories','habitCategoryOrder','habitOrder',
  'mealEntries','mealLibrary','mealOrder','mealWeekPlans','nutritionFavorites',
  'performanceGoals','preferences','prepMealChecks','recipeLibrary','todoCategories',
  'trainingPrograms','trainingProgramRuns'
];
const workouts = ['workoutLogs','workoutRemovedDates','trainingRestDays'];
const completions = ['todoCompletions','habitMissed','recurringCompletionDays'];
const atomic = ['mealGroceryReview','mealLibraryLayout','prep','prepTasks'];
export const EDITABLE_FIELDS = Object.freeze([...keyed,'todoItems',...workouts,...completions,'groceries',...atomic]);

function conflict(){
  // Neither personal record titles nor the contents of conflicting edits leave this module.
  throw Object.assign(new Error('Conflicting planner changes.'), {code:'conflict'});
}
const map = v => v != null && typeof v==='object' && !Array.isArray(v);
const get = (obj,key) => obj && Object.hasOwn(obj,key) ? obj[key] : undefined;
const keys = (...maps) => new Set(maps.flatMap(value=>Object.keys(value||{})));
function put(out,key,value){
  if(key==='__proto__'||key==='constructor'||key==='prototype')conflict();
  if(value===undefined)delete out[key];else out[key]=value;
}
function same(a,b){
  if(a===b)return true;
  if(Array.isArray(a))return Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>same(v,b[i]));
  if(!map(a)||!map(b))return false;
  const names=Object.keys(a);
  return names.length===Object.keys(b).length&&names.every(k=>Object.hasOwn(b,k)&&same(a[k],b[k]));
}
function choose(r,b,d,both=conflict){
  if(same(b,d))return r;
  if(same(b,r)||same(r,d))return d;
  return both(r,b,d);
}
// Only these preference values are dictionaries of independent records.
// A drink or link is still atomic: edits to the same id must agree.
const preferenceMaps=new Set(['drinksById','mealHabitLinks','mealHabitUndo','skippedMealsByKey']);
function records(r,b,d,both=conflict,nested){
  if(!map(r)||!map(d)||(b!==undefined&&!map(b)))conflict();
  const out={...r};
  for(const key of keys(b,d)){
    const mine=get(d,key), before=get(b,key);
    if(!same(before,mine))put(out,key,choose(get(r,key),before,mine,nested?.has(key)?records:both));
  }
  return out;
}

// Keep recurrence fields together, while supporting a rename on one device
// and an independent note edit on the other.
const scheduleKeys=['type','listId','date','frequency','interval','days'];
const schedule=item=>item&&Object.fromEntries(scheduleKeys.filter(k=>Object.hasOwn(item,k)).map(k=>[k,item[k]]));
function task(r,b,d){
  if(!map(r)||!map(b)||!map(d))conflict();
  const times=choose(schedule(r),schedule(b),schedule(d));
  const out={...r};
  for(const k of keys(b,d))if(!scheduleKeys.includes(k))put(out,k,choose(get(r,k),get(b,k),get(d,k)));
  for(const k of scheduleKeys)put(out,k,times[k]);
  return out;
}

// Merge related records as a unit. A missing entry means an actual deletion.
function related(out,remote,base,desired,fields,resolve){
  const row=(p,k)=>fields.map(f=>get(p[f],k));
  for(const f of fields){
    if(!same(base[f],desired[f])&&[remote,base,desired].some(p=>p[f]!==undefined&&!map(p[f])))conflict();
    if(map(remote[f]))out[f]={...remote[f]};
  }
  for(const k of keys(...fields.flatMap(f=>[base[f],desired[f],remote[f]]))){
    const r=row(remote,k), b=row(base,k), d=row(desired,k);
    const merged=resolve(r,b,d,k);
    fields.forEach((field,i)=>{
      if(!same(merged[i],r[i]))put(out[field]??={},k,merged[i]);
    });
  }
}
const stamp=t=>typeof t==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(t)&&Number.isFinite(Date.parse(t))&&new Date(t).toISOString()===t;
function occurrence(r,b,d){
  // Preserve the first real tap and its corresponding local calendar day.
  const i=r[0]&&d[0]?0:1;
  if(r[1-i]||d[1-i]||!stamp(r[i])||!stamp(d[i]))conflict();
  const first=r[i]<=d[i]?r:d;
  if(i===0&&r[i]===d[i]&&(!r[2]||!d[2]))return [first[0],undefined,r[2]||d[2]];
  return first;
}
function mergeSets(r,b,d){
  if(!Array.isArray(r)||!Array.isArray(d)||(b!==undefined&&!Array.isArray(b)))conflict();
  const length=Math.max(r.length,b?.length||0,d.length);
  const out=Array.from({length},(_,i)=>choose(r[i]??undefined,b?.[i]??undefined,d[i]??undefined,records)??null);
  while(out.length&&out.at(-1)===null)out.pop();
  return out;
}
function exercises(log){
  const index=new Map();
  if(!Array.isArray(log.exercises))conflict();
  for(const ex of log.exercises){
    if(typeof ex?.id!=='string'||!ex.id||index.has(ex.id))conflict();
    index.set(ex.id,ex);
  }
  return index;
}
function checkPlan(base,plan,logged){
  if(same(base.exercises,plan.exercises))return;
  const before=exercises(base), next=exercises(plan), actual=exercises(logged);
  // Replacing a session cannot inherit concurrent notes, progress or actuals.
  if(before.size&&![...before.keys()].some(id=>next.has(id)))conflict();
  for(const id of keys(base.sets,logged.sets)){
    if(same(get(base.sets,id),get(logged.sets,id)))continue;
    if(!next.has(id)||!same(next.get(id),actual.get(id)))conflict();
  }
}
function mergeLog(r,b,d){
  if(!map(r)||!map(b)||!map(d))conflict();
  for(const k of ['dayType','trainingPlan','templateId','importSource','sourceSha']){
    if(!same(r[k],d[k]))conflict();
  }
  checkPlan(b,r,d);
  checkPlan(b,d,r);
  const out={...r};
  for(const k of keys(b,d)){
    const value=choose(get(r,k),get(b,k),get(d,k),(rv,bv,dv)=>{
      if(k==='sets')return records(rv,bv,dv,mergeSets);
      if(k==='finishedAt'&&r.status==='finished'&&d.status==='finished'&&stamp(rv)&&stamp(dv))return rv<dv?rv:dv;
      conflict();
    });
    put(out,k,value);
  }
  return out;
}
function hasProgress(log){
  if(log.finishedAt||log.dayType||log.status&&log.status!=='planned'||!Array.isArray(log.exercises))return true;
  if(log.exercises.some(item=>item?.skipped===true))return true;
  const entered=value=>value!==undefined&&value!==null&&value!=='';
  return Object.values(log.sets||{}).some(rows=>Object.values(rows||{}).some(entry=>entry!=null&&(
    !map(entry)||entry.done===true||entered(entry.weight)||entered(entry.actualReps)||
    Object.keys(entry).some(key=>!['done','weight','actualReps'].includes(key)))));
}
function session(r,b,d){
  if(same(b,d))return r;
  // Moving an unstarted session onto a rest day can swap their dates. A
  // completed day or even one logged actual must never turn into planned rest.
  if(d[2]&&b[0]&&hasProgress(b[0]))conflict();
  const merged=choose(r,b,d,()=>{
    if(r[1]||b[1]||d[1]||r[2]||b[2]||d[2])conflict();
    return [mergeLog(r[0],b[0],d[0]),d[1],d[2]];
  });
  if(merged.filter(Boolean).length>1)conflict();
  return merged;
}

// Different devices can both remove the same source and add a new destination.
// Merging just the keys would duplicate a moved meal or workout.
function checkMoves(remote,base,desired,fields){
  for(const f of fields){
    const r=remote[f],b=base[f],d=desired[f];
    if(!b||same(b,d)||same(r,b)||same(r,d))continue;
    if(!Object.keys(b).some(k=>get(b,k)&&!get(r,k)&&!get(d,k)))continue;
    const added=items=>Object.keys(items||{}).filter(k=>!get(b,k));
    const cloud=added(r),mine=added(d);
    if(cloud.some(k=>!get(d,k))&&mine.some(k=>!get(r,k)))conflict();
  }
}

// Cancelling a program removes its future assignments. A concurrent move
// of one of those assignments must not put it back on a different day.
function checkRunChanges(remote,base,desired){
  const run=(p,id)=>get(p.trainingProgramRuns,id);
  for(const field of ['workoutLogs','trainingRestDays']){
    const assignment=slot=>field==='workoutLogs'?slot?.trainingPlan:slot;
    for(const date of keys(base[field],desired[field],remote[field])){
      const source=get(base[field],date),r=get(remote[field],date),d=get(desired[field],date);
      if(same(r,d))continue;
      for(const [item,other] of [[r,desired],[d,remote]]){
        const id=assignment(item)?.runId;
        if(!id||same(item,source)||same(run(remote,id),run(desired,id)))continue;
        if(!same(run(base,id),run(other,id)))conflict();
      }
    }
  }
}

// Groceries are an ordered array in the live schema. Use stable ids for
// independent edits and additions. Reject conflicting reorders or duplicate ids.
function groceries(r,b,d){
  function byId(items){
    if(!Array.isArray(items))conflict();
    const ids=new Set();
    for(const item of items){
      if(typeof item?.id!=='string'||!item.id||ids.has(item.id))conflict();
      ids.add(item.id);
    }
    return Object.fromEntries(items.map(item=>[item.id,item]));
  }
  const cloud=byId(r), before=byId(b), mine=byId(d);
  const merged=records(cloud,before,mine);
  const order=items=>items.map(item=>item.id).filter(id=>Object.hasOwn(merged,id));
  const existing=items=>order(items).filter(id=>Object.hasOwn(before,id));
  const selected=choose(existing(r),existing(b),existing(d));
  const primary=same(selected,existing(r))?order(r):order(d);
  return [...new Set([...primary,...order(r),...order(d)])].map(k=>merged[k]);
}

export function mergePlanner(remote,base,desired){
  if(![remote,base,desired].every(map))conflict();
  const out={...remote};
  for(const k of [...keyed,'todoItems','groceries',...atomic]){
    if(same(base[k],desired[k]))continue;
    const combine=k==='todoItems'?(r,b,d)=>records(r,b,d,task):k==='groceries'?groceries:
      k==='preferences'?(r,b,d)=>records(r,b,d,conflict,preferenceMaps):
      keyed.includes(k)?(r,b,d)=>records(r,b,d):conflict;
    put(out,k,choose(remote[k],base[k],desired[k],combine));
  }
  related(out,remote,base,desired,completions,(r,b,d,key)=>{
    const id=key.split('|')[0],times=p=>schedule(get(p.todoItems,id));
    if(!same(r,d)){
      if(!same(b,d)&&!same(times(base),times(remote)))conflict();
      if(!same(b,r)&&!same(times(base),times(desired)))conflict();
    }
    if(same(b,d))return r;
    const result=choose(r,b,d,occurrence);
    if(result[0]&&result[1]||result[2]&&!result[0])conflict();
    return result;
  });
  related(out,remote,base,desired,workouts,session);
  checkMoves(remote,base,desired,['mealEntries','workoutLogs','trainingRestDays']);
  if(!same(remote.trainingProgramRuns,desired.trainingProgramRuns))checkRunChanges(remote,base,desired);
  // Legacy prep checkboxes are positional. A reordered checklist changes
  // their meaning even when no one else checked a box.
  if(!same(remote.prep,desired.prep)&&!same(remote.prepTasks,desired.prepTasks)&&(
    !same(base.prep,desired.prep)&&!same(base.prepTasks,remote.prepTasks)||
    !same(base.prep,remote.prep)&&!same(base.prepTasks,desired.prepTasks)
  ))conflict();
  // Never attach a new preparation check to a concurrently replaced meal.
  for(const key of keys(base.prepMealChecks,desired.prepMealChecks,remote.prepMealChecks)){
    const meal=p=>get(p.mealEntries,key), check=p=>get(p.prepMealChecks,key);
    if(same(meal(remote),meal(desired))||same(check(remote),check(desired)))continue;
    if(!same(meal(base),meal(remote))&&!same(check(base),check(desired))||
       !same(meal(base),meal(desired))&&!same(check(base),check(remote)))conflict();
  }
  // All three inputs are plain, decoded planner records. Return no shared references.
  return JSON.parse(JSON.stringify(out));
}
