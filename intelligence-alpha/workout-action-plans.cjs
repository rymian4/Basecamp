'use strict';
// Native dated Train set records. Model suggestions never write data.
const {GuardError}=require('./alpha-guard.cjs');
const COMMAND_FIELDS={
 log_workout_set:['type','exercise','setNumber','actuals','date','today'],
 unlog_workout_set:['type','exercise','setNumber','date','today'],
 complete_exercise:['type','exercise','date','today'],
 unlog_exercise:['type','exercise','date','today']
};
const MASS={lb:1,kg:0.45359237,oz:16,g:453.59237},METERS={mi:1609.344,km:1000,m:1,yd:0.9144,ft:0.3048};
const TRACKING={completion:[],reps:['actualReps'],weight_reps:['weight','actualReps'],duration:['durationSeconds'],weight_duration:['weight','durationSeconds'],distance:['distanceMiles'],distance_duration:['distanceMiles','durationSeconds']};
const BLOCKS=['Warmup','Activation','MobilityWork','Cardio','Skill','Power','Lift','Accessories','Core','Conditioning','Cooldown','Stretching','Recovery'];
const ERRORS={
 missing:'No saved workout is available for that date. Open Train to select or import a workout.',
 finished:'This workout is finished. Reopen it in Train before changing sets.',
 match:'No unique exercise matched that exact name in the saved workout.',
 skipped:'This exercise is marked skipped. Restore it in Train before logging sets.',
 shape:'The saved workout format is not supported. No change was made.',
 set:'Choose a set number that exists in this exercise.',
 done:'That set is already checked. Unlog it before recording it again.',
 allDone:'Every set in this exercise is already checked.',
 noneDone:'There are no checked sets to unlog in this exercise.',
 unlogged:'That set is not checked.',
 tracking:'Those actuals do not match the exercise’s tracking type. Check the exercise in Train.',
 future:'Choose today or one of the last seven days for workout logging.'
};
function fail(code,message){throw new GuardError(code,message);}
function plain(x){return !!x&&typeof x==='object'&&!Array.isArray(x)&&[Object.prototype,null].includes(Object.getPrototypeOf(x));}
const exact=(x,keys)=>plain(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const safeId=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x)&&!['constructor','prototype','__proto__'].includes(x);
const norm=x=>typeof x==='string'?x.trim().replace(/\s+/g,' ').toLocaleLowerCase('en-US'):'';
function number(x,max,integer=false){if(typeof x!=='number'||!Number.isFinite(x)||x<0||x>max||(integer&&!Number.isInteger(x)))fail('invalid-argument','Enter valid nonnegative workout actuals.');return x;}
function validateActuals(x){
 if(x===null)return null;
 if(!plain(x)||!Object.keys(x).length||!Object.keys(x).every(k=>['reps','weight','durationSeconds','distance'].includes(k)))fail('invalid-argument','Use only supported workout actuals.');
 const out={};
 if(Object.hasOwn(x,'reps'))out.reps=number(x.reps,10000,true);
 if(Object.hasOwn(x,'durationSeconds'))out.durationSeconds=number(x.durationSeconds,86400,true);
 if(Object.hasOwn(x,'weight')){
  if(!exact(x.weight,['value','unit'])||typeof x.weight.unit!=='string'||!Object.hasOwn(MASS,x.weight.unit))fail('invalid-argument','Specify a weight unit: lb, kg, oz or g.');
  out.weight={value:number(x.weight.value,1000000),unit:x.weight.unit};
  number(out.weight.value/MASS[out.weight.unit],10000);
 }
 if(Object.hasOwn(x,'distance')){
  if(!exact(x.distance,['value','unit'])||typeof x.distance.unit!=='string'||!Object.hasOwn(METERS,x.distance.unit))fail('invalid-argument','Specify a distance unit: mi, km, m, yd or ft.');
  out.distance={value:number(x.distance.value,1000000),unit:x.distance.unit};
  number(out.distance.value*METERS[out.distance.unit]/METERS.mi,1000);
 }
 return out;
}
function validateCommand(c,now,{validateDate,dateValue,cleanLabel}){
 const today=validateDate(c.today,now,'today'),value=dateValue(c.date);
 if(value===null||value>dateValue(today)||dateValue(today)-value>7*86400000)fail('invalid-argument',ERRORS.future);
 const result={type:c.type,exercise:cleanLabel(c.exercise),date:c.date,today};
 if(c.type.endsWith('_set')){
  if(c.setNumber===null&&c.type==='log_workout_set')result.setNumber=null;
  else if(Number.isInteger(c.setNumber)&&c.setNumber>=1&&c.setNumber<=100)result.setNumber=c.setNumber;
  else fail('invalid-argument',ERRORS.set);
 }
 if(c.type==='log_workout_set')result.actuals=validateActuals(c.actuals);
 return result;
}
function fieldsFor(){return ['data.workoutLogs','data.workoutRemovedDates'];}
function trackingType(ex){
 if(Object.hasOwn(TRACKING,ex.trackingType))return ex.trackingType;
 if(ex.block==='Warmup'||ex.block==='Mobility'||ex.block==='Cardio'&&ex.sectionExplicit!==true&&/\b(warm[ -]?up|cool[ -]?down prep)\b/i.test(ex.name))return 'completion';
 return !BLOCKS.includes(ex.block)||ex.block==='Lift'?'weight_reps':'completion';
}
function actualRecord(actuals,ex){
 if(!actuals)return {};
 const vals={};
 if(Object.hasOwn(actuals,'reps'))vals.actualReps=actuals.reps;
 if(Object.hasOwn(actuals,'durationSeconds'))vals.durationSeconds=actuals.durationSeconds;
 if(actuals.weight){vals.weight=actuals.weight.value/MASS[actuals.weight.unit];vals.weightUnit=actuals.weight.unit;}
 if(actuals.distance){vals.distanceMiles=actuals.distance.value*METERS[actuals.distance.unit]/METERS.mi;vals.distanceValue=actuals.distance.value;vals.distanceUnit=actuals.distance.unit;}
 if(Object.keys(vals).filter(k=>!['weightUnit','distanceUnit','distanceValue'].includes(k)).some(k=>!TRACKING[trackingType(ex)].includes(k)))fail('failed-precondition',ERRORS.tracking);
 return vals;
}
function hasValue(value){return value!==undefined&&value!==null&&value!==''&&Number.isFinite(Number(value));}
function hasActual(r){return r&&(r.done===true||hasValue(r.weight)||hasValue(r.actualReps)||Object.keys(r).some(k=>!['done','weight','actualReps'].includes(k)));}
function actualLabel(a){return !a?'No new actual values':[
 a.weight&&a.weight.value+' '+a.weight.unit,
 Object.hasOwn(a,'reps')&&a.reps+' reps',
 Object.hasOwn(a,'durationSeconds')&&(Math.floor(a.durationSeconds/60)+'m '+a.durationSeconds%60+'s'),
 a.distance&&a.distance.value+' '+a.distance.unit
 ].filter(Boolean).join(' · ');}
