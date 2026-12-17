'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {openBeta,inviteList,emptyPlanner}=require('./beta-membership.cjs');
const owner='owner@example.invalid',additional='one@example.invalid,two@example.invalid';
const auth=(uid,email,changes={})=>({uid,token:{email,email_verified:true,firebase:{sign_in_provider:'google.com'},...changes}});
function harness(initial=[]){
 const docs=new Map(initial),log=[];
 const ref=path=>({path,collection:n=>({doc:id=>ref(path+'/'+n+'/'+id)})});
 const db={collection:n=>({doc:id=>ref(n+'/'+id)}),runTransaction:async f=>{
  const writes=[];const result=await f({get:async r=>({exists:docs.has(r.path),data:()=>structuredClone(docs.get(r.path))}),set:(r,v)=>writes.push([r.path,structuredClone(v)])});
  for(const [p,v] of writes){docs.set(p,v);log.push(p);}return result;
 }};
 return {open:(identity,data={acknowledged:true})=>openBeta({db,auth:identity,data,owner,additional,timestamp:()=>'<server>'}),docs,log};
}
test('exact verified invited identities only',async()=>{
 assert.equal(inviteList(owner,' ONE@example.invalid , '+owner),owner+',one@example.invalid');
 assert.throws(()=>inviteList(owner,'*@example.invalid'),{code:'failed-precondition'});
 const h=harness();
 for(const identity of [auth('outsider','outside@example.invalid'),auth('a','one@example.invalid',{email_verified:false}),auth('b','one@example.invalid',{firebase:{sign_in_provider:'anonymous'}}),auth('c','one@example.invalid',{email_verified:false,firebase:{sign_in_provider:'password'}}),auth('d','outside@example.invalid',{firebase:{sign_in_provider:'password'}})])
  await assert.rejects(h.open(identity),{code:'permission-denied'});
 await assert.rejects(h.open(null),{code:'unauthenticated'});
 assert.equal(h.log.length,0);
});
test('two invitees get independent clean records; no caller-selected UID or data',async()=>{
 const h=harness([['users/original/planner/main',{data:{secret:'owner-private'}}]]);
 const one=auth('one','one@example.invalid',{firebase:{sign_in_provider:'password'}}),two=auth('two','two@example.invalid');
 await assert.rejects(h.open(one,{acknowledged:true,uid:'original'}),{code:'invalid-argument'});
 assert.equal((await h.open(one)).created,true);
 assert.equal((await h.open(two)).created,true);
 assert.deepEqual(h.docs.get('users/one/planner/main').data,emptyPlanner());
 assert.deepEqual(h.docs.get('users/two/planner/main').data,emptyPlanner());
 assert.equal(h.docs.get('users/original/planner/main').data.secret,'owner-private');
 h.docs.get('users/one/planner/main').data.groceries.push({id:'a',name:'test'});
 assert.equal((await h.open(one)).created,false);
 assert.equal(h.docs.get('users/one/planner/main').data.groceries.length,1);
 assert.equal(h.docs.get('users/two/planner/main').data.groceries.length,0);
});
test('owner is enrolled, never overwritten or silently recreated',async()=>{
 const original={data:{menu:{},groceries:[{name:'existing'}]},updatedAt:'before'};
 const h=harness([['users/admin/planner/main',original]]),me=auth('admin',owner);
 assert.equal((await h.open(me)).created,false);
 assert.deepEqual(h.docs.get('users/admin/planner/main'),original);
 assert.deepEqual(h.log,['basecampBetaMembers/admin']);
 await assert.rejects(harness().open(me),{code:'failed-precondition'});
});
test('revoked member or missing previously enrolled planner fails closed',async()=>{
 const h=harness([['basecampBetaMembers/1',{active:false}],['basecampBetaMembers/2',{active:true}]]);
 await assert.rejects(h.open(auth('1','one@example.invalid')),{code:'permission-denied'});
 await assert.rejects(h.open(auth('2','two@example.invalid')),{code:'failed-precondition'});
 assert.equal(h.log.length,0);
});
