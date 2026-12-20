import {initializeApp} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import {getAuth,inMemoryPersistence,setPersistence,signInWithPopup,GoogleAuthProvider,signOut,onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
const app=initializeApp({apiKey:"AIzaSyCe4b5NCWGqz6br51aLN2ahKDsAfOkJOc0",authDomain:"basecamp-app-beta.firebaseapp.com",projectId:"basecamp-app-beta",storageBucket:"basecamp-app-beta.firebasestorage.app",messagingSenderId:"252782198398",appId:"1:252782198398:web:06c21a1adad0fc5e00222f"},"basecamp-assistant-link-alpha");
const auth=getAuth(app),ISSUER='https://basecamp-ai-link-252782198398.web.app',API='https://us-central1-basecamp-app-beta.cloudfunctions.net/basecampAssistantLink';
const callbacks={chatgpt:'https://chatgpt.com/connector_platform_oauth_redirect',claude:'https://claude.ai/api/mcp/auth_callback'};
const names=Object.freeze({chatgpt:'ChatGPT',claude:'Claude'});
const modules=Object.freeze({
 life:['Life & tasks','Task titles, dates, habit outcomes and habit completion target'],
 fitness:['Fitness','Workout plans, recorded checked-set weight, reps, duration and distance, and workout and exercise goals'],
 nutrition:['Nutrition','Meal names, logged status, saved macros, ingredients, quantities, portions and nutrition targets (no recipe instructions)'],
 wellness:['Health & wellness','Recorded activity, sleep, heart and fitness metrics, trends and activity/sleep targets']
});
const el=id=>document.getElementById(id),status=t=>el('status').textContent=t;
const request=new URLSearchParams(location.hash.slice(1)).get('request');
history.replaceState(null,'',location.pathname);
let busy=false,context=null,sequence=0;
const node=(tag,cls,text)=>{const x=document.createElement(tag);if(cls)x.className=cls;if(text!==undefined)x.textContent=text;return x};
const button=(text,cls,run)=>{const b=node('button',cls,text);b.type='button';b.onclick=run;return b};
const selected=scope=>[...scope.querySelectorAll('input[type=checkbox]:checked')].map(x=>x.value).filter(k=>Object.hasOwn(modules,k));
const writeSelected=scope=>scope.querySelector('[data-write]')?.checked===true;
const same=(a,b)=>a.length===b.length&&a.every(x=>b.includes(x));
function syncControls(){
 for(const x of document.querySelectorAll('button,input[type=checkbox]'))x.disabled=busy||x.dataset.locked==='true';
 for(const scope of document.querySelectorAll('#consent,.permission-editor')){const w=scope.querySelector('[data-write]');if(w){const allowed=selected(scope).includes('life')&&(scope.id!=='consent'||context?.writeOffered===true);w.disabled=busy||!allowed;if(!allowed)w.checked=false;}}
 for(const editor of document.querySelectorAll('.permission-editor')){
  const save=editor.querySelector('button[data-save]');if(save)save.disabled=busy||!selected(editor).length||(same(selected(editor),JSON.parse(editor.dataset.original||'[]'))&&writeSelected(editor)===(editor.dataset.originalWrite==='true'));
 }
}
const setBusy=b=>{busy=b;syncControls()};
async function call(path,data){
 const user=auth.currentUser;if(!user)throw Error('Sign in to continue.');
 const token=await user.getIdToken(true);
 if(auth.currentUser!==user)throw Error('Account changed. Sign in again.');
 const res=await fetch(API+path,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},credentials:'omit',cache:'no-store',body:JSON.stringify(data),signal:AbortSignal.timeout(15000)});
 if(auth.currentUser!==user)throw Error('Account changed. Sign in again.');
 if(!res.ok){const e=Error(res.status===401?'This alpha requires the verified Basecamp owner. Sign in again if your session expired.':res.status===409?'This connection changed. Refresh the connection and try again.':res.status===503?'Connection service is temporarily unavailable.':'This connection request is invalid or expired. Start again from your assistant.');e.httpStatus=res.status;throw e}
 return res.json()
}
function validConnection(c){
 return c&&typeof c.writeEligible==='boolean'&&typeof c.writeLife==='boolean'&&(!c.writeLife||(c.writeEligible&&c.categories?.includes('life')))&&Object.hasOwn(names,c.provider)&&typeof c.linked==='boolean'&&Array.isArray(c.categories)&&new Set(c.categories).size===c.categories.length&&c.categories.every(k=>Object.hasOwn(modules,k))&&(c.linked?c.categories.length>0&&Number.isSafeInteger(c.expiresAt)&&/^[A-Za-z0-9_-]{43}$/.test(c.permissionRevision):c.categories.length===0)
}
function renderConnection(c){
 const card=node('article','provider'),head=node('div','provider-head'),title=node('h3','provider-name',names[c.provider]),badge=node('span',c.linked?'connection-state connected':'connection-state',c.linked?'Connected':'Not connected');
 head.append(title,badge);card.append(head);
 if(!c.linked){card.append(node('p','small','Connect from '+names[c.provider]+' using the server URL below.'));return card}
 const expires=new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'}).format(new Date(c.expiresAt));
 card.append(node('p','small',(c.writeLife?'Actions with confirmation':'Read-only')+' · Expires '+expires));
 const chips=node('div','permission-chips');for(const k of c.categories)chips.append(node('span','permission-chip',modules[k][0]));card.append(chips);
 const actions=node('div','provider-actions'),editor=node('div','permission-editor');editor.hidden=true;editor.dataset.original=JSON.stringify(c.categories);editor.dataset.originalWrite=String(c.writeLife);
 const manage=button('Manage permissions','secondary',()=>{
  for(const other of document.querySelectorAll('.permission-editor'))if(other!==editor){other.hidden=true;other.parentElement.querySelector('[data-manage]').setAttribute('aria-expanded','false')}
  const open=editor.hidden;editor.hidden=!open;manage.setAttribute('aria-expanded',String(open));if(open){for(const x of editor.querySelectorAll('input'))x.checked=x.dataset.write==='true'?c.writeLife:c.categories.includes(x.value);syncControls()}
 });
 manage.dataset.manage='true';manage.setAttribute('aria-expanded','false');
 const disconnect=button('Disconnect','danger',async()=>{
  if(busy||!confirm('Disconnect '+names[c.provider]+' from Basecamp? Access stops without affecting the other assistant.'))return;
  setBusy(true);try{await call('/link/disconnect',{provider:c.provider});await load();status(names[c.provider]+' disconnected.')}catch(e){status(e.message)}finally{setBusy(false)}
 });
 actions.append(manage,disconnect);card.append(actions);
 const fieldset=node('fieldset','permission-fields'),legend=node('legend','', 'Modules shared with '+names[c.provider]);fieldset.append(legend);
 for(const [key,[name,description]] of Object.entries(modules)){
  const label=node('label','module-choice'),input=node('input');input.type='checkbox';input.value=key;input.checked=c.categories.includes(key);input.onchange=syncControls;
  const copy=node('span','module-copy');copy.append(node('strong','',name),node('span','',description));label.append(input,copy);fieldset.append(label)
 }
 editor.append(fieldset,node('p','small','Select at least one module. Access covers the last 90 days through 7 days ahead; no private notes, profile or body measurements. To remove all access, disconnect.'));
 if(c.writeEligible){
  const section=node('section','action-permission'),label=node('label','module-choice'),input=node('input'),copy=node('span','module-copy');input.type='checkbox';input.dataset.write='true';input.checked=c.writeLife;input.onchange=syncControls;copy.append(node('strong','','Allow Life actions with confirmation'),node('span','','Add dated to-dos, complete to-dos and check off due habits. The server cannot independently verify the conversation.'));label.append(input,copy);section.append(label);editor.append(section)
 }else editor.append(node('p','small','Read-only OAuth grant. Reconnect with the new scope to enable Life actions.'));
 const row=node('div','provider-actions'),cancel=button('Cancel','secondary',()=>{editor.hidden=true;manage.setAttribute('aria-expanded','false')}),save=button('Save permissions','',async()=>{
  if(busy)return;const categories=selected(editor),writeLife=writeSelected(editor);if(!categories.length||(same(categories,c.categories)&&writeLife===c.writeLife))return;
  const added=categories.filter(k=>!c.categories.includes(k));if((added.length||writeLife&&!c.writeLife)&&!confirm('Allow '+names[c.provider]+(added.length?' to also read '+added.map(k=>modules[k][0]).join(', '):'')+(writeLife&&!c.writeLife?(added.length?' and':' to')+' save confirmed Life actions':'')+' in your real Basecamp account?'))return;
  setBusy(true);
  try{
   const result=await call('/link/permissions',{provider:c.provider,categories,expectedRevision:c.permissionRevision,approved:true,consentVersion:3,writeLife,writeConsentVersion:1});
   if(!validConnection(result.connection)||result.connection.provider!==c.provider||!same(result.connection.categories,categories)||result.connection.writeLife!==writeLife)throw Error('Permissions could not be verified. Refresh the connection.');
   card.replaceWith(renderConnection(result.connection));status(names[c.provider]+' permissions updated.');
  }catch(e){if(e.httpStatus===409){await load();status(e.message)}else status(e.message)}finally{setBusy(false)}
 });save.dataset.save='true';save.disabled=true;row.append(cancel,save);editor.append(row);card.append(editor);return card
}
async function load(){
 const epoch=++sequence,user=auth.currentUser;
 context=null;el('consent').hidden=true;el('connections').hidden=true;el('setup').hidden=true;el('account').hidden=!user;el('signin').hidden=!!user;el('list').replaceChildren();
 if(!user){status('');return}
 el('email').textContent=user.email||'Signed in';status('Checking connection…');
 try{
  if(request){
   const next=await call('/link/context',{request});if(epoch!==sequence||auth.currentUser!==user)return;
   if(!Object.hasOwn(names,next.provider)||next.consentVersion!==3||next.realDataEnabled!==true)throw Error('Unsupported assistant.');
   context=next;el('write-offer').hidden=next.writeOffered!==true;el('write-consent').checked=false;el('provider').textContent='Connect '+names[context.provider];el('consent').hidden=false
  }else{
   const {connections}=await call('/link/status',{});if(epoch!==sequence||auth.currentUser!==user)return;
   if(!Array.isArray(connections)||connections.length!==2||new Set(connections.map(c=>c?.provider)).size!==2||connections.some(c=>!validConnection(c)))throw Error('Could not verify assistant connections. Sign in again or update the backend.');
   for(const c of connections)el('list').append(renderConnection(c));
   el('connections').hidden=false;el('setup').hidden=false;
  }status('')
 }catch(e){if(epoch===sequence)status(e.message)}finally{syncControls()}
}
async function decide(approved){
 if(busy||!context)return;setBusy(true);
 try{
  const categories=approved?selected(el('consent')):[];
  if(approved&&!categories.length)throw Error('Select at least one module to authorize.');
  const result=await call('/link/decide',{request,approved,categories,consentVersion:3,writeLife:approved&&context.writeOffered===true&&writeSelected(el('consent')),writeConsentVersion:1}),url=new URL(result.redirect);
  const allowed=new URL(callbacks[context.provider]);if(url.origin!==allowed.origin||url.pathname!==allowed.pathname||url.hash||url.username||url.password||url.searchParams.get('iss')!==ISSUER)throw Error('Unexpected callback; stop and retry.');
  location.replace(url.href)
 }catch(e){status(e.message);setBusy(false)}
}
for(const x of el('consent').querySelectorAll('input[type=checkbox]'))x.onchange=syncControls;
el('approve').onclick=()=>decide(true);el('deny').onclick=()=>decide(false);
el('google').onclick=async()=>{if(busy)return;setBusy(true);try{const provider=new GoogleAuthProvider();provider.setCustomParameters({prompt:'select_account'});await signInWithPopup(auth,provider)}catch{status('Google sign-in did not finish. Try again in your browser.')}finally{setBusy(false)}};
el('logout').onclick=async()=>{if(!busy)await signOut(auth)};
el('refresh').onclick=async()=>{if(busy)return;setBusy(true);try{await load()}finally{setBusy(false)}};
el('copy-url').onclick=async()=>{try{await navigator.clipboard.writeText(el('server-url').value);status('MCP server URL copied.')}catch{el('server-url').focus();el('server-url').select();status('Select and copy the server URL.')}};
try{await setPersistence(auth,inMemoryPersistence);onAuthStateChanged(auth,()=>load());el('google').disabled=false}catch{status('Secure sign-in could not start. Reopen this page in your browser.')}
