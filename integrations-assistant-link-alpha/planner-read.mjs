// One hardcoded owner document, GET only. Return only bounded, allowlisted fields.
// Never return IDs, free-form notes, source metadata, profiles or raw documents.
import {CATEGORIES,OAuthError} from './oauth.mjs';
import {extensionOptions,extensionReadFields,extensionRead} from './extended-actions.mjs';
import {setupReadFields,setupRead} from './setup-actions.mjs';
import {DEFAULT_ZONE,normalizeZone} from './timezone.mjs';
const fail=(code='temporarily_unavailable',status=503)=>{throw new OAuthError(code,status)};
const uidOK=v=>typeof v==='string'&&/^[-A-Za-z0-9_]{1,128}$/.test(v);
const map=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const entries=v=>map(v)?Object.entries(v):[];
const get=(v,k)=>map(v)&&Object.hasOwn(v,k)?v[k]:undefined;
const str=(v,n=120)=>typeof v==='string'?v.trim().slice(0,n):'';
const num=(v,max=1e8)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=max?v:null;
const dateOK=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const ord=v=>Date.parse(v+'T00:00:00Z')/86400000;
export function ownerToday(now=Date.now(),timeZone=DEFAULT_ZONE){if(!normalizeZone(timeZone))fail('invalid_date',400);const p=new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(now));return ['year','month','day'].map(k=>p.find(r=>r.type===k).value).join('-')}
const metrics=Object.freeze({steps:'steps',activeCalories:'kcal',exerciseMinutes:'min',distanceMiles:'mi',sleepMinutes:'min',restingHR:'bpm',hrv:'ms',vo2max:'mL/kg/min'});
const goalFields=Object.freeze({
 life:{habitPercent:['%',1,100]},fitness:{weeklyWorkouts:['sessions/week',1,7]},
 nutrition:{calories:['kcal/day',1,20000],protein:['g/day',1,1000],carbs:['g/day',1,2000],fat:['g/day',1,1000]},
 wellness:{steps:['steps/day',1,100000],exerciseMinutes:['min/day',1,1440],sleepHours:['h/night',0.1,24]}
});
const goalKinds=Object.freeze({weight_reps:['weight','reps'],reps_weight:['reps','weight'],reps:['reps'],duration:['duration'],weight_duration:['weight','duration'],duration_weight:['duration','weight'],distance:['distance'],distance_time:['distance','duration'],time_distance:['duration','distance'],completion:['count']});
const goalUnits=Object.freeze({weight:['lb',10000],reps:['reps',10000],duration:['sec',86400],distance:['mi',1000],count:['sessions',10000]});
function currentGoals(data,category){
 const goals={};
 for(const [k,[unit,min,max]] of Object.entries(goalFields[category])){
  const value=num(get(data.goals,k),max);if(value!==null&&value>=min&&(k==='sleepHours'?Math.abs(value*10-Math.round(value*10))<1e-7:Number.isInteger(value)))goals[k]={value,unit};
 }
 if(category==='fitness'){
  const performance=[];
  for(const [,g] of entries(data.performanceGoals)){
   if(!map(g)||g.archived||!str(g.exerciseName)||!dateOK(g.start)||g.due&&(!dateOK(g.due)||g.due<g.start))continue;
   const kinds=get(goalKinds,g.kind);if(!kinds)continue;
   const read=(metric,key,zero=false)=>{const [unit,max]=goalUnits[metric],value=num(g[key],max);return value!==null&&(zero||value>0)&&(!['reps','duration','count'].includes(metric)||Number.isInteger(value))?{value,unit}:null};
   const target=read(kinds[0],'target'),qualifier=kinds[1]?read(kinds[1],'qualifier',kinds[1]==='weight'):null;
   if(!target||kinds[1]&&!qualifier)continue;
   performance.push({exercise:str(g.exerciseName),kind:g.kind,start:g.start,...(g.due?{due:g.due}:{}),target,...(qualifier?{qualifier}:{})});
  }
  goals.performance=performance.slice(0,20);goals.performanceTruncated=performance.length>20;
 }
 return goals
}
export function masks(category,date){
 const d='`'+date+'`',goals=Object.keys(get(goalFields,category)||{}).map(k=>'data.goals.'+k);
 if(Object.hasOwn(extensionOptions,category))return extensionReadFields(category,date).map(k=>'data.'+k);
 switch(category){
 case 'profile':case 'goals':return setupReadFields(category).map(k=>'data.'+k);
 case 'life':return ['data.todoItems','data.todoCompletions','data.habitMissed','data.recurringCompletionDays',...goals];
 case 'fitness':return ['data.workoutLogs.'+d,'data.workoutRemovedDates.'+d,'data.trainingRestDays.'+d,'data.performanceGoals',...goals];
 case 'nutrition':return ['data.mealEntries',...goals];
 case 'wellness':return Object.keys(metrics).map(k=>'data.healthSnapshot.series.'+k).concat(['data.dailyCheckins.'+d+'.sleepMinutes',...goals]);
 default:fail('invalid_request',400)
 }
}
export function decodeValue(v,depth=0){
 if(depth>20||!map(v))return null;
 if(Object.hasOwn(v,'nullValue'))return null;
 if(typeof v.stringValue==='string')return v.stringValue;
 if(typeof v.booleanValue==='boolean')return v.booleanValue;
 if(typeof v.integerValue==='string'&&/^-?\d+$/.test(v.integerValue)){const n=Number(v.integerValue);return Number.isSafeInteger(n)?n:null}
 if(typeof v.doubleValue==='number'&&Number.isFinite(v.doubleValue))return v.doubleValue;
 if(typeof v.timestampValue==='string')return v.timestampValue;
 if(v.arrayValue)return (v.arrayValue.values||[]).map(x=>decodeValue(x,depth+1));
 if(v.mapValue)return Object.fromEntries(entries(v.mapValue.fields).filter(([k])=>!['__proto__','constructor','prototype'].includes(k)).map(([k,x])=>[k,decodeValue(x,depth+1)]));
 return null
}
export function due(item,date){
 if(!dateOK(item.date)||date<item.date)return false;
 const n=Number.isInteger(item.interval)&&item.interval>=1&&item.interval<=365?item.interval:1;
 const a=new Date(item.date+'T00:00:00Z'),b=new Date(date+'T00:00:00Z'),delta=ord(date)-ord(item.date);
 if(item.frequency==='weeks'){const first=(a.getUTCDay()+6)%7,d=(b.getUTCDay()+6)%7;return Math.floor((delta+first)/7)%n===0&&(Array.isArray(item.days)&&item.days.length?item.days:[first]).includes(d)}
 if(['months','years'].includes(item.frequency)){const m=(b.getUTCFullYear()-a.getUTCFullYear())*12+b.getUTCMonth()-a.getUTCMonth(),end=new Date(Date.UTC(b.getUTCFullYear(),b.getUTCMonth()+1,0)).getUTCDate();return m%(n*(item.frequency==='years'?12:1))===0&&b.getUTCDate()===Math.min(a.getUTCDate(),end)}
 return delta%n===0
}
function life(data,date,today){
 const tasks=[],habits=[];let open=0,done=0;
 for(const [id,t] of entries(data.todoItems)){
  if(!map(t)||!str(t.title)||!['task','habit','recurring'].includes(t.type))continue;
  const completed=d=>!!get(data.todoCompletions,id+'|'+d);
  if(t.type==='habit'){const done=completed(date),missed=!!get(data.habitMissed,id+'|'+date);if(due(t,date)||done||missed)habits.push({title:str(t.title),status:done?'done':missed?'not_done':'pending'});continue}
  if(t.type==='recurring'){
   // Do not invent next-occurrence state or overdue status for recurring tasks.
   if(due(t,date))tasks.push({title:str(t.title),dueDate:date,kind:'recurring',status:completed(date)?'done':'scheduled_occurrence'});
   continue
  }
  if(!dateOK(t.date)||t.date>date||date!==today&&t.date!==date)continue;
  const isDone=completed(t.date);if(isDone&&t.date!==date)continue;
  if(isDone)done++;else open++;
  tasks.push({title:str(t.title),dueDate:t.date,kind:'task',status:isDone?'done':t.date<today?'overdue':'open'})
 }
 tasks.sort((a,b)=>a.dueDate.localeCompare(b.dueDate));return {tasks:tasks.slice(0,60),oneOffOpen:open,oneOffCompleted:done,habits:habits.slice(0,60),habitCount:habits.length,habitsDone:habits.filter(x=>x.status==='done').length,truncated:tasks.length>60||habits.length>60,coverage:'Dated tasks and habit logs; recurring items show scheduled occurrences, not the next outstanding occurrence.'}
}
const actualFields=Object.freeze({weight:['weightLb',10000],actualReps:['actualReps',10000],durationSeconds:['durationSeconds',86400],distanceMiles:['distanceMiles',1000]});
const trackingTypes=new Set(['completion','reps','weight_reps','duration','weight_duration','distance','distance_duration']);
function fitness(data,date,{detail=true,exerciseName}={}){

 if(get(data.workoutRemovedDates,date))return {status:'removed',exercises:[]};
 const w=get(data.workoutLogs,date);if(!map(w)||!Array.isArray(w.exercises))return {status:get(data.trainingRestDays,date)?'scheduled_rest':'no_record',exercises:[]};
 if(['rest','activity'].includes(w.dayType)&&w.exercises.length===0)return {status:w.dayType,title:str(w.title),exercises:[]};
 const items=[];let done=0,total=0,skipped=0,actualBudget=exerciseName?20:100;
 for(const e of w.exercises){
  if(!map(e)||!str(e.name)||!Number.isInteger(e.sets)||e.sets<1||e.sets>100)continue;
  const raw=typeof e.id==='string'?get(w.sets,e.id):undefined;
  const selected=detail&&(!exerciseName||str(e.name).toLowerCase()===exerciseName.toLowerCase()), actuals=[];
  let checked=0,recorded=0;
  for(let i=0;i<e.sets;i++){
   const r=Array.isArray(raw)?raw[i]:get(raw,String(i));if(r?.done!==true)continue;
   checked++;
   if(!selected)continue;
   const values={};
   for(const [key,[out,max]] of Object.entries(actualFields)){
    // Native weight is canonical lb; distance is miles regardless of display unit.
    const v=num(get(r,key),max);if(v!==null&&(!['actualReps','durationSeconds'].includes(key)||Number.isInteger(v)))values[out]=v;
   }
   if(!Object.keys(values).length)continue;
   recorded++;if(actuals.length<20&&actualBudget>0&&items.length<60){actuals.push({set:i+1,...values});actualBudget--}
  }
  total+=e.sets;done+=checked;if(e.skipped===true)skipped++;
  if(selected)items.push({name:str(e.name),section:str(e.block,70),sets:e.sets,checked,skipped:e.skipped===true,
   ...(trackingTypes.has(e.trackingType)?{trackingType:e.trackingType}:{}),
   ...(str(e.reps,80)?{prescribedReps:str(e.reps,80)}:{}),...(str(e.rest,80)?{prescribedRest:str(e.rest,80)}:{}),
   actuals,recordedSets:recorded,actualsTruncated:recorded>actuals.length})

 }
 return {status:w.status==='finished'||w.finishedAt?'finished':done||skipped?'in_progress':w.status==='planned'||w.importSource?'planned':'saved_unverified_plan',title:str(w.title),totalSets:total,checkedSets:done,...((detail)?{exercises:items.slice(0,exerciseName?10:60),truncated:items.length>(exerciseName?10:60)}:{}),coverage:'Saved session and checked sets only. Actuals include recorded numeric values from checked sets, not targets or unchecked values. Weight in lb, distance in mi, duration in seconds; no inferred actuals.'}
}
function nutrition(data,date,{detail=true}={}){
 let ingredientBudget=80;const keys=['calories','protein','carbs','fat'],meals=[],loggedTotals=Object.fromEntries(keys.map(k=>[k,{value:0,recordedMeals:0}]));
 for(const [k,v] of entries(data.mealEntries)){
  if(!k.startsWith(date+'|')||!map(v)||!str(v.name))continue;
  const m={name:str(v.name),type:str(v.mealType,50),status:v.status==='eaten'?'logged':'planned'};
  for(const key of keys){const n=num(v[key],key==='calories'?20000:2000);if(n!==null){m[key]=n;if(m.status==='logged'){loggedTotals[key].value+=n;loggedTotals[key].recordedMeals++}}}
  if(detail&&meals.length<60&&map(v.recipe)){
   const recipe={},servings=num(v.recipe.servings,1000),portion=num(v.recipe.portion,1000);
   if(servings!==null&&servings>0)recipe.servings=servings;
   if(portion!==null&&portion>0)recipe.portion=portion;
   if(Array.isArray(v.recipe.ingredients)){
    const ingredients=[];
    for(const i of v.recipe.ingredients){
     if(!map(i)||!str(i.name,100))continue;
     const quantity=num(i.quantity,1000000);if(quantity===null||quantity<=0)continue;
     ingredients.push({name:str(i.name,100),quantity,unit:str(i.unit,30)});
    }
    recipe.ingredients=ingredients.slice(0,Math.min(16,ingredientBudget));ingredientBudget-=recipe.ingredients.length;
    recipe.ingredientsTruncated=recipe.ingredients.length<ingredients.length;
   }
   if(Object.keys(recipe).length)m.recipe=recipe;
  }
  meals.push(m)
 }
 const logged=meals.filter(m=>m.status==='logged').length;
 for(const key of keys)if(!loggedTotals[key].recordedMeals)loggedTotals[key].value=null;
 return {...(detail?{meals:meals.slice(0,60),truncated:meals.length>60}:{}),mealCount:meals.length,loggedCount:logged,loggedTotals,coverage:'Only eaten records contribute to totals; missing values are unknown. Calories in kcal, macros in grams.'}
}
function wellness(data,date){
 const out={};
 for(const [key,unit] of Object.entries(metrics)){
  const rows=get(data.healthSnapshot?.series,key);if(!Array.isArray(rows))continue;
  const matches=rows.filter(r=>r?.date===date&&num(r.value)!==null);
  if(matches.length)out[key]={value:matches.at(-1).value,unit,source:'synced'}
 }
 const manual=num(get(data.dailyCheckins,date)?.sleepMinutes,1440);
 if(manual!==null&&!out.sleepMinutes)out.sleepMinutes={value:manual,unit:'min',source:'manual'};
 return {readings:out,coverage:'Recorded measurements for this date only; absent measurements are unknown.'}
}
export const projectDay=(data,category,date,today,options)=>({life,fitness,nutrition,wellness}[category])(data,date,category==='life'?today:options);
const shift=(date,n)=>new Date((ord(date)+n)*86400000).toISOString().slice(0,10);
function rangeRecords(data,category,dates,today,exerciseName,planningDetail=false){
 const days=dates.map(date=>{
  const records=projectDay(data,category,date,today,{detail:!!exerciseName||planningDetail,exerciseName});
  if(planningDetail&&category==='nutrition'){
   records.meals=(records.meals??[]).map(({name,type,status})=>({name,type,status}));
  }
  if(planningDetail&&category==='fitness'&&Array.isArray(records.exercises)){
   records.exercises=records.exercises.map(({name,section,sets,checked,skipped,trackingType,prescribedReps,prescribedRest})=>Object.fromEntries(Object.entries({name,section,sets,checked,skipped,trackingType,prescribedReps,prescribedRest}).filter(([,v])=>v!==undefined)));
  }
  if(category==='life'){const {tasks,habits,truncated,...summary}=records;return {date,...summary}}
  return {date,...records}
 });
 let summary;
 if(category==='wellness'){
  summary={};for(const [key,unit] of Object.entries(metrics)){
   const values=days.map(d=>d.readings[key]?.value).filter(v=>v!==undefined);
   summary[key]={daysRecorded:values.length,average:values.length?Math.round(values.reduce((a,b)=>a+b,0)/values.length*100)/100:null,unit};
  }
 }else if(category==='nutrition'){
  summary={loggedMeals:days.reduce((n,d)=>n+d.loggedCount,0),daysWithLoggedMeals:days.filter(d=>d.loggedCount>0).length,loggedTotals:{}};
  for(const k of ['calories','protein','carbs','fat']){
   const recordedMeals=days.reduce((n,d)=>n+d.loggedTotals[k].recordedMeals,0);
   summary.loggedTotals[k]={recordedMeals,daysRecorded:days.filter(d=>d.loggedTotals[k].recordedMeals>0).length,value:recordedMeals?days.reduce((n,d)=>n+(d.loggedTotals[k].value??0),0):null};
  }
 }else if(category==='fitness'){
  summary={finishedSessions:days.filter(d=>d.status==='finished').length,daysWithSession:days.filter(d=>Object.hasOwn(d,'totalSets')).length,checkedSets:days.reduce((n,d)=>n+(d.checkedSets??0),0),prescribedSets:days.reduce((n,d)=>n+(d.totalSets??0),0)};
 }else {
  summary={habitsDone:days.reduce((n,d)=>n+d.habitsDone,0),habitOccurrences:days.reduce((n,d)=>n+d.habitCount,0)};
 }
 return {days,summary,coverage:'Inclusive dates. Daily saved records, not inferred activity; current targets are not historical targets. Life today may include previously overdue tasks; range totals do not sum overdue tasks. Averages use recorded readings only.'}
}

