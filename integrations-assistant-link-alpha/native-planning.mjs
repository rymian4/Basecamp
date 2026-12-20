// Context-assisted drafts never receive write tools or choose native IDs.
// The server pins the exact date, mode, meal slots and action domain.
import * as z from 'zod/v4';
import {fitnessOptions,nutritionOptions} from './action-schemas.mjs';
import {OAuthError} from './oauth.mjs';
export const mealSlots=['Breakfast','Morning snack','Lunch','Afternoon snack','Dinner','Evening snack'];
const history=z.array(z.enum(['fitness','nutrition','wellness'])).max(3).refine(x=>new Set(x).size===x.length);
const day=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(d=>{const v=Date.parse(d+'T00:00:00Z');return Number.isFinite(v)&&new Date(v).toISOString().slice(0,10)===d});
const form={kind:z.literal('draft_plan'),date:day,history};
const singleRoute=z.discriminatedUnion('domain',[
 z.strictObject({...form,domain:z.literal('fitness'),mode:z.enum(['create','replace'])}),
 z.strictObject({...form,domain:z.literal('nutrition'),mode:z.enum(['fill','replace']),mealTypes:z.array(z.enum(mealSlots)).min(1).max(6).refine(x=>new Set(x).size===x.length)})
]);
export const weeklyRoute=z.strictObject({kind:z.literal('draft_week'),domain:z.literal('nutrition'),date:day,end:day,mode:z.literal('fill'),mealTypes:z.array(z.enum(mealSlots)).min(1).max(6).refine(x=>new Set(x).size===x.length),history});
const weeklyWorkoutRoute=z.strictObject({kind:z.literal('draft_workout_week'),domain:z.literal('fitness'),date:day,end:day,mode:z.literal('create'),history});
export const planRoute=z.union([singleRoute,weeklyRoute,weeklyWorkoutRoute]);
const weekly=spec=>spec.kind==='draft_week'||spec.kind==='draft_workout_week';
const answer=z.strictObject({kind:z.literal('answer'),text:z.string().min(1).max(2000)});
const workout=fitnessOptions[0].omit({type:true,date:true,mode:true});
const meals=nutritionOptions[0].omit({type:true,date:true});
const fail=(code='invalid_request',status=400)=>{throw new OAuthError(code,status)};
const shift=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
export function planSelection(spec,r,today,message){
 if(!planRoute.safeParse(spec).success)fail();
 if(!r.contextPlanning||!r.write.includes(spec.domain)||!r.read.includes(spec.domain)||!(r.analysis??[]).includes(spec.domain)||spec.history.some(k=>!r.read.includes(k)||!(r.analysis??[]).includes(k)))fail('native_planning_permission_required',403);
 if(spec.date<today||spec.date>shift(today,7))fail('invalid_date');
 if(weekly(spec)){
  const count=(Date.parse(spec.end)-Date.parse(spec.date))/86400000+1;
  if(!Number.isInteger(count)||count<2||count>7||spec.end>shift(today,7)||spec.domain==='nutrition'&&count*spec.mealTypes.length>14)fail('native_weekly_limit',400);
  return {target:{category:spec.domain,date:spec.date,endDate:spec.end},history:spec.history.map(category=>({category,date:shift(today,-6),endDate:today}))}
 }
 // Never infer replacement from a generic plan request. One explicit slot
 // at a time for meal replacements; the existing native prep guard still applies.
 if(spec.mode==='replace'&&(!/\b(?:replace|swap|revise|refine|adjust|change)\b/i.test(message)||/\b(?:do not|don['’]t|never|without|avoid)\s+(?:replac\w*|swap\w*|revis\w*|refin\w*|adjust\w*|chang\w*)\b/i.test(message)||spec.domain==='nutrition'&&spec.mealTypes.length!==1))fail('native_planning_replace_explicit',400);
 return {target:{category:spec.domain,date:spec.date},history:spec.history.map(category=>({category,date:shift(today,-6),endDate:today}))}
}
export function planningSchema(spec){
 const plan=weekly(spec)?z.strictObject({days:z.array(spec.domain==='fitness'?workout:meals).min(2).max(7)}):spec.domain==='fitness'?workout:meals;
 return z.union([answer,z.strictObject({kind:z.literal('draft'),plan})]);
}
export function planningCommand(spec,result){
 const parsed=planningSchema(spec).safeParse(result);if(!parsed.success||result.kind!=='draft')fail();
 if(spec.kind==='draft_workout_week'){
  const count=(Date.parse(spec.end)-Date.parse(spec.date))/86400000+1;
  if(result.plan.days.length!==count||result.plan.days.reduce((n,d)=>n+d.exercises.length,0)>40)fail('native_weekly_limit',400);
  return {type:'plan_weekly_workouts',date:spec.date,end:spec.end,mode:'create',days:result.plan.days.map((d,i)=>({date:shift(spec.date,i),...d}))}
 }
 if(spec.domain==='fitness')return {type:'plan_workout',date:spec.date,mode:spec.mode,...result.plan};
 const validateSlots=ms=>{const actual=ms.map(m=>m.mealType);if(actual.length!==spec.mealTypes.length||new Set(actual).size!==actual.length||actual.some(k=>!spec.mealTypes.includes(k)))fail('native_planning_slot_mismatch',400);return ms};
 if(spec.kind==='draft_week'){
  const count=(Date.parse(spec.end)-Date.parse(spec.date))/86400000+1;
  if(result.plan.days.length!==count)fail('native_planning_slot_mismatch',400);
  return {type:'plan_weekly_meals',date:spec.date,end:spec.end,mode:'fill',days:result.plan.days.map((d,i)=>({date:shift(spec.date,i),meals:validateSlots(d.meals)}))}
 }
 validateSlots(result.plan.meals);
 return {type:spec.mode==='replace'?'replace_planned_meals':'plan_meals',date:spec.date,meals:result.plan.meals}
}
export function checkTarget(spec,snapshot){
 const rec=snapshot.records;
 if(rec.truncated===true||rec.days?.some(d=>d.truncated===true))fail('native_context_too_large',413);
 if(spec.kind==='draft_workout_week'){
  const count=(Date.parse(spec.end)-Date.parse(spec.date))/86400000+1;
  if(!Array.isArray(rec.days)||rec.days.length!==count||rec.days.some((d,i)=>d.date!==shift(spec.date,i)||d.status!=='no_record'))fail('unsupported_or_protected_record',409);
  return
 }
 if(spec.domain==='fitness'){
  if(spec.mode==='create'&&rec.status!=='no_record')fail('already_exists',409);
  if(spec.mode==='replace'&&!['planned','saved_unverified_plan'].includes(rec.status))fail('unsupported_or_protected_record',409);
 }else if(spec.mode==='replace'){
  const matched=rec.meals?.filter(m=>m.type?.toLowerCase()===spec.mealTypes[0].toLowerCase())??[];
  if(matched.length!==1||matched[0].status!=='planned')fail('unsupported_or_protected_record',409)
 }
}
// Planning does not need energy or macro totals (including historical deficits).
const nutritionFields=new Set(['calories','protein','carbs','fat','loggedTotals']);
function planningSnapshot(snapshot){
 if(snapshot.category!=='nutrition')return snapshot;
 const walk=x=>Array.isArray(x)?x.map(walk):x&&typeof x==='object'?Object.fromEntries(Object.entries(x).filter(([k])=>!nutritionFields.has(k)).map(([k,v])=>[k,walk(v)])):x;
 return {...snapshot,records:walk(snapshot.records),coverage:'Meal names, types, recorded statuses and counts only. Nutrition quantities and targets excluded.'};
}
export function planContext(spec,target,history){
 const context={domain:spec.domain,date:spec.date,...(spec.end?{end:spec.end}:{}),mode:spec.mode,...(spec.mealTypes?{mealTypes:spec.mealTypes}:{}),target:planningSnapshot(target),history:history.map(planningSnapshot),coverage:'Each snapshot contains only approved recorded data. History covers the seven local dates ending today. Do not infer missing values. No current goal targets, notes, profiles, saved recipes, IDs or calendar entries are supplied.'};
 if(Buffer.byteLength(JSON.stringify(context))>48000)fail('native_context_too_large',413);
 return context
}

// Only previously issued exact native planning reviews may be revised. Dates,
// slots, and modes are reconstructed from the already validated old command.
export function draftSpec(command){
 if(command.type==='plan_workout'){
  const {type,date,mode,...plan}=command;
  const spec={kind:'draft_plan',domain:'fitness',date,mode,history:[]};
  if(!planRoute.safeParse(spec).success||!planningSchema(spec).safeParse({kind:'draft',plan}).success)fail();
  return {spec,plan};
 }
 if(['plan_meals','replace_planned_meals'].includes(command.type)){
  const {type,date,meals}=command,spec={kind:'draft_plan',domain:'nutrition',date,mode:type==='plan_meals'?'fill':'replace',mealTypes:meals.map(m=>m.mealType),history:[]},plan={meals};
  if(!planRoute.safeParse(spec).success||!planningSchema(spec).safeParse({kind:'draft',plan}).success)fail();
  return {spec,plan};
 }
 if(command.type==='plan_weekly_workouts'){
  const {date,end,mode,days}=command,spec={kind:'draft_workout_week',domain:'fitness',date,end,mode,history:[]},plan={days:days.map(({title,exercises})=>({title,exercises}))};
  if(!planRoute.safeParse(spec).success||!planningSchema(spec).safeParse({kind:'draft',plan}).success)fail();
  return {spec,plan}
 }
 if(command.type==='plan_weekly_meals'){
  const {date,end,mode,days}=command,spec={kind:'draft_week',domain:'nutrition',date,end,mode,mealTypes:days[0].meals.map(m=>m.mealType),history:[]},plan={days:days.map(({meals})=>({meals}))};
  if(!planRoute.safeParse(spec).success||!planningSchema(spec).safeParse({kind:'draft',plan}).success)fail();
  return {spec,plan}
 }
 fail('native_draft_not_refinable',400)
}
