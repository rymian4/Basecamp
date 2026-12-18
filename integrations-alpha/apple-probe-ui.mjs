import {agenda,dayKey} from './calendars.mjs';
export const safeError=(e,operation='availability')=>{
 const detail=e?.details,stages=['event-read','calendar-discovery'],reasons=['network-or-timeout','provider-denied','provider-http','unsupported-response'];
 if(stages.includes(detail?.stage)&&reasons.includes(detail?.reason)){
  const step=detail.stage==='event-read'?'Apple event read':'Apple calendar discovery';
  const explanation={'network-or-timeout':'could not reach Apple in time','provider-denied':'Apple denied the request','provider-http':'Apple returned an unexpected response','unsupported-response':'Apple returned an incomplete or unsupported response'}[detail.reason];
  const status=Number.isInteger(detail.status)&&detail.status>=100&&detail.status<=599?' (HTTP '+detail.status+')':'';
  return step+' failed: '+explanation+status+'. Try again or share this status.'
 }
 const code=String(e?.code||'');
 if(code.endsWith('permission-denied')||code.endsWith('unauthenticated'))return 'Access denied or Apple rejected the credentials. Verify your Basecamp owner account and app-specific password.';
 if(code.endsWith('invalid-argument'))return 'Check your Apple Account email, app-specific password and selected calendars.';
 if(code.endsWith('resource-exhausted'))return 'Test limit reached. Wait before trying again or select fewer calendars.';
 if(code.endsWith('failed-precondition'))return 'The test is not configured or the calendar list changed. Check availability or discover again.';
 return operation==='read'?'Calendar discovery succeeded, but the selected event read did not complete. Try again or share this status.':'The private test did not respond. The endpoint may not be deployed yet, or Apple may be temporarily unavailable.';
};
function validCalendarList(value){
 return Array.isArray(value)&&value.length<=60&&new Set(value.map(s=>s?.id)).size===value.length&&value.every(s=>s&&typeof s.id==='string'&&/^[a-f0-9]{64}$/.test(s.id)&&typeof s.name==='string'&&s.name.length<=100&&s.provider==='apple');
}
export function mountAppleProbe({doc,auth,call}){
 const by=id=>doc.getElementById(id),form=by('probe-form'),password=by('probe-apple-password'),email=by('probe-apple-email'),consent=by('probe-consent'),submit=by('probe-submit'),root=by('probe-sources'),status=by('probe-status'),results=by('probe-results');
 let user=null,available=false,stage='discover',allowed=[],busy=false,revision=0;
 const tell=s=>{status.textContent=s};
 const node=(tag,cls,text)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
 function clearEvents(){results.hidden=true;by('probe-events').replaceChildren();by('probe-warnings').textContent=''}
 function clearSelection(){allowed=[];root.replaceChildren();by('probe-select').hidden=true;stage='discover';by('probe-stage').textContent='Connect to Apple';submit.textContent='Discover calendars'}
 function clearPrivate(){password.value='';email.value='';consent.checked=false;clearSelection();clearEvents()}
 function selected(){return [...root.querySelectorAll('input:checked')].map(i=>i.value)}
 function controls(){
  by('probe-auth').hidden=!!user;by('probe-owner').hidden=!user;by('probe-credentials').hidden=!available;
  by('probe-google').disabled=busy;by('probe-login').disabled=busy;
  by('probe-retry').disabled=busy;by('probe-signout').disabled=busy;
  email.disabled=password.disabled=consent.disabled=busy||!available;
  const ids=selected();submit.disabled=busy||!available||!consent.checked||(stage==='read'&&(ids.length<1||ids.length>3));
  for(const x of root.querySelectorAll('input'))x.disabled=busy;
 }
 function renderSelection(calendars){
  clearSelection();allowed=calendars;stage='read';by('probe-stage').textContent='Select your calendars';submit.textContent='Read selected calendars';by('probe-select').hidden=false;
  for(const cal of calendars){
   const label=node('label','source'),checkbox=node('input');checkbox.type='checkbox';checkbox.value=cal.id;checkbox.onchange=controls;label.append(checkbox,node('span','',cal.name));root.append(label)
  }
 }
 function renderResults(data){
  clearEvents();
  if(!data||data.mode!=='one-time-read'||!Array.isArray(data.sources))throw Error('unsupported result');
  let skipped=0;const sourceList=data.sources.map(s=>{
   if(!allowed.some(a=>a.id===s.id)||!Array.isArray(s.events))throw Error('unsupported result');
   skipped+=Object.values(s.warnings||{}).filter(Number.isSafeInteger).reduce((a,b)=>a+b,0);
   return {id:s.id,name:allowed.find(a=>a.id===s.id).name,provider:'apple',selected:true,mode:'private-test',events:s.events}
  });
  const today=dayKey(),items=agenda(sourceList,today,7),content=by('probe-events');let day='';
  if(!items.length)content.append(node('p','','No supported events in the next seven days.'));
  for(const i of items){
   if(i.day!==day){day=i.day;content.append(node('h3','event-date',new Date(day+'T12:00:00').toLocaleDateString(undefined,{weekday:'long',month:'short',day:'numeric'})))}
   const row=node('article','event'),time=i.allDay?'All day':new Date(i.startAt).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'});
   row.append(node('strong','',i.title),node('small','',time+' · '+i.sourceName));content.append(row)
  }
  by('probe-warnings').textContent=skipped?skipped+' calendar entries skipped (recurring, unsupported, cancelled or duplicates).':'Calendar snapshot · No background sync';
  results.hidden=false;
 }
 async function availability(){
  if(!user)return;const ver=++revision;available=false;busy=true;clearPrivate();controls();tell('Checking owner-only endpoint…');
  try{const r=await call({op:'availability'});if(ver!==revision)return;if(r?.available!==true||r.version!=='12.2'||r.mode!=='one-time-read')throw Error('not configured');available=true;tell('Owner verified. You can proceed with a one-time Apple calendar test.')}
  catch(e){if(ver===revision)tell(safeError(e))}
  finally{if(ver===revision){busy=false;controls()}}
 }
 function authChange(next){
  revision++;user=next;available=false;busy=false;clearPrivate();by('probe-login-password').value='';
  by('probe-account').textContent=user?'Signed in as '+(user.email||'Basecamp account'):'';
  controls();if(user)void availability();else tell('Sign in to verify the private Alpha endpoint.');
 }
 by('probe-google').onclick=async()=>{if(busy)return;busy=true;controls();try{await auth.google()}catch{tell('Google sign-in did not complete. Try again in Safari.')}finally{if(!user){busy=false;controls()}}};
 by('probe-email-form').onsubmit=async e=>{e.preventDefault();if(busy)return;const address=by('probe-login-email').value,secret=by('probe-login-password').value;by('probe-login-password').value='';busy=true;controls();try{await auth.email(address,secret)}catch{tell('Basecamp sign-in did not complete.')}finally{if(!user){busy=false;controls()}}};
 by('probe-retry').onclick=availability;
 by('probe-signout').onclick=async()=>{revision++;clearPrivate();available=false;controls();try{await auth.signout()}catch{tell('Sign-out did not complete. Close this page to discard the session.')}};
 consent.onchange=controls;
 by('probe-clear').onclick=()=>{clearEvents();tell('Calendar events cleared.')};
 by('probe-rediscover').onclick=()=>{clearSelection();clearEvents();password.value='';controls();tell('Re-enter your app-specific password to discover calendars again.')};
 form.onsubmit=async e=>{
  e.preventDefault();if(!available||busy||!consent.checked)return;
  const secret=password.value,address=email.value.trim(),ids=selected();
  if(!/^[a-z]{4}(?:-[a-z]{4}){3}$/i.test(secret)){password.value='';tell('Enter the Apple-generated app-specific password, not your primary password.');return}
  if(stage==='read'&&(ids.length<1||ids.length>3))return;
  const op=stage==='read'?'read':'discover',ver=++revision;password.value='';consent.checked=false;busy=true;clearEvents();controls();tell(op==='discover'?'Discovering private calendars…':'Reading selected calendars…');
  try{
   const data=await call({op,email:address,password:secret,consent:true,...(op==='read'?{calendarIds:ids}:{})});
   if(ver!==revision)return;
   if(op==='discover'){
    if(!validCalendarList(data?.calendars)||data.mode!=='one-time-read')throw Error('unsupported response');
    if(!data.calendars.length){tell('No calendar collections were found.');return}
    renderSelection(data.calendars);tell(data.calendars.length+' calendars found. Choose which to read.');
   }else{renderResults(data);tell('Selected events loaded. Apple credential discarded.')}
  }catch(e){if(ver===revision)tell(safeError(e,op))}
  finally{if(ver===revision){busy=false;controls()}}
 };
 auth.observe(authChange);
 // pagehide also covers iOS back/forward cache. Require a fresh availability
 // check if this page is restored; never leave calendar contents in its DOM.
 const leave=()=>{revision++;available=false;busy=false;clearPrivate();controls()};
 return {leave,restore:()=>{if(user)void availability()}};
}
