'use strict';
// Closed action vocabulary. The model never receives write capabilities.
const {createHash,randomUUID}=require('node:crypto');
const {GuardError,authorizedTester}=require('./alpha-guard.cjs');
const {hasObviousSensitiveContent}=require('./conversation-provider.cjs');
const REVIEW_TTL_MS=5*60*1000;
const ACTION_LIMITS=Object.freeze({minute:20,day:100,month:1000});
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const COMMAND_FIELDS={add_task:['type','title','date'],complete_task:['type','title','today'],add_grocery:['type','name']};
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
 if(!plain(command)||typeof command.type!=='string'||!Object.hasOwn(COMMAND_FIELDS,command.type)||!exact(command,COMMAND_FIELDS[command.type]))fail('invalid-argument','That action is not supported in this Alpha.');
 if(command.type==='add_task')return {type:command.type,title:cleanLabel(command.title),date:validateDate(command.date,now,'due')};
 if(command.type==='complete_task')return {type:command.type,title:cleanLabel(command.title),today:validateDate(command.today,now,'today')};
 return {type:command.type,name:cleanLabel(command.name)};
}
function authorizePreview(auth,data,email,now=Date.now()){
 authorizedTester(auth,email);
 if(!exact(data,['command']))fail('invalid-argument','Review a supported action first.');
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
 return command.type==='add_grocery'?['data.groceries']:command.type==='add_task'?['data.todoItems']:['data.todoItems','data.todoCompletions','data.habitMissed','data.recurringCompletionDays'];
}
function buildPlan(planner,command,reviewId){
 if(!plain(planner)||!UUID.test(reviewId))fail('failed-precondition','The saved planner format is not supported. No change was made.');
 if(command.type==='add_grocery'){
  const rows=planner.groceries;
  if(!Array.isArray(rows)||rows.some(r=>!plain(r)||typeof r.name!=='string'||!safeId(r.id))||rows.length>=1500)fail('failed-precondition','The grocery list is unavailable or too large. No change was made.');
  if(rows.some(r=>sameLabel(r.name,command.name)))fail('already-exists','An item with that name is already on your grocery list. Edit it in Basecamp instead.');
  if(rows.some(r=>r.id===reviewId))fail('already-exists','This item was already added.');
  const item={id:reviewId,category:'Other',name:command.name,qty:'',checked:false};
  return {summary:{type:'add_grocery',title:item.name,list:'Groceries',detail:'Other · unchecked'},path:['data','groceries'],item};
 }
 const items=recordMap(planner,'todoItems');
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
 const value=command.type==='add_grocery'?[...planner.groceries,plan.item]:command.type==='add_task'?plan.item:new Date(now).toISOString();
 return {path:plan.path,value,record:{...record,status:'committed'},replayed:false};
}
module.exports={ACTION_LIMITS,REVIEW_TTL_MS,validateCommand,authorizePreview,authorizeConfirm,fieldsFor,sessionKey,buildPlan,createReview,checkReview,confirmPlan};
