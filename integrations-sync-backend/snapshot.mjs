// Private CalDAV proof: bounded safe iCalendar parsing, same limits as Alpha 12.1.
// Never return descriptions, attachments, credentials or raw provider bodies.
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
