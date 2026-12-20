// Owner-only, closed Life action vocabulary. No generic write, delete, create
// document, batch, query, or model-supplied path. Existing document only.
import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {OAuthError} from './oauth.mjs';
import {ownerToday,decodeValue,due} from './planner-read.mjs';
const fail=(code='invalid_action',status=400)=>{throw new OAuthError(code,status)};
const map=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const own=(v,k)=>map(v)&&Object.hasOwn(v,k);
const safeId=v=>typeof v==='string'&&/^[-A-Za-z0-9_]{1,128}$/.test(v)&&!['__proto__','constructor','prototype'].includes(v);
const word=v=>typeof v==='string'&&/^[-A-Za-z0-9_]{43}$/.test(v);
const dateOK=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v&&v>='1900-01-01'&&v<='2199-12-31';
const ord=v=>Date.parse(v+'T00:00:00Z')/86400000;
const canonical=v=>Array.isArray(v)?v.map(canonical):map(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const digest=v=>createHash('sha256').update(JSON.stringify(canonical(v))).digest('base64url');
const label=v=>typeof v==='string'?v.trim().replace(/\s+/g,' ').toLocaleLowerCase('en-US'):'';
const fields=['todoItems','todoCompletions','habitMissed','recurringCompletionDays'];
const REVIEW_MS=5*60000;
const nativeMap=(d,k)=>{const v=d[k];if(v===undefined)return {};if(!map(v))fail('unsupported_planner',409);return v};
function normalize(command,today){
 if(!map(command)||Object.keys(command).some(k=>!['type','title','date'].includes(k))||!['add_task','complete_task','complete_habit'].includes(command.type))fail();
 const title=command.title;if(typeof title!=='string'||!title.trim()||title.length>120||/[\u0000-\u001f\u007f]/.test(title)||/https?:\/\/|\b(?:\d[ -]?){13,19}\b|\b(?:api[_ -]?key|password|secret|access[_ -]?token)\s*[:=]/i.test(title))fail();
 const date=command.date;
 if(command.type==='add_task'&&(!dateOK(date)||ord(date)<ord(today)||ord(date)>ord(today)+90))fail('invalid_date');
 if(command.type==='complete_task'&&date!==undefined&&(!dateOK(date)||date>today))fail('invalid_date');
 if(command.type==='complete_habit'&&date!==undefined&&date!==today)fail('invalid_date');
 return {type:command.type,title:title.trim().replace(/\s+/g,' '),...(date!==undefined?{date}:{})}
}
function buildPlan(data,command,id,today){
 const items=nativeMap(data,'todoItems'),done=nativeMap(data,'todoCompletions'),missed=nativeMap(data,'habitMissed'),recurring=nativeMap(data,'recurringCompletionDays');
 if(command.type==='add_task'){
  if(Object.values(items).some(r=>r?.type==='task'&&r.date===command.date&&label(r.title)===label(command.title))||own(items,id))fail('already_exists',409);
  const item={id,title:command.title,type:'task',listId:'builtin-todos',icon:'',category:'Uncategorized',date:command.date,time:'',interval:1,frequency:'days',days:[],priority:'normal',notes:''};
  return {summary:{action:'Add one-time to-do',title:item.title,date:item.date,list:'To-Dos'},field:'todoItems',key:id,value:item}
 }
 const type=command.type==='complete_task'?'task':'habit';
 // Match uniquely before rejecting custom/archived lists. Never infer the intended item.
 const matches=Object.entries(items).filter(([k,r])=>map(r)&&r.type===type&&label(r.title)===label(command.title)&&dateOK(r.date)&&(type==='task'?r.date<=today&&(command.date===undefined||r.date===command.date):['days','weeks','months','years'].includes(r.frequency)&&Number.isInteger(r.interval)&&r.interval>=1&&r.interval<=365&&(!r.days||Array.isArray(r.days)&&r.days.every(d=>Number.isInteger(d)&&d>=0&&d<=6))&&due(r,today)));
 if(matches.length!==1)fail('no_unique_due_item',409);
 const [key,item]=matches[0],day=type==='task'?item.date:today,nativeKey=key+'|'+day;
 if(!safeId(key)||item.id!==key||!!item.archived||item.listId!==undefined&&item.listId!==''&&item.listId!==(type==='task'?'builtin-todos':'builtin-habits'))fail('unsupported_item',409);
 // Never override a previously recorded outcome; use the native UI to correct it.
 if(own(done,nativeKey)||own(missed,nativeKey)||own(recurring,nativeKey))fail('already_recorded',409);
 const title=typeof item.title==='string'&&item.title.length<=120?item.title:command.title;
 return {summary:{action:type==='task'?'Complete to-do':'Complete habit',title,date:day,list:type==='task'?'To-Dos':'Habits'},field:'todoCompletions',key:nativeKey,targetHash:digest(item)}
}
function encode(v){
 if(typeof v==='string')return {stringValue:v};
 if(Number.isSafeInteger(v))return {integerValue:String(v)};
 if(Array.isArray(v))return {arrayValue:{values:v.map(encode)}};
 if(map(v))return {mapValue:{fields:Object.fromEntries(Object.entries(v).map(([k,x])=>[k,encode(x)]))}};
 throw Error('Unsupported native field')
}
function mutation(plan,now){
 const stamp=new Date(now).toISOString();
 if(plan.field==='todoItems'&&!safeId(plan.key)||plan.field==='todoCompletions'&&!/^[-A-Za-z0-9_]{1,128}\|\d{4}-\d{2}-\d{2}$/.test(plan.key)||!['todoItems','todoCompletions'].includes(plan.field))fail();
 const value=plan.field==='todoItems'?plan.value:stamp;
 return {mask:['data.'+plan.field+'.`'+plan.key+'`','updatedAt'],fields:{data:encode({[plan.field]:{[plan.key]:value}}),updatedAt:{timestampValue:stamp}}}
}
export function createActionService({ownerUid,store,getToken,fetchImpl=fetch,clock=Date.now}){
 if(!safeId(ownerUid)||typeof getToken!=='function')throw Error('Pinned owner required');
 const path='projects/basecamp-app-beta/databases/(default)/documents/users/'+ownerUid+'/planner/main';
 const url=()=>new URL('https://firestore.googleapis.com/v1/'+path);
 function authorized(grant){
  if(grant?.uid!==ownerUid||grant.writeScope!==true||grant.status?.realDataEnabled!==true||grant.status?.writesEnabled!==true||!grant.status.selectedCategories?.includes('life')||!grant.status.selectedWriteCategories?.includes('life')||!['chatgpt','claude'].includes(grant.status.provider)||!word(grant.grantRevision))fail('insufficient_write_permission',403);
  return {uid:ownerUid,provider:grant.status.provider,revision:grant.grantRevision}
 }
 const same=(a,b)=>a.uid===b.uid&&a.provider===b.provider&&a.revision===b.revision;
 async function quota(who,kind,now){
  const day=ownerToday(now),minute=Math.floor(now/60000),key='code/'+digest(['assistant-action-quota',who.uid,who.provider,day,kind]),cap=kind==='preview'?40:20;
  for(let n=0;n<4;n++){
   const row=await store.read(key),r=row?.value;
   if(r&&r.kind!=='assistant-action-quota')fail('temporarily_unavailable',503);
   const count=r?.count||0,minCount=r?.minute===minute?r.minuteCount:0;if(count>=cap||minCount>=5)fail('action_rate_limited',429);
   if(await store.write(key,{kind:'assistant-action-quota',count:count+1,minute,minuteCount:minCount+1,exp:now+86400000},row?.generation||0))return
  }
  fail('temporarily_unavailable',503)
 }
 async function snapshot(){
  const target=url();for(const field of fields)target.searchParams.append('mask.fieldPaths','data.'+field);
  const response=await fetchImpl(target,{method:'GET',headers:{Authorization:'Bearer '+await getToken()},redirect:'error',signal:AbortSignal.timeout(7000)});
  if(!response.ok)fail('planner_unavailable',503);
  const raw=await response.text();if(raw.length>3_000_000)fail('planner_unavailable',503);
  let d;try{d=JSON.parse(raw)}catch{fail('planner_unavailable',503)}
  if(d.name!==path||typeof d.updateTime!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?Z$/.test(d.updateTime)||!map(d.fields?.data?.mapValue))fail('planner_unavailable',503);
  return {data:decodeValue(d.fields.data),updateTime:d.updateTime}
 }
 async function patch(plan,updateTime,now){
  const target=url(),{mask,fields}=mutation(plan,now);
  for(const field of mask)target.searchParams.append('updateMask.fieldPaths',field);
  target.searchParams.set('currentDocument.updateTime',updateTime);target.searchParams.append('mask.fieldPaths','updatedAt');
  // PATCH uses the update-time existence precondition, explicit leaf mask and no retry.
  let response;try{response=await fetchImpl(target,{method:'PATCH',headers:{Authorization:'Bearer '+await getToken(),'Content-Type':'application/json'},redirect:'error',signal:AbortSignal.timeout(7000),body:JSON.stringify({name:path,fields})})}catch{fail('write_outcome_unknown_check_basecamp',503)}
  if([409,412].includes(response.status))fail('planner_changed_review_again',409);
  if(!response.ok)fail(response.status===403?'write_not_available':'write_outcome_unknown_check_basecamp',503);
  let doc;try{doc=await response.json()}catch{fail('write_outcome_unknown_check_basecamp',503)}
  if(doc?.name!==path||typeof doc.updateTime!=='string')fail('write_outcome_unknown_check_basecamp',503);
 }
 return {
  async preview(grant,command,recheck){
   const who=authorized(grant),now=clock(),today=ownerToday(now),normalized=normalize(command,today);await quota(who,'preview',now);
   const snap=await snapshot(),id=randomUUID(),plan=buildPlan(snap.data,normalized,id,today),reviewId=randomBytes(32).toString('base64url'),expiresAt=now+REVIEW_MS;
   if(!same(who,authorized(await recheck())))fail('review_permission_changed',409);
   if(!await store.write('code/'+reviewId,{kind:'assistant-action-review',who,recordId:id,commandHash:digest(normalized),planHash:digest(plan),today,exp:expiresAt,used:false},0))fail('temporarily_unavailable',503);
   return {state:'review_required',reviewId,command:normalized,preview:plan.summary,expiresAt,readOnlyPreview:true,confirmationRequired:true,notice:'Nothing changed. Show this exact action and date to the user, then wait for explicit confirmation before committing.'}
  },
  async confirm(grant,{reviewId,command,confirmed},recheck){
   const who=authorized(grant),now=clock(),today=ownerToday(now);
   if(confirmed!==true||!word(reviewId))fail('confirmation_required');
   const normalized=normalize(command,today),key='code/'+reviewId,row=await store.read(key),r=row?.value;
   if(!r||r.kind!=='assistant-action-review'||r.used||r.exp<=now||r.today!==today||!map(r.who)||!same(who,r.who)||r.commandHash!==digest(normalized)||!safeId(r.recordId))fail('review_invalid_expired_or_used',409);
   const snap=await snapshot(),plan=buildPlan(snap.data,normalized,r.recordId,today);
   if(digest(plan)!==r.planHash)fail('planner_changed_review_again',409);
   if(!same(who,authorized(await recheck())))fail('review_permission_changed',409);
   // Claim before the only PATCH. Failed/unknown outcomes are never automatically retried.
   if(!await store.write(key,{kind:r.kind,used:true,exp:r.exp},row.generation))fail('review_invalid_expired_or_used',409);
   await quota(who,'commit',now);
   if(clock()>=r.exp||ownerToday(clock())!==today||!same(who,authorized(await recheck())))fail('review_permission_changed',409);
   await patch(plan,snap.updateTime,clock());
   return {state:'saved',action:plan.summary,readOnly:false,notice:'Saved exactly this change in Basecamp. No other planner fields changed.'}
  }
 }
}
