'use strict';
// Native dated-meal actions. No nutrition estimates or provider calls.
const {GuardError}=require('./alpha-guard.cjs');
const {hasObviousSensitiveContent}=require('./conversation-provider.cjs');
const COMMAND_FIELDS={
 log_meal:['type','target','date','today'],
 unlog_meal:['type','target','date','today'],
 remove_planned_meal:['type','target','date','today'],
 swap_planned_meal:['type','target','replacement','date','today'],
 schedule_library_meal:['type','replacement','mealType','date','today'],
 log_described_meal:['type','name','mealType','date','today','nutrition','saveToLibrary','keepPlanned']
};
const MEAL_TYPES=['Pre-workout','Post-workout','Breakfast','Morning snack','Lunch','Afternoon snack','Dinner','Dessert','Evening snack','Protein shake','Drink','Other'];
const LEGACY=['Breakfast','Lunch','Afternoon snack','Dinner'];
const MACROS=[['calories','kcal',20000],['protein','g protein',2000],['carbs','g carbs',2000],['fat','g fat',2000]];
const SLOT=/^(?:[0-3]|extra-[a-f0-9-]{36})$/;
const DAY_MS=86400000;
function fail(code,message){throw new GuardError(code,message);}
function plain(x){return !!x&&typeof x==='object'&&!Array.isArray(x)&&[Object.prototype,null].includes(Object.getPrototypeOf(x));}
const norm=x=>typeof x==='string'?x.trim().replace(/[’‘]/g,"'").replace(/\s+/g,' ').toLocaleLowerCase('en-US'):'';
const foodNorm=x=>norm(x).replace(/^(?:a|an|the)\s+/,'');
function label(value,max=240){
 if(typeof value!=='string'||!value.trim()||value.length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value)||hasObviousSensitiveContent(value)||/https?:\/\/|\b(?:\d[ -]?){13,19}\b/i.test(value))fail('invalid-argument','Use a short meal or saved-meal name without links, credentials or contact details.');
 return value.trim().replace(/\s+/g,' ');
}
const canonicalType=x=>MEAL_TYPES.find(t=>norm(t)===norm(x));
function mealType(rec,slot){return typeof rec.mealType==='string'&&rec.mealType.trim()&&rec.mealType.trim().length<=60?rec.mealType.trim():LEGACY[Number(slot)]||'Extra meal';}
function validateCommand(command,now,{validateDate,dateValue}){
 const today=validateDate(command.today,now,'today'),value=dateValue(command.date);
 if(value===null)fail('invalid-argument','Choose a valid meal date.');
 const delta=(value-dateValue(today))/DAY_MS;
 if(delta< -7||delta>7)fail('invalid-argument','Choose a meal date within seven days of today.');
 if(['log_meal','unlog_meal','log_described_meal'].includes(command.type)&&delta>0)fail('invalid-argument','Future meals cannot be logged as eaten.');
 if(command.type==='schedule_library_meal'&&delta<0)fail('invalid-argument','Plan a saved meal for today or a future date.');
 const result={type:command.type,date:command.date,today};
 if(command.type==='log_described_meal'){
  const type=canonicalType(command.mealType);
  if(!type)fail('invalid-argument','Choose a specific meal type, such as Breakfast, Lunch or Afternoon snack.');
  if(typeof command.saveToLibrary!=='boolean'||typeof command.keepPlanned!=='boolean')fail('invalid-argument','Choose how to record this meal.');
  return {...result,name:label(command.name),mealType:type,nutrition:validateNutritionOverride(command.nutrition),saveToLibrary:command.saveToLibrary,keepPlanned:command.keepPlanned};
 }
 if(command.type==='schedule_library_meal'){
  const type=canonicalType(command.mealType);
  if(!type)fail('invalid-argument','Choose a specific meal type, such as Breakfast, Lunch or Afternoon snack.');
  return {...result,replacement:label(command.replacement),mealType:type};
 }
 result.target=label(command.target);
 if(command.type==='swap_planned_meal')result.replacement=label(command.replacement);
 return result;
}
function fieldsFor(command){return ['swap_planned_meal','schedule_library_meal','log_described_meal'].includes(command.type)?['data.mealEntries','data.mealLibrary']:['data.mealEntries'];}
function status(record){
 if(record.status==='eaten')return 'eaten';
 if(record.status==='planned'||record.status===undefined||record.status===null)return 'planned';
 fail('failed-precondition','This meal has an unsupported status. Edit it in Basecamp instead.');
}
function dateEntries(entries,date){
 return Object.entries(entries).filter(([key,record])=>key.startsWith(date+'|')&&SLOT.test(key.slice(date.length+1))&&plain(record)&&typeof record.name==='string'&&!!record.name.trim()).map(([key,record])=>({key,record,slot:key.slice(date.length+1),type:mealType(record,key.slice(date.length+1))}));
}
function matchesTarget(entry,target){
 const wanted=norm(target),type=norm(entry.type),name=norm(entry.record.name);
 return wanted===type||wanted===name||(wanted==='snack'&&['morning snack','afternoon snack','evening snack','snack'].includes(type));
}
function summarizeNutrition(record){
 const values=MACROS.filter(([key,,max])=>typeof record[key]==='number'&&Number.isFinite(record[key])&&record[key]>=0&&record[key]<=max).map(([key,unit])=>String(record[key])+' '+unit);
 const rows=[{label:'Recorded nutrition',value:values.length?values.join(' · ')+(values.length<MACROS.length?' · Other values not recorded':''):'Not recorded'}];
 if(['estimated','label','user-provided'].includes(record.macroSource))rows.push({label:'Nutrition source',value:({estimated:'Estimate',label:'Label', 'user-provided':'User-provided'})[record.macroSource]});
 const recipe=record.recipe;
 if(plain(recipe)&&validNum(recipe.portion,.01,1000)&&validNum(recipe.servings,.01,1000))rows.push({label:'Saved portion',value:recipe.portion+' of '+recipe.servings+' servings'});
 return rows;
}
function validNum(n,min,max){return typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max;}
function validText(s,max,required=false){return typeof s==='string'&&s.length<=max&&(!required||!!s.trim())&&!/[|\r\n]/.test(s);}
function copyRecipe(recipe){
 if(!plain(recipe)||Object.keys(recipe).some(k=>!['servings','portion','ingredients','instructions'].includes(k))||!validNum(recipe.servings,.01,1000)||!validNum(recipe.portion,.01,1000)||!Array.isArray(recipe.ingredients)||recipe.ingredients.length>60||typeof recipe.instructions!=='string'||recipe.instructions.length>4000)fail('failed-precondition','The saved meal recipe is unsupported. Use the Basecamp meal editor.');
 const ingredients=recipe.ingredients.map(item=>{
  if(!plain(item)||Object.keys(item).some(k=>!['name','quantity','unit','category'].includes(k))||!validText(item.name,120,true)||!validNum(item.quantity,.000001,1000000)||!validText(item.unit,30)||!validText(item.category,60,true))fail('failed-precondition','The saved meal recipe is unsupported. Use the Basecamp meal editor.');
  return {name:item.name.trim(),quantity:item.quantity,unit:item.unit.trim(),category:item.category.trim()};
 });
 return {servings:recipe.servings,portion:recipe.portion,ingredients,instructions:recipe.instructions.trim()};
}
function copySavedMeal(source,type){
 const name=label(source.name,500);
 if(source.notes!==undefined&&(typeof source.notes!=='string'||source.notes.length>1000))fail('failed-precondition','The saved meal details are unsupported. Use the Basecamp meal editor.');
 // Preserve the user's stored name (including line breaks), original notes and
 // valid native recipe/portion/nutrition fields. Do not copy arbitrary fields
 // or the library record's meal type/status into a different destination.
 const record={name:source.name.trim(),notes:source.notes||'',mealType:type,status:'planned'};
 for(const [key,,max] of MACROS){
  if(source[key]===undefined||source[key]===null)continue;
  if(!validNum(source[key],0,max))fail('failed-precondition','The saved meal nutrition is unsupported. Use the Basecamp meal editor.');
  record[key]=source[key];
 }
 if(source.macroSource!==undefined&&source.macroSource!==null){
  if(!['estimated','label','user-provided'].includes(source.macroSource))fail('failed-precondition','The saved meal nutrition source is unsupported. Use the Basecamp meal editor.');
  record.macroSource=source.macroSource;
 }
 if(source.recipe!==undefined&&source.recipe!==null)record.recipe=copyRecipe(source.recipe);
 return {name,record};
}
function findSavedMeal(library,replacement){
 const matches=Object.entries(library).filter(([,item])=>plain(item)&&norm(item.name)===norm(replacement));
 if(matches.length!==1)fail('failed-precondition',matches.length?'More than one saved meal has that name. Choose a unique meal in Basecamp.':'No saved meal matches that exact name. Choose one from your meal library.');
 return matches[0];
}
function validateNutritionOverride(value){
 if(value===null)return null;
 if(!plain(value)||!['estimated','user-provided'].includes(value.source)||Object.keys(value).some(k=>k!=='source'&&!MACROS.some(([key])=>key===k)))fail('invalid-argument','Enter valid nutrition values or leave them blank.');
 const result={source:value.source};
 for(const [key,,max] of MACROS){
  if(!Object.hasOwn(value,key))continue;
  if(!validNum(value[key],0,max))fail('invalid-argument','Enter valid nutrition values or leave them blank.');
  result[key]=value[key];
 }
 if(Object.keys(result).length<2)fail('invalid-argument','Enter valid nutrition values or leave them blank.');
 return result;
}
function withNutrition(record,nutrition){
 if(!nutrition)return record;
 const result={...record};
 for(const [key] of MACROS)delete result[key];
 delete result.macroSource;
 for(const [key] of MACROS)if(Object.hasOwn(nutrition,key))result[key]=nutrition[key];
 result.macroSource=nutrition.source;
 return result;
}
function describedMealPlan(planner,command,reviewId,{hash,recordMap}){
 const entries=recordMap(planner,'mealEntries'),library=recordMap(planner,'mealLibrary'),date=command.date;
 const sameType=dateEntries(entries,date).filter(e=>norm(e.type)===norm(command.mealType));
 const sameFood=sameType.filter(e=>foodNorm(e.record.name)===foodNorm(command.name));
 if(sameFood.some(e=>status(e.record)==='eaten'))fail('already-exists','That meal is already logged as eaten for this meal type and date.');
 if(sameFood.length>1)fail('failed-precondition','Multiple matching planned meals exist. Choose one in the meal editor.');
 const matched=sameFood.length===1?sameFood[0]:null;
 const matches=Object.entries(library).filter(([,r])=>plain(r)&&foodNorm(r.name)===foodNorm(command.name));
 const planned=sameType.filter(e=>status(e.record)==='planned');
 const eaten=sameType.filter(e=>status(e.record)==='eaten');
 const replace=!matched&&!command.keepPlanned&&planned.length===1&&eaten.length===0?planned[0]:null;
 const target=matched||replace;
 let sourceRecord,base,writeMode;
 if(matched){
  base={...matched.record,status:'eaten'};
  if(!command.nutrition&&MACROS.some(([key,,max])=>base[key]!==undefined&&base[key]!==null&&!validNum(base[key],0,max)))fail('failed-precondition','The recorded meal nutrition is unsupported. Use the Basecamp meal editor.');
  writeMode='log existing planned meal';
 }else{
  if(matches.length===1){const [id,source]=matches[0];const saved=copySavedMeal(source,command.mealType);base={...saved.record,status:'eaten'};sourceRecord={id,hash:hash(source)};}
  else base={name:command.name,notes:'',mealType:command.mealType,status:'eaten'};
  writeMode=replace?'replace planned meal and log as eaten':'add and log as eaten';
 }
 const result=withNutrition(base,command.nutrition);
 const key=target?target.key:date+'|extra-'+reviewId;
 if(!target&&Object.hasOwn(entries,key))fail('already-exists','This meal was already added.');
 const rows=[];
 if(replace)rows.push({label:'Replace planned',value:label(replace.record.name,500)});
 if(!target&&planned.length)rows.push({label:'Existing plan',value:planned.length+' other planned meal'+(planned.length===1?' stays':'s stay')+' unchanged.'});
 if(matched)rows.push({label:'Existing meal',value:'This matches a planned meal; it will be logged rather than duplicated.'});
 rows.push(...summarizeNutrition(result));
 if(command.nutrition)rows.push({label:'Nutrition values',value:command.nutrition.source==='estimated'?'AI estimate; not a verified restaurant label. Blank fields stay unknown.':'User-provided; blank fields stay unknown.'});
 else if(sourceRecord)rows.push({label:'Source',value:'Exact saved library match; its recorded nutrition is copied.'});
 else if(!matched&&matches.length>1)rows.push({label:'Source',value:'Multiple saved meals match. No library nutrition is copied.'});
 const writes=matched&&!command.nutrition?[{path:['data','mealEntries',key,'status'],operation:'value',value:'eaten'}]:[{path:['data','mealEntries',key],operation:'value',value:result}];
 if(command.saveToLibrary){
  if(matches.length)rows.push({label:'Meal library',value:'A matching saved meal exists; library unchanged.'});
  else{
   if(Object.hasOwn(library,reviewId))fail('already-exists','This meal was already saved.');
   // Copy native, validated saved-meal fields only; never save eaten status.
   const {record}=copySavedMeal(result,command.mealType),{status:removed,...libraryRecord}=record;
   writes.push({path:['data','mealLibrary',reviewId],operation:'value',value:libraryRecord});rows.push({label:'Meal library',value:'Save a reusable copy in your library.'});
  }
 }
 return {summary:{type:command.type,title:label(result.name,500),list:'Nutrition',detail:date+' · '+command.mealType+' · '+writeMode,rows},writes,
  target:target?{key:target.key,hash:hash(target.record)}:null,
  source:sourceRecord||null,matchingLibrary:matches.map(([id,record])=>({id,hash:hash(record)})).sort((a,b)=>a.id.localeCompare(b.id)),
  sameType: sameType.map(e=>({key:e.key,status:status(e.record),name:foodNorm(e.record.name)})).sort((a,b)=>a.key.localeCompare(b.key))};
}
function buildPlan(planner,command,reviewId,{hash,recordMap}){
 if(command.type==='log_described_meal')return describedMealPlan(planner,command,reviewId,{hash,recordMap});
 const entries=recordMap(planner,'mealEntries'),dated=dateEntries(entries,command.date),date=command.date;
 if(command.type==='schedule_library_meal'){
  if(dated.some(e=>norm(e.type)===norm(command.mealType)))fail('already-exists','A meal of that type already exists on this date. Swap the planned meal or use the Basecamp editor.');
  const library=recordMap(planner,'mealLibrary'),[id,source]=findSavedMeal(library,command.replacement),{name,record}=copySavedMeal(source,command.mealType);
  const key=date+'|extra-'+reviewId;if(Object.hasOwn(entries,key))fail('already-exists','This meal was already added.');
  return {summary:{type:command.type,title:name,list:'Nutrition',detail:date+' · '+command.mealType+' · plan saved meal',rows:summarizeNutrition(record)},writes:[{path:['data','mealEntries',key],operation:'value',value:record}],source:{id,hash:hash(source)}};
 }
 const candidates=dated.filter(entry=>matchesTarget(entry,command.target));
 if(candidates.length!==1)fail('failed-precondition',candidates.length?'Multiple meals match that type or name. Specify the exact meal name.':'No dated meal matches that type or exact name. Check your meal plan.');
 const {key,record,type}=candidates[0],current=status(record),title=label(record.name,500),slotType=label(type,60),target={key,hash:hash(record)};
 if(command.type==='log_meal'){
  if(current==='eaten')fail('already-exists','That meal is already logged as eaten.');
  if(MACROS.some(([key,,max])=>record[key]!==undefined&&record[key]!==null&&!validNum(record[key],0,max)))fail('failed-precondition','The recorded meal nutrition is unsupported. Use the Basecamp meal editor.');
  return {summary:{type:command.type,title,list:'Nutrition',detail:date+' · '+slotType+' · log as eaten',rows:summarizeNutrition(record)},writes:[{path:['data','mealEntries',key,'status'],operation:'value',value:'eaten'}],target};
 }
 if(command.type==='unlog_meal'){
  if(current==='planned')fail('already-exists','That meal is already marked planned.');
  return {summary:{type:command.type,title,list:'Nutrition',detail:date+' · '+slotType+' · change Eaten to Planned',rows:[{label:'Meal details',value:'Kept; only its eaten status changes.'}]},writes:[{path:['data','mealEntries',key,'status'],operation:'value',value:'planned'}],target};
 }
 if(current==='eaten')fail('failed-precondition','This meal is already logged as eaten. Logged meals cannot be removed or swapped here.');
 if(command.type==='remove_planned_meal'){
  return {summary:{type:command.type,title,list:'Nutrition',detail:date+' · '+slotType+' · remove planned meal',rows:[{label:'Change',value:'Remove only this unlogged meal. Other meals and logged records stay.'}]},writes:[{path:['data','mealEntries',key],operation:'delete'}],target};
 }
 const library=recordMap(planner,'mealLibrary'),[id,source]=findSavedMeal(library,command.replacement),replacement=copySavedMeal(source,slotType);
 if(norm(record.name)===norm(source.name)&&hash(record)===hash(replacement.record))fail('already-exists','That saved meal is already planned in this slot.');
 return {summary:{type:command.type,title:replacement.name,list:'Nutrition',detail:date+' · '+slotType+' · replace planned meal',rows:[{label:'Replace',value:title},...summarizeNutrition(replacement.record),{label:'Source',value:'Saved library; recipe and notes are copied if recorded.'}]},writes:[{path:['data','mealEntries',key],operation:'value',value:replacement.record}],target,source:{id,hash:hash(source)}};
}
module.exports={COMMAND_FIELDS,validateCommand,fieldsFor,buildPlan,validateNutritionOverride,descriptionLabel:label};
