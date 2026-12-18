import {dayKey,shiftDay,agenda} from './calendars.mjs';
export function calendarWindow(anchor,mode){
 if(mode==='month'){
  const first=anchor.slice(0,7)+'-01',weekDay=new Date(first+'T12:00:00Z').getUTCDay();
  return {from:shiftDay(first,-weekDay),days:42};
 }
 if(mode==='week')return {from:shiftDay(anchor,-new Date(anchor+'T12:00:00Z').getUTCDay()),days:7};
 return {from:anchor,days:mode==='day'?1:7};
}
export function covers(coverage,from,days=1){
 return !!coverage&&from>=coverage.from&&shiftDay(from,days)<=shiftDay(coverage.from,coverage.days);
}
export function navigate(anchor,mode,direction){
 if(mode==='month'){const d=new Date(anchor.slice(0,7)+'-01T12:00:00Z');d.setUTCMonth(d.getUTCMonth()+direction);return d.toISOString().slice(0,10)}
 return shiftDay(anchor,direction*(mode==='day'?1:7));
}
export function allowedWindow(w,today=dayKey()){
 return w.from>=shiftDay(today,-366)&&shiftDay(w.from,w.days)<=shiftDay(today,367);
}
export function filteredAgenda(sources,from,days,filter='',query=''){
 const q=query.trim().toLocaleLowerCase();
 return agenda(sources.filter(s=>!filter||s.id===filter),from,days).filter(e=>!q||e.title.toLocaleLowerCase().includes(q));
}
// Navigation only. No event titles, identifiers, calendar names or credentials
// cross the planner boundary. Dates must be real and within the supported range.
export function validateCalendarRoute(value,today=dayKey()){
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==2||!['day','agenda','week','month'].includes(value.view)||typeof value.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value.date))return null;
 const t=Date.parse(value.date+'T12:00:00Z');
 if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==value.date||!allowedWindow(calendarWindow(value.date,value.view),today))return null;
 return {view:value.view,date:value.date};
}
