import {createHash} from 'node:crypto';
const uidOK=v=>typeof v==='string'&&/^[-A-Za-z0-9_]{1,128}$/.test(v)&&!['__proto__','constructor','prototype'].includes(v);
const emailOK=v=>typeof v==='string'&&v.length<=254&&/^[^@\s]+@[^@\s]+$/.test(v)&&v===v.toLowerCase();
const word=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{43}$/.test(v);
export const inviteKey=uid=>{if(!uidOK(uid))throw Error('Invalid invitation identity');return 'invite/'+createHash('sha256').update('assistant-invite-v1\0'+uid).digest('base64url')};
export function firebaseIdentity(auth,ownerEmail,ownerUid,clock=Date.now,{readInvite=async()=>null}={}){
 if(!emailOK(ownerEmail)||!uidOK(ownerUid)||typeof readInvite!=='function')throw Error('Verified alpha owner required');
 const policy=async uid=>{
  if(!uidOK(uid))return null;
  if(uid===ownerUid)return {email:ownerEmail,accountMode:'owner',enrollment:'owner'};
  const row=await readInvite(inviteKey(uid)),r=row?.value;
  if(!r||r.version!==1||r.active!==true||r.uid!==uid||!emailOK(r.email)||!word(r.enrollment)||!['read-only','confirmed'].includes(r.mode)||!Number.isSafeInteger(r.expiresAt)||r.expiresAt<=clock())return null;
  return {email:r.email,accountMode:r.mode,enrollment:r.enrollment,accessUntil:r.expiresAt};
 };
 const allowed=(u,email)=>u&&!u.disabled&&u.emailVerified===true&&typeof u.email==='string'&&u.email.toLowerCase()===email;
 async function verifyToken(token,recent){
   try{
    const x=await auth.verifyIdToken(token,true);
    if(!uidOK(x.uid)||x.firebase?.tenant||x.email_verified!==true||!['google.com','password'].includes(x.firebase?.sign_in_provider)||!Number.isInteger(x.auth_time)||x.auth_time<=0||recent&&x.auth_time*1000<clock()-15*60000||x.auth_time*1000>clock()+60000)return null;
    const p=await policy(x.uid);
    if(!p||!recent&&p.accountMode!=='owner'||String(x.email).toLowerCase()!==p.email)return null;
    const u=await auth.getUser(x.uid);if(!allowed(u,p.email))return null;
    if(!recent){const since=Date.parse(u.tokensValidAfterTime);if(!Number.isFinite(since)||x.auth_time*1000<since)return null}
    return {uid:x.uid,email:x.email,authTime:x.auth_time,accountMode:p.accountMode,enrollment:p.enrollment,...(p.accessUntil?{accessUntil:p.accessUntil}:{})}
   }catch{return null}
  }
 return {
  async verify(token){return verifyToken(token,true)},
  // Native requests reuse the current verified owner session; connector registration
  // retains its independent 15-minute recent-auth policy.
  async verifyNative(token){return verifyToken(token,false)},
  async active(uid,authTime,enrollment,accountMode){
   try{
    const p=await policy(uid);if(!p)return false;
    // Legacy owner grants stay valid. Every invite must match its current
    // random enrollment epoch, so revoking/reinviting cannot revive old tokens.
    if(p.accountMode==='owner' ? (enrollment!==undefined&&enrollment!=='owner'||accountMode!==undefined&&accountMode!=='owner') : (enrollment!==p.enrollment||accountMode!==p.accountMode))return false;
    const u=await auth.getUser(uid),validSince=Date.parse(u.tokensValidAfterTime);
    return !!(allowed(u,p.email)&&Number.isFinite(validSince)&&Number.isInteger(authTime)&&authTime*1000>=validSince)
   }catch{return false}
  }
 }
}
