'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const parser=()=>import('./snapshot.mjs');
const wrap=(...events)=>['BEGIN:VCALENDAR','VERSION:2.0',...events.flatMap(e=>['BEGIN:VEVENT',...e,'END:VEVENT']),'END:VCALENDAR'].join('\r\n');
const bounds=(start,end)=>({start:Date.parse(start),end:Date.parse(end)});
const options={expanded:true,timeZone:'America/Denver',range:bounds('2026-12-16','2026-12-25')};
test('same series has multiple stable opaque occurrence IDs; moved and cancelled instances not duplicated',async()=>{
 const {parseCalendarSnapshot:p}=await parser();
 const first=['UID:series-secret','DTSTART:20261217T150000Z','DURATION:PT45M','SUMMARY:Original','DESCRIPTION:private detail'];
 const moved=['UID:series-secret','RECURRENCE-ID:20261218T150000Z','DTSTART:20261218T170000Z','DTEND:20261218T180000Z','SUMMARY:Moved'];
 const cancelled=['UID:series-secret','RECURRENCE-ID:20261219T150000Z','STATUS:CANCELLED'];
 const canceledCopy=['UID:series-secret','RECURRENCE-ID:20261219T150000Z','DTSTART:20261219T150000Z','SUMMARY:Do not show'];
 const result=p(wrap(first,moved,moved,cancelled,canceledCopy),options);
 assert.equal(result.events.length,2);assert.equal(result.warnings.duplicate,1);assert.equal(result.warnings.cancelled,1);
 assert.equal(result.events[0].endAt-result.events[0].startAt,45*60000);assert.equal(new Date(result.events[1].startAt).toISOString(),'2026-12-18T17:00:00.000Z');
 const reversed=p(wrap(moved,first),options);assert.deepEqual(reversed.events.map(e=>e.id).sort(),result.events.map(e=>e.id).sort());assert.doesNotMatch(JSON.stringify(result),/series-secret|private detail/);
});
test('expanded all-day events keep exclusive end, and floating date-times use the viewer timezone',async()=>{
 const {parseCalendarSnapshot:p}=await parser();
 const result=p(wrap(['UID:date','DTSTART;VALUE=DATE:20261217','DURATION:P2D','SUMMARY:Trip'],['UID:float','DTSTART:20261217T090000','DURATION:PT1H','SUMMARY:Floating'],['UID:zone','DTSTART;TZID=America/New_York:20261217T090000','SUMMARY:Eastern'],['UID:outside','DTSTART;VALUE=DATE:20261225','SUMMARY:Outside']),options);
 assert.equal(result.events.length,3);assert.equal(result.events[0].endDay,'2026-12-19');assert.equal(result.events[0].startDay,'2026-12-17');
 assert.equal(new Date(result.events[1].startAt).toISOString(),'2026-12-17T16:00:00.000Z');assert.equal(new Date(result.events[2].startAt).toISOString(),'2026-12-17T14:00:00.000Z');
 const noZone=p(wrap(['UID:float','DTSTART:20261217T090000','SUMMARY:Floating']),{expanded:true});assert.equal(noZone.events.length,0);assert.equal(noZone.warnings.unsupported,1);
});
test('nominal day duration follows DST rather than assuming 24 hours',async()=>{
 const {parseCalendarSnapshot:p}=await parser();
 const r=p(wrap(['UID:dst','DTSTART;TZID=America/Denver:20270313T120000','DURATION:P1D','SUMMARY:DST']),{expanded:true});
 assert.equal(r.events[0].endAt-r.events[0].startAt,23*3600000)
});
test('annual all-day fallback handles old birthday, exclusion, leap date, count and unsupported rules',async()=>{
 const {parseCalendarSnapshot:p}=await parser();
 const annual=wrap(['UID:old','DTSTART;VALUE=DATE:19881220','RRULE:FREQ=YEARLY;BYMONTH=12;BYMONTHDAY=20','SUMMARY:Birthday'],['UID:excluded','DTSTART;VALUE=DATE:19881220','RRULE:FREQ=YEARLY','EXDATE;VALUE=DATE:20261220','SUMMARY:Excluded'],['UID:weekly','DTSTART:20261217T090000Z','RRULE:FREQ=WEEKLY;BYDAY=TH','SUMMARY:Not expanded'],['UID:ended','DTSTART;VALUE=DATE:19881220','RRULE:FREQ=YEARLY;COUNT=3','SUMMARY:Ended']);
 const r=p(annual,options);assert.deepEqual(r.events.map(e=>[e.title,e.startDay]),[['Birthday','2026-12-20']]);assert.equal(r.warnings.recurring,1);
 const leap=wrap(['UID:leap','DTSTART;VALUE=DATE:20000229','RRULE:FREQ=YEARLY','SUMMARY:Leap birthday']);
 assert.equal(p(leap,{range:bounds('2027-02-25','2027-03-05')}).events.length,0);
 assert.equal(p(leap,{range:bounds('2028-02-25','2028-03-05')}).events[0].startDay,'2028-02-29');
});
test('raw recurring master plus exception cannot be misrepresented; malformed or conflicting occurrence dropped',async()=>{
 const {parseCalendarSnapshot:p}=await parser();
 const mixed=wrap(['UID:master','DTSTART:20261217T150000Z','RRULE:FREQ=DAILY','SUMMARY:Master'],['UID:master','RECURRENCE-ID:20261218T150000Z','DTSTART:20261218T170000Z','SUMMARY:Exception']);
 const a=p(mixed,options);assert.equal(a.events.length,0);assert.equal(a.warnings.recurring,2);
 const conflict=p(wrap(['UID:one','DTSTART;VALUE=DATE:20261217','SUMMARY:One'],['UID:one','DTSTART;VALUE=DATE:20261218','SUMMARY:Conflicting']),options);assert.equal(conflict.events.length,0);assert.equal(conflict.warnings.duplicate,1);
});
