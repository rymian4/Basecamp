// Presentation-only data. Optional event titles are explicitly consented; no IDs, calendar names, credentials or raw event
// payloads. Never write these values to a planner, storage or an AI service.
import {covers} from './calendar-navigation.mjs?v=12.2.9';
import {agenda,dayKey,shiftDay} from './calendars.mjs';
export const SUMMARY_TTL=15*60*1000;
const exact=(o,keys)=>!!o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const integer=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const COLORS=['#245c9c','#20766e','#a56928','#7856a7','#b33f51'];
export function calendarBoard(sources,day){
 const time=t=>new Date(t).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'});
 return Array.from({length:7},(_,index)=>{
  const date=shiftDay(day,index),events=agenda(sources,date,1);
  return {date,count:events.length,items:events.slice(0,4).map(e=>({title:String(e.title).slice(0,160),minute:e.allDay||dayKey(new Date(e.startAt))<date?-1:new Date(e.startAt).getHours()*60+new Date(e.startAt).getMinutes(),when:e.allDay?'All day':dayKey(new Date(e.startAt))<date?'Ongoing':time(e.startAt)+(e.endAt>e.startAt&&dayKey(new Date(e.endAt))===date?' – '+time(e.endAt):''),color:COLORS.includes(e.color)?e.color:COLORS[0]}))};
 })
}
export function makeCalendarSummary(snapshot,consent,now=Date.now()){
 if(!snapshot||!integer(snapshot.refreshedAt,now-SUMMARY_TTL+1,now)||!consent.home&&!consent.intelligence&&!consent.agenda)return null;
 const local=dayKey(new Date(now));if(snapshot.coverage&&!covers(snapshot.coverage,local,7))return null;const today=agenda(snapshot.sources,local,1),week=agenda(snapshot.sources,local,7);
 const next=week.filter(e=>!e.allDay&&e.startAt>=now).sort((a,b)=>a.startAt-b.startAt)[0];
 const counts={today:today.length,week:week.length,nextAt:next?.startAt??null};
 return validateCalendarSummary({at:snapshot.refreshedAt,day:local,home:consent.home?counts:null,board:consent.agenda?{...counts,partial:!!snapshot.partial,next:next?{title:String(next.title).slice(0,160),color:COLORS.includes(next.color)?next.color:COLORS[0]}:null,days:calendarBoard(snapshot.sources,local)}:null,intelligence:consent.intelligence?{...counts,items:today.slice(0,5).map(e=>({title:String(e.title).slice(0,160),when:e.allDay?'All day':new Date(e.startAt).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'})}))}:null},now);
}
export function validateCalendarSummary(value,now=Date.now()){
 if(value===null)return null;
 if(!exact(value,['at','day','home','intelligence','board'])||!integer(value.at,now-SUMMARY_TTL+1,now)||value.day!==dayKey(new Date(now))||dayKey(new Date(value.at))!==value.day)throw Error('Expired or invalid calendar summary');
 const check=(s,hasItems)=>{
  if(s===null)return null;
  if(!exact(s,hasItems?['today','week','nextAt','items']:['today','week','nextAt'])||!integer(s.today,0,1800)||!integer(s.week,s.today,1800)||s.nextAt!==null&&!integer(s.nextAt,value.at,value.at+8*86400000))throw Error('Invalid calendar counts');
  const out={today:s.today,week:s.week,nextAt:s.nextAt};
  if(hasItems){
   if(!Array.isArray(s.items)||s.items.length!==Math.min(s.today,5)||s.items.some(i=>!exact(i,['title','when'])||typeof i.title!=='string'||i.title.length>160||typeof i.when!=='string'||i.when.length>40))throw Error('Invalid calendar preview');
   out.items=s.items.map(i=>({title:i.title,when:i.when}))
  }
  return out
 };
 const home=check(value.home,false),intelligence=check(value.intelligence,true);
 let board=null;
 if(value.board!==null){
  const b=value.board;
  if(!exact(b,['today','week','nextAt','partial','next','days'])||typeof b.partial!=='boolean'||!Array.isArray(b.days)||b.days.length!==7)throw Error('Invalid agenda board');
  const counts=check({today:b.today,week:b.week,nextAt:b.nextAt},false);
  if(b.nextAt===null?b.next!==null:!exact(b.next,['title','color'])||typeof b.next.title!=='string'||b.next.title.length>160||!COLORS.includes(b.next.color))throw Error('Invalid next calendar event');
  const days=b.days.map((d,i)=>{
   if(!exact(d,['date','count','items'])||d.date!==shiftDay(value.day,i)||!integer(d.count,0,1800)||!Array.isArray(d.items)||d.items.length!==Math.min(d.count,4)||d.items.some(e=>!exact(e,['title','when','color','minute'])||typeof e.title!=='string'||e.title.length>160||typeof e.when!=='string'||e.when.length>60||!COLORS.includes(e.color)||!integer(e.minute,-1,1439)))throw Error('Invalid agenda day');
   return {date:d.date,count:d.count,items:d.items.map(e=>({title:e.title,when:e.when,color:e.color,minute:e.minute}))}
  });
  if(days[0].count!==counts.today||days.some(d=>d.count>counts.week)||days.reduce((n,d)=>n+d.count,0)<counts.week)throw Error('Inconsistent agenda');
  board={...counts,partial:b.partial,next:b.next?{title:b.next.title,color:b.next.color}:null,days}
 }
 if(!home&&!intelligence&&!board)throw Error('No calendar access');
 return {at:value.at,day:value.day,home,intelligence,board}
}
export function calendarAnswer(s,kind,now=Date.now()){
 if(!s?.intelligence||now-s.at>=SUMMARY_TTL||s.day!==dayKey(new Date(now)))return 'Calendar access is off or the summary has expired. Open Calendars, refresh, and enable the local Intelligence preview.';
 const c=s.intelligence;
 if(kind==='calendar-next')return c.nextAt!==null&&c.nextAt>=now?'Next scheduled event: '+new Date(c.nextAt).toLocaleString(undefined,{weekday:'short',hour:'numeric',minute:'2-digit'})+'. Open Calendars for details.':'No future timed event in the refreshed seven-day window. Open Calendars for all-day events and the full agenda.';
 return c.today===0?'No events today in the selected calendars.':c.today+' '+(c.today===1?'event':'events')+' today:\n'+c.items.map(i=>i.when+' · '+i.title).join('\n')+(c.today>c.items.length?'\nOpen Calendars for the remaining events.':'');
}
