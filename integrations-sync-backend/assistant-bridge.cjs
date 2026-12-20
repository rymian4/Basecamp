'use strict';
const {GateError}=require('./guard.cjs');
const {validateStored,assistantAccess}=require('./sync.cjs');
const {exact,dayOK,dayInZone,zoneOK,normalizeCommand}=require('./calendar-events.cjs');
const {boundedWindow}=require('./range.cjs');
const fail=(code='permission-denied')=>{throw new GateError(code,'Calendar access is unavailable or needs explicit authorization.')};
function makeBridge({ownerUid,lookup,store,adapter,clock=Date.now}){
 // Only a short-lived, cryptographically verified service identity may reach
 // this function. Caller UID is compared against the separately pinned owner.
 return async data=>{
  if(!data||typeof data.uid!=='string'||data.uid!==ownerUid()||!zoneOK(data.timeZone))fail();
  const user=await lookup(data.uid);if(!user||user.uid!==data.uid||user.disabled||!user.emailVerified)fail();
  const s=await store.read(),r=validateStored(s.record,data.uid);
  if(!r?.connected||!r.selected.length||!assistantAccess(r).read)fail('failed-precondition');
  const access=assistantAccess(r),creds={email:r.email,password:r.password},checkRevision=async()=>{if((await store.meta()).revision!==s.revision)fail('aborted')};
  const base=['op','uid','timeZone'];
  if(data.op==='read'&&exact(data,[...base,'from','days'])){
   if(!dayOK(data.from)||!Number.isInteger(data.days)||data.days<1||data.days>7)fail('invalid-argument');
   try{boundedWindow(data.from,data.days,clock())}catch{fail('invalid-argument')}
   const result=await adapter.readCalendars({...creds,timeZone:data.timeZone,calendarIds:r.selected.map(x=>x.id),from:data.from,days:data.days});
   await checkRevision();
   const limitDay=new Date(Date.parse(data.from)+data.days*86400000).toISOString().slice(0,10);
   let remaining=100,truncated=false;const sources=result.sources.map(src=>({id:src.id,name:src.name,provider:'apple',writeSelected:src.id===access.writeCalendarId,warnings:src.warnings,events:src.events.filter(e=>{
    if(e.allDay)return e.startDay<limitDay&&e.endDay>data.from;
    // The provider read is padded for offsets; remove events not overlapping the local calendar dates.
    const a=dayInZone(e.startAt,data.timeZone),b=dayInZone(Math.max(e.startAt,e.endAt-1),data.timeZone);
    return a<limitDay&&b>=data.from;
   }).filter(()=>{if(remaining<=0){truncated=true;return false}remaining--;return true}).map(e=>({eventId:e.id.split(':')[0],title:e.title,allDay:e.allDay,...(e.allDay?{start:e.startDay,end:e.endDay,date:e.startDay}:{start:new Date(e.startAt).toISOString(),end:new Date(e.endAt).toISOString(),date:dayInZone(e.startAt,data.timeZone)})}))}));
   return {category:'calendar',provider:'apple',readOnly:true,timeZone:data.timeZone,from:data.from,days:data.days,sources,truncated,coverage:'Selected calendars only. Recurrence coverage depends on Apple. All-day end dates are exclusive; timed events are UTC.'}
  }
  const keys=[...base,'command','operationId'];
  if(!(data.op==='preview'&&exact(data,keys)||data.op==='commit'&&exact(data,[...keys,'expected'])))fail('invalid-argument');
  if(!access.writeCalendarId||data.command?.calendarId!==access.writeCalendarId)fail();
  const command=normalizeCommand(data.command,data.timeZone,clock());
  if(typeof data.operationId!=='string'||!/^[a-f0-9]{32}$/.test(data.operationId))fail('invalid-argument');
  const args={...creds,command,operationId:data.operationId,timeZone:data.timeZone};
  if(data.op==='preview'){
   const reviewed=await adapter.previewCalendar(args);await checkRevision();
   return {command,...reviewed,connectionRevision:s.revision}
  }
  if(!data.expected||data.expected.connectionRevision!==s.revision||!data.expected.preview||!data.expected.proof)fail('aborted');
  return adapter.commitCalendar(args,data.expected,checkRevision)
 }
}
module.exports={makeBridge};
