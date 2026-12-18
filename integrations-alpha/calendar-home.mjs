// Alpha-only composition of the hash-verified 6.1.10 planner. Only a temporary
// counts/time presentation payload crosses to the opaque planner; no raw events.
export function installCalendarHome(html){
 function once(a,b){if(html.split(a).length!==2)throw Error('Unexpected calendar widget template: '+a.slice(0,60));html=html.replace(a,()=>b)}
 once("briefing:'Intelligence'};","briefing:'Intelligence',calendar:'Calendar'};");
 // The new widget is available in the gallery, not forced into existing layouts.
 once("...b5310Optional.filter(k=>!Array.isArray(raw?.order)||!raw.order.includes(k))","...b5310Optional.filter(k=>!Array.isArray(raw?.order)||!raw.order.includes(k)),...(!raw?.order?.includes('calendar')?['calendar']:[])");
 once("const homeActionCatalog={","const homeActionCatalog={\n 'calendar':{label:'Open calendar',icon:'history',run:()=>bcCalendarOpen()},");
 once("'c:briefing':['Overview'","'c:calendar':['Life','Today’s events, seven-day count and next scheduled time'],\n  'a:calendar':['Life','Open connected and sample calendars'],\n  'c:briefing':['Overview'");
 once("htmlParts.push(bcBriefing.markup());","htmlParts.push(bcBriefing.markup());\n htmlParts.push(bcCalendarMarkup());");
 once("function b533HomeSummary(key,d=overviewDay(state,localDate())){","function b533HomeSummary(key,d=overviewDay(state,localDate())){\n if(key==='calendar')return bcCalendarCopy('today');");
 once("function connectEditor(send){","function connectEditor(send){\n bcCalendarOpen=()=>send({type:'calendar-open'});");
 once("busy,apply,wait:()=>{waiting=true},","calendarHome:msg=>bcCalendarReceive(msg.summary),busy,apply,wait:()=>{waiting=true},");
 once("    if(type==='focus'&&n===1)return ui.focus();","    if(type==='focus'&&n===1)return ui.focus();\n    if(type==='alpha-calendar-home'&&n===2)return ui.calendarHome(msg);");
 once("function compact(tile,container,layout=homeLayout){","function compact(tile,container,layout=homeLayout){\n  if(tile.id==='c:calendar'){bcCalendarCompact(tile,container);return}");
 once("function renderHomeDashboard(){",String.raw`var bcCalendarPayload=null,bcCalendarOpen=()=>{},bcCalendarExpiry=null;
function bcCalendarCopy(kind){
 const p=bcCalendarPayload;
 const valid=p&&p.day===localDate()&&Date.now()-p.at<900000;
 if(!valid)return kind==='today'?'Open Calendars':kind==='week'?'Enable Home preview in Life':kind==='next'?'':'Not refreshed';
 const count=n=>n+' '+(n===1?'event':'events');
 if(kind==='today')return count(p.today)+' today';
 if(kind==='week')return count(p.week)+' in 7 days';
 if(kind==='next')return p.nextAt!==null&&p.nextAt>=Date.now()?'Next · '+new Date(p.nextAt).toLocaleString(undefined,{weekday:'short',hour:'numeric',minute:'2-digit'}):'See agenda for details';
 return 'Refreshed '+new Date(p.at).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'});
}
function bcCalendarReceive(next){
 clearTimeout(bcCalendarExpiry);
 bcCalendarPayload=null;
 if(next&&Object.keys(next).length===5&&next.day===localDate()&&Number.isSafeInteger(next.at)&&next.at<=Date.now()&&Date.now()-next.at<900000&&Number.isSafeInteger(next.today)&&Number.isSafeInteger(next.week)&&next.today>=0&&next.week>=next.today&&next.week<=1800&&(next.nextAt===null||Number.isSafeInteger(next.nextAt)))bcCalendarPayload=next;
 document.querySelectorAll('[data-alpha-calendar-copy]').forEach(el=>el.textContent=bcCalendarCopy(el.dataset.alphaCalendarCopy));
 document.querySelectorAll('[data-home-key="calendar"] .b533-collapsed-summary').forEach(el=>el.textContent=bcCalendarCopy('today'));
 if(bcCalendarPayload)bcCalendarExpiry=setTimeout(()=>bcCalendarReceive(null),Math.min(900000-(Date.now()-next.at),new Date(new Date().setHours(24,0,0,0))-Date.now()));
}
function bcCalendarText(kind,tag='span'){return '<'+tag+' data-alpha-calendar-copy="'+kind+'">'+esc(bcCalendarCopy(kind))+'</'+tag+'>'}
function bcCalendarMarkup(){
 return '<article class="home-card"><div class="home-card-head"><h3><span class="b53184-card-icon">'+homeGlyph('history')+'</span>Calendar</h3><button type="button" class="home-link" onclick="bcCalendarOpen()">Open calendar →</button></div><div class="bc-calendar-full">'+bcCalendarText('today','strong')+bcCalendarText('week')+bcCalendarText('next')+bcCalendarText('updated','small')+'</div></article>';
}
function bcCalendarCompact(tile,container){
 const b=document.createElement('button');b.type='button';b.className='bc-grid-compact bc-calendar-compact';b.setAttribute('aria-label','Open Calendar');
 b.innerHTML='<span class="bc-grid-widget-top"><span class="bc-grid-icon">'+homeGlyph('history')+'</span><span class="bc-grid-widget-title">Calendar</span><span class="bc-grid-arrow" aria-hidden="true">›</span></span><span class="bc-grid-value bc-grid-summary-lines">'+bcCalendarText('today')+(tile.size==='half'?'':bcCalendarText('week')+bcCalendarText('next'))+'</span>';
 b.onclick=()=>bcCalendarOpen();container.prepend(b)
}
function renderHomeDashboard(){`);
 once('</head>', '<style id="alpha-calendar-widget-css">.bc-calendar-full{display:grid;gap:6px;padding:8px 0}.bc-calendar-full strong{font-size:20px}.bc-calendar-full small{color:var(--muted);font-size:12px}.bc-calendar-compact [data-alpha-calendar-copy=week],.bc-calendar-compact [data-alpha-calendar-copy=next]{font-size:12px;font-weight:500;color:inherit}.bc-calendar-compact [data-alpha-calendar-copy=next]:empty{display:none}</style></head>');
 return html
}
