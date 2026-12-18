const test=require('node:test'),assert=require('node:assert/strict');
const mod=import('../integrations-alpha/calendar-summary.mjs');
test('summary permissions independently minimize home and local Intelligence fields',async()=>{
 const {makeCalendarSummary,calendarAnswer}=await mod;
 const d=new Date();d.setHours(12,0,0,0);const now=d.valueOf(),day=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
 const snapshot={refreshedAt:now,sources:[{id:'private-calendar-id',name:'Private calendar',selected:true,events:[{id:'private-event-id',title:'Confidential appointment <img>',allDay:false,startAt:now+60000,endAt:now+120000}]}]};
 const off=makeCalendarSummary(snapshot,{home:false,intelligence:false},now);assert.equal(off,null);
 const home=makeCalendarSummary(snapshot,{home:true,intelligence:false},now);
 assert.deepEqual(Object.keys(home.home).sort(),['nextAt','today','week']);assert.equal(home.intelligence,null);assert.doesNotMatch(JSON.stringify(home),/Confidential|private-calendar-id|private-event-id/);assert.match(calendarAnswer(home,'calendar-today',now),/access is off/);
 const both=makeCalendarSummary(snapshot,{home:true,intelligence:true},now);
 assert.equal(both.intelligence.items.length,both.intelligence.today);assert.doesNotMatch(JSON.stringify(both),/private-calendar-id|private-event-id|Private calendar/);
 assert.match(calendarAnswer(both,'calendar-next',now),/Next scheduled event/);
 const ai=makeCalendarSummary(snapshot,{home:false,intelligence:true},now);assert.equal(ai.home,null);
 assert.equal(day,both.day);
});
test('snapshot expiry, strict field allowlist and date boundaries fail closed',async()=>{
 const {makeCalendarSummary,validateCalendarSummary,SUMMARY_TTL}=await mod;
 const now=Date.now(),s=makeCalendarSummary({refreshedAt:now,sources:[]},{home:true,intelligence:true},now);
 assert.equal(s.home.today,0);assert.equal(s.home.week,0);
 assert.throws(()=>validateCalendarSummary({...s,credential:'x'},now));
 assert.throws(()=>validateCalendarSummary({...s,home:{...s.home,title:'private'}},now));
 assert.throws(()=>validateCalendarSummary({...s,intelligence:{...s.intelligence,items:[{title:'x',when:'today'}]}},now));
 assert.throws(()=>validateCalendarSummary(s,now+SUMMARY_TTL));
 assert.throws(()=>validateCalendarSummary({...s,day:'1900-01-01'},now));
 assert.equal(makeCalendarSummary({refreshedAt:now-SUMMARY_TTL,sources:[]},{home:true},now),null);
});
