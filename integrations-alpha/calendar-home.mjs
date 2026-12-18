// Alpha-only composition of the hash-verified production planner. Presentation
// summaries are memory-only. Titles cross only with the dedicated board consent.
export function installCalendarHome(html){
 function once(a,b){if(html.split(a).length!==2)throw Error('Unexpected calendar widget template: '+a.slice(0,60));html=html.replace(a,()=>b)}
 once("briefing:'Intelligence'};","briefing:'Intelligence',calendar:'Calendar',calendarWeek:'Calendar week',calendarTomorrow:'Tomorrow',calendarNext:'Next event',calendarSchedule:'Today’s schedule'};");
 once("...b5310Optional.filter(k=>!Array.isArray(raw?.order)||!raw.order.includes(k))","...b5310Optional.filter(k=>!Array.isArray(raw?.order)||!raw.order.includes(k)),...['calendar','calendarWeek','calendarTomorrow','calendarNext','calendarSchedule'].filter(k=>!raw?.order?.includes(k))");
 once("const homeActionCatalog={","const homeActionCatalog={\n 'calendar':{label:'Open calendar',icon:'history',run:()=>bcCalendarOpen()},\n 'calendar-month':{label:'Calendar month',icon:'history',run:()=>bcCalendarOpen('month',localDate())},\n 'calendar-schedule':{label:'Open schedule',icon:'list',run:()=>bcScheduleOpen()},");
 once("'c:briefing':['Overview'","'c:calendar':['Life','Today’s agenda, event names and times'],\n  'c:calendarWeek':['Life','Seven-day calendar with event counts and upcoming agenda'],\n  'c:calendarTomorrow':['Life','Tomorrow’s events with date and agenda'],\n  'c:calendarNext':['Life','Next scheduled calendar event and time'],\n  'c:calendarSchedule':['Life','Today’s calendar, tasks, habits, workouts and meals'],\n  'a:calendar':['Life','Open connected and sample calendars'],\n  'a:calendar-month':['Life','Jump straight to the calendar month'],\n  'a:calendar-schedule':['Life','Open the combined Life schedule'],\n  'c:briefing':['Overview'");
 once("htmlParts.push(bcBriefing.markup());","htmlParts.push(bcBriefing.markup());\n htmlParts.push(bcCalendarMarkup('calendar'),bcCalendarMarkup('calendarWeek'),bcCalendarMarkup('calendarTomorrow'),bcCalendarMarkup('calendarNext'),bcCalendarMarkup('calendarSchedule'));");
 once("function b533HomeSummary(key,d=overviewDay(state,localDate())){","function b533HomeSummary(key,d=overviewDay(state,localDate())){\n if(['calendar','calendarWeek','calendarTomorrow','calendarNext','calendarSchedule'].includes(key))return bcCalendarTileSummary(key);");
 once("function connectEditor(send){","function connectEditor(send){\n bcCalendarOpen=(view,date)=>view&&date?send({type:'calendar-open',route:{view,date}}):send({type:'calendar-open'});bcCalendarLife();");
 once("busy,apply,wait:()=>{waiting=true},","calendarHome:msg=>bcCalendarReceive(msg.summary),busy,apply,wait:()=>{waiting=true},");
 once("    if(type==='focus'&&n===1)return ui.focus();","    if(type==='focus'&&n===1)return ui.focus();\n    if(type==='alpha-calendar-home'&&n===2)return ui.calendarHome(msg);");
 once("  training:{exercises:'Exercise count',sets:'Sets checked',sections:'Workout sections'},","  training:{exercises:'Exercise count',sets:'Sets checked',sections:'Workout sections'},\n  calendar:{date:'Date badge',events:'Today’s event names',tomorrow:'Tomorrow preview in full card'},\n  calendarTomorrow:{date:'Date badge',events:'Event names and times'},\n  calendarWeek:{strip:'Seven-day date strip',events:'Agenda previews'},\n  calendarNext:{title:'Event name',time:'Scheduled time'},\n  calendarSchedule:{calendar:'Calendar events',tasks:'To-dos',habits:'Habits',training:'Workouts',meals:'Meals'},");
 once("function compact(tile,container,layout=homeLayout){","function compact(tile,container,layout=homeLayout){\n  if(['c:calendar','c:calendarWeek','c:calendarTomorrow','c:calendarNext','c:calendarSchedule'].includes(tile.id)){bcCalendarCompact(tile,container,layout);return}");
 once("life:{title:'Life',items:[['smart','Daily overview'],['lists','My lists',true]]}","life:{title:'Life',items:[['smart','Daily overview'],['calendar','Calendar'],['lists','My lists',true]]}");
 once("nodes={smart:root.querySelector('.lists-smart-card'),lists:root.querySelector('.lists-my-card')}","nodes={smart:root.querySelector('.lists-smart-card'),calendar:root.querySelector('#bc-alpha-calendar-card'),lists:root.querySelector('.lists-my-card')}");
 once("refreshListsDefaultControls();v6ApplyLifeModules();","refreshListsDefaultControls();v6ApplyLifeModules();bcCalendarLife();");
 once("function renderHomeDashboard(){",String.raw`var bcCalendarPayload=null,bcCalendarOpen=()=>{},bcCalendarExpiry=null,bcCalendarLifeDay='',bcScheduleKinds=['Calendar','To-do','Habit','Workout','Meal'],bcScheduleFilters=new Set(bcScheduleKinds),bcScheduleDone=false,bcScheduleMode='day',bcScheduleSearch='',bcScheduleSettings=false;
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
 if(next&&Object.keys(next).length===6&&next.day===localDate()&&Number.isSafeInteger(next.at)&&next.at<=Date.now()&&Date.now()-next.at<900000&&Number.isSafeInteger(next.today)&&Number.isSafeInteger(next.week)&&next.today>=0&&next.week>=next.today&&next.week<=1800&&(next.nextAt===null||Number.isSafeInteger(next.nextAt))&&(next.board===null||next.board&&typeof next.board.partial==='boolean'&&Array.isArray(next.board.days)&&next.board.days.length===7&&next.board.days.every(safeDay)&&(next.nextAt===null?next.board.next===null:next.board.next&&typeof next.board.next.title==='string'&&next.board.next.title.length<=160&&['#245c9c','#20766e','#a56928','#7856a7','#b33f51'].includes(next.board.next.color))))bcCalendarPayload=next;
 if(!bcCalendarValid()?.board)bcScheduleSearch='';
 document.querySelectorAll('[data-bc-cal-surface]').forEach(el=>{el.innerHTML=bcCalendarContent(el.dataset.bcCalSurface,el.dataset.bcCalSize,el.dataset.bcCalFields?.split(',').filter(Boolean)||bcCalendarFields(el.dataset.bcCalSurface))});
 document.querySelectorAll('[data-home-key="calendar"] .b533-collapsed-summary').forEach(el=>el.textContent=bcCalendarCopy('today'));
 for(const k of ['calendarWeek','calendarTomorrow','calendarNext','calendarSchedule'])document.querySelectorAll('[data-home-key="'+k+'"] .b533-collapsed-summary').forEach(el=>el.textContent=bcCalendarTileSummary(k));
 bcCalendarLife();
 if(bcCalendarPayload)bcCalendarExpiry=setTimeout(()=>bcCalendarReceive(null),Math.min(900000-(Date.now()-next.at),new Date(new Date().setHours(24,0,0,0))-Date.now()));
}
function bcCalendarDate(day,opts){return new Date(day+'T12:00:00').toLocaleDateString(undefined,opts)}
function bcCalendarStrip(days,selected='',interactive=false,home=false){
 return '<span class="bc-cal-week" aria-label="Next seven days">'+days.map(d=>{
  const tag=interactive?'button':'span',chosen=d.date===selected;
  return '<'+tag+' class="bc-cal-day" '+(interactive?'type="button" data-bc-cal-day="'+esc(d.date)+'" '+(home?'onclick="bcCalendarOpen(&quot;day&quot;,this.dataset.bcCalDay)" ':'')+'aria-pressed="'+chosen+'" aria-label="'+esc(bcCalendarDate(d.date,{weekday:'long',month:'short',day:'numeric'})+', '+(d.count===null?'not refreshed':d.count+' events'))+'"':'')+(chosen?' data-current="yes"':'')+'><small>'+esc(bcCalendarDate(d.date,{weekday:'short'}))+'</small><strong>'+Number(d.date.slice(-2))+'</strong><small>'+ (d.count===null?'–':d.count===0?'·':d.count)+'</small></'+tag+'>'
 }).join('')+'</span>';
}
function bcCalendarRows(day,limit=4){
 if(!day||!day.count)return '<span class="bc-cal-empty">No events scheduled</span>';
 return '<span class="bc-cal-rows">'+day.items.slice(0,limit).map(e=>'<span class="bc-cal-event"><i style="background:'+e.color+'" aria-hidden="true"></i><span class="bc-cal-event-copy"><strong>'+esc(e.title)+'</strong><small>'+esc(e.when)+'</small></span></span>').join('')+(day.count>Math.min(day.items.length,limit)?'<small class="bc-cal-more">+'+(day.count-Math.min(day.items.length,limit))+' more · Open calendar</small>':'')+'</span>'
}
function bcCalendarFields(kind,layout=homeLayout){return layout?.widgetPrefs?.['c:'+kind]?.fields||({calendar:['date','events','tomorrow'],calendarTomorrow:['date','events'],calendarWeek:['strip','events'],calendarNext:['title','time'],calendarSchedule:['calendar','tasks','habits','training','meals']})[kind]||[]}
function bcCalendarContent(kind,size,fields=bcCalendarFields(kind)){
 if(kind==='calendarNext')return bcCalendarNextContent(size,fields);if(kind==='calendarSchedule')return bcCalendarScheduleContent(size,fields);
 const p=bcCalendarValid(),isWeek=kind==='calendarWeek',isTomorrow=kind==='calendarTomorrow',board=p?.board,day=isTomorrow?bcCalendarShift(localDate(),1):localDate(),today=board?.days[isTomorrow?1:0],short=size==='half'||size==='wide',large=size==='large'||size==='full';
 const headline='<span class="bc-cal-summary">'+esc(bcCalendarTileSummary(kind,fields))+'</span>';
 if(!p)return '<span class="bc-cal-empty-state">'+headline+'<small>'+esc(isWeek?'Connect and enable your week preview':'Enable calendar widgets in Life')+'</small></span>';
 const secondary='<small class="bc-cal-secondary">'+esc(bcCalendarCopy(isWeek?'today':'week'))+'</small>';
 if(!board)return '<span class="bc-cal-empty-state">'+headline+(size==='half'?'':secondary+'<small>'+esc(bcCalendarCopy('next'))+'</small>')+(large?'<small>Enable detailed Home &amp; Life widgets for event names.</small>':'')+'</span>';
 const warning=board.partial?'<small class="bc-cal-more">Partial calendar data</small>':'';
 if(isWeek){
  if(size==='half')return headline+warning;
  const upcoming=board.days.find(d=>d.count);
  return '<span class="bc-cal-week-body">'+(size==='wide'&&fields.includes('strip')?'':headline)+(fields.includes('strip')?bcCalendarStrip(board.days,day,size==='full',true):'')+(fields.includes('events')&&size==='full'?board.days.filter(d=>d.count).map(d=>'<span class="bc-cal-subtitle">'+esc(d.date===day?'Today':bcCalendarDate(d.date,{weekday:'long',month:'short',day:'numeric'}))+'</span>'+bcCalendarRows(d,2)).join(''):fields.includes('events')&&large&&upcoming?'<span class="bc-cal-subtitle">'+esc(upcoming.date===day?'Today':bcCalendarDate(upcoming.date,{weekday:'long',month:'short',day:'numeric'}))+'</span>'+bcCalendarRows(upcoming,1):'')+(fields.includes('events')&&size==='square'&&upcoming?'<small>'+esc(upcoming.items[0]?.title||'Open calendar')+'</small>':'')+warning+'</span>';
 }
 const dateBlock=fields.includes('date')?'<span class="bc-cal-date-badge"><small>'+esc(bcCalendarDate(day,{month:'short'}))+'</small><strong>'+Number(day.slice(-2))+'</strong></span>':'';
 if(size==='half')return '<span class="bc-cal-half">'+dateBlock+'<span>'+headline+(fields.includes('events')&&today?.items[0]?'<small>'+esc(today.items[0].title)+'</small>':'')+'</span></span>';
 if(size==='wide')return '<span class="bc-cal-wide">'+dateBlock+'<span>'+headline+(fields.includes('events')?bcCalendarRows(today,1):'')+'</span></span>';
 return '<span class="bc-cal-today-body"><span class="bc-cal-date-line">'+dateBlock+'<span>'+headline+'<small>'+esc(bcCalendarDate(day,{weekday:'long'}))+'</small></span></span>'+(fields.includes('events')?bcCalendarRows(today,size==='square'?1:size==='large'?2:4):'')+(fields.includes('tomorrow')&&size==='full'&&!isTomorrow?'<span class="bc-cal-subtitle">Tomorrow</span>'+bcCalendarRows(board.days[1],3):'')+warning+'</span>';
}
function bcCalendarTitle(k){return ({calendar:'Calendar',calendarWeek:'Calendar week',calendarTomorrow:'Tomorrow',calendarNext:'Next event',calendarSchedule:'Today’s schedule'})[k]||'Calendar'}
function bcCalendarTileSummary(k,fields=bcCalendarFields(k)){
 const p=bcCalendarValid();
 if(k==='calendarTomorrow')return p?.board?p.board.days[1].count+' '+(p.board.days[1].count===1?'event':'events')+' tomorrow':'Tomorrow’s agenda';
 if(k==='calendarNext')return !p?'Open calendar':p.nextAt===null?'No upcoming timed events':p.nextAt<Date.now()?'Refresh for next event':(fields.includes('title')?p.board?.next?.title:null)||(fields.includes('time')?bcCalendarCopy('next'):'Next scheduled event');
 if(k==='calendarSchedule'){const count=bcScheduleNative(localDate()).filter(e=>!e.done&&!e.missed&&fields.includes(e.action)).length;return count+' plans'+(p&&fields.includes('calendar')?' · '+p.today+' events':'')}
 return bcCalendarCopy(k==='calendarWeek'?'week':'today')
}
function bcCalendarNextContent(size,fields){
 const p=bcCalendarValid(),next=p?.board?.next,at=p?.nextAt,valid=at!==null&&Number.isFinite(at)&&at>=Date.now();
 if(!valid)return '<span class="bc-cal-empty-state"><strong class="bc-cal-summary">'+esc(bcCalendarTileSummary('calendarNext',fields))+'</strong><small>'+esc(!p?'Refresh calendar preview':p.nextAt===null?'All-day events are in Calendar': 'Open calendar for current agenda')+'</small></span>';
 const d=new Date(at),day=homeDateKey(d),when=(day===localDate()?'Today':bcCalendarDate(day,{weekday:'short',month:'short',day:'numeric'}))+' · '+d.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'});
 return '<span class="bc-cal-today-body">'+(fields.includes('time')?'<span class="bc-next-time">'+esc(when)+'</span>':'')+'<span class="bc-cal-event"><i style="background:'+(next?.color||'#245c9c')+'"></i><span class="bc-cal-event-copy"><strong>'+esc(fields.includes('title')&&next?.title||'Scheduled event')+'</strong>'+(size!=='half'?'<small>'+esc(!next&&fields.includes('title')?'Enable detailed widgets for name':'Open for calendar details')+'</small>':'')+'</span></span>'+(p.board?.partial?'<small class="bc-cal-more">Partial calendar data</small>':'')+'</span>'
}
function bcCalendarScheduleContent(size,fields){
 const p=bcCalendarValid(),native=bcScheduleNative(localDate()).filter(e=>!e.done&&!e.missed&&fields.includes(e.action)),events=fields.includes('calendar')?p?.board?.days[0]:null,rows=[...native,...(events?.items||[]).map(e=>({...e,kind:'Calendar'}))].sort((a,b)=>a.minute-b.minute),limit=({half:0,square:2,wide:1,large:4,full:8})[size]||0;
 const parts=rows.slice(0,limit).map(e=>'<span class="bc-cal-event"><i style="background:'+e.color+'"></i><span class="bc-cal-event-copy"><strong>'+esc(e.title)+'</strong><small>'+esc(e.kind+' · '+e.when)+'</small></span></span>').join('');
 return '<span class="bc-cal-today-body"><strong class="bc-cal-summary">'+esc(bcCalendarTileSummary('calendarSchedule',fields))+'</strong>'+parts+(limit&&native.length+(events?.count||0)>limit?'<small class="bc-cal-more">View full schedule</small>':'')+(fields.includes('calendar')&&!p?'<small>Calendar not refreshed</small>':fields.includes('calendar')&&p&&!p.board?'<small>Calendar event names off</small>':p?.board?.partial&&fields.includes('calendar')?'<small class="bc-cal-more">Partial calendar data</small>':'')+'</span>'
}
function bcScheduleOpen(){bcScheduleMode='day';bcCalendarLifeDay=localDate();openListsOverview();bcCalendarLife();const card=document.getElementById('bc-alpha-calendar-card');if(card){card.hidden=false;card.scrollIntoView({block:'start',behavior:'smooth'})}}
function bcCalendarTileOpen(k){
 if(k==='calendarSchedule'){bcScheduleOpen();return}
 if(k==='calendarTomorrow'){bcCalendarOpen('day',bcCalendarShift(localDate(),1));return}
 if(k==='calendarNext'){const p=bcCalendarValid();if(p?.nextAt>=Date.now()){bcCalendarOpen('day',homeDateKey(new Date(p.nextAt)));return}}
 bcCalendarOpen();
}
function bcCalendarMarkup(k){
 return '<article class="home-card"><div class="home-card-head"><h3><span class="b53184-card-icon">'+homeGlyph('history')+'</span>'+bcCalendarTitle(k)+'</h3><button type="button" class="home-link" data-cal-tile="'+k+'" onclick="bcCalendarTileOpen(this.dataset.calTile)">'+(k==='calendarSchedule'?'Open schedule':'Open calendar')+' →</button></div><div class="bc-calendar-full" data-bc-cal-surface="'+k+'" data-bc-cal-size="full" data-bc-cal-fields="'+bcCalendarFields(k).join(',')+'">'+bcCalendarContent(k,'full')+'</div></article>';
}
function bcCalendarCompact(tile,container,layout=homeLayout){
 const k=tile.id.slice(2),fields=bcCalendarFields(k,layout),b=document.createElement('button');b.type='button';b.className='bc-grid-compact bc-calendar-compact';b.setAttribute('aria-label','Open '+bcCalendarTitle(k));b.dataset.calVariant=tile.size;
 b.innerHTML='<span class="bc-grid-widget-top"><span class="bc-grid-icon">'+homeGlyph('history')+'</span><span class="bc-grid-widget-title">'+bcCalendarTitle(k)+'</span><span class="bc-grid-arrow" aria-hidden="true">›</span></span><span class="bc-cal-compact-body" data-bc-cal-surface="'+k+'" data-bc-cal-size="'+tile.size+'" data-bc-cal-fields="'+fields.join(',')+'">'+bcCalendarContent(k,tile.size,fields)+'</span>';
 b.onclick=()=>bcCalendarTileOpen(k);container.prepend(b)
}
function bcScheduleNative(date){
 const out=[],minute=t=>/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(t||'')?Number(t.slice(0,2))*60+Number(t.slice(3)):1440;
 const add=(kind,title,when,sort,done,missed,action,color,record={})=>out.push({kind,title:String(title||kind),when,minute:sort,done,missed,action,color,date,...record});
 for(const o of scopedTodoOccurrences(state,date,'today','').filter(o=>o.date===date&&o.item.type!=='habit')){
  const t=minute(o.item.time);add('To-do',o.item.title,t===1440?'Anytime':todoTime(o.item.time),t,o.completed,o.missed,'tasks','#245c9c',{id:o.item.id,source:o.source||'',checkable:true})
 }
 for(const o of habitTrackerRows(state,date,'')){
  const t=minute(o.item.time);add('Habit',o.item.title,t===1440?'Anytime':todoTime(o.item.time),t,o.completed,o.missed,'habits','#20766e',{id:o.item.id,source:'',checkable:habitRowCompletion(o,date,'tracker').checkable})
 }
 const log=homeWorkoutFor(state,date),rest=a610RestFor(state,date);
 if(log||rest){const status=log?homeWorkoutStats(log).status:'planned-rest';add('Workout',log?.title||(rest?'Planned rest':'Training'),status==='finished'?'Finished':status==='progress'?'In progress':status==='rest'||status==='planned-rest'?'Rest day':'Planned',1440,status==='finished'||status==='rest',false,'training','#28664e')}
 for(const m of mealDayEntries(state,date))add('Meal',m.name,mealSlotLabel(m.slot,m),1440,m.status==='eaten',false,'meals','#a56928',{slot:m.slot});
 return out;
}
function bcScheduleRows(date,board){
 const native=bcScheduleNative(date);
 const events=board?.days.find(d=>d.date===date);
 return [...(events?.items||[]).map(e=>({...e,date,kind:'Calendar',action:'calendar'})),...native].filter(e=>bcScheduleFilters.has(e.kind)&&(bcScheduleDone||!e.done&&!e.missed)&&(!bcScheduleSearch||e.title.toLocaleLowerCase().includes(bcScheduleSearch.trim().toLocaleLowerCase()))).sort((a,b)=>a.minute-b.minute);
}
function bcScheduleItemRow(e,index){
 const done=e.done?' · Done':e.missed?' · Not done':'';
 const check=e.checkable?'<button type="button" class="bc-schedule-check" '+(e.source?'data-dated-check="'+esc(e.id)+'" data-dated-source="'+esc(e.source)+'"':'data-todo-id="'+esc(e.id)+'" data-todo-date="'+esc(e.date)+'"')+' aria-label="'+esc((e.done?'Undo ':'Complete ')+e.title)+'" aria-pressed="'+!!e.done+'">'+(e.done?'✓':e.missed?'×':'○')+'</button>':'';
 return '<div class="bc-schedule-line">'+check+'<button type="button" class="bc-schedule-row" data-schedule-index="'+index+'" data-schedule-action="'+esc(e.action)+'" '+(e.source?'data-dated-edit="'+esc(e.id)+'" data-dated-source="'+esc(e.source)+'"':'')+'><i style="background:'+e.color+'"></i><span class="bc-schedule-time">'+esc(e.when)+'</span><span class="bc-schedule-copy"><strong>'+esc(e.title)+'</strong><small>'+esc(e.kind+done)+'</small></span><span aria-hidden="true">›</span></button></div>';
}
function bcCalendarLife(){
 const root=document.querySelector('[data-bc-cal-life]');if(!root)return;
 const p=bcCalendarValid(),board=p?.board,today=localDate(),days=board?.days||Array.from({length:7},(_,i)=>({date:bcCalendarShift(today,i),count:null,items:[]}));
 const selected=days.some(d=>d.date===bcCalendarLifeDay)?bcCalendarLifeDay:today;bcCalendarLifeDay=selected;
 const date=days.find(d=>d.date===selected),dates=bcScheduleMode==='week'?days:[date],allRows=[];
 const dateLabel=d=>d===today?'Today':bcCalendarDate(d,{weekday:'long',month:'short',day:'numeric'});
 const markup=dates.map(d=>{
  const rows=bcScheduleRows(d.date,board),group=e=>e.minute<0?'All-day / ongoing':e.minute<1440?'Scheduled':'Anytime / planned';let previous='';
  const more=board&&d.count>d.items.length&&bcScheduleFilters.has('Calendar')?'<button class="bc-schedule-more" type="button" data-schedule-calendar="'+esc(d.date)+'">'+(d.count-d.items.length)+' more calendar events · Open day</button>':'';
  const visible=rows.map(e=>{const g=group(e),heading=g!==previous?'<div class="bc-schedule-group">'+esc(g)+'</div>':'';previous=g;const index=allRows.push(e)-1;return heading+bcScheduleItemRow(e,index)}).join('');
  if(bcScheduleMode==='week'&&!rows.length&&!more)return '';
  return (bcScheduleMode==='week'?'<div class="bc-schedule-day-head"><strong>'+esc(dateLabel(d.date))+'</strong><button type="button" data-schedule-calendar="'+esc(d.date)+'">Calendar ›</button></div>':'')+(visible||'<p class="bc-cal-life-empty">No matching activities.</p>')+more;
 }).join('');
 const filters=bcScheduleKinds.map(k=>'<label class="bc-schedule-chip"><input type="checkbox" data-schedule-kind="'+k+'" '+(bcScheduleFilters.has(k)?'checked':'')+'><span>'+k+'</span></label>').join('');
 root.innerHTML=bcCalendarStrip(days,selected,true)+'<div class="bc-cal-life-heading"><strong>'+esc(bcScheduleMode==='week'?'Next seven days':dateLabel(selected))+'</strong><button type="button" class="home-link" data-schedule-calendar="'+esc(selected)+'">'+esc(board?(date.count+' '+(date.count===1?'event':'events')):'Not refreshed')+' ›</button></div><div class="bc-schedule-view"><button type="button" data-schedule-mode="day" aria-pressed="'+(bcScheduleMode==='day')+'">Day</button><button type="button" data-schedule-mode="week" aria-pressed="'+(bcScheduleMode==='week')+'">7 days</button><button type="button" data-schedule-today>Today</button><button type="button" data-schedule-month>Month ›</button></div><details class="bc-schedule-options" '+(bcScheduleSettings?'open':'')+'><summary>Filters <small>'+bcScheduleFilters.size+'/5 types'+(bcScheduleDone?' · Completed shown':'')+'</small></summary><div class="bc-schedule-filter-grid">'+filters+'</div><label class="bc-schedule-done-label"><input type="checkbox" id="bc-schedule-done" '+(bcScheduleDone?'checked':'')+'> Show completed</label><label class="bc-schedule-search-label">Search schedule<input type="search" id="bc-schedule-search" maxlength="100" placeholder="Search the displayed dates"></label><button type="button" data-schedule-reset>Reset filters</button></details><details class="bc-schedule-options"><summary>Add to '+esc(dateLabel(selected))+'</summary><div class="bc-schedule-quick"><button type="button" data-schedule-add="task">+ To-do</button><button type="button" data-schedule-add="habit">+ Habit</button><button type="button" data-schedule-add="meal">+ Meal</button><button type="button" data-schedule-add="workout">Workout ›</button></div></details>'+(markup||'<p class="bc-cal-life-empty">No matching activities in this period.</p>')+(!board?'<p class="bc-cal-life-empty">Enable detailed Home &amp; Life widgets in Calendars to include connected events.</p>':'')+(board?.partial?'<small class="bc-cal-more">Partial calendar data · open Calendars for details</small>':'')+(board?'<small class="bc-cal-refresh">'+esc(bcCalendarCopy('updated'))+'</small>':'');
 for(const b of root.querySelectorAll('[data-bc-cal-day]'))b.onclick=()=>{bcCalendarLifeDay=b.dataset.bcCalDay;bcScheduleMode='day';bcCalendarLife();root.querySelector('[aria-pressed=true]')?.focus({preventScroll:true})};
 for(const b of root.querySelectorAll('[data-schedule-mode]'))b.onclick=()=>{bcScheduleMode=b.dataset.scheduleMode;bcCalendarLife();root.querySelector('[data-schedule-mode='+bcScheduleMode+']')?.focus({preventScroll:true})};
 root.querySelector('[data-schedule-today]').onclick=()=>{bcCalendarLifeDay=today;bcScheduleMode='day';bcCalendarLife()};
 root.querySelector('[data-schedule-month]').onclick=()=>bcCalendarOpen('month',selected);
 root.querySelector('.bc-schedule-options').ontoggle=e=>{if(e.target.isConnected)bcScheduleSettings=e.target.open};
 for(const c of root.querySelectorAll('[data-schedule-kind]'))c.onchange=()=>{if(c.checked)bcScheduleFilters.add(c.dataset.scheduleKind);else bcScheduleFilters.delete(c.dataset.scheduleKind);bcScheduleSettings=true;bcCalendarLife();root.querySelector('[data-schedule-kind="'+c.dataset.scheduleKind+'"]')?.focus({preventScroll:true})};
 root.querySelector('#bc-schedule-done').onchange=e=>{bcScheduleDone=e.target.checked;bcScheduleSettings=true;bcCalendarLife();root.querySelector('#bc-schedule-done')?.focus({preventScroll:true})};
 const search=root.querySelector('#bc-schedule-search');search.value=bcScheduleSearch;search.oninput=e=>{bcScheduleSearch=e.target.value.slice(0,100);const pos=e.target.selectionStart;bcScheduleSettings=true;bcCalendarLife();const field=root.querySelector('#bc-schedule-search');field.focus({preventScroll:true});try{field.setSelectionRange(pos,pos)}catch{}};
 root.querySelector('[data-schedule-reset]').onclick=()=>{bcScheduleFilters=new Set(bcScheduleKinds);bcScheduleDone=false;bcScheduleSearch='';bcCalendarLife()};
 for(const b of root.querySelectorAll('[data-schedule-calendar]'))b.onclick=()=>bcCalendarOpen('day',b.dataset.scheduleCalendar);
 for(const b of root.querySelectorAll('[data-schedule-add]'))b.onclick=()=>{const a=b.dataset.scheduleAdd;if(a==='meal')a71OpenAdd(selected);else if(a==='workout')homeOpenWorkout(selected);else {openTodoEditor(null,a==='habit'?'builtin-habits':'');const field=document.getElementById('todo-date');field.value=selected;field.dispatchEvent(new Event('change'))}};
 for(const b of root.querySelectorAll('[data-schedule-index]'))b.onclick=()=>{const e=allRows[Number(b.dataset.scheduleIndex)];if(!e)return;const a=e.action;if(a==='calendar')bcCalendarOpen('day',e.date);else if(a==='tasks'||a==='habits')openTodoEditor(e.id);else if(a==='training')homeOpenWorkout(e.date);else if(a==='meals'){selectMealDate(e.date);openMealEditor(e.slot)}};
 // Use Basecamp's existing exact-occurrence actions and safe dated-list helpers.
 bindTodoRows(root);bindDatedListRows(root);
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
.bc-next-time{font-size:12px;font-weight:720;line-height:1.2;color:var(--accent-text)}
.bc-schedule-view{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;margin:8px 0}
.bc-schedule-view button{min-height:42px;padding:5px 1px;font-size:12px;overflow:hidden}
.bc-schedule-view [aria-pressed=true]{background:var(--accent);border-color:var(--accent);color:var(--on-accent)}
.bc-schedule-options{border:1px solid var(--border);border-radius:12px;margin:7px 0;padding:0 9px}
.bc-schedule-options>summary{display:flex;justify-content:space-between;align-items:center;min-height:44px;font-size:13px;font-weight:680;cursor:pointer;list-style:none;gap:5px}
.bc-schedule-options>summary::after{content:'⌄';font-size:15px;margin-left:auto}
.bc-schedule-options[open]>summary::after{content:'⌃'}
.bc-schedule-filter-grid,.bc-schedule-quick{display:flex;gap:6px;flex-wrap:wrap;padding:3px 0 10px}
.bc-schedule-chip{display:flex;align-items:center;gap:3px;min-height:38px;border:1px solid var(--border);border-radius:10px;padding:3px 6px;font-size:12px;color:var(--ink)}
.bc-schedule-chip:has(input:checked){background:var(--accent-soft);border-color:var(--accent-border)}
.bc-schedule-options input[type=checkbox]{accent-color:var(--accent);flex:none;width:15px;height:15px}
.bc-schedule-done-label,.bc-schedule-search-label{display:flex;align-items:center;gap:6px;font-size:12px;min-height:38px;margin-bottom:5px}
.bc-schedule-search-label{display:grid;gap:4px}.bc-schedule-search-label input{width:100%;min-height:44px;font-size:16px}
.bc-schedule-options [data-schedule-reset]{margin:4px 0 10px;font-size:12px;min-height:40px}
.bc-schedule-quick button{flex:1 1 40%;min-height:42px;font-size:13px;padding:5px}
.bc-schedule-line{display:flex;align-items:center;gap:6px;border-top:1px solid var(--border);min-width:0}
.bc-schedule-line .bc-schedule-row{border:0;flex:1;min-width:0}
.bc-schedule-check{width:44px;height:44px;flex:none;padding:0;font-size:20px;color:var(--accent-text);border-radius:10px;background:var(--accent-soft)}
.bc-schedule-check[aria-pressed=true]{background:var(--accent);color:var(--on-accent)}
.bc-schedule-day-head{display:flex;align-items:center;justify-content:space-between;margin-top:16px;padding:6px 0;border-bottom:1px solid var(--border);font-size:14px;gap:5px}
.bc-schedule-day-head button,.bc-schedule-more{font-size:12px;min-height:40px;padding:5px 8px}.bc-schedule-more{width:100%;margin-top:5px}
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
