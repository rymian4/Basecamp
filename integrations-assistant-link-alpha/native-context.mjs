// The existing live reader supplies masked data; this narrower projection is
// the only planner payload the optional contextual answer call may receive.
import * as z from 'zod/v4';
import {OAuthError} from './oauth.mjs';
export const analysisCategories=['life','fitness','nutrition','wellness'];
const day=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(d=>{const t=Date.parse(d+'T00:00:00Z');return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===d});
export const contextSpec=z.strictObject({category:z.enum(analysisCategories),date:day,endDate:day.optional()}).refine(x=>!x.endDate||x.endDate>=x.date&&(Date.parse(x.endDate)-Date.parse(x.date))/86400000<=6);
export const multiContextSpec=z.strictObject({categories:z.array(z.enum(analysisCategories)).min(2).max(4),date:day,endDate:day.optional()}).refine(x=>new Set(x.categories).size===x.categories.length&&(!x.endDate||x.endDate>=x.date&&(Date.parse(x.endDate)-Date.parse(x.date))/86400000<=6));
export const followUpSpec=z.union([contextSpec,multiContextSpec]);
export const contextCategories=spec=>spec.categories??[spec.category];
export function multiSnapshot(spec,snapshots){
 if(!multiContextSpec.safeParse(spec).success||!Array.isArray(snapshots)||snapshots.length!==spec.categories.length||snapshots.some((s,i)=>s.category!==spec.categories[i]||s.date!==spec.date||s.endDate!==spec.endDate||s.readOnly!==true))throw new OAuthError('native_context_invalid',503);
 const context={...spec,snapshots,readOnly:true,source:'saved Basecamp planner',coverage:'All categories cover the same requested dates. Compare only recorded values with their coverage; no missing values are zero, no causal or medical claims.'};
 if(Buffer.byteLength(JSON.stringify(context))>48000)throw new OAuthError('native_context_too_large',413);
 return context
}
const common=['date','days','summary','truncated'];
const fields={
 life:['tasks','habits','title','dueDate','kind','status','oneOffOpen','oneOffCompleted','habitCount','habitsDone','habitOccurrences'],
 fitness:['status','title','totalSets','checkedSets','exercises','name','section','sets','checked','skipped','trackingType','prescribedReps','prescribedRest','actuals','set','weightLb','actualReps','durationSeconds','distanceMiles','recordedSets','actualsTruncated','finishedSessions','daysWithSession','prescribedSets'],
 nutrition:['meals','name','type','status','calories','protein','carbs','fat','mealCount','loggedCount','loggedTotals','value','recordedMeals','daysRecorded','loggedMeals','daysWithLoggedMeals'],
 wellness:['readings','steps','activeCalories','exerciseMinutes','distanceMiles','sleepMinutes','restingHR','hrv','vo2max','value','unit','source','daysRecorded','average']
};
const privateText=/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}|https?:\/\/|\bsk-(?:proj-)?[A-Za-z0-9_-]{16,}\b|\bAIza[A-Za-z0-9_-]{30,}\b|\b\d{3}-\d{2}-\d{4}\b|\b(?:\d[ -]?){13,19}\b|\b(?:password|api key|access token|client secret)\s*[:=]|-----BEGIN [A-Z ]*PRIVATE KEY-----|[\x00-\x1f\x7f]/i;
const object=x=>x&&typeof x==='object'&&!Array.isArray(x);
const fail=()=>{throw new OAuthError('native_context_invalid',503)};
export function contextSnapshot(spec,value){
 if(!contextSpec.safeParse(spec).success||!object(value)||value.category!==spec.category||value.readOnly!==true||!object(value.records))fail();
 if(spec.endDate?(value.startDate!==spec.date||value.endDate!==spec.endDate):value.date!==spec.date)fail();
 const keys=new Set([...common,...fields[spec.category]]);
 let nodes=0;
 const walk=(x,depth=0)=>{
  if(++nodes>4500||depth>8)throw new OAuthError('native_context_too_large',413);
  if(x===null||typeof x==='boolean')return x;
  if(typeof x==='number')return Number.isFinite(x)?x:null;
  if(typeof x==='string')return privateText.test(x)?'[redacted]':x.slice(0,160);
  if(Array.isArray(x)){if(x.length>60)throw new OAuthError('native_context_too_large',413);return x.map(y=>walk(y,depth+1))}
  if(!object(x))fail();
  return Object.fromEntries(Object.entries(x).filter(([k])=>keys.has(k)).map(([k,v])=>[k,walk(v,depth+1)]));
 };
 const detail={
  life:'Dated tasks and habit logs. Recurring items are scheduled occurrences, not the next outstanding occurrence. Range totals do not sum overdue tasks.',
  fitness:'Checked sets and recorded numeric values from checked sets only. Do not infer actuals from prescribed targets, skipped exercises, or missing records. Weight lb, distance mi, duration sec.',
  nutrition:'Only logged meals contribute to totals. Missing values are unknown; calories are kcal and macros grams. Records are not a complete diet history.',
  wellness:'Recorded measurements only. Averages use only recorded readings, not missing days.'
 };
 const snapshot={...spec,records:walk(value.records),source:'saved Basecamp planner',readOnly:true,coverage:detail[spec.category]+' Only allowlisted fields; omissions are unknown. Results may be truncated. User goal targets, notes, IDs, calendar data, profiles and recipes are excluded.'};
 if(Buffer.byteLength(JSON.stringify(snapshot))>24000)throw new OAuthError('native_context_too_large',413);
 return snapshot
}
