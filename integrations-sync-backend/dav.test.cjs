'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {createAppleAdapter,appleURL,parseXML}=require('./dav.cjs');
const mult=(...rows)=>'<d:multistatus xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav">'+rows.join('')+'</d:multistatus>';
const row=(href,prop,status=200)=>'<d:response><d:href>'+href+'</d:href><d:propstat><d:prop>'+prop+'</d:prop><d:status>HTTP/1.1 '+status+' OK</d:status></d:propstat></d:response>';
const res=content=>new Response(content,{status:207});
const fixtures=[
 mult(row('/','<d:current-user-principal><d:href>/principals/1/</d:href></d:current-user-principal>')),
 mult(row('/principals/1/','<c:calendar-home-set><d:href>https://p12-caldav.icloud.com/calendars/1/</d:href></c:calendar-home-set>')),
 mult(row('/calendars/1/personal/','<d:resourcetype><d:collection/><c:calendar/></d:resourcetype><d:displayname>Personal &amp; Family</d:displayname><c:supported-calendar-component-set><c:comp name="VEVENT"/></c:supported-calendar-component-set>'),row('/calendars/1/work/','<d:resourcetype><c:calendar/></d:resourcetype><d:displayname>Work</d:displayname>'),row('/calendars/1/reminders/','<d:resourcetype><c:calendar/></d:resourcetype><d:displayname>Reminders</d:displayname><c:supported-calendar-component-set><c:comp name="VTODO"/></c:supported-calendar-component-set>'),row('/calendars/1/','<d:resourcetype><d:collection/></d:resourcetype>'),row('/calendar-forbidden/','<d:resourcetype><c:calendar/></d:resourcetype>',404))
];
const cred={email:'apple@example.test',password:'abcd-efgh-ijkl-mnop'};
function fake(responses){const requests=[];return {requests,fetcher:async(url,options)=>{requests.push({url,method:options.method,body:options.body,redirect:options.redirect,depth:options.headers.Depth,auth:options.headers.Authorization});const item=responses.shift();if(!item)throw Error('unexpected request');return typeof item==='string'?res(item):item}}}
test('strict Apple host allowlist, no client-provided path or unsafe redirects, XML namespaces and DTD denial',()=>{
 for(const x of ['http://caldav.icloud.com','https://caldav.icloud.com.evil.test/','https://caldav.icloud.com@evil.test','https://user@caldav.icloud.com/','https://caldav.icloud.com:444/','https://caldav.icloud.com/?q=x','https://127.0.0.1/'])assert.throws(()=>appleURL(x));
 assert.equal(appleURL('/abc','https://p12-caldav.icloud.com/'),'https://p12-caldav.icloud.com/abc');
 assert.throws(()=>parseXML('<!DOCTYPE d [<!ENTITY x SYSTEM "file:///etc/passwd">]><d:multistatus xmlns:d="DAV:">&x;</d:multistatus>'));
 assert.throws(()=>parseXML('<x:multistatus xmlns:x="malicious"/>'));assert.throws(()=>parseXML('x'.repeat(1024*1024+1)));
});
test('discovers calendars by standard PROPFIND; returns opaque IDs, no URLs/passwords',async()=>{
 const f=fake([...fixtures]),a=createAppleAdapter({fetcher:f.fetcher});const calendars=await a.listCalendars(cred);
 assert.deepEqual(calendars.map(s=>s.name),['Personal & Family','Work']);assert.ok(calendars.every(s=>/^[a-f0-9]{64}$/.test(s.id)));
 assert.doesNotMatch(JSON.stringify(calendars),/icloud.com|abcd-efgh|calendars\/1/);
 assert.deepEqual(f.requests.map(r=>r.method),['PROPFIND','PROPFIND','PROPFIND']);assert.equal(f.requests[2].url,'https://p12-caldav.icloud.com/calendars/1/');assert.ok(f.requests.every(r=>r.redirect==='manual'&&r.auth.startsWith('Basic ')));
});
test('reads only selected calendar, bounded query and sanitized event data',async()=>{
 let f=fake([...fixtures]),a=createAppleAdapter({fetcher:f.fetcher});const list=await a.listCalendars(cred);
 const event=['BEGIN:VCALENDAR','VERSION:2.0','BEGIN:VEVENT','UID:private-uid','DTSTART;VALUE=DATE:20261217','SUMMARY:Birthday','DESCRIPTION:Sensitive details','URL:https://private.example','END:VEVENT','END:VCALENDAR'].join('\n');
 const recurrence=['BEGIN:VCALENDAR','BEGIN:VEVENT','UID:recurring','DTSTART;VALUE=DATE:20261217','RRULE:FREQ=YEARLY','SUMMARY:Recurring birthday','END:VEVENT','END:VCALENDAR'].join('\n');
 f=fake([...fixtures,mult(row('/calendars/1/personal/evt.ics','<c:calendar-data><![CDATA['+event+']]></c:calendar-data>'),row('/calendars/1/personal/rec.ics','<c:calendar-data><![CDATA['+recurrence+']]></c:calendar-data>'))]);a=createAppleAdapter({fetcher:f.fetcher,clock:()=>Date.parse('2026-12-17T22:00:00Z')});
 const data=await a.readCalendars({...cred,calendarIds:[list[0].id]});assert.equal(data.sources.length,1);assert.equal(data.sources[0].events[0].title,'Birthday');assert.equal(data.sources[0].warnings.recurring,0);assert.equal(data.sources[0].events[1].title,'Recurring birthday');assert.doesNotMatch(JSON.stringify(data),/private-uid|Sensitive details|private.example|abcd-efgh|\/calendars\/1/);
 assert.deepEqual(f.requests.map(r=>r.method),['PROPFIND','PROPFIND','PROPFIND','REPORT']);assert.match(f.requests[3].url,/personal\/$/);assert.match(f.requests[3].body,/<C:calendar-query[^>]*xmlns:C="urn:ietf:params:xml:ns:caldav"/);assert.match(f.requests[3].body,/<\/C:calendar-query>$/);assert.doesNotMatch(f.requests[3].body,/<D:calendar-query/);assert.match(f.requests[3].body,/<C:expand start="20261216T000000Z" end="20261225T000000Z"\/>/);assert.match(f.requests[3].body,/time-range start="20261216T000000Z" end="20261225T000000Z"/);
 const extra=fake([...fixtures]);await assert.rejects(()=>createAppleAdapter({fetcher:extra.fetcher}).readCalendars({...cred,calendarIds:['a'.repeat(64)]}));assert.equal(extra.requests.length,3);
});
test('does not follow attacker redirect, permits approved Apple shard, sanitizes rejected credentials and response size',async()=>{
 let f=fake([new Response('',{status:302,headers:{location:'https://evil.test/steal'}})]);await assert.rejects(()=>createAppleAdapter({fetcher:f.fetcher}).listCalendars(cred));assert.equal(f.requests.length,1);
 f=fake([new Response('',{status:307,headers:{location:'https://p10-caldav.icloud.com/'}}),...fixtures]);const list=await createAppleAdapter({fetcher:f.fetcher}).listCalendars(cred);assert.equal(list.length,2);assert.equal(f.requests[1].url,'https://p10-caldav.icloud.com/');
 f=fake([new Response('private raw provider text',{status:401})]);await assert.rejects(()=>createAppleAdapter({fetcher:f.fetcher}).listCalendars(cred),e=>e.code==='permission-denied'&&!e.message.includes('private raw'));
 f=fake([new Response('x',{status:207,headers:{'content-length':String(1024*1024+1)}})]);await assert.rejects(()=>createAppleAdapter({fetcher:f.fetcher}).listCalendars(cred));
});

