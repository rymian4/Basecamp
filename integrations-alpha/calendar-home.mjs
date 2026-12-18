// Alpha-only composition of the hash-verified production planner. Presentation
// summaries are memory-only. Titles cross only with the dedicated board consent.
export function installCalendarHome(html){
 function once(a,b){if(html.split(a).length!==2)throw Error('Unexpected calendar widget template: '+a.slice(0,60));html=html.replace(a,()=>b)}
 once("briefing:'Intelligence'};","briefing:'Intelligence',calendar:'Calendar',calendarWeek:'Calendar week'};");
 once("...b5310Optional.filter(k=>!Array.isArray(raw?.order)||!raw.order.includes(k))","...b5310Optional.filter(k=>!Array.isArray(raw?.order)||!raw.order.includes(k)),...['calendar','calendarWeek'].filter(k=>!raw?.order?.includes(k))");
 once("const homeActionCatalog={","const homeActionCatalog={\n 'calendar':{label:'Open calendar',icon:'history',run:()=>bcCalendarOpen()},");
 once("'c:briefing':['Overview'","'c:calendar':['Life','Today’s agenda, event names and times'],\n  'c:calendarWeek':['Life','Seven-day calendar with event counts and upcoming agenda'],\n  'a:calendar':['Life','Open connected and sample calendars'],\n  'c:briefing':['Overview'");
 once("htmlParts.push(bcBriefing.markup());","htmlParts.push(bcBriefing.markup());\n htmlParts.push(bcCalendarMarkup('calendar'),bcCalendarMarkup('calendarWeek'));");
 once("function b533HomeSummary(key,d=overviewDay(state,localDate())){","function b533HomeSummary(key,d=overviewDay(state,localDate())){\n if(key==='calendar'||key==='calendarWeek')return bcCalendarCopy(key==='calendar'?'today':'week');");
 once("function connectEditor(send){","function connectEditor(send){\n bcCalendarOpen=()=>send({type:'calendar-open'});bcCalendarLife();");
 once("busy,apply,wait:()=>{waiting=true},","calendarHome:msg=>bcCalendarReceive(msg.summary),busy,apply,wait:()=>{waiting=true},");
 once("    if(type==='focus'&&n===1)return ui.focus();","    if(type==='focus'&&n===1)return ui.focus();\n    if(type==='alpha-calendar-home'&&n===2)return ui.calendarHome(msg);");
 once("function compact(tile,container,layout=homeLayout){","function compact(tile,container,layout=homeLayout){\n  if(tile.id==='c:calendar'||tile.id==='c:calendarWeek'){bcCalendarCompact(tile,container);return}");
 once("life:{title:'Life',items:[['smart','Daily overview'],['lists','My lists',true]]}","life:{title:'Life',items:[['smart','Daily overview'],['calendar','Calendar'],['lists','My lists',true]]}");
 once("nodes={smart:root.querySelector('.lists-smart-card'),lists:root.querySelector('.lists-my-card')}","nodes={smart:root.querySelector('.lists-smart-card'),calendar:root.querySelector('#bc-alpha-calendar-card'),lists:root.querySelector('.lists-my-card')}");
 once("refreshListsDefaultControls();v6ApplyLifeModules();","refreshListsDefaultControls();v6ApplyLifeModules();bcCalendarLife();");
 once("function renderHomeDashboard(){",String.raw`var bcCalendarPayload=null,bcCalendarOpen=()=>{},bcCalendarExpiry=null,bcCalendarLifeDay='',bcScheduleFilter='all',bcScheduleDone=false;
function bcCalendarShift(day,i){const d=new Date(day+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+i);return d.toISOString().slice(0,10)}
function bcCalendarValid(){const p=bcCalendarPayload;return p&&p.day===localDate()&&Date.now()-p.at<900000&&p.at<=Date.now()?p:null}
function bcCalendarCopy(kind){
 const p=bcCalendarValid();
 if(!p)return kind==='today'?'Open Calendars':kind==='week'?'Enable Home preview in Life':kind==='next'?'':'Not refreshed';
 const count=n=>n+' '+(n===1?'event':'events');
 if(kind==='today')return count(p.today)+' today';
 if(kind==='week')return count(p.week)+' in 7 days';
 if(kind==='next')return p.nextAt!==null&&p.nextAt>=Date.now()?'Next · '+new Date(p.nextAt).toLocaleString(undefined,{weekday:'short',hour:'numeric',minute:'2-digit'}):'See agenda for details';
 return 'Refreshed '+new Date(p.at).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'});
}
function bcCalendarReceive(next){
 clearTimeout(bcCalendarExpiry);bcCalendarPayload=null;
 const safeDay=(d,i)=>d&&d.date===bcCalendarShift(next.day,i)&&Number.isSafeInteger(d.count)&&d.count>=0&&d.count<=1800&&Array.isArray(d.items)&&d.items.length===Math.min(d.count,4)&&d.items.every(e=>e&&typeof e.title==='string'&&e.title.length<=160&&typeof e.when==='string'&&e.when.length<=60&&Number.isInteger(e.minute)&&e.minute>=-1&&e.minute<=1439&&['#245c9c','#20766e','#a56928','#7856a7','#b33f51'].includes(e.color));
 if(next&&Object.keys(next).length===6&&next.day===localDate()&&Number.isSafeInteger(next.at)&&next.at<=Date.now()&&Date.now()-next.at<900000&&Number.isSafeInteger(next.today)&&Number.isSafeInteger(next.week)&&next.today>=0&&next.week>=next.today&&next.week<=1800&&(next.nextAt===null||Number.isSafeInteger(next.nextAt))&&(next.board===null||next.board&&typeof next.board.partial==='boolean'&&Array.isArray(next.board.days)&&next.board.days.length===7&&next.board.days.every(safeDay)))bcCalendarPayload=next;
 if(!bcCalendarValid()?.board)bcCalendarLifeDay='';
 document.querySelectorAll('[data-bc-cal-surface]').forEach(el=>{el.innerHTML=bcCalendarContent(el.dataset.bcCalSurface,el.dataset.bcCalSize)});
 document.querySelectorAll('[data-home-key="calendar"] .b533-collapsed-summary').forEach(el=>el.textContent=bcCalendarCopy('today'));
 document.querySelectorAll('[data-home-key="calendarWeek"] .b533-collapsed-summary').forEach(el=>el.textContent=bcCalendarCopy('week'));
 bcCalendarLife();
 if(bcCalendarPayload)bcCalendarExpiry=setTimeout(()=>bcCalendarReceive(null),Math.min(900000-(Date.now()-next.at),new Date(new Date().setHours(24,0,0,0))-Date.now()));
}
function bcCalendarDate(day,opts){return new Date(day+'T12:00:00').toLocaleDateString(undefined,opts)}
function bcCalendarStrip(days,selected='',interactive=false){
 return '<span class="bc-cal-week" aria-label="Next seven days">'+days.map(d=>{
  const tag=interactive?'button':'span',chosen=d.date===selected;
  return '<'+tag+' class="bc-cal-day" '+(interactive?'type="button" data-bc-cal-day="'+esc(d.date)+'" aria-pressed="'+chosen+'" aria-label="'+esc(bcCalendarDate(d.date,{weekday:'long',month:'short',day:'numeric'})+', '+(d.count===null?'not refreshed':d.count+' events'))+'"':'')+(chosen?' data-current="yes"':'')+'><small>'+esc(bcCalendarDate(d.date,{weekday:'short'}))+'</small><strong>'+Number(d.date.slice(-2))+'</strong><small>'+ (d.count===null?'–':d.count===0?'·':d.count)+'</small></'+tag+'>'
 }).join('')+'</span>';
}
function bcCalendarRows(day,limit=4){
 if(!day||!day.count)return '<span class="bc-cal-empty">No events scheduled</span>';
 return '<span class="bc-cal-rows">'+day.items.slice(0,limit).map(e=>'<span class="bc-cal-event"><i style="background:'+e.color+'" aria-hidden="true"></i><span class="bc-cal-event-copy"><strong>'+esc(e.title)+'</strong><small>'+esc(e.when)+'</small></span></span>').join('')+(day.count>Math.min(day.items.length,limit)?'<small class="bc-cal-more">+'+(day.count-Math.min(day.items.length,limit))+' more · Open calendar</small>':'')+'</span>'
}
function bcCalendarContent(kind,size){
 const p=bcCalendarValid(),isWeek=kind==='calendarWeek',board=p?.board,day=localDate(),today=board?.days[0],short=size==='half'||size==='wide',large=size==='large'||size==='full';
 const headline='<span class="bc-cal-summary">'+esc(bcCalendarCopy(isWeek?'week':'today'))+'</span>';
 if(!p)return '<span class="bc-cal-empty-state">'+headline+'<small>'+esc(isWeek?'Connect and enable your week preview':'Enable calendar widgets in Life')+'</small></span>';
 const secondary='<small class="bc-cal-secondary">'+esc(bcCalendarCopy(isWeek?'today':'week'))+'</small>';
 if(!board)return '<span class="bc-cal-empty-state">'+headline+(size==='half'?'':secondary+'<small>'+esc(bcCalendarCopy('next'))+'</small>')+(large?'<small>Enable detailed Home &amp; Life widgets for event names.</small>':'')+'</span>';
 const warning=board.partial?'<small class="bc-cal-more">Partial calendar data</small>':'';
 if(isWeek){
  if(size==='half')return headline+warning;
  const upcoming=board.days.find(d=>d.count);
  return '<span class="bc-cal-week-body">'+(size==='wide'?'':headline)+bcCalendarStrip(board.days,day)+(size==='full'?board.days.filter(d=>d.count).map(d=>'<span class="bc-cal-subtitle">'+esc(d.date===day?'Today':bcCalendarDate(d.date,{weekday:'long',month:'short',day:'numeric'}))+'</span>'+bcCalendarRows(d,2)).join(''):large&&upcoming?'<span class="bc-cal-subtitle">'+esc(upcoming.date===day?'Today':bcCalendarDate(upcoming.date,{weekday:'long',month:'short',day:'numeric'}))+'</span>'+bcCalendarRows(upcoming,1):'')+(size==='square'&&upcoming?'<small>'+esc(upcoming.items[0]?.title||'Open calendar')+'</small>':'')+warning+'</span>';
 }
 const dateBlock='<span class="bc-cal-date-badge"><small>'+esc(bcCalendarDate(day,{month:'short'}))+'</small><strong>'+Number(day.slice(-2))+'</strong></span>';
 if(size==='half')return '<span class="bc-cal-half">'+dateBlock+'<span>'+headline+(today?.items[0]?'<small>'+esc(today.items[0].title)+'</small>':'')+'</span></span>';
 if(size==='wide')return '<span class="bc-cal-wide">'+dateBlock+'<span>'+headline+bcCalendarRows(today,1)+'</span></span>';
 return '<span class="bc-cal-today-body"><span class="bc-cal-date-line">'+dateBlock+'<span>'+headline+'<small>'+esc(bcCalendarDate(day,{weekday:'long'}))+'</small></span></span>'+bcCalendarRows(today,size==='square'?1:size==='large'?2:4)+(size==='full'?'<span class="bc-cal-subtitle">Tomorrow</span>'+bcCalendarRows(board.days[1],3):'')+warning+'</span>';
}
function bcCalendarTitle(k){return k==='calendarWeek'?'Calendar week':'Calendar'}
function bcCalendarMarkup(k){
 return '<article class="home-card"><div class="home-card-head"><h3><span class="b53184-card-icon">'+homeGlyph('history')+'</span>'+bcCalendarTitle(k)+'</h3><button type="button" class="home-link" onclick="bcCalendarOpen()">Open calendar →</button></div><div class="bc-calendar-full" data-bc-cal-surface="'+k+'" data-bc-cal-size="full">'+bcCalendarContent(k,'full')+'</div></article>';
}
function bcCalendarCompact(tile,container){
 const k=tile.id.slice(2),b=document.createElement('button');b.type='button';b.className='bc-grid-compact bc-calendar-compact';b.setAttribute('aria-label','Open '+bcCalendarTitle(k));b.dataset.calVariant=tile.size;
 b.innerHTML='<span class="bc-grid-widget-top"><span class="bc-grid-icon">'+homeGlyph('history')+'</span><span class="bc-grid-widget-title">'+bcCalendarTitle(k)+'</span><span class="bc-grid-arrow" aria-hidden="true">›</span></span><span class="bc-cal-compact-body" data-bc-cal-surface="'+k+'" data-bc-cal-size="'+tile.size+'">'+bcCalendarContent(k,tile.size)+'</span>';
 b.onclick=()=>bcCalendarOpen();container.prepend(b)
}
function bcScheduleNative(date){
 const out=[],minute=t=>/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(t||'')?Number(t.slice(0,2))*60+Number(t.slice(3)):1440;
 const add=(kind,title,when,sort,done,missed,action,color)=>out.push({kind,title:String(title||kind),when,minute:sort,done,missed,action,color});
 for(const o of scopedTodoOccurrences(state,date,'today','').filter(o=>o.date===date&&o.item.type!=='habit')){
  const t=minute(o.item.time);add('To-do',o.item.title,t===1440?'Anytime':todoTime(o.item.time),t,o.completed,o.missed,'tasks','#245c9c')
 }
 for(const o of habitTrackerRows(state,date,'')){
  const t=minute(o.item.time);add('Habit',o.item.title,t===1440?'Anytime':todoTime(o.item.time),t,o.completed,o.missed,'habits','#20766e')
 }
 const log=homeWorkoutFor(state,date),rest=a610RestFor(state,date);
 if(log||rest){const status=log?homeWorkoutStats(log).status:'planned-rest';add('Workout',log?.title||(rest?'Planned rest':'Training'),status==='finished'?'Finished':status==='progress'?'In progress':status==='rest'||status==='planned-rest'?'Rest day':'Planned',1440,status==='finished'||status==='rest',false,'training','#28664e')}
 for(const m of mealDayEntries(state,date))add('Meal',m.name,mealSlotLabel(m.slot,m),1440,m.status==='eaten',false,'meals','#a56928');
 return out;
}
function bcCalendarLife(){
 const root=document.querySelector('[data-bc-cal-life]');if(!root)return;
 const p=bcCalendarValid(),board=p?.board,today=localDate(),days=board?.days||Array.from({length:7},(_,i)=>({date:bcCalendarShift(today,i),count:null,items:[]}));
 const selected=days.some(d=>d.date===bcCalendarLifeDay)?bcCalendarLifeDay:today;bcCalendarLifeDay=selected;
 const date=days.find(d=>d.date===selected),native=bcScheduleNative(selected);
 const rows=[...(board?date.items.map(e=>({...e,kind:'Calendar',action:'calendar'})):[]),...native].filter(e=>(bcScheduleFilter==='all'||e.kind===bcScheduleFilter)&&(bcScheduleDone||!e.done&&!e.missed)).sort((a,b)=>a.minute-b.minute);
 const group=e=>e.minute<0?'All-day / ongoing':e.minute<1440?'Scheduled':'Anytime / planned';
 let previous='';
 const markup=rows.map(e=>{
  const g=group(e),heading=g!==previous?'<div class="bc-schedule-group">'+esc(g)+'</div>':'';previous=g;
  return heading+'<button type="button" class="bc-schedule-row" data-schedule-action="'+esc(e.action)+'"><i style="background:'+e.color+'"></i><span class="bc-schedule-time">'+esc(e.when)+'</span><span class="bc-schedule-copy"><strong>'+esc(e.title)+'</strong><small>'+esc(e.kind+(e.done?' · Done':e.missed?' · Not done':''))+'</small></span><span aria-hidden="true">›</span></button>';
 }).join('');
 root.innerHTML=bcCalendarStrip(days,selected,true)+'<div class="bc-cal-life-heading"><strong>'+esc(selected===today?'Today':bcCalendarDate(selected,{weekday:'long',month:'short',day:'numeric'}))+'</strong><small>'+esc(board?date.count+' '+(date.count===1?'event':'events'):'Not refreshed')+'</small></div><div class="bc-schedule-tools"><select aria-label="Filter schedule" id="bc-schedule-filter">'+['all','Calendar','To-do','Habit','Workout','Meal'].map(k=>'<option value="'+k+'" '+(k===bcScheduleFilter?'selected':'')+'>'+(k==='all'?'All activities':k)+'</option>').join('')+'</select><label><input type="checkbox" id="bc-schedule-done" '+(bcScheduleDone?'checked':'')+'> Show completed</label></div>'+(markup||'<p class="bc-cal-life-empty">No matching activities.</p>')+(board&&date.count>date.items.length&&(bcScheduleFilter==='all'||bcScheduleFilter==='Calendar')?'<small class="bc-cal-more">+'+(date.count-date.items.length)+' more calendar events · Open calendar</small>':'')+(!board?'<p class="bc-cal-life-empty">Enable detailed Home &amp; Life widgets in Calendars to include connected events.</p>':'')+(board?.partial?'<small class="bc-cal-more">Partial calendar data · open Calendars for details</small>':'')+(board?'<small class="bc-cal-refresh">'+esc(bcCalendarCopy('updated'))+'</small>':'');
 for(const b of root.querySelectorAll('[data-bc-cal-day]'))b.onclick=()=>{bcCalendarLifeDay=b.dataset.bcCalDay;bcCalendarLife();root.querySelector('[aria-pressed=true]')?.focus({preventScroll:true})};
 root.querySelector('#bc-schedule-filter').onchange=e=>{bcScheduleFilter=e.target.value;bcCalendarLife();root.querySelector('#bc-schedule-filter')?.focus({preventScroll:true})};
 root.querySelector('#bc-schedule-done').onchange=e=>{bcScheduleDone=e.target.checked;bcCalendarLife();root.querySelector('#bc-schedule-done')?.focus({preventScroll:true})};
 for(const b of root.querySelectorAll('[data-schedule-action]'))b.onclick=()=>{const a=b.dataset.scheduleAction;if(a==='calendar')bcCalendarOpen();else if(a==='tasks')a96OpenDayTasks(selected);else if(a==='habits'){navigateAppTab('todos','habits');setHabitTrackerDate(selected)}else if(a==='training')homeOpenWorkout(selected);else if(a==='meals')a96OpenDayMeals(selected)};
}
function renderHomeDashboard(){`);
 once('</head>', '<style id="alpha-calendar-widget-css">'+String.raw`
#planner-content .bc-life-calendar-card{min-width:0;grid-column:1/-1}
.bc-calendar-full,.bc-cal-today-body,.bc-cal-week-body,.bc-cal-empty-state,.bc-cal-rows{display:grid;gap:6px;min-width:0}
.bc-calendar-compact.bc-grid-compact{min-height:0;min-width:0;justify-content:flex-start;gap:5px;text-align:left}
.bc-calendar-compact .bc-grid-widget-top{flex:none}
.bc-cal-compact-body{display:block;min-height:0;min-width:0;width:100%;overflow:hidden}
.bc-calendar-compact small,.bc-calendar-full small,.bc-life-calendar-card small{font-weight:500;line-height:1.2;color:inherit;opacity:.8}
.bc-cal-summary{font-weight:730;line-height:1.2;font-size:14px;display:block;overflow:hidden;text-overflow:ellipsis}
.bc-cal-empty-state small,.bc-cal-secondary,.bc-cal-week-body>small{font-size:11px;overflow:hidden;text-overflow:ellipsis}
.bc-calendar-full .bc-cal-summary{font-size:17px}
.bc-cal-date-badge{flex:none;display:grid;justify-items:center;align-content:center;border-radius:9px;background:var(--accent-soft);color:var(--accent-text);min-width:38px;padding:4px;line-height:1.1}
.bc-cal-date-badge small{text-transform:uppercase;opacity:1;font-weight:700;font-size:10px}
.bc-cal-date-badge strong{font-size:21px;line-height:1.1}
.bc-cal-date-line,.bc-cal-half,.bc-cal-wide{display:flex;gap:7px;align-items:center;min-width:0}
.bc-cal-date-line>span:last-child,.bc-cal-half>span:last-child,.bc-cal-wide>span:last-child{min-width:0;flex:1;display:grid;gap:3px}
.bc-cal-half>span:last-child small{font-size:10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bc-cal-event{display:flex;gap:6px;align-items:stretch;min-width:0;border-top:1px solid var(--border);padding:4px 0 0}
.bc-cal-event i{width:3px;border-radius:4px;flex:none}.bc-cal-event-copy{display:grid;gap:2px;min-width:0;flex:1}
.bc-cal-event-copy strong{font-size:12px;font-weight:680;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;line-height:1.2}
.bc-cal-event-copy small,.bc-cal-more,.bc-cal-empty{font-size:10px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bc-cal-week{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:3px;min-width:0}
.bc-cal-day{display:grid;align-content:center;justify-items:center;min-width:0;min-height:44px;line-height:1.1;padding:3px 1px;border-radius:7px;background:var(--subtle-surface);color:var(--ink);border:1px solid transparent;gap:2px}
.bc-cal-day small{font-size:8px;line-height:1.1;white-space:nowrap;overflow:hidden;text-overflow:clip;max-width:100%}
.bc-cal-day strong{font-size:13px;line-height:1.1}.bc-cal-day[data-current=yes]{background:var(--accent-soft);border-color:var(--accent-border);color:var(--accent-text)}
.bc-cal-day[aria-pressed=true]{background:var(--accent);border-color:var(--accent);color:var(--on-accent)}
.bc-cal-life-heading{display:flex;justify-content:space-between;gap:8px;align-items:center;margin:12px 0 4px;font-size:14px}
.bc-life-calendar-card .bc-cal-day{min-height:58px;padding:5px 1px}.bc-life-calendar-card .bc-cal-day small{font-size:10px}.bc-life-calendar-card .bc-cal-day strong{font-size:16px}
.bc-life-calendar-card .bc-cal-event-copy strong,.bc-calendar-full .bc-cal-event-copy strong{font-size:14px;white-space:normal;overflow-wrap:anywhere}
.bc-life-calendar-card .bc-cal-event-copy small,.bc-calendar-full .bc-cal-event-copy small{font-size:12px}
.bc-cal-life-empty{font-size:13px;color:var(--muted);margin:6px 0}
.bc-cal-refresh,.bc-cal-subtitle{display:block;font-size:12px;font-weight:650;margin-top:4px}
.bc-calendar-compact[data-cal-variant=wide]{gap:4px}.bc-calendar-compact[data-cal-variant=wide] .bc-cal-day{min-height:35px;padding:1px}.bc-calendar-compact[data-cal-variant=wide] .bc-cal-wide .bc-cal-event{border:0;padding:0}
.bc-calendar-compact[data-cal-variant=half] .bc-cal-date-badge{min-width:30px;padding:3px}.bc-calendar-compact[data-cal-variant=half] .bc-cal-date-badge strong{font-size:17px}
.bc-calendar-compact[data-cal-variant=half] .bc-cal-summary{font-size:12px}
.bc-calendar-compact[data-cal-variant=square] .bc-cal-week{gap:1px}.bc-calendar-compact[data-cal-variant=square] .bc-cal-day{padding:3px 0}.bc-calendar-compact[data-cal-variant=square] .bc-cal-day strong{font-size:10px}.bc-calendar-compact[data-cal-variant=square] .bc-cal-day small{font-size:7px}
#planner-content #home :is([data-bc-size=half],[data-bc-size=square],[data-bc-size=large]) .bc-calendar-compact{flex-direction:column;align-items:stretch;justify-content:flex-start;padding:7px;gap:4px}
#planner-content #home [data-bc-size=wide] .bc-calendar-compact{flex-direction:row;align-items:center;gap:8px;padding:8px}
#planner-content #home [data-bc-size=wide] .bc-calendar-compact .bc-grid-widget-top{flex:0 0 30%;width:30%}
#planner-content #home [data-bc-size=wide] .bc-calendar-compact .bc-cal-compact-body{flex:1;width:auto}
#planner-content #home [data-bc-size=large] .bc-calendar-compact .bc-cal-week-body{gap:3px}
#planner-content #home [data-bc-size=large] .bc-calendar-compact .bc-cal-day{min-height:35px}
@media(max-width:350px){#planner-content #home [data-bc-size=large] .bc-calendar-compact .bc-cal-subtitle{display:none}}
.bc-schedule-tools{display:flex;justify-content:space-between;align-items:center;gap:7px;flex-wrap:wrap;margin:8px 0}
.bc-schedule-tools select{min-height:44px;max-width:100%;border:1px solid var(--border);background:var(--surface);color:var(--ink);border-radius:8px;padding:6px;font:inherit;font-size:13px}
.bc-schedule-tools label{display:flex;align-items:center;gap:5px;font-size:12px;min-height:44px}.bc-schedule-tools input{accent-color:var(--accent)}
.bc-schedule-group{font-size:11px;font-weight:700;color:var(--muted);margin:10px 0 4px}
.bc-schedule-row{width:100%;min-height:52px;display:grid;grid-template-columns:3px minmax(60px,25%) minmax(0,1fr) auto;align-items:center;gap:8px;padding:8px 0;border:0;border-top:1px solid var(--border);border-radius:0;background:transparent;color:var(--ink);text-align:left}
.bc-schedule-row i{height:100%;min-height:28px;border-radius:4px}.bc-schedule-time{font-size:11px;color:var(--muted);overflow-wrap:anywhere}.bc-schedule-copy{display:grid;gap:3px;min-width:0}.bc-schedule-copy strong{font-size:13px;overflow-wrap:anywhere}.bc-schedule-copy small{font-size:11px}
@media(max-width:350px){.bc-calendar-compact .bc-grid-widget-title{font-size:11px}.bc-cal-date-badge strong{font-size:17px}.bc-cal-event-copy strong{font-size:11px}}
`+'</style></head>');
 return html
}
