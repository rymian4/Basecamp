// Owner-only, closed Life action vocabulary. No generic write, delete, create
// document, batch, query, or model-supplied path. Existing document only.
import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {domainType,normalizeDomain,domainFields,buildDomainPlan,nativeMutation} from './domain-actions.mjs';
import {extensionType,normalizeExtension,extensionFields,buildExtensionPlan} from './extended-actions.mjs';
import {setupType,normalizeSetup,setupFields,buildSetupPlan} from './setup-actions.mjs';
import {OAuthError} from './oauth.mjs';
import {DEFAULT_ZONE,normalizeZone} from './timezone.mjs';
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
export const GROCERY_TYPES=['add_grocery','check_grocery','uncheck_grocery','set_grocery_quantity'];
export const EXPANDED_TYPES=['rename_task','reschedule_task','set_task_priority','reopen_task'];
const groceryType=t=>GROCERY_TYPES.includes(t);
const expandedType=t=>EXPANDED_TYPES.includes(t);
const domain=t=>domainType(t)||(groceryType(t)?'groceries': ['add_task','complete_task','complete_habit',...EXPANDED_TYPES].includes(t)?'life':null);
const clean=(v,max,allowEmpty=false)=>{if(typeof v!=='string'||(!allowEmpty&&!v.trim())||v.length>max||/[\u0000-\u001f\u007f]/.test(v)||/https?:\/\/|\b(?:\d[ -]?){13,19}\b|\b(?:api[_ -]?key|password|secret|access[_ -]?token)\s*[:=]/i.test(v))fail();return v.trim().replace(/\s+/g,' ')};
const exact=(o,allowed)=>map(o)&&Object.keys(o).every(k=>allowed.includes(k));

