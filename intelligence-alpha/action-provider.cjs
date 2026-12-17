'use strict';
// Closed action vocabulary. The model never receives write capabilities.
const {createHash,randomUUID}=require('node:crypto');
const {GuardError,authorizedTester}=require('./alpha-guard.cjs');
const {hasObviousSensitiveContent}=require('./conversation-provider.cjs');
const {todoDateValid,todoDue,habitLogStatus}=require('./awareness-provider.cjs');
const nutrition=require('./nutrition-action-plans.cjs');
const workout=require('./workout-action-plans.cjs');
const grocery=require('./grocery-action-plans.cjs');
const REVIEW_TTL_MS=5*60*1000;
const ACTION_LIMITS=Object.freeze({minute:20,day:100,month:1000});
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const COMMAND_FIELDS={
 add_task:['type','title','date'],add_habit:['type','title','date','today','frequency','interval','days','time','category'],complete_task:['type','title','today'],add_grocery:['type','name'],
 complete_habit:['type','title','today'],miss_habit:['type','title','today'],complete_habit_category:['type','category','today'],
 add_custom_item:['type','name','list'],complete_custom_item:['type','name','list'],...nutrition.COMMAND_FIELDS,...workout.COMMAND_FIELDS,...grocery.COMMAND_FIELDS
};
const HABIT_ACTIONS=new Set(['complete_habit','miss_habit','complete_habit_category']);
const CUSTOM_ACTIONS=new Set(['add_custom_item','complete_custom_item']);
const MAX_HABIT_BATCH=20;
// Only independent, reversible-by-app additions and check-ins are eligible.
// All entries use the existing native action validators and review machinery.
const BATCH_TYPES=Object.freeze(['add_habit','add_task','complete_task','add_grocery','complete_habit','miss_habit','add_custom_item','complete_custom_item','log_meal','complete_exercise','log_workout_set','finish_workout','reopen_workout']);
const WORKOUT_WORKFLOW_TYPES=new Set(['add_task','complete_task','add_grocery','complete_habit','miss_habit','add_custom_item','complete_custom_item','log_meal']);
const MAX_BATCH=5;
function fail(code,message){throw new GuardError(code,message);}
function plain(x){return !!x&&typeof x==='object'&&!Array.isArray(x)&&[Object.prototype,null].includes(Object.getPrototypeOf(x));}
function exact(x,keys){return plain(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));}
function dateValue(x){
 if(typeof x!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(x)||!Number.isFinite(Date.parse(x+'T00:00:00Z')))return null;
 const d=new Date(x+'T00:00:00Z');return d.toISOString().slice(0,10)===x?d.getTime():null;
}
function validateDate(x,now,kind){
 const value=dateValue(x),utc=new Date(now).toISOString().slice(0,10),delta=(value-Date.parse(utc+'T00:00:00Z'))/86400000;
 if(value===null||delta< -1||delta>(kind==='today'?1:366))fail('invalid-argument','Choose a current or upcoming task date.');
 return x;
}
function cleanLabel(x){
 if(typeof x!=='string'||!x.trim()||x.length>120||/[\u0000-\u001f\u007f]/.test(x)||hasObviousSensitiveContent(x)||/https?:\/\/|\b(?:\d[ -]?){13,19}\b/i.test(x))fail('invalid-argument','Use a short item name without links, credentials or contact details.');
 return x.trim().replace(/\s+/g,' ');
}
function validateCommand(command,now=Date.now()){
 if(plain(command)&&command.type==='workout_workflow'){
  if(!exact(command,['type','plan','actions'])||!plain(command.plan)||command.plan.type!=='plan_workout'||command.plan.mode!=='create'||!Array.isArray(command.actions)||command.actions.length<1||command.actions.length>MAX_BATCH-1||Array.from(command.actions).some(c=>!plain(c)||!WORKOUT_WORKFLOW_TYPES.has(c.type)))fail('invalid-argument','Combine a new workout with one to four independent to-do, habit, meal or list actions.');
  const plan=validateCommand(command.plan,now),actions=command.actions.map(c=>validateCommand(c,now));
  return {type:'workout_workflow',plan,actions};
 }
 if(plain(command)&&command.type==='meal_workflow'){
  if(!exact(command,['type','plan','exclude','task'])||!plain(command.plan)||!['plan_meals','plan_weekly_meals'].includes(command.plan.type)||command.plan.type==='plan_weekly_meals'&&command.plan.mode!=='fill'||command.task!==null&&(!plain(command.task)||command.task.type!=='add_task'))fail('invalid-argument','Choose a fill-only meal plan, ingredient list and optional dated to-do.');
  const plan=validateCommand(command.plan,now),task=command.task===null?null:validateCommand(command.task,now);
  const groceries=grocery.validateCommand({type:'plan_groceries',start:plan.date,end:plan.end||plan.date,today:plan.today,exclude:command.exclude},now,{validateDate,dateValue,cleanLabel});
  if(task&&task.date<plan.today)fail('invalid-argument','Choose a current or future to-do date.');
  return {type:'meal_workflow',plan,exclude:groceries.exclude,task};
 }
 if(plain(command)&&command.type==='batch_actions'){
  if(!exact(command,['type','commands'])||!Array.isArray(command.commands)||command.commands.length<2||command.commands.length>MAX_BATCH||Array.from(command.commands).some(c=>!plain(c)||!BATCH_TYPES.includes(c.type)))fail('invalid-argument','Combine two to five supported independent changes. No change was made.');
  const commands=command.commands.map(c=>validateCommand(c,now));
  // A next-set reference may depend on another change; require a specific set.
  if(commands.some(c=>c.type==='log_workout_set'&&c.setNumber===null))fail('invalid-argument','Specify the set number for a combined request. No change was made.');
  return {type:'batch_actions',commands};
 }
 if(!plain(command)||typeof command.type!=='string'||!Object.hasOwn(COMMAND_FIELDS,command.type)||!exact(command,COMMAND_FIELDS[command.type]))fail('invalid-argument','That action is not supported in this Alpha.');
 if(Object.hasOwn(grocery.COMMAND_FIELDS,command.type))return grocery.validateCommand(command,now,{validateDate,dateValue,cleanLabel});
 if(Object.hasOwn(workout.COMMAND_FIELDS,command.type))return workout.validateCommand(command,now,{validateDate,dateValue,cleanLabel});
 if(Object.hasOwn(nutrition.COMMAND_FIELDS,command.type))return nutrition.validateCommand(command,now,{validateDate,dateValue});
 if(command.type==='add_habit'){
  const today=validateDate(command.today,now,'today'),date=validateDate(command.date,now,'due');
  const {frequency,interval,days,time,category}=command;
  if(date<today||!['days','weeks'].includes(frequency)||!Number.isInteger(interval)||interval<1||interval>(frequency==='days'?365:52)||!Array.isArray(days)||days.length>7||new Set(days).size!==days.length||days.some(d=>!Number.isInteger(d)||d<0||d>6)||frequency==='days'&&days.length||frequency==='weeks'&&!days.length||typeof time!=='string'||time!==''&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)||!['Uncategorized','Gym','Morning','Afternoon','Night'].includes(category))fail('invalid-argument','Choose a current or future habit start, a daily or weekly repeat, valid days, and optional time.');
  return {type:'add_habit',title:cleanLabel(command.title),date,today,frequency,interval,days:[...days].sort((a,b)=>a-b),time,category};
 }
 if(command.type==='add_task')return {type:command.type,title:cleanLabel(command.title),date:validateDate(command.date,now,'due')};
 if(command.type==='complete_task'||command.type==='complete_habit'||command.type==='miss_habit')return {type:command.type,title:cleanLabel(command.title),today:validateDate(command.today,now,'today')};
 if(command.type==='complete_habit_category')return {type:command.type,category:cleanLabel(command.category),today:validateDate(command.today,now,'today')};
 if(CUSTOM_ACTIONS.has(command.type))return {type:command.type,name:cleanLabel(command.name),list:cleanLabel(command.list)};
 return {type:command.type,name:cleanLabel(command.name)};
}
function authorizePreview(auth,data,email,now=Date.now()){
 authorizedTester(auth,email);
 if(!exact(data,['command'])&&!(exact(data,['command','menuReferenceVersion'])&&data.menuReferenceVersion===2&&data.command?.type==='log_described_meal'))fail('invalid-argument','Review a supported action first.');
 return validateCommand(data.command,now);
}
function authorizeConfirm(auth,data,email,now=Date.now()){
 authorizedTester(auth,email);
 if(!exact(data,['reviewId','command','confirm'])||data.confirm!==true||typeof data.reviewId!=='string'||!UUID.test(data.reviewId))fail('failed-precondition','Review and confirm the exact action first.');
 return {reviewId:data.reviewId,command:validateCommand(data.command,now)};
}
function canonical(x){
 if(Array.isArray(x))return x.map(canonical);
 if(plain(x))return Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])]));
 return x;
}
function hash(x){return createHash('sha256').update(JSON.stringify(canonical(x))).digest('hex');}
function sessionKey(uid){return 'action-review-'+hash(uid);}
const sameLabel=(a,b)=>typeof a==='string'&&a.trim().replace(/\s+/g,' ').toLocaleLowerCase('en-US')===b.toLocaleLowerCase('en-US');
const safeId=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x)&&!['constructor','prototype','__proto__'].includes(x);
function recordMap(planner,key){
 const v=planner[key];if(v===undefined)return {};
 if(!plain(v))fail('failed-precondition','The saved planner format is not supported. No change was made.');
 return v;
}
function fieldsFor(command){
 if(command.type==='workout_workflow')return [...new Set([command.plan,...command.actions].flatMap(fieldsFor))];
 if(command.type==='meal_workflow')return [...new Set([...fieldsFor(command.plan),'data.groceries',...(command.task?fieldsFor(command.task):[])])];
 if(command.type==='batch_actions')return [...new Set(command.commands.flatMap(fieldsFor))];
 if(Object.hasOwn(grocery.COMMAND_FIELDS,command.type))return grocery.fieldsFor();
 if(Object.hasOwn(workout.COMMAND_FIELDS,command.type))return workout.fieldsFor(command);
 if(Object.hasOwn(nutrition.COMMAND_FIELDS,command.type))return nutrition.fieldsFor(command);
 if(CUSTOM_ACTIONS.has(command.type))return ['data.customLists','data.customListEntries'];
 if(HABIT_ACTIONS.has(command.type))return ['data.todoItems','data.todoCompletions','data.habitMissed','data.recurringCompletionDays','data.customLists'];
 return command.type==='add_grocery'?['data.groceries']:['add_task','add_habit'].includes(command.type)?['data.todoItems']:['data.todoItems','data.todoCompletions','data.habitMissed','data.recurringCompletionDays'];
}
function activeHabit(item,lists){
 if(!item.listId||['builtin-habits','builtin-todos'].includes(item.listId))return true;
 const list=lists[item.listId];return plain(list)&&list.id===item.listId&&!list.archived&&list.type==='habits';
}
function habitCategory(item){return typeof item.category==='string'&&item.category.trim()?item.category.trim():'Uncategorized';}
function habitTarget(planner,item,day,maps){
 const key=item.id+'|'+day,done=maps.done[key],missed=maps.missed[key];
 if(maps.recurring[key]||[done,missed].some(v=>v&& (typeof v!=='string'||!Number.isFinite(Date.parse(v)))))fail('failed-precondition','The habit check-in is unavailable. Edit it in Basecamp instead.');
 return {key,item,done,missed,status:habitLogStatus(planner,item.id,day),hadDone:Object.hasOwn(maps.done,key),hadMissed:Object.hasOwn(maps.missed,key)};
}
function habitMutation(target,status){
 const writes=[{path:['data',status==='done'?'todoCompletions':'habitMissed',target.key],operation:'stamp'}];
 // Match the native's state transition: old opposite outcomes must be removed.
 if(status==='done'&&target.hadMissed)writes.push({path:['data','habitMissed',target.key],operation:'delete'});
 if(status==='missed'&&target.hadDone)writes.push({path:['data','todoCompletions',target.key],operation:'delete'});
 return writes;
}
function targetProof(target){
 return {key:target.key,itemHash:hash(target.item),done:target.done??null,missed:target.missed??null,hadDone:target.hadDone,hadMissed:target.hadMissed};
}
function habitPlan(planner,command){
 const items=recordMap(planner,'todoItems'),lists=recordMap(planner,'customLists');
 const maps={done:recordMap(planner,'todoCompletions'),missed:recordMap(planner,'habitMissed'),recurring:recordMap(planner,'recurringCompletionDays')};
 const batch=command.type==='complete_habit_category',day=command.today,status=command.type==='miss_habit'?'missed':'done';
 const eligible=Object.entries(items).filter(([id,item])=>plain(item)&&item.type==='habit'&&item.id===id&&safeId(id)&&activeHabit(item,lists)&&todoDateValid(item.date)&&todoDue(item,day)&&(batch?sameLabel(habitCategory(item),command.category):sameLabel(item.title,command.title)))
   .sort(([a],[b])=>a.localeCompare(b)).map(([,item])=>habitTarget(planner,item,day,maps));
 if(batch){
  const pending=eligible.filter(t=>t.status==='pending');
  if(!pending.length)fail('failed-precondition','No pending habits are due in that category today.');
  if(pending.length>MAX_HABIT_BATCH)fail('failed-precondition','Too many habits match. Complete a smaller set individually.');
  const done=eligible.filter(t=>t.status==='done').length,missed=eligible.filter(t=>t.status==='missed').length;
  const rows=pending.map(t=>({title:cleanLabel(t.item.title),detail:/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t.item.time||'')?t.item.time:''}));
  return {summary:{type:command.type,title:cleanLabel(habitCategory(pending[0].item))+' habits',list:'Habits',detail:day+' · '+pending.length+' to complete'+(done?' · '+done+' already done':'')+(missed?' · '+missed+' marked not done (unchanged)':''),items:rows},writes:pending.flatMap(t=>habitMutation(t,'done')),targets:pending.map(targetProof)};
 }
 if(eligible.length!==1)fail('failed-precondition',eligible.length?'More than one due habit matched. Choose its exact unique name in Basecamp.':'No unique habit with that name is due today.');
 const target=eligible[0];
 if(target.status===status)fail('already-exists',status==='done'?'That habit is already complete today.':'That habit is already marked not done today.');
 const change=status==='done'?(target.status==='missed'?'change Not done to Complete':'mark complete'):(target.status==='done'?'change Complete to Not done':'mark not done');
 return {summary:{type:command.type,title:cleanLabel(target.item.title),list:'Habits',detail:day+' · '+change},writes:habitMutation(target,status),targets:[targetProof(target)]};
}
function customPlan(planner,command,reviewId){
 const lists=recordMap(planner,'customLists'),entries=recordMap(planner,'customListEntries');
 const matches=Object.entries(lists).filter(([id,list])=>plain(list)&&list.id===id&&safeId(id)&&!list.archived&&sameLabel(list.name,command.list));
 if(matches.length!==1)fail('failed-precondition','No unique active custom list matches that name.');
 const [listId,list]=matches[0];
 if(!['checklist','shopping'].includes(list.type))fail('failed-precondition','Only custom checklist and shopping lists support these item actions.');
 const matchingEntries=Object.entries(entries).filter(([,item])=>plain(item)&&item.listId===listId&&sameLabel(item.name,command.name));
 if(command.type==='add_custom_item'){
  if(matchingEntries.length)fail('already-exists','An item with that name already exists in the selected list.');
  if(Object.hasOwn(entries,reviewId))fail('already-exists','This item was already added.');
  const item={id:reviewId,listId,done:false,name:command.name,date:'',qty:'',category:''};
  return {summary:{type:command.type,title:item.name,list:cleanLabel(list.name),detail:'Unchecked · no date'},writes:[{path:['data','customListEntries',reviewId],operation:'value',value:item}],listHash:hash(list)};
 }
 const open=matchingEntries.filter(([id,item])=>item.id===id&&safeId(id)&&item.done===false);
 if(open.length!==1)fail('failed-precondition',open.length?'More than one open item matches in that list. Complete it in Basecamp instead.':'No unique open item matches in that list.');
 const [id,item]=open[0];
 return {summary:{type:command.type,title:cleanLabel(item.name),list:cleanLabel(list.name),detail:'Mark complete'+(todoDateValid(item.date||'')?' · '+item.date:'')},writes:[{path:['data','customListEntries',id,'done'],operation:'value',value:true}],listHash:hash(list),targetHash:hash(item)};
}
function buildPlan(planner,command,reviewId){
 if(!plain(planner)||!UUID.test(reviewId))fail('failed-precondition','The saved planner format is not supported. No change was made.');
 if(command.type==='workout_workflow')return buildWorkoutWorkflow(planner,command,reviewId);
 if(command.type==='meal_workflow')return buildMealWorkflow(planner,command,reviewId);
 if(command.type==='batch_actions')return buildBatchPlan(planner,command,reviewId);
 if(Object.hasOwn(grocery.COMMAND_FIELDS,command.type))return grocery.buildPlan(planner,command,reviewId,{hash,recordMap,cleanLabel});
 if(Object.hasOwn(workout.COMMAND_FIELDS,command.type))return workout.buildPlan(planner,command,reviewId,{hash,recordMap});
 if(Object.hasOwn(nutrition.COMMAND_FIELDS,command.type))return nutrition.buildPlan(planner,command,reviewId,{hash,recordMap});
 if(HABIT_ACTIONS.has(command.type))return habitPlan(planner,command);
 if(CUSTOM_ACTIONS.has(command.type))return customPlan(planner,command,reviewId);
 if(command.type==='add_grocery'){
  const rows=planner.groceries;
  if(!Array.isArray(rows)||rows.some(r=>!plain(r)||typeof r.name!=='string'||!safeId(r.id))||rows.length>=1500)fail('failed-precondition','The grocery list is unavailable or too large. No change was made.');
  if(rows.some(r=>sameLabel(r.name,command.name)))fail('already-exists','An item with that name is already on your grocery list. Edit it in Basecamp instead.');
  if(rows.some(r=>r.id===reviewId))fail('already-exists','This item was already added.');
  const item={id:reviewId,category:'Other',name:command.name,qty:'',checked:false};
  return {summary:{type:'add_grocery',title:item.name,list:'Groceries',detail:'Other · unchecked'},path:['data','groceries'],item};
 }
 const items=recordMap(planner,'todoItems');
 if(command.type==='add_habit'){
  if(Object.values(items).some(r=>r?.type==='habit'&&sameLabel(r.title,command.title)))fail('already-exists','A habit with that name already exists. Edit it in Basecamp instead.');
  if(Object.hasOwn(items,reviewId))fail('already-exists','This item was already added.');
  const item={id:reviewId,title:command.title,type:'habit',listId:'builtin-habits',icon:'',category:command.category,date:command.date,time:command.time,interval:command.interval,frequency:command.frequency,days:command.days,priority:'normal',notes:''};
  const dayNames=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
  const schedule=item.frequency==='days'?(item.interval===1?'Every day':'Every '+item.interval+' days'):(item.interval===1?'Every week':'Every '+item.interval+' weeks')+' on '+item.days.map(d=>dayNames[d]).join(', ');
  const rows=[{label:'Starts',value:item.date},{label:'Repeats',value:schedule},{label:'Time',value:item.time||'Any time'},{label:'Category',value:item.category}];
  return {summary:{type:'add_habit',title:item.title,list:'Habits',detail:schedule+' · starts '+item.date+(item.time?' · '+item.time:'')+' · '+item.category+' · no notification',rows},writes:[{path:['data','todoItems',reviewId],operation:'value',value:item}]};
 }
 if(command.type==='add_task'){
  if(Object.values(items).some(r=>r?.type==='task'&&r.date===command.date&&sameLabel(r.title,command.title)))fail('already-exists','A to-do with that name and due date already exists.');
  if(Object.hasOwn(items,reviewId))fail('already-exists','This item was already added.');
  const item={id:reviewId,title:command.title,type:'task',listId:'builtin-todos',icon:'',category:'Uncategorized',date:command.date,time:'',interval:1,frequency:'days',days:[],priority:'normal',notes:''};
  return {summary:{type:'add_task',title:item.title,list:'To-Dos',detail:item.date+' · one-time · normal priority · no notification'},path:['data','todoItems',reviewId],item};
 }
 const complete=recordMap(planner,'todoCompletions'),missed=recordMap(planner,'habitMissed'),recurring=recordMap(planner,'recurringCompletionDays');
 const candidates=Object.entries(items).filter(([id,r])=>plain(r)&&r.type==='task'&&r.id===id&&safeId(id)&&dateValue(r.date)!==null&&r.date<=command.today&&sameLabel(r.title,command.title)&&!complete[id+'|'+r.date]&&!missed[id+'|'+r.date]&&!recurring[id+'|'+r.date]);
 if(candidates.length!==1)fail('failed-precondition',candidates.length?'More than one open to-do matches. Complete it in Basecamp instead.':'No unique open, due one-time to-do matched that name.');
 const [id,item]=candidates[0],key=id+'|'+item.date;
 // Include the entire target in the proof, but do not send its hidden fields to the client.
 return {summary:{type:'complete_task',title:cleanLabel(item.title),list:'To-Dos',detail:item.date+' · mark complete'},path:['data','todoCompletions',key],targetHash:hash(item)};
}
// Derive stable, distinct record IDs from the review ID; never let the model
// choose document IDs. The same IDs are used at preview and confirmation.
function childId(reviewId,index){const x=hash([reviewId,index]);return `${x.slice(0,8)}-${x.slice(8,12)}-4${x.slice(13,16)}-8${x.slice(17,20)}-${x.slice(20,32)}`;}
// A dependent workflow previews the exact new recipes before deriving ingredients.
// Existing meal entries and grocery quantities are never overwritten.
function buildMealWorkflow(planner,command,id){
 const meals=buildPlan(planner,command.plan,childId(id,0)),entries={};
 for(const write of meals.writes){
  if(write.operation!=='value'||write.path.length!==3||write.path[0]!=='data'||write.path[1]!=='mealEntries')fail('failed-precondition','Unsupported meal workflow write.');
  entries[write.path[2]]=write.value;
 }
 const groceryCommand={type:'plan_groceries',start:command.plan.date,end:command.plan.end||command.plan.date,today:command.plan.today,exclude:command.exclude};
 const shopping=grocery.buildPlan({mealEntries:entries,groceries:planner.groceries},groceryCommand,childId(id,1),{hash,recordMap,cleanLabel});
 const task=command.task?buildPlan(planner,command.task,childId(id,2)):null;
 const writes=[...meals.writes,...shopping.writes,...(task?[{path:task.path,operation:'value',value:task.item}]:[])];
 const {groceryRows,coverage,missingMeals}=shopping.summary;
 return {summary:{...meals.summary,type:'meal_workflow',title:'Meal plan and groceries',list:'Basecamp',detail:meals.writes.length+' new meal(s), '+groceryRows.filter(r=>r.kind==='add').length+' grocery item(s)'+(task?' and a dated to-do':'')+'. Save together or cancel together.',rows:[...meals.summary.rows,{label:'Groceries',value:'Ingredients for newly planned meals only. Existing grocery items stay unchanged.'},...(task?[{label:'To-do',value:task.summary.title+' — '+command.task.date+' (no notification)'}]:[])],groceryRows,coverage,missingMeals,task:task?{title:task.summary.title,date:command.task.date}:null},writes,parts:{meals,shopping,task}};
}
const normalizeKey=s=>s.toLocaleLowerCase('en-US');
function addKey(c){
 if(c.type==='add_grocery')return JSON.stringify([c.type,normalizeKey(c.name)]);
 if(c.type==='add_task')return JSON.stringify([c.type,normalizeKey(c.title),c.date]);
 if(c.type==='add_habit')return JSON.stringify([c.type,normalizeKey(c.title)]);
 if(c.type==='add_custom_item')return JSON.stringify([c.type,normalizeKey(c.list),normalizeKey(c.name)]);
 return null;
}
function overlap(a,b){return a.slice(0,Math.min(a.length,b.length)).every((v,i)=>v===b[i]);}
function buildWorkoutWorkflow(planner,command,id){
 const batch=buildBatchPlan(planner,{commands:[command.plan,...command.actions]},id),first=batch.parts[0].summary;
 return {summary:{...first,type:'workout_workflow',list:'Basecamp',detail:first.detail+' and '+command.actions.length+' other change(s). Save together or cancel together.',actions:batch.summary.actions.slice(1)},parts:batch.parts};
}
function buildBatchPlan(planner,command,reviewId){
 const seen=new Set(),paths=[],parts=[],habitTargets=new Set();
 // Session state depends on the entire workout; do not combine a finish or
 // reopen with any other mutation of that same day's session.
 for(const c of command.commands){
  if(['finish_workout','reopen_workout'].includes(c.type)&&command.commands.filter(x=>Object.hasOwn(workout.COMMAND_FIELDS,x.type)&&x.date===c.date).length>1)fail('invalid-argument','Finish or reopen a workout separately from its own set or exercise changes.');
 }
 for(const [i,c] of command.commands.entries()){
  const key=addKey(c);if(key&&seen.has(key))fail('invalid-argument','A combined request contains duplicate or overlapping changes. No change was made.');if(key)seen.add(key);
  const plan=buildPlan(planner,c,childId(reviewId,i));
  // A pending habit cannot be both complete and missed even when the field
  // paths differ. Resolve and guard the native occurrence, not only its label.
  if(HABIT_ACTIONS.has(c.type))for(const target of plan.targets||[]){
   if(habitTargets.has(target.key))fail('invalid-argument','A combined request has conflicting habit outcomes. No change was made.');habitTargets.add(target.key);
  }
  // All plans are resolved against the same original snapshot. Do not allow
  // write dependencies or overlapping writes; multiple grocery additions are
  // the sole exception, and are combined into one array write below.
  if(c.type!=='add_grocery')for(const path of plan.writes?plan.writes.map(w=>w.path):[plan.path]){
   if(paths.some(p=>overlap(p,path)))fail('invalid-argument','A combined request contains duplicate or overlapping changes. No change was made.');paths.push(path);
  }
  parts.push(plan);
 }
 const groceryCount=command.commands.filter(c=>c.type==='add_grocery').length;
 if(groceryCount&&planner.groceries.length+groceryCount>1500)fail('failed-precondition','The grocery list is unavailable or too large. No change was made.');
 const actions=parts.map(p=>{const {type,title,list,detail,rows}=p.summary;return {type,title,list,detail,...(rows?{rows}:{})};});
 return {summary:{type:'batch_actions',title:parts.length+' changes',list:'Basecamp',detail:'All changes are saved together, or none are saved.',actions},parts};
}
function materialize(plan,command,planner,stamp){
 return plan.writes?plan.writes.map(w=>w.operation==='delete'?{path:w.path,remove:true}:{path:w.path,value:w.operation==='stamp'?stamp:w.value}):[{path:plan.path,value:command.type==='add_grocery'?[...planner.groceries,plan.item]:command.type==='add_task'?plan.item:stamp}];
}
function materializeBatch(plan,command,planner,stamp){
 const writes=[],groceries=[];
 for(const [i,c] of command.commands.entries()){
  const part=plan.parts[i];
  if(c.type==='add_grocery')groceries.push(part.item);else writes.push(...materialize(part,c,planner,stamp));
 }
 if(groceries.length)writes.push({path:['data','groceries'],value:[...planner.groceries,...groceries]});
 return writes;
}
function createReview(command,planner,now=Date.now(),id=randomUUID()){
 const plan=buildPlan(planner,command,id);
 return {record:{reviewId:id,commandHash:hash(command),planHash:hash(plan),expiresAt:now+REVIEW_TTL_MS,status:'pending'},summary:plan.summary};
}
function checkReview(record,reviewId,command,now=Date.now()){
 if(!plain(record)||record.reviewId!==reviewId||record.commandHash!==hash(command)||!Number.isSafeInteger(record.expiresAt)||!['pending','committed'].includes(record.status)||typeof record.planHash!=='string'||!/^[a-f0-9]{64}$/.test(record.planHash))fail('failed-precondition','This action review is no longer current. Ask again.');
 if(record.status==='committed')return 'committed';
 if(now>record.expiresAt)fail('failed-precondition','This action review expired. Ask again.');
 return 'pending';
}
function confirmPlan(record,reviewId,command,planner,now=Date.now()){
 if(checkReview(record,reviewId,command,now)==='committed')return {replayed:true};
 let plan;
 try{plan=buildPlan(planner,command,reviewId);}catch(e){if(e instanceof GuardError)fail('failed-precondition','The target changed after review. Ask again before confirming.');throw e;}
 if(hash(plan)!==record.planHash)fail('failed-precondition','The target changed after review. Ask again before confirming.');
 if(command.type==='plan_groceries'&&!plan.writes.length)fail('failed-precondition','There are no new grocery items to save.');
 const stamp=new Date(now).toISOString();
 const writes=command.type==='workout_workflow'?materializeBatch(plan,{commands:[command.plan,...command.actions]},planner,stamp):command.type==='batch_actions'?materializeBatch(plan,command,planner,stamp):materialize(plan,command,planner,stamp);
 return {writes,record:{...record,status:'committed'},replayed:false};
}
function validateMealPlanningSelection(payload,now=Date.now()){return nutrition.validateMealPlanningSelection(payload,now,{validateDate,dateValue});}
function validateWorkoutPlanningSelection(payload,now=Date.now()){return workout.validatePlanningSelection(payload,now,{validateDate,dateValue});}
function validateWorkoutDraft(draft,today,now=Date.now()){return workout.validateExerciseDraft(draft,today,now,{validateDate,dateValue,cleanLabel});}
module.exports={validateMealPlanningSelection,validateWorkoutPlanningSelection,validateWorkoutDraft,ACTION_LIMITS,REVIEW_TTL_MS,BATCH_TYPES,MAX_BATCH,validateCommand,authorizePreview,authorizeConfirm,fieldsFor,sessionKey,buildPlan,createReview,checkReview,confirmPlan};

