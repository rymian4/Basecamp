import {createHash} from 'node:crypto';
import {OAuthError} from './oauth.mjs';
import {decodeValue} from './planner-read.mjs';
import workout from './native/workout-action-plans.cjs';
import nutrition from './native/nutrition-action-plans.cjs';
export const FITNESS_TYPES=['plan_workout','plan_weekly_workouts','log_workout_set','unlog_workout_set','complete_exercise','finish_workout','reopen_workout','skip_exercise','restore_exercise','add_exercise','swap_exercise','edit_exercise_prescription'];
export const NUTRITION_TYPES=['plan_meals','replace_planned_meals','plan_weekly_meals','log_meal','unlog_meal','log_new_meal'];
const fail=(c='invalid_action',s=400)=>{throw new OAuthError(c,s)};
const map=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const own=(x,k)=>map(x)&&Object.hasOwn(x,k);
const safe=k=>typeof k==='string'&&/^[A-Za-z0-9_|-]{1,180}$/.test(k)&&!['__proto__','constructor','prototype'].includes(k);
const canonical=v=>Array.isArray(v)?v.map(canonical):map(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const hash=v=>createHash('sha256').update(JSON.stringify(canonical(v))).digest('hex');
const dateValue=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v?Date.parse(v+'T00:00:00Z'):null;
const cleanLabel=v=>{if(typeof v!=='string'||!v.trim()||v.length>120||/[\u0000-\u001f\u007f]/.test(v)||/https?:\/\/|\b(?:\d[ -]?){13,19}\b|\b(?:password|secret|api[_ -]?key)\s*[:=]/i.test(v))fail();return v.trim().replace(/\s+/g,' ')};
const recordMap=(d,k)=>{if(d[k]===undefined)return {};if(!map(d[k]))fail('unsupported_planner',409);return d[k]};
const exact=(o,ks)=>map(o)&&Object.keys(o).length===ks.length&&ks.every(k=>own(o,k));
const mealTypes=['Pre-workout','Post-workout','Breakfast','Morning snack','Lunch','Afternoon snack','Dinner','Dessert','Evening snack','Protein shake','Drink','Other'];
export function domainType(t){return FITNESS_TYPES.includes(t)?'fitness':NUTRITION_TYPES.includes(t)?'nutrition':null}
function nativeCall(fn){try{return fn()}catch(e){if(e instanceof OAuthError)throw e;if(e?.code==='invalid-argument')fail();if(e?.code==='already-exists')fail('already_exists',409);if(e?.code==='failed-precondition')fail('unsupported_or_protected_record',409);throw e}}
export function normalizeDomain(c,today){
 const domain=domainType(c.type),helpers={dateValue,validateDate:v=>{if(v!==today)fail('invalid_date');return today},cleanLabel};
 if(c.type==='plan_weekly_workouts'){
  if(!exact(c,['type','date','end','mode','days'])||c.mode!=='create'||dateValue(c.date)===null||dateValue(c.end)===null||c.date<today||dateValue(c.end)>dateValue(today)+7*86400000||!Array.isArray(c.days)||c.days.length<2||c.days.length>7||dateValue(c.end)-dateValue(c.date)!==(c.days.length-1)*86400000||c.days.some((d,i)=>!exact(d,['date','title','exercises'])||dateValue(d.date)!==dateValue(c.date)+i*86400000||!Array.isArray(d.exercises))||c.days.reduce((n,d)=>n+d.exercises.length,0)>40)fail();
  const days=c.days.map(d=>{const {type,mode,...normalized}=normalizeDomain({type:'plan_workout',mode:'create',...d},today);return normalized});
  return {type:c.type,date:c.date,end:c.end,mode:'create',days};
 }
 if(c.type==='log_new_meal'){
  if(!exact(c,['type','date','name','mealType','nutrition'])||dateValue(c.date)===null||c.date>today||dateValue(today)-dateValue(c.date)>7*86400000||!mealTypes.includes(c.mealType))fail();
  if(c.nutrition!==null&&(!map(c.nutrition)||!Object.keys(c.nutrition).length||Object.entries(c.nutrition).some(([k,v])=>!['calories','protein','carbs','fat'].includes(k)||typeof v!=='number'||!Number.isFinite(v)||v<0||v>(k==='calories'?20000:2000))))fail();
  return {...c,name:cleanLabel(c.name)};
 }
 const native=domain==='fitness'?workout:nutrition;
 if(!exact(c,native.COMMAND_FIELDS[c.type].filter(k=>k!=='today')))fail();
 if(c.type==='log_workout_set'&&c.setNumber===null)fail();
 if(c.type==='plan_weekly_meals'&&(c.mode!=='fill'||!Array.isArray(c.days)||c.days.length<2||c.days.length>7||c.days.some(d=>!exact(d,['date','meals'])||!Array.isArray(d.meals)||d.meals.some(m=>!exact(m,['mealType','name','recipe'])))||c.days.reduce((n,d)=>n+d.meals.length,0)>14))fail();
 if(['plan_meals','replace_planned_meals'].includes(c.type)&&(!Array.isArray(c.meals)||c.meals.some(m=>!exact(m,['mealType','name','recipe']))))fail();
 const {today:_,...out}=nativeCall(()=>native.validateCommand({...c,today},Date.parse(today+'T12:00:00Z'),helpers));return out
}
export function domainFields(c){if(c.type==='plan_weekly_workouts')return c.days.flatMap(d=>domainFields({type:'plan_workout',date:d.date}));return domainType(c.type)==='fitness'?['workoutLogs.`'+c.date+'`','workoutRemovedDates.`'+c.date+'`','trainingRestDays.`'+c.date+'`']:['mealEntries',...(c.type==='replace_planned_meals'?['prepMealChecks']:[])]}
function rawAt(raw,path){for(const k of path)raw=raw?.mapValue?.fields?.[k];return raw}
function rawEncode(v,old){
 if(old&&hash(v)===hash(decodeValue(old)))return old;
 if(v===null)return {nullValue:null};
 if(typeof v==='string')return {stringValue:v};
 if(typeof v==='boolean')return {booleanValue:v};
 if(Number.isSafeInteger(v))return {integerValue:String(v)};
 if(typeof v==='number'&&Number.isFinite(v))return {doubleValue:v};
 if(Array.isArray(v)){
  const prev=old?.arrayValue?.values||[];
  return {arrayValue:{values:v.map((x,i)=>rawEncode(x,map(x)&&typeof x.id==='string'?prev.find(r=>r?.mapValue?.fields?.id?.stringValue===x.id):prev[i]))}};
 }
 if(map(v)&&Object.keys(v).every(k=>!['__proto__','constructor','prototype'].includes(k)))return {mapValue:{fields:Object.fromEntries(Object.entries(v).map(([k,x])=>[k,rawEncode(x,old?.mapValue?.fields?.[k])]))}};
 fail('unsupported_planner',409)
}
function newMeal(data,c,id){
 const entries=recordMap(data,'mealEntries'),key=c.date+'|extra-'+id,dated=Object.entries(entries).filter(([k])=>k.startsWith(c.date+'|'));
 if(dated.some(([k,r])=>!map(r)||typeof r.name!=='string'||!/^\d{4}-\d{2}-\d{2}\|(?:[0-3]|extra-[a-f0-9-]{36})$/.test(k)))fail('unsupported_planner',409);
 if(own(entries,key)||dated.some(([,r])=>r.name.trim().toLowerCase()===c.name.toLowerCase()))fail('already_exists',409);
 const value={name:c.name,mealType:c.mealType,status:'eaten',notes:'',...(c.nutrition?{...c.nutrition,macroSource:'user-provided'}:{})};
 return {summary:{type:c.type,title:c.name,date:c.date,list:'Nutrition',detail:c.mealType+' · Log new meal as eaten',nutrition:c.nutrition,notice:'Only explicitly supplied nutrition values; no estimates or library changes.'},writes:[{path:['data','mealEntries',key],operation:'value',value}],targetHash:hash(dated)}
}
export function buildDomainPlan(data,raw,c,id,today){
 if(c.type==='plan_weekly_workouts'){
  const parts=c.days.map((d,i)=>buildDomainPlan(data,raw,{type:'plan_workout',mode:'create',...d},id+'-'+i,today));
  return {field:'native',summary:{type:c.type,title:'Workout plan',list:'Fitness',detail:c.date+' – '+c.end,rows:[{label:'Existing workouts',value:'All selected dates must be empty and not scheduled rest days. Nothing is replaced.'}],days:parts.map((p,i)=>({date:c.days[i].date,title:p.summary.title,exercises:p.summary.exercises,rows:p.summary.rows}))},proof:hash(parts.map(p=>p.proof)),writes:parts.flatMap(p=>p.writes)}
 }
 const domain=domainType(c.type),dates=c.type==='plan_weekly_meals'?c.days.map(d=>d.date):[c.date];
 if(domain==='fitness'&&recordMap(data,'trainingRestDays')[c.date])fail('unsupported_or_protected_record',409);
 if(domain==='nutrition'&&Object.entries(recordMap(data,'mealEntries')).some(([k,r])=>dates.some(d=>k.startsWith(d+'|'))&&(!/^\d{4}-\d{2}-\d{2}\|(?:[0-3]|extra-[a-f0-9-]{36})$/.test(k)||!map(r)||typeof r.name!=='string'||!r.name.trim())))fail('unsupported_planner',409);
 const p=c.type==='log_new_meal'?newMeal(data,c,id):nativeCall(()=>(domain==='fitness'?workout:nutrition).buildPlan(data,{...c,today},id,{hash,recordMap}));
 const writes=p.writes.map(w=>{
  const path=w.path;
  if(!Array.isArray(path)||!path.every(safe)||path[0]!=='data'||!['value','delete','stamp'].includes(w.operation))fail();
  if(domain==='fitness'){
   if(path[1]!=='workoutLogs'||path[2]!==c.date)fail();
   const valid=path.length===3&&c.type==='plan_workout'&&w.operation==='value'||path.length===5&&path[3]==='sets'&&['value','delete'].includes(w.operation)||path.length===4&&['exercises','status','finishedAt'].includes(path[3]);
   if(!valid)fail();
  }else if(path[1]!=='mealEntries'||!dates.some(d=>path[2].startsWith(d+'|'))||w.operation!=='value'||!(path.length===3&&['plan_meals','replace_planned_meals','plan_weekly_meals','log_new_meal'].includes(c.type)||path.length===4&&path[3]==='status'&&['log_meal','unlog_meal'].includes(c.type)))fail();
  const old=rawAt(raw,path.slice(1));
  // Keep unrecognized session-level fields when replacing an unstarted plan.
  let v=w.value;if(domain==='fitness'&&path.length===3&&old&&c.mode==='replace'){const previous=decodeValue(old);v={...previous,...v};delete v.status;delete v.finishedAt}
  return {path,operation:w.operation,...(w.operation==='value'?{value:rawEncode(v,old)}:{})};
 });
 return {field:'native',summary:{...p.summary,date:c.date},proof:hash(p),writes}
}
export function nativeMutation(plan,now){
 const stamp={timestampValue:new Date(now).toISOString()},fields={},mask=[];
 for(const w of plan.writes){
  const key=w.path.map(k=>/^[A-Za-z_][A-Za-z0-9_]*$/.test(k)?k:'`'+k+'`').join('.');
  if(mask.some(k=>k===key||k.startsWith(key+'.')||key.startsWith(k+'.')))fail();
  mask.push(key);if(w.operation==='delete')continue;
  let f=fields;for(const k of w.path.slice(0,-1)){f[k]??={mapValue:{fields:{}}};f=f[k].mapValue.fields}
  f[w.path.at(-1)]=w.operation==='stamp'?{stringValue:stamp.timestampValue}:w.value;
 }
 return {mask:[...mask,'updatedAt'],fields:{...fields,updatedAt:stamp}}
}
