// Alpha 11.2. Separate tab session, live reads, explicit review and transactional saves.
import {FRAME_PERMISSIONS,extractSnapshot,sandboxPage} from './alpha-sandbox.js?build=11.2';
import {readPlanner,equal,describeChanges,proposedPlanner,syncPlanner,draftText,recoverDraft} from './alpha-sync.js?build=11.2';
const CONFIG={apiKey:"AIzaSyBpQ4-oBJxy9sZKvWzDkkIHVhwD_Fv-9tk",authDomain:"meal-planner-e6f56.firebaseapp.com",projectId:"meal-planner-e6f56",storageBucket:"meal-planner-e6f56.firebasestorage.app",messagingSenderId:"352648482315",appId:"1:352648482315:web:3e0bbf95531543b82a410e"};
const byId=id=>document.getElementById(id);
function status(message='',error=false){
 byId('status').textContent=message;
 byId('status').classList.toggle('error',error);
}
function start(app,auth,{onAuthStateChanged,signInWithPopup,GoogleAuthProvider,signOut},{getFirestore,doc,getDocFromServer,onSnapshot,runTransaction,serverTimestamp}){
 let user=null,active=null,busy=false,away=false;
 const eligible=u=>!!(u?.uid&&u.emailVerified&&u.providerData?.some(p=>p.providerId==='google.com'));
 const review=byId('changes');
 const recoveryKey=uid=>'basecamp.alpha.draft.11.2:'+encodeURIComponent(uid);
 function readDraft(uid){try{return window.sessionStorage.getItem(recoveryKey(uid))}catch{return null}}
 function forget(uid){try{window.sessionStorage.removeItem(recoveryKey(uid))}catch{}}
 function remember(r){
  const text=draftText(r.uid,r.base,r.desired);
  r.noStorage=false;
  if(!text){forget(r.uid);return}
  try{
   window.sessionStorage.setItem(recoveryKey(r.uid),text);
   if(readDraft(r.uid)!==text)throw Error();
  }catch{forget(r.uid);r.noStorage=true}
 }
 function dirty(r){return r.invalid||!equal(r.base,r.desired)}
 function canLeave(){
  if(active?.saving)return false;
  return !active?.ready||!dirty(active)||confirm('Discard unsaved Alpha edits in this tab? Your live planner will stay unchanged.');
 }
 function problem(error){
  const code=String(error?.code||'').replace(/^firestore\//,'');
  switch(code){
   case 'conflict':return 'The same records changed elsewhere. Your draft is still here. Keep a copy before reloading, then reapply the conflicting edits.';
   case 'missing':return 'The cloud planner is missing. Alpha cannot overwrite or recreate it.';
   case 'planner-size':return 'This planner is too large to save safely. Reduce the changes or keep a copy.';
   case 'planner-invalid':return 'This edit has an unsupported format. Undo the last change or reload your planner.';
   case 'permission-denied':case 'unauthenticated':return 'Save was refused. Check your account. You can keep a copy of your edits.';
   case 'stale':return 'Your edits changed. Review them again before saving.';
   default:return 'Couldn’t confirm the save. Your draft is still here. Check your connection and try again.';
  }
 }
 function toolbar(r){
  const state=byId('sync-state'),changed=dirty(r),different=!equal(r.remote,r.base);
  state.textContent=r.saving?'Saving…':r.broken?'Editor stopped · Reload':r.invalid?r.warning:
   r.noStorage?'Unsaved · Keep tab open':changed?(r.warning?'Check draft':different?'Unsaved · Cloud updated':'Unsaved changes'):
   different?(r.saved?'Saved · Reload for updates':'Updates available'):r.offline?'Offline':r.saved?'Saved to Basecamp':'Alpha 11.2 · My data';
  state.toggleAttribute('data-warning',!!(r.invalid||r.broken||r.noStorage||r.warning||r.offline));
  byId('review').hidden=!changed||r.broken||r.invalid;
  for(const id of ['refresh','close','review','save','back-edit','backup'])byId(id).disabled=!!r.saving;
  byId('save').textContent=r.saving?'Saving…':'Save to Basecamp';
 }
 function watch(r){
  if(!onSnapshot)return;
  // A live edit can be in progress in the embedded screen. Never replace it
  // behind the user's back. Announce a fresh baseline and offer Reload.
  r.stop=onSnapshot(r.ref,{includeMetadataChanges:true},snap=>{
   if(!current(r)||snap.metadata?.hasPendingWrites)return;
   r.offline=!!snap.metadata?.fromCache;
   if(!r.offline){
    try{r.remote=readPlanner(snap)}catch{r.remote=null}
   }
   toolbar(r);
  },()=>{if(current(r)){r.offline=true;toolbar(r)}});
 }
 byId('forget').onclick=()=>{
  if(active||!user||!confirm('Discard this tab’s unsaved draft?'))return;
  forget(user.uid);display();status();
 };
 byId('review').onclick=()=>{
  const r=active;
  if(!r?.ready||r.invalid||r.broken||r.saving||!current(r)||!dirty(r)||review.open)return;
  r.reviewed=r.desired;
  byId('review-account').textContent=user.email||'Signed-in account';
  byId('review-info').textContent=equal(r.remote,r.base)?'These updates will appear in your live planner on all devices.':
   'Your planner changed elsewhere. Independent edits will be combined. Conflicting changes will stop the save.';
  const list=byId('change-list');list.replaceChildren();
  for(const [title,detail] of describeChanges(r.base,r.desired)){
   const li=document.createElement('li'),note=document.createElement('span');
   li.textContent=title;note.textContent=detail;li.appendChild(note);list.appendChild(li);
  }
  byId('problem').textContent=r.warning||(r.noStorage?'Draft recovery is unavailable. Keep this tab open until you save.':'');
  review.showModal();
 };
 byId('backup').onclick=()=>{
  const r=active;
  if(!r?.reviewed||!review.open||r.saving||!current(r))return;
  const url=URL.createObjectURL(new Blob([JSON.stringify({format:'basecamp-alpha-11.2-draft',data:r.reviewed},null,2)],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download='basecamp-draft-'+new Date().toISOString().slice(0,10)+'.json';
  document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
 };
 review.addEventListener('cancel',e=>{if(active?.saving)e.preventDefault()});
 byId('back-edit').onclick=()=>{if(!active?.saving)review.close()};
 byId('save').onclick=async()=>{
  const r=active;
  if(!r?.ready||!current(r)||r.invalid||r.broken||r.saving||!review.open||r.reviewed!==r.desired||!dirty(r))return;
  const desired=r.reviewed;
  r.saving=true;toolbar(r);byId('problem').textContent='';
  try{
   const result=await syncPlanner({db:r.db,ref:r.ref,runTransaction,serverTimestamp,
    base:r.base,desired,current:()=>current(r)&&!r.broken&&r.reviewed===desired});
   if(!current(r))return;
   // Subsequent edits originate in the visible frame, not the newly merged
   // cloud view. Retain its exact baseline until the user elects to reload.
   r.base=desired;r.remote=result.planner;r.saved=true;r.warning='';r.reviewed=null;
   remember(r);review.close();
  }catch(err){
   if(!current(r))return;
   r.warning=problem(err);
   byId('problem').textContent=r.warning;byId('problem').scrollIntoView({block:'nearest'});
   if(!r.reviewed)review.close();
  }finally{
   if(current(r)){r.saving=false;toolbar(r)}
  }
 };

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
  const restore=!!(eligible(user)&&readDraft(user.uid));
  byId('recovery').hidden=!restore||!!active;
  byId('load').textContent=restore?'Resume draft':'Load my planner';
  if(viewing)toolbar(active);
 }
 function clear(message='',error=false){
  const old=active;
  active=null;
  if(old){
   old.stop?.();
   if(review.open)review.close();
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
  if(user&&user.uid!==next?.uid)forget(user.uid);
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
  if(!current(request))return;
  if(request.ready){
   request.broken=true;request.frame.inert=true;request.reviewed=null;
   if(review.open&&!request.saving)review.close();
   toolbar(request);return;
  }
  clear(message||'Couldn’t open this copy. Reload the preview or resume your draft.',true);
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
   const msg=event.data;
   if(msg?.type==='edit'&&request.ready&&!request.broken){
    request.reviewed=null;
    if(review.open&&!request.saving)review.close();
    try{
     request.desired=proposedPlanner(request.opened,request.initial,msg.data,request.base);
     request.invalid=false;request.saved=false;request.warning='';
     remember(request);
    }catch(e){request.invalid=true;request.warning=problem(e)}
    toolbar(request);return;
   }
   if(request.ready||msg?.type!=='ready'||!equal(msg.data,request.opened))return fail(request);
   clearTimeout(request.timer);
   request.initial=msg.data;
   request.ready=true;
   if(request.resume)remember(request);
   display();watch(request);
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
   const response=await fetch('./alpha.html?build=11.2',{cache:'no-store',credentials:'omit',redirect:'error',signal:request.abort.signal});
   if(!response.ok)throw Error();
   const html=await extractSnapshot(await response.text());
   if(!current(request))return;
   const frame=request.frame=document.createElement('iframe');
   frame.title='Basecamp Alpha planner';
   frame.referrerPolicy='no-referrer';
   frame.setAttribute('sandbox',FRAME_PERMISSIONS);
   frame.srcdoc=sandboxPage(html,location.origin);
   status('Loading your saved planner…');
   request.db=getFirestore(app);
   request.ref=doc(request.db,'users',request.uid,'planner','main');
   const snapshot=await getDocFromServer(request.ref);
   if(!current(request))return;
   if(!snapshot.exists())return fail(request,'No saved planner was found for this account. Check which Google account you used in Basecamp.');
   const cloud=readPlanner(snapshot),draft=readDraft(request.uid);
   const {base,desired,conflict}=recoverDraft(draft,request.uid,cloud);
   request.base=base;request.desired=desired;request.remote=cloud;
   request.copy=request.opened=desired;
   request.resume=!!draft;request.warning=conflict?problem({code:'conflict'}):'';
   byId('preview').appendChild(frame);
  }catch{
   fail(request,readDraft(request.uid)?'Couldn’t load the saved planner with this draft. Check your connection and try again.':request.frame?'Couldn’t verify your saved planner. Check your account and connection, then try again.':'Couldn’t verify Alpha 11.2. Reload this page and try again.');
  }
 }
 byId('load').onclick=load;
 byId('refresh').onclick=()=>{
  if(!active?.ready||!canLeave())return;
  forget(active.uid);clear();return load();
 };
 byId('cancel').onclick=byId('close').onclick=()=>{
  if(!canLeave())return;
  if(active?.ready)forget(active.uid);
  clear('Planner closed.');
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
  if(busy||!user||away||!canLeave())return;
  busy=true;
  clear('Signing out…');
  window.BasecampAccess?.bind(null);
  try{await signOut(auth)}
  catch{account(auth.currentUser);status('Sign-out didn’t finish. Please try again.',true)}
  finally{busy=false;display()}
 };
 window.addEventListener('beforeunload',e=>{
  if(active?.ready&&(dirty(active)||active.saving)){e.preventDefault();e.returnValue=''}
 });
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