export function createLiveReader({ownerUid,getToken,fetchImpl=fetch,clock=Date.now}){
 if(!uidOK(ownerUid)||typeof getToken!=='function')throw Error('Pinned owner UID required');
 const path='projects/basecamp-app-beta/databases/(default)/documents/users/'+ownerUid+'/planner/main';
 return async(grant,category,date,endDate,exerciseName,planningDetail=false)=>{
  // Never use a UID or path from the tool caller. Live consent is checked before network access.
  if(grant?.uid!==ownerUid||grant.status?.realDataEnabled!==true||!grant.status.selectedCategories?.includes(category)||!CATEGORIES.includes(category))fail('insufficient_scope',403);
  if(planningDetail!==false&&!(planningDetail===true&&grant.status.provider==='native'&&grant.status.contextPlanning===true&&grant.status.selectedAnalysisCategories?.includes(category)&&['fitness','nutrition'].includes(category)&&endDate!==undefined&&exerciseName===undefined))fail('insufficient_scope',403);
  const timeZone=grant.status.timeZone??DEFAULT_ZONE,today=ownerToday(clock(),timeZone);date=date??today;
  const extension=Object.hasOwn(extensionOptions,category),setup=['profile','goals'].includes(category);if((setup||extension)&&endDate!==undefined||setup&&exerciseName!==undefined)fail('invalid_request',400);
  const range=endDate!==undefined,valid=d=>dateOK(d)&&ord(d)>=ord(today)-90&&ord(d)<=ord(today)+7;
  if(!valid(date)||category==='checkins'&&date>today||range&&(!valid(endDate)||endDate<date||ord(endDate)-ord(date)>6))fail('invalid_date',400);
  if(exerciseName!==undefined&&((!extension&&(!range||category!=='fitness'))||category==='checkins'||typeof exerciseName!=='string'||!exerciseName.trim()||exerciseName.length>120))fail('invalid_request',400);
  if(exerciseName)exerciseName=exerciseName.trim();
  const dates=range?Array.from({length:ord(endDate)-ord(date)+1},(_,i)=>shift(date,i)):[date];
  const url=new URL('https://firestore.googleapis.com/v1/'+path);
  for(const field of new Set(dates.flatMap(d=>masks(category,d))))url.searchParams.append('mask.fieldPaths',field);
  const response=await fetchImpl(url,{method:'GET',headers:{Authorization:'Bearer '+await getToken()},redirect:'error',signal:AbortSignal.timeout(9000)});
  if(!response.ok)fail();
  const body=await response.text();if(body.length>3_000_000)fail();
  let doc;try{doc=JSON.parse(body)}catch{fail()}
  if(doc.name!==path||(!map(doc.fields?.data?.mapValue)&&!((setup||extension)&&doc.fields?.data===undefined)))fail();
  const data=decodeValue(doc.fields?.data??{mapValue:{fields:{}}});
  if(extension){const result={category,today,timeZone,source:'saved Basecamp planner',readOnly:true,...extensionRead(data,category,date,exerciseName)};if(Buffer.byteLength(JSON.stringify(result),'utf8')>96000)fail('result_too_large',413);return result}
  if(setup)return {category,source:'saved Basecamp planner',readOnly:true,...setupRead(data,category)};
  const result={category,...(range?{startDate:date,endDate,...(exerciseName?{exerciseName}:{})}:{date}),today,timeZone,source:'saved Basecamp planner',readOnly:true,currentGoals:currentGoals(data,category),records:range?rangeRecords(data,category,dates,today,exerciseName,planningDetail):projectDay(data,category,date,today)};
  // A second absolute output bound; never silently discard coverage or send oversized content.
  if(Buffer.byteLength(JSON.stringify(result),'utf8')>96_000)fail('result_too_large',413);
  return result
 }
}
