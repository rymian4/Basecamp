'use strict';
class GateError extends Error{constructor(code,message){super(message);this.code=code}}
const fail=(code,message)=>{throw new GateError(code,message)};
const exact=(x,keys)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&[Object.prototype,null].includes(Object.getPrototypeOf(x))&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const METHODS=['google.com','password'];
async function verifyOwner(auth,uid,lookup,now){
 if(typeof uid!=='string'||!/^[-_a-zA-Z0-9]{1,128}$/.test(uid))fail('failed-precondition','Owner-only catalog test is not configured.');
 if(!auth?.uid)fail('unauthenticated','Sign in with your existing Basecamp account.');
 const t=auth.token||{};
 if(auth.uid!==uid||t.email_verified!==true||!METHODS.includes(t.firebase?.sign_in_provider)||typeof t.email!=='string'||!Number.isFinite(t.auth_time)||t.auth_time*1000>now+30000||now-t.auth_time*1000>30*60000)fail('permission-denied','Sign in again with the verified Basecamp owner account.');
 let user;try{user=await lookup(uid)}catch{fail('permission-denied','Unable to verify the Basecamp owner account.')}
 const revoked=Date.parse(user?.tokensValidAfterTime||'');
 if(!user||user.uid!==uid||user.disabled===true||user.emailVerified!==true||typeof user.email!=='string'||user.email.trim().toLowerCase()!==t.email.trim().toLowerCase()||!user.providerData?.some(p=>METHODS.includes(p?.providerId))||(Number.isFinite(revoked)&&t.auth_time*1000<revoked))fail('permission-denied','Use the verified Basecamp owner account.');
}
function requestData(data){
 if(exact(data,['op'])&&data.op==='availability')return {op:'availability'};
 if(exact(data,['op','consent','zip'])&&data.op==='locations'&&data.consent===true&&typeof data.zip==='string'&&/^\d{5}$/.test(data.zip))return {op:'locations',zip:data.zip};
 if(exact(data,['op','consent','locationId','term'])&&data.op==='products'&&data.consent===true&&typeof data.locationId==='string'&&/^\d{1,32}$/.test(data.locationId)&&typeof data.term==='string'&&data.term.trim().length>=2&&data.term.trim().length<=80&&!/[\u0000-\u001f\u007f]/.test(data.term))return {op:'products',locationId:data.locationId,term:data.term.trim()};
 fail('invalid-argument','Choose an explicit read-only store or product search.');
}
// Isolated owner-only in-memory quota, not a hard billing cap.
function createLimiter(clock=Date.now){
 let minute=-1,day=-1,m=0,d=0;
 return ()=>{const now=clock(),nextMinute=Math.floor(now/60000),nextDay=Math.floor(now/86400000);if(nextMinute!==minute){minute=nextMinute;m=0}if(nextDay!==day){day=nextDay;d=0}if(m>=12||d>=100)fail('resource-exhausted','Catalog test limit reached. Try again later.');m++;d++}
}
function makeHandler({ownerUid,lookup,catalog,clock=Date.now,limit=createLimiter(clock)}){
 return async req=>{
  await verifyOwner(req.auth,ownerUid(),lookup,clock());
  const data=requestData(req.data);
  if(data.op==='availability')return {available:true,mode:'owner-only-read',version:'12.3.1'};
  limit();
  // No provider call unless verified owner, strict input and positive consent.
  const adapter=catalog();
  if(data.op==='locations')return {mode:'owner-only-read',stores:await adapter.locations(data.zip),readAt:new Date(clock()).toISOString()};
  return {mode:'owner-only-read',locationId:data.locationId,products:await adapter.products(data.locationId,data.term),readAt:new Date(clock()).toISOString()};
 };
}
module.exports={GateError,verifyOwner,requestData,createLimiter,makeHandler};
