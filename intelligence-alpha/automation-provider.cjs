'use strict';
// All settings and results are in a server-only collection; UID is supplied
// exclusively by verified auth for callables, or the document ID for scheduler.
const { GuardError, authorizedTester } = require('./alpha-guard.cjs');
const { MEMBERS } = require('./beta-membership.cjs');
const { validText } = require('./preferences-provider.cjs');
const { authorizeWorkoutPlan } = require('./workout-plan-provider.cjs');
const { authorizeMealPlan } = require('./meal-plan-provider.cjs');
const { validateCommand } = require('./action-provider.cjs');
const { SCOPES, buildContext } = require('./awareness-provider.cjs');
const { buildFocus } = require('./daily-focus.cjs');
const COLLECTION='basecampAutomationSettings';
const KINDS=['focus','workout','meals'];
const DAYS=[0,1,2,3,4,5,6];
const TYPES=['Breakfast','Morning snack','Lunch','Afternoon snack','Dinner','Evening snack'];
const EXACT=(x,keys)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const fail=(code,msg)=>{throw new GuardError(code,msg);};
const defaultConfig=()=>({timeZone:'UTC',workout:{enabled:false,days:[1,2,3,4,5],hour:6,message:'',history:false},meals:{enabled:false,days:[0],hour:17,message:'',weekly:true,mealTypes:['Dinner'],history:false},focus:{enabled:false,hour:7,scopes:[]}});
const anyEnabled=c=>KINDS.some(k=>c[k].enabled);
const ordered=v=>Array.isArray(v)?v.map(ordered):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,ordered(v[k])])):v;
const sameConfig=(a,b)=>JSON.stringify(ordered(a))===JSON.stringify(ordered(b));
function localClock(now,zone){
 if(typeof zone!=='string'||zone.length>64||!/^[A-Za-z][A-Za-z0-9_+\-/]+$/.test(zone))fail('invalid-argument','Choose a valid time zone.');
 try {
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'}).formatToParts(new Date(now)).map(p=>[p.type,p.value]));
  const date=parts.year+'-'+parts.month+'-'+parts.day;
  return {date,hour:Number(parts.hour),day:new Date(date+'T12:00:00Z').getUTCDay()};
 }catch{fail('invalid-argument','Choose a valid time zone.');}
}
const addDays=(date,n)=>new Date(Date.parse(date+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const list=(a,valid)=>Array.isArray(a)&&a.length<=valid.length&&new Set(a).size===a.length&&a.every(v=>valid.includes(v));
const hour=x=>Number.isInteger(x)&&x>=0&&x<24;
function validateConfig(c,now=Date.now()){
 const error=()=>fail('invalid-argument','Check the automation schedules, preferences, and selected categories.');
 if(!EXACT(c,['timeZone','workout','meals','focus']))error();
 localClock(now,c.timeZone);
 const {workout:w,meals:m,focus:f}=c;
 if(!EXACT(w,['enabled','days','hour','message','history'])||!EXACT(m,['enabled','days','hour','message','weekly','mealTypes','history'])||!EXACT(f,['enabled','hour','scopes']))error();
 for(const x of [w,m]){
  if(typeof x.enabled!=='boolean'||typeof x.history!=='boolean'||!hour(x.hour)||!list(x.days,DAYS)||typeof x.message!=='string'||x.message.length>240||x.message.trim()&&!validText(x.message.trim())||x.enabled&&(!x.days.length||!validText(x.message.trim())))error();
 }
 if(typeof m.weekly!=='boolean'||!list(m.mealTypes,TYPES)||m.enabled&&(!m.mealTypes.length||m.weekly&&m.days.length!==1))error();
 if(typeof f.enabled!=='boolean'||!hour(f.hour)||!list(f.scopes,Object.keys(SCOPES))||f.enabled&&!f.scopes.length)error();
 return {timeZone:c.timeZone,workout:{...w,days:DAYS.filter(d=>w.days.includes(d)),message:w.message.trim()},meals:{...m,days:DAYS.filter(d=>m.days.includes(d)),mealTypes:TYPES.filter(t=>m.mealTypes.includes(t)),message:m.message.trim()},focus:{...f,scopes:Object.keys(SCOPES).filter(s=>f.scopes.includes(s))}};
}
function due(config,run,kind,now){
 const clock=localClock(now,config.timeZone),part=config[kind];
 // One claim per local date. Retain claim dates when settings change;
 // repeated DST hours, retries, and overlapping workers cannot spend twice.
 return part.enabled&&clock.hour===part.hour&&(kind==='focus'||part.days.includes(clock.day))&&(!run?.key||run.key<clock.date)?clock.date:null;
}
function view(doc){
 if(!doc)return {mode:'automations-v1',revision:0,config:defaultConfig(),runs:{}};
 return {mode:'automations-v1',revision:doc.revision,config:doc.config,runs:Object.fromEntries(KINDS.filter(k=>doc.config[k].enabled&&doc.runs?.[k]).map(k=>[k,doc.runs[k]]))};
}
function isMember(auth,owner,member){
 return auth.token.email.trim().toLowerCase()===owner.trim().toLowerCase()||member?.active===true;
}
function trustedScheduleAuth(uid,email,allow,owner,member){
 // Server-only identity envelope for the shared guard; the scheduler independently
 // validates the current Admin Auth record before reading data or calling the model.
 const auth={uid,token:{email,email_verified:true,firebase:{sign_in_provider:'google.com'}}};
 try{authorizedTester(auth,allow);if(!isMember(auth,owner,member))return null;return auth;}catch{return null;}
}
async function settings({db,auth,data,allow,owner,now=Date.now()}){
 authorizedTester(auth,allow);
 if(!data||!['get','save','dismiss'].includes(data.op))fail('invalid-argument','Choose an automation operation.');
 const ref=db.collection(COLLECTION).doc(auth.uid),mem=db.collection(MEMBERS).doc(auth.uid);
 if(data.op==='get'&&!EXACT(data,['op'])||data.op==='save'&&(!EXACT(data,['op','consent','revision','config'])||data.consent!=='automation-v1')||data.op==='dismiss'&&(!EXACT(data,['op','revision','kind','key'])||!KINDS.includes(data.kind)||typeof data.key!=='string'))fail('invalid-argument','Check the automation request.');
 const config=data.op==='save'?validateConfig(data.config,now):null;
 return db.runTransaction(async tx=>{
  const [member,snap]=await Promise.all([tx.get(mem),tx.get(ref)]);
  if(!isMember(auth,owner,member.data()))fail('permission-denied','This beta invitation is not active.');
  const before=snap.exists?snap.data():null;
  if(data.op==='get')return view(before);
  if(!Number.isSafeInteger(data.revision)||data.revision!==(before?.revision||0))fail('failed-precondition','Settings changed on another device. Reload before saving.');
  if(data.op==='dismiss'){
   const prior=before?.runs?.[data.kind];if(!prior||prior.key!==data.key||prior.status==='running')fail('failed-precondition','Run changed. Refresh automations.');
   const next={...before,runs:{...before.runs,[data.kind]:{key:prior.key,status:'dismissed',at:now}}};
   tx.set(ref,next);return view(next);
  }
  if(before&&sameConfig(before.config,config))return view(before);
  const runs={};
  for(const k of KINDS){
   const old=before?.runs?.[k];if(!old)continue;
   const same=before.config.timeZone===config.timeZone&&sameConfig(before.config[k],config[k]);
   runs[k]=same&&old.status!=='running'?old:{key:old.key,status:'changed',at:now};
  }
  const next={schema:1,email:auth.token.email.trim().toLowerCase(),config,enabled:anyEnabled(config),revision:(before?.revision||0)+1,runs};
  tx.set(ref,next);return view(next);
 });
}
async function claim({db,ref,kind,allow,owner,now}){
 return db.runTransaction(async tx=>{
  const snap=await tx.get(ref);if(!snap.exists)return null;
  const doc=snap.data(),member=await tx.get(db.collection(MEMBERS).doc(ref.id));
  const auth=trustedScheduleAuth(ref.id,doc.email,allow,owner,member.data());if(!auth||doc.schema!==1||!doc.enabled)return null;
  const config=validateConfig(doc.config,now),key=due(config,doc.runs?.[kind],kind,now);if(!key)return null;
  const next={...doc,runs:{...doc.runs,[kind]:{key,status:'running',at:now}}};
  tx.set(ref,next);return {ref,kind,auth,config,key,revision:doc.revision,now,allow,owner};
 });
}
async function finish({db,job,result,now=Date.now()}){
 return db.runTransaction(async tx=>{
  const snap=await tx.get(job.ref),member=await tx.get(db.collection(MEMBERS).doc(job.ref.id));if(!snap.exists)return false;
  const doc=snap.data(),old=doc.runs?.[job.kind];
  if(!trustedScheduleAuth(job.ref.id,doc.email,job.allow,job.owner,member.data())||doc.revision!==job.revision||old?.key!==job.key||old.status!=='running'||!doc.config[job.kind].enabled)return false;
  tx.set(job.ref,{...doc,runs:{...doc.runs,[job.kind]:{key:job.key,at:now,...result}}});return true;
 });
}
async function currentJob(db,job){
 return db.runTransaction(async tx=>{
  const snap=await tx.get(job.ref),member=await tx.get(db.collection(MEMBERS).doc(job.ref.id));
  const doc=snap.data(),old=doc?.runs?.[job.kind];
  return !!doc&&!!trustedScheduleAuth(job.ref.id,doc.email,job.allow,job.owner,member.data())&&doc.revision===job.revision&&old?.key===job.key&&old.status==='running'&&doc.config[job.kind].enabled===true;
 });
}
async function makeResult(job,{db,reserve,workout,meal,workoutContext,mealContext,accountCurrent,now=Date.now()}){
 const {kind,config,key,auth,allow}=job,part=config[kind],ref=db.collection('users').doc(auth.uid).collection('planner').doc('main');
 const fields=kind==='focus'?[...new Set(part.scopes.flatMap(s=>SCOPES[s].fields))]:kind==='workout'?['data.workoutLogs','data.workoutRemovedDates','data.trainingRestDays']:['data.mealEntries'];
 if(!await currentJob(db,job)||!await accountCurrent(auth))return {status:'changed'};
 const [snap]=await db.getAll(ref,{fieldMask:fields});if(!snap.exists)return {status:'no-planner'};
 const data=snap.data()?.data||{};
 if(kind==='focus')return {status:'ready',items:buildFocus(part.scopes.map(scope=>({scope,context:buildContext(data,scope,key)})),key)};
 if(kind==='workout'){
  // Let an existing import, paused workout or scheduled rest win. Drafts never write planner records.
  if(data.workoutLogs?.[key]||data.workoutRemovedDates?.[key]||data.trainingRestDays?.[key])return {status:'existing'};
  const payload=authorizeWorkoutPlan(auth,{message:part.message,date:key,today:key,mode:'create',consent:'workout-plan-v1'},allow,now);
  const context=part.history?await workoutContext(auth.uid,{...payload,scopes:['history']}):null;
  await reserve(auth);if(!await currentJob(db,job)||!await accountCurrent(auth))return {status:'changed'};
  const response=await workout(payload,{context,now});
  if(response?.result?.kind!=='plan')return {status:'clarify'};
  const command=validateCommand(response.result.command,now);
  if(command.type!=='plan_workout'||command.mode!=='create'||command.date!==key||command.today!==key)throw Error('Unexpected draft');
  return {status:'ready',command};
 }
 const start=part.weekly?addDays(key,1):key,end=part.weekly?addDays(start,6):null;
 const payload=authorizeMealPlan(auth,{message:part.message,date:start,today:key,mealTypes:part.mealTypes,mode:'fill',...(end?{end}:{}),consent:'daily-meal-plan-v1'},allow,now);
 const context=part.history?await mealContext(auth.uid,{...payload,scopes:['library','history']}):null;
 await reserve(auth);if(!await currentJob(db,job)||!await accountCurrent(auth))return {status:'changed'};
 const response=await meal(payload,{context,now});
 if(response?.result?.kind!=='plan')return {status:'clarify'};
 const command=validateCommand(response.result.command,now);
 if(command.today!==key||command.date!==start||end&&(command.type!=='plan_weekly_meals'||command.mode!=='fill'||command.end!==end)||!end&&command.type!=='plan_meals')throw Error('Unexpected draft');
 return {status:'ready',command};
}
async function dispatch({db,allow,owner,dependencies,clock=Date.now}){
 const start=clock(),candidates=await db.collection(COLLECTION).where('enabled','==',true).limit(50).get();
 let ai=0,processed=0,claimErrors=0,finishErrors=0;const statuses={};
 for(const snap of candidates.docs){
  for(const kind of KINDS){
   if(clock()-start>360000||kind!=='focus'&&ai>=4)continue;
   let job;
   try{job=await claim({db,ref:snap.ref,kind,allow,owner,now:clock()});}catch{claimErrors++;continue;}
   if(!job)continue;
   if(kind!=='focus')ai++;
   let result;
   try{result=await makeResult(job,{db,...dependencies,now:clock()});}
   catch(err){result={status:err?.code==='resource-exhausted'?'quota':'unavailable'};}
   // A changed/disabled configuration never gets draft data from the old run.
   try{
    if(result.status==='ready'&&!await dependencies.accountCurrent(job.auth))result={status:'changed'};
    await finish({db,job,result,now:clock()});
   }catch{finishErrors++;/* no retries of AI work */}
   statuses[result.status]=(statuses[result.status]||0)+1;
   processed++;
  }
 }
 return {processed,claimErrors,finishErrors,statuses};
}
module.exports={COLLECTION,KINDS,defaultConfig,validateConfig,localClock,due,settings,claim,finish,makeResult,dispatch};

