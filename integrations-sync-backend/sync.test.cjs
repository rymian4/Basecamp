'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createStore}=require('./store.cjs'),{makeSync}=require('./sync.cjs');
const parent='projects/test/secrets/connection',uid='owner',now=Date.parse('2026-12-17T21:00:00Z');
const a='a'.repeat(64),b='b'.repeat(64),password='abcd-efgh-ijkl-mnop',email='private@example.test';
const calendars=[{id:a,name:'Home',provider:'apple'},{id:b,name:'Work',provider:'apple'}];
const auth={uid,token:{email:'basecamp@example.test',email_verified:true,auth_time:now/1000,firebase:{sign_in_provider:'password'}}};
const lookup=async()=>({uid,email:auth.token.email,emailVerified:true,providerData:[{providerId:'password'}]});
function fixture(){
 let alias=null,etag=0,seq=0,destroyFail=false;
 const entries=new Map(),calls=[];
 const client={
  async getSecret(){return [{etag:String(etag),versionAliases:alias?{active:alias}:{}}]},
  async accessSecretVersion({name}){const entry=entries.get(name.split('/').at(-1));if(!entry||entry.state==='DESTROYED')throw Error('not found');return [{payload:{data:entry.data}}]},
  async listSecretVersions(){return [[...entries].map(([id,v])=>({name:parent+'/versions/'+id,state:v.state})),null]},
  async addSecretVersion({payload}){const id=String(++seq);entries.set(id,{state:'ENABLED',data:payload.data});return [{name:parent+'/versions/'+id}]},
  async updateSecret({secret}){if(secret.etag!==String(etag)){const err=Error('stale');err.code=9;throw err}alias=secret.versionAliases.active;etag++;return [{}]},
  async destroySecretVersion({name}){if(destroyFail)throw Error('failed');const id=name.split('/').at(-1);assert.notEqual(id,alias);entries.set(id,{state:'DESTROYED'});return [{}]}
 };
 const store=createStore({client,parent});
 const adapter={async listCalendars(data){calls.push(['discover',data]);return calendars},async readCalendars(data){calls.push(['read',data]);return {sources:data.calendarIds.map(id=>({id,events:[]})),range:{}}}};
 const handler=makeSync({ownerUid:()=>uid,lookup,store,adapter,clock:()=>now,limit:()=>{}});
 const call=(data,token=auth)=>handler({auth:token,data});
 const connect=(revision='0')=>call({op:'connect',revision,email,password,consent:true});
 return {call,connect,store,client,adapter,calls,entries,failDestroy:()=>{destroyFail=true},allowDestroy:()=>{destroyFail=false}}
}
test('owner-only access, exact actions and explicit persistent consent',async()=>{
 const f=fixture();await assert.rejects(f.call({op:'status'},null),{code:'unauthenticated'});
 await assert.rejects(f.call({op:'status'},{...auth,uid:'other'}),{code:'permission-denied'});
 await assert.rejects(f.call({op:'connect',revision:'0',email,password,consent:false}),{code:'invalid-argument'});
 await assert.rejects(f.call({op:'connect',revision:'0',email,password,consent:true,url:'https://evil.test'}),{code:'invalid-argument'});
 assert.equal(f.entries.size,0);assert.equal(f.calls.length,0)
});
test('connect validates Apple before storing; selection persists; refresh only chosen; disconnect destroys credentials',async()=>{
 const f=fixture();assert.equal((await f.call({op:'status'})).connected,false);
 const c=await f.connect();assert.equal(c.connected,true);assert.equal(c.revision,'1');assert.equal(c.calendars.length,2);assert.equal(c.selected.length,0);
 assert.ok(!JSON.stringify(c).includes(password));assert.ok(!JSON.stringify(c).includes(email));
 await assert.rejects(f.call({op:'refresh',revision:c.revision}),{code:'failed-precondition'});
 await assert.rejects(f.call({op:'select',revision:c.revision,selected:[{id:'c'.repeat(64),color:'blue'}]}),{code:'invalid-argument'});
 const s=await f.call({op:'select',revision:c.revision,selected:[{id:a,color:'teal'}]});
 assert.deepEqual((await f.call({op:'status'})).selected,[{id:a,color:'teal'}]);assert.equal(f.entries.get('1').state,'DESTROYED');
 await assert.rejects(f.call({op:'disconnect',revision:'1',confirmed:true}),{code:'aborted'});
 const events=await f.call({op:'refresh',revision:s.revision});assert.equal(events.sources.length,1);assert.deepEqual(f.calls.at(-1)[1].calendarIds,[a]);assert.ok(!JSON.stringify(events).includes(password));
 const d=await f.call({op:'disconnect',revision:s.revision,confirmed:true});assert.equal(d.connected,false);assert.equal(d.cleanupPending,false);
 assert.equal(f.entries.get('2').state,'DESTROYED');assert.ok(!JSON.stringify([...f.entries]).includes(password));
 await assert.rejects(f.call({op:'refresh',revision:d.revision}),{code:'failed-precondition'})
});
test('failed discovery never saves password; refresh invalidated by disconnect',async()=>{
 const f=fixture();const orig=f.adapter.listCalendars;f.adapter.listCalendars=async()=>{throw Error('Apple down')};
 await assert.rejects(f.connect());assert.equal(f.entries.size,0);f.adapter.listCalendars=orig;
 const c=await f.connect();const s=await f.call({op:'select',revision:c.revision,selected:[{id:b,color:'gold'}]});
 f.adapter.readCalendars=async()=>{await f.call({op:'disconnect',revision:s.revision,confirmed:true});return {sources:[],range:{}}};
 await assert.rejects(f.call({op:'refresh',revision:s.revision}),{code:'aborted'})
});
test('cleanup failure blocks reconnection, disconnect retry removes old credentials',async()=>{
 const f=fixture(),c=await f.connect();f.failDestroy();
 const d=await f.call({op:'disconnect',revision:c.revision,confirmed:true});assert.equal(d.connected,false);assert.equal(d.cleanupPending,true);
 assert.equal((await f.call({op:'status'})).cleanupPending,true);
 await assert.rejects(f.connect(d.revision),{code:'failed-precondition'});
 f.allowDestroy();const clean=await f.call({op:'disconnect',revision:d.revision,confirmed:true});assert.equal(clean.cleanupPending,false);assert.equal((await f.call({op:'status'})).cleanupPending,false)
});
test('concurrent credential writes use ETag and cannot destroy active secret',async()=>{
 const f=fixture(),r=await Promise.allSettled([f.connect(),f.connect()]);
 assert.equal(r.filter(x=>x.status==='fulfilled').length,1);
 const status=await f.call({op:'status'});assert.equal(status.connected,true);assert.equal(f.entries.get(status.revision).state,'ENABLED')
});

