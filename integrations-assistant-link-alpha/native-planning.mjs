// Context-assisted drafts never receive write tools or choose native IDs.
// The server pins the exact date, mode, meal slots and action domain.
import * as z from 'zod/v4';
import {fitnessOptions,nutritionOptions} from './action-schemas.mjs';
import {OAuthError} from './oauth.mjs';
export const mealSlots=['Breakfast','Morning snack','Lunch','Afternoon snack','Dinner','Evening snack'];
const history=z.array(z.enum(['fitness','nutrition','wellness'])).max(3).refine(x=>new Set(x).size===x.length);
const day=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(d=>{const v=Date.parse(d+'T00:00:00Z');return Number.isFinite(v)&&new Date(v).toISOString().slice(0,10)===d});
const form={kind:z.literal('draft_plan'),date:day,history};
export const planRoute=z.discriminatedUnion('domain',[
 z.strictObject({...form,domain:z.literal('fitness'),mode:z.enum(['create','replace'])}),
 z.strictObject({...form,domain:z.literal('nutrition'),mode:z.enum(['fill','replace']),mealTypes:z.array(z.enum(mealSlots)).min(1).max(6).refine(x=>new Set(x).size===x.length)})
]);
const answer=z.strictObject({kind:z.literal('answer'),text:z.string().min(1).max(2000)});
const workout=fitnessOptions[0].omit({type:true,date:true,mode:true});
const meals=nutritionOptions[0].omit({type:true,date:true});
const fail=(code='invalid_request',status=400)=>{throw new OAuthError(code,status)};
const shift=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
export function planSelection(spec,r,today,message){
 if(!planRoute.safeParse(spec).success)fail();
 if(!r.contextPlanning||!r.write.includes(spec.domain)||!r.read.includes(spec.domain)||!(r.analysis??[]).includes(spec.domain)||spec.history.some(k=>!r.read.includes(k)||!(r.analysis??[]).includes(k)))fail('native_planning_permission_required',403);
 if(spec.date<today||spec.date>shift(today,7))fail('invalid_date');
 // Never infer replacement from a generic plan request. One explicit slot
 // at a time for meal replacements; the existing native prep guard still applies.
 if(spec.mode==='replace'&&(!/\b(?:replace|swap|revise|refine|adjust|change)\b/i.test(message)||/\b(?:do not|don['’]t|never|without|avoid)\s+(?:replac\w*|swap\w*|revis\w*|refin\w*|adjust\w*|chang\w*)\b/i.test(message)||spec.domain==='nutrition'&&spec.mealTypes.length!==1))fail('native_planning_replace_explicit',400);
 return {target:{category:spec.domain,date:spec.date},history:spec.history.map(category=>({category,date:shift(today,-6),endDate:today}))}
}
export function planningSchema(spec){
 return z.union([answer,z.strictObject({kind:z.literal('draft'),plan:spec.domain==='fitness'?workout:meals})]);
}
export function planningCommand(spec,result){
 const parsed=planningSchema(spec).safeParse(result);if(!parsed.success||result.kind!=='draft')fail();
 if(spec.domain==='fitness')return {type:'plan_workout',date:spec.date,mode:spec.mode,...result.plan};
 const actual=result.plan.meals.map(m=>m.mealType);
 if(actual.length!==spec.mealTypes.length||new Set(actual).size!==actual.length||actual.some(k=>!spec.mealTypes.includes(k)))fail('native_planning_slot_mismatch',400);
 return {type:spec.mode==='replace'?'replace_planned_meals':'plan_meals',date:spec.date,meals:result.plan.meals}
}
export function checkTarget(spec,snapshot){
 const rec=snapshot.records;
 if(rec.truncated===true)fail('native_context_too_large',413);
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
 const context={domain:spec.domain,date:spec.date,mode:spec.mode,...(spec.mealTypes?{mealTypes:spec.mealTypes}:{}),target:planningSnapshot(target),history:history.map(planningSnapshot),coverage:'Each snapshot contains only approved recorded data. History covers the seven local dates ending today. Do not infer missing values. No current goal targets, notes, profiles, saved recipes, IDs or calendar entries are supplied.'};
 if(Buffer.byteLength(JSON.stringify(context))>48000)fail('native_context_too_large',413);
 return context
}
