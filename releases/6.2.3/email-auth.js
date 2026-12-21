// Basecamp private beta email auth. Credentials are sent only to Firebase Auth.
export const supportedUser = user => !!(user?.uid && user.emailVerified === true &&
 Array.isArray(user.providerData) && user.providerData.some(p=>p?.providerId==='google.com'||p?.providerId==='password'));
const passwordUser = user => !!(user?.uid && user.emailVerified!==true &&
 Array.isArray(user.providerData) && user.providerData.some(p=>p?.providerId==='password'));
const emailValid = email => typeof email==='string' && email.length<=254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
function authMessage(error,mode){
 const code=String(error?.code||'');
 if(code==='auth/operation-not-allowed')return 'Email sign-in is not enabled yet. Ask your beta inviter.';
 if(code==='auth/too-many-requests')return 'Too many attempts. Please wait before trying again.';
 if(code==='auth/network-request-failed')return 'Connection unavailable. Try again.';
 if(mode==='create'&&code==='auth/weak-password')return 'Choose a stronger password.';
 if(mode==='create')return 'Could not create the account. If you already have one, sign in or reset your password. If you used Google, continue with Google.';
 if(mode==='verify')return 'Could not check or send verification. Please try again.';
 if(mode==='reset')return 'Could not request a reset. Please try again later.';
 return 'Sign-in did not complete. Check your email and password, or reset your password.';
}
export function mountEmailAuth(host,auth,sdk,{allowCreate=false,status=()=>{},onBusy=()=>{},onVerified=()=>{}}={}){
 if(!host)return null;
 host.innerHTML='<div data-email-ui="entry"><button type="button" data-email-ui="open" class="bc-email-secondary">Continue with email</button>'+
 '<form data-email-ui="form" class="bc-email-form" hidden><label>Email address<input data-email-ui="email" type="email" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="254" required></label>'+
 '<label>Password<input data-email-ui="password" type="password" autocomplete="current-password" required></label><button type="submit" data-email-ui="submit" class="bc-email-primary">Sign in</button>'+
 '<button type="button" data-email-ui="reset" class="bc-email-link">Forgot password?</button>'+
 (allowCreate?'<button type="button" data-email-ui="toggle" class="bc-email-link">Create an account</button>':'')+'</form></div>'+
 '<div data-email-ui="verify" class="bc-email-verify" hidden><h3>Verify your email</h3><p>Open the verification link sent to your email, then come back here.</p><button type="button" data-email-ui="check" class="bc-email-primary">I’ve verified my email</button><button type="button" data-email-ui="resend" class="bc-email-link">Resend verification email</button></div>';
 const el=id=>host.querySelector('[data-email-ui="'+id+'"]');
 const entry=el('entry'),form=el('form'),email=el('email'),password=el('password'),submit=el('submit'),open=el('open'),reset=el('reset'),toggle=el('toggle'),verify=el('verify'),check=el('check'),resend=el('resend');
 let user=null,working=false,blocked=false,mode='sign-in',expanded=false;
 const clearPassword=()=>{password.value='';};
 function setMode(next){
  mode=next;clearPassword();password.autocomplete=mode==='create'?'new-password':'current-password';submit.textContent=mode==='create'?'Create account':'Sign in';
  if(toggle)toggle.textContent=mode==='create'?'Already have an account? Sign in':'Create an account';
  reset.hidden=mode==='create';
 }
 function render(next,externalBusy=false){
  const changed=user?.uid!==next?.uid;user=next;blocked=!!externalBusy;
  if(changed||user){clearPassword();expanded=false;setMode('sign-in');}
  const unverified=passwordUser(user);
  host.hidden=!!user&&!unverified;entry.hidden=!!user;verify.hidden=!unverified;form.hidden=!!user||!expanded;open.hidden=expanded;
  for(const control of [open,email,password,submit,reset,toggle,check,resend])if(control)control.disabled=working||blocked;
 }
 function current(uid){return !!uid&&auth.currentUser?.uid===uid;}
 async function perform(fn){
  if(working||blocked)return;
  working=true;onBusy(true);render(user,true);
  try{await fn();}finally{working=false;onBusy(false);render(user,false);}
 }
 open.addEventListener('click',()=>{if(working||blocked||user)return;expanded=true;form.hidden=false;open.hidden=true;email.focus();});
 if(toggle)toggle.addEventListener('click',()=>{if(working||blocked||user)return;setMode(mode==='create'?'sign-in':'create');status('');});
 form.addEventListener('submit',e=>{
  e.preventDefault();if(working||blocked||user)return;
  const address=email.value.trim(),secret=password.value,creating=mode==='create';
  if(!emailValid(address)||!secret){status('Enter a valid email address and password.',true);return;}
  if(creating&&secret.length<12){status('Use at least 12 characters for your password.',true);return;}
  clearPassword();
  return perform(async()=>{
   try{
    if(creating){
     status('Creating your account…');
     const result=await sdk.createUserWithEmailAndPassword(auth,address,secret);
     if(!current(result.user?.uid))return;
     try{await sdk.sendEmailVerification(result.user);if(current(result.user.uid))status('Verification email sent. Check your inbox or spam folder.');}
     catch{if(current(result.user.uid))status('Account created. Tap Resend verification email to finish.',true);}
    }else{
     status('Signing in…');
     await sdk.signInWithEmailAndPassword(auth,address,secret);
     // Auth observer takes over the verified or verification-needed screen.
    }
   }catch(error){status(authMessage(error,creating?'create':'sign-in'),true);}
  });
 });
 reset.addEventListener('click',()=>{
  if(working||blocked||user)return;
  const address=email.value.trim();if(!emailValid(address)){status('Enter the email address for your account first.',true);email.focus();return;}
  clearPassword();return perform(async()=>{
   try{await sdk.sendPasswordResetEmail(auth,address);status('If an account uses that email, a password reset link will be sent.');}
   catch(error){if(error?.code==='auth/user-not-found'){status('If an account uses that email, a password reset link will be sent.');return;}status(authMessage(error,'reset'),true);}
  });
 });
 resend.addEventListener('click',()=>{
  if(working||blocked||!passwordUser(user)||!current(user.uid))return;
  const target=user;
  return perform(async()=>{try{await sdk.sendEmailVerification(target);if(current(target.uid))status('Verification email sent. Check your inbox or spam folder.');}catch(error){if(current(target.uid))status(authMessage(error,'verify'),true);}});
 });
 check.addEventListener('click',()=>{
  if(working||blocked||!passwordUser(user)||!current(user.uid))return;
  const target=user;
  return perform(async()=>{
   try{
    await sdk.reload(target);if(!current(target.uid))return;
    if(target.emailVerified!==true){status('Your email is not verified yet. Open the link and try again.',true);return;}
    await sdk.getIdToken(target,true);if(!current(target.uid))return;
    if(!supportedUser(target))throw Error('unsupported');
    onVerified(auth.currentUser);
   }catch(error){if(current(target.uid))status(authMessage(error,'verify'),true);}
  });
 });
 return {render};
}
