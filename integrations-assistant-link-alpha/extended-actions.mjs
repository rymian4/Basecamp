// Alpha 12.7.3 — native, independently consented library/list/habit/check-in operations.
// Never accept a document path, record ID, free-form health note, actuals or account identifier.
import * as z from 'zod/v4';
import {createHash} from 'node:crypto';
import {OAuthError} from './oauth.mjs';
import {normalizeDomain} from './domain-actions.mjs';
import {due} from './planner-read.mjs';
const fail=(code='invalid_action',status=400)=>{throw new OAuthError(code,status)};
const map=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const own=(v,k)=>map(v)&&Object.hasOwn(v,k);
const get=(v,k)=>own(v,k)?v[k]:undefined;
const safeId=k=>typeof k==='string'&&/^[-A-Za-z0-9_]{1,128}$/.test(k)&&!['__proto__','constructor','prototype'].includes(k);
const key=v=>typeof v==='string'?v.trim().replace(/\s+/g,' ').toLowerCase():'';
function clean(v,n=120,empty=false){
 if(typeof v!=='string'||v.length>n||(!empty&&!v.trim())||/[\u0000-\u001f\u007f|]/.test(v)||/https?:\/\/|\b(?:\d[ -]?){13,19}\b|\b(?:password|secret|api[_ -]?key|access[_ -]?token)\s*[:=]/i.test(v))fail();
 return v.trim().replace(/\s+/g,' ')
}
const text=(n=120,empty=false)=>z.string().max(n).refine(v=>{try{clean(v,n,empty);return true}catch{return false}}).transform(v=>clean(v,n,empty));
const title=text(),date=z.string().regex(/^\d{4}-\d{2}-\d{2}$/),maybeDate=z.union([date,z.literal('')]);
const section=z.enum(['Warmup','Activation','MobilityWork','Cardio','Skill','Power','Lift','Accessories','Core','Conditioning','Cooldown','Stretching','Recovery']);
const tracking=z.enum(['completion','reps','weight_reps','duration','weight_duration','distance','distance_duration']),completion=z.enum(['sets','single']);
const exercise=z.strictObject({name:title,block:section,sets:z.number().int().min(1).max(20),reps:text(80),rest:text(80,true),trackingType:tracking,completionMode:completion,superset:text(30,true)});
const workoutCategory=z.enum(['','Full body','Upper body','Lower body','Push','Pull','Arms','Core','Strength','Hypertrophy','Cardio','Conditioning / HIIT','Athletic training','Sport-specific','Mobility','Active recovery','Other']);
const muscles=z.enum(['','Chest','Back','Shoulders','Biceps','Triceps','Quads','Hamstrings','Glutes','Calves','Core','Full body','Cardio','Mobility','Other']);
const equipment=z.enum(['','Dumbbell','Barbell / EZ bar','Kettlebell','Weight plate','Trap bar','Cable','Machine','Smith machine','Landmine','Bench','Pull-up bar','Dip station','Bodyweight','Resistance band','Suspension trainer / TRX','Medicine ball / slam ball','Stability ball','Ab wheel','Plyo box / step','Treadmill','Bike','Rower','Elliptical / Arc trainer','Stair climber','Jump rope','Sled','Battle rope','Foam roller','Other']);
const mealType=z.enum(['Pre-workout','Post-workout','Breakfast','Morning snack','Lunch','Afternoon snack','Dinner','Dessert','Evening snack','Protein shake','Drink','Other']);
const foodCategory=z.enum(['Produce','Meat & seafood','Dairy & eggs','Bread & grains','Canned & frozen','Pantry & condiments','Beverages','Other']);
const macroKeys=['calories','protein','carbs','fat'],macroMax=k=>k==='calories'?20000:2000;
const nutrition=z.strictObject(Object.fromEntries(macroKeys.map(k=>[k,z.number().min(0).max(macroMax(k)).optional()]))).nullable();
const amount=z.number().min(.000001).max(1000000);
const ingredient=z.strictObject({name:title,quantity:amount,unit:text(30,true),category:foodCategory});
const recipe=z.strictObject({servings:z.number().min(.01).max(1000),portion:z.number().min(.01).max(1000),ingredients:z.array(ingredient).min(1).max(30)}).nullable();
const libraryKind=z.enum(['saved','food','recipe']),listType=z.enum(['checklist','shopping','tasks','habits']);
const habitSchedule=z.strictObject({frequency:z.enum(['days','weeks','months','years']),interval:z.number().int().min(1).max(365),days:z.array(z.number().int().min(0).max(6)).max(7)});
const checkinChoices=Object.freeze({energy:['Low','Normal','High'],soreness:['None','Mild','Moderate','High'],mood:['Low','Okay','Good','Great'],sleepQuality:['Poor','Fair','Good','Great']});
const checkinFields=z.strictObject({...Object.fromEntries(Object.entries(checkinChoices).map(([k,v])=>[k,z.enum(v).nullable().optional()])),sleepMinutes:z.number().int().min(0).max(1440).nullable().optional()});
const schema=(type,fields)=>z.strictObject({type:z.literal(type),...fields});
export const extensionOptions=Object.freeze({
 fitnessLibrary:[
  schema('create_workout_template',{name:title,category:workoutCategory,exercises:z.array(exercise).min(1).max(20)}),
  schema('rename_workout_template',{name:title,newName:title}),
  schema('replace_workout_template_exercises',{name:title,exercises:z.array(exercise).min(1).max(20)}),
  schema('set_workout_template_favorite',{name:title,favorite:z.boolean()}),
  schema('create_catalog_exercise',{name:title,block:section,muscle:muscles,equipment,defaultCompletionMode:completion,defaultTrackingType:tracking}),
  schema('edit_catalog_exercise',{name:title,block:section,muscle:muscles,equipment,defaultCompletionMode:completion,defaultTrackingType:tracking}),
  schema('set_catalog_exercise_favorite',{name:title,favorite:z.boolean()})
 ],
 nutritionLibrary:[
  schema('create_saved_meal',{name:title,mealType,recipe,nutrition}),
  schema('create_library_food',{name:title,brand:text(100,true),category:foodCategory,quantity:amount,unit:text(30),nutrition}),
  schema('edit_library_food',{name:title,brand:text(100,true),category:foodCategory,quantity:amount,unit:text(30),nutrition}),
  schema('set_saved_meal_nutrition',{name:title,nutrition}),
  schema('create_library_recipe',{name:title,mealType,servings:z.number().min(.01).max(1000),foods:z.array(z.strictObject({name:title,amount})).min(1).max(20)}),
  schema('rename_nutrition_library_item',{kind:libraryKind,name:title,newName:title}),
  schema('set_nutrition_library_favorite',{kind:libraryKind,name:title,favorite:z.boolean()})
 ],
 customLists:[
  schema('create_custom_list',{name:title,listType}),
  schema('rename_custom_list',{name:title,newName:title}),
  schema('set_custom_list_archived',{name:title,archived:z.boolean()}),
  schema('add_custom_list_item',{list:title,name:title,date:maybeDate,quantity:text(80,true),category:text(60,true)}),
  schema('edit_custom_list_item',{list:title,name:title,newName:title,date:maybeDate,quantity:text(80,true),category:text(60,true)}),
  schema('set_custom_list_item_done',{list:title,name:title,done:z.boolean()}),
  schema('add_custom_list_task',{list:title,title,date,priority:z.enum(['normal','high'])}),
  schema('edit_custom_list_task',{list:title,title,date,newTitle:title,newDate:date,priority:z.enum(['normal','high'])}),
  schema('set_custom_list_task_done',{list:title,title,date,done:z.boolean()})
 ],
 habits:[
  schema('create_habit',{title,startDate:date,list:text(120,true),schedule:habitSchedule}),
  schema('rename_habit',{title,newTitle:title,list:text(120,true)}),
  schema('edit_unstarted_habit_schedule',{title,list:text(120,true),startDate:date,schedule:habitSchedule}),
  schema('set_habit_outcome',{title,list:text(120,true),date,outcome:z.enum(['done','missed','pending'])})
 ],
 checkins:[schema('set_daily_checkin',{date,changes:checkinFields})]
});
const typeDomain=new Map();
for(const [domain,options] of Object.entries(extensionOptions))for(const option of options)typeDomain.set(option.shape.type.value,{domain,option});
export const extensionType=type=>typeDomain.get(type)?.domain;
const dateOK=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const ord=v=>Date.parse(v+'T00:00:00Z')/86400000;
const dateBounds=(v,today,back,ahead)=>{if(!dateOK(v)||ord(v)<ord(today)-back||ord(v)>ord(today)+ahead)fail('invalid_date');return v};
export function normalizeExtension(raw,today){
 const type=get(raw,'type'),spec=typeDomain.get(type);if(!spec)fail();
 const p=spec.option.safeParse(raw);if(!p.success)fail();
 const c=p.data;
 if(c.exercises)c.exercises=normalizeDomain({type:'plan_workout',date:today,mode:'create',title:c.name,exercises:c.exercises},today).exercises;
 if(c.date)dateBounds(c.date,today,['set_daily_checkin','set_habit_outcome','set_custom_list_task_done','edit_custom_list_task'].includes(type)?90:0,['set_daily_checkin','set_habit_outcome','set_custom_list_task_done'].includes(type)?0:90);
 if(c.newDate)dateBounds(c.newDate,today,0,90);
 if(c.startDate){dateBounds(c.startDate,today,0,90);const s=c.schedule;if(new Set(s.days).size!==s.days.length||(s.frequency==='weeks'?!s.days.length:s.days.length!==0))fail();s.days.sort((a,b)=>a-b)}
 if(type==='set_daily_checkin'&&!Object.keys(c.changes).length)fail();
 if(own(c,'nutrition')&&c.nutrition!==null&&!Object.keys(c.nutrition).length)fail();
 return c
}
// JSON strings are Basecamp's real synchronized alphaStorage library leaves.
export const FITNESS_KEYS={workouts:'basecamp-v6-fitness-library-v1',exercises:'basecamp-v6-exercise-catalog-v1'};
const nutritionMap={saved:'mealLibrary',food:'foodLibrary',recipe:'recipeLibrary'};
const libField=k=>'alphaStorage.`'+FITNESS_KEYS[k]+'`';
const recordMap=(data,k)=>{const v=get(data,k);if(v===undefined)return {};if(!map(v))fail('unsupported_planner',409);return v};
function library(data,kind){
 const storage=recordMap(data,'alphaStorage'),v=get(storage,FITNESS_KEYS[kind]);if(v===undefined)return [];
 if(typeof v!=='string'||Buffer.byteLength(v)>600000)fail('unsupported_planner',409);
 let rows;try{rows=JSON.parse(v)}catch{fail('unsupported_planner',409)}
 if(!Array.isArray(rows)||rows.length>1000||rows.some(r=>!map(r)||!key(r.name)||kind==='workouts'&&(!safeId(r.id)||!Array.isArray(r.exercises))))fail('unsupported_planner',409);
 return rows
}
const mapRecords=(data,k)=>Object.entries(recordMap(data,k)).filter(([id,r])=>safeId(id)&&map(r));
const target=(rows,name,readName=r=>r.name)=>{const found=rows.filter(r=>key(readName(r))===key(name));if(found.length!==1)fail(found.length?'ambiguous_record':'record_not_found',409);try{clean(readName(found[0]))}catch{fail('unsupported_planner',409)}return found[0]};
const unique=(rows,name,readName=r=>r.name)=>{if(rows.some(r=>key(readName(r))===key(name)))fail('already_exists',409)};
const encode=v=>v===null?{nullValue:null}:typeof v==='string'?{stringValue:v}:typeof v==='boolean'?{booleanValue:v}:typeof v==='number'?Number.isSafeInteger(v)?{integerValue:String(v)}:{doubleValue:v}:Array.isArray(v)?{arrayValue:{values:v.map(encode)}}:map(v)?{mapValue:{fields:Object.fromEntries(Object.entries(v).map(([k,x])=>[k,encode(x)]))}}:fail();
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const write=(path,v)=>({path:['data',...path],operation:'value',value:encode(v)});
const remove=path=>({path:['data',...path],operation:'delete'});
const stamp=path=>({path:['data',...path],operation:'stamp'});
const plan=(c,today,summary,writes,previous)=>({field:'native',summary:{type:c.type,date:c.date||today,...summary},proof:hash(previous??null),writes});
const textOut=(v,n=120)=>{try{return clean(v,n,true)}catch{return ''}};
const fitnessExerciseView=r=>({name:textOut(r.name),block:section.safeParse(r.block).success?r.block:null,sets:Number.isSafeInteger(r.sets)&&r.sets>=1&&r.sets<=100?r.sets:null,reps:textOut(r.reps,80),rest:textOut(r.rest,80),trackingType:tracking.safeParse(r.trackingType).success?r.trackingType:null,completionMode:completion.safeParse(r.completionMode).success?r.completionMode:null,superset:textOut(r.superset,40)});
const catalogView=r=>({name:textOut(r.name),block:section.safeParse(r.block).success?r.block:null,muscle:muscles.safeParse(r.muscle).success?r.muscle:'',equipment:equipment.safeParse(r.equipment).success?r.equipment:'',defaultCompletionMode:completion.safeParse(r.defaultCompletionMode).success?r.defaultCompletionMode:null,defaultTrackingType:tracking.safeParse(r.defaultTrackingType).success?r.defaultTrackingType:null,favorite:r.favorite===true,custom:r.custom===true});
const workoutView=r=>({name:textOut(r.name),category:textOut(r.category,60),favorite:r.favorite===true,exerciseCount:r.exercises.length,exercises:r.exercises.slice(0,25).map(fitnessExerciseView),truncated:r.exercises.length>25});
const macroView=r=>Object.fromEntries(macroKeys.filter(k=>typeof r[k]==='number'&&Number.isFinite(r[k])&&r[k]>=0&&r[k]<=macroMax(k)).map(k=>[k,r[k]]));
function nutritionView(r,kind){
 const out={name:textOut(r.name),nutrition:macroView(r)};
 if(kind==='food')return {...out,brand:textOut(r.brand,100),category:textOut(r.category,60),quantity:amount.safeParse(r.quantity).success?r.quantity:null,unit:textOut(r.unit,30)};
 const rec=map(r.recipe)?r.recipe:null;
 return {...out,mealType:mealType.safeParse(r.mealType).success?r.mealType:null,...(rec?{recipe:{servings:typeof rec.servings==='number'?rec.servings:null,portion:typeof rec.portion==='number'?rec.portion:null,ingredients:(Array.isArray(rec.ingredients)?rec.ingredients:[]).slice(0,30).flatMap(i=>{const p=ingredient.safeParse(i);return p.success?[p.data]:[]}),truncated:Array.isArray(rec.ingredients)&&rec.ingredients.length>30}}:{})}
}
const listView=r=>({name:textOut(r.name),type:r.type,archived:r.archived===true});
const validLists=data=>mapRecords(data,'customLists').filter(([id,r])=>r.id===id&&listType.safeParse(r.type).success&&key(r.name));
const listFor=(data,name,allowArchived=false)=>{const [id,r]=target(validLists(data),name,x=>x[1].name);if(r.archived&&!allowArchived)fail('archived_list',409);return [id,r]};
const itemView=r=>({name:textOut(r.name),done:r.done===true,date:dateOK(r.date)?r.date:null,quantity:textOut(r.qty,80),category:textOut(r.category,60)});
const scheduleView=r=>({title:textOut(r.title),startDate:dateOK(r.date)?r.date:null,frequency:['days','weeks','months','years'].includes(r.frequency)?r.frequency:null,interval:Number.isSafeInteger(r.interval)&&r.interval>0&&r.interval<=365?r.interval:null,days:Array.isArray(r.days)?r.days.filter(x=>Number.isInteger(x)&&x>=0&&x<=6).slice(0,7):[]});
const habitList=(data,name)=>{
 if(!name||key(name)==='habits')return 'builtin-habits';
 const [id,r]=listFor(data,name);if(r.type!=='habits')fail('invalid_list_type',409);return id
};
const inHabitList=(r,id)=>r.type==='habit'&&(id==='builtin-habits'?['','builtin-habits',undefined].includes(r.listId):r.listId===id);
const validStatus=(d,id,date)=>{const k=id+'|'+date;const done=get(recordMap(d,'todoCompletions'),k),missed=get(recordMap(d,'habitMissed'),k);if(done&&missed){const a=Date.parse(done),b=Date.parse(missed);return Number.isFinite(b)&&(!Number.isFinite(a)||b>a)?'missed':'done'}return done?'done':missed?'missed':'pending'};
const checked=(d,id,date)=>!!get(recordMap(d,'todoCompletions'),id+'|'+date);
const checkinView=r=>{const out={};if(map(r)){for(const [k,choices] of Object.entries(checkinChoices))if(choices.includes(r[k]))out[k]=r[k];if(Number.isInteger(r.sleepMinutes)&&r.sleepMinutes>=0&&r.sleepMinutes<=1440)out.sleepMinutes=r.sleepMinutes}return out};
export function extensionReadFields(domain,date){
 switch(domain){
 case 'fitnessLibrary':return [libField('workouts'),libField('exercises')];
 case 'nutritionLibrary':return ['mealLibrary','foodLibrary','recipeLibrary','nutritionFavorites.saved','nutritionFavorites.food','nutritionFavorites.recipe'];
 case 'customLists':return ['customLists','customListEntries','todoItems','todoCompletions'];
 case 'habits':return ['customLists','todoItems','todoCompletions','habitMissed'];
 case 'checkins':return ['dailyCheckins.`'+date+'`'];
 default:fail()
 }
}
export function extensionRead(data,domain,date,query){
 const match=v=>!query||key(v).includes(key(query));
 if(domain==='fitnessLibrary'){
  const workouts=library(data,'workouts').filter(r=>match(r.name)),exercises=library(data,'exercises').filter(r=>match(r.name));
  return {workouts:workouts.slice(0,12).map(workoutView),exercises:exercises.slice(0,80).map(catalogView),counts:{workouts:workouts.length,exercises:exercises.length},truncated:workouts.length>12||exercises.length>80,coverage:'Saved templates and explicit saved exercise catalog; not derived exercise history.'}
 }
 if(domain==='nutritionLibrary'){
  const result={},counts={};let truncated=false;const favorites=recordMap(data,'nutritionFavorites');
  for(const [kind,field] of Object.entries(nutritionMap)){const rows=mapRecords(data,field).filter(([,r])=>match(r.name));counts[kind]=rows.length;truncated||=rows.length>20;result[kind]=rows.slice(0,20).map(([id,r])=>({...nutritionView(r,kind),favorite:Array.isArray(favorites[kind])&&favorites[kind].includes(id)}))}
  return {...result,counts,truncated,coverage:'Saved recorded nutrition values only; no notes or recipe instructions.'}
 }
 if(domain==='customLists'){
  const lists=validLists(data).filter(([,r])=>match(r.name));return {lists:lists.slice(0,25).map(([id,r])=>{const items=r.type==='habits'?[]:['tasks'].includes(r.type)?mapRecords(data,'todoItems').filter(([,t])=>t.listId===id&&t.type==='task').map(([k,t])=>({name:textOut(t.title),date:dateOK(t.date)?t.date:null,done:dateOK(t.date)&&checked(data,k,t.date),priority:t.priority==='high'?'high':'normal'})):mapRecords(data,'customListEntries').filter(([,t])=>t.listId===id).map(([,t])=>itemView(t));return {...listView(r),items:items.slice(0,30),itemCount:items.length,truncated:items.length>30}}),truncated:lists.length>25,coverage:'One-time custom tasks and simple list items; habit schedules are shared separately.'}
 }
 if(domain==='habits'){
  const lists=new Map(validLists(data).filter(([,r])=>r.type==='habits'&&!r.archived)),rows=mapRecords(data,'todoItems').filter(([,r])=>r.type==='habit'&&match(r.title)&&(['','builtin-habits',undefined].includes(r.listId)||lists.has(r.listId)));
  return {date,habits:rows.slice(0,100).map(([id,r])=>({...scheduleView(r),list:lists.get(r.listId)?.name?textOut(lists.get(r.listId).name):'Habits',due:due(r,date),outcome:validStatus(data,id,date)})),truncated:rows.length>100}
 }
 const record=get(recordMap(data,'dailyCheckins'),date);return {date,checkin:checkinView(record),recorded:Object.keys(checkinView(record)).length>0,coverage:'Self-reported structured values only; private notes omitted.'}
}
export function extensionFields(c){
 const domain=extensionType(c.type);
 if(domain==='fitnessLibrary')return c.type.includes('workout_template')?[libField('workouts')]:[libField('exercises'),libField('workouts')];
 if(domain==='nutritionLibrary'){
  if(c.type==='create_library_recipe')return ['recipeLibrary','foodLibrary'];
  if(['create_saved_meal','set_saved_meal_nutrition'].includes(c.type))return ['mealLibrary'];
  if(['create_library_food','edit_library_food'].includes(c.type))return ['foodLibrary'];
  return [nutritionMap[c.kind],...(c.type==='set_nutrition_library_favorite'?['nutritionFavorites.'+c.kind]:[])]
 }
 if(domain==='customLists')return c.type.includes('custom_list_task')?['customLists','todoItems','todoCompletions']:c.type.includes('custom_list_item')?['customLists','customListEntries']:['customLists'];
 if(domain==='habits')return ['customLists','todoItems',...(['set_habit_outcome','edit_unstarted_habit_schedule'].includes(c.type)?['todoCompletions','habitMissed']:[])];
 return ['dailyCheckins.`'+c.date+'`']
}
function fitnessPlan(d,c,id,today){
 const workouts=c.type.includes('workout_template'),kind=workouts?'workouts':'exercises',rows=library(d,kind),oldJson=JSON.stringify(rows),view=workouts?workoutView:catalogView;
 const create=c.type.startsWith('create_');let previous=null,next,derived=false;
 if(create){
  unique(rows,c.name);
  if(!workouts){const aliases=rows.flatMap(r=>Array.isArray(r.aliases)?r.aliases:[]);if(aliases.some(a=>key(a)===key(c.name)))fail('already_exists',409);const other=library(d,'workouts').flatMap(r=>r.exercises);derived=other.some(e=>key(e?.name)===key(c.name))}
  next=workouts?{id,name:c.name,category:c.category,notes:'',favorite:false,exercises:c.exercises}:{name:c.name,block:c.block,muscle:c.muscle,equipment:c.equipment,notes:'',favorite:false,custom:!derived,aliases:[],defaultCompletionMode:c.defaultCompletionMode,defaultTrackingType:c.defaultTrackingType};
  rows.push(next)
 }else{
  const r=target(rows,c.name);previous=view(r);next={...r};
  if(c.type==='rename_workout_template'){unique(rows.filter(x=>x!==r),c.newName);next.name=c.newName}
  else if(c.type==='replace_workout_template_exercises'){if(r.exercises.length>25||r.exercises.some(e=>!map(e)||Object.keys(e).some(k=>!['name','block','sets','reps','rest','trackingType','completionMode','superset','sectionExplicit'].includes(k))))fail('unsupported_or_protected_record',409);next.exercises=c.exercises}
  else if(c.type==='edit_catalog_exercise')Object.assign(next,{block:c.block,muscle:c.muscle,equipment:c.equipment,defaultCompletionMode:c.defaultCompletionMode,defaultTrackingType:c.defaultTrackingType});
  else next.favorite=c.favorite;
  if(JSON.stringify(next)===JSON.stringify(r))fail('already_exists',409);
  rows[rows.indexOf(r)]=next
 }
 const value=JSON.stringify(rows);if(Buffer.byteLength(value)>600000)fail('library_too_large',409);
 return plan(c,today,{action:create?'Create saved library record':'Update saved library record',list:workouts?'Workout library':'Exercise catalog',previousValue:previous,newValue:view(next)},[write(['alphaStorage',FITNESS_KEYS[kind]],value)],oldJson)
}
const reserved=name=>['groceries','to-dos','todos','to-do','habits','habit'].includes(key(name));
function listPlan(d,c,id,today){
 const listRows=validLists(d),lists=recordMap(d,'customLists');
 if(c.type==='create_custom_list'){
  if(reserved(c.name)||own(lists,id))fail();unique(listRows,c.name,x=>x[1].name);
  const next={id,name:c.name,type:c.listType,icon:'list',color:'slate',view:c.listType==='habits'?'today':'upcoming',archived:false};
  return plan(c,today,{action:'Create custom list',list:c.name,previousValue:null,newValue:listView(next)},[write(['customLists',id],next)],listRows.map(([k,r])=>[k,r.name]))
 }
 if(['rename_custom_list','set_custom_list_archived'].includes(c.type)){
  const [k,r]=listFor(d,c.name,true),field=c.type==='rename_custom_list'?'name':'archived',value=field==='name'?c.newName:c.archived;
  if(field==='name'){if(reserved(value))fail();unique(listRows.filter(x=>x[0]!==k),value,x=>x[1].name)}
  if(r[field]===value||field==='archived'&&!!r.archived===value)fail('already_exists',409);
  return plan(c,today,{action:field==='name'?'Rename list':value?'Archive list (items preserved)':'Restore list',list:r.name,previousValue:listView(r),newValue:listView({...r,[field]:value})},[write(['customLists',k,field],value)],r)
 }
 const [listId,l]=listFor(d,c.list);
 if(c.type.includes('custom_list_task')){
  if(l.type!=='tasks')fail('invalid_list_type',409);
  const items=recordMap(d,'todoItems'),rows=mapRecords(d,'todoItems').filter(([,r])=>r.listId===listId&&r.type==='task'&&r.date===c.date);
  if(c.type==='add_custom_list_task'){
   unique(rows,c.title,x=>x[1].title);if(own(items,id))fail();
   const next={id,title:c.title,type:'task',listId,icon:'',category:'Uncategorized',date:c.date,time:'',interval:1,frequency:'days',days:[],priority:c.priority,notes:''};
   return plan(c,today,{action:'Add custom-list to-do',list:l.name,newValue:{title:c.title,date:c.date,priority:c.priority}},[write(['todoItems',id],next)],l)
  }
  const [k,r]=target(rows,c.title,x=>x[1].title),old=checked(d,k,c.date);if(r.id!==k)fail('unsupported_planner',409);
  if(c.type==='edit_custom_list_task'){
   if(c.date!==c.newDate&&Object.keys(recordMap(d,'todoCompletions')).some(x=>x.startsWith(k+'|')))fail('task_history_protected',409);
   unique(mapRecords(d,'todoItems').filter(([j,t])=>j!==k&&t.listId===listId&&t.type==='task'&&t.date===c.newDate),c.newTitle,x=>x[1].title);
   const change={title:c.newTitle,date:c.newDate,priority:c.priority},writes=Object.entries(change).filter(([f,v])=>r[f]!==v).map(([f,v])=>write(['todoItems',k,f],v));
   if(!writes.length)fail('already_exists',409);
   return plan(c,today,{action:'Edit custom-list to-do',list:l.name,previousValue:{title:r.title,date:r.date,priority:r.priority==='high'?'high':'normal'},newValue:change},writes,[l,r,old])
  }
  if(old===c.done)fail('already_exists',409);
  return plan(c,today,{action:c.done?'Complete custom-list to-do':'Reopen custom-list to-do',list:l.name,title:r.title,previousValue:old,newValue:c.done},[c.done?stamp(['todoCompletions',k+'|'+c.date]):remove(['todoCompletions',k+'|'+c.date])],[l,r,get(recordMap(d,'todoCompletions'),k+'|'+c.date)])
 }
 if(!['checklist','shopping'].includes(l.type))fail('invalid_list_type',409);
 const entries=recordMap(d,'customListEntries'),rows=mapRecords(d,'customListEntries').filter(([,r])=>r.listId===listId);
 if(l.type==='checklist'&&(c.quantity||c.category))fail('invalid_list_type',409);
 if(c.type==='add_custom_list_item'){
  unique(rows,c.name,x=>x[1].name);if(own(entries,id))fail();
  const next={id,listId,name:c.name,date:c.date,qty:c.quantity,category:c.category,done:false};
  return plan(c,today,{action:'Add custom-list item',list:l.name,newValue:itemView(next)},[write(['customListEntries',id],next)],l)
 }
 const [k,r]=target(rows,c.name,x=>x[1].name);if(r.id!==k||typeof r.done!=='boolean')fail('unsupported_planner',409);
 const changes=c.type==='set_custom_list_item_done'?{done:c.done}:{name:c.newName,date:c.date,qty:c.quantity,category:c.category};
 if(own(changes,'name'))unique(rows.filter(x=>x[0]!==k),changes.name,x=>x[1].name);
 const writes=Object.entries(changes).filter(([f,v])=>r[f]!==v).map(([f,v])=>write(['customListEntries',k,f],v));if(!writes.length)fail('already_exists',409);
 return plan(c,today,{action:'Update custom-list item',list:l.name,previousValue:itemView(r),newValue:itemView({...r,...changes})},writes,[l,r])
}
function habitPlan(d,c,id,today){
 const listId=habitList(d,c.list),list=listId==='builtin-habits'?'Habits':listFor(d,c.list)[1].name,items=recordMap(d,'todoItems'),rows=mapRecords(d,'todoItems').filter(([,r])=>inHabitList(r,listId));
 if(c.type==='create_habit'){
  if(own(items,id))fail();unique(rows,c.title,x=>x[1].title);
  const next={id,title:c.title,type:'habit',listId,icon:'',category:'Uncategorized',date:c.startDate,time:'',...c.schedule,priority:'normal',notes:''};
  return plan(c,today,{action:'Create recurring habit',list,newValue:scheduleView(next)},[write(['todoItems',id],next)],list)
 }
 const [k,r]=target(rows,c.title,x=>x[1].title);if(r.id!==k)fail('unsupported_planner',409);
 if(c.type==='rename_habit'){unique(rows.filter(x=>x[0]!==k),c.newTitle,x=>x[1].title);if(r.title===c.newTitle)fail('already_exists',409);return plan(c,today,{action:'Rename habit (history preserved)',list,previousValue:r.title,newValue:c.newTitle},[write(['todoItems',k,'title'],c.newTitle)],r)}
 if(c.type==='edit_unstarted_habit_schedule'){
  if(!dateOK(r.date)||r.date<today||['todoCompletions','habitMissed'].some(f=>Object.keys(recordMap(d,f)).some(x=>x.startsWith(k+'|'))))fail('habit_history_protected',409);
  const changes={date:c.startDate,...c.schedule},writes=Object.entries(changes).filter(([field,v])=>JSON.stringify(r[field])!==JSON.stringify(v)).map(([field,v])=>write(['todoItems',k,field],v));
  if(!writes.length)fail('already_exists',409);
  return plan(c,today,{action:'Edit unstarted habit schedule',list,previousValue:scheduleView(r),newValue:scheduleView({...r,...changes})},writes,r)
 }
 const mark=k+'|'+c.date,done=get(recordMap(d,'todoCompletions'),mark),missed=get(recordMap(d,'habitMissed'),mark);
 if(!due(r,c.date)&&!done&&!missed)fail('not_due',409);const old=validStatus(d,k,c.date);if(old===c.outcome&&!(done&&missed))fail('already_exists',409);
 const writes=[];
 if(c.outcome==='done')writes.push(stamp(['todoCompletions',mark]));else if(done!==undefined)writes.push(remove(['todoCompletions',mark]));
 if(c.outcome==='missed')writes.push(stamp(['habitMissed',mark]));else if(missed!==undefined)writes.push(remove(['habitMissed',mark]));
 return plan(c,today,{action:'Set habit outcome',list,title:r.title,previousValue:old,newValue:c.outcome},writes,[r,done??null,missed??null])
}
const round=v=>Math.round(v*1000000)/1000000;
function nutritionPlan(d,c,id,today){
 const kind=['create_saved_meal','set_saved_meal_nutrition'].includes(c.type)?'saved':['create_library_food','edit_library_food'].includes(c.type)?'food':c.type==='create_library_recipe'?'recipe':c.kind,field=nutritionMap[kind],rows=mapRecords(d,field);
 if(c.type.startsWith('create_')){
  unique(rows,c.name,x=>x[1].name);if(own(recordMap(d,field),id))fail();
  let next={name:c.name};
  if(kind==='saved')next={...next,mealType:c.mealType,notes:'',...(c.recipe?{recipe:{...c.recipe,instructions:''}}:{}),...(c.nutrition??{}),...(c.nutrition?{macroSource:'user-provided'}:{})};
  if(kind==='food')next={...next,brand:c.brand,category:c.category,quantity:c.quantity,unit:c.unit,...(c.nutrition??{})};
  if(kind==='recipe'){
   const saved=mapRecords(d,'foodLibrary'),components=[],ingredients=new Map(),totals=Object.fromEntries(macroKeys.map(k=>[k,0])),known=new Set(macroKeys);
   for(const food of c.foods){
    const [,raw]=target(saved,food.name,x=>x[1].name);const v=nutritionView(raw,'food');
    if(!v.name||!v.unit||!v.quantity||!foodCategory.safeParse(v.category).success)fail('unsupported_food_record',409);
    const record={name:v.name,brand:v.brand,category:v.category,quantity:v.quantity,unit:v.unit,...v.nutrition};components.push({kind:'food',record,amount:food.amount});
    const k=[key(v.name),key(v.unit),v.category].join('|'),qty=round((ingredients.get(k)?.quantity??0)+food.amount);if(!amount.safeParse(qty).success)fail();
    ingredients.set(k,{name:v.name,quantity:qty,unit:v.unit,category:v.category});
    for(const macro of macroKeys){if(!own(v.nutrition,macro))known.delete(macro);else totals[macro]+=v.nutrition[macro]*food.amount/v.quantity}
   }
   const macros={};for(const k of known){const v=round(totals[k]/c.servings);if(!Number.isFinite(v)||v<0||v>macroMax(k))fail();macros[k]=v}
   next={...next,mealType:c.mealType,notes:'',recipe:{servings:c.servings,portion:1,ingredients:[...ingredients.values()],instructions:''},components,...macros,macroSource:'user-provided'}
  }
  return plan(c,today,{action:'Create saved '+kind,list:'Nutrition library',previousValue:null,newValue:nutritionView(next,kind),...(kind==='recipe'?{components:next.components.map(x=>({food:x.record.name,amount:x.amount,unit:x.record.unit,referenceNutrition:macroView(x.record),referenceQuantity:x.record.quantity}))}:{})},[write([field,id],next)],kind==='recipe'?next.components:rows.map(([k,r])=>[k,r.name]))
 }
 const [k,r]=target(rows,c.name,x=>x[1].name);
 if(['edit_library_food','set_saved_meal_nutrition'].includes(c.type)){
  if(kind==='saved'&&Array.isArray(r.components)&&r.components.length)fail('component_nutrition_protected',409);
  // A nutrition object replaces recorded values explicitly; null clears values.
  // Prior snapshots in recipes/dated meals are not affected by food edits.
  for(const macro of macroKeys)if(own(r,macro)&&!own(macroView(r),macro))fail('unsupported_planner',409);
  const next={...r,...(kind==='food'?{brand:c.brand,category:c.category,quantity:c.quantity,unit:c.unit}:{})};
  for(const macro of macroKeys){delete next[macro];if(own(c.nutrition,macro))next[macro]=c.nutrition[macro]}
  if(kind==='saved'){if(c.nutrition&&Object.keys(c.nutrition).length)next.macroSource='user-provided';else delete next.macroSource}
  const fields=[...(kind==='food'?['brand','category','quantity','unit']:['macroSource']),...macroKeys],writes=fields.filter(f=>r[f]!==next[f]).map(f=>own(next,f)?write([field,k,f],next[f]):remove([field,k,f]));
  if(!writes.length)fail('already_exists',409);
  return plan(c,today,{action:kind==='food'?'Edit saved food reference (existing snapshots unchanged)':'Update explicitly provided saved meal nutrition',list:'Nutrition library',previousValue:nutritionView(r,kind),newValue:nutritionView(next,kind)},writes,r)
 }
 if(c.type==='rename_nutrition_library_item'){unique(rows.filter(x=>x[0]!==k),c.newName,x=>x[1].name);if(c.newName===r.name)fail('already_exists',409);return plan(c,today,{action:'Rename saved '+kind,list:'Nutrition library',previousValue:r.name,newValue:c.newName},[write([field,k,'name'],c.newName)],r)}
 const favorites=recordMap(d,'nutritionFavorites'),old=get(favorites,kind)??[];if(!Array.isArray(old)||old.length>1500||old.some(x=>!safeId(x))||new Set(old).size!==old.length)fail('unsupported_planner',409);
 if(old.includes(k)===c.favorite)fail('already_exists',409);
 return plan(c,today,{action:c.favorite?'Favorite saved '+kind:'Unfavorite saved '+kind,list:'Nutrition library',title:r.name,previousValue:old.includes(k),newValue:c.favorite},[write(['nutritionFavorites',kind],c.favorite?[...old,k]:old.filter(x=>x!==k))],[k,r.name,old])
}
function checkinPlan(d,c,today){
 const raw=get(recordMap(d,'dailyCheckins'),c.date);if(raw!==undefined&&!map(raw))fail('unsupported_planner',409);const existing=checkinView(raw),before={},after={},writes=[];
 for(const [field,value] of Object.entries(c.changes)){
  if(raw&&own(raw,field)&&!own(existing,field))fail('unsupported_planner',409);
  const old=existing[field]??null;if(old===value)continue;before[field]=old;after[field]=value;
  writes.push(value===null?remove(['dailyCheckins',c.date,field]):write(['dailyCheckins',c.date,field],value))
 }
 if(!writes.length)fail('already_exists',409);
 writes.push(stamp(['dailyCheckins',c.date,'updatedAt']));
 return plan(c,today,{action:'Record or update self-reported daily check-in',list:'Health & wellness',previousValue:before,newValue:after},writes,before)
}
export function buildExtensionPlan(d,c,id,today){
 switch(extensionType(c.type)){
 case 'fitnessLibrary':return fitnessPlan(d,c,id,today);
 case 'nutritionLibrary':return nutritionPlan(d,c,id,today);
 case 'customLists':return listPlan(d,c,id,today);
 case 'habits':return habitPlan(d,c,id,today);
 case 'checkins':return checkinPlan(d,c,today);
 default:fail()
 }
}