test('version 12.2.6 preserves prior connection and accepts only verified timezone on refresh',async()=>{
 const f=fixture(),c=await f.connect();assert.equal(c.version,'12.2.6');assert.equal((await f.store.read()).record.consentVersion,'12.2.1');
 const s=await f.call({op:'select',revision:c.revision,selected:[{id:a,color:'teal'}]});
 await assert.rejects(f.call({op:'refresh',revision:s.revision,timeZone:'evil.example/zone'}),{code:'invalid-argument'});
 await f.call({op:'refresh',revision:s.revision,timeZone:'America/Denver'});assert.equal(f.calls.at(-1)[1].timeZone,'America/Denver');
 assert.equal((await f.call({op:'status'})).connectionId,c.connectionId);
});
test('bounded range is validated before provider access and preserves selected-source restriction',async()=>{
 const f=fixture(),c=await f.connect(),s=await f.call({op:'select',revision:c.revision,selected:[{id:a,color:'blue'}]});
 const req={op:'refresh',revision:s.revision,timeZone:'America/Denver',from:'2026-12-01',days:42};
 const n=f.calls.length;
 for(const patch of [{days:43},{days:0},{days:1.1},{from:'2026-02-30'},{from:'2020-12-01'},{from:'2027-12-17',days:42},{url:'https://example.test'},{timeZone:'invalid'}])await assert.rejects(f.call({...req,...patch}),{code:'invalid-argument'});
 assert.equal(f.calls.length,n);
 await f.call(req);assert.deepEqual(f.calls.at(-1)[1],{email,password,calendarIds:[a],timeZone:'America/Denver',from:req.from,days:42});
});
test('viewer window covers offsets and rejects invalid dates',()=>{
 const {boundedWindow}=require('./range.cjs'),w=boundedWindow('2026-12-01',42,now);
 assert.equal(w.start.toISOString(),'2026-11-30T00:00:00.000Z');assert.equal(w.end.toISOString(),'2027-01-13T00:00:00.000Z');
 assert.throws(()=>boundedWindow('2026-02-29',7,now));
});
