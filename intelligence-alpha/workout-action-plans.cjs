'use strict';
// Native dated Train set records. Model suggestions never write data.
const {GuardError}=require('./alpha-guard.cjs');
const COMMAND_FIELDS={
 log_workout_set:['type','exercise','setNumber','actuals','date','today'],
 unlog_workout_set:['type','exercise','setNumber','date','today'],
 complete_exercise:['type','exercise','date','today'],
 unlog_exercise:['type','exercise','date','today'],
 skip_exercise:['type','exercise','date','today'],
 restore_exercise:['type','exercise','date','today'],
 swap_exercise:['type','exercise','replacement','date','today'],
 finish_workout:['type','date','today'],
 reopen_workout:['type','date','today'],
 add_exercise:['type','exercise','section','completionMode','sets','target','rest','trackingType','date','today'],
 edit_exercise_prescription:['type','exercise','changes','date','today'],
 plan_workout:['type','date','today','mode','title','exercises']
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
 future:'Choose today or one of the last seven days for workout logging.',
 swapDate:'Choose a workout date within seven days of today.',
 recorded:'This exercise has recorded sets or actuals. Keep it and add a new exercise in Train.',
 duplicate:'That exercise is already in this workout. Choose a different replacement.',
 same:'Choose a different replacement exercise.',
 alreadySkipped:'That exercise is already skipped.',
 notSkipped:'That exercise is not skipped.',
 alreadyFinished:'This workout is already finished.',
 notFinished:'This workout is not finished.',
 unsupportedSwap:'Review this exercise in Train to change its configuration before swapping.',
 prescription:'Choose valid exercise settings: section, tracking, completion, 1–20 sets, target and rest.',
 hideActuals:'That change would hide a logged set or recorded actuals. Keep the set count or edit it in Train.',
 trackingRecorded:'This exercise has recorded sets or actuals. Keep its existing tracking type.',
 perSetTargets:'This exercise has individual set targets. Edit those targets in Train before changing the overall target.',
 samePrescription:'Those prescription settings are already saved.',
 addDuplicate:'That exercise is already in the workout. Edit the existing exercise or choose another name.',
 badPrescription:'This exercise has unsupported prescription settings. Review it in Train.',
 planDate:'Plan a workout for today or one of the next seven days.',
 planFormat:'The workout plan is not valid. Review the exercise settings and try again.',
 planExists:'A workout is already saved on that date. Choose Replace unstarted workout to review a replacement.',
 noReplace:'No workout is saved on that date. Choose Create new workout instead.',
 protectedWorkout:'This workout has recorded sets, actuals, skipped exercises or is finished. Keep it and edit individual unlogged exercises in Train.',
 protectedDay:'This date has a rest/activity record, scheduled rest, or paused workout delivery. Open Train to change it first.'


};
function fail(code,message){throw new GuardError(code,message);}
function plain(x){return !!x&&typeof x==='object'&&!Array.isArray(x)&&[Object.prototype,null].includes(Object.getPrototypeOf(x));}
const exact=(x,keys)=>plain(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const safeId=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x)&&!['constructor','prototype','__proto__'].includes(x);
const displayName=x=>typeof x==='string'?x.trim().replace(/^\s*(?:Superset|Circuit|Giant Set|Tri-set)\s+(?:[A-Za-z]+(?:[1-9]\d*)?|\d+)\s*[—–:-]\s*/i,'').trim():'';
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
const PRESCRIPTION_KEYS=['section','completionMode','sets','target','rest','trackingType'];
function enumValue(value,choices){if(typeof value!=='string'||!choices.includes(value))fail('invalid-argument',ERRORS.prescription);return value;}
function prescriptionValue(key,value,cleanLabel){
 if(key==='section')return enumValue(value,BLOCKS);
 if(key==='completionMode')return enumValue(value,['sets','single']);
 if(key==='trackingType')return enumValue(value,Object.keys(TRACKING));
 if(key==='sets'){if(!Number.isInteger(value)||value<1||value>20)fail('invalid-argument',ERRORS.prescription);return value;}
 if(typeof value!=='string'||value.length>80)fail('invalid-argument',ERRORS.prescription);
 if(key==='rest'&&!value.trim())return '—';
 if(!value.trim())fail('invalid-argument',ERRORS.prescription);
 return cleanLabel(value);
}
function validateExerciseDraft(draft,today,now,{validateDate,dateValue,cleanLabel}){
 if(!exact(draft,['exercise',...PRESCRIPTION_KEYS,'date']))fail('invalid-argument',ERRORS.prescription);
 const current=validateDate(today,now,'today'),value=dateValue(draft.date);
 if(value===null||Math.abs(dateValue(current)-value)>7*86400000)fail('invalid-argument',ERRORS.swapDate);
 const out={exercise:cleanLabel(displayName(cleanLabel(draft.exercise))),date:draft.date};
 for(const key of PRESCRIPTION_KEYS)out[key]=draft[key]===null?null:prescriptionValue(key,draft[key],cleanLabel);
 if(out.completionMode==='single'&&out.sets!==null&&out.sets!==1)fail('invalid-argument',ERRORS.prescription);
 return out;
}
function validateChanges(value,cleanLabel){
 if(!plain(value)||!Object.keys(value).length||!Object.keys(value).every(k=>PRESCRIPTION_KEYS.includes(k)&&k!=='section'))fail('invalid-argument',ERRORS.prescription);
 const out={};for(const key of Object.keys(value))out[key]=prescriptionValue(key,value[key],cleanLabel);
 if(out.completionMode==='single'&&out.sets!==undefined&&out.sets!==1)fail('invalid-argument',ERRORS.prescription);
 return out;
}
function validatePlanningSelection(value,now,{validateDate,dateValue}){
 const today=validateDate(value.today,now,'today'),date=dateValue(value.date);
 if(date===null||date<dateValue(today)||date-dateValue(today)>7*86400000)fail('invalid-argument',ERRORS.planDate);
 if(!['create','replace'].includes(value.mode))fail('invalid-argument',ERRORS.planFormat);
 return {date:value.date,today,mode:value.mode};
}
function validateWorkoutPlan(c,now,helpers){
 const choice=validatePlanningSelection(c,now,helpers),{cleanLabel}=helpers;
 if(!Array.isArray(c.exercises)||c.exercises.length<1||c.exercises.length>20)fail('invalid-argument',ERRORS.planFormat);
 const names=new Set(),groups=new Map(),normalized=[];let total=0;
 for(const row of c.exercises){
  if(!exact(row,['name','block','sets','reps','rest','trackingType','completionMode','superset']))fail('invalid-argument',ERRORS.planFormat);
  const name=cleanLabel(displayName(cleanLabel(row.name))),key=norm(name);
  if(names.has(key))fail('invalid-argument',ERRORS.planFormat);names.add(key);
  const block=prescriptionValue('section',row.block,cleanLabel),sets=prescriptionValue('sets',row.sets,cleanLabel),reps=prescriptionValue('target',row.reps,cleanLabel),rest=prescriptionValue('rest',row.rest,cleanLabel);
  const trackingType=prescriptionValue('trackingType',row.trackingType,cleanLabel),completionMode=prescriptionValue('completionMode',row.completionMode,cleanLabel);
  if(completionMode==='single'&&sets!==1||typeof row.superset!=='string'||row.superset!==''&&!/^(Superset|Circuit|Tri-set|Giant Set) [A-Z]$/.test(row.superset))fail('invalid-argument',ERRORS.planFormat);
  total+=sets;if(total>80)fail('invalid-argument',ERRORS.planFormat);
  if(row.superset){const group=block+'|'+row.superset;groups.set(group,(groups.get(group)||0)+1);}
  normalized.push({name,block,sets,reps,rest,trackingType,completionMode,superset:row.superset});
 }
 if([...groups.values()].some(n=>n<2))fail('invalid-argument',ERRORS.planFormat);
 // Native section order and atomic superset clusters; reletter per section in displayed order.
 const exercises=[];
 for(const block of BLOCKS){
  const units=[],byLabel=new Map();let nextLetter=0;
  for(const e of normalized.filter(e=>e.block===block)){
   if(!e.superset){units.push([e]);continue;}
   if(!byLabel.has(e.superset)){const unit=[];byLabel.set(e.superset,unit);units.push(unit);}
   byLabel.get(e.superset).push(e);
  }
  for(const unit of units){
   const first=unit[0],label=first.superset.startsWith('Superset ')?'Superset '+String.fromCharCode(65+nextLetter++):first.superset;
   exercises.push(...unit.map(e=>({...e,superset:label})));
  }
 }
 return {type:'plan_workout',...choice,title:cleanLabel(c.title),exercises};
}
function validateCommand(c,now,{validateDate,dateValue,cleanLabel}){
 if(c.type==='plan_workout')return validateWorkoutPlan(c,now,{validateDate,dateValue,cleanLabel});
 const today=validateDate(c.today,now,'today'),value=dateValue(c.date),planning=['swap_exercise','add_exercise','edit_exercise_prescription'].includes(c.type);
 if(value===null||Math.abs(dateValue(today)-value)>7*86400000||value>dateValue(today)&&!planning)fail('invalid-argument',planning?ERRORS.swapDate:ERRORS.future);
 const result={type:c.type,date:c.date,today};
 if(c.type==='finish_workout'||c.type==='reopen_workout')return result;
 result.exercise=cleanLabel(c.exercise);
 if(c.type==='add_exercise'){
  result.exercise=cleanLabel(displayName(result.exercise));
  for(const key of PRESCRIPTION_KEYS)result[key]=prescriptionValue(key,c[key],cleanLabel);
  if(result.completionMode==='single'&&result.sets!==1)fail('invalid-argument',ERRORS.prescription);
  return result;
 }
 if(c.type==='edit_exercise_prescription'){result.changes=validateChanges(c.changes,cleanLabel);return result;}
 if(c.type==='swap_exercise')result.replacement=cleanLabel(displayName(cleanLabel(c.replacement)));
 if(c.type.endsWith('_set')){
  if(c.setNumber===null&&c.type==='log_workout_set')result.setNumber=null;
  else if(Number.isInteger(c.setNumber)&&c.setNumber>=1&&c.setNumber<=100)result.setNumber=c.setNumber;
  else fail('invalid-argument',ERRORS.set);
 }
 if(c.type==='log_workout_set')result.actuals=validateActuals(c.actuals);
 return result;
}
function fieldsFor(command){return ['data.workoutLogs','data.workoutRemovedDates',...(command?.type==='plan_workout'?['data.trainingRestDays']:[])];}
function sectionOf(ex){
 if(ex.block==='Warmup'||ex.block==='Mobility'||ex.block==='Cardio'&&ex.sectionExplicit!==true&&/\b(warm[ -]?up|cool[ -]?down prep)\b/i.test(ex.name))return 'Warmup';
 return BLOCKS.includes(ex.block)?ex.block:'Lift';
}
function supersetLabel(ex){
 const name=typeof ex.name==='string'?ex.name:'',prefix=name.match(/^\s*((?:Superset|Circuit|Giant Set|Tri-set)\s+(?:[A-Za-z]+(?:[1-9]\d*)?|\d+))\s*[—–:-]/i);
 let label=String(ex.superset||prefix?.[1]||'').trim();if(!label)return '';
 if(!/^(?:superset|circuit|giant set|tri-set)\b/i.test(label))label='Superset '+label;
 const m=label.match(/^(superset|circuit|giant set|tri-set)\s+(.+)$/i);
 if(!m)return 'Superset '+label.toUpperCase();
 const kind=({'superset':'Superset','circuit':'Circuit','giant set':'Giant Set','tri-set':'Tri-set'})[m[1].toLowerCase()];
 const token=m[2].trim(),letter=token.match(/^([A-Za-z]+)(?:[1-9]\d*)?$/);
 return kind+' '+(letter?letter[1].toUpperCase():token);
}
const TRACKING_LABEL={completion:'Completion only',reps:'Reps',weight_reps:'Weight & reps',duration:'Duration',weight_duration:'Weight & duration',distance:'Distance',distance_duration:'Distance & duration'};
const SECTION_LABEL={Warmup:'Warm-up & mobility',Activation:'Activation / prehab',MobilityWork:'Mobility work',Cardio:'Main cardio',Skill:'Skill / technique',Power:'Power / plyometrics',Lift:'Main workout',Accessories:'Accessory work',Core:'Core',Conditioning:'Conditioning / finisher',Cooldown:'Cool-down',Stretching:'Stretching / flexibility',Recovery:'Recovery'};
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
function validRecords(old){
 return old===undefined||((Array.isArray(old)||plain(old))&&Object.keys(old).every(k=>/^\d+$/.test(k)&&Number(k)<100&&String(Number(k))===k)&&Object.values(old).every(r=>r===null||plain(r)&&(!Object.hasOwn(r,'done')||typeof r.done==='boolean')));
}
function sessionSummary(log){
 let total=0,checked=0,skipped=0;const ids=new Set();
 for(const ex of log.exercises){
  const count=Number(ex?.sets);
  if(!plain(ex)||typeof ex.name!=='string'||!safeId(ex.id)||ids.has(ex.id)||!Number.isInteger(count)||count<1||count>100)fail('failed-precondition',ERRORS.shape);
  if(!validRecords(log.sets?.[ex.id]))fail('failed-precondition',ERRORS.shape);
  ids.add(ex.id);total+=count;
  for(let i=0;i<count;i++){
   const r=log.sets?.[ex.id]?.[i];
   if(r?.done===true)checked++;
   else if(ex.skipped===true)skipped++;
  }
 }
 return {total,checked,skipped,remaining:total-checked-skipped};
}
function sessionPlan(log,c,hash){
 const finished=log.status==='finished'||!!log.finishedAt,finish=c.type==='finish_workout';
 if(finished===finish)fail('already-exists',finish?ERRORS.alreadyFinished:ERRORS.notFinished);
 const stats=sessionSummary(log),path=['data','workoutLogs',c.date];
 const rows=[{label:'Checked sets',value:stats.checked+' of '+stats.total},{label:'Skipped sets',value:String(stats.skipped)},{label:'Remaining unchecked',value:String(stats.remaining)},{label:'Result',value:finish?'Finish session; unchecked sets stay unchecked.':'Reopen session; sets and actuals stay unchanged.'}];
 const writes=finish?[{path:[...path,'status'],operation:'value',value:'finished'},{path:[...path,'finishedAt'],operation:'stamp'}]:
  ['status','finishedAt'].filter(key=>Object.hasOwn(log,key)).map(key=>({path:[...path,key],operation:'delete'}));
 return {summary:{type:c.type,title:String(log.title||'Workout').slice(0,120),list:'Train',detail:c.date+' · '+(finish?'Finish workout':'Reopen workout'),rows},writes,targetHash:hash({title:log.title??null,exercises:log.exercises,sets:log.sets??{},status:log.status??null,finishedAt:log.finishedAt??null,dayType:log.dayType??null,importSource:log.importSource??null})};
}
function completionMode(ex,count){
 return ['single','sets'].includes(ex.completionMode)?ex.completionMode:count===1&&['Cardio','Mobility','Warmup','Recovery','MobilityWork','Conditioning','Cooldown','Stretching'].includes(ex.block)?'single':'sets';
}
const prescriptionText=(ex,count=Number(ex.sets))=>(completionMode(ex,count)==='single'?'Single completion':count+' set'+(count===1?'':'s'))+' · '+(String(ex.reps??'').trim()||'No target')+' · rest '+(String(ex.rest??'').trim()||'—');
function additionPlan(log,c,reviewId,hash){
 sessionSummary(log);
 if(log.exercises.length>=100||!safeId(reviewId)||log.exercises.some(e=>e.id===reviewId)||Object.hasOwn(log.sets||{},reviewId))fail('failed-precondition',ERRORS.shape);
 if(log.exercises.some(e=>norm(displayName(e.name))===norm(c.exercise)))fail('already-exists',ERRORS.addDuplicate);
 const next={id:reviewId,name:c.exercise,block:c.section,sectionExplicit:true,sets:c.sets,reps:c.target,rest:c.rest,trackingType:c.trackingType,completionMode:c.completionMode,superset:''};
 const exercises=structuredClone(log.exercises);
 const index=exercises.reduce((last,e,i)=>sectionOf(e)===c.section?i+1:last,-1);
 const after=index<0?exercises.findIndex(e=>BLOCKS.indexOf(sectionOf(e))>BLOCKS.indexOf(c.section)):index;
 exercises.splice(after<0?exercises.length:after,0,next);
 const rows=[{label:'Workout',value:String(log.title||'Workout').slice(0,240)},{label:'Section',value:SECTION_LABEL[c.section]},{label:'Prescription',value:prescriptionText(next)},{label:'Tracking',value:TRACKING_LABEL[c.trackingType]},{label:'Status',value:'New exercise · no sets checked · no superset assigned'}];
 return {summary:{type:c.type,title:c.exercise,list:'Train',detail:c.date+' · Add exercise',rows},writes:[{path:['data','workoutLogs',c.date,'exercises'],operation:'value',value:exercises}],targetHash:hash({title:log.title??null,status:log.status??null,finishedAt:log.finishedAt??null,dayType:log.dayType??null,importSource:log.importSource??null})};
}
function editPrescriptionPlan(log,ex,old,count,c,hash){
 const changes=c.changes,mode=completionMode(ex,count),tracking=trackingType(ex);
 if(ex.trackingType&&typeof ex.trackingType!=='string'||ex.trackingType&&!Object.hasOwn(TRACKING,ex.trackingType)||ex.completionMode&&!['single','sets'].includes(ex.completionMode))fail('failed-precondition',ERRORS.badPrescription);
 let nextMode=changes.completionMode??mode,nextCount=changes.sets??count;
 if(changes.completionMode==='single')nextCount=1;
 else if(changes.sets>1&&changes.completionMode===undefined)nextMode='sets';
 if(nextCount<1||nextCount>20||nextMode==='single'&&nextCount!==1)fail('failed-precondition',ERRORS.badPrescription);
 if(nextCount<count&&Object.entries(old||{}).some(([index,r])=>Number(index)>=nextCount&&hasActual(r)))fail('failed-precondition',ERRORS.hideActuals);
 const nextTracking=changes.trackingType??tracking;
 if(nextTracking!==tracking&&Object.values(old||{}).some(hasActual))fail('failed-precondition',ERRORS.trackingRecorded);
 if(ex.setTargets!==undefined&&ex.setTargets!==null&&(!Array.isArray(ex.setTargets)||ex.setTargets.length!==count))fail('failed-precondition',ERRORS.badPrescription);
 if(nextTracking!==tracking&&ex.setTargets?.some(r=>r!==null&&(r?.reps!==null&&r?.reps!==undefined||r?.weightLb!==null&&r?.weightLb!==undefined)))fail('failed-precondition',ERRORS.perSetTargets);
 if(changes.target!==undefined&&String(ex.reps??'')!==changes.target&&ex.setTargets?.some(r=>r!==null&&r?.reps!==null&&r?.reps!==undefined&&r?.reps!==''))fail('failed-precondition',ERRORS.perSetTargets);
 const next={...structuredClone(ex),sets:nextCount,completionMode:nextMode,trackingType:nextTracking,reps:changes.target??ex.reps,rest:changes.rest??ex.rest};
 if(next.rest===undefined)delete next.rest;
 if(!['string','number'].includes(typeof next.reps)||!String(next.reps).trim()||String(next.reps).length>80||next.rest!==undefined&&(!['string','number'].includes(typeof next.rest)||String(next.rest).length>80))fail('failed-precondition',ERRORS.badPrescription);
 if(Array.isArray(ex.setTargets)&&nextCount!==count)next.setTargets=Array.from({length:nextCount},(_,i)=>ex.setTargets[i]??null);
 if(nextCount===count&&nextMode===mode&&nextTracking===tracking&&String(next.reps)===String(ex.reps)&&String(next.rest??'')===String(ex.rest??''))fail('already-exists',ERRORS.samePrescription);
 const exercises=structuredClone(log.exercises);exercises[log.exercises.indexOf(ex)]=next;
 const rows=[{label:'Workout',value:String(log.title||'Workout').slice(0,240)},{label:'Before',value:prescriptionText(ex,count)+' · '+TRACKING_LABEL[tracking]},{label:'After',value:prescriptionText(next,nextCount)+' · '+TRACKING_LABEL[nextTracking]},{label:'Section / group',value:SECTION_LABEL[sectionOf(ex)]+(supersetLabel(ex)?' · '+supersetLabel(ex):'')},{label:'Performance',value:'All recorded checks and actuals retained'+(ex.skipped?' · Exercise stays skipped':'')+(Array.isArray(ex.setTargets)&&nextCount<count?' · Removed set targets dropped, kept set targets preserved':'')}];
 return {summary:{type:c.type,title:displayName(ex.name).slice(0,120),list:'Train',detail:c.date+' · Edit exercise prescription',rows},writes:[{path:['data','workoutLogs',c.date,'exercises'],operation:'value',value:exercises}],targetHash:hash({exercise:ex,records:old??null,session:{title:log.title??null,status:log.status??null,finishedAt:log.finishedAt??null,importSource:log.importSource??null,dayType:log.dayType??null}})};
}
function modificationPlan(log,ex,old,count,c,reviewId,hash){
 const index=log.exercises.indexOf(ex),path=['data','workoutLogs',c.date],exercises=structuredClone(log.exercises),title=displayName(ex.name).slice(0,120);
 const checked=Array.from({length:count},(_,i)=>old?.[i]?.done===true).filter(Boolean).length;
 const rows=[{label:'Workout',value:String(log.title||'Workout').slice(0,240)}];
 let detail,summaryTitle=title,writes;
 if(c.type==='skip_exercise'||c.type==='restore_exercise'){
  const skip=c.type==='skip_exercise';
  if((ex.skipped===true)===skip)fail('already-exists',skip?ERRORS.alreadySkipped:ERRORS.notSkipped);
  if(skip&&checked===count)fail('already-exists',ERRORS.allDone);
  if(skip)exercises[index].skipped=true;else delete exercises[index].skipped;
  rows.push({label:'Already checked',value:checked+' of '+count},{label:'Change',value:skip?'Skip '+(count-checked)+' remaining sets':'Restore '+(count-checked)+' unchecked sets'},{label:'Performance',value:'Existing checked sets and actuals kept'});
  detail=skip?'Skip remaining sets':'Restore exercise';
  writes=[{path:[...path,'exercises'],operation:'value',value:exercises}];
 }else{
  if(Object.values(old||{}).some(hasActual))fail('failed-precondition',ERRORS.recorded);
  if(norm(displayName(ex.name))===norm(c.replacement))fail('already-exists',ERRORS.same);
  if(log.exercises.some(e=>e!==ex&&norm(displayName(e?.name))===norm(c.replacement)))fail('already-exists',ERRORS.duplicate);
  if(log.exercises.some(e=>e?.id===reviewId)||Object.hasOwn(log.sets||{},reviewId)||!safeId(reviewId))fail('failed-precondition',ERRORS.shape);
  const block=sectionOf(ex),group=supersetLabel(ex),tracking=trackingType(ex);
  const mode=['single','sets'].includes(ex.completionMode)?ex.completionMode:count===1&&['Cardio','Mobility','Warmup','Recovery','MobilityWork','Conditioning','Cooldown','Stretching'].includes(ex.block)?'single':'sets';
  const reps=typeof ex.reps==='string'||typeof ex.reps==='number'?String(ex.reps):'',rest=typeof ex.rest==='string'||typeof ex.rest==='number'?String(ex.rest):'';
  if(ex.trackingType&&(!Object.hasOwn(TRACKING,ex.trackingType)||typeof ex.trackingType!=='string')||count>20||mode==='single'&&count!==1||!reps.trim()&&tracking!=='completion'||reps.length>80||rest.length>80||group.length>40)fail('failed-precondition',ERRORS.unsupportedSwap);
  // Named custom replacement: inherit plan settings for review, never infer catalog defaults.
  // Use a fresh ID and clear the unlogged old set array exactly as native Train swaps.
  const replacement={id:reviewId,name:c.replacement,sets:count,reps:reps.trim()||'Complete',rest,block,sectionExplicit:true,superset:group,completionMode:mode,trackingType:tracking};
  exercises[index]=replacement;
  summaryTitle=c.replacement;detail='Replace '+title;
  rows.push({label:'Replace',value:title},{label:'Section / group',value:SECTION_LABEL[block]+(group?' · '+group:'')},{label:'Completion',value:mode==='single'?'Single completion':count+' sets'},{label:'Target / rest',value:replacement.reps+(rest?' · rest '+rest:'')},{label:'Tracking',value:TRACKING_LABEL[tracking]},{label:'Plan settings',value:'Inherited from original; no catalog defaults or previous actuals copied'+(ex.setTargets?' · Original per-set targets removed':'')});
  writes=[{path:[...path,'exercises'],operation:'value',value:exercises}];
  if(old!==undefined)writes.push({path:[...path,'sets',ex.id],operation:'delete'});
 }
 return {summary:{type:c.type,title:summaryTitle,list:'Train',detail:c.date+' · '+detail,rows},writes,targetHash:hash({exercise:ex,records:old??null,session:{title:log.title??null,status:log.status??null,finishedAt:log.finishedAt??null,importSource:log.importSource??null,dayType:log.dayType??null}})};
}
function fullWorkoutPlan(planner,c,reviewId,{hash,recordMap}){
 const logs=recordMap(planner,'workoutLogs'),removed=recordMap(planner,'workoutRemovedDates'),rest=recordMap(planner,'trainingRestDays'),old=logs[c.date];
 if(removed[c.date]||rest[c.date]||old&&['rest','activity'].includes(old.dayType))fail('failed-precondition',ERRORS.protectedDay);
 const exists=Object.hasOwn(logs,c.date);
 if(exists&&(!plain(old)||!Array.isArray(old.exercises)||old.sets!==undefined&&!plain(old.sets)))fail('failed-precondition',ERRORS.shape);
 if(exists){
  // Reject all logged progress, even values on unchecked sets and orphaned arrays.
  if(old.status&&old.status!=='planned'||old.finishedAt||old.exercises.some(e=>e?.skipped===true))fail('failed-precondition',ERRORS.protectedWorkout);
  if(Object.values(old.sets||{}).some(r=>!validRecords(r)))fail('failed-precondition',ERRORS.shape);
  if(Object.values(old.sets||{}).some(r=>Object.values(r||{}).some(hasActual)))fail('failed-precondition',ERRORS.protectedWorkout);
  if(old.notes!==undefined&&typeof old.notes!=='string')fail('failed-precondition',ERRORS.shape);
 }
 if(c.mode==='create'&&exists)fail('already-exists',ERRORS.planExists);
 if(c.mode==='replace'&&!exists)fail('failed-precondition',ERRORS.noReplace);
 const day=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][new Date(c.date+'T12:00:00Z').getUTCDay()];
 const exercises=c.exercises.map((e,i)=>({id:reviewId+'-'+(i+1),name:e.name,block:e.block,sectionExplicit:true,sets:e.sets,reps:e.reps,rest:e.rest,trackingType:e.trackingType,completionMode:e.completionMode,superset:e.superset}));
 if(!safeId(reviewId))fail('failed-precondition',ERRORS.shape);
 const next={day,title:c.title,exercises,sets:{},notes:old?.notes||'',importSource:'intelligence',...(old?.trainingPlan?{trainingPlan:structuredClone(old.trainingPlan)}:{})};
 const rows=[{label:'Date',value:c.date},{label:'Change',value:exists?'Replace unstarted workout: '+String(old.title||'Workout').slice(0,220):'Create new workout'},{label:'Session',value:exercises.length+' exercises · '+exercises.reduce((sum,e)=>sum+e.sets,0)+' planned sets / check-ins'},{label:'Progress',value:'No sets logged; existing session notes retained'+(old?.trainingPlan?' · Training-plan association retained':'')}];
 const summaryExercises=exercises.map(e=>({title:e.name,section:SECTION_LABEL[e.block],group:e.superset,detail:prescriptionText(e)+' · '+TRACKING_LABEL[e.trackingType]}));
 return {summary:{type:c.type,title:c.title,list:'Train',detail:c.date+' · '+(exists?'Replace workout':'New workout'),rows,exercises:summaryExercises,replacement:exists},writes:[{path:['data','workoutLogs',c.date],operation:'value',value:next}],targetHash:hash({old:exists?old:null,removed:removed[c.date]??null,rest:rest[c.date]??null})};
}
function buildPlan(planner,c,reviewId,{hash,recordMap}){
 if(c.type==='plan_workout')return fullWorkoutPlan(planner,c,reviewId,{hash,recordMap});
 const logs=recordMap(planner,'workoutLogs'),removed=recordMap(planner,'workoutRemovedDates'),log=logs[c.date];
 // Fail closed for potential legacy untouched placeholders, matching read-only awareness.
 if(removed[c.date]||!plain(log)||!Array.isArray(log.exercises)||!log.exercises.length||(!log.importSource&&!log.status&&!log.finishedAt&&!String(log.notes||'').trim()&&!Object.keys(log.sets||{}).length))fail('failed-precondition',ERRORS.missing);
 if(['rest','activity'].includes(log.dayType))fail('failed-precondition',ERRORS.missing);
 if(log.sets!==undefined&&!plain(log.sets))fail('failed-precondition',ERRORS.shape);
 if(c.type==='finish_workout'||c.type==='reopen_workout')return sessionPlan(log,c,hash);
 if(log.status==='finished'||log.finishedAt)fail('failed-precondition',ERRORS.finished);
 if(c.type==='add_exercise')return additionPlan(log,c,reviewId,hash);
 const matches=log.exercises.filter(e=>plain(e)&&(norm(e.name)===norm(c.exercise)||norm(displayName(e.name))===norm(c.exercise)));
 if(matches.length!==1)fail('failed-precondition',ERRORS.match);
 const ex=matches[0],count=Number(ex.sets);
 if(!safeId(ex.id)||log.exercises.filter(e=>e?.id===ex.id).length!==1||!Number.isInteger(count)||count<1||count>100)fail('failed-precondition',ERRORS.shape);
 const sets=log.sets;
 if(sets!==undefined&&!plain(sets))fail('failed-precondition',ERRORS.shape);
 const old=sets?.[ex.id];
 if(!validRecords(old))fail('failed-precondition',ERRORS.shape);
 if(c.type==='edit_exercise_prescription')return editPrescriptionPlan(log,ex,old,count,c,hash);
 if(['skip_exercise','restore_exercise','swap_exercise'].includes(c.type))return modificationPlan(log,ex,old,count,c,reviewId,hash);
 if(ex.skipped===true)fail('failed-precondition',ERRORS.skipped);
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
module.exports={COMMAND_FIELDS,ERRORS,validateCommand,validateExerciseDraft,validatePlanningSelection,fieldsFor,buildPlan};
