'use strict';
// Reduced meal context, not native records. No nutrition totals, targets, notes, food diary details beyond named meals, or internal IDs.
const {createHash}=require('node:crypto');
const {GuardError,authorizedTester}=require('./alpha-guard.cjs');
const {hasObviousSensitiveContent}=require('./conversation-provider.cjs');
const {validateMealPlanningSelection}=require('./action-provider.cjs');
const SCOPES=['library','history','schedule'];
const CONSENT='daily-meal-context-v1';
const STALE='Your meal context changed after review. Review the updated records before generating.';
const LEGACY=['Breakfast','Lunch','Afternoon snack','Dinner'];
const SLOT=/^(?:[0-3]|extra-[a-f0-9-]{36})$/;
const plain=x=>!!x&&typeof x==='object'&&!Array.isArray(x)&&[Object.prototype,null].includes(Object.getPrototypeOf(x));
const exact=(x,keys)=>plain(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
function fail(code,message){throw new GuardError(code,message);}
function validateScopes(scopes){
 if(!Array.isArray(scopes)||!scopes.length||scopes.length>SCOPES.length||scopes.some(x=>!SCOPES.includes(x))||new Set(scopes).size!==scopes.length)fail('invalid-argument','Choose meal context categories.');
 return SCOPES.filter(x=>scopes.includes(x));
}
function authorizeMealContextPreview(auth,data,email,now=Date.now()){
 authorizedTester(auth,email);
 if(!exact(data,['date','today','mealTypes','scopes','review',...(Object.hasOwn(data||{},'mode')?['mode']:[]),...(Object.hasOwn(data||{},'end')?['end']:[])])||data.review!==true)fail('failed-precondition','Choose meal context to review first.');
 return {...validateMealPlanningSelection(data,now),scopes:validateScopes(data.scopes)};
}
function fieldsFor(scopes){
 return [...(scopes.includes('library')?['data.mealLibrary']:[]),...(scopes.includes('history')||scopes.includes('schedule')?['data.mealEntries']:[])];
}
function recordMap(planner,field){
 const v=planner[field];if(v===undefined)return {};
 if(!plain(v))fail('failed-precondition','The saved meal context is unavailable. Review your records in Nutrition.');
 return v;
}
// Free-form names are displayed before approval. Omit obvious sensitive strings instead of passing them through.
function clean(x,max=120){
 if(typeof x!=='string'||hasObviousSensitiveContent(x)||/https?:\/\/|\b(?:\d[ -]?){13,19}\b|[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(x))return '';
 return x.trim().replace(/\s+/g,' ').slice(0,max);
}
function ingredients(record){
 if(!plain(record.recipe)||!Array.isArray(record.recipe.ingredients))return '';
 const safe=[...new Set(record.recipe.ingredients.filter(plain).map(i=>clean(i.name,80)).filter(Boolean))];
 return safe.length?safe.slice(0,8).join(', ')+(safe.length>8?' (additional ingredients omitted)':''):'';
}
function dateAt(key,offset){return new Date(Date.parse(key+'T00:00:00Z')+offset*86400000).toISOString().slice(0,10);}
function typeOf(record,slot){return clean(record.mealType,50)||(/^[0-3]$/.test(slot)?LEGACY[Number(slot)]:'Type not specified');}
function typedEntries(entries){
 const out=[];
 for(const [key,record] of Object.entries(entries)){
  const [date,slot,...extra]=key.split('|');
  if(extra.length||typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date+'T00:00:00Z'))||new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date||!SLOT.test(slot)||!plain(record))continue;
  const name=clean(record.name);if(!name)continue;
  out.push({date,slot,name,type:typeOf(record,slot),record});
 }
 return out;
}
function buildMealContext(planner,selection){
 if(!plain(planner))fail('failed-precondition','No synchronized Basecamp planner was found for this account.');
 const {date,end,today,mealTypes,scopes,mode}=selection,groups=[];
 if(scopes.includes('library')){
  const records=Object.values(recordMap(planner,'mealLibrary')).filter(plain);
  const normalized=x=>typeof x==='string'?x.trim().replace(/[’‘]/g,"'").replace(/\s+/g,' ').toLocaleLowerCase('en-US'):'';
  const counts=new Map();for(const r of records){const key=normalized(r.name);counts.set(key,(counts.get(key)||0)+1);}
  const rows=records.map(r=>{const name=clean(r.name);return {name,type:typeOf(r,''),ingredients:ingredients(r),reuse:!!name&&normalized(name)===normalized(r.name)&&counts.get(normalized(r.name))===1};}).filter(r=>r.name);
  // Relevant meal types first, then untyped/other entries; stable ordering, bounded disclosure.
  const rank=r=>mealTypes.includes(r.type)?0:r.type==='Type not specified'?1:2;
  rows.sort((a,b)=>rank(a)-rank(b)||a.name.localeCompare(b.name)||a.type.localeCompare(b.type)||a.ingredients.localeCompare(b.ingredients));
  const unique=[],seen=new Set();
  for(const r of rows){const key=JSON.stringify(r);if(!seen.has(key)){seen.add(key);unique.push(r);}}
  groups.push({category:'Saved meals',rows:unique.length?unique.slice(0,30).map(r=>({label:r.name,value:r.type+(r.ingredients?' · Ingredients: '+r.ingredients:'')+(r.reuse?' · Saved copy available':' · Inspiration only (name not uniquely reusable)'),reuse:r.reuse})):[{label:'Library',value:'No shareable saved meal names found.'}],limitations:['Up to 30 saved meal names, their recorded meal types and up to eight ingredient names per recipe. Selected meal types appear first.','No recipe quantities, instructions, notes, recorded nutrition values or library IDs. Unique marked names may be selected for an exact saved copy. Full recipes and recorded values are reviewed within Basecamp before saving, not sent to AI.']});
 }
 const entries=scopes.includes('history')||scopes.includes('schedule')?typedEntries(recordMap(planner,'mealEntries')):[];
 if(scopes.includes('history')){
  const start=dateAt(today,-13),logged=entries.filter(e=>e.date>=start&&e.date<=today&&e.record.status==='eaten');
  logged.sort((a,b)=>b.date.localeCompare(a.date)||a.type.localeCompare(b.type)||a.name.localeCompare(b.name)||a.slot.localeCompare(b.slot));
  groups.push({category:'Recent logged meals',rows:logged.length?logged.slice(0,24).map(e=>({label:e.date+' · '+e.type,value:e.name})):[{label:'Recent meals',value:'No shareable logged meal names in the last 14 days.'}],limitations:['Up to 24 meals marked eaten in the last 14 days, including today.','Names and meal types only, not calorie or macro totals, portions, goals, or medical information. Missing records do not imply skipped meals or inadequate intake.']});
 }
 if(scopes.includes('schedule')){
  const day=entries.filter(e=>(end?e.date>=date&&e.date<=end:e.date===date)&&(e.record.status==='eaten'||e.record.status==='planned'||e.record.status===undefined||e.record.status===null));
  const rank=e=>mealTypes.includes(e.type)?0:1;
  day.sort((a,b)=>(end?a.date.localeCompare(b.date):0)||rank(a)-rank(b)||a.type.localeCompare(b.type)||a.name.localeCompare(b.name)||a.slot.localeCompare(b.slot));
  groups.push({category:end?'Meals on selected dates':'Meals on selected date',rows:day.length?day.slice(0,end?60:16).map(e=>({label:end?e.date+' · '+e.type:e.type,value:e.name+' · '+(e.record.status==='eaten'?'logged':'planned')})):[{label:end?date+' – '+end:date,value:end?'No shareable saved meals in the selected range.':'No shareable saved meals on this date.'}],limitations:[(end?'Up to 60 names and meal statuses in the selected date range.':'Up to 16 names and meal statuses on the selected date.')+' Logged, prepared and ambiguous meals remain protected. Replacements require a separate confirmation.','Planned is not proof of consumption. No notes, recipe quantities, nutrition values, or identifiers.']});
 }
 return {schema:'basecamp-meal-context-v1',date,today,mealTypes,...(end?{end}:{}),...(mode?{mode}:{}),groups};
}
const digest=context=>createHash('sha256').update(JSON.stringify(context),'utf8').digest('hex');
function verifyMealContext(context,expected){if(digest(context)!==expected)fail('failed-precondition',STALE);return context;}
module.exports={CONSENT,STALE,SCOPES,validateScopes,authorizeMealContextPreview,fieldsFor,buildMealContext,digest,verifyMealContext};
