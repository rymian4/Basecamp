// Local, contextual intelligence: no provider request. Only explicit preference saves modify the planner.
// Stored in the user's own planner preference map; absent settings retain 6.0.29 behavior.
export function normalizeNoticePreferences(value){
 const v=value&&typeof value==='object'&&!Array.isArray(value)?value:{};
 const time=(x,fallback)=>typeof x==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(x)?x:fallback;
 const quietStart=time(v.quietStart,'22:00'),quietEnd=time(v.quietEnd,'06:00');
 return {version:1,morningAI:v.morningAI===true,meals:v.meals===true,mealCheckTime:time(v.mealCheckTime,'19:00'),workouts:v.workouts!==false,tasks:v.tasks!==false,habits:v.habits!==false,overdue:v.overdue!==false,dailyStart:time(v.dailyStart,'00:00'),quiet:v.quiet===true&&quietStart!==quietEnd,quietStart,quietEnd};
}
export function withNoticePreferences(planner,value,normalize=normalizeNoticePreferences){
 const old=planner?.preferences;
 return {...(old&&typeof old==='object'&&!Array.isArray(old)?old:{}),basecampNotifications:normalize(value)};
}
export function buildBriefing({date,hour,minute=0,workout={},plannedRest=false,tasks=[],habits=[],meals=[],preferences},normalize=normalizeNoticePreferences){
 const prefs=normalize(preferences);
 const notices=[],seen=new Set();
 const id=(kind,key)=>{let a=2166136261,b=2246822519;for(const ch of String(key)){const n=ch.codePointAt(0);a=Math.imul(a^n,16777619);b=Math.imul(b^n,3266489917)}return kind+':'+date+':'+(a>>>0).toString(16).padStart(8,'0')+(b>>>0).toString(16).padStart(8,'0')};
 const add=(kind,key,title,detail,target,attention=false)=>{const token=id(kind,key);if(seen.has(token))return;seen.add(token);notices.push({id:token,kind,title,detail,target,attention})};
 const targetFor=r=>({id:r.item.id,date:r.date,source:r.source==='grocery'?'grocery':r.source==='custom'?'custom':'todo',listId:r.listId||r.item.listId||''});
 const time=hour*60+minute;
 const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3));
 const dailyReady=time>=minutes(prefs.dailyStart);
 const quietStart=minutes(prefs.quietStart),quietEnd=minutes(prefs.quietEnd);
 const quietNow=prefs.quiet&&(quietStart<quietEnd?time>=quietStart&&time<quietEnd:time>=quietStart||time<quietEnd);
 const timeLabel=t=>{if(typeof t!=='string'||!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t))return '';const h=Number(t.slice(0,2));return (h%12||12)+':'+t.slice(3)+(h<12?' AM':' PM')};
 const pending=rows=>rows.filter(r=>r?.item&&r.date<=date&&!r.completed&&!r.missed);
 const due=r=>{const t=r.item.time;if(r.date<date||!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t||''))return true;return Number(t.slice(0,2))*60+Number(t.slice(3))<=time};
 const leftTasks=pending(tasks),leftHabits=pending(habits),dueTasks=leftTasks.filter(due),dueHabits=leftHabits.filter(due);
 // Timed reminders follow the recorded time, even if it precedes the daily start.
 const notify=r=>r.date<date?dailyReady&&prefs.overdue:/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(r.item.time||'')?due(r):dailyReady;
 const status=workout.status,posted=Number(workout.count)>0&&['planned','progress'].includes(status)&&!plannedRest;
 if(posted&&prefs.workouts&&dailyReady)add('workout',date,status==='progress'?'Continue your workout':'Your workout is ready',workout.title||'Open today’s training',{date,source:'workout'},status==='progress');
 for(const r of dueTasks.filter(r=>prefs.tasks&&notify(r))){const label=timeLabel(r.item.time),high=r.item.priority==='high',detail=[r.date<date?'Overdue · '+r.date:label?'Due today · '+label:'Due today',high?'High priority':''].filter(Boolean).join(' · ');add('task',r.date+'|'+(r.key||r.item.id),String(r.item.title||'To-do'),detail,targetFor(r),r.date<date||!!label||high)}
 for(const r of dueHabits.filter(r=>prefs.habits&&notify(r))){const label=timeLabel(r.item.time);add('habit',r.date+'|'+(r.key||r.item.id),String(r.item.title||'Habit'),label?'Due today · '+label:'Today’s habit',targetFor(r),!!label)}
 const remainingMeals=meals.filter(m=>m&&m.status!=='eaten').length,logged=meals.filter(m=>m?.status==='eaten').length;
 if(prefs.meals&&remainingMeals&&time>=minutes(prefs.mealCheckTime))add('meal',date,'Review today’s meals',remainingMeals+' planned '+(remainingMeals===1?'meal':'meals')+' not logged',{date,source:'meal'});
 let headline,kind='';
 if(posted){headline=status==='progress'?'Your workout is underway. Keep it going!':hour<12?'Your workout is posted. Let’s get after it!':'Your workout is ready whenever you are.';kind='workout'}
 else if(dueTasks.length){headline=dueTasks.length===1?'One to-do needs your attention.':'You have '+dueTasks.length+' to-dos ready to tackle.';kind='task'}
 else if(dueHabits.length){headline=hour<12?'Start the day with a small win.':'Keep your routine going.';kind='habit'}
 else if(status==='finished'){headline='Training is checked off. Nice work today!';kind='workout'}
 else if(plannedRest||status==='rest'){headline='Today is set aside for rest. Enjoy the reset.';kind='workout'}
 else if(status==='activity'){headline='Your activity is recorded for today.';kind='workout'}
 else if(remainingMeals){headline='Your meals are planned for today.';kind='meal'}
 else if(leftTasks.length||leftHabits.length){headline='You have a few things scheduled for later today.'}
 else if(logged||tasks.some(r=>r.completed)||habits.some(r=>r.completed)){headline='You’re making progress today.'}
 else headline=hour<12?'A fresh start. What would you like to do today?':hour<18?'Make the rest of today count.':'Take a moment to get ready for tomorrow.';
 const bits=[];if(leftTasks.length)bits.push(leftTasks.length+' to-do'+(leftTasks.length===1?'':'s')+' left');if(leftHabits.length)bits.push(leftHabits.length+' habit'+(leftHabits.length===1?'':'s')+' left');if(logged)bits.push(logged+' meal'+(logged===1?'':'s')+' logged');else if(remainingMeals)bits.push(remainingMeals+' meal'+(remainingMeals===1?'':'s')+' planned');
 return {date,headline,kind,quietNow,waitUntil:dailyReady?'':timeLabel(prefs.dailyStart),allDisabled:!prefs.workouts&&!prefs.tasks&&!prefs.habits&&!prefs.meals,summary:bits.join(' · '),notices:notices.slice(0,100),overflow:Math.max(0,notices.length-100)};
}
export function validNoticeState(value){
 const date=typeof value?.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value.date)?value.date:'';
 if(!date)return {date:'',ids:[]};
 const ids=Array.isArray(value.ids)?[...new Set(value.ids.filter(x=>typeof x==='string'&&/^(workout|task|habit|meal):\d{4}-\d{2}-\d{2}:[0-9a-f]{16}$/.test(x)&&x.split(':')[1]===date))].slice(0,200):[];
 return {date,ids};
}
export function readNotices(storage,uid){try{return validNoticeState(JSON.parse(storage.getItem('basecamp.notices.v1:'+uid)||'null'))}catch{return {date:'',ids:[]}}}
export function saveNotices(storage,uid,value){
 const next=validNoticeState(value),old=readNotices(storage,uid);
 if(!next.date||!Array.isArray(value.ids)||value.ids.length>200)return old;
 if(old.date>next.date)return old;
 if(old.date===next.date)next.ids=[...new Set([...old.ids,...next.ids])].slice(-200);
 storage.setItem('basecamp.notices.v1:'+uid,JSON.stringify(next));return next;
}
// Device-only opaque snooze receipts. No meal, task, habit or workout content is persisted.
export function validSnoozes(value,now=Date.now()){
 const date=typeof value?.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value.date)?value.date:'';
 if(!date)return {date:'',entries:[]};
 const byId=new Map();for(const row of Array.isArray(value.entries)?value.entries.slice(0,200):[]){
  if(!row||typeof row.id!=='string'||!/^(workout|task|habit|meal):\d{4}-\d{2}-\d{2}:[0-9a-f]{16}$/.test(row.id)||row.id.split(':')[1]!==date||!Number.isSafeInteger(row.until)||row.until<=now||row.until>now+3600000)continue;
  byId.set(row.id,{id:row.id,until:row.until});
 }
 return {date,entries:[...byId.values()].slice(-100)};
}
export function readSnoozes(storage,uid,now=Date.now()){try{return validSnoozes(JSON.parse(storage.getItem('basecamp.noticeSnoozes.v1:'+uid)||'null'),now)}catch{return {date:'',entries:[]}}}
export function setNoticeSnooze(storage,uid,date,id,minutes,now=Date.now()){
 const prior=readSnoozes(storage,uid,now);
 if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||typeof id!=='string'||!/^(workout|task|habit|meal):\d{4}-\d{2}-\d{2}:[0-9a-f]{16}$/.test(id)||id.split(':')[1]!==date||![0,60].includes(minutes)||prior.date>date)return prior;
 const entries=prior.date===date?prior.entries.filter(x=>x.id!==id):[];
 if(minutes)entries.push({id,until:now+minutes*60000});
 const next={date,entries:entries.slice(-100)};storage.setItem('basecamp.noticeSnoozes.v1:'+uid,JSON.stringify(next));return next;
}
// Explicit actions act only on the still-current due record. Nothing is inferred,
// and no private target identifiers or titles are sent to the notices bridge.
export function noticeAction(notice){
 if(notice.kind==='workout')return {label:notice.title==='Continue your workout'?'Continue':'View workout',verb:'openWorkout'};
 if(notice.kind==='habit')return {label:'Check in',verb:'checkHabit'};
 if(notice.kind==='meal')return {label:'View meals',verb:'openMeals'};
 if(notice.target?.source==='grocery')return {label:'Purchased',verb:'purchase'};
 if(notice.target?.source==='custom')return {label:'Complete',verb:'completeList'};
 return {label:'Complete',verb:'completeTask'};
}
export function resolveNoticeAction(model,notice){
 const live=model.notices.find(n=>n.id===notice.id);
 if(!live||live.kind!==notice.kind||live.title!==notice.title||live.detail!==notice.detail||JSON.stringify(live.target)!==JSON.stringify(notice.target))return null;
 return live;
}
// Installed inside the isolated editor; private text never crosses the bridge.
export function installBriefing(build,normalize,withPreferences,actionFor=noticeAction,resolve=resolveNoticeAction){
 let read={date:'',ids:[]},snoozes={date:'',entries:[]},sender=null,lastSignature='',ai={date:'',status:'available',text:''};
 function current(){
  const date=localDate(),now=new Date(),log=homeWorkoutFor(state,date),stats=homeWorkoutStats(log);
  return build({date,hour:now.getHours(),minute:now.getMinutes(),workout:{...stats,title:log?.title},plannedRest:!!a610RestFor(state,date),tasks:scopedTodoOccurrences(state,date,'today').filter(r=>r.item.type!=='habit'),habits:habitTrackerRows(state,date,''),meals:mealDayEntries(state,date),preferences:state.preferences?.basecampNotifications},normalize);
 }
 function ids(model){return read.date===model.date?new Set(read.ids):new Set()}
 function sleeping(model){return new Map(snoozes.date===model.date?snoozes.entries.filter(x=>x.until>Date.now()).map(x=>[x.id,x.until]):[])}
 function count(model){const seen=ids(model),sleep=sleeping(model);return model.notices.filter(n=>!seen.has(n.id)&&!sleep.has(n.id)).length}
 function snooze(n,minutes){const model=current(),live=resolve(model,n);if(!live||![0,60].includes(minutes)){refresh();return}const entries=[...sleeping(model)].map(([id,until])=>({id,until})).filter(x=>x.id!==live.id);if(minutes)entries.push({id:live.id,until:Date.now()+3600000});snoozes={date:model.date,entries:entries.slice(-100)};sender?.({type:'notices-snooze',date:model.date,id:live.id,minutes});refresh()}
 function badge(model){const n=count(model);return n&&!model.quietNow?'<span class="bc-inbox-count">'+n+(model.overflow?'+':'')+'</span>':''}
 function route(kind){if(kind==='workout'){if(workoutTimer.running)showTab('workouts');else homeOpenWorkout()}else if(kind==='task')showTab('todos','today');else if(kind==='habit')openCustomList('builtin-habits');else if(kind==='meal')homeOpenMeals();else document.getElementById('alpha-intelligence')?.click()}
 function openNotice(n){
  const live=resolve(current(),n);if(!live){refresh();return}
  if(sleeping(current()).has(live.id))snooze(live,0);mark([live.id]);document.getElementById('bc-inbox-dialog').close();
  if(live.target?.source==='grocery')openListGroceries();
  else if(live.target?.source==='custom'&&live.target.listId)openCustomList(live.target.listId);
  else if(live.kind==='workout'){if(workoutTimer.running)showTab('workouts');else{homeOpenWorkout(live.target.date);if(live.title==='Continue your workout'&&typeof bcTrainStart==='function')bcTrainStart()}}
  else if(live.kind==='meal')route('meal');
  else if(live.kind==='habit')showTab('todos',{listId:live.target?.listId||'builtin-habits',view:'today'});
  else if(live.target?.listId)showTab('todos',{listId:live.target.listId,view:'today'});
  else route(live.kind);
 }
 function takeAction(n){
  const live=resolve(current(),n);
  if(!live){refresh();return}
  const t=live.target||{},verb=actionFor(live).verb;
  if(verb==='openWorkout'||verb==='openMeals'){openNotice(live);return}
  if(verb==='checkHabit'){
   if(state.todoItems?.[t.id]?.type==='habit'&&habitLogStatus(state,t.id,t.date)==='pending')setHabitLog(t.id,t.date,'done');
  }else if(verb==='purchase'){
   const g=state.groceries?.find(x=>x.id===t.id);if(g&&!g.checked&&g.date===t.date){g.checked=true;save(true);renderGroceries();refreshListViews();announceListCheck(g.name,'Purchased')}
  }else if(verb==='completeList'){
   const item=state.customListEntries?.[t.id];if(item&&!item.done&&item.date===t.date&&item.listId===t.listId)toggleCustomItem(t.id);
  }else if(verb==='completeTask'){
   const item=state.todoItems?.[t.id];if(item&&item.type!=='habit'&&!state.todoCompletions?.[t.id+'|'+t.date])toggleTodoCompletion(t.id,t.date);
  }
  refresh();
 }
 function aiBody(model){
  const state=ai.date===model.date?ai:{status:'available',text:''};
  if(state.status==='ready'&&state.text)return '<div class="bc-ai-text"><strong>AI briefing</strong><p>'+esc(state.text)+'</p></div>';
  const label=state.status==='access'?'Set up AI briefing':state.status==='loading'?'Preparing briefing…':state.status==='error'?'Retry AI briefing':'AI briefing';
  return '<button type="button" class="home-link bc-ai-request" onclick="bcBriefing.askAI()" '+(state.status==='loading'?'disabled aria-busy="true"':'')+'>'+esc(label)+'</button>';
 }
 function body(model){const label={workout:'View workout',task:'View to-dos',habit:'View habits',meal:'View meals'}[model.kind]||'Ask Intelligence';return '<p class="bc-brief-headline">'+esc(model.headline)+'</p>'+(model.summary?'<p class="bc-brief-summary">'+esc(model.summary)+'</p>':'')+'<div class="bc-brief-controls"><button type="button" class="home-link bc-brief-action" onclick="bcBriefing.visit()">'+esc(label)+' →</button>'+aiBody(model)+'</div>'}
 function markup(){const model=current();return '<article class="home-card bc-brief-card"><div class="home-card-head"><h3>Intelligence</h3><button type="button" class="home-link bc-inbox-link" onclick="bcBriefing.open()" aria-label="Notifications"><span>Inbox</span><span data-bc-inbox-count>'+badge(model)+'</span></button></div><div data-bc-brief-body>'+body(model)+'</div></article>'}
 function refresh(force=false){
  if(activeHomeDrag)return;
  const model=current(),container=document.querySelector('[data-bc-brief-body]'),counter=document.querySelector('[data-bc-inbox-count]');
  if(container){const next=body(model);if(container.innerHTML!==next&&(force===true||!container.contains(document.activeElement))){const focused=container.contains(document.activeElement);container.innerHTML=next;if(focused&&force===true)container.querySelector('.bc-ai-request:not(:disabled),.bc-brief-action')?.focus({preventScroll:true})}}
  if(counter)counter.innerHTML=badge(model);
  const summary=document.querySelector('.bc-brief-card .b533-collapsed-summary');if(summary)summary.textContent=model.headline;
  if(document.getElementById('bc-inbox-dialog')?.open)renderInbox(model);
 }
 function mark(values){const model=current(),allowed=new Set(model.notices.map(n=>n.id));read={date:model.date,ids:[...new Set([...ids(model),...values.filter(x=>allowed.has(x))])].slice(-200)};if(sender)sender({type:'notices-read',date:read.date,ids:read.ids});refresh()}
 function renderInbox(model,force=false){
  const list=document.getElementById('bc-inbox-list'),all=document.getElementById('bc-inbox-all'),seen=ids(model),sleep=sleeping(model);
  const signature=JSON.stringify([model.notices,[...seen],[...sleep],model.overflow,model.quietNow,model.allDisabled,model.waitUntil]);if(!force&&lastSignature===signature)return;lastSignature=signature;
  const unread=count(model),asleep=model.notices.filter(n=>sleep.has(n.id)).length;all.disabled=!unread;all.hidden=!unread;document.getElementById('bc-inbox-status').textContent=[model.allDisabled?'Reminders off':unread?unread+' unread':model.notices.length&&!asleep?'All read':'',asleep?asleep+' snoozed':'',model.quietNow?'Quiet hours':''].filter(Boolean).join(' · ');document.getElementById('bc-inbox-tools').hidden=!model.quietNow&&!model.allDisabled&&!model.notices.length;list.replaceChildren();
  if(!model.notices.length){const p=document.createElement('p');p.className='bc-inbox-empty';p.textContent=model.allDisabled?'Reminders are turned off. You can turn them on in Preferences.':model.waitUntil?'Untimed daily reminders begin at '+model.waitUntil+'. Scheduled items still follow their own time.':'You’re all caught up. Reminders will appear here when things are due.';list.append(p)}
  const group=n=>sleep.has(n.id)?2:seen.has(n.id)?3:n.attention?0:1;
  const grouped=[...model.notices].sort((a,b)=>group(a)-group(b));let prior=-1;
  for(const n of grouped){
   const g=group(n);if(g!==prior){const heading=document.createElement('h3');heading.className='bc-notice-group';heading.textContent=['Needs attention','Today','Snoozed','Read'][g];list.append(heading);prior=g}
   const row=document.createElement('div');row.className='bc-notice-row'+(seen.has(n.id)?' is-read':'')+(sleep.has(n.id)?' is-snoozed':'');
   const b=document.createElement('button');b.type='button';b.className='bc-notice-open';const title=document.createElement('strong'),detail=document.createElement('small');title.textContent=n.title;detail.textContent=sleep.has(n.id)?'Until '+new Date(sleep.get(n.id)).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'})+' · '+n.detail:n.detail;b.append(title,detail);b.onclick=()=>openNotice(n);b.setAttribute('aria-label','View '+n.title);
   const action=actionFor(n),button=document.createElement('button');button.type='button';button.className='bc-notice-action';button.textContent=action.label;button.setAttribute('aria-label',action.label+': '+n.title);button.onclick=()=>takeAction(n);row.append(b,button);
   if(!seen.has(n.id)||sleep.has(n.id)){const later=document.createElement('button');later.type='button';later.className='bc-notice-later';later.textContent=sleep.has(n.id)?'Now':'Snooze';later.setAttribute('aria-label',(sleep.has(n.id)?'Show now: ':'Snooze for one hour: ')+n.title);later.onclick=()=>snooze(n,sleep.has(n.id)?0:60);row.append(later)}list.append(row);
  }
  if(model.overflow){const p=document.createElement('p');p.textContent='More due items are available in your planner.';list.append(p)}
 }
 function showPreferences(show){
  const panel=document.getElementById('bc-inbox-prefs'),main=document.getElementById('bc-inbox-main'),link=document.getElementById('bc-inbox-pref-toggle');
  panel.hidden=!show;main.hidden=show;link.textContent=show?'Inbox':'Preferences';link.setAttribute('aria-expanded',String(show));
  if(show){const prefs=normalize(state.preferences?.basecampNotifications);for(const k of ['workouts','tasks','habits','overdue','quiet','morningAI','meals'])panel.elements[k].checked=prefs[k];for(const k of ['dailyStart','quietStart','quietEnd','mealCheckTime'])panel.elements[k].value=prefs[k];updateControls();panel.querySelector('[role=status]').textContent=''}
 }
 function updateControls(){const p=document.getElementById('bc-inbox-prefs');p.elements.overdue.disabled=!p.elements.tasks.checked;p.elements.mealCheckTime.disabled=!p.elements.meals.checked;p.elements.quietStart.disabled=p.elements.quietEnd.disabled=!p.elements.quiet.checked}
 function savePreferences(event){
  event.preventDefault();const p=event.currentTarget,e=p.elements,status=p.querySelector('[role=status]');
  const raw=Object.fromEntries(['workouts','tasks','habits','overdue','quiet','morningAI','meals'].map(k=>[k,e[k].checked]));
  for(const k of ['dailyStart','quietStart','quietEnd','mealCheckTime'])raw[k]=e[k].value;
  if(raw.quiet&&raw.quietStart===raw.quietEnd){status.textContent='Choose different start and end times for quiet hours.';return}
  const next=normalize(raw),prior=normalize(state.preferences?.basecampNotifications);
  if(JSON.stringify(next)!==JSON.stringify(prior)){state.preferences=withPreferences(state,next,normalize);save()}
  showPreferences(false);refresh();
  document.getElementById('bc-inbox-dialog').close();
 }
 function open(){const d=document.getElementById('bc-inbox-dialog');if(!d)return;showPreferences(false);renderInbox(current(),true);if(!d.open)d.showModal()}
 function connect(send){sender=send;const d=document.createElement('dialog');d.id='bc-inbox-dialog';d.setAttribute('aria-labelledby','bc-inbox-title');
  d.innerHTML='<div class="bc-inbox-head"><h2 id="bc-inbox-title">Notifications</h2><button type="button" id="bc-inbox-pref-toggle" aria-controls="bc-inbox-prefs" aria-expanded="false">Preferences</button><button type="button" id="bc-inbox-done">Done</button></div><div id="bc-inbox-main"><div class="bc-inbox-tools" id="bc-inbox-tools"><span id="bc-inbox-status"></span><button type="button" id="bc-inbox-all">Mark all read</button></div><div id="bc-inbox-list"></div></div><form id="bc-inbox-prefs" hidden><fieldset><legend>Remind me about</legend><label class="bc-pref-switch"><span>Workouts</span><input type="checkbox" name="workouts"></label><label class="bc-pref-switch"><span>To-dos</span><input type="checkbox" name="tasks"></label><label class="bc-pref-switch bc-pref-sub"><span>Include overdue to-dos</span><input type="checkbox" name="overdue"></label><label class="bc-pref-switch"><span>Habits</span><input type="checkbox" name="habits"></label><label class="bc-pref-switch"><span>Meal log check-in</span><input type="checkbox" name="meals"></label><label class="bc-pref-time"><span>Meal check-in time</span><input type="time" name="mealCheckTime" required></label><p class="bc-pref-help">Optional reminder to review unlogged planned meals. Nothing is logged automatically.</p></fieldset><fieldset><legend>Timing</legend><label class="bc-pref-time"><span>Daily reminders after</span><input type="time" name="dailyStart" required></label><p class="bc-pref-help">Workouts and unscheduled reminders begin at this time. Items with a scheduled time follow that time.</p><label class="bc-pref-switch"><span>Quiet hours</span><input type="checkbox" name="quiet"></label><div class="bc-pref-times"><label class="bc-pref-time"><span>From</span><input type="time" name="quietStart" required></label><label class="bc-pref-time"><span>Until</span><input type="time" name="quietEnd" required></label></div><p class="bc-pref-help">Pauses the unread badge. You can still open the inbox. Times use your device’s local time.</p></fieldset><fieldset><legend>Morning Intelligence</legend><label class="bc-pref-switch"><span>Generate an AI briefing in the morning</span><input type="checkbox" name="morningAI"></label><p class="bc-pref-help">When you open Basecamp before noon, generate once for the day using enabled Intelligence data categories and keep the briefing on this device for today. Uses AI; no planner changes. Off by default.</p></fieldset><p class="bc-pref-help">These settings sync with your private planner. They do not change tasks, workout plans or daily briefing content.</p><p role="status" aria-live="polite"></p><button type="submit" class="bc-pref-save">Save preferences</button></form>';document.body.append(d);
  const panel=document.getElementById('bc-inbox-prefs');panel.onsubmit=savePreferences;panel.onchange=updateControls;
  document.getElementById('bc-inbox-pref-toggle').onclick=()=>showPreferences(panel.hidden);
  document.getElementById('bc-inbox-done').onclick=()=>d.close();document.getElementById('bc-inbox-all').onclick=()=>{const model=current(),sleep=sleeping(model);mark(model.notices.filter(n=>!sleep.has(n.id)).map(n=>n.id))};
  document.getElementById('bc-notices-settings').onclick=()=>{if(document.getElementById('v6-settings-dialog').open)toggleAppSettings();open()};
  setInterval(refresh,60000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});window.addEventListener('focus',refresh);
 }
 function apply(msg){read={date:msg.date,ids:msg.ids};refresh()}
 function applySnooze(msg){snoozes={date:msg.date,entries:msg.entries};refresh()}
 function applyAI(msg){ai={date:msg.date,status:msg.status,text:msg.text};refresh(true)}
 return {markup,refresh,open,connect,apply,applySnooze,applyAI,askAI:()=>sender?.({type:'ai-briefing-request'}),summary:()=>current().headline,visit:()=>route(current().kind)};
}