test('event-read failure returns only allowlisted stage, reason and HTTP status, never provider body',async()=>{
 const f=fake([...fixtures]);const found=await createAppleAdapter({fetcher:f.fetcher}).listCalendars(cred);
 const denied=fake([...fixtures,new Response('private Apple response and URL https://private.example',{status:400}),new Response('private Apple response and URL https://private.example',{status:400})]);
 await assert.rejects(()=>createAppleAdapter({fetcher:denied.fetcher}).readCalendars({...cred,calendarIds:[found[0].id]}),error=>{
   assert.deepEqual(error.details,{stage:'event-read',reason:'provider-http',status:400});
   assert.doesNotMatch(JSON.stringify(error),/private Apple response|private.example/);return true;
 });
});

test('expanded REPORT preserves multiple instances, skips cancelled and retries ordinary read only on explicit rejection',async()=>{
 const discovery=fake([...fixtures]),list=await createAppleAdapter({fetcher:discovery.fetcher}).listCalendars(cred);
 const wrap=(...events)=>['BEGIN:VCALENDAR','VERSION:2.0',...events.flatMap(e=>['BEGIN:VEVENT',...e,'END:VEVENT']),'END:VCALENDAR'].join('\n');
 const first=wrap(['UID:private-series','DTSTART:20261217T160000Z','DTEND:20261217T170000Z','SUMMARY:Meeting'],['UID:private-series','RECURRENCE-ID:20261218T160000Z','DTSTART:20261218T190000Z','DTEND:20261218T200000Z','SUMMARY:Moved meeting'],['UID:private-series','RECURRENCE-ID:20261219T160000Z','STATUS:CANCELLED','DTSTART:20261219T160000Z']);
 const raw=wrap(['UID:private-birthday','DTSTART;VALUE=DATE:19831220','RRULE:FREQ=YEARLY','SUMMARY:Birthday']);
 let f=fake([...fixtures,mult(row('/calendars/1/personal/series.ics','<c:calendar-data><![CDATA['+first+']]></c:calendar-data>'))]);
 let result=await createAppleAdapter({fetcher:f.fetcher,clock:()=>Date.parse('2026-12-17T22:00:00Z')}).readCalendars({...cred,calendarIds:[list[0].id],timeZone:'America/Denver'});
 assert.deepEqual(result.sources[0].events.map(e=>e.title),['Meeting','Moved meeting']);assert.equal(result.sources[0].warnings.cancelled,1);assert.notEqual(result.sources[0].events[0].id,result.sources[0].events[1].id);assert.doesNotMatch(JSON.stringify(result),/private-series/);
 f=fake([...fixtures,new Response('',{status:400}),mult(row('/calendars/1/personal/birthday.ics','<c:calendar-data><![CDATA['+raw+']]></c:calendar-data>'))]);
 result=await createAppleAdapter({fetcher:f.fetcher,clock:()=>Date.parse('2026-12-17T22:00:00Z')}).readCalendars({...cred,calendarIds:[list[0].id]});
 assert.equal(result.sources[0].expansion,'ordinary-read');assert.equal(result.sources[0].events[0].startDay,'2026-12-20');assert.equal(f.requests.length,5);assert.doesNotMatch(f.requests[4].body,/<C:expand/);
 const denied=fake([...fixtures,new Response('',{status:403})]);await assert.rejects(()=>createAppleAdapter({fetcher:denied.fetcher}).readCalendars({...cred,calendarIds:[list[0].id]}));assert.equal(denied.requests.length,4);
});
test('month read uses exact padded date bounds, rejects unsupported range before contacting Apple',async()=>{
 const clock=()=>Date.parse('2026-12-17T22:00:00Z'),listing=fake([...fixtures]),a=createAppleAdapter({clock,fetcher:listing.fetcher}),list=await a.listCalendars(cred);
 const f=fake([...fixtures,mult()]),adapter=createAppleAdapter({clock,fetcher:f.fetcher});
 await assert.rejects(()=>adapter.readCalendars({...cred,calendarIds:[list[0].id],from:'2026-02-30',days:42}));assert.equal(f.requests.length,0);
 const out=await adapter.readCalendars({...cred,calendarIds:[list[0].id],from:'2026-12-01',days:42,timeZone:'America/Denver'});
 assert.deepEqual(out.range,{from:'2026-12-01',days:42,start:'2026-11-30T00:00:00.000Z',end:'2027-01-13T00:00:00.000Z'});
 assert.match(f.requests[3].body,/time-range start="20261130T000000Z" end="20270113T000000Z"/);
 assert.equal(f.requests.filter(r=>r.method==='REPORT').length,1);
});

