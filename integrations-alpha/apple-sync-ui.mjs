import {agenda,dayKey} from './calendars.mjs';
import {safeError} from './apple-probe-ui.mjs';
const mode='persistent-owner-alpha',palette={blue:'#245c9c',teal:'#20766e',gold:'#a56928',purple:'#7856a7',red:'#b33f51'};
const idOk=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
function validate(s){
 if(s?.available!==true||s.version!=='12.2.1'||s.mode!==mode||s.provider!=='apple'||typeof s.connected!=='boolean'||typeof s.cleanupPending!=='boolean'||typeof s.revision!=='string'||!/^(0|[1-9][0-9]{0,15})$/.test(s.revision)||!Array.isArray(s.calendars)||s.calendars.length>60||!s.calendars.every(c=>idOk(c?.id)&&c.provider==='apple'&&typeof c.name==='string'&&c.name.length<=100)||!Array.isArray(s.selected)||s.selected.length>3||!s.selected.every(c=>s.calendars.some(x=>x.id===c.id)&&Object.hasOwn(palette,c.color)))throw Error('Unsupported status');
 return s
}
export function mountAppleSync({doc,auth,call}){
 const by=id=>doc.getElementById('sync-'+id),node=(tag,cls,text)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
 let user=null,state=null,busy=false,generation=0,confirm=false;
 const tell=s=>{by('status').textContent=s};
 const clearEvents=()=>{by('events').replaceChildren();by('updated').textContent='';by('warnings').textContent=''};
 const clearPrivate=()=>{state=null;confirm=false;by('apple-email').value='';by('apple-password').value='';by('consent').checked=false;by('sources').replaceChildren();clearEvents()};
 const selection=()=>[...by('sources').querySelectorAll('input:checked')].map(x=>({id:x.value,color:x.closest('.sync-source').querySelector('select').value}));
 function controls(){
  by('auth').hidden=!!user;by('owner').hidden=!user;by('credentials').hidden=!state||state.connected||state.cleanupPending;
  by('connected').hidden=!state?.connected;by('cleanup').hidden=!state?.cleanupPending;by('agenda').hidden=!state?.connected||!state.selected.length;
  by('confirm').hidden=!confirm;
  for(const id of ['google','login','signout','retry','discover','disconnect','confirm-disconnect','cancel','refresh','cleanup-retry','clear'])by(id).disabled=busy;
  for(const id of ['apple-email','apple-password','consent'])by(id).disabled=busy||by('credentials').hidden;
  by('connect').disabled=busy||by('credentials').hidden||!by('consent').checked;
  const selected=selection();
  by('save').disabled=busy||selected.length>3||JSON.stringify(selected)===JSON.stringify(state?.selected);
  for(const input of by('sources').querySelectorAll('input,select'))input.disabled=busy||(input.tagName==='INPUT'&&!input.checked&&selected.length>=3)
 }
 function show(s){
  state=validate(s);confirm=false;by('sources').replaceChildren();
  for(const [i,c] of s.calendars.entries()){
   const row=node('div','sync-source'),label=node('label'),input=node('input'),select=node('select'),existing=s.selected.find(x=>x.id===c.id);
   input.type='checkbox';input.value=c.id;input.checked=!!existing;input.onchange=controls;label.append(input,node('span','',c.name));
   select.setAttribute('aria-label','Color for '+c.name);
   for(const color of Object.keys(palette)){const option=node('option','',color[0].toUpperCase()+color.slice(1));option.value=color;select.append(option)}
   select.value=existing?.color||Object.keys(palette)[i%Object.keys(palette).length];select.onchange=controls;
   row.append(label,select);by('sources').append(row)
  }
  controls()
 }
 function render(data){
  if(data?.mode!==mode||data.revision!==state.revision||!Array.isArray(data.sources)||data.sources.length!==state.selected.length)throw Error('Unsupported events');
  let skipped=0;const seen=new Set(),sources=data.sources.map(s=>{
   const source=state.calendars.find(c=>c.id===s.id),chosen=state.selected.find(c=>c.id===s.id);
   if(!source||!chosen||seen.has(s.id)||!Array.isArray(s.events)||s.events.length>600)throw Error('Unsupported events');
   seen.add(s.id);skipped+=Object.values(s.warnings||{}).filter(Number.isSafeInteger).reduce((a,b)=>a+b,0);
   return {...source,selected:true,color:palette[chosen.color],mode:'private-test',events:s.events}
  });
  clearEvents();let day='';const items=agenda(sources,dayKey(),7);
  for(const i of items){
   if(i.day!==day){day=i.day;by('events').append(node('h3','event-date',new Date(day+'T12:00:00').toLocaleDateString(undefined,{weekday:'long',month:'short',day:'numeric'})))}
   const row=node('article','event'),dot=node('span','event-dot'),info=node('div','event-info');
   dot.style.backgroundColor=i.color;info.append(node('strong','',i.title),node('small','',(i.allDay?'All day':new Date(i.startAt).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'}))+' · '+i.sourceName));row.append(dot,info);by('events').append(row)
  }
  if(!items.length)by('events').append(node('p','','No supported events in the next seven days.'));
  by('updated').textContent='Last refreshed '+new Date().toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'});
  by('warnings').textContent=skipped?skipped+' entries skipped (recurring, unsupported, cancelled or duplicates).':'Read-only snapshot'
 }
 async function run(payload,{auto=false,message='Checking connection…'}={}){
  if(busy||!user)return;const ver=++generation;busy=true;controls();tell(message);
  try{
   const response=await call(payload);if(ver!==generation)return;
   if(payload.op==='refresh'){render(response);tell('Calendars refreshed.');return}
   clearEvents();show(response);
   tell(state.cleanupPending?'Connection cleanup needed.':state.connected?(state.selected.length?'Calendars saved.':'Connected. Choose calendars to display.'):(payload.op==='disconnect'?'Disconnected. Revoke the dedicated password in your Apple Account.':'Owner verified. Ready to connect.'));
   if(auto&&state.connected&&state.selected.length){busy=false;controls();await run({op:'refresh',revision:state.revision},{message:'Refreshing calendars…'})}
  }catch(e){
   if(ver!==generation)return;
   const code=String(e?.code||'');
   // Mutation outcome could be ambiguous. Require a new status before another mutation.
   if(payload.op!=='refresh'||code.endsWith('aborted')||code.endsWith('permission-denied')||code.endsWith('unauthenticated'))clearPrivate();
   else clearEvents();
   tell(code.endsWith('aborted')?'Connection changed. Check connection again.':payload.op==='status'?'Private connection did not respond. Check availability or sign in again.':safeError(e,payload.op==='refresh'?'read':payload.op)+' Check connection again before retrying.')
  }finally{if(ver===generation){busy=false;controls()}}
 }
 function status(){if(!user||busy)return;clearPrivate();void run({op:'status'},{auto:true})}
 function authChange(next){generation++;user=next;busy=false;clearPrivate();by('login-password').value='';by('account').textContent=user?'Signed in as '+(user.email||'Basecamp owner'):'';controls();if(user)status();else tell('Sign in to check the private connection.')}
 by('google').onclick=async()=>{busy=true;controls();try{await auth.google()}catch{tell('Google sign-in did not complete.')}finally{if(!user){busy=false;controls()}}};
 by('login-form').onsubmit=async e=>{e.preventDefault();if(busy)return;const address=by('login-email').value,password=by('login-password').value;by('login-password').value='';busy=true;controls();try{await auth.email(address,password)}catch{tell('Basecamp sign-in did not complete.')}finally{if(!user){busy=false;controls()}}};
 by('signout').onclick=async()=>{generation++;clearPrivate();controls();try{await auth.signout()}catch{tell('Sign-out did not complete. Close this page to discard the session.')}};
 by('retry').onclick=status;by('consent').onchange=controls;
 by('connect-form').onsubmit=e=>{e.preventDefault();if(!state||state.connected||busy||!by('consent').checked)return;const email=by('apple-email').value.trim(),password=by('apple-password').value;by('apple-password').value='';if(!/^[a-z]{4}(?:-[a-z]{4}){3}$/i.test(password)){tell('Use the Apple-generated app-specific password.');return}by('apple-email').value='';by('consent').checked=false;void run({op:'connect',revision:state.revision,email,password,consent:true},{message:'Verifying and saving your connection…'})};
 by('save').onclick=()=>void run({op:'select',revision:state.revision,selected:selection()},{auto:true,message:'Saving calendar selection…'});
 by('discover').onclick=()=>void run({op:'rediscover',revision:state.revision},{message:'Discovering calendars…'});
 by('refresh').onclick=()=>void run({op:'refresh',revision:state.revision},{message:'Refreshing calendars…'});
 by('disconnect').onclick=()=>{confirm=true;controls()};by('cancel').onclick=()=>{confirm=false;controls()};
 const disconnect=()=>void run({op:'disconnect',revision:state.revision,confirmed:true},{message:'Removing stored connection…'});
 by('confirm-disconnect').onclick=disconnect;by('cleanup-retry').onclick=()=>{if(state.connected){confirm=true;controls();by('confirm').scrollIntoView({block:'center'})}else disconnect()};
 by('clear').onclick=()=>{clearEvents();tell('Events cleared. Connection remains saved.')};
 auth.observe(authChange);
 return {leave(){generation++;clearPrivate();busy=false;controls()},restore(){if(user)status()}}
}
