// Alpha 11.1. A separate, session-only account, one user-requested server read,
// and a fresh offline planner in an opaque-origin sandbox. No production journal.
import {FRAME_PERMISSIONS,confirmedCopy,extractSnapshot,sandboxPage} from './alpha-sandbox.js?build=11.1.1';
const CONFIG={apiKey:"AIzaSyBpQ4-oBJxy9sZKvWzDkkIHVhwD_Fv-9tk",authDomain:"meal-planner-e6f56.firebaseapp.com",projectId:"meal-planner-e6f56",storageBucket:"meal-planner-e6f56.firebasestorage.app",messagingSenderId:"352648482315",appId:"1:352648482315:web:3e0bbf95531543b82a410e"};
const byId=id=>document.getElementById(id);
function status(message='',error=false){
 byId('status').textContent=message;
 byId('status').classList.toggle('error',error);
}
function start(app,auth,{onAuthStateChanged,signInWithPopup,GoogleAuthProvider,signOut},{getFirestore,doc,getDocFromServer}){
 let user=null,active=null,busy=false,away=false;
 const eligible=u=>!!(u?.uid&&u.emailVerified&&u.providerData?.some(p=>p.providerId==='google.com'));
 function display(){
  const viewing=!!active?.ready;
  document.body.classList.toggle('viewing',viewing);
  for(const id of ['brand','back','landing'])byId(id).hidden=viewing;
  for(const id of ['preview','toolbar'])byId(id).hidden=!viewing;
  byId('login').hidden=!!user;
  byId('login').disabled=busy;
  byId('logout').hidden=!user;
  byId('logout').disabled=busy;
  byId('account').hidden=!user;
  byId('account').textContent=user?.email||'';
  byId('load').hidden=!eligible(user)||!!active;
  byId('load').disabled=busy;
  byId('cancel').hidden=!active;
 }
 function clear(message='',error=false){
  const old=active;
  active=null;
  if(old){
   clearTimeout(old.timer);
   old.abort.abort();
   old.port?.close();
   old.frame?.remove();
   old.copy=null;
  }
  status(message,error);
  display();
 }
 function account(next){
  if(away)return;
  user=next;
  window.BasecampAccess?.bind(user?.uid);
  clear(user&&!eligible(user)?'Please sign out and choose a verified Google account.':'',!!user&&!eligible(user));
 }
 function current(request){
  if(away||active!==request)return false;
  if(auth.currentUser!==user||request.uid!==user?.uid||!eligible(user)){account(auth.currentUser);return false}
  return true;
 }
 function fail(request,message){
  if(current(request))clear(message||'Couldn’t open this copy. Try reloading the preview. Your saved planner is unchanged.',true);
 }
 // Accept a single port from this specific opaque-origin frame. No other
 // window, message or subsequent navigation gets the planner.
 window.addEventListener('message',e=>{
  const request=active;
  if(!request?.copy||!request.frame?.contentWindow||request.port||e.data!=='basecamp:preview-port'||e.source!==request.frame.contentWindow||
     e.origin!=='null'||e.ports?.length!==1||!current(request))return;
  const port=request.port=e.ports[0];
  port.onmessageerror=()=>fail(request);
  port.onmessage=event=>{
   if(!current(request))return;
   if(event.data!=='ready'||request.ready)return fail(request);
   clearTimeout(request.timer);
   request.ready=true;
   display();
   request.frame.focus();
  };
  try{port.postMessage(request.copy);request.copy=null}catch{fail(request)}
 });
 async function load(){
  if(busy||away||!eligible(user)||auth.currentUser!==user||active)return;
  const request=active={uid:user.uid,abort:new AbortController()};
  request.timer=setTimeout(()=>fail(request,'The preview took too long. Check your connection and try again.'),30000);
  display();
  status('Preparing the preview…');
  try{
   const response=await fetch('./alpha.html?build=11.1.1',{cache:'no-store',credentials:'omit',redirect:'error',signal:request.abort.signal});
   if(!response.ok)throw Error();
   const html=await extractSnapshot(await response.text());
   if(!current(request))return;
   const frame=request.frame=document.createElement('iframe');
   frame.title='Basecamp temporary planner';
   frame.referrerPolicy='no-referrer';
   frame.setAttribute('sandbox',FRAME_PERMISSIONS);
   frame.srcdoc=sandboxPage(html,location.origin);
   status('Loading your saved planner…');
   const snapshot=await getDocFromServer(doc(getFirestore(app),'users',request.uid,'planner','main'));
   if(!current(request))return;
   if(!snapshot.exists())return fail(request,'No saved planner was found for this account. Check which Google account you used in Basecamp.');
   request.copy=confirmedCopy(snapshot);
   byId('preview').appendChild(frame);
  }catch{
   fail(request,request.frame?'Couldn’t verify your saved planner. Check your account and connection, then try again.':'Couldn’t verify Alpha 11.1. Reload this page and try again.');
  }
 }
 byId('load').onclick=load;
 byId('refresh').onclick=()=>{
  if(!active?.ready||!confirm('Reload your saved planner and discard temporary changes?'))return;
  clear();load();
 };
 byId('cancel').onclick=byId('close').onclick=()=>{
  clear('Temporary copy closed.');
  byId('load').focus();
 };
 byId('login').onclick=async()=>{
  if(busy||user||away)return;
  busy=true;display();status('Waiting for Google…');
  try{
   const provider=new GoogleAuthProvider();
   provider.setCustomParameters({prompt:'select_account'});
   await signInWithPopup(auth,provider);
  }catch{status('Sign-in didn’t finish. Allow pop-ups in this browser and try again.',true)}
  finally{busy=false;display()}
 };
 byId('logout').onclick=async()=>{
  if(busy||!user||away)return;
  busy=true;
  clear('Signing out…');
  window.BasecampAccess?.bind(null);
  try{await signOut(auth)}
  catch{account(auth.currentUser);status('Sign-out didn’t finish. Please try again.',true)}
  finally{busy=false;display()}
 };
 window.addEventListener('pagehide',()=>{
  away=true;user=null;
  window.BasecampAccess?.bind(null);
  clear();
 });
 window.addEventListener('pageshow',e=>{
  if(e.persisted){away=false;account(auth.currentUser)}
 });
 onAuthStateChanged(auth,account,()=>{account(null);status('Can’t verify sign-in. Reload this page and try again.',true)});
}
async function initialize(){
 try{
  const [{initializeApp},authSdk,dbSdk]=await Promise.all([
   import('https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js'),
   import('https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js'),
   import('https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js')
  ]);
  const app=initializeApp(CONFIG,'basecamp-planner-preview-11');
  const auth=authSdk.initializeAuth(app,{persistence:authSdk.browserSessionPersistence,popupRedirectResolver:authSdk.browserPopupRedirectResolver});
  start(app,auth,authSdk,dbSdk);
 }catch{status('Sign-in is unavailable. Check your connection and reload this page.',true)}
}
initialize();