const {createHash}=require('node:crypto'),hash=x=>createHash('sha256').update(x).digest('hex');
const now=Date.parse('2026-12-19T18:00:00Z'),collection='https://p12-caldav.icloud.com/calendars/1/personal/',calendarId=hash(collection),eventId=hash(collection+'event.ics');
const operationId='a'.repeat(32),timeZone='America/Denver',start='2026-12-20T15:00:00Z',end='2026-12-20T16:00:00Z';
const createCommand={type:'create_calendar_event',calendarId,title:'Fixture; event, review',allDay:false,start,end};
const updateCommand={...createCommand,type:'update_calendar_event',eventId,date:'2026-12-20',title:'Updated'};
const cancelCommand={type:'cancel_calendar_event',calendarId,eventId,date:'2026-12-20'};
const event=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:fixture','BEGIN:VEVENT','UID:private-uid','DTSTAMP:20261219T000000Z','DTSTART:20261220T150000Z','DTEND:20261220T160000Z','SUMMARY:Original title','END:VEVENT','END:VCALENDAR'].join('\r\n')+'\r\n';
function eventRow(raw=event,tag='"version1"',href='/calendars/1/personal/event.ics'){return mult(row(href,'<d:getetag>'+tag+'</d:getetag><c:calendar-data><![CDATA['+raw+']]></c:calendar-data>'))}
function actionsFixture(responses){
 const requests=[];
 const adapter=createAppleAdapter({clock:()=>now,fetcher:async (url,opt)=>{requests.push({url,...opt});const r=responses.shift();if(r instanceof Error)throw r;if(r===undefined)throw Error('unexpected request');return typeof r==='string'?res(r):r}});
 return {adapter,requests}
}
test('calendar create is preview-only, exact calendar and collision-safe conditional PUT; RFC text escaping',async()=>{
 const f=actionsFixture([...fixtures,...fixtures,new Response(null,{status:201})]),args={...cred,command:createCommand,timeZone,operationId};
 const p=await f.adapter.previewCalendar(args);assert.equal(p.preview.previousValue,null);assert.equal(p.preview.calendar,'Personal & Family');assert.equal(f.requests.length,3);
 assert.doesNotMatch(JSON.stringify(p),/icloud\.com|private-uid|abcd-efgh/);
 let checked=0;const r=await f.adapter.commitCalendar(args,p,async()=>{checked++;assert.equal(f.requests.length,6)});assert.equal(r.state,'saved');assert.equal(checked,1);
 const put=f.requests.at(-1);assert.equal(put.method,'PUT');assert.equal(put.url,collection+'basecamp-'+operationId+'.ics');assert.equal(put.headers['If-None-Match'],'*');assert.equal(put.redirect,'manual');assert.match(put.body,/SUMMARY:Fixture\\; event\\, review/);assert.match(put.body,/DTSTART:20261220T150000Z/);
});
test('edit and cancel are exact selected resource, preserve UID, use strong If-Match',async()=>{
 for(const command of [updateCommand,cancelCommand]){
  const f=actionsFixture([...fixtures,eventRow(),...fixtures,eventRow(),new Response(null,{status:204})]),args={...cred,command,timeZone,operationId};
  const p=await f.adapter.previewCalendar(args);assert.equal(p.preview.previousValue.title,'Original title');assert.equal(p.proof.etag,'"version1"');assert.equal(p.preview.newValue?.title,command.type==='update_calendar_event'?'Updated':undefined);
  assert.equal((await f.adapter.commitCalendar(args,p,async()=>{})).state,'saved');
  const req=f.requests.at(-1);assert.equal(req.url,collection+'event.ics');assert.equal(req.headers['If-Match'],'"version1"');assert.equal(req.method,command===updateCommand?'PUT':'DELETE');if(command===updateCommand){assert.match(req.body,/UID:private-uid/);assert.match(req.body,/SUMMARY:Updated/)}else assert.equal(req.body,undefined);
 }
});
test('changed provider records, recurrence, attendees, notes, alarms, weak validators and cross-calendar paths fail before mutation',async()=>{
 const args={...cred,command:updateCommand,timeZone,operationId};
 const f=actionsFixture([...fixtures,eventRow(),...fixtures,eventRow(event.replace('Original title','Updated elsewhere'),'"version2"')]);const p=await f.adapter.previewCalendar(args);
 await assert.rejects(f.adapter.commitCalendar(args,p,async()=>{}),e=>e.code==='aborted');assert.ok(!f.requests.some(r=>['PUT','DELETE'].includes(r.method)));
 for(const prop of ['RRULE:FREQ=DAILY','ATTENDEE:mailto:person@example.test','DESCRIPTION:Private','BEGIN:VALARM\r\nACTION:DISPLAY\r\nEND:VALARM','RECURRENCE-ID:20261220T150000Z','DTSTART;TZID=America/Denver:20261220T080000']){
  const g=actionsFixture([...fixtures,eventRow(event.replace('END:VEVENT',prop+'\r\nEND:VEVENT'))]);await assert.rejects(g.adapter.previewCalendar(args));assert.ok(!g.requests.some(r=>r.method==='PUT'))
 }
 const weak=actionsFixture([...fixtures,eventRow(event,'W/"version"')]);await assert.rejects(weak.adapter.previewCalendar(args));
 const outside='/calendars/1/work/event.ics',g=actionsFixture([...fixtures,eventRow(event,'"version1"',outside)]);await assert.rejects(g.adapter.previewCalendar({...args,command:{...updateCommand,eventId:hash('https://p12-caldav.icloud.com'+outside)}}));
});
test('precondition failure and write timeout never retry, no redirects',async()=>{
 const args={...cred,command:createCommand,timeZone,operationId};
 for(const resp of [new Response(null,{status:412}),new Response(null,{status:307,headers:{location:'https://evil.example'}}),Error('network')]){
  const f=actionsFixture([...fixtures,...fixtures,resp]),p=await f.adapter.previewCalendar(args);
  await assert.rejects(f.adapter.commitCalendar(args,p,async()=>{}));assert.equal(f.requests.filter(r=>r.method==='PUT').length,1)
 }
});
test('invalid dates, all-day exclusive end, explicit offset and simple event protected',()=>{
 const {normalizeCommand,makeEvent,simpleEvent}=require('./calendar-events.cjs');
 for(const change of [{title:'bad\nline'},{start:'2026-12-20T15:00:00'},{start:'2026-02-30T15:00:00Z'},{allDay:true,start:'2026-12-20',end:'2026-12-20'},{end:'2027-12-20T15:00:00Z'}])assert.throws(()=>normalizeCommand({...createCommand,...change},timeZone,now));
 const c=normalizeCommand({...createCommand,allDay:true,start:'2026-12-20',end:'2026-12-21'},timeZone,now);const raw=makeEvent(c,'fixture-uid',now);assert.match(raw,/DTEND;VALUE=DATE:20261221/);assert.equal(simpleEvent(raw,timeZone,now).value.end,'2026-12-21');
 const z=normalizeCommand({...createCommand,start:'2026-12-20T08:00:00-07:00',end:'2026-12-20T09:00:00-07:00'},timeZone,now);assert.equal(z.start,start);
});
