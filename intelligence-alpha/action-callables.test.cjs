'use strict';
// Real exported handlers exercised with a mocked Admin SDK and callable transport.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {createRequire}=require('node:module'),path=require('node:path');
const email='tester@example.invalid',auth={uid:'owner',token:{email,email_verified:true,firebase:{sign_in_provider:'google.com'}}};
function makeHarness(){
 const docs=new Map(),writes=[],reads=[],calls=[];
 const plannerPath='users/owner/planner/main';
 const day=new Date().toISOString().slice(0,10);
 docs.set(plannerPath,{data:{menu:{Monday:[]},groceries:[{id:'milk',name:'Milk',category:'Other',qty:'1',checked:false}],todoItems:{},mealEntries:{preserve:true},workoutLogs:{preserve:true}},updatedAt:'before'});
 const snap=p=>({exists:docs.has(p),data:()=>structuredClone(docs.get(p))});
 class FieldPath{constructor(...segments){this.segments=segments;}}
 const makeRef=p=>({path:p,collection:n=>({doc:id=>makeRef(p+'/'+n+'/'+id)}),set:async value=>{docs.set(p,structuredClone(value));writes.push({path:p,kind:'set'});}});
 const db={collection:n=>({doc:id=>makeRef(n+'/'+id)}),getAll:async(ref,options)=>{reads.push({path:ref.path,mask:options.fieldMask});const s=snap(ref.path);if(!s.exists)return [s];const filtered={data:{}};for(const f of options.fieldMask){const k=f.split('.')[1];if(Object.hasOwn(s.data().data,k))filtered.data[k]=s.data().data[k];}return [{exists:true,data:()=>structuredClone(filtered)}];},
  runTransaction:async fn=>{const records=[],tx={
   get:async ref=>{reads.push({path:ref.path,transaction:true});return snap(ref.path);},
   set:(ref,value)=>records.push({kind:'set',ref,value:structuredClone(value)}),
   update:(ref,field,value,updatedAt,stamp)=>records.push({kind:'update',ref,field,value:structuredClone(value),updatedAt,stamp})
  };const result=await fn(tx);if(records.some(x=>x.kind==='update')&&db.failCommit){db.failCommit=false;throw Error('transaction failed');}
  for(const r of records){writes.push({path:r.ref.path,kind:r.kind,field:r.field?.segments});if(r.kind==='set')docs.set(r.ref.path,r.value);else{const target=structuredClone(docs.get(r.ref.path));let o=target;for(const k of r.field.segments.slice(0,-1)){o[k]??={};o=o[k];}o[r.field.segments.at(-1)]=r.value;target[r.updatedAt]=r.stamp;docs.set(r.ref.path,target);}}
  return result;}
 };
 class HttpsError extends Error{constructor(code,message){super(message);this.code=code;}}
 const localRequire=createRequire(path.join(__dirname,'index.cjs'));
 const mocks={'firebase-admin/app':{initializeApp(){}},'firebase-admin/firestore':{getFirestore:()=>db,FieldPath,FieldValue:{serverTimestamp:()=>'<server timestamp>'}},'firebase-functions/v2/https':{onCall:(options,fn)=>{calls.push(options);return fn;},HttpsError},'firebase-functions/params':{defineSecret:()=>({value:()=>{throw Error('Action must not access provider secret');}}),defineString:()=>({value:()=>email})}};
 const exports={};const code=fs.readFileSync(path.join(__dirname,'index.cjs'),'utf8');
 // Execute index with fake Admin and Functions modules, using the actual guards/providers.
 new vm.Script('(function(require,exports){'+code+'\n})').runInThisContext()(name=>mocks[name]||localRequire(name),exports);
 const preview=data=>exports.basecampIntelligenceActionPreview({auth,data});
 const confirm=data=>exports.basecampIntelligenceActionConfirm({auth,data});
 return {db,docs,writes,reads,calls,preview,confirm,exports,plannerPath,day};
}
test('callable preview only reads target fields; confirm updates native field and receipt; replay is a no-op',async()=>{
 const h=makeHarness(),command={type:'add_task',title:'Call dentist',date:h.day},before=structuredClone(h.docs.get(h.plannerPath));
 const review=await h.preview({command});assert.equal(review.mode,'action-review-only');assert.deepEqual(h.docs.get(h.plannerPath),before);assert.equal(h.writes.filter(r=>r.path===h.plannerPath).length,0);assert.deepEqual(h.reads.find(r=>r.mask).mask,['data.todoItems']);
 const result=await h.confirm({command,reviewId:review.reviewId,confirm:true});assert.equal(result.mode,'action-committed');
 const after=h.docs.get(h.plannerPath);assert.equal(after.data.todoItems[review.reviewId].title,command.title);assert.deepEqual(after.data.mealEntries,before.data.mealEntries);assert.deepEqual(after.data.workoutLogs,before.data.workoutLogs);assert.deepEqual(after.data.groceries,before.data.groceries);
 assert.deepEqual(h.writes.filter(r=>r.path===h.plannerPath),[{path:h.plannerPath,kind:'update',field:['data','todoItems',review.reviewId]}]);
 assert.equal((await h.confirm({command,reviewId:review.reviewId,confirm:true})).replayed,true);assert.equal(h.writes.filter(r=>r.path===h.plannerPath).length,1);
 assert.deepEqual(h.calls.slice(-2).map(o=>o.secrets),[[],[]]);
});
test('unauthorized or changed commands do not read/write planner; replacement invalidates old review',async()=>{
 const h=makeHarness(),command={type:'add_grocery',name:'Eggs'};
 await assert.rejects(h.exports.basecampIntelligenceActionPreview({auth:null,data:{command}}),{code:'unauthenticated'});
 assert.equal(h.reads.length,0);assert.equal(h.writes.length,0);
 const r1=await h.preview({command}),r2=await h.preview({command:{...command,name:'Bread'}});
 await assert.rejects(h.confirm({command,reviewId:r1.reviewId,confirm:true}),{code:'failed-precondition'});
 await assert.rejects(h.confirm({command,reviewId:r2.reviewId,confirm:true}),{code:'failed-precondition'});
 assert.equal(h.writes.filter(r=>r.path===h.plannerPath).length,0);
});
test('failed atomic commit leaves planner unchanged; retry succeeds once with independent grocery edits preserved',async()=>{
 const h=makeHarness(),command={type:'add_grocery',name:'Eggs'},r=await h.preview({command}),payload={command,reviewId:r.reviewId,confirm:true};
 h.docs.get(h.plannerPath).data.groceries.push({id:'bread',name:'Bread',qty:'',checked:false,category:'Other'});
 const before=structuredClone(h.docs.get(h.plannerPath));h.db.failCommit=true;
 await assert.rejects(h.confirm(payload),{code:'unavailable'});assert.deepEqual(h.docs.get(h.plannerPath),before);
 assert.equal((await h.confirm(payload)).replayed,false);assert.equal((await h.confirm(payload)).replayed,true);assert.deepEqual(h.docs.get(h.plannerPath).data.groceries.map(x=>x.name),['Milk','Bread','Eggs']);
});
test('a changed completion target or malformed cloud planner rejects before any native update',async()=>{
 const h=makeHarness(),command={type:'complete_task',title:'Test',today:h.day};
 h.docs.get(h.plannerPath).data.todoItems.task={id:'task',title:'Test',type:'task',date:h.day};
 const r=await h.preview({command});
 h.docs.get(h.plannerPath).data.todoItems.task.title='Renamed';
 await assert.rejects(h.confirm({command,reviewId:r.reviewId,confirm:true}),{code:'failed-precondition'});
 const r2=await h.preview({command:{type:'add_grocery',name:'Eggs'}});delete h.docs.get(h.plannerPath).data.menu;
 await assert.rejects(h.confirm({command:{type:'add_grocery',name:'Eggs'},reviewId:r2.reviewId,confirm:true}),{code:'failed-precondition'});
 assert.equal(h.writes.filter(r=>r.path===h.plannerPath).length,0);
});
