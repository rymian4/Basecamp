'use strict';
const {randomUUID}=require('node:crypto');
const {verifyOwner,requestData,createLimiter,GateError}=require('./guard.cjs');
const {boundedWindow}=require('./range.cjs');
const VERSION='12.2.6',CONSENT_VERSION='12.2.1',MODE='persistent-owner-alpha';
const PALETTE=['blue','teal','gold','purple','red'];
const fail=(code,message)=>{throw new GateError(code,message)};
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&[Object.prototype,null].includes(Object.getPrototypeOf(x));
const exact=(x,keys)=>record(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const idOk=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const revOk=x=>typeof x==='string'&&/^(0|[1-9][0-9]{0,15})$/.test(x);
const validCalendars=x=>Array.isArray(x)&&x.length<=60&&new Set(x.map(c=>c?.id)).size===x.length&&x.every(c=>exact(c,['id','name','provider'])&&idOk(c.id)&&typeof c.name==='string'&&c.name.length<=100&&c.provider==='apple');
function validSelected(x,calendars){
 return Array.isArray(x)&&x.length<=3&&new Set(x.map(s=>s?.id)).size===x.length&&x.every(s=>exact(s,['id','color'])&&idOk(s.id)&&PALETTE.includes(s.color)&&calendars.some(c=>c.id===s.id))
}
const noAssistantAccess=()=>({read:false,writeCalendarId:null});
function assistantAccess(r){
 const a=r?.assistantAccess;if(a===undefined)return noAssistantAccess();
 if(!exact(a,['read','writeCalendarId'])||typeof a.read!=='boolean'||a.writeCalendarId!==null&&(!a.read||!idOk(a.writeCalendarId)||!r.selected?.some(s=>s.id===a.writeCalendarId)))fail('failed-precondition','Stored assistant calendar permission is invalid.');
 return a
}
function validateStored(s,ownerUid){
 if(s==null)return null;
 if(!record(s)||s.schema!==1||s.ownerUid!==ownerUid||s.provider!=='apple'||typeof s.connected!=='boolean'||typeof s.connectionId!=='string')fail('failed-precondition','Stored connection does not match this owner.');
 if(!s.connected)return s;
 if(s.consentVersion!==CONSENT_VERSION||!validCalendars(s.calendars)||!validSelected(s.selected,s.calendars))fail('failed-precondition','Stored connection is invalid.');
 requestData({op:'discover',email:s.email,password:s.password,consent:true});assistantAccess(s);
 return s
}
function parse(data,now){
 if(exact(data,['op'])&&data.op==='status')return data;
 if(!record(data)||!revOk(data.revision))fail('invalid-argument','Choose a valid connection action.');
 if(data.op==='connect'&&exact(data,['op','revision','email','password','consent'])&&data.consent===true){
  const {email,password}=requestData({op:'discover',email:data.email,password:data.password,consent:true});
  return {op:data.op,revision:data.revision,email,password}
 }
 if(data.op==='assistant-access'&&exact(data,['op','revision','read','writeCalendarId','confirmed'])&&data.confirmed===true&&typeof data.read==='boolean'&&(data.writeCalendarId===null||data.read&&idOk(data.writeCalendarId)))return data;
 if(data.op==='select'&&exact(data,['op','revision','selected'])&&Array.isArray(data.selected)&&data.selected.length<=3)return data;
 if(['refresh','rediscover'].includes(data.op)&&exact(data,['op','revision']))return data;
 if(data.op==='refresh'&&(exact(data,['op','revision','timeZone'])||exact(data,['op','revision','timeZone','from','days']))&&typeof data.timeZone==='string'&&data.timeZone.length<=100&&/^[A-Za-z0-9_+\/-]+$/.test(data.timeZone)){
  try{const timeZone=new Intl.DateTimeFormat('en',{timeZone:data.timeZone}).resolvedOptions().timeZone;if(Object.hasOwn(data,'from')){boundedWindow(data.from,data.days,now);return {op:data.op,revision:data.revision,timeZone,from:data.from,days:data.days}}return {op:data.op,revision:data.revision,timeZone}}catch{fail('invalid-argument','Choose a valid viewer timezone and calendar range.')}
 }
 if(data.op==='disconnect'&&exact(data,['op','revision','confirmed'])&&data.confirmed===true)return data;
 fail('invalid-argument','Choose a valid connection action.')
}
function publicState(s,cleanupPending=false){
 const r=s.record;
 return {available:true,version:VERSION,mode:MODE,provider:'apple',revision:s.revision,connected:r?.connected===true,connectionId:r?.connected?r.connectionId:null,calendars:r?.connected?r.calendars:[],selected:r?.connected?r.selected:[],assistantAccess:r?.connected?assistantAccess(r):noAssistantAccess(),cleanupPending}
}
function makeSync({ownerUid,lookup,store,adapter,clock=()=>Date.now(),limit=createLimiter(clock)}){
 return async req=>{
  const uid=ownerUid();await verifyOwner(req.auth,uid,lookup,clock());
  const data=parse(req.data,clock()),s=await store.read(),r=validateStored(s.record,uid.trim());
  if(data.op==='status')return publicState(s,await store.cleanupPending(s.revision));
  if(s.revision!==data.revision)fail('aborted','Connection changed. Check its current status before trying again.');
  const credentials=r?.connected?{email:r.email,password:r.password}:null;
  const save=async record=>{const result=await store.write(s.revision,record);return publicState(result,result.cleanupPending)};
  if(data.op==='disconnect')return save({schema:1,ownerUid:uid.trim(),provider:'apple',connected:false,connectionId:r?.connectionId||randomUUID()});
  if(data.op==='connect'){
   if(r?.connected)fail('failed-precondition','Disconnect the existing connection first.');
   if(await store.cleanupPending(s.revision))fail('failed-precondition','Remove the previous connection before connecting again.');
   limit();const {email,password}=data,calendars=await adapter.listCalendars({email,password});
   if(!validCalendars(calendars)||!calendars.length)fail('failed-precondition','No supported Apple calendars were discovered.');
   return save({schema:1,ownerUid:uid.trim(),provider:'apple',connectionId:randomUUID(),connected:true,consentVersion:CONSENT_VERSION,email,password,calendars,selected:[],connectedAt:new Date(clock()).toISOString()})
  }
  if(!credentials)fail('failed-precondition','Connect Apple Calendar first.');
  if(data.op==='assistant-access'){
   if(data.read&&!r.selected.length||data.writeCalendarId!==null&&!r.selected.some(x=>x.id===data.writeCalendarId))fail('invalid-argument','Choose selected calendars first.');
   const access={read:data.read,writeCalendarId:data.writeCalendarId};
   if(JSON.stringify(access)===JSON.stringify(assistantAccess(r)))return publicState(s,await store.cleanupPending(s.revision));
   return save({...r,assistantAccess:access})
  }
  if(data.op==='select'){
   if(!validSelected(data.selected,r.calendars))fail('invalid-argument','Choose up to three discovered calendars and supported colors.');
   return save({...r,assistantAccess:noAssistantAccess(),selected:data.selected.map(({id,color})=>({id,color}))})
  }
  if(data.op==='rediscover'){
   limit();const calendars=await adapter.listCalendars(credentials);
   if(!validCalendars(calendars))fail('unavailable','Apple returned an unsupported calendar list.');
   return save({...r,assistantAccess:noAssistantAccess(),calendars,selected:r.selected.filter(c=>calendars.some(x=>x.id===c.id))})
  }
  if(!r.selected.length)fail('failed-precondition','Select calendars before refreshing.');
  limit();const result=await adapter.readCalendars({...credentials,calendarIds:r.selected.map(x=>x.id),...(data.timeZone?{timeZone:data.timeZone}:{}),...(data.from?{from:data.from,days:data.days}:{})});
  if((await store.meta()).revision!==s.revision)fail('aborted','Connection changed. Check its current status before trying again.');
  // The adapter only returns sanitized event data from selected sources.
  return {mode:MODE,revision:s.revision,sources:result.sources,range:result.range}
 }
}
module.exports={makeSync,PALETTE,MODE,VERSION,validateStored,assistantAccess};
