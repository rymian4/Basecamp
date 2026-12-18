import {calendarWindow,covers,navigate,allowedWindow,filteredAgenda,validateCalendarRoute} from './calendar-navigation.mjs?v=12.2.9';
import {calendarBoard} from './calendar-summary.mjs?v=12.2.9';
import {agenda,dayKey,shiftDay} from './calendars.mjs';
import {safeError} from './apple-probe-ui.mjs';
const mode='persistent-owner-alpha',palette={blue:'#245c9c',teal:'#20766e',gold:'#a56928',purple:'#7856a7',red:'#b33f51'};
const idOk=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
function validate(s){
 if(s?.available!==true||!['12.2.1','12.2.2','12.2.6'].includes(s.version)||s.mode!==mode||s.provider!=='apple'||typeof s.connected!=='boolean'||typeof s.cleanupPending!=='boolean'||typeof s.revision!=='string'||!/^(0|[1-9][0-9]{0,15})$/.test(s.revision)||!Array.isArray(s.calendars)||s.calendars.length>60||!s.calendars.every(c=>idOk(c?.id)&&c.provider==='apple'&&typeof c.name==='string'&&c.name.length<=100)||!Array.isArray(s.selected)||s.selected.length>3||!s.selected.every(c=>s.calendars.some(x=>x.id===c.id)&&Object.hasOwn(palette,c.color)))throw Error('Unsupported status');
 return s
}
export function mountAppleSync({doc,auth,call,initiallyVisible=true,onSnapshot=()=>{},onInvalidate=()=>{},onRevoke=()=>{}}){
 const by=id=>doc.getElementById('sync-'+id),node=(tag,cls,text)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
 let user=null,state=null,busy=false,generation=0,confirm=false,active=initiallyVisible,snapshot=null,selectedDay=null,anchor=dayKey(),view='agenda',pendingFocus=null;
 const workspace=!!by('navigation'),extended=()=>state?.version==='12.2.6';
 const tell=s=>{by('status').textContent=s};
 const clearEvents=(preserveSummary=false,preserveNav=false)=>{if(!preserveSummary)onInvalidate();snapshot=null;by('events').replaceChildren();by('week')?.replaceChildren();if(!preserveNav){selectedDay=null;anchor=dayKey();view='agenda';if(by('range'))by('range').value='7';if(workspace){by('search').value='';by('filter').replaceChildren(node('option','','All calendars'));by('filter').firstChild.value='';by('month').replaceChildren();by('month').hidden=true;by('coverage').textContent='';by('load-window').hidden=true;}}by('updated').textContent='';by('warnings').textContent='';by('warnings').hidden=true};
 const clearPrivate=(preserveSummary=false)=>{state=null;confirm=false;by('capabilities').hidden=true;by('apple-email').value='';by('apple-password').value='';by('consent').checked=false;by('login-email').value='';by('login-password').value='';by('sources').replaceChildren();if(by('manage'))by('manage').open=false;clearEvents(preserveSummary)};
 const selection=()=>[...by('sources').querySelectorAll('input:checked')].map(x=>({id:x.value,color:x.closest('.sync-source').querySelector('select').value}));
 function controls(){
  by('auth').hidden=!active||!!user;by('owner').hidden=!active||!user;by('credentials').hidden=!active||!state||state.connected||state.cleanupPending;
  by('connected').hidden=!active||!state?.connected;by('cleanup').hidden=!active||!state?.cleanupPending;by('agenda').hidden=!active||!state?.connected||!state.selected.length;
  by('confirm').hidden=!confirm;
  if(by('range'))by('range').disabled=busy;
  if(workspace){for(const el of by('navigation').querySelectorAll('button,input,select'))el.disabled=busy;by('prev').disabled=busy||!allowedWindow(calendarWindow(navigate(anchor,view,-1),view));by('next').disabled=busy||!allowedWindow(calendarWindow(navigate(anchor,view,1),view));by('load-window').disabled=busy||!extended()||!allowedWindow(calendarWindow(anchor,view));}
  for(const id of ['google','login','signout','retry','discover','disconnect','confirm-disconnect','cancel','refresh','cleanup-retry','clear'])by(id).disabled=busy;
  for(const id of ['apple-email','apple-password','consent'])by(id).disabled=busy||by('credentials').hidden;
  by('connect').disabled=busy||by('credentials').hidden||!by('consent').checked;
  const selected=selection();
  by('save').disabled=busy||selected.length>3||JSON.stringify(selected)===JSON.stringify(state?.selected);
  for(const input of by('sources').querySelectorAll('input,select'))input.disabled=busy||(input.tagName==='INPUT'&&!input.checked&&selected.length>=3)
 }
 function show(s,op){
  state=validate(s);confirm=false;by('sources').replaceChildren();
  by('capabilities').hidden=state.version!=='12.2.1';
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
  if(workspace&&state.selected.length)renderAgenda();
  controls()
 }
 function render(data,payload){
  if(data?.mode!==mode||data.revision!==state.revision||!Array.isArray(data.sources)||data.sources.length!==state.selected.length)throw Error('Unsupported events');
  let recurring=0,unsupported=0,limited=false;const seen=new Set(),sources=data.sources.map(s=>{
   const source=state.calendars.find(c=>c.id===s.id),chosen=state.selected.find(c=>c.id===s.id);
   if(!source||!chosen||seen.has(s.id)||!Array.isArray(s.events)||s.events.length>600)throw Error('Unsupported events');
   seen.add(s.id);recurring+=Number.isSafeInteger(s.warnings?.recurring)?s.warnings.recurring:0;unsupported+=Number.isSafeInteger(s.warnings?.unsupported)?s.warnings.unsupported:0;limited||=s.expansion==='ordinary-read';
   return {...source,selected:true,color:palette[chosen.color],mode:'private-test',events:s.events}
  });
  const coverage=payload.from?{from:payload.from,days:payload.days}:{from:dayKey(),days:7};
  if(payload.from&&(data.range?.from!==payload.from||data.range?.days!==payload.days))throw Error('Unsupported calendar coverage');
  clearEvents(false,true);
  snapshot={sources,coverage,refreshedAt:Date.now(),partial:state.version==='12.2.1'||limited||recurring>0||unsupported>0};
  if(workspace){const v=by('filter').value;by('filter').replaceChildren(node('option','','All calendars'));by('filter').firstChild.value='';for(const source of sources){const o=node('option','',source.name);o.value=source.id;by('filter').append(o)}by('filter').value=sources.some(x=>x.id===v)?v:'';}
  renderAgenda();onSnapshot(snapshot);
  const notices=[];if(state.version==='12.2.1')notices.push('Calendar backend update pending; recurring events are not expanded yet.');else if(limited)notices.push('Apple returned a limited calendar read.');if(recurring)notices.push(recurring+' recurring '+(recurring===1?'entry':'entries')+' could not be expanded.');if(unsupported)notices.push(unsupported+' unsupported '+(unsupported===1?'entry':'entries')+' omitted.');by('warnings').textContent=notices.join(' ');by('warnings').hidden=!notices.length;
 }
 function renderAgenda(){
  if(!active)return;by('events').replaceChildren();let day='';const today=dayKey(),legacy=by('range')?.value||'7';
  const window=workspace?calendarWindow(anchor,view):{from:today,days:7};
  const sources=snapshot?.sources||[],coverage=snapshot?.coverage,filter=workspace?by('filter').value:'',query=workspace?by('search').value:'';
  const monthSearch=view==='month'&&query.trim()&&!selectedDay;
  const range=monthSearch?42:selectedDay||legacy==='1'||view==='day'||view==='month'?1:7,from=selectedDay||(monthSearch||view==='week'?window.from:workspace?anchor:today);
  const available=covers(coverage,from,range);
  const loadedDays=Array.from({length:range},(_,i)=>shiftDay(from,i)).filter(d=>covers(coverage,d));
  const items=loadedDays.length?filteredAgenda(sources,loadedDays[0],loadedDays.length,filter,query):[];
  if(workspace){
   const label=d=>new Date(d+'T12:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric'});
   if(by('jump')){by('jump').value=anchor;by('jump').min=shiftDay(today,-366);by('jump').max=shiftDay(today,365);}
   by('period').textContent=view==='month'?new Date(anchor+'T12:00:00').toLocaleDateString(undefined,{month:'long',year:'numeric'}):window.days===1?label(anchor):label(window.from)+' – '+label(shiftDay(window.from,window.days-1));
   for(const b of by('navigation').querySelectorAll('[data-view]'))b.setAttribute('aria-pressed',String(b.dataset.view===view));
   const loaded=covers(coverage,window.from,window.days);
   by('coverage').textContent=loaded?'':extended()?'Some dates are not loaded. Load this period to view them.':'Next seven days available. Deploy the calendar update to load other dates.';
   by('load-window').hidden=loaded||!extended();by('week').hidden=view==='month'||view==='day';by('month').hidden=view!=='month';controls();
  }
  function dayButton(d,month){
   const date=new Date(d+'T12:00:00'),known=covers(coverage,d),count=known?filteredAgenda(sources,d,1,filter,query).length:null,button=node('button','calendar-day');
   button.type='button';button.dataset.calendarDay=d;button.setAttribute('aria-pressed',String(range===1&&d===from));button.setAttribute('aria-label',date.toLocaleDateString(undefined,{weekday:'long',month:'short',day:'numeric'})+', '+(known?count+' events':'not loaded'));
   if(month&&d.slice(0,7)!==anchor.slice(0,7))button.classList.add('outside-month');
   if(d===today)button.classList.add('is-today');if(!known)button.classList.add('unknown-day');
   if(!month)button.append(node('small','',date.toLocaleDateString(undefined,{weekday:'short'})));
   button.append(node('strong','',String(date.getDate())),node('small','',known?(count?String(count):'·'):'–'));
   button.onclick=()=>{selectedDay=d;by('range').value='day';renderAgenda();(month?by('month'):by('week')).querySelector('[aria-pressed=true]')?.focus({preventScroll:true})};return button;
  }
  if(by('week')){const strip=by('week');strip.replaceChildren();for(let i=0;i<7;i++)strip.append(dayButton(shiftDay(workspace&&view!=='month'?window.from:today,i),false))}
  if(workspace&&view==='month'){
   const grid=by('month');grid.replaceChildren();for(const d of ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'])grid.append(node('span','month-weekday',d));
   for(let i=0;i<42;i++)grid.append(dayButton(shiftDay(window.from,i),true));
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
  if(!available)by('events').append(node('p','','Some or all dates in this view are not loaded.'));
  if(!items.length&&available)by('events').append(node('p','',query?'No matching events.':range===1?(from===today?'No events today.':'No events on this day.'):'No events in this period.'));
  by('updated').textContent=snapshot?'Last refreshed '+new Date(snapshot.refreshedAt).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'}):'Not refreshed';
 }
 function refreshPayload(requested=null){const payload={op:'refresh',revision:state.revision};if(state.version!=='12.2.1'){try{const timeZone=Intl.DateTimeFormat().resolvedOptions().timeZone;if(timeZone){payload.timeZone=timeZone;if(extended())Object.assign(payload,requested||{from:dayKey(),days:7})}}catch{}}return payload}
 async function run(payload,{auto=false,message='Checking connection…'}={}){
  if(busy||!user||!active)return;const ver=++generation;busy=true;onInvalidate();if(payload.op==='disconnect')onRevoke();controls();tell(message);
  try{
   const response=await call(payload);if(ver!==generation)return;
   if(payload.op==='refresh'){render(response,payload);if(pendingFocus){selectFocus(pendingFocus);pendingFocus=null;}tell('Calendars refreshed.');return}
   clearEvents();show(response,payload.op);if(pendingFocus){selectFocus(pendingFocus);pendingFocus=null;}if(!state.connected)onRevoke();
   tell(state.cleanupPending?'Connection cleanup needed.':state.connected?(state.selected.length?'Calendars saved.':'Connected. Choose calendars to display.'):(payload.op==='disconnect'?'Disconnected. Revoke the dedicated password in your Apple Account.':'Owner verified. Ready to connect.'));
   if(auto&&state.connected&&state.selected.length&&(!by('auto')||by('auto').checked)){busy=false;controls();await run(refreshPayload(),{message:'Refreshing calendars…'})}
  }catch(e){
   if(ver!==generation)return;
   const code=String(e?.code||'');
   // Mutation outcome could be ambiguous. Require a new status before another mutation.
   if(payload.op!=='refresh'||code.endsWith('aborted')||code.endsWith('permission-denied')||code.endsWith('unauthenticated'))clearPrivate();
   else {clearEvents(false,true);renderAgenda();}
   if((code.endsWith('permission-denied')||code.endsWith('unauthenticated'))&&by('owner')?.tagName==='DETAILS')by('owner').open=true;
   tell(code.endsWith('unauthenticated')?'Sign in again to continue. Open Basecamp account, sign out, then sign in.':code.endsWith('aborted')?'Connection changed. Check connection again.':payload.op==='status'?'Private connection did not respond. Check availability or sign in again.':safeError(e,payload.op==='refresh'?'read':payload.op)+' Check connection again before retrying.')
  }finally{if(ver===generation){busy=false;controls()}}
 }
 function status(){if(!user||busy||!active)return;clearPrivate();void run({op:'status'},{auto:true})}
 function authChange(next){onRevoke();generation++;user=next;busy=false;clearPrivate();by('login-password').value='';by('account').textContent=user&&active?'Signed in as '+(user.email||'Basecamp owner'):'';controls();if(!active)return;if(user)status();else tell('Sign in to check the private connection.')}
 by('google').onclick=async()=>{if(!active||busy)return;busy=true;controls();try{await auth.google()}catch{tell('Google sign-in did not complete.')}finally{if(!user){busy=false;controls()}}};
 by('login-form').onsubmit=async e=>{e.preventDefault();if(busy||!active)return;const address=by('login-email').value,password=by('login-password').value;by('login-password').value='';busy=true;controls();try{await auth.email(address,password)}catch{tell('Basecamp sign-in did not complete.')}finally{if(!user){busy=false;controls()}}};
 by('signout').onclick=async()=>{onRevoke();generation++;clearPrivate();controls();try{await auth.signout()}catch{tell('Sign-out did not complete. Close this page to discard the session.')}};
 by('retry').onclick=status;by('consent').onchange=controls;if(by('range'))by('range').onchange=()=>{if(by('range').value==='day'&&!selectedDay)selectedDay=dayKey();else if(by('range').value!=='day')selectedDay=by('range').value==='1'?dayKey():null;renderAgenda()};
 function selectFocus(route){if(!workspace)return;view=route.view;anchor=route.date;selectedDay=null;by('range').value='7';if(state?.connected&&state.selected.length)renderAgenda();}
 function focus(value){const route=validateCalendarRoute(value);if(!route||!active||!workspace)return;if(!state||busy)pendingFocus=route;selectFocus(route);}
 if(workspace){
  const setView=(v,a=anchor)=>{view=v;anchor=a;selectedDay=null;by('range').value='7';renderAgenda()};
  for(const b of by('navigation').querySelectorAll('[data-view]'))b.onclick=()=>setView(b.dataset.view);
  by('prev').onclick=()=>setView(view,navigate(anchor,view,-1));by('next').onclick=()=>setView(view,navigate(anchor,view,1));by('today').onclick=()=>setView(view,dayKey());
  if(by('jump'))by('jump').onchange=()=>{const route=validateCalendarRoute({view,date:by('jump').value});if(route)setView(view,route.date);else by('jump').value=anchor;};
  by('search').oninput=()=>{if(view==='month')selectedDay=null;renderAgenda()};by('filter').onchange=renderAgenda;
  by('load-window').onclick=()=>void run(refreshPayload(calendarWindow(anchor,view)),{message:'Loading calendar period…'});
 }
 by('connect-form').onsubmit=e=>{e.preventDefault();if(!state||state.connected||busy||!by('consent').checked)return;const email=by('apple-email').value.trim(),password=by('apple-password').value;by('apple-password').value='';if(!/^[a-z]{4}(?:-[a-z]{4}){3}$/i.test(password)){tell('Use the Apple-generated app-specific password.');return}by('apple-email').value='';by('consent').checked=false;void run({op:'connect',revision:state.revision,email,password,consent:true},{message:'Verifying and saving your connection…'})};
 by('save').onclick=()=>void run({op:'select',revision:state.revision,selected:selection()},{auto:true,message:'Saving calendar selection…'});
 by('discover').onclick=()=>void run({op:'rediscover',revision:state.revision},{message:'Discovering calendars…'});
 by('refresh').onclick=()=>void run(refreshPayload(workspace?calendarWindow(anchor,view):null),{message:'Refreshing calendars…'});
 by('disconnect').onclick=()=>{confirm=true;controls()};by('cancel').onclick=()=>{confirm=false;controls()};
 const disconnect=()=>void run({op:'disconnect',revision:state.revision,confirmed:true},{message:'Removing stored connection…'});
 by('confirm-disconnect').onclick=disconnect;by('cleanup-retry').onclick=()=>{if(state.connected){if(by('manage'))by('manage').open=true;confirm=true;controls();by('confirm').scrollIntoView({block:'center'})}else disconnect()};
 by('clear').onclick=()=>{onRevoke();clearEvents();renderAgenda();tell('Events cleared. Connection remains saved.')};
 auth.observe(authChange);
 return {focus,leave(){active=false;pendingFocus=null;generation++;clearPrivate(true);busy=false;by('account').textContent='';if(by('calendar-count'))by('calendar-count').textContent='';tell('Calendar view closed.');controls()},restore(){if(active)return;active=true;by('account').textContent=user?'Signed in as '+(user.email||'Basecamp owner'):'';controls();if(user)status();else tell('Sign in to check the private connection.')}}
}
