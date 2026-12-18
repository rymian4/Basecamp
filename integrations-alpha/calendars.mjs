// Provider-neutral calendar source and occurrence model, with two local adapters.
// An imported snapshot never leaves this module's in-memory store.
const pad=n=>String(n).padStart(2,'0');
export function dayKey(date=new Date()){return [date.getFullYear(),pad(date.getMonth()+1),pad(date.getDate())].join('-')}
export function shiftDay(day,offset){const d=new Date(day+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+offset);return d.toISOString().slice(0,10)}
const MAX_BYTES=1024*1024,MAX_EVENTS=2000;
const cleanText=(s,max=200)=>String(s||'').replace(/\x00/g,'').replace(/[\x01-\x1f\x7f]/g,' ').trim().slice(0,max);
function unescapeText(s){return s.replace(/\\([nN,;\\])/g,(_,c)=>c.toLowerCase()==='n'?' ':c)}
function property(line){
 // The colon separating name/parameters/value may not be inside quotes.
 let quoted=false,pos=-1;
 for(let i=0;i<line.length;i++){if(line[i]==='"')quoted=!quoted;else if(line[i]===':'&&!quoted){pos=i;break}}
 if(pos<1)return null;
 const head=line.slice(0,pos),name=head.split(';')[0].toUpperCase(),zone=head.match(/(?:^|;)TZID=(?:"([^"]+)"|([^;]+))/i);
 return {name,value:line.slice(pos+1),zone:zone?.[1]||zone?.[2]||null};
}
function parts(value){
 const m=value.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/);
 if(!m)throw Error('Unsupported date format');
 const [,y,mo,d,h='00',mi='00',s='00',z]=m,nums=[y,mo,d,h,mi,s].map(Number),[Y,M,D,H,Min,S]=nums;
 if(Y<1900||Y>2100||H>23||Min>59||S>59)throw Error('Invalid event date');
 const stamp=Date.UTC(Y,M-1,D,H,Min,S),dt=new Date(stamp);
 if(dt.getUTCFullYear()!==Y||dt.getUTCMonth()!==M-1||dt.getUTCDate()!==D)throw Error('Invalid event date');
 return {day:y+'-'+mo+'-'+d,nums,stamp,allDay:!m[4],utc:!!z};
}
function zonedStamp(p,zone){
 if(!zone){const [Y,M,D,H,Min,S]=p.nums;const d=new Date(Y,M-1,D,H,Min,S);if(d.getHours()!==H||d.getMinutes()!==Min)throw Error('Unsupported local time');return d.valueOf()}
 const formatter=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
 const wall=t=>{const q=Object.fromEntries(formatter.formatToParts(t).map(x=>[x.type,x.value]));return Date.UTC(+q.year,+q.month-1,+q.day,+q.hour,+q.minute,+q.second)};
 // Test the adjacent offsets to recognize repeated hours; choose the earlier
 // occurrence, per iCalendar local-time semantics. Nonexistent times skip.
 const candidates=[-86400000,0,86400000].map(offset=>{const t=p.stamp+offset;return p.stamp-(wall(t)-t)}).filter(t=>wall(t)===p.stamp);
 if(!candidates.length)throw Error('Unsupported time in time zone');
 return Math.min(...candidates)
}
function parseTime(prop){
 if(!prop)throw Error('Missing event date');
 const p=parts(prop.value);
 if(p.allDay)return {allDay:true,day:p.day};
 return {allDay:false,instant:p.utc?p.stamp:zonedStamp(p,prop.zone)}
}
const get=(ev,k)=>ev.find(x=>x.name===k);
export function parseCalendarSnapshot(text){
 if(typeof text!=='string'||new TextEncoder().encode(text).length>MAX_BYTES)throw Error('Choose an .ics file under 1 MB.');
 const lines=text.replace(/^\uFEFF/,'').replace(/\r\n|\r/g,'\n').replace(/\n[ \t]/g,'').split('\n');
 if(lines[0]?.toUpperCase()!=='BEGIN:VCALENDAR'||lines.filter(x=>x.toUpperCase()==='END:VCALENDAR').length!==1)throw Error('Choose a valid iCalendar (.ics) file.');
 const stack=[],raw=[];let item=null,name='',finished=false;
 for(const line of lines){
  if(!line.trim())continue;if(finished)throw Error('Invalid calendar file');
  const p=property(line);if(!p)throw Error('Invalid calendar file');
  if(p.name==='BEGIN'){
   const type=p.value.toUpperCase();
   if(!stack.length&&type!=='VCALENDAR')throw Error('Invalid calendar file');
   if(type==='VCALENDAR'&&stack.length)throw Error('Invalid calendar nesting');
   if(type==='VEVENT'){if(stack.length!==1)throw Error('Invalid event nesting');item=[]}
   stack.push(type);if(stack.length>12)throw Error('Invalid calendar nesting');
  }else if(p.name==='END'){
   const type=stack.pop();if(type!==p.value.toUpperCase())throw Error('Invalid calendar file');
   if(type==='VEVENT'){raw.push(item);item=null;if(raw.length>MAX_EVENTS)throw Error('Choose a smaller calendar export (up to 2,000 events).')}
   if(type==='VCALENDAR')finished=true;
  }else if(stack.length===2&&stack[1]==='VEVENT')item.push(p);
  else if(stack.length===1&&p.name==='X-WR-CALNAME')name=cleanText(unescapeText(p.value),80)
 }
 if(stack.length||!finished)throw Error('Invalid calendar file');
 const recurring=new Set(raw.filter(e=>['RRULE','RDATE','EXDATE','RECURRENCE-ID','EXRULE'].some(k=>get(e,k))).map(e=>get(e,'UID')?.value).filter(Boolean));
 const events=[],seen=new Set(),warnings={recurring:0,unsupported:0,cancelled:0,duplicate:0};
 for(const e of raw){
  const uid=get(e,'UID')?.value;
  if(['RRULE','RDATE','EXDATE','RECURRENCE-ID','EXRULE'].some(k=>get(e,k))||recurring.has(uid)){warnings.recurring++;continue}
  if(get(e,'STATUS')?.value.toUpperCase()==='CANCELLED'){warnings.cancelled++;continue}
  if(uid&&seen.has(uid)){warnings.duplicate++;continue}
  try{
   const start=parseTime(get(e,'DTSTART')),endProp=get(e,'DTEND');
   // Duration-only events are deliberately not misrepresented.
   if(get(e,'DURATION'))throw Error('Unsupported duration');
   const end=endProp?parseTime(endProp):start.allDay?{allDay:true,day:shiftDay(start.day,1)}:{...start};
   if(start.allDay!==end.allDay|| (start.allDay?end.day<=start.day:end.instant<start.instant))throw Error('Invalid range');
   const title=cleanText(unescapeText(get(e,'SUMMARY')?.value||'Untitled event'))||'Untitled event';
   events.push({id:'item-'+events.length,title,allDay:start.allDay,...(start.allDay?{startDay:start.day,endDay:end.day}:{startAt:start.instant,endAt:end.instant})});
   if(uid)seen.add(uid);
  }catch{warnings.unsupported++}
 }
 return {name,events,warnings};
}
export function mockCalendarSources(profile,today=dayKey()){
 const at=(d,h,m=0)=>new Date(d+'T'+pad(h)+':'+pad(m)+':00').valueOf();
 const source=(id,name,color,events)=>({id:'apple:'+profile+':'+id,provider:'calendar',accountId:profile,calendarId:id,name,color,mode:'mock',events});
 const timed=(id,title,day,h,m=0)=>({id,title,allDay:false,startAt:at(day,h,m),endAt:at(day,h,m)+3600000});
 return [
  source('personal','Personal','#2164a0',[timed('personal1',profile==='sample-a'?'Evening plans':'Morning appointment',today,profile==='sample-a'?18:9)]),
  source('birthdays','Birthdays','#90612d',[{id:'birthday1',title:'Sample birthday',allDay:true,startDay:shiftDay(today,1),endDay:shiftDay(today,2)}]),
  source('work','Work','#28786a',[timed('work1','Project check-in',today,10,30),timed('work2','Weekly planning',shiftDay(today,2),14)])
 ]
}
const COLORS=['#2164a0','#28786a','#90612d','#795aa3','#a54860'];
export function createCalendarStore({profile,device,connections}){
 const imported=new Map();let serial=0;
 const selectionKey='calendar-selection';
 function selections(){try{const raw=JSON.parse(device.getItem(selectionKey)||'{}');return raw&&typeof raw==='object'&&!Array.isArray(raw)?raw:{}}catch{return {}}}
 function sources(){
  const s=connections.status('calendar'),mock=s.status==='connected'&&s.scopes.includes('calendar.events.read')?mockCalendarSources(profile):[];
  return [...mock,...imported.values()].map(source=>({...source,selected:source.mode==='snapshot'?source.selected:selections()[source.id]!==false}))
 }
 function setSelected(id,selected){
  const source=sources().find(s=>s.id===id);if(!source||typeof selected!=='boolean')throw Error('Unknown calendar');
  if(source.mode==='snapshot'){imported.get(id).selected=selected;return}
  const state=selections();state[id]=selected;device.setItem(selectionKey,JSON.stringify(state))
 }
 function addSnapshot(parsed,name){
  const id='snapshot:'+profile+':'+(++serial);
  const source={id,provider:'calendar',accountId:profile,calendarId:id,name:cleanText(name||parsed.name||'Imported calendar',80)||'Imported calendar',color:COLORS[(serial-1)%COLORS.length],mode:'snapshot',selected:true,events:parsed.events,warnings:parsed.warnings};
  imported.set(id,source);return id;
 }
 function removeSnapshot(id){return imported.delete(id)}
 return {sources,setSelected,addSnapshot,removeSnapshot};
}
export function agenda(sources,from,days){
 const until=shiftDay(from,days),first=new Date(from+'T00:00:00').valueOf(),last=new Date(until+'T00:00:00').valueOf();
 const items=[];
 for(const source of sources.filter(s=>s.selected))for(const e of source.events){
  const included=e.allDay?e.startDay<until&&e.endDay>from:e.startAt<last&&(e.startAt===e.endAt?e.startAt>=first:e.endAt>first);
  if(!included)continue;
  const day=e.allDay?e.startDay:dayKey(new Date(e.startAt));items.push({...e,key:source.id+':'+e.id,sourceId:source.id,sourceName:source.name,provider:source.provider,sourceMode:source.mode,color:source.color,day:day<from?from:day});
 }
 return items.sort((a,b)=>a.day.localeCompare(b.day)||Number(b.allDay)-Number(a.allDay)||(a.startAt??0)-(b.startAt??0)||a.title.localeCompare(b.title)||a.key.localeCompare(b.key))
}
