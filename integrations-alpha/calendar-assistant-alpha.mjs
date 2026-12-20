import {initializeApp} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import {initializeAuth,inMemoryPersistence,browserPopupRedirectResolver,onAuthStateChanged,signInWithPopup,GoogleAuthProvider,signInWithEmailAndPassword,signOut} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import {getFunctions,httpsCallable} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-functions.js';
const app=initializeApp({apiKey:"AIzaSyCe4b5NCWGqz6br51aLN2ahKDsAfOkJOc0",authDomain:"basecamp-app-beta.firebaseapp.com",projectId:"basecamp-app-beta",appId:"1:252782198398:web:06c21a1adad0fc5e00222f"},'basecamp-calendar-assistant');
const auth=initializeAuth(app,{persistence:inMemoryPersistence,popupRedirectResolver:browserPopupRedirectResolver});
const endpoint=httpsCallable(getFunctions(app,'us-central1'),'basecampAppleCalendarSync',{timeout:125000});
const el=id=>document.getElementById(id);let state=null,busy=false,epoch=0;
const tell=s=>el('status').textContent=s;
function controls(){
 const ready=!!state?.connected&&Array.isArray(state.selected)&&state.selected.length>0;
 el('permissions').hidden=!ready;
 el('write-calendar').disabled=busy||!el('allow-read').checked;
 if(!el('allow-read').checked)el('write-calendar').value='';
 for(const k of ['save','disable','allow-read'])el(k).disabled=busy||!ready;
 for(const k of ['google','logout','refresh'])el(k).disabled=busy;
}
function render(next){
 if(next?.available!==true||next.mode!=='persistent-owner-alpha'||typeof next.connected!=='boolean'||!/^\d{1,16}$/.test(next.revision)||!Array.isArray(next.selected)||!Array.isArray(next.calendars)||!next.assistantAccess||typeof next.assistantAccess.read!=='boolean'||next.assistantAccess.writeCalendarId!==null&&!/^[a-f0-9]{64}$/.test(next.assistantAccess.writeCalendarId))throw Error('Calendar access update not deployed or connection unavailable.');
 state=next;const selected=next.calendars.filter(c=>next.selected.some(x=>x.id===c.id));
 el('selected').textContent=selected.length?'Selected: '+selected.map(c=>c.name).join(', '):'Select calendars in Apple Calendar settings first.';
 el('allow-read').checked=next.assistantAccess.read;
 const none=new Option('None — read-only','');el('write-calendar').replaceChildren(none);
 for(const c of selected)el('write-calendar').append(new Option(c.name,c.id));
 el('write-calendar').value=next.assistantAccess.writeCalendarId||'';
 tell(!next.connected?'Connect Apple Calendar first.':!selected.length?'Choose selected calendars first.':next.assistantAccess.read?'Current assistant calendar access loaded.':'Assistant calendar access is off.');
 controls();
}
async function run(data){
 if(busy||!auth.currentUser)return;const current=auth.currentUser,stamp=++epoch;busy=true;controls();tell('Checking calendar access…');
 try{const res=await endpoint(data);if(stamp!==epoch||auth.currentUser!==current)return;render(res.data);if(data.op==='assistant-access')tell(res.data.assistantAccess.read?'Calendar access saved. Configure each assistant separately.':'Assistant calendar access is off.')}
 catch(e){if(stamp!==epoch)return;state=null;el('write-calendar').replaceChildren();tell('Could not verify the calendar connection. Refresh or sign in again. No retry of an uncertain change.')}
 finally{if(stamp===epoch){busy=false;controls()}}
}
function save(read,writeCalendarId){if(!state?.connected||busy)return;if(read&&!confirm(writeCalendarId?'Allow connected assistants to read your selected calendars and change single events on '+el('write-calendar').selectedOptions[0].text+' after confirmation?':'Allow connected assistants to read your selected calendar event titles and dates?'))return;void run({op:'assistant-access',revision:state.revision,read,writeCalendarId,confirmed:true})}
el('google').onclick=()=>signInWithPopup(auth,new GoogleAuthProvider()).catch(()=>tell('Google sign-in did not complete.'));
el('email-form').onsubmit=e=>{e.preventDefault();const password=el('password').value;el('password').value='';signInWithEmailAndPassword(auth,el('email').value,password).catch(()=>tell('Sign-in failed.'));};
el('logout').onclick=()=>signOut(auth);el('refresh').onclick=()=>run({op:'status'});
el('allow-read').onchange=controls;el('save').onclick=()=>save(el('allow-read').checked,el('allow-read').checked?el('write-calendar').value||null:null);
el('disable').onclick=()=>save(false,null);
onAuthStateChanged(auth,user=>{epoch++;state=null;busy=false;el('permissions').hidden=true;el('account').hidden=!user;el('signin').hidden=!!user;el('identity').textContent=user?.email||'';el('write-calendar').replaceChildren();controls();if(user)void run({op:'status'});else tell('Sign in to check your calendar access.');});
