import {initializeApp} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import {getAuth,inMemoryPersistence,setPersistence,signInWithPopup,GoogleAuthProvider,signOut,onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
const app=initializeApp({apiKey:"AIzaSyCe4b5NCWGqz6br51aLN2ahKDsAfOkJOc0",authDomain:"basecamp-app-beta.firebaseapp.com",projectId:"basecamp-app-beta",storageBucket:"basecamp-app-beta.firebasestorage.app",messagingSenderId:"252782198398",appId:"1:252782198398:web:06c21a1adad0fc5e00222f"},"basecamp-assistant-link-alpha");
const auth=getAuth(app),ISSUER='https://basecamp-ai-link-252782198398.web.app',API='https://us-central1-basecamp-app-beta.cloudfunctions.net/basecampAssistantLink';
const callbacks={chatgpt:'https://chatgpt.com/connector_platform_oauth_redirect',claude:'https://claude.ai/api/mcp/auth_callback'};
const names={chatgpt:'ChatGPT',claude:'Claude'};
const el=id=>document.getElementById(id),status=t=>el('status').textContent=t;
const request=new URLSearchParams(location.hash.slice(1)).get('request');
history.replaceState(null,'',location.pathname);
let busy=false,context=null;
const setBusy=b=>{busy=b;for(const x of document.querySelectorAll('button'))x.disabled=b};
async function call(path,data){
 if(!auth.currentUser)throw Error('Sign in to continue.');
 const token=await auth.currentUser.getIdToken(true);
 const res=await fetch(API+path,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},credentials:'omit',cache:'no-store',body:JSON.stringify(data),signal:AbortSignal.timeout(15000)});
 if(!res.ok)throw Error(res.status===401?'This alpha requires the verified Basecamp owner. Sign in again if your session expired.':res.status===503?'Connection service is temporarily unavailable.':'This connection request is invalid or expired. Start again from your assistant.');
 return res.json()
}
async function load(){
 context=null;el('consent').hidden=true;el('connections').hidden=true;el('account').hidden=!auth.currentUser;el('signin').hidden=!!auth.currentUser;
 if(!auth.currentUser){status('');return}
 el('email').textContent=auth.currentUser.email||'Signed in';
 try{
  if(request){context=await call('/link/context',{request});if(!names[context.provider]||context.consentVersion!==2||context.realDataEnabled!==true)throw Error('Unsupported assistant.');el('provider').textContent='Connect '+names[context.provider];el('consent').hidden=false}
  else{
   const {connections}=await call('/link/status',{});const list=el('list');list.replaceChildren();
   for(const c of connections){if(!names[c.provider])continue;const row=document.createElement('div');row.className='row provider';const div=document.createElement('div'),name=document.createElement('strong'),detail=document.createElement('p');name.textContent=names[c.provider];detail.textContent=c.linked?'Connected · read-only: '+c.categories.join(', '):'Not connected';div.append(name,detail);row.append(div);
    if(c.linked){const b=document.createElement('button');b.className='secondary';b.textContent='Disconnect';b.onclick=async()=>{if(busy||!confirm('Disconnect '+names[c.provider]+' from Basecamp?'))return;setBusy(true);try{await call('/link/disconnect',{provider:c.provider});await load();status(names[c.provider]+' disconnected.')}catch(e){status(e.message)}finally{setBusy(false)}};row.append(b)}list.append(row)}
   el('connections').hidden=false
  }status('')
 }catch(e){status(e.message)}
}
async function decide(approved){
 if(busy||!context)return;setBusy(true);
 try{
  const categories=approved?[...document.querySelectorAll('fieldset input:checked')].map(x=>x.value):[];
  if(approved&&!categories.length)throw Error('Select at least one module to authorize.');
  const result=await call('/link/decide',{request,approved,categories,consentVersion:2}),url=new URL(result.redirect);
  const allowed=new URL(callbacks[context.provider]);if(url.origin!==allowed.origin||url.pathname!==allowed.pathname||url.hash||url.username||url.password||url.searchParams.get('iss')!==ISSUER)throw Error('Unexpected callback; stop and retry.');
  location.replace(url.href)
 }catch(e){status(e.message);setBusy(false)}
}
el('approve').onclick=()=>decide(true);el('deny').onclick=()=>decide(false);
el('google').onclick=async()=>{if(busy)return;setBusy(true);try{const provider=new GoogleAuthProvider();provider.setCustomParameters({prompt:'select_account'});await signInWithPopup(auth,provider)}catch{status('Google sign-in did not finish. Try again in your browser.')}finally{setBusy(false)}};
el('logout').onclick=async()=>{await signOut(auth)};
try{await setPersistence(auth,inMemoryPersistence);onAuthStateChanged(auth,()=>load());el('google').disabled=false}catch{status('Secure sign-in could not start. Reopen this page in your browser.')}
