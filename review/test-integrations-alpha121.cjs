'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const modules=Promise.all([import('../integrations-alpha/providers.mjs'),import('../integrations-alpha/connections.mjs'),import('../integrations-alpha/calendars.mjs')]);
function storage(){const values=new Map();return {get length(){return values.size},key:i=>[...values.keys()][i]??null,getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,String(v)),removeItem:k=>values.delete(k)}}
const wrap=(...lines)=>['BEGIN:VCALENDAR','VERSION:2.0',...lines,'END:VCALENDAR',''].join('\r\n');
const evt=(...props)=>['BEGIN:VEVENT',...props,'END:VEVENT'];
test('provider registry distinguishes availability and module, preserves 12.0 Apple/Kroger keys',async()=>{
 const [p,m]=await modules;
 assert.deepEqual(p.supportedProviders('calendar').map(x=>x.id),['calendar']);assert.deepEqual(p.supportedProviders('retailer').map(x=>x.id),['kroger']);
 for(const id of ['google','microsoft','walmart','albertsons']){assert.equal(p.PROVIDERS[id].availability,'planned');assert.throws(()=>m.createConnectionService({storage:storage(),profile:'sample-a'}).connect(id,[p.PROVIDERS[id].scopes[0].id]))}
 assert.equal(p.PROVIDERS.microsoft.kind,'calendar');assert.equal(p.PROVIDERS.walmart.kind,'retailer');
});
test('snapshot imports valid all-day, UTC, named-zone and floating events; ignores description, links, alarms',async()=>{
 const [,,c]=await modules;const raw=wrap('X-WR-CALNAME:Personal\\, family',...evt('UID:a','DTSTART;VALUE=DATE:20261217','DTEND;VALUE=DATE:20261219','SUMMARY:Family\\, friends','DESCRIPTION:Sensitive detail','URL:https://example.com','BEGIN:VALARM','TRIGGER:-PT15M','SUMMARY:Alarm','END:VALARM'),...evt('UID:b','DTSTART:20261217T173000Z','DTEND:20261217T183000Z','SUMMARY:Meeting'),...evt('UID:c','DTSTART;TZID=America/Denver:20261217T083000','SUMMARY:Morning\r\n  appointment'),...evt('UID:d','DTSTART:20261217T090000','SUMMARY:Local'));
 const p=c.parseCalendarSnapshot(raw);
 assert.equal(p.name,'Personal, family');assert.equal(p.events.length,4);assert.equal(p.events[0].title,'Family, friends');assert.equal(p.events[0].endDay,'2026-12-19');
 assert.equal(p.events[1].startAt,Date.parse('2026-12-17T17:30:00Z'));assert.equal(p.events[2].startAt,Date.parse('2026-12-17T15:30:00Z'));assert.equal(p.events[2].title,'Morning appointment');
 assert.equal(p.events[3].startAt,new Date(2026,11,17,9).valueOf());assert.doesNotMatch(JSON.stringify(p),/Sensitive detail|example.com|Alarm/);
});
test('strict import skips recurrence and exceptions, cancellation, duplicates and bad times',async()=>{
 const [,,c]=await modules;
 const raw=wrap(...evt('UID:r','DTSTART:20261217T100000Z','RRULE:FREQ=DAILY','SUMMARY:Repeat'),...evt('UID:r','DTSTART:20261218T100000Z','RECURRENCE-ID:20261218T100000Z'),...evt('UID:s','DTSTART:20261217T100000Z'),...evt('UID:s','DTSTART:20261218T100000Z'),...evt('UID:x','DTSTART:20261217T100000Z','STATUS:CANCELLED'),...evt('UID:y','DTSTART;TZID=Unknown/Zone:20261217T100000'),...evt('UID:z','DTSTART:20260230T100000Z'),...evt('UID:d','DTSTART:20261217T100000Z','DURATION:PT1H'));
 const p=c.parseCalendarSnapshot(raw);assert.equal(p.events.length,1);assert.deepEqual(p.warnings,{recurring:2,unsupported:3,cancelled:1,duplicate:1});
 for(const bad of ['not a calendar',wrap('BEGIN:VEVENT','DTSTART:20261217T100000Z'),'BEGIN:VCALENDAR\nEND:VCALENDAR\nextra','x'.repeat(1024*1024+1)])assert.throws(()=>c.parseCalendarSnapshot(bad));
});
test('DST zones and all-day ranges retain dates; agenda merges selected sources with separate identities',async()=>{
 const [,,c]=await modules;
 const p=c.parseCalendarSnapshot(wrap(...evt('UID:gap','DTSTART;TZID=America/Denver:20260308T023000'),...evt('UID:ambig','DTSTART;TZID=America/Denver:20261101T013000')));
 assert.equal(p.warnings.unsupported,1);assert.equal(p.events[0].startAt,Date.parse('2026-11-01T07:30:00Z'));
 const sources=[{id:'apple-a',selected:true,name:'Birthdays',events:[{id:'same',title:'Birthday',allDay:true,startDay:'2026-12-16',endDay:'2026-12-19'}]},{id:'microsoft-b',selected:true,name:'Work',events:[{id:'same',title:'Call',allDay:false,startAt:new Date(2026,11,17,9).valueOf(),endAt:new Date(2026,11,17,10).valueOf()}]},{id:'google-c',selected:false,name:'Other',events:[{id:'same',title:'Hidden',allDay:true,startDay:'2026-12-17',endDay:'2026-12-18'}]}];
 const items=c.agenda(sources,'2026-12-17',1);assert.deepEqual(items.map(i=>i.title),['Birthday','Call']);assert.equal(items[0].day,'2026-12-17');assert.equal(new Set(items.map(i=>i.key)).size,2);
});
test('calendar selections are profile-scoped and snapshots are never persisted or sent to planner',async()=>{
 const [,m,c]=await modules,s=storage(),a=m.createConnectionService({storage:s,profile:'sample-a'}),b=m.createConnectionService({storage:s,profile:'sample-b'}),device=m.profileStorage(s,'sample-a');
 const ca=c.createCalendarStore({profile:'sample-a',device,connections:a}),cb=c.createCalendarStore({profile:'sample-b',device:m.profileStorage(s,'sample-b'),connections:b});
 a.connect('calendar',['calendar.events.read']);assert.equal(ca.sources().length,3);assert.equal(cb.sources().length,0);
 ca.setSelected(ca.sources()[0].id,false);assert.equal(c.createCalendarStore({profile:'sample-a',device,connections:a}).sources()[0].selected,false);b.connect('calendar',['calendar.events.read']);assert.equal(cb.sources()[0].selected,true);
 const p=c.parseCalendarSnapshot(wrap(...evt('DTSTART;VALUE=DATE:20261217','SUMMARY:Very private event')));
 const id=ca.addSnapshot(p,'Private');assert.equal(ca.sources().length,4);assert.equal(cb.sources().length,3);
 for(let i=0;i<s.length;i++)assert.doesNotMatch(s.getItem(s.key(i)),/Very private event|Private/);
 a.disconnect('calendar');assert.equal(ca.sources().length,1);assert.equal(ca.sources()[0].mode,'snapshot');assert.equal(ca.removeSnapshot(id),true);assert.equal(ca.sources().length,0);
});
test('verified release composes only Alpha calendar path and safe message',async()=>{
 const [,m]=await modules;
 globalThis.document={body:{dataset:{demo:'true',release:'6.1.10',editorHash:'11ee082381568a2134fa772bf9365f1033b0806e9eb0a4b39018f8aebb1741ff'}}};
 try{const {releaseEditor}=await import('../releases/6.1.10/alpha-connected.js');const base=await releaseEditor(fs.readFileSync('planner-6.1.10.json','utf8')),html=m.addIntegrationSettings(base);
 assert.doesNotMatch(base,/bc-alpha-calendar-open/);assert.match(html,/Alpha 12\.2\.3 · 6\.1\.10 base/);assert.equal((html.match(/id="bc-alpha-calendar-open"/g)||[]).length,1);assert.match(html,/send\(\{type:"calendar-open"\}\)/);
 assert.doesNotThrow(()=>new vm.Script(html.match(/<script id="private-source" type="text\/plain">([\s\S]*?)<\/script>/)[1]));
 }finally{delete globalThis.document}
});
