// Persistent Apple sync: parse server-expanded occurrences and a narrow fallback for simple annual all-day events.
import {createHash} from "node:crypto";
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
 if(!zone)throw Error('Floating time requires viewer timezone');
 const formatter=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
 const wall=t=>{const q=Object.fromEntries(formatter.formatToParts(t).map(x=>[x.type,x.value]));return Date.UTC(+q.year,+q.month-1,+q.day,+q.hour,+q.minute,+q.second)};
 // Test the adjacent offsets to recognize repeated hours; choose the earlier
 // occurrence, per iCalendar local-time semantics. Nonexistent times skip.
 const candidates=[-86400000,0,86400000].map(offset=>{const t=p.stamp+offset;return p.stamp-(wall(t)-t)}).filter(t=>wall(t)===p.stamp);
 if(!candidates.length)throw Error('Unsupported time in time zone');
 return Math.min(...candidates)
}
function parseTime(prop,timeZone){
 if(!prop)throw Error('Missing event date');
 const p=parts(prop.value);
 if(p.allDay)return {allDay:true,day:p.day};
 return {allDay:false,instant:p.utc?p.stamp:zonedStamp(p,prop.zone||timeZone)}
}
const get=(ev,k)=>ev.find(x=>x.name===k);
export function parseCalendarSnapshot(text,{expanded=false,timeZone,range}={}){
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
 const events=[],seen=new Map(),warnings={recurring:0,unsupported:0,cancelled:0,duplicate:0};
 const rules=['RRULE','RDATE','EXDATE','EXRULE'],hasRule=e=>rules.some(k=>get(e,k));
 const groups=new Map();
 for(const [index,e] of raw.entries()){
  const uid=get(e,'UID')?.value||'anonymous-'+index;
  if(!groups.has(uid))groups.set(uid,[]);groups.get(uid).push(e)
 }
 const within=e=>{
  if(!range)return true;
  const first=new Date(range.start).toISOString().slice(0,10),last=new Date(range.end).toISOString().slice(0,10);
  return e.allDay?e.startDay<last&&e.endDay>first:e.startAt<range.end&&(e.endAt===e.startAt?e.startAt>=range.start:e.endAt>range.start)
 };
 function identity(uid,instance){return createHash('sha256').update(JSON.stringify([uid,instance])).digest('hex')}
 function normalize(e,uid,instance){
  const startProp=get(e,'DTSTART'),start=parseTime(startProp,timeZone),endProp=get(e,'DTEND'),duration=get(e,'DURATION');
  if(endProp&&duration)throw Error('Conflicting end');
  let end=endProp?parseTime(endProp,timeZone):start.allDay?{allDay:true,day:shiftDay(start.day,1)}:{...start};
  if(duration)end=durationEnd(start,startProp,duration.value,timeZone);
  if(start.allDay!==end.allDay||(start.allDay?end.day<=start.day:end.instant<start.instant))throw Error('Invalid range');
  const title=cleanText(unescapeText(get(e,'SUMMARY')?.value||'Untitled event'))||'Untitled event';
  return {id:identity(uid,instance),title,allDay:start.allDay,...(start.allDay?{startDay:start.day,endDay:end.day}:{startAt:start.instant,endAt:end.instant})}
 }
 function append(e){
  if(!within(e))return;
  const previous=seen.get(e.id);
  if(previous){warnings.duplicate++;if(JSON.stringify(previous)!==JSON.stringify(e)){// Do not guess between conflicting versions.
   const i=events.indexOf(previous);if(i>=0)events.splice(i,1);seen.set(e.id,previous);
  }return}
  if(events.length>=MAX_EVENTS)throw Error('Too many instances');
  seen.set(e.id,e);events.push(e)
 }
 for(const [uid,group] of groups){
  // RFC 4791 expansion strips recurrence rules. If the provider returned an
  // unexpanded series, never mistake the master or its exceptions for occurrences.
  if(group.some(hasRule)||(!expanded&&group.some(e=>get(e,'RECURRENCE-ID')))){
   // Narrow fallback for ordinary all-day annual birthdays when a server ignores
   // or refuses expansion. Complex rules and overrides remain explicitly skipped.
   try{
    if(group.length!==1||!range||get(group[0],'STATUS')?.value.toUpperCase()==='CANCELLED')throw Error('Unsupported series');
    const e=group[0],instances=annualDates(e,range);
    for(const instance of instances){const patched=e.filter(p=>!['DTSTART','DTEND','DURATION'].includes(p.name)).concat({name:'DTSTART',value:instance.day.replace(/-/g,''),zone:null},{name:'DTEND',value:instance.end.replace(/-/g,''),zone:null});append(normalize(patched,uid,instance.day))}
   }catch{warnings.recurring+=group.length}
   continue
  }
  // A cancelled occurrence suppresses a duplicate of exactly that occurrence,
  // not every occurrence sharing the series UID.
  const instanceKey=e=>{
   const rid=get(e,'RECURRENCE-ID');
   if(!rid)return 'initial';
   const stamp=parseTime(rid,timeZone);return stamp.allDay?stamp.day:String(stamp.instant)
  };
  const cancelled=new Set();
  for(const e of group)if(get(e,'STATUS')?.value.toUpperCase()==='CANCELLED'){
   warnings.cancelled++;try{cancelled.add(instanceKey(e))}catch{warnings.unsupported++}
  }
  for(const e of group){
   if(get(e,'STATUS')?.value.toUpperCase()==='CANCELLED')continue;
   try{const instance=instanceKey(e);if(cancelled.has(instance))continue;append(normalize(e,uid,instance))}
   catch{warnings.unsupported++}
  }
 }
 return {name,events,warnings};
}
// Explicit RFC duration subset (positive, bounded). Nominal days are advanced
// in wall time, then exact hours/minutes/seconds are added to the instant.
function durationEnd(start,startProp,value,timeZone){
 const m=String(value).match(/^\+?P(?:(\d{1,3})W|(?:(\d{1,3})D)?(?:T(?:(\d{1,3})H)?(?:(\d{1,3})M)?(?:(\d{1,3})S)?)?)$/);
 if(!m||!m.slice(1).some(x=>x!==undefined)||/T$/.test(value))throw Error('Unsupported duration');
 const days=+(m[1]||0)*7+ +(m[2]||0),seconds=+(m[3]||0)*3600+ +(m[4]||0)*60+ +(m[5]||0);
 if(days>366||seconds>366*86400||(!days&&!seconds))throw Error('Unsupported duration');
 if(start.allDay){if(seconds||/T/.test(value))throw Error('All-day duration must be days');return {allDay:true,day:shiftDay(start.day,days)}}
 const p=parts(startProp.value);let instant=start.instant;
 if(days){const d=new Date(p.stamp);d.setUTCDate(d.getUTCDate()+days);const shifted=parts(d.toISOString().slice(0,19).replace(/[-:]/g,'')+(p.utc?'Z':''));instant=p.utc?shifted.stamp:zonedStamp(shifted,startProp.zone||timeZone)}
 return {allDay:false,instant:instant+seconds*1000}
}
function annualDates(e,range){
 const getAll=k=>e.filter(p=>p.name===k),start=parts(get(e,'DTSTART')?.value||'');
 if(!start.allDay||getAll('RRULE').length!==1||get(e,'RDATE')||get(e,'EXRULE')||get(e,'RECURRENCE-ID'))throw Error('Unsupported annual series');
 const rule=Object.create(null);
 for(const chunk of get(e,'RRULE').value.toUpperCase().split(';')){
  const [k,v,...extra]=chunk.split('=');if(extra.length||!v||Object.hasOwn(rule,k)||!['FREQ','INTERVAL','BYMONTH','BYMONTHDAY','COUNT','UNTIL'].includes(k))throw Error('Unsupported annual rule');rule[k]=v
 }
 if(rule.FREQ!=='YEARLY'||(rule.BYMONTH&&+rule.BYMONTH!==start.nums[1])||(rule.BYMONTHDAY&&+rule.BYMONTHDAY!==start.nums[2])||(rule.COUNT&&rule.UNTIL))throw Error('Unsupported annual rule');
 const count=rule.COUNT?Number(rule.COUNT):Infinity,interval=rule.INTERVAL?Number(rule.INTERVAL):1;
 if((rule.COUNT&&!/^[1-9]\d{0,5}$/.test(rule.COUNT))||(rule.INTERVAL&&!/^[1-9]\d{0,2}$/.test(rule.INTERVAL)))throw Error('Invalid recurrence count');
 const until=rule.UNTIL?parts(rule.UNTIL):null;if(until&&!until.allDay)throw Error('Unsupported annual until');
 const exclusions=new Set();for(const prop of getAll('EXDATE'))for(const v of prop.value.split(',')){const d=parts(v);if(!d.allDay)throw Error('Unsupported exclusion');exclusions.add(d.day)}
 const startTime={allDay:true,day:start.day};const duration=get(e,'DURATION'),endProp=get(e,'DTEND');if(duration&&endProp)throw Error('Conflicting end');
 const end=endProp?parseTime(endProp):duration?durationEnd(startTime,get(e,'DTSTART'),duration.value):{allDay:true,day:shiftDay(start.day,1)};
 if(!end.allDay)throw Error('Unsupported annual end');const days=(Date.parse(end.day)-Date.parse(start.day))/86400000;
 if(!Number.isInteger(days)||days<1||days>366)throw Error('Unsupported annual duration');
 const from=new Date(range.start).toISOString().slice(0,10),to=new Date(range.end).toISOString().slice(0,10),lastYear=Number(to.slice(0,4));
 const out=[];let occurrences=0;
 for(let year=start.nums[0];year<=lastYear&&year<=2100;year+=interval){
  const candidate=String(year)+start.day.slice(4);let d;try{d=parts(candidate.replace(/-/g,''))}catch{continue}// leap-day years without Feb 29 are skipped.
  if(until&&d.day>until.day)break;
  if(++occurrences>count)break;
  const finish=shiftDay(d.day,days);
  if(!exclusions.has(d.day)&&d.day<to&&finish>from)out.push({day:d.day,end:finish})
 }
 return out
}
