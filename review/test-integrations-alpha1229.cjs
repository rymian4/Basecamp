const test=require('node:test'),assert=require('node:assert/strict');
const nav=import('../integrations-alpha/calendar-navigation.mjs'),summary=import('../integrations-alpha/calendar-summary.mjs');
test('date-only calendar routes reject credentials, titles, invalid dates, unknown views and out-of-range requests',async()=>{
 const {validateCalendarRoute}=await nav,today='2026-12-17';
 const route={view:'day',date:'2026-12-18'};
 assert.deepEqual(validateCalendarRoute(route,today),route);
 for(const bad of [{...route,title:'private'},{...route,sourceId:'id'},{view:'day',date:'2026-02-30'},{view:'remove',date:today},{view:'month',date:'2028-01-01'},null])assert.equal(validateCalendarRoute(bad,today),null);
});
test('next event is separately available only with detailed preview consent even if outside first four rows',async()=>{
 const {makeCalendarSummary,validateCalendarSummary}=await summary;
 const now=new Date(2026,11,17,12).valueOf(),today='2026-12-17';
 const events=Array.from({length:4},(_,i)=>({id:'private'+i,title:'All-day '+i,allDay:true,startDay:today,endDay:'2026-12-18'}));
 events.push({id:'secret-id',title:'Next private event',allDay:false,startAt:now+3600000,endAt:now+7200000});
 const snapshot={refreshedAt:now,sources:[{id:'secret-source',name:'Private source',color:'#20766e',selected:true,events}],coverage:{from:today,days:7}};
 const counts=makeCalendarSummary(snapshot,{home:true},now);assert.equal(counts.board,null);assert.doesNotMatch(JSON.stringify(counts),/Next private event/);
 const detailed=makeCalendarSummary(snapshot,{agenda:true},now);
 assert.deepEqual(detailed.board.next,{title:'Next private event',color:'#20766e'});
 assert.equal(detailed.board.days[0].items.length,4);assert.doesNotMatch(JSON.stringify(detailed.board.days[0]),/Next private event/);
 assert.doesNotMatch(JSON.stringify(detailed),/secret-id|secret-source|Private source/);
 assert.throws(()=>validateCalendarSummary({...detailed,board:{...detailed.board,next:{...detailed.board.next,id:'secret-id'}}},now));
});
