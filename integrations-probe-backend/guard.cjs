'use strict';
class GateError extends Error{constructor(code,message){super(message);this.code=code}}
const fail=(code,message)=>{throw new GateError(code,message)};
const record=(x)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&[Object.prototype,null].includes(Object.getPrototypeOf(x));
const exact=(x,keys)=>record(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const VERIFY_METHODS=['google.com','password'];
async function verifyOwner(auth,ownerUid,lookup,now=Date.now()){
 if(typeof ownerUid!=='string'||!ownerUid.trim()||ownerUid.trim().length>128)fail('failed-precondition','Owner-only Apple test is not configured.');
 if(!auth?.uid)fail('unauthenticated','Sign in with your existing Basecamp account.');
 const t=auth.token||{},expected=ownerUid.trim();
 if(auth.uid!==expected||t.email_verified!==true||!VERIFY_METHODS.includes(t.firebase?.sign_in_provider)||typeof t.email!=='string'||!Number.isFinite(t.auth_time)||t.auth_time*1000>now+30000||now-t.auth_time*1000>20*60000)fail('permission-denied','Sign in again with the verified Basecamp owner account.');
 let user;try{user=await lookup(auth.uid)}catch{fail('permission-denied','Unable to verify access to the Basecamp owner account.')}
 const revokedAfter=Date.parse(user?.tokensValidAfterTime||'');
 if(!user||user.uid!==expected||user.disabled===true||user.emailVerified!==true||typeof user.email!=='string'||user.email.trim().toLowerCase()!==t.email.trim().toLowerCase()||!user.providerData?.some(p=>VERIFY_METHODS.includes(p?.providerId))||(Number.isFinite(revokedAfter)&&t.auth_time*1000<revokedAfter))fail('permission-denied','Use the verified Basecamp owner account.');
}
function requestData(data){
 if(exact(data,['op'])&&data.op==='availability')return {op:'availability'};
 if(!record(data)||!['discover','read'].includes(data.op))fail('invalid-argument','Choose a supported Apple test action.');
 const keys=['op','consent','email','password',...(data.op==='read'?['calendarIds']:[])];
 if(!exact(data,keys)||data.consent!==true||typeof data.email!=='string'||data.email.length>254||!(/^[^\s:@]+@[^\s:@]+\.[^\s:@]+$/).test(data.email.trim())||typeof data.password!=='string'||!(/^[a-z]{4}(?:-[a-z]{4}){3}$/i).test(data.password))fail('invalid-argument','Use an Apple app-specific password (four groups of four letters) and explicitly consent.');
 const result={op:data.op,email:data.email.trim(),password:data.password};
 if(data.op==='read'){
  if(!Array.isArray(data.calendarIds)||data.calendarIds.length<1||data.calendarIds.length>3||new Set(data.calendarIds).size!==data.calendarIds.length||data.calendarIds.some(x=>typeof x!=='string'||!/^[a-f0-9]{64}$/.test(x)))fail('invalid-argument','Select one to three discovered calendars.');
  result.calendarIds=[...data.calendarIds]
 }
 return result
}
// Per-instance throttle; no persistent storage or credential-dependent keys.
// An instance restart resets the quota, so it is not a hard billing cap.
function createLimiter(clock=()=>Date.now()){
 let minute=-1,day=-1,minuteCount=0,dayCount=0;
 return ()=>{const now=clock(),m=Math.floor(now/60000),d=Math.floor(now/86400000);if(m!==minute){minute=m;minuteCount=0}if(d!==day){day=d;dayCount=0}if(minuteCount>=3||dayCount>=20)fail('resource-exhausted','Alpha test limit reached. Try again later.');minuteCount++;dayCount++}
}
function makeHandler({ownerUid,lookup,adapter,clock=()=>Date.now(),limit=createLimiter(clock)}){
 return async request=>{
  await verifyOwner(request.auth,ownerUid(),lookup,clock());
  const data=requestData(request.data);
  if(data.op==='availability')return {available:true,version:'12.2',mode:'one-time-read',maxCalendars:3};
  limit();
  if(data.op==='discover')return {calendars:await adapter.listCalendars(data),mode:'one-time-read'};
  return adapter.readCalendars(data);
 }
}
module.exports={GateError,verifyOwner,requestData,createLimiter,makeHandler};