function buildPlan(planner,c,_reviewId,{hash,recordMap}){
 const logs=recordMap(planner,'workoutLogs'),removed=recordMap(planner,'workoutRemovedDates'),log=logs[c.date];
 // Fail closed for potential legacy untouched placeholders, matching read-only awareness.
 if(removed[c.date]||!plain(log)||!Array.isArray(log.exercises)||!log.exercises.length||(!log.importSource&&!log.status&&!log.finishedAt&&!String(log.notes||'').trim()&&!Object.keys(log.sets||{}).length))fail('failed-precondition',ERRORS.missing);
 if(log.status==='finished'||log.finishedAt)fail('failed-precondition',ERRORS.finished);
 if(['rest','activity'].includes(log.dayType))fail('failed-precondition',ERRORS.missing);
 const matches=log.exercises.filter(e=>plain(e)&&norm(e.name)===norm(c.exercise));
 if(matches.length!==1)fail('failed-precondition',ERRORS.match);
 const ex=matches[0],count=Number(ex.sets);
 if(!safeId(ex.id)||log.exercises.filter(e=>e?.id===ex.id).length!==1||!Number.isInteger(count)||count<1||count>100)fail('failed-precondition',ERRORS.shape);
 if(ex.skipped===true)fail('failed-precondition',ERRORS.skipped);
 const sets=log.sets;
 if(sets!==undefined&&!plain(sets))fail('failed-precondition',ERRORS.shape);
 const old=sets?.[ex.id];
 if(old!==undefined&&!Array.isArray(old)&&!plain(old))fail('failed-precondition',ERRORS.shape);
 if(old!==undefined&&(Object.keys(old).some(k=>!/^\d+$/.test(k)||Number(k)>=100||String(Number(k))!==k)||Object.values(old).some(r=>r!==null&&(!plain(r)||Object.hasOwn(r,'done')&&typeof r.done!=='boolean'))))fail('failed-precondition',ERRORS.shape);
 const records=old===undefined?[]:structuredClone(old),completed=Array.from({length:count},(_,i)=>records[i]?.done===true);
 const check=c.type==='log_workout_set'||c.type==='complete_exercise',batch=!c.type.endsWith('_set');
 let indices;
 if(batch){
  indices=completed.flatMap((done,i)=>done!==check?[i]:[]);
  if(!indices.length)fail('already-exists',check?ERRORS.allDone:ERRORS.noneDone);
 }else{
  const i=c.setNumber===null?completed.indexOf(false):c.setNumber-1;
  if(i===-1)fail('already-exists',ERRORS.allDone);
  if(i<0||i>=count)fail('failed-precondition',ERRORS.set);
  if(completed[i]===check)fail('already-exists',check?ERRORS.done:ERRORS.unlogged);
  indices=[i];
 }
 const actuals=c.type==='log_workout_set'?actualRecord(c.actuals,ex):{};
 for(const i of indices){
  if(Array.isArray(records))while(records.length<=i)records.push(null);
  const next={...(records[i]||{}),...actuals,done:check};
  records[i]=!check&&!hasActual(next)?null:next;
 }
 const path=['data','workoutLogs',c.date,'sets',ex.id];
 const setsText=indices.map(i=>i+1).join(', ');
 const rows=[{label:'Workout',value:String(log.title||'Workout').slice(0,240)},{label:batch?'Sets':'Set',value:setsText},{label:'Change',value:check?'Mark checked':'Uncheck; keep existing performance values'},
  {label:'Actuals',value:check?(actualLabel(c.actuals)+' · Unspecified existing values kept'):'Existing actuals preserved'}];
 const writes=Object.values(records).some(Boolean)?[{path,operation:'value',value:records}]:[{path,operation:'delete'}];
 return {summary:{type:c.type,title:ex.name.trim().replace(/\s+/g,' ').slice(0,120),list:'Train',detail:c.date+' · '+(batch?indices.length+' set'+(indices.length===1?'':'s'):'Set '+(indices[0]+1))+' · '+(check?'check off':'uncheck'),rows},writes,
  targetHash:hash({exercise:ex,records:old??null,session:{title:log.title??null,status:log.status??null,finishedAt:log.finishedAt??null,importSource:log.importSource??null,dayType:log.dayType??null},indices})};
}
module.exports={COMMAND_FIELDS,ERRORS,validateCommand,fieldsFor,buildPlan};
