'use strict';
const {createHash}=require('node:crypto');
const {GateError}=require('./guard.cjs');
const fail=(code='invalid-argument',message='Choose an exact calendar event and valid date/time.')=>{throw new GateError(code,message)};
const exact=(x,keys)=>x&&Object.getPrototypeOf(x)===Object.prototype&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const idOK=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const dayOK=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
const dayInZone=(stamp,zone)=>new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(stamp));
function zoneOK(z){try{return typeof z==='string'&&z.length<=100&&new Intl.DateTimeFormat('en',{timeZone:z}).resolvedOptions().timeZone===z}catch{return false}}
const HASH=s=>createHash('sha256').update(s).digest('hex');
const dateTime=x=>{
 if(typeof x!=='string')fail();
 const m=/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):(\d{2})(Z|[+-]\d{2}:\d{2})$/.exec(x);
 if(!m||!dayOK(m[1])||Number(m[2])>23||Number(m[3])>59||Number(m[4])>59||!Number.isFinite(Date.parse(x)))fail();
 return new Date(x).toISOString().replace('.000Z','Z');
};
function eventValues(v,zone,now){
 if(typeof v.title!=='string'||v.title!==v.title.trim()||!v.title||v.title.length>160||/[\x00-\x1f\x7f]/.test(v.title)||typeof v.allDay!=='boolean')fail();
 let start,end;
 if(v.allDay){if(!dayOK(v.start)||!dayOK(v.end))fail();start=v.start;end=v.end;}
 else {start=dateTime(v.start);end=dateTime(v.end);}
 const a=Date.parse(start),b=Date.parse(end);
 if(b<=a||b-a>14*86400000)fail('invalid-argument','End must follow start by no more than 14 days (all-day end is exclusive).');
 const today=dayInZone(now,zone),date=v.allDay?start:dayInZone(a,zone);
 if(Date.parse(date)<Date.parse(today)-90*86400000||Date.parse(date)>Date.parse(today)+365*86400000)fail('invalid-argument','Event start is outside the supported date window.');
 return {title:v.title,allDay:v.allDay,start,end};
}
function normalizeCommand(c,zone,now){
 if(!zoneOK(zone)||!c||!idOK(c.calendarId))fail();
 const base=['type','calendarId'],values=['title','allDay','start','end'],target=['eventId','date'];
 if(c.type==='create_calendar_event'&&exact(c,[...base,...values]))return {type:c.type,calendarId:c.calendarId,...eventValues(c,zone,now)};
 if(!idOK(c.eventId)||!dayOK(c.date)||Math.abs(Date.parse(c.date)-Date.parse(dayInZone(now,zone)))>366*86400000)fail();
 if(c.type==='update_calendar_event'&&exact(c,[...base,...target,...values]))return {type:c.type,calendarId:c.calendarId,eventId:c.eventId,date:c.date,...eventValues(c,zone,now)};
 if(c.type==='cancel_calendar_event'&&exact(c,[...base,...target]))return {type:c.type,calendarId:c.calendarId,eventId:c.eventId,date:c.date};
 fail();
}
const escapeText=s=>s.replace(/\\/g,'\\\\').replace(/;/g,'\\;').replace(/,/g,'\\,');
const unescapeText=s=>s.replace(/\\([\\;,nN])/g,(_,x)=>/[nN]/.test(x)?'\n':x);
const utcStamp=x=>x.replace(/[-:]/g,'').replace('.000Z','Z');
const fold=line=>{let out='',part='',bytes=0;for(const c of line){const n=Buffer.byteLength(c);if(bytes+n>75){out+=part+'\r\n';part=' ';bytes=1}part+=c;bytes+=n}return out+part};
const serialize=lines=>lines.map(fold).join('\r\n')+'\r\n';
const dateLine=(key,x,allDay)=>key+(allDay?';VALUE=DATE:':':')+(allDay?x.replace(/-/g,''):utcStamp(x));
const eventFields=v=>['SUMMARY:'+escapeText(v.title),dateLine('DTSTART',v.start,v.allDay),dateLine('DTEND',v.end,v.allDay)];
function makeEvent(v,uid,now){return serialize(['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Basecamp//Calendar Alpha//EN','CALSCALE:GREGORIAN','BEGIN:VEVENT','UID:'+uid,'DTSTAMP:'+utcStamp(new Date(now).toISOString().replace(/\.\d{3}Z$/,'Z')),...eventFields(v),'END:VEVENT','END:VCALENDAR'])}
// Strict subset of calendar objects eligible for mutation. Read other events with
// the existing snapshot parser, but NEVER replace or delete a complex object.
function simpleEvent(raw,zone,now){
 const bad=()=>fail('failed-precondition','This event is not a supported single editable event. Use Apple Calendar.');
 if(typeof raw!=='string'||Buffer.byteLength(raw)>32768||/\x00/.test(raw))bad();
 const lines=raw.replace(/\r?\n[ \t]/g,'').replace(/\r\n/g,'\n').trimEnd().split('\n');
 if(lines[0]!=='BEGIN:VCALENDAR'||lines.at(-1)!=='END:VCALENDAR'||lines.filter(l=>l==='BEGIN:VEVENT').length!==1||lines.filter(l=>l==='END:VEVENT').length!==1)bad();
 const i=lines.indexOf('BEGIN:VEVENT'),j=lines.indexOf('END:VEVENT');if(i<1||j!==lines.length-2||j<=i)bad();
 const roots=new Set();for(const l of lines.slice(1,i)){const m=/^(VERSION|PRODID|CALSCALE):([^\r\n]+)$/.exec(l);if(!m||roots.has(m[1])||(m[1]==='VERSION'&&m[2]!=='2.0'))bad();roots.add(m[1])}if(!roots.has('VERSION'))bad();
 const props=new Map();
 for(const l of lines.slice(i+1,j)){
  const m=/^([A-Z-]+)(;VALUE=DATE)?:([^\r\n]*)$/.exec(l);
  if(!m||props.has(m[1])||!['UID','SUMMARY','DTSTART','DTEND','DTSTAMP','CREATED','LAST-MODIFIED','SEQUENCE','TRANSP','CLASS','STATUS'].includes(m[1])||m[2]&&!['DTSTART','DTEND'].includes(m[1]))bad();
  props.set(m[1],{line:l,value:m[3],date:!!m[2]})
 }
 for(const k of ['UID','SUMMARY','DTSTART','DTEND'])if(!props.get(k)?.value)bad();
 if(props.has('STATUS')&&!['CONFIRMED','TENTATIVE'].includes(props.get('STATUS').value))bad();
 if(props.has('SEQUENCE')&&!/^\d{1,8}$/.test(props.get('SEQUENCE').value))bad();
 const start=props.get('DTSTART'),end=props.get('DTEND');if(start.date!==end.date)bad();
 const parse=p=>{let m;if(p.date){m=/^(\d{4})(\d{2})(\d{2})$/.exec(p.value);if(!m)bad();return m.slice(1).join('-')}m=/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(p.value);if(!m)bad();return m.slice(1,4).join('-')+'T'+m.slice(4).join(':')+'Z'};
 const title=unescapeText(props.get('SUMMARY').value);
 if(/\\(?![\\;,nN])/.test(props.get('SUMMARY').value))bad();
 let value;try{value=eventValues({title,allDay:start.date,start:parse(start),end:parse(end)},zone,now)}catch{bad()}
 return {value,lines,props};
}
function updateEvent(parsed,v,now){
 const replaced=new Set(['SUMMARY','DTSTART','DTEND','DTSTAMP','LAST-MODIFIED','SEQUENCE']);
 const lines=parsed.lines.filter(l=>!replaced.has(l.split(/[;:]/)[0]));
 const pos=lines.indexOf('END:VEVENT'),stamp=utcStamp(new Date(now).toISOString().replace(/\.\d{3}Z$/,'Z'));
 const seq=Number(parsed.props.get('SEQUENCE')?.value||0)+1;
 lines.splice(pos,0,...eventFields(v),'DTSTAMP:'+stamp,'LAST-MODIFIED:'+stamp,'SEQUENCE:'+seq);
 return serialize(lines)
}
module.exports={normalizeCommand,makeEvent,simpleEvent,updateEvent,idOK,dayOK,dayInZone,zoneOK,HASH,exact};
