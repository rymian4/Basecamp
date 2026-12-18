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
 const data=await a.readCalendars({...cred,calendarIds:[list[0].id]});assert.equal(data.sources.length,1);assert.equal(data.sources[0].events[0].title,'Birthday');assert.equal(data.sources[0].warnings.recurring,1);assert.doesNotMatch(JSON.stringify(data),/private-uid|Sensitive details|private.example|abcd-efgh|\/calendars\/1/);
 assert.deepEqual(f.requests.map(r=>r.method),['PROPFIND','PROPFIND','PROPFIND','REPORT']);assert.match(f.requests[3].url,/personal\/$/);assert.match(f.requests[3].body,/<C:calendar-query[^>]*xmlns:C="urn:ietf:params:xml:ns:caldav"/);assert.match(f.requests[3].body,/<\/C:calendar-query>$/);assert.doesNotMatch(f.requests[3].body,/<D:calendar-query/);assert.match(f.requests[3].body,/time-range start="20261216T000000Z" end="20261225T000000Z"/);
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
 const denied=fake([...fixtures,new Response('private Apple response and URL https://private.example',{status:400})]);
 await assert.rejects(()=>createAppleAdapter({fetcher:denied.fetcher}).readCalendars({...cred,calendarIds:[found[0].id]}),error=>{
   assert.deepEqual(error.details,{stage:'event-read',reason:'provider-http',status:400});
   assert.doesNotMatch(JSON.stringify(error),/private Apple response|private.example/);return true;
 });
});
