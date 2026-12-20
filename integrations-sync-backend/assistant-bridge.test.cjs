'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {makeBridge}=require('./assistant-bridge.cjs');
const {makeSync}=require('./sync.cjs');
const now=Date.parse('2026-12-19T18:00:00Z'),id='a'.repeat(64),other='b'.repeat(64),uid='fixture-owner';
const user={uid,emailVerified:true,email:'owner@example.test',providerData:[{providerId:'google.com'}],tokensValidAfterTime:'2020-01-01T00:00:00Z'};
const record={schema:1,ownerUid:uid,provider:'apple',connected:true,connectionId:'fixture',consentVersion:'12.2.1',email:'apple@example.test',password:'abcd-efgh-ijkl-mnop',calendars:[{id,name:'Test calendar',provider:'apple'},{id:other,name:'Other calendar',provider:'apple'}],selected:[{id,color:'blue'}]};
const command={type:'create_calendar_event',calendarId:id,allDay:true,title:'Fixture test',start:'2026-12-20',end:'2026-12-21'};
function fixture(){
 let row={record:structuredClone(record),revision:'1'},calls=[];
 const store={read:async()=>structuredClone(row),meta:async()=>({revision:row.revision}),cleanupPending:async()=>false,write:async(rev,r)=>{assert.equal(rev,row.revision);row={record:structuredClone(r),revision:String(Number(rev)+1)};return {...row,cleanupPending:false}}};
 const adapter={readCalendars:async args=>{calls.push(['read',args.calendarIds]);return {sources:[{id,name:'Test calendar',events:[{id:other+':fixture',title:'Fixture event',allDay:true,startDay:'2026-12-20',endDay:'2026-12-21'},{id:other+':outside',title:'Outside',allDay:true,startDay:'2026-12-18',endDay:'2026-12-19'}]}]}},previewCalendar:async args=>{calls.push(['preview',args.command]);return {preview:{action:'Create event'},proof:{resource:other}}},commitCalendar:async(args,expected,guard)=>{await guard();calls.push(['commit',args.command]);return {state:'saved'}}};
 const opts={ownerUid:()=>uid,lookup:async()=>user,store,adapter,clock:()=>now};const bridge=makeBridge(opts),sync=makeSync(opts);
 const auth={uid,token:{email_verified:true,email:user.email,firebase:{sign_in_provider:'google.com'},auth_time:now/1000}};
 const set=async (read,writeCalendarId)=>sync({auth,data:{op:'assistant-access',revision:row.revision,read,writeCalendarId,confirmed:true}});
 return {bridge,sync,auth,store,set,calls,row:()=>row};
}
const envelope={uid,timeZone:'America/Denver'};
test('master permission is off; explicit selected read and single write permission; no secrets or adjacent records',async()=>{
 const f=fixture(),read={...envelope,op:'read',from:'2026-12-20',days:1};await assert.rejects(f.bridge(read));
 await assert.rejects(f.set(true,other));await f.set(true,null);
 const result=await f.bridge(read);assert.equal(result.sources[0].events.length,1);assert.equal(result.sources[0].writeSelected,false);assert.doesNotMatch(JSON.stringify(result),/apple@example|abcd-efgh|Outside/);
 const req={...envelope,op:'preview',command,operationId:'1'.repeat(32)};await assert.rejects(f.bridge(req));await f.set(true,id);
 const p=await f.bridge(req);assert.equal(p.connectionRevision,f.row().revision);await assert.rejects(f.bridge({...req,uid:'other'}));
 await assert.rejects(f.bridge({...req,command:{...command,calendarId:other}}));const saved=await f.bridge({...req,op:'commit',expected:{preview:p.preview,proof:p.proof,connectionRevision:p.connectionRevision}});assert.equal(saved.state,'saved');
 await f.set(false,null);await assert.rejects(f.bridge(read));
});
test('selection change clears all master assistant grants, stale connection cannot commit',async()=>{
 const f=fixture();await f.set(true,id);const req={...envelope,op:'preview',command,operationId:'1'.repeat(32)},p=await f.bridge(req);
 await f.sync({auth:f.auth,data:{op:'select',revision:f.row().revision,selected:[{id,color:'teal'},{id:other,color:'blue'}]}});
 assert.deepEqual(f.row().record.assistantAccess,{read:false,writeCalendarId:null});await f.set(true,id);
 await assert.rejects(f.bridge({...req,op:'commit',expected:p}),e=>e.code==='aborted');assert.equal(f.calls.filter(x=>x[0]==='commit').length,0);
});
