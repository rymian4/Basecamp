export function firebaseIdentity(auth,ownerEmail,ownerUid,clock=Date.now){
 if(!/^[^@\s]+@[^@\s]+$/.test(ownerEmail)||!/^[-A-Za-z0-9_]{1,128}$/.test(ownerUid))throw Error('Verified alpha owner required');
 const allowed=u=>u&&!u.disabled&&u.emailVerified===true&&typeof u.email==='string'&&u.email.toLowerCase()===ownerEmail;
 return {
  async verify(token){
   try{
    const x=await auth.verifyIdToken(token,true);
    if(x.uid!==ownerUid||x.email_verified!==true||String(x.email).toLowerCase()!==ownerEmail||!['google.com','password'].includes(x.firebase?.sign_in_provider)||!Number.isInteger(x.auth_time)||x.auth_time*1000<clock()-15*60000||x.auth_time*1000>clock()+60000)return null;
    if(!allowed(await auth.getUser(x.uid)))return null;
    return {uid:x.uid,email:x.email,authTime:x.auth_time}
   }catch{return null}
  },
  async active(uid,authTime){
   try{if(uid!==ownerUid)return false;const u=await auth.getUser(uid),validSince=Date.parse(u.tokensValidAfterTime);return !!(allowed(u)&&Number.isFinite(validSince)&&Number.isInteger(authTime)&&authTime*1000>=validSince)}catch{return false}
  }
 }
}
