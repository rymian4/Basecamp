// One hardcoded owner document, GET only. Return only bounded, allowlisted fields.
// Never return IDs, free-form notes, source metadata, profiles or raw documents.
import {CATEGORIES,OAuthError} from './oauth.mjs';
const fail=(code='temporarily_unavailable',status=503)=>{throw new OAuthError(code,status)};
const uidOK=v=>typeof v==='string'&&/^[-A-Za-z0-9_]{1,128}$/.test(v);
const map=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const entries=v=>map(v)?Object.entries(v):[];
const get=(v,k)=>map(v)&&Object.hasOwn(v,k)?v[k]:undefined;
const str=(v,n=120)=>typeof v==='string'?v.trim().slice(0,n):'';
const num=(v,max=1e8)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=max?v:null;
const dateOK=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const ord=v=>Date.parse(v+'T00:00:00Z')/86400000;
export function ownerToday(now=Date.now()){const p=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Denver',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(now));return ['year','month','day'].map(k=>p.find(r=>r.type===k).value).join('-')}
const metrics=Object.freeze({steps:'steps',activeCalories:'kcal',exerciseMinutes:'min',distanceMiles:'mi',sleepMinutes:'min',restingHR:'bpm',hrv:'ms',vo2max:'mL/kg/min'});
export function masks(category,date){
 const d='`'+date+'`';
 switch(category){
 case 'life':return ['data.todoItems','data.todoCompletions','data.habitMissed','data.recurringCompletionDays'];
 case 'fitness':return ['data.workoutLogs.'+d,'data.workoutRemovedDates.'+d,'data.trainingRestDays.'+d];
 case 'nutrition':return ['data.mealEntries'];
 case 'wellness':return Object.keys(metrics).map(k=>'data.healthSnapshot.series.'+k).concat(['data.dailyCheckins.'+d+'.sleepMinutes']);
 default:fail('invalid_request',400)
 }
}
function decodeValue(v,depth=0){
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
function due(item,date){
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
function fitness(data,date){
 if(get(data.workoutRemovedDates,date))return {status:'removed',exercises:[]};
 const w=get(data.workoutLogs,date);if(!map(w)||!Array.isArray(w.exercises))return {status:get(data.trainingRestDays,date)?'scheduled_rest':'no_record',exercises:[]};
 if(['rest','activity'].includes(w.dayType)&&w.exercises.length===0)return {status:w.dayType,title:str(w.title),exercises:[]};
 const items=[];let done=0,total=0,skipped=0;
 for(const e of w.exercises){
  if(!map(e)||!str(e.name)||!Number.isInteger(e.sets)||e.sets<1||e.sets>100)continue;
  const raw=get(w.sets,e.id);let checked=0;for(let i=0;i<e.sets;i++)if((Array.isArray(raw)?raw[i]:get(raw,String(i)))?.done===true)checked++;
  total+=e.sets;done+=checked;if(e.skipped===true)skipped++;
  items.push({name:str(e.name),section:str(e.block,70),sets:e.sets,checked,skipped:e.skipped===true})
 }
 return {status:w.status==='finished'||w.finishedAt?'finished':done||skipped?'in_progress':w.status==='planned'||w.importSource?'planned':'saved_unverified_plan',title:str(w.title),totalSets:total,checkedSets:done,exercises:items.slice(0,60),truncated:items.length>60,coverage:'Saved session and checked sets only; no inferred actuals.'}
}
function nutrition(data,date){
 const keys=['calories','protein','carbs','fat'],meals=[],loggedTotals=Object.fromEntries(keys.map(k=>[k,{value:0,recordedMeals:0}]));
 for(const [k,v] of entries(data.mealEntries)){
  if(!k.startsWith(date+'|')||!map(v)||!str(v.name))continue;
  const m={name:str(v.name),type:str(v.mealType,50),status:v.status==='eaten'?'logged':'planned'};
  for(const key of keys){const n=num(v[key],key==='calories'?20000:2000);if(n!==null){m[key]=n;if(m.status==='logged'){loggedTotals[key].value+=n;loggedTotals[key].recordedMeals++}}}
  meals.push(m)
 }
 const logged=meals.filter(m=>m.status==='logged').length;
 for(const key of keys)if(!loggedTotals[key].recordedMeals)loggedTotals[key].value=null;
 return {meals:meals.slice(0,60),mealCount:meals.length,loggedCount:logged,loggedTotals,truncated:meals.length>60,coverage:'Only eaten records contribute to totals; missing values are unknown. Calories in kcal, macros in grams.'}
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
export const projectDay=(data,category,date,today)=>({life,fitness,nutrition,wellness}[category])(data,date,today);
export function createLiveReader({ownerUid,getToken,fetchImpl=fetch,clock=Date.now}){
 if(!uidOK(ownerUid)||typeof getToken!=='function')throw Error('Pinned owner UID required');
 const path='projects/basecamp-app-beta/databases/(default)/documents/users/'+ownerUid+'/planner/main';
 return async(grant,category,date)=>{
  // Never use a UID or path from the tool caller. Live consent is checked before network access.
  if(grant?.uid!==ownerUid||grant.status?.realDataEnabled!==true||!grant.status.selectedCategories?.includes(category)||!CATEGORIES.includes(category))fail('insufficient_scope',403);
  const today=ownerToday(clock());date=date??today;
  if(!dateOK(date)||ord(date)<ord(today)-30||ord(date)>ord(today)+7)fail('invalid_date',400);
  const url=new URL('https://firestore.googleapis.com/v1/'+path);
  for(const field of masks(category,date))url.searchParams.append('mask.fieldPaths',field);
  const response=await fetchImpl(url,{method:'GET',headers:{Authorization:'Bearer '+await getToken()},redirect:'error',signal:AbortSignal.timeout(9000)});
  if(!response.ok)fail();
  const body=await response.text();if(body.length>3_000_000)fail();
  let doc;try{doc=JSON.parse(body)}catch{fail()}
  if(doc.name!==path||!map(doc.fields?.data?.mapValue))fail();
  const data=decodeValue(doc.fields.data);
  return {category,date,today,timeZone:'America/Denver',source:'saved Basecamp planner',readOnly:true,records:projectDay(data,category,date,today)}
 }
}
