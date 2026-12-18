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
