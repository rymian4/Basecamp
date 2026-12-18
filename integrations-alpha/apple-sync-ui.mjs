import {calendarBoard} from './calendar-summary.mjs?v=12.2.5';
import {agenda,dayKey,shiftDay} from './calendars.mjs';
import {safeError} from './apple-probe-ui.mjs';
const mode='persistent-owner-alpha',palette={blue:'#245c9c',teal:'#20766e',gold:'#a56928',purple:'#7856a7',red:'#b33f51'};
const idOk=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
function validate(s){
 if(s?.available!==true||!['12.2.1','12.2.2'].includes(s.version)||s.mode!==mode||s.provider!=='apple'||typeof s.connected!=='boolean'||typeof s.cleanupPending!=='boolean'||typeof s.revision!=='string'||!/^(0|[1-9][0-9]{0,15})$/.test(s.revision)||!Array.isArray(s.calendars)||s.calendars.length>60||!s.calendars.every(c=>idOk(c?.id)&&c.provider==='apple'&&typeof c.name==='string'&&c.name.length<=100)||!Array.isArray(s.selected)||s.selected.length>3||!s.selected.every(c=>s.calendars.some(x=>x.id===c.id)&&Object.hasOwn(palette,c.color)))throw Error('Unsupported status');
 return s
}
export function mountAppleSync({doc,auth,call,initiallyVisible=true,onSnapshot=()=>{},onInvalidate=()=>{},onRevoke=()=>{}}){
 const by=id=>doc.getElementById('sync-'+id),node=(tag,cls,text)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
 let user=null,state=null,busy=false,generation=0,confirm=false,active=initiallyVisible,snapshot=null,selectedDay=null;
 const tell=s=>{by('status').textContent=s};
 const clearEvents=(preserveSummary=false)=>{if(!preserveSummary)onInvalidate();snapshot=null;by('events').replaceChildren();by('week')?.replaceChildren();selectedDay=null;if(by('range')?.value==='day')by('range').value='7';by('updated').textContent='';by('warnings').textContent='';by('warnings').hidden=true};
 const clearPrivate=(preserveSummary=false)=>{state=null;confirm=false;by('capabilities').hidden=true;by('apple-email').value='';by('apple-password').value='';by('consent').checked=false;by('login-email').value='';by('login-password').value='';by('sources').replaceChildren();if(by('manage'))by('manage').open=false;clearEvents(preserveSummary)};
 const selection=()=>[...by('sources').querySelectorAll('input:checked')].map(x=>({id:x.value,color:x.closest('.sync-source').querySelector('select').value}));
 function controls(){
  by('auth').hidden=!active||!!user;by('owner').hidden=!active||!user;by('credentials').hidden=!active||!state||state.connected||state.cleanupPending;
  by('connected').hidden=!active||!state?.connected;by('cleanup').hidden=!active||!state?.cleanupPending;by('agenda').hidden=!active||!state?.connected||!state.selected.length;
  by('confirm').hidden=!confirm;
  if(by('range'))by('range').disabled=busy;
  for(const id of ['google','login','signout','retry','discover','disconnect','confirm-disconnect','cancel','refresh','cleanup-retry','clear'])by(id).disabled=busy;
  for(const id of ['apple-email','apple-password','consent'])by(id).disabled=busy||by('credentials').hidden;
  by('connect').disabled=busy||by('credentials').hidden||!by('consent').checked;
  const selected=selection();
  by('save').disabled=busy||selected.length>3||JSON.stringify(selected)===JSON.stringify(state?.selected);
  for(const input of by('sources').querySelectorAll('input,select'))input.disabled=busy||(input.tagName==='INPUT'&&!input.checked&&selected.length>=3)
 }
 function show(s,op){
  state=validate(s);confirm=false;by('sources').replaceChildren();
  by('capabilities').hidden=state.version==='12.2.2';
  for(const [i,c] of s.calendars.entries()){
   const row=node('div','sync-source'),label=node('label'),input=node('input'),select=node('select'),existing=s.selected.find(x=>x.id===c.id);
   input.type='checkbox';input.value=c.id;input.checked=!!existing;input.onchange=controls;label.append(input,node('span','',c.name));
   select.setAttribute('aria-label','Color for '+c.name);
   for(const color of Object.keys(palette)){const option=node('option','',color[0].toUpperCase()+color.slice(1));option.value=color;select.append(option)}
   select.value=existing?.color||Object.keys(palette)[i%Object.keys(palette).length];select.onchange=controls;
   row.append(label,select);by('sources').append(row)
  }
  if(by('manage'))by('manage').open=!state.selected.length||op==='rediscover'||op==='connect';
  if(by('calendar-count'))by('calendar-count').textContent=state.selected.length+' selected';
  controls()
 }
 function render(data){
  if(data?.mode!==mode||data.revision!==state.revision||!Array.isArray(data.sources)||data.sources.length!==state.selected.length)throw Error('Unsupported events');
  let recurring=0,unsupported=0,limited=false;const seen=new Set(),sources=data.sources.map(s=>{
   const source=state.calendars.find(c=>c.id===s.id),chosen=state.selected.find(c=>c.id===s.id);
   if(!source||!chosen||seen.has(s.id)||!Array.isArray(s.events)||s.events.length>600)throw Error('Unsupported events');
   seen.add(s.id);recurring+=Number.isSafeInteger(s.warnings?.recurring)?s.warnings.recurring:0;unsupported+=Number.isSafeInteger(s.warnings?.unsupported)?s.warnings.unsupported:0;limited||=s.expansion==='ordinary-read';
   return {...source,selected:true,color:palette[chosen.color],mode:'private-test',events:s.events}
  });
  const priorSelection=by('range')?.value==='day'?selectedDay:null;
  clearEvents();if(priorSelection&&priorSelection>=dayKey()&&priorSelection<shiftDay(dayKey(),7)){selectedDay=priorSelection;by('range').value='day'}
  snapshot={sources,refreshedAt:Date.now(),partial:state.version==='12.2.1'||limited||recurring>0||unsupported>0};
  renderAgenda();onSnapshot(snapshot);
  const notices=[];if(state.version==='12.2.1')notices.push('Calendar backend update pending; recurring events are not expanded yet.');else if(limited)notices.push('Apple returned a limited calendar read.');if(recurring)notices.push(recurring+' recurring '+(recurring===1?'entry':'entries')+' could not be expanded.');if(unsupported)notices.push(unsupported+' unsupported '+(unsupported===1?'entry':'entries')+' omitted.');by('warnings').textContent=notices.join(' ');by('warnings').hidden=!notices.length;
 }
 function renderAgenda(){
  if(!snapshot||!active)return;by('events').replaceChildren();let day='';const today=dayKey(),mode=by('range')?.value||'7',range=mode==='7'?7:1,from=mode==='day'&&selectedDay>=today&&selectedDay<shiftDay(today,7)?selectedDay:today,items=agenda(snapshot.sources,from,range);
  if(by('week')){
   const strip=by('week');strip.replaceChildren();
   for(const d of calendarBoard(snapshot.sources,today)){
    const date=new Date(d.date+'T12:00:00'),button=node('button','calendar-day');
    button.type='button';button.dataset.calendarDay=d.date;button.setAttribute('aria-pressed',String(range===1&&d.date===from));button.setAttribute('aria-label',date.toLocaleDateString(undefined,{weekday:'long',month:'short',day:'numeric'})+', '+d.count+' events');
    button.append(node('small','',date.toLocaleDateString(undefined,{weekday:'short'})),node('strong','',String(date.getDate())),node('small','',d.count?String(d.count):'–'));
    button.onclick=()=>{selectedDay=d.date;by('range').value='day';renderAgenda();strip.querySelector('[aria-pressed=true]')?.focus({preventScroll:true})};strip.append(button)
   }
  }
  const time=t=>new Date(t).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'}),date=d=>new Date(d+'T12:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric'});
  const priorDay=d=>{const t=new Date(d+'T12:00:00Z');t.setUTCDate(t.getUTCDate()-1);return t.toISOString().slice(0,10)};
  const eventTime=i=>{
   if(i.allDay){const last=priorDay(i.endDay);return last>i.day?'All day · through '+date(last):'All day'}
   const from=dayKey(new Date(i.startAt)),to=dayKey(new Date(i.endAt));
   if(from<i.day)return 'Ongoing · until '+(to>i.day?date(to)+' ':'')+time(i.endAt);
   if(i.endAt===i.startAt)return time(i.startAt);
   return time(i.startAt)+' – '+(to>from?date(to)+' ':'')+time(i.endAt)
  };
  for(const i of items){
   if(i.day!==day){day=i.day;by('events').append(node('h3','event-date',(day===today?'Today · ':'')+new Date(day+'T12:00:00').toLocaleDateString(undefined,{weekday:'long',month:'short',day:'numeric'})))}
   const row=node('article','event'),dot=node('span','event-dot'),info=node('div','event-info');
   dot.style.backgroundColor=i.color;info.append(node('strong','',i.title),node('small','',eventTime(i)+' · '+i.sourceName));row.append(dot,info);by('events').append(row)
  }
  if(!items.length)by('events').append(node('p','',range===1?(from===today?'No events today.':'No events on this day.'):'No events in the next seven days.'));
  by('updated').textContent='Last refreshed '+new Date(snapshot.refreshedAt).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'});
 }
 function refreshPayload(){const payload={op:'refresh',revision:state.revision};if(state.version==='12.2.2'){try{const timeZone=Intl.DateTimeFormat().resolvedOptions().timeZone;if(timeZone)payload.timeZone=timeZone}catch{}}return payload}
 async function run(payload,{auto=false,message='Checking connection…'}={}){
  if(busy||!user||!active)return;const ver=++generation;busy=true;onInvalidate();if(payload.op==='disconnect')onRevoke();controls();tell(message);
  try{
   const response=await call(payload);if(ver!==generation)return;
   if(payload.op==='refresh'){render(response);tell('Calendars refreshed.');return}
   clearEvents();show(response,payload.op);if(!state.connected)onRevoke();
   tell(state.cleanupPending?'Connection cleanup needed.':state.connected?(state.selected.length?'Calendars saved.':'Connected. Choose calendars to display.'):(payload.op==='disconnect'?'Disconnected. Revoke the dedicated password in your Apple Account.':'Owner verified. Ready to connect.'));
   if(auto&&state.connected&&state.selected.length){busy=false;controls();await run(refreshPayload(),{message:'Refreshing calendars…'})}
  }catch(e){
   if(ver!==generation)return;
   const code=String(e?.code||'');
   // Mutation outcome could be ambiguous. Require a new status before another mutation.
   if(payload.op!=='refresh'||code.endsWith('aborted')||code.endsWith('permission-denied')||code.endsWith('unauthenticated'))clearPrivate();
   else clearEvents();
   tell(code.endsWith('aborted')?'Connection changed. Check connection again.':payload.op==='status'?'Private connection did not respond. Check availability or sign in again.':safeError(e,payload.op==='refresh'?'read':payload.op)+' Check connection again before retrying.')
  }finally{if(ver===generation){busy=false;controls()}}
 }
 function status(){if(!user||busy||!active)return;clearPrivate();void run({op:'status'},{auto:true})}
 function authChange(next){onRevoke();generation++;user=next;busy=false;clearPrivate();by('login-password').value='';by('account').textContent=user&&active?'Signed in as '+(user.email||'Basecamp owner'):'';controls();if(!active)return;if(user)status();else tell('Sign in to check the private connection.')}
 by('google').onclick=async()=>{if(!active||busy)return;busy=true;controls();try{await auth.google()}catch{tell('Google sign-in did not complete.')}finally{if(!user){busy=false;controls()}}};
 by('login-form').onsubmit=async e=>{e.preventDefault();if(busy||!active)return;const address=by('login-email').value,password=by('login-password').value;by('login-password').value='';busy=true;controls();try{await auth.email(address,password)}catch{tell('Basecamp sign-in did not complete.')}finally{if(!user){busy=false;controls()}}};
 by('signout').onclick=async()=>{onRevoke();generation++;clearPrivate();controls();try{await auth.signout()}catch{tell('Sign-out did not complete. Close this page to discard the session.')}};
 by('retry').onclick=status;by('consent').onchange=controls;if(by('range'))by('range').onchange=()=>{if(by('range').value==='day'&&!selectedDay)selectedDay=dayKey();renderAgenda()};
 by('connect-form').onsubmit=e=>{e.preventDefault();if(!state||state.connected||busy||!by('consent').checked)return;const email=by('apple-email').value.trim(),password=by('apple-password').value;by('apple-password').value='';if(!/^[a-z]{4}(?:-[a-z]{4}){3}$/i.test(password)){tell('Use the Apple-generated app-specific password.');return}by('apple-email').value='';by('consent').checked=false;void run({op:'connect',revision:state.revision,email,password,consent:true},{message:'Verifying and saving your connection…'})};
 by('save').onclick=()=>void run({op:'select',revision:state.revision,selected:selection()},{auto:true,message:'Saving calendar selection…'});
 by('discover').onclick=()=>void run({op:'rediscover',revision:state.revision},{message:'Discovering calendars…'});
 by('refresh').onclick=()=>void run(refreshPayload(),{message:'Refreshing calendars…'});
 by('disconnect').onclick=()=>{confirm=true;controls()};by('cancel').onclick=()=>{confirm=false;controls()};
 const disconnect=()=>void run({op:'disconnect',revision:state.revision,confirmed:true},{message:'Removing stored connection…'});
 by('confirm-disconnect').onclick=disconnect;by('cleanup-retry').onclick=()=>{if(state.connected){if(by('manage'))by('manage').open=true;confirm=true;controls();by('confirm').scrollIntoView({block:'center'})}else disconnect()};
 by('clear').onclick=()=>{onRevoke();clearEvents();tell('Events cleared. Connection remains saved.')};
 auth.observe(authChange);
 return {leave(){active=false;generation++;clearPrivate(true);busy=false;by('account').textContent='';if(by('calendar-count'))by('calendar-count').textContent='';tell('Calendar view closed.');controls()},restore(){if(active)return;active=true;by('account').textContent=user?'Signed in as '+(user.email||'Basecamp owner'):'';controls();if(user)status();else tell('Sign in to check the private connection.')}}
}
