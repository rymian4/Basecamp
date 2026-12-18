const test=require('node:test'),assert=require('node:assert/strict');
const mod=import('../integrations-alpha/calendar-summary.mjs');
const calendar=import('../integrations-alpha/calendars.mjs');
test('seven actual calendar dates: recurring/all-day and overnight overlap, bounded titles, source colors, independent opt-in',async()=>{
 const {makeCalendarSummary,validateCalendarSummary,calendarBoard}=await mod,{dayKey,shiftDay}=await calendar;
 const date=new Date();date.setHours(12,0,0,0);const now=date.valueOf(),day=dayKey(date),next=shiftDay(day,1);
 const events=[{id:'private-1',title:'Private birthday <img>',allDay:true,startDay:day,endDay:shiftDay(day,2)},{id:'private-2',title:'Appointment',allDay:false,startAt:now+3600000,endAt:now+7200000},{id:'private-3',title:'Tomorrow meeting',allDay:true,startDay:next,endDay:shiftDay(day,2)}];
 const snapshot={refreshedAt:now,partial:true,sources:[{id:'secret-calendar-id',name:'Personal confidential',selected:true,color:'#20766e',events},{id:'hidden',selected:false,color:'#245c9c',events:[{...events[0],title:'Not selected'}]}]};
 const count=makeCalendarSummary(snapshot,{home:true},now);assert.equal(count.board,null);assert.doesNotMatch(JSON.stringify(count),/Private birthday|Personal confidential|secret-calendar-id/);
 const board=makeCalendarSummary(snapshot,{agenda:true},now);assert.equal(board.home,null);assert.equal(board.intelligence,null);assert.equal(board.board.partial,true);
 assert.equal(board.board.today,2);assert.equal(board.board.week,3);assert.equal(board.board.days[1].count,2);assert.equal(board.board.days[2].count,0);
 assert.equal(board.board.days.length,7);assert.deepEqual(board.board.days.map(d=>d.date),Array.from({length:7},(_,i)=>shiftDay(day,i)));
 assert.deepEqual(board.board.days[0].items[0],{title:'Private birthday <img>',when:'All day',color:'#20766e',minute:-1});
 assert.doesNotMatch(JSON.stringify(board),/secret-calendar-id|private-1|Personal confidential|Not selected/);assert.deepEqual(validateCalendarSummary(board,now),board);
 assert.throws(()=>validateCalendarSummary({...board,board:{...board.board,days:board.board.days.map((d,i)=>i?d:{...d,items:[{...d.items[0],location:'private'},d.items[1]]})}},now));
 assert.throws(()=>validateCalendarSummary({...board,board:{...board.board,days:board.board.days.map((d,i)=>i?d:{...d,date:next})}},now));
 const crowded=calendarBoard([{...snapshot.sources[0],events:Array.from({length:12},(_,i)=>({...events[0],id:String(i)}))}],day);
 assert.equal(crowded[0].count,12);assert.equal(crowded[0].items.length,4)
});