const nativeMap=(d,k)=>{const v=d[k];if(v===undefined)return {};if(!map(v))fail('unsupported_planner',409);return v};
function normalize(command,today){
 if(!map(command))fail();
 const t=command.type;
 if(t==='workflow'){if(!exact(command,['type','commands'])||!Array.isArray(command.commands)||command.commands.length<2||command.commands.length>4||command.commands.some(c=>!domain(c?.type))||new Set(command.commands.map(c=>domain(c.type))).size!==command.commands.length)fail();return {type:t,commands:command.commands.map(c=>normalize(c,today))}}
 if(extensionType(t))return normalizeExtension(command,today);
 if(setupType(t))return normalizeSetup(command);
 if(domainType(t))return normalizeDomain(command,today);
 if(groceryType(t)){
  if(!exact(command,['type','name',...(['add_grocery','set_grocery_quantity'].includes(t)?['quantity']:[])]))fail();
  return {type:t,name:clean(command.name,120),...(['add_grocery','set_grocery_quantity'].includes(t)?{quantity:clean(t==='add_grocery'&&command.quantity===undefined?'':command.quantity,80,true)}:{})};
 }
 if(!['add_task','complete_task','complete_habit',...EXPANDED_TYPES].includes(t)||!exact(command,['type','title','date',...(t==='rename_task'?['newTitle']:t==='reschedule_task'?['newDate']:t==='set_task_priority'?['priority']:[])]))fail();
 const title=clean(command.title,120),date=command.date;
 if(t==='add_task'&&(!dateOK(date)||ord(date)<ord(today)||ord(date)>ord(today)+90))fail('invalid_date');
 if(t==='complete_task'&&date!==undefined&&(!dateOK(date)||date>today))fail('invalid_date');
 if(t==='complete_habit'&&date!==undefined&&date!==today)fail('invalid_date');
 if(expandedType(t)&&(!dateOK(date)||t==='reopen_task'&&date>today||date>today&&ord(date)>ord(today)+90))fail('invalid_date');
 if(t==='reschedule_task'&&(!dateOK(command.newDate)||ord(command.newDate)<ord(today)||ord(command.newDate)>ord(today)+90))fail('invalid_date');
 if(t==='set_task_priority'&&!['normal','high'].includes(command.priority))fail();
 return {type:t,title,...(date!==undefined?{date}:{}),...(t==='rename_task'?{newTitle:clean(command.newTitle,120)}:t==='reschedule_task'?{newDate:command.newDate}:t==='set_task_priority'?{priority:command.priority}:{})}
}
function buildPlan(data,command,id,today){
 const items=nativeMap(data,'todoItems'),done=nativeMap(data,'todoCompletions'),missed=nativeMap(data,'habitMissed'),recurring=nativeMap(data,'recurringCompletionDays');
 if(command.type==='add_task'){
  if(Object.values(items).some(r=>r?.type==='task'&&r.date===command.date&&label(r.title)===label(command.title))||own(items,id))fail('already_exists',409);
  const item={id,title:command.title,type:'task',listId:'builtin-todos',icon:'',category:'Uncategorized',date:command.date,time:'',interval:1,frequency:'days',days:[],priority:'normal',notes:''};
  return {summary:{action:'Add one-time to-do',title:item.title,date:item.date,list:'To-Dos'},field:'todoItems',key:id,value:item}
 }
 if(expandedType(command.type)){
  const matches=Object.entries(items).filter(([k,r])=>map(r)&&r.type==='task'&&label(r.title)===label(command.title)&&r.date===command.date);
  if(matches.length!==1)fail('no_unique_due_item',409);
  const [key,item]=matches[0],nativeKey=key+'|'+item.date;
  if(!safeId(key)||item.id!==key||!!item.archived||item.listId!==undefined&&item.listId!==''&&item.listId!=='builtin-todos')fail('unsupported_item',409);
  if(own(missed,nativeKey)||own(recurring,nativeKey))fail('already_recorded',409);
  const targetHash=digest(item),title=clean(item.title,120),summary={title,date:item.date,list:'To-Dos'};
  if(command.type==='reopen_task'){
   if(!own(done,nativeKey)||typeof done[nativeKey]!=='string'||!Number.isFinite(Date.parse(done[nativeKey])))fail('not_completed',409);
   return {summary:{...summary,action:'Reopen completed to-do',previous:'Completed',next:'Open'},field:'todoCompletions',key:nativeKey,targetHash,completionHash:digest(done[nativeKey]),remove:true};
  }
  if(own(done,nativeKey))fail('already_recorded',409);
  const [sub,value,action]=command.type==='rename_task'?['title',command.newTitle,'Rename to-do']:command.type==='reschedule_task'?['date',command.newDate,'Reschedule to-do']:['priority',command.priority,'Change to-do priority'];
  const previous=item[sub]??(sub==='priority'?'normal':null);
  if(previous===value)fail('no_change',409);
  if(sub==='date'&&(own(done,key+'|'+value)||own(missed,key+'|'+value)||own(recurring,key+'|'+value)))fail('already_recorded',409);
  if(sub!=='priority'&&Object.entries(items).some(([k,r])=>k!==key&&r?.type==='task'&&r.date===(sub==='date'?value:item.date)&&label(r.title)===label(sub==='title'?value:item.title)))fail('already_exists',409);
  if(sub==='priority'&&!['normal','high'].includes(previous))fail('unsupported_item',409);
  return {summary:{...summary,action,previous,next:value},field:'todoItems',key,sub,value,targetHash};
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
 if(typeof v==='boolean')return {booleanValue:v};
 if(Number.isSafeInteger(v))return {integerValue:String(v)};
 if(Array.isArray(v))return {arrayValue:{values:v.map(encode)}};
 if(map(v))return {mapValue:{fields:Object.fromEntries(Object.entries(v).map(([k,x])=>[k,encode(x)]))}};
 throw Error('Unsupported native field')
}
// The grocery list is a native array, not a document map. Preserve untouched
// values as original Firestore Value objects (including future fields/types).
function groceryRows(raw){
 if(!map(raw?.arrayValue)||Object.keys(raw).length!==1)fail('unsupported_groceries',409);
 const values=raw.arrayValue.values??[];
 if(!Array.isArray(values)||values.length>1500)fail('unsupported_groceries',409);
 const rows=values.map((raw,i)=>{
  const f=raw?.mapValue?.fields;
  if(!map(f)||!safeId(f.id?.stringValue)||typeof f.name?.stringValue!=='string'||!f.name.stringValue.trim()||f.name.stringValue.length>120||typeof f.qty?.stringValue!=='string'||f.qty.stringValue.length>100||typeof f.category?.stringValue!=='string'||f.category.stringValue.length>100||typeof f.checked?.booleanValue!=='boolean')fail('unsupported_groceries',409);
  return {id:f.id.stringValue,name:f.name.stringValue,quantity:f.qty.stringValue,category:f.category.stringValue,checked:f.checked.booleanValue,index:i}
 });
 if(new Set(rows.map(r=>r.id)).size!==rows.length)fail('unsupported_groceries',409);
 return {rows,values};
}
function groceryPlan(raw,c,id,today){
 const {rows,values}=groceryRows(raw),matches=rows.filter(r=>label(r.name)===label(c.name));
 const summary={title:c.name,date:today,list:'Groceries'};
 if(c.type==='add_grocery'){
  if(matches.length||rows.some(r=>r.id===id))fail('already_exists',409);
  if(rows.length>=1500)fail('unsupported_groceries',409);
  const item={id,category:'Other',name:c.name,qty:c.quantity,checked:false};
  return {summary:{...summary,action:'Add grocery item',quantity:c.quantity,category:'Other',next:'Unchecked'},field:'groceries',value:{arrayValue:{values:[...values,encode(item)]}},beforeHash:digest(raw)};
 }
 if(matches.length!==1)fail('no_unique_grocery',409);
 const target=matches[0],sub=c.type==='set_grocery_quantity'?'qty':'checked',value=sub==='qty'?c.quantity:c.type==='check_grocery';
 const previous=sub==='qty'?target.quantity:target.checked;
 if(previous===value)fail('no_change',409);
 const next=values.slice(),old=values[target.index];
 next[target.index]={...old,mapValue:{...old.mapValue,fields:{...old.mapValue.fields,[sub]:encode(value)}}};
 return {summary:{...summary,title:target.name,action:sub==='qty'?'Change grocery quantity':value?'Check off grocery item':'Uncheck grocery item',previous:sub==='qty'?previous:previous?'Checked':'Unchecked',next:sub==='qty'?value:value?'Checked':'Unchecked'},field:'groceries',value:{arrayValue:{values:next}},beforeHash:digest(raw)};
}
function mutation(plan,now){
 const stamp=new Date(now).toISOString(),updatedAt={timestampValue:stamp};
 if(plan.field==='native')return nativeMutation(plan,now);
 if(plan.field==='workflow'){const result={mask:['updatedAt'],fields:{updatedAt,data:{mapValue:{fields:{}}}}};for(const part of plan.parts){const m=mutation(part,now);for(const k of m.mask.filter(k=>k!=='updatedAt')){if(result.mask.some(x=>x===k||x.startsWith(k+'.')||k.startsWith(x+'.')))fail();result.mask.push(k)}Object.assign(result.fields.data.mapValue.fields,m.fields.data?.mapValue?.fields||{})}return result}
 if(plan.field==='groceries')return {mask:['data.groceries','updatedAt'],fields:{data:{mapValue:{fields:{groceries:plan.value}}},updatedAt}};
 if(plan.field==='todoItems'&&!safeId(plan.key)||plan.field==='todoCompletions'&&!/^[-A-Za-z0-9_]{1,128}\|\d{4}-\d{2}-\d{2}$/.test(plan.key)||!['todoItems','todoCompletions'].includes(plan.field))fail();
 if(plan.sub!==undefined&&(plan.field!=='todoItems'||!['title','date','priority'].includes(plan.sub)))fail();
 const field='data.'+plan.field+'.`'+plan.key+'`'+(plan.sub?'.'+plan.sub:'');
 if(plan.remove===true){if(plan.field!=='todoCompletions')fail();return {mask:[field,'updatedAt'],fields:{updatedAt}}}
 const value=plan.field==='todoItems'?(plan.sub?{[plan.sub]:plan.value}:plan.value):stamp;
 return {mask:[field,'updatedAt'],fields:{data:encode({[plan.field]:{[plan.key]:value}}),updatedAt}}
}
export function createActionService({ownerUid,store,getToken,fetchImpl=fetch,clock=Date.now}){
 if(!safeId(ownerUid)||typeof getToken!=='function')throw Error('Pinned owner required');
 const path='projects/basecamp-app-beta/databases/(default)/documents/users/'+ownerUid+'/planner/main';
 const url=()=>new URL('https://firestore.googleapis.com/v1/'+path);
 function authorized(grant,command){
  const type=typeof command==='string'?command:command?.type;
  if(grant?.uid!==ownerUid||grant.status?.accountMode==='read-only'||grant.status?.provider==='native'&&grant.status?.accountMode!=='owner'||grant.status?.realDataEnabled!==true||grant.status?.writesEnabled!==true||!['chatgpt','claude','native'].includes(grant.status.provider)||!word(grant.grantRevision))fail('insufficient_write_permission',403);
  if(['replace_planned_meals','plan_weekly_meals','plan_weekly_workouts'].includes(type)&&(grant.status.provider!=='native'||grant.status.contextPlanning!==true))fail('insufficient_write_permission',403);
  if(type==='workflow'){if(grant.status.workflowActions!==true||!Array.isArray(command.commands)||command.commands.length<2||command.commands.length>4||command.commands.some(c=>!domain(c?.type)))fail('insufficient_write_permission',403);for(const c of command.commands)authorized(grant,c)}
  else if(extensionType(type)){const d=extensionType(type);if(grant.extensionScopes?.[d]!==true||grant.status.extensionActions?.[d]!==true||!grant.status.selectedCategories?.includes(d)||!grant.status.selectedWriteCategories?.includes(d))fail('insufficient_write_permission',403)}
  else if(domainType(type)||setupType(type)){const d=domainType(type)||setupType(type);if(grant[d+'Scope']!==true||grant.status[d+'Actions']!==true||!grant.status.selectedCategories?.includes(d)||!grant.status.selectedWriteCategories?.includes(d))fail('insufficient_write_permission',403)}
  else if(groceryType(type)){if(grant.groceryScope!==true||grant.status.groceryActions!==true||!grant.status.selectedCategories?.includes('nutrition')||!grant.status.selectedWriteCategories?.includes('groceries'))fail('insufficient_write_permission',403)}
  else if(grant.writeScope!==true||!grant.status.selectedCategories?.includes('life')||!grant.status.selectedWriteCategories?.includes('life')||expandedType(type)&&grant.status.expandedTaskActions!==true)fail('insufficient_write_permission',403);
  const timeZone=grant.status.timeZone??DEFAULT_ZONE;if(!normalizeZone(timeZone))fail('invalid_date');return {uid:ownerUid,provider:grant.status.provider,revision:grant.grantRevision,timeZone}
 }
 const same=(a,b)=>a.uid===b.uid&&a.provider===b.provider&&a.revision===b.revision&&a.timeZone===b.timeZone;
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
 function maskFor(c){return c.type==='workflow'?c.commands.flatMap(maskFor):groceryType(c.type)?['groceries']:extensionType(c.type)?extensionFields(c):setupType(c.type)?setupFields(c):domainType(c.type)?domainFields(c):fields}
 function planFor(s,c,id,today){if(c.type==='workflow'){const parts=c.commands.map(x=>planFor(s,x,id,today));return {field:'workflow',summary:{action:'Apply independent changes',date:today,list:'Basecamp',actions:parts.map(p=>p.summary)},parts}}return groceryType(c.type)?groceryPlan(s.rawGroceries,c,id,today):extensionType(c.type)?buildExtensionPlan(s.data,c,id,today):setupType(c.type)?buildSetupPlan(s.data,c,today):domainType(c.type)?buildDomainPlan(s.data,s.rawData,c,id,today):buildPlan(s.data,c,id,today)}
 async function snapshot(c){
  const target=url();for(const field of new Set(maskFor(c)))target.searchParams.append('mask.fieldPaths','data.'+field);
  const response=await fetchImpl(target,{method:'GET',headers:{Authorization:'Bearer '+await getToken()},redirect:'error',signal:AbortSignal.timeout(7000)});
  if(!response.ok)fail('planner_unavailable',503);
  const raw=await response.text();if(raw.length>3_000_000)fail('planner_unavailable',503);
  let d;try{d=JSON.parse(raw)}catch{fail('planner_unavailable',503)}
  if(d.name!==path||typeof d.updateTime!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?Z$/.test(d.updateTime)||!map(d.fields??{}))fail('planner_unavailable',503);
  if(d.fields?.data===undefined&&!domainType(c.type)&&!setupType(c.type)&&!extensionType(c.type))fail('planner_unavailable',503);
  const rawData=d.fields?.data??{mapValue:{fields:{}}};if(!map(rawData.mapValue))fail('planner_unavailable',503);
  return {data:decodeValue(rawData),rawData,rawGroceries:rawData.mapValue.fields?.groceries,updateTime:d.updateTime}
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
  async readGroceries(grant,filter,recheck){
   const groceryAuthorization=g=>{if(g?.status?.provider!=='native')return authorized(g,'add_grocery');if(g.uid!==ownerUid||g.status.accountMode!=='owner'||g.status.realDataEnabled!==true||!g.status.selectedCategories?.includes('groceries')||!word(g.grantRevision)||!normalizeZone(g.status.timeZone))fail('insufficient_scope',403);return {uid:ownerUid,provider:'native',revision:g.grantRevision,timeZone:g.status.timeZone}};
   const who=groceryAuthorization(grant);if(!['all','open','checked'].includes(filter))fail();
   const snap=await snapshot({type:'add_grocery'}),{rows}=groceryRows(snap.rawGroceries);
   if(!same(who,groceryAuthorization(await recheck())))fail('review_permission_changed',409);
   const selected=rows.filter(r=>filter==='all'||r.checked===(filter==='checked'));
   return {readOnly:true,list:'Groceries',filter,total:rows.length,open:rows.filter(r=>!r.checked).length,checked:rows.filter(r=>r.checked).length,items:selected.slice(0,120).map(({name,quantity,category,checked})=>({name,quantity,category,checked})),truncated:selected.length>120};
  },
  async preview(grant,command,recheck,previous=null){
   const who=authorized(grant,command),now=clock(),today=ownerToday(now,who.timeZone),normalized=normalize(command,today);await quota(who,'preview',now);
   const snap=await snapshot(normalized);
   if(previous&&(previous.today!==today||digest(planFor(snap,previous.command,previous.recordId,today))!==previous.planHash))fail('planner_changed_review_again',409);
   const id=randomUUID(),plan=planFor(snap,normalized,id,today),reviewId=randomBytes(32).toString('base64url'),expiresAt=now+REVIEW_MS;
   if(!same(who,authorized(await recheck(),normalized)))fail('review_permission_changed',409);
   if(!await store.write('code/'+reviewId,{kind:'assistant-action-review',who,recordId:id,commandHash:digest(normalized),planHash:digest(plan),today,exp:expiresAt,used:false},0))fail('temporarily_unavailable',503);
   return {state:'review_required',reviewId,command:normalized,preview:plan.summary,expiresAt,readOnlyPreview:true,confirmationRequired:true,notice:'Nothing changed. Show this exact action and date to the user, then wait for explicit confirmation before committing.'}
  },
  // Only the native owner may retire an exact review for revision/discard.
  // Claim with the same CAS key used by confirmation, so old reviews are never reusable.
  async retireDraft(grant,{reviewId,command},recheck,{discard=false}={}){
   const who=authorized(grant,command),now=clock(),today=ownerToday(now,who.timeZone);
   if(who.provider!=='native'||grant.status.contextPlanning!==true||!['plan_workout','plan_meals','replace_planned_meals','plan_weekly_meals','plan_weekly_workouts'].includes(command.type)||!word(reviewId))fail('insufficient_write_permission',403);
   const normalized=normalize(command,today),key='code/'+reviewId,row=await store.read(key),r=row?.value;
   if(!r||r.kind!=='assistant-action-review'||r.used||r.exp<=now||r.today!==today||!map(r.who)||!same(who,r.who)||r.commandHash!==digest(normalized)||!safeId(r.recordId))fail('review_invalid_expired_or_used',409);
   if(!same(who,authorized(await recheck(),normalized))||clock()>=r.exp)fail('review_permission_changed',409);
   if(!await store.write(key,{kind:r.kind,used:true,exp:r.exp},row.generation))fail('review_invalid_expired_or_used',409);
   if(!discard){
    const snap=await snapshot(normalized);
    if(digest(planFor(snap,normalized,r.recordId,today))!==r.planHash)fail('planner_changed_review_again',409);
    if(!same(who,authorized(await recheck(),normalized)))fail('review_permission_changed',409);
   }
   return {command:normalized,today,recordId:r.recordId,planHash:r.planHash};
  },
  async confirm(grant,{reviewId,command,confirmed},recheck){
   const who=authorized(grant,command),now=clock(),today=ownerToday(now,who.timeZone);
   if(confirmed!==true||!word(reviewId))fail('confirmation_required');
   const normalized=normalize(command,today),key='code/'+reviewId,row=await store.read(key),r=row?.value;
   if(!r||r.kind!=='assistant-action-review'||r.used||r.exp<=now||r.today!==today||!map(r.who)||!same(who,r.who)||r.commandHash!==digest(normalized)||!safeId(r.recordId))fail('review_invalid_expired_or_used',409);
   const snap=await snapshot(normalized),plan=planFor(snap,normalized,r.recordId,today);
   if(digest(plan)!==r.planHash)fail('planner_changed_review_again',409);
   if(!same(who,authorized(await recheck(),normalized)))fail('review_permission_changed',409);
   // Claim before the only PATCH. Failed/unknown outcomes are never automatically retried.
   if(!await store.write(key,{kind:r.kind,used:true,exp:r.exp},row.generation))fail('review_invalid_expired_or_used',409);
   await quota(who,'commit',now);
   if(clock()>=r.exp||ownerToday(clock(),who.timeZone)!==today||!same(who,authorized(await recheck(),normalized)))fail('review_permission_changed',409);
   await patch(plan,snap.updateTime,clock());
   return {state:'saved',action:plan.summary,readOnly:false,notice:'Saved exactly this change in Basecamp. No other planner fields changed.'}
  }
 }
}
