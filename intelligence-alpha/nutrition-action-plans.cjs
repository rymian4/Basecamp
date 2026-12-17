'use strict';
// Native dated-meal actions. No nutrition estimates or provider calls.
const {GuardError}=require('./alpha-guard.cjs');
const {hasObviousSensitiveContent}=require('./conversation-provider.cjs');
const {menuNutrition,needsMenuDetails,matchesReference}=require('./menu-nutrition.cjs');
const COMMAND_FIELDS={
 log_meal:['type','target','date','today'],
 unlog_meal:['type','target','date','today'],
 remove_planned_meal:['type','target','date','today'],
 swap_planned_meal:['type','target','replacement','date','today'],
 schedule_library_meal:['type','replacement','mealType','date','today'],
 log_described_meal:['type','name','mealType','date','today','nutrition','saveToLibrary','keepPlanned'],
 plan_meals:['type','date','today','meals'],
 replace_planned_meals:['type','date','today','meals'],
 plan_weekly_meals:['type','date','end','today','mode','days']
};
const MEAL_TYPES=['Pre-workout','Post-workout','Breakfast','Morning snack','Lunch','Afternoon snack','Dinner','Dessert','Evening snack','Protein shake','Drink','Other'];
const DAILY_TYPES=['Breakfast','Morning snack','Lunch','Afternoon snack','Dinner','Evening snack'];
const GROCERY_CATEGORIES=['Produce','Meat & seafood','Dairy & eggs','Bread & grains','Canned & frozen','Pantry & condiments','Beverages','Other'];
const LEGACY=['Breakfast','Lunch','Afternoon snack','Dinner'];
const MACROS=[['calories','kcal',20000],['protein','g protein',2000],['carbs','g carbs',2000],['fat','g fat',2000]];
const SLOT=/^(?:[0-3]|extra-[a-f0-9-]{36})$/;
const DAY_MS=86400000;
function fail(code,message){throw new GuardError(code,message);}
function plain(x){return !!x&&typeof x==='object'&&!Array.isArray(x)&&[Object.prototype,null].includes(Object.getPrototypeOf(x));}
const norm=x=>typeof x==='string'?x.trim().replace(/[’‘]/g,"'").replace(/\s+/g,' ').toLocaleLowerCase('en-US'):'';
const brandSpelling=x=>x.replace(/\bch(?:ick|ik)[ -]*fil[ -]*a\b/gi,'Chick-fil-A').replace(/\bchipotle\b/gi,'Chipotle').replace(/\bin[ -]+(?:n|and)[ -]+out\b/gi,'In-N-Out').replace(/\bpanda[ -]+express\b/gi,'Panda Express').replace(/\bshake[ -]+shack\b/gi,'Shake Shack').replace(/\bpanera\b/gi,'Panera');
const foodNorm=x=>norm(brandSpelling(typeof x==='string'?x:'')).replace(/^(?:a|an|the)\s+/,'');
function polishedMealName(name){
 // Preserve quantities, spelling, custom mixed-case terms, and ingredients; only tidy presentation.
 const words=name.replace(/^(?:a|an|the)\s+/i,'').trim().split(' ');
 return brandSpelling(words.map((w,i)=>i>0&&/^(?:and|or|with|from|at|of|in|on|the|a|an)$/i.test(w)?w.toLowerCase():w.charAt(0).toUpperCase()+w.slice(1)).join(' '));
}
function label(value,max=240){
 if(typeof value!=='string'||!value.trim()||value.length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value)||hasObviousSensitiveContent(value)||/https?:\/\/|\b(?:\d[ -]?){13,19}\b/i.test(value))fail('invalid-argument','Use a short meal or saved-meal name without links, credentials or contact details.');
 return value.trim().replace(/\s+/g,' ');
}
const canonicalType=x=>MEAL_TYPES.find(t=>norm(t)===norm(x));
function mealType(rec,slot){return typeof rec.mealType==='string'&&rec.mealType.trim()&&rec.mealType.trim().length<=60?rec.mealType.trim():LEGACY[Number(slot)]||'Extra meal';}
function exact(x,keys){return plain(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));}
const PLAN_ERROR='The meal plan is not valid. Review the meal details and try again.';
function validateMealPlanningSelection(command,now,{validateDate,dateValue}){
 const today=validateDate(command.today,now,'today'),d=dateValue(command.date);
 if(d===null||d<dateValue(today)||d-dateValue(today)>(Object.hasOwn(command,'end')?13:7)*DAY_MS)fail('invalid-argument','Plan meals for today or one of the next seven days.');
 const weekly=Object.hasOwn(command,'end'),end=weekly?dateValue(command.end):null;
 if(weekly&&(end===null||end<=d||end-d>6*DAY_MS||end-dateValue(today)>13*DAY_MS))fail('invalid-argument','Choose two to seven consecutive days within the next 14 days.');
 if(!Array.isArray(command.mealTypes)||!command.mealTypes.length||command.mealTypes.length>DAILY_TYPES.length||command.mealTypes.some(t=>!DAILY_TYPES.includes(t))||new Set(command.mealTypes).size!==command.mealTypes.length)fail('invalid-argument','Choose one or more meal types to plan.');
 if(Object.hasOwn(command,'mode')&&!['fill','replace'].includes(command.mode))fail('invalid-argument','Choose how to save the meal plan.');
 return {date:command.date,today,...(weekly?{end:command.end}:{}),mealTypes:DAILY_TYPES.filter(t=>command.mealTypes.includes(t)),...(Object.hasOwn(command,'mode')?{mode:command.mode}:{})};
}
function planText(value,max){
 if(typeof value!=='string'||!value.trim()||value.length>max||/[|\u0000-\u001f\u007f]/.test(value)||/\b(?:calories?|kcals?|caloric|starvation|purge|fasting|appetite suppress(?:ant|ion)|fat[- ]burning)\b/i.test(value))fail('invalid-argument',PLAN_ERROR);
 return label(value,max);
}
function validatePlannedRecipe(recipe){
 if(!exact(recipe,['servings','portion','ingredients','instructions'])||!Number.isInteger(recipe.servings)||recipe.servings<1||recipe.servings>8||recipe.portion!==1||!Array.isArray(recipe.ingredients)||!recipe.ingredients.length||recipe.ingredients.length>12)fail('invalid-argument',PLAN_ERROR);
 const ingredients=recipe.ingredients.map(item=>{
  if(!exact(item,['name','quantity','unit','category'])||!validNum(item.quantity,.001,10000)||!GROCERY_CATEGORIES.includes(item.category)||typeof item.unit!=='string'||item.unit.length>20||/[|\u0000-\u001f\u007f]/.test(item.unit)||item.unit.trim()&&!/^[a-zA-Z .]+$/.test(item.unit))fail('invalid-argument',PLAN_ERROR);
  return {name:planText(item.name,100),quantity:item.quantity,unit:item.unit.trim(),category:item.category};
 });
 return {servings:recipe.servings,portion:1,ingredients,instructions:planText(recipe.instructions,900)};
}
function validateDailyPlan(command,now,helpers){
 if(!Array.isArray(command.meals)||!command.meals.length||command.meals.length>DAILY_TYPES.length||command.meals.some(m=>!exact(m,['mealType','name','recipe'])&&!exact(m,['mealType','savedMeal'])))fail('invalid-argument',PLAN_ERROR);
 const choice=validateMealPlanningSelection({...command,mealTypes:command.meals.map(m=>m.mealType)},now,helpers);
 const meals=choice.mealTypes.map(type=>{const m=command.meals.find(x=>x.mealType===type);return Object.hasOwn(m,'savedMeal')?{mealType:type,savedMeal:label(m.savedMeal,120)}:{mealType:type,name:planText(m.name,120),recipe:validatePlannedRecipe(m.recipe)};});
 return {type:command.type,date:choice.date,today:choice.today,meals};
}
function validateWeeklyPlan(command,now,helpers){
 if(!Array.isArray(command.days)||command.days.length<2||command.days.length>7||!['fill','replace'].includes(command.mode)||command.days.some(d=>!exact(d,['date','meals'])||!Array.isArray(d.meals)))fail('invalid-argument',PLAN_ERROR);
 const choice=validateMealPlanningSelection({...command,mealTypes:command.days[0].meals.map(m=>m?.mealType)},now,helpers);
 const length=(helpers.dateValue(choice.end)-helpers.dateValue(choice.date))/DAY_MS+1;
 if(length!==command.days.length)fail('invalid-argument',PLAN_ERROR);
 const days=command.days.map((d,i)=>{
  const date=new Date(helpers.dateValue(choice.date)+i*DAY_MS).toISOString().slice(0,10);
  if(d.date!==date)fail('invalid-argument',PLAN_ERROR);
  // Validate each daily recipe directly against the same closed native schema.
  if(d.meals.length!==choice.mealTypes.length||d.meals.some(m=>!exact(m,['mealType','name','recipe'])&&!exact(m,['mealType','savedMeal']))||new Set(d.meals.map(m=>m.mealType)).size!==d.meals.length||d.meals.some(m=>!choice.mealTypes.includes(m.mealType)))fail('invalid-argument',PLAN_ERROR);
  const meals=choice.mealTypes.map(type=>{const m=d.meals.find(x=>x.mealType===type);return Object.hasOwn(m,'savedMeal')?{mealType:type,savedMeal:label(m.savedMeal,120)}:{mealType:type,name:planText(m.name,120),recipe:validatePlannedRecipe(m.recipe)};});
  return {date,meals};
 });
 return {type:command.type,date:choice.date,end:choice.end,today:choice.today,mode:choice.mode,days};
}
function validateCommand(command,now,{validateDate,dateValue}){
 if(command.type==='plan_weekly_meals')return validateWeeklyPlan(command,now,{validateDate,dateValue});
 if(['plan_meals','replace_planned_meals'].includes(command.type))return validateDailyPlan(command,now,{validateDate,dateValue});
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
function fieldsFor(command){
 if(command.type==='plan_weekly_meals')return ['data.mealEntries',...(command.days.some(d=>d.meals.some(m=>Object.hasOwn(m,'savedMeal')))?['data.mealLibrary']:[]),...(command.mode==='replace'?['data.prepMealChecks']:[])];
 if(['plan_meals','replace_planned_meals'].includes(command.type))return ['data.mealEntries',...(command.meals.some(m=>Object.hasOwn(m,'savedMeal'))?['data.mealLibrary']:[]),...(command.type==='replace_planned_meals'?['data.prepMealChecks']:[])];
 return ['swap_planned_meal','schedule_library_meal','log_described_meal'].includes(command.type)?['data.mealEntries','data.mealLibrary']:['data.mealEntries'];}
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
// Suggestions only. The user must choose a named saved meal, then get a fresh
// exact-match review before any stored nutrition/recipe can be reused.
function mealTokens(value){
 return new Set(foodNorm(value).replace(/[’']/g,'').replace(/\bfry\b/g,'fries')
  .replace(/\bchik[ -]*fil[ -]*a\b|\bchick[ -]*fil[ -]*a\b/g,'chickfila')
  .split(/[^a-z0-9]+/).filter(x=>x&&!['a','an','the','with','and','from','of','my','for','at','one'].includes(x)));
}
function suggestions(name,sameType,library){
 const input=mealTokens(name),found=new Map();
 if(input.size<2)return [];
 const plannedByName=new Map(),libraryByName=new Map();
 for(const e of sameType){const key=foodNorm(e.record.name);if(!plannedByName.has(key))plannedByName.set(key,[]);plannedByName.get(key).push(e);}
 for(const r of Object.values(library)){if(!plain(r))continue;const key=foodNorm(r.name);if(!libraryByName.has(key))libraryByName.set(key,[]);libraryByName.get(key).push(r);}
 function add(rec,kind){
  let n;try{n=label(rec.name);}catch{return;}
  const key=foodNorm(n),tokens=mealTokens(n),overlap=[...tokens].filter(t=>input.has(t)).length;
  const score=overlap/(input.size+tokens.size-overlap);
  if(overlap<2||score<.5)return;
  const row={kind,name:n,nutrition:summarizeNutrition(rec)[0].value,score};
  if(!found.has(key)||kind==='planned')found.set(key,row);
 }
 for(const group of plannedByName.values())if(group.length===1&&status(group[0].record)==='planned')add(group[0].record,'planned');
 for(const [key,group] of libraryByName)if(group.length===1&&!plannedByName.has(key))add(group[0],'saved');
 return [...found.values()].sort((a,b)=>b.score-a.score||Number(b.kind==='planned')-Number(a.kind==='planned')||a.name.localeCompare(b.name)).slice(0,3).map(({score,...record})=>record);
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
  else base={name:polishedMealName(command.name),notes:'',mealType:command.mealType,status:'eaten'};
  writeMode=replace?'replace planned meal and log as eaten':'add and log as eaten';
 }
 const result=withNutrition(base,command.nutrition);
 const key=target?target.key:date+'|extra-'+reviewId;
 if(!target&&Object.hasOwn(entries,key))fail('already-exists','This meal was already added.');
 const resolution=matched?'planned':matches.length===1?'saved':matches.length>1?'ambiguous':'new';
 const candidates=resolution==='new'?suggestions(command.name,sameType,library):[];
 const reference=resolution==='new'?menuNutrition(command.name):null;
 const mealResolution={kind:resolution,matches:candidates,needsDetails:resolution==='new'&&needsMenuDetails(command.name),
  canEstimate:resolution==='new'&&!command.nutrition,
  ...(reference?{reference}: {})};
 const rows=[];
 if(replace)rows.push({label:'Replace planned',value:label(replace.record.name,500)});
 if(!target&&planned.length)rows.push({label:'Existing plan',value:planned.length+' other planned meal'+(planned.length===1?' stays':'s stay')+' unchanged.'});
 if(matched)rows.push({label:'Existing meal',value:'This matches a planned meal; it will be logged rather than duplicated.'});
 rows.push(...summarizeNutrition(result));
 if(command.nutrition)rows.push({label:'Nutrition values',value:matchesReference(command.nutrition,reference)?reference.reference.name+' published US menu reference (standard portions, listed items only; actual portions may vary; checked '+reference.reference.checkedAt+').':command.nutrition.source==='estimated'?'AI estimate; not a verified restaurant label. '+(mealResolution.needsDetails?'Approximate standard portions of named foods only; unspecified ingredients may change totals. ':'')+'Blank fields stay unknown.':'User-provided; blank fields stay unknown.'});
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
 return {summary:{type:command.type,title:label(result.name,500),list:'Nutrition',detail:date+' · '+command.mealType+' · '+writeMode,rows,mealResolution},writes,
  target:target?{key:target.key,hash:hash(target.record)}:null,
  source:sourceRecord||null,matchingLibrary:matches.map(([id,record])=>({id,hash:hash(record)})).sort((a,b)=>a.id.localeCompare(b.id)),
  sameType: sameType.map(e=>({key:e.key,status:status(e.record),name:foodNorm(e.record.name)})).sort((a,b)=>a.key.localeCompare(b.key))};
}
function dailyPlan(planner,command,reviewId,{hash,recordMap},allowEmpty=false){
 const entries=recordMap(planner,'mealEntries'),date=command.date,dated=dateEntries(entries,date),replace=command.type==='replace_planned_meals';
 const checks=replace?recordMap(planner,'prepMealChecks'):{};
 // Fail closed on an unrecognized native dated record, rather than double-book it.
 if(Object.keys(entries).filter(k=>k.startsWith(date+'|')).length!==dated.length)fail('failed-precondition','Some dated meal records are unsupported. Review them in Nutrition first.');
 const writes=[],meals=[],sources=[];
 for(const meal of command.meals){
  const existing=dated.filter(e=>norm(e.type)===norm(meal.mealType)),outcomes=existing.map(e=>status(e.record));
  let keepReason='';
  if(!replace&&existing.length)keepReason=outcomes.includes('eaten')?'Existing logged or planned meals kept':'Existing planned meal kept';
  if(replace){
   if(!existing.length)keepReason='No planned meal to replace';
   else if(existing.length!==1)keepReason='Multiple meals in this slot; kept';
   else if(outcomes.includes('eaten'))keepReason='Logged meal kept';
   else if(Object.hasOwn(checks,existing[0].key))keepReason='Prepared or prep-marked meal kept';
  }
  if(keepReason){
   meals.push({mealType:meal.mealType,kind:'keep',name:existing.length?existing.map(e=>label(e.record.name,500)).join('; ').slice(0,500):'No meal',recipe:null,detail:keepReason});
   continue;
  }
  let record,source='generated';
  if(Object.hasOwn(meal,'savedMeal')){
   const [id,saved]=findSavedMeal(recordMap(planner,'mealLibrary'),meal.savedMeal);
   record=copySavedMeal(saved,meal.mealType).record;source='library';sources.push({id,hash:hash(saved)});
  }else record={name:meal.name,mealType:meal.mealType,status:'planned',notes:'',recipe:meal.recipe};
  // Keep the native slot, status, and order when replacing. New slots use deterministic review-bound IDs.
  const h=hash([reviewId,meal.mealType]),slot='extra-'+h.slice(0,8)+'-'+h.slice(8,12)+'-4'+h.slice(13,16)+'-8'+h.slice(17,20)+'-'+h.slice(20,32),key=replace?existing[0].key:date+'|'+slot;
  if(!replace&&Object.hasOwn(entries,key))fail('already-exists','This meal was already added.');
  if(replace&&hash(record)===hash(existing[0].record)){
   meals.push({mealType:meal.mealType,kind:'keep',name:label(existing[0].record.name,500),recipe:null,detail:'Already matches this meal'});continue;
  }
  writes.push({path:['data','mealEntries',key],operation:'value',value:record});
  meals.push({mealType:meal.mealType,kind:replace?'replace':'add',name:label(record.name,500),recipe:record.recipe||null,source,detail:replace?'Replace unlogged planned meal':'Add as planned',...(replace?{previous:label(existing[0].record.name,500)}:{}),...(source==='library'?{nutrition:summarizeNutrition(record),notes:record.notes}:{})});
 }
 if(!writes.length&&!allowEmpty)fail('already-exists',replace?'No selected meal can be replaced. Logged, prepared, multiple, missing or unchanged meals stay as they are.':'All selected meal types already have meals. Choose a different date or edit them in Nutrition.');
 return {summary:{type:command.type,title:replace?'Meal replacements':'Meal plan',list:'Nutrition',detail:date+' · '+writes.length+(replace?' replacement':' new meal')+(writes.length===1?'':'s'),rows:[{label:'Existing meals',value:replace?'Only selected single unlogged, unprepared meals may be replaced; all others stay unchanged.':'All existing planned, prepared and logged meals stay unchanged.'},{label:'Nutrition values',value:'Saved meals copy recorded values, if available; new recipes have no estimates. Review ingredients and preparation, including allergens, before cooking.'}],meals},writes,sources,
  dated:dated.map(e=>({key:e.key,hash:hash(e.record)})).sort((a,b)=>a.key.localeCompare(b.key))};
}
function weeklyPlan(planner,command,reviewId,helpers){
 const replace=command.mode==='replace',plans=command.days.map(d=>dailyPlan(planner,{type:replace?'replace_planned_meals':'plan_meals',date:d.date,today:command.today,meals:d.meals},reviewId,helpers,true));
 const writes=plans.flatMap(p=>p.writes),days=plans.map((p,i)=>({date:command.days[i].date,meals:p.summary.meals}));
 if(!writes.length)fail('already-exists','No selected weekly meal slots can be changed. Existing or protected meals remain unchanged.');
 return {summary:{type:command.type,title:replace?'Weekly meal replacements':'Weekly meal plan',list:'Nutrition',detail:command.date+' – '+command.end+' · '+writes.length+' meal changes',rows:plans[0].summary.rows,days},writes,proof:plans.map(p=>({dated:p.dated,sources:p.sources}))};
}
function buildPlan(planner,command,reviewId,{hash,recordMap}){
 if(command.type==='plan_weekly_meals')return weeklyPlan(planner,command,reviewId,{hash,recordMap});
 if(['plan_meals','replace_planned_meals'].includes(command.type))return dailyPlan(planner,command,reviewId,{hash,recordMap});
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
module.exports={COMMAND_FIELDS,DAILY_TYPES,GROCERY_CATEGORIES,validateMealPlanningSelection,validateCommand,fieldsFor,buildPlan,validateNutritionOverride,descriptionLabel:label,copyRecipe};

