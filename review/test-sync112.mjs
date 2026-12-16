import test from 'node:test';
import assert from 'node:assert/strict';
import {readPlanner,proposedPlanner,describeChanges,validateEdit,draftText,recoverDraft,syncPlanner} from '../alpha-sync.js';
import {EDITABLE_FIELDS} from '../alpha-merge.js';
import {STORAGE_KEYS} from '../alpha-sandbox.js';

const blank={menu:{},groceries:[]};
const base={...blank,mealEntries:{m:{name:'Coffee'}},healthSnapshot:{source:'do not copy'},goals:{steps:7000}};
const desired={...base,mealEntries:{m:{name:'Tea'}}};
const snap=data=>({data:()=>({data}),metadata:{fromCache:false,hasPendingWrites:false},exists:()=>true});
const invalid={code:'planner-invalid'};
const sync=(original,next,cloud=original,current=()=>true)=>{
 const writes=[];
 return syncPlanner({base:original,desired:next,current,ref:'main',serverTimestamp:()=>123,runTransaction:(_,f)=>f({
  get:()=>snap(cloud),update:(_,mask)=>writes.push(mask)
 })}).then(r=>({...r,writes}));
};
test('every changed category has a review label, unknown or server-owned edits are rejected',()=>{
 for(const k of EDITABLE_FIELDS){
  const value=k==='groceries'?[{id:'g',name:'Milk'}]:k==='alphaStorage'?{[STORAGE_KEYS[0]]:'[]'}:{a:'value'};
  assert.ok(describeChanges({}, {[k]:value})[0]?.[0],k);
 }
 assert.deepEqual(describeChanges(base,desired),[['Meals','1 changed']]);
 assert.deepEqual(describeChanges(base,base),[]);
 for(const bad of [{healthSnapshot:null},{other:{}},{groceries:null},{mealEntries:[]},{groceries:[{id:'same',name:'a'},{id:'same',name:'b'}]},{alphaStorage:{bad:'x'}},{alphaStorage:{[STORAGE_KEYS[1]]:'wrong'}}]){
  assert.throws(()=>proposedPlanner(base,base,{...base,...bad}),invalid);
 }
 assert.throws(()=>validateEdit(base,blank),invalid);
});
test('a draft is scoped to one account, omits unrelated sections and recovers into a fresh copy',()=>{
 const text=draftText('u',base,desired);
 assert.doesNotMatch(text,/do not copy|Coffee beans|steps|healthSnapshot/);
 assert.throws(()=>recoverDraft(text,'v',base),invalid);
 const cloud={...base,goals:{steps:9000},mealEntries:{...base.mealEntries,m2:{name:'Water'}}};
 const result=recoverDraft(text,'u',cloud);
 assert.deepEqual(result.base,cloud);
 assert.deepEqual(result.desired.mealEntries,{m:{name:'Tea'},m2:{name:'Water'}});
 assert.equal(result.desired.goals.steps,9000);
 assert.equal(draftText('u',base,base),'');
});
test('same-record conflicts remain visible after reload, and an acknowledged write is idempotent',async()=>{
 const text=draftText('u',base,desired);
 const cloud={...base,mealEntries:{m:{name:'Other'}}};
 const result=recoverDraft(text,'u',cloud);
 assert.equal(result.conflict,true);
 await assert.rejects(sync(result.base,result.desired,cloud),{code:'conflict'});
 const retry=recoverDraft(text,'u',desired);
 assert.deepEqual(retry.desired,desired);
 assert.equal(draftText('u',retry.base,retry.desired),'');
});
test('after save, deleting the final item in a previously absent map can be synced',async()=>{
 const filled={...blank,workoutLogs:{today:{title:'Session',exercises:[]}}};
 const removed=proposedPlanner(blank,blank,blank,filled);
 assert.deepEqual(removed.workoutLogs,{});
 assert.deepEqual((await sync(filled,removed)).writes,[{'data.workoutLogs':{},updatedAt:123}]);
});
test('cloud changes while the editor stays open are preserved on later saves',async()=>{
 const cloud={...base,goals:{steps:9000},mealEntries:{...base.mealEntries,m2:{name:'Water'}}};
 const first=await sync(base,desired,cloud);
 assert.deepEqual(first.written,['mealEntries']);
 const edited=proposedPlanner(base,base,{...desired,mealEntries:{m:{name:'Juice'}}},desired);
 const second=await sync(desired,edited,first.planner);
 assert.deepEqual(second.writes,[{'data.mealEntries':{m:{name:'Juice'},m2:{name:'Water'}},updatedAt:123}]);
 assert.equal(second.planner.goals.steps,9000);
});
test('snapshot types and account guards prevent a partial transaction',async()=>{
 assert.throws(()=>readPlanner(snap({...base,preferences:{time:new Date()}})),invalid);
 await assert.rejects(sync(base,desired,base,()=>false),{code:'stale'});
 assert.deepEqual((await sync(base,base)).writes,[]);
});
