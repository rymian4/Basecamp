'use strict';
// Only reduced, explicitly chosen training data; never send native records or free-text notes.
const {createHash}=require('node:crypto');
const {GuardError,authorizedTester}=require('./alpha-guard.cjs');
const {hasObviousSensitiveContent}=require('./conversation-provider.cjs');
const {validateWorkoutPlanningSelection}=require('./action-provider.cjs');
const SCOPES=['history','schedule'];
const CONSENT='workout-plan-context-v1';
const STALE='Your workout context changed after review. Review the updated records before generating.';
const plain=x=>!!x&&typeof x==='object'&&!Array.isArray(x)&&[Object.prototype,null].includes(Object.getPrototypeOf(x));
const exact=(x,keys)=>plain(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
function fail(code,msg){throw new GuardError(code,msg);}
function validateScopes(scopes){
 if(!Array.isArray(scopes)||!scopes.length||scopes.length>2||scopes.some(x=>!SCOPES.includes(x))||new Set(scopes).size!==scopes.length)fail('invalid-argument','Choose workout context categories.');
 return SCOPES.filter(x=>scopes.includes(x));
}
function authorizePlanContextPreview(auth,data,email,now=Date.now()){
 authorizedTester(auth,email);
 if(!exact(data,['date','today','mode','scopes','review'])||data.review!==true)fail('failed-precondition','Choose workout context to review first.');
 return {...validateWorkoutPlanningSelection(data,now),scopes:validateScopes(data.scopes)};
}
function fieldsFor(scopes){
 return ['data.workoutLogs','data.workoutRemovedDates',...(scopes.includes('schedule')?['data.trainingRestDays','data.workoutTemplates']:[])];
}
const clean=(x,max=100)=>typeof x==='string'&&!hasObviousSensitiveContent(x)&&!(/https?:\/\/|\b(?:\d[ -]?){13,19}\b|[\u0000-\u001f\u007f]/.test(x))?x.trim().slice(0,max):'';
function num(x,max){
 if(typeof x==='string'&&/^\d+(?:\.\d+)?$/.test(x))x=Number(x);
 return typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=max?Number(x.toFixed(2)):null;
}
const dayAt=(key,offset)=>new Date(Date.parse(key+'T00:00:00Z')+offset*86400000).toISOString().slice(0,10);
const list=x=>Array.isArray(x)?x:[];
function checked(log,ex){
 const count=num(ex.sets,100);
 if(!Number.isInteger(count)||count<1||ex.skipped===true||typeof ex.id!=='string'||!Object.hasOwn(log.sets||{},ex.id))return [];
 const records=log.sets[ex.id],out=[];
 for(let i=0;i<count;i++)if(records?.[i]?.done===true){
  const item=records[i],values=[['lb',num(item.weight,10000)],['reps',num(item.actualReps,10000)],['sec',num(item.durationSeconds,86400)],['mi',num(item.distanceMiles,1000)]].filter(([,v])=>v!==null).map(([u,v])=>v+' '+u);
  out.push({number:i+1,actual:values.join(', ')});
 }
 return out;
}
const nameOf=ex=>typeof ex?.name==='string'?clean(ex.name.replace(/^\s*(?:Superset|Circuit|Giant Set|Tri-set)\s+[A-Za-z0-9]+\s*[—–:-]\s*/i,'')):'';
function exerciseSummary(ex){
 const name=nameOf(ex);if(!name)return '';
 const count=num(ex.sets,100),target=clean(typeof ex.reps==='number'?String(ex.reps):ex.reps,40);
 return [name,Number.isInteger(count)&&count>0?count+' sets':'',target?'target '+target:''].filter(Boolean).join(' · ');
}
function buildPlanContext(planner,selection){
 const {date,today,mode,scopes}=selection,groups=[];
 if(!plain(planner))fail('failed-precondition','No synchronized Basecamp planner was found for this account.');
 const logFor=d=>planner.workoutRemovedDates?.[d]?null:planner.workoutLogs?.[d];
 if(scopes.includes('history')){
  const rows=[];let sessions=0;
  // Most recent five dates with evidence within 14 days, including today.
  for(let offset=0;offset>=-13&&sessions<5;offset--){
   const d=dayAt(today,offset),log=logFor(d);if(!plain(log)||!Array.isArray(log.exercises))continue;
   const finished=log.status==='finished'||!!log.finishedAt,nonWorkout=['rest','activity'].includes(log.dayType)&&!log.exercises.length;
   const exercises=list(log.exercises).filter(plain).map(ex=>({ex,done:checked(log,ex)}));
   if(!finished&&!exercises.some(x=>x.done.length)&&!nonWorkout)continue;
   sessions++;
   rows.push({label:d,value:nonWorkout?(log.dayType==='rest'?'Recorded rest':'Recorded activity'):(clean(log.title)||'Workout')+' · '+(finished?'finished':'partially logged')});
   if(nonWorkout)continue;
   const recorded=exercises.filter(x=>x.done.length&&nameOf(x.ex));
   for(const {ex,done} of recorded.slice(0,10)){
    const actuals=done.filter(x=>x.actual).slice(-3).map(x=>'set '+x.number+': '+x.actual);
    rows.push({label:nameOf(ex),value:[done.length+' checked sets',...actuals].join(' · ')});
   }
   if(recorded.length>10)rows.push({label:'Coverage',value:'Additional checked exercises omitted.'});
  }
  groups.push({category:'Recent training',rows:rows.length?rows:[{label:'History',value:'No logged workouts or recorded rest/activity in the last 14 days.'}],limitations:['Up to five recent recorded dates; up to ten checked exercises per session; last three checked sets with numeric actuals per exercise.','Weights in stored pounds, distances in miles; no unchecked actuals, notes, IDs or medical records. Missing records do not imply missed training.']});
 }
 if(scopes.includes('schedule')){
  const rows=[];
  for(let offset=0;offset<=7;offset++){
   const d=dayAt(today,offset),log=logFor(d);
   if(planner.workoutRemovedDates?.[d]){rows.push({label:d,value:'Workout delivery paused'});continue;}
   if(planner.trainingRestDays?.[d]){rows.push({label:d,value:'Scheduled rest'});continue;}
   if(!plain(log)||!Array.isArray(log.exercises))continue;
   const type=['rest','activity'].includes(log.dayType)&&!log.exercises.length?log.dayType:null;
   if(type){rows.push({label:d,value:'Recorded '+type});continue;}
   const status=log.status==='finished'||log.finishedAt?'finished':log.exercises.some(ex=>plain(ex)&&checked(log,ex).length)?'in progress':'saved plan';
   rows.push({label:d,value:(clean(log.title)||'Workout')+' · '+status});
   const names=log.exercises.filter(plain).map(exerciseSummary).filter(Boolean);
   if(names.length)rows.push({label:'Exercises · '+d,value:names.slice(0,12).join('; ').slice(0,1000)+(names.length>12?' · Additional exercises omitted':'')});
  }
  if(!rows.length)rows.push({label:'Schedule',value:'No dated saved workouts, rest days or paused dates in the next eight days.'});
  const weekday=new Date(date+'T00:00:00Z').toLocaleDateString('en-US',{weekday:'long',timeZone:'UTC'}),template=planner.workoutTemplates?.[weekday];
  if(plain(template)&&Array.isArray(template.exercises)){
   const names=template.exercises.filter(plain).map(exerciseSummary).filter(Boolean);
   if(names.length)rows.push({label:weekday+' starting template',value:[clean(template.title)||'Starting template',...names.slice(0,12)].join('; ').slice(0,1000)});
  }
  groups.push({category:'Saved training schedule',rows,limitations:['Today through seven days ahead, plus the selected weekday’s synchronized starting template if present (may be a default).','Up to twelve exercise names and targets per workout or template; no actuals in schedule, notes, identifiers or device-local library. A saved plan is not proof of completion.']});
 }
 return {schema:'basecamp-workout-context-v1',date,today,mode,groups};
}
const digest=context=>createHash('sha256').update(JSON.stringify(context),'utf8').digest('hex');
function verifyPlanContext(context,expected){if(digest(context)!==expected)fail('failed-precondition',STALE);return context;}
module.exports={CONSENT,STALE,validateScopes,authorizePlanContextPreview,fieldsFor,buildPlanContext,digest,verifyPlanContext};
