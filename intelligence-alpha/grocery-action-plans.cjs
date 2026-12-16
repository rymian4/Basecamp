'use strict';
// Recipe-derived shopping list. No model call, estimates, or pantry assumptions.
const {GuardError}=require('./alpha-guard.cjs');
const {copyRecipe}=require('./nutrition-action-plans.cjs');
const COMMAND_FIELDS={plan_groceries:['type','start','end','today','exclude']};
const DAY=86400000,MAX_ITEMS=120,MAX_MEALS=100;
const norm=x=>typeof x==='string'?x.trim().replace(/\s+/g,' ').toLowerCase():'';
const plain=x=>!!x&&typeof x==='object'&&!Array.isArray(x)&&[Object.prototype,null].includes(Object.getPrototypeOf(x));
const fail=(code,message)=>{throw new GuardError(code,message);};
function validateCommand(c,now,{validateDate,dateValue,cleanLabel}){
 const today=validateDate(c.today,now,'today'),start=dateValue(c.start),end=dateValue(c.end),base=dateValue(today);
 if(start===null||end===null||start<base||end<start||end-base>13*DAY)fail('invalid-argument','Choose a grocery date range within the next 14 days, including today.');
 if(!Array.isArray(c.exclude)||c.exclude.length>MAX_ITEMS)fail('invalid-argument','Select valid grocery items to exclude.');
 const exclude=c.exclude.map(x=>norm(cleanLabel(x))).sort();
 if(new Set(exclude).size!==exclude.length)fail('invalid-argument','Select valid grocery items to exclude.');
 return {type:c.type,start:c.start,end:c.end,today,exclude};
}
function fieldsFor(){return ['data.mealEntries','data.prepMealChecks','data.groceries'];}
// The native meal-prep signature, including only fields that invalidate a prep mark.
function prepSignature(rec){
 const stable=v=>Array.isArray(v)?v.map(stable):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])])):v;
 const s=JSON.stringify(stable([rec.name,rec.notes||'',rec.mealType||'',rec.recipe||null]));
 let a=2166136261,b=5381;for(let i=0;i<s.length;i++){a=Math.imul(a^s.charCodeAt(i),16777619);b=Math.imul(b,33)^s.charCodeAt(i);}
 return (a>>>0).toString(36)+'-'+(b>>>0).toString(36);
}
// Match native grocery consolidation: convert only known compatible unit families.
const UNIT_TABLE=new Map();
for(const [family,factor,unit,aliases] of [
 ['mass-metric',1,'g','g gram grams'],['mass-metric',1000,'kg','kg kilogram kilograms'],
 ['mass-us',1,'oz','oz ounce ounces'],['mass-us',16,'lb','lb lbs pound pounds'],
 ['volume-metric',1,'ml','ml milliliter milliliters'],['volume-metric',1000,'L','l liter liters'],
 ['volume-spoon',1,'tsp','tsp teaspoon teaspoons'],['volume-spoon',3,'tbsp','tbsp tablespoon tablespoons'],
 ['cup',1,'cup','cup cups'],['piece',1,'piece','piece pieces'],['slice',1,'slice','slice slices'],
 ['scoop',1,'scoop','scoop scoops'],['serving',1,'serving','serving servings']
])for(const alias of aliases.split(' '))UNIT_TABLE.set(alias,[family,factor,unit]);
for(const alias of ['fl oz','fluid ounce','fluid ounces'])UNIT_TABLE.set(alias,['fl-oz',1,'fl oz']);
function unitInfo(raw){const u=norm(raw).replace(/\.$/,'');return UNIT_TABLE.get(u)||['literal:'+u,1,raw.trim()];}
function displayQuantity(units){
 const qty=[...units.values()].map(u=>String(Number((u.quantity/u.factor).toPrecision(8)))+(u.unit?' '+u.unit:'')).join(' + ');
 if(qty.length>100)fail('failed-precondition','Some ingredients have too many incompatible units. Review a shorter date range in Basecamp.');
 return qty;
}
function buildPlan(planner,c,id,{hash,recordMap,cleanLabel}){
 const entries=recordMap(planner,'mealEntries'),checks=recordMap(planner,'prepMealChecks'),list=planner.groceries;
 if(!Array.isArray(list)||list.length>1500||list.some(r=>!plain(r)||typeof r.name!=='string'||typeof r.id!=='string'||!r.id||r.id.length>100||typeof r.checked!=='boolean')||new Set(list.map(r=>r.id)).size!==list.length)fail('failed-precondition','The grocery list is unavailable or too large. No change was made.');
 const selected=Object.entries(entries).filter(([key])=>/^\d{4}-\d{2}-\d{2}\|(?:[0-3]|extra-[a-f0-9-]{36})$/.test(key)&&key.slice(0,10)>=c.start&&key.slice(0,10)<=c.end).sort(([a],[b])=>a.localeCompare(b));
 if(selected.length>MAX_MEALS)fail('failed-precondition','Too many planned meals. Choose a shorter grocery date range.');
 const groups=new Map(),missing=[],proof=[];let prepared=0,eaten=0,recipes=0;
 for(const [key,rec] of selected){
  if(!plain(rec)||typeof rec.name!=='string'||!rec.name.trim())continue;
  const day=key.slice(0,10),name=rec.name.trim().slice(0,120);
  proof.push([key,hash(rec),checks[key]??null]);
  if(rec.status==='eaten'){eaten++;continue;}
  if(rec.status!=null&&rec.status!=='planned'){missing.push({name,date:day,reason:'Unsupported meal status'});continue;}
  if(checks[key]===prepSignature(rec)){prepared++;continue;}
  let ingredients;
  try{
   const recipe=copyRecipe(rec.recipe);if(!recipe.ingredients.length)throw Error('No ingredients');
   ingredients=recipe.ingredients.map(i=>{
    const n=cleanLabel(i.name),category=cleanLabel(i.category),unit=i.unit.trim(),q=i.quantity*recipe.portion/recipe.servings;
    if(/[\u0000-\u001f\u007f]/.test(unit)||!Number.isFinite(q)||q<=0)throw Error('Invalid quantity');
    return {name:n,category,unit,quantity:q};
   });
  }catch(e){missing.push({name,date:day,reason:'No usable structured recipe'});continue;}
  recipes++;
  for(const i of ingredients){
   const k=norm(i.name),[family,factor,unit]=unitInfo(i.unit);
   if(!groups.has(k))groups.set(k,{name:i.name,category:i.category,units:new Map(),sources:new Set()});
   const g=groups.get(k);
   // A name is unique on the native grocery list; category conflicts are explicit.
   if(norm(g.category)!==norm(i.category))g.category='Other';
   if(!g.units.has(family))g.units.set(family,{quantity:0,factor,unit});
   g.units.get(family).quantity+=i.quantity*factor;g.sources.add(key);
  }
 }
 if(groups.size>MAX_ITEMS)fail('failed-precondition','Too many grocery ingredients. Choose a shorter date range.');
 if(c.exclude.some(x=>!groups.has(x)))fail('failed-precondition','The planned ingredients changed. Review the grocery list again.');
 const groceryRows=[],items=[];
 const order=[...groups.values()].sort((a,b)=>a.category.localeCompare(b.category)||a.name.localeCompare(b.name));
 for(const g of order){
  const matches=list.filter(r=>norm(r.name)===norm(g.name)),qty=displayQuantity(g.units),kind=matches.length?'keep':c.exclude.includes(norm(g.name))?'skip':'add';
  const existing=matches.slice(0,3).map(r=>({qty:typeof r.qty==='string'?r.qty.slice(0,100):'',checked:r.checked}));
  const row={name:g.name,category:g.category,qty,kind,sources:g.sources.size,mixed:g.units.size>1,existing,matchCount:matches.length};
  groceryRows.push(row);
  if(kind==='add'){
   const hex=hash([id,norm(g.name)]).slice(0,32);
   const itemId=hex.slice(0,8)+'-'+hex.slice(8,12)+'-4'+hex.slice(13,16)+'-8'+hex.slice(17,20)+'-'+hex.slice(20,32);
   if(list.some(r=>r.id===itemId))fail('already-exists','An item from this review already exists.');
   items.push({id:itemId,name:g.name,category:g.category,qty,checked:false});
  }
 }
 if(list.length+items.length>1500)fail('failed-precondition','The grocery list is too large. No change was made.');
 return {summary:{type:c.type,title:'Groceries from planned meals',list:'Groceries',detail:c.start+' – '+c.end+' · '+items.length+' new item(s)',groceryRows,missingMeals:missing,coverage:{recipes,prepared,eaten}},writes:items.length?[{path:['data','groceries'],operation:'value',value:[...list,...items]}]:[],proof,listHash:hash(list)};
}
module.exports={COMMAND_FIELDS,validateCommand,fieldsFor,buildPlan,prepSignature};
