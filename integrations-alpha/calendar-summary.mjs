// Presentation-only data. No event IDs, calendar names, credentials or raw event
// payloads. Never write these values to a planner, storage or an AI service.
import {agenda,dayKey} from './calendars.mjs';
export const SUMMARY_TTL=15*60*1000;
const exact=(o,keys)=>!!o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const integer=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
export function makeCalendarSummary(snapshot,consent,now=Date.now()){
 if(!snapshot||!integer(snapshot.refreshedAt,now-SUMMARY_TTL+1,now)||!consent.home&&!consent.intelligence)return null;
 const local=dayKey(new Date(now)),today=agenda(snapshot.sources,local,1),week=agenda(snapshot.sources,local,7);
 const next=week.filter(e=>!e.allDay&&e.startAt>=now).sort((a,b)=>a.startAt-b.startAt)[0];
 const counts={today:today.length,week:week.length,nextAt:next?.startAt??null};
 return validateCalendarSummary({at:snapshot.refreshedAt,day:local,home:consent.home?counts:null,intelligence:consent.intelligence?{...counts,items:today.slice(0,5).map(e=>({title:String(e.title).slice(0,160),when:e.allDay?'All day':new Date(e.startAt).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'})}))}:null},now);
}
export function validateCalendarSummary(value,now=Date.now()){
 if(value===null)return null;
 if(!exact(value,['at','day','home','intelligence'])||!integer(value.at,now-SUMMARY_TTL+1,now)||value.day!==dayKey(new Date(now))||dayKey(new Date(value.at))!==value.day)throw Error('Expired or invalid calendar summary');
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
 if(!home&&!intelligence)throw Error('No calendar access');
 return {at:value.at,day:value.day,home,intelligence}
}
export function calendarAnswer(s,kind,now=Date.now()){
 if(!s?.intelligence||now-s.at>=SUMMARY_TTL||s.day!==dayKey(new Date(now)))return 'Calendar access is off or the summary has expired. Open Calendars, refresh, and enable the local Intelligence preview.';
 const c=s.intelligence;
 if(kind==='calendar-next')return c.nextAt!==null&&c.nextAt>=now?'Next scheduled event: '+new Date(c.nextAt).toLocaleString(undefined,{weekday:'short',hour:'numeric',minute:'2-digit'})+'. Open Calendars for details.':'No future timed event in the refreshed seven-day window. Open Calendars for all-day events and the full agenda.';
 return c.today===0?'No events today in the selected calendars.':c.today+' '+(c.today===1?'event':'events')+' today:\n'+c.items.map(i=>i.when+' · '+i.title).join('\n')+(c.today>c.items.length?'\nOpen Calendars for the remaining events.':'');
}
