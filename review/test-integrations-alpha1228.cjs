const test=require('node:test'),assert=require('node:assert/strict');
const nav=import('../integrations-alpha/calendar-navigation.mjs'),sum=import('../integrations-alpha/calendar-summary.mjs');
test('month grid crosses year boundary, week/day movement and bounded coverage',async()=>{
 const {calendarWindow,covers,navigate,allowedWindow}=await nav;
 assert.deepEqual(calendarWindow('2026-12-17','month'),{from:'2026-11-29',days:42});
 assert.equal(navigate('2026-12-31','month',1),'2027-01-01');
 assert.equal(navigate('2026-12-31','day',1),'2027-01-01');
 assert.equal(navigate('2026-12-31','week',1),'2027-01-07');
 assert.equal(covers({from:'2026-12-17',days:7},'2026-12-23'),true);
 assert.equal(covers({from:'2026-12-17',days:7},'2026-12-24'),false);
 assert.equal(allowedWindow(calendarWindow('2028-01-01','month'),'2026-12-17'),false);
});
test('search and filter are local and unselected sources are never returned',async()=>{
 const {filteredAgenda}=await nav;
 const event={id:'1',title:'Project check-in',allDay:true,startDay:'2026-12-17',endDay:'2026-12-18'};
 const sources=[{id:'a',name:'Work',selected:true,events:[event]},{id:'b',name:'Personal',selected:false,events:[event]}];
 assert.equal(filteredAgenda(sources,'2026-12-17',1,'','PROJECT').length,1);
 assert.equal(filteredAgenda(sources,'2026-12-17',1,'b','').length,0);
 assert.equal(filteredAgenda(sources,'2026-12-17',1,'a','missing').length,0);
});
test('out-of-window refresh never produces false empty Home or AI calendar summaries',async()=>{
 const {makeCalendarSummary}=await sum;
 const now=new Date(2026,11,17,12).valueOf(),snapshot={refreshedAt:now,sources:[],coverage:{from:'2026-12-17',days:1}};
 assert.equal(makeCalendarSummary(snapshot,{home:true,agenda:true,intelligence:true},now),null);
 assert.equal(makeCalendarSummary({...snapshot,coverage:{from:'2027-01-01',days:42}},{home:true},now),null);
 assert.equal(makeCalendarSummary({...snapshot,coverage:{from:'2026-12-17',days:7}},{home:true},now).home.week,0);
});
