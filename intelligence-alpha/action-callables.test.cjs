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
   update:(ref,...pairs)=>{assert.equal(pairs.length%2,0);records.push({kind:'update',ref,pairs});}
  };const result=await fn(tx);if(records.some(x=>x.kind==='update')&&db.failCommit){db.failCommit=false;throw Error('transaction failed');}
  for(const r of records){if(r.kind==='set'){writes.push({path:r.ref.path,kind:r.kind,field:undefined});docs.set(r.ref.path,r.value);}else{const target=structuredClone(docs.get(r.ref.path));for(let i=0;i<r.pairs.length;i+=2){const field=r.pairs[i],value=r.pairs[i+1];if(typeof field==='string'){target[field]=value;continue;}writes.push({path:r.ref.path,kind:r.kind,field:field.segments});let o=target;for(const k of field.segments.slice(0,-1)){o[k]??={};o=o[k];}const k=field.segments.at(-1);if(value==='<delete sentinel>')delete o[k];else o[k]=structuredClone(value);}docs.set(r.ref.path,target);}}
  return result;}
 };
 class HttpsError extends Error{constructor(code,message){super(message);this.code=code;}}
 const localRequire=createRequire(path.join(__dirname,'index.cjs'));
 const mocks={'firebase-admin/app':{initializeApp(){}},'firebase-admin/auth':{getAuth:()=>({getUser:async()=>{throw Error('Not a scheduled test');}})},'firebase-admin/firestore':{getFirestore:()=>db,FieldPath,FieldValue:{serverTimestamp:()=>'<server timestamp>',delete:()=>'<delete sentinel>'}},'firebase-functions/v2/https':{onCall:(options,fn)=>{calls.push(options);return fn;},HttpsError},'firebase-functions/v2/scheduler':{onSchedule:(_options,fn)=>fn},'firebase-functions/params':{defineSecret:()=>({value:()=>{throw Error('Action must not access provider secret');}}),defineString:name=>({value:()=>name==='BASECAMP_BETA_TESTER_EMAILS'?'one@example.invalid,two@example.invalid':email})}};
 const exports={};const code=fs.readFileSync(path.join(__dirname,'index.cjs'),'utf8');
 // Execute index with fake Admin and Functions modules, using the actual guards/providers.
 new vm.Script('(function(require,exports){'+code+'\n})').runInThisContext()(name=>mocks[name]||localRequire(name),exports);
 const preview=data=>exports.basecampIntelligenceActionPreview({auth,data});
 const confirm=data=>exports.basecampIntelligenceActionConfirm({auth,data});
 return {db,docs,writes,reads,calls,preview,confirm,exports,plannerPath,day};
}
test('combined grocery, to-do, habit and meal changes preview narrowly and commit atomically once',async()=>{
 const h=makeHarness(),p=h.docs.get(h.plannerPath).data;
 p.todoItems.water={id:'water',title:'Drink water',type:'habit',date:h.day,frequency:'days',interval:1};
 p.mealEntries={[h.day+'|0']:{name:'Oats',mealType:'Breakfast',status:'planned',calories:350}};
 const command={type:'batch_actions',commands:[{type:'add_grocery',name:'Eggs'},{type:'add_grocery',name:'Bread'},{type:'add_task',title:'Call dentist',date:h.day},{type:'complete_habit',title:'Drink water',today:h.day},{type:'log_meal',target:'Breakfast',date:h.day,today:h.day}]};
 const before=structuredClone(p),review=await h.preview({command});
 assert.deepEqual(h.docs.get(h.plannerPath).data,before);assert.equal(review.summary.actions.length,5);
 const mask=h.reads.find(r=>r.mask).mask;assert.ok(mask.includes('data.groceries')&&mask.includes('data.todoItems')&&mask.some(x=>x==='data.mealEntries'));assert.ok(!mask.includes('data.workoutLogs'));
 assert.equal(mask.length,new Set(mask).size);
 const payload={command,reviewId:review.reviewId,confirm:true};h.db.failCommit=true;
 await assert.rejects(h.confirm(payload),{code:'unavailable'});assert.deepEqual(h.docs.get(h.plannerPath).data,before);
 // An unrelated grocery change is retained; the actual targets remain the same.
 h.docs.get(h.plannerPath).data.groceries.push({id:'apple',name:'Apple',category:'Other',qty:'',checked:false});
 assert.equal((await h.confirm(payload)).replayed,false);const after=h.docs.get(h.plannerPath).data;
 assert.deepEqual(after.groceries.map(r=>r.name),['Milk','Apple','Eggs','Bread']);assert.equal(new Set(after.groceries.map(r=>r.id)).size,4);
 assert.equal(Object.values(after.todoItems).find(r=>r.title==='Call dentist').type,'task');assert.ok(after.todoCompletions['water|'+h.day]);
 assert.equal(after.mealEntries[h.day+'|0'].status,'eaten');assert.equal(after.mealEntries[h.day+'|0'].calories,350);assert.deepEqual(after.workoutLogs,before.workoutLogs);
 assert.equal(h.writes.filter(w=>w.path===h.plannerPath&&w.field?.join('.')==='data.groceries').length,1);
 const saved=structuredClone(after);assert.equal((await h.confirm(payload)).replayed,true);assert.deepEqual(h.docs.get(h.plannerPath).data,saved);
});
test('combined request fails closed for invalid member, overlap, duplicate, changed target, or changed command',async()=>{
 const h=makeHarness(),p=h.docs.get(h.plannerPath).data;p.todoItems.task={id:'task',title:'Check mail',type:'task',date:h.day};
 const add={type:'add_grocery',name:'Eggs'},complete={type:'complete_task',title:'Check mail',today:h.day},wrap=(...commands)=>({type:'batch_actions',commands});
 for(const command of [wrap(add),wrap(add,{...add,name:'eggs'}),wrap(complete,complete),wrap(add,wrap(add,complete)),wrap(add,{type:'remove_planned_meal',target:'Lunch',date:h.day,today:h.day}),wrap(add,{...complete,uid:'other'}),wrap(add,add,add,add,add,add)])await assert.rejects(h.preview({command}));
 assert.equal(h.writes.filter(r=>r.path===h.plannerPath).length,0);
 const command=wrap(add,complete),r=await h.preview({command});
 await assert.rejects(h.confirm({command:wrap({...add,name:'Bread'},complete),reviewId:r.reviewId,confirm:true}),{code:'failed-precondition'});
 h.docs.get(h.plannerPath).data.todoItems.task.title='Changed';const changed=structuredClone(h.docs.get(h.plannerPath));
 await assert.rejects(h.confirm({command,reviewId:r.reviewId,confirm:true}),{code:'failed-precondition'});assert.deepEqual(h.docs.get(h.plannerPath),changed);
 assert.equal(h.writes.filter(r=>r.path===h.plannerPath).length,0);
});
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

test('habit outcome transaction removes opposing state, writes receipt and preserves unrelated logs',async()=>{
 const h=makeHarness(),p=h.docs.get(h.plannerPath).data;
 p.todoItems.habit={id:'habit',title:'Stretch',type:'habit',date:h.day,frequency:'days',interval:1,category:'Morning'};
 const key='habit|'+h.day;p.todoCompletions={other:'preserve',[key]:new Date().toISOString()};p.habitMissed={other:'preserve'};
 const command={type:'miss_habit',title:'Stretch',today:h.day},r=await h.preview({command}),payload={command,reviewId:r.reviewId,confirm:true};
 assert.match(r.summary.detail,/change Complete to Not done/);
 h.db.failCommit=true;const before=structuredClone(h.docs.get(h.plannerPath));await assert.rejects(h.confirm(payload));assert.deepEqual(h.docs.get(h.plannerPath),before);
 assert.equal((await h.confirm(payload)).replayed,false);
 const current=h.docs.get(h.plannerPath).data;assert.equal(current.todoCompletions[key],undefined);assert.ok(current.habitMissed[key]);assert.equal(current.todoCompletions.other,'preserve');assert.equal(current.habitMissed.other,'preserve');
 assert.deepEqual(h.writes.filter(x=>x.path===h.plannerPath).map(x=>x.field),[['data','habitMissed',key],['data','todoCompletions',key]]);
 assert.equal((await h.confirm(payload)).replayed,true);
});
test('category completion is all-or-nothing and a changed reviewed set invalidates the confirmation',async()=>{
 const h=makeHarness(),p=h.docs.get(h.plannerPath).data;
 for(const [id,title] of [['one','Stretch'],['two','Water']])p.todoItems[id]={id,title,type:'habit',date:h.day,frequency:'days',interval:1,category:'Morning'};
 p.habitMissed={['two|'+h.day]:new Date().toISOString()};
 const command={type:'complete_habit_category',category:'Morning',today:h.day},r=await h.preview({command});
 assert.deepEqual(r.summary.items.map(x=>x.title),['Stretch']);assert.match(r.summary.detail,/marked not done \(unchanged\)/);
 p.todoItems.three={id:'three',title:'Journal',type:'habit',date:h.day,frequency:'days',interval:1,category:'Morning'};
 await assert.rejects(h.confirm({command,reviewId:r.reviewId,confirm:true}),{code:'failed-precondition'});
 assert.equal(h.writes.filter(x=>x.path===h.plannerPath).length,0);
 const r2=await h.preview({command});assert.equal(r2.summary.items.length,2);
 await h.confirm({command,reviewId:r2.reviewId,confirm:true});
 const current=h.docs.get(h.plannerPath).data;assert.ok(current.todoCompletions['one|'+h.day]);assert.ok(current.todoCompletions['three|'+h.day]);assert.equal(current.todoCompletions['two|'+h.day],undefined);assert.ok(current.habitMissed['two|'+h.day]);
});
test('custom list item create and check-off update only native entry fields',async()=>{
 const h=makeHarness(),p=h.docs.get(h.plannerPath).data;
 p.customLists={hardware:{id:'hardware',name:'Hardware',type:'shopping',archived:false}};
 p.customListEntries={tape:{id:'tape',name:'Tape',listId:'hardware',done:false,date:'',qty:'1',category:'Tools'}};
 const add={type:'add_custom_item',name:'Screws',list:'Hardware'},review=await h.preview({command:add});
 assert.deepEqual(h.reads.find(r=>r.mask).mask,['data.customLists','data.customListEntries']);await h.confirm({command:add,reviewId:review.reviewId,confirm:true});
 const complete={type:'complete_custom_item',name:'Screws',list:'Hardware'},r=await h.preview({command:complete});await h.confirm({command:complete,reviewId:r.reviewId,confirm:true});
 const after=h.docs.get(h.plannerPath).data;assert.equal(after.customListEntries[review.reviewId].done,true);assert.deepEqual(after.customListEntries.tape,p.customListEntries.tape);assert.deepEqual(after.customLists,p.customLists);
 assert.deepEqual(h.writes.filter(x=>x.path===h.plannerPath).map(x=>x.field),[['data','customListEntries',review.reviewId],['data','customListEntries',review.reviewId,'done']]);
});
test('nutrition callables log and unlog, remove only planned meals, preserve other dates and order',async()=>{
 const h=makeHarness(),p=h.docs.get(h.plannerPath).data,day=h.day,lunch=day+'|1',snack=day+'|2';
 p.mealEntries={[lunch]:{name:'Chicken wrap',status:'planned',calories:430,notes:'Portion notes'},[snack]:{name:'Apple',status:'planned'},'2026-01-15|1':{name:'Older',status:'eaten'}};
 p.mealOrder={[day]:['1','2']};p.mealLibrary={};
 const log={type:'log_meal',target:'Lunch',date:day,today:day},r=await h.preview({command:log});
 assert.deepEqual(h.reads.find(x=>x.mask).mask,['data.mealEntries']);assert.equal(h.docs.get(h.plannerPath).data.mealEntries[lunch].status,'planned');
 await h.confirm({command:log,reviewId:r.reviewId,confirm:true});assert.equal(h.docs.get(h.plannerPath).data.mealEntries[lunch].status,'eaten');
 await assert.rejects(h.preview({command:{...log,type:'remove_planned_meal'}}),{code:'failed-precondition'});
 const unlog={...log,type:'unlog_meal'},u=await h.preview({command:unlog});await h.confirm({command:unlog,reviewId:u.reviewId,confirm:true});
 const remove={...log,type:'remove_planned_meal',target:'Afternoon snack'},rr=await h.preview({command:remove});await h.confirm({command:remove,reviewId:rr.reviewId,confirm:true});
 const after=h.docs.get(h.plannerPath).data;assert.deepEqual(after.mealEntries[lunch],p.mealEntries[lunch]);assert.equal(after.mealEntries[snack],undefined);assert.deepEqual(after.mealEntries['2026-01-15|1'],p.mealEntries['2026-01-15|1']);assert.deepEqual(after.mealOrder,p.mealOrder);
 assert.deepEqual(h.writes.filter(x=>x.path===h.plannerPath).map(x=>x.field),[['data','mealEntries',lunch,'status'],['data','mealEntries',lunch,'status'],['data','mealEntries',snack]]);
});
test('nutrition swap and plan operations reject stale library and atomically write only target meal; no extra provider access',async()=>{
 const h=makeHarness(),p=h.docs.get(h.plannerPath).data,day=h.day,key=day+'|3';
 p.mealEntries={[key]:{name:'Old dinner',mealType:'Dinner',status:'planned',notes:'Old notes'}};p.mealLibrary={saved:{name:'New meal',mealType:'Lunch',notes:'New notes',protein:25}};
 const command={type:'swap_planned_meal',target:'Dinner',replacement:'New meal',date:day,today:day},r=await h.preview({command});p.mealLibrary.saved.protein=26;
 await assert.rejects(h.confirm({command,reviewId:r.reviewId,confirm:true}),{code:'failed-precondition'});
 const r2=await h.preview({command}),payload={command,reviewId:r2.reviewId,confirm:true};
 h.db.failCommit=true;const before=structuredClone(h.docs.get(h.plannerPath));await assert.rejects(h.confirm(payload));assert.deepEqual(h.docs.get(h.plannerPath),before);
 await h.confirm(payload);assert.equal((await h.confirm(payload)).replayed,true);
 assert.deepEqual(h.docs.get(h.plannerPath).data.mealEntries[key],{name:'New meal',notes:'New notes',mealType:'Dinner',status:'planned',protein:26});
 const plan={type:'schedule_library_meal',replacement:'New meal',mealType:'Breakfast',date:day,today:day},r3=await h.preview({command:plan});await h.confirm({command:plan,reviewId:r3.reviewId,confirm:true});
 const after=h.docs.get(h.plannerPath).data;assert.equal(after.mealEntries[day+'|extra-'+r3.reviewId].mealType,'Breakfast');assert.deepEqual(after.mealLibrary,p.mealLibrary);
 assert.deepEqual(h.writes.filter(x=>x.path===h.plannerPath).map(x=>x.field),[['data','mealEntries',key],['data','mealEntries',day+'|extra-'+r3.reviewId]]);
});
test('described food replaces planned slot only after review, optionally saves copy and unlogs by exact name',async()=>{
 const h=makeHarness(),p=h.docs.get(h.plannerPath).data,day=h.day,key=day+'|3';
 p.mealEntries={[key]:{name:'Old dinner',mealType:'Dinner',status:'planned',calories:500}};p.mealLibrary={};
 const command={type:'log_described_meal',name:"Wendy's sandwich and medium fries",mealType:'Dinner',date:day,today:day,nutrition:{source:'estimated',calories:900,protein:30},saveToLibrary:true,keepPlanned:false};
 const r=await h.preview({command});assert.equal(h.docs.get(h.plannerPath).data.mealEntries[key].name,'Old dinner');assert.ok(r.summary.rows.some(row=>row.label==='Replace planned'));
 const payload={command,reviewId:r.reviewId,confirm:true};h.db.failCommit=true;const before=structuredClone(h.docs.get(h.plannerPath));await assert.rejects(h.confirm(payload));assert.deepEqual(h.docs.get(h.plannerPath),before);
 await h.confirm(payload);assert.equal((await h.confirm(payload)).replayed,true);const after=h.docs.get(h.plannerPath).data;assert.equal(after.mealEntries[key].status,'eaten');assert.equal(after.mealEntries[key].name,"Wendy's Sandwich and Medium Fries");assert.equal(after.mealLibrary[r.reviewId].status,undefined);
 const undo={type:'unlog_meal',target:command.name,date:day,today:day},ur=await h.preview({command:undo});await h.confirm({command:undo,reviewId:ur.reviewId,confirm:true});
 assert.equal(h.docs.get(h.plannerPath).data.mealEntries[key].status,'planned');assert.deepEqual(h.writes.filter(x=>x.path===h.plannerPath).map(x=>x.field),[['data','mealEntries',key],['data','mealLibrary',r.reviewId],['data','mealEntries',key,'status']]);
});
test('optional estimate callable validates consent before reserving shared model quota and never reads planner',async()=>{
 const h=makeHarness(),fn=h.exports.basecampIntelligenceMealEstimate;
 await assert.rejects(fn({auth,data:{description:'Chicken sandwich'}}),{code:'failed-precondition'});
 assert.equal(h.reads.length,0);assert.equal(h.writes.length,0);
 // The harness intentionally denies access to provider secrets. A valid call must
 // reserve only the existing model quota before the simulated secret failure.
 await assert.rejects(fn({auth,data:{description:'Chicken sandwich',consent:'meal-estimate-v1'}}),{code:'unavailable'});
 assert.equal(h.reads.some(x=>x.path===h.plannerPath),false);assert.equal(h.writes.some(x=>x.path===h.plannerPath),false);
 assert.ok(h.writes.some(x=>x.path==='basecampIntelligenceAlphaUsage/global'));
});
test('published restaurant reference uses bounded review quota without a model secret or planner read',async()=>{
 const h=makeHarness(),fn=h.exports.basecampIntelligenceMealEstimate;
 const result=await fn({auth,data:{description:'spicy chicken sandwich and medium fry from chik fil a',consent:'meal-estimate-v1'}});
 assert.equal(result.nutrition.calories,870);
 assert.equal(result.reference.catalog,'chick-fil-a');
 assert.deepEqual(h.reads.map(x=>x.path),['basecampIntelligenceAlphaUsage/awareness-review']);
 assert.deepEqual(h.writes.map(x=>x.path),['basecampIntelligenceAlphaUsage/awareness-review']);
 const missing=makeHarness();
 await assert.rejects(missing.exports.basecampIntelligenceMealEstimate({auth,data:{description:'chicken rice bowl from Chipotle',consent:'meal-estimate-v1'}}),{code:'failed-precondition'});
 assert.equal(missing.reads.length,0);assert.equal(missing.writes.length,0);
});
test('v2 incomplete-order estimates are consented, and new restaurant previews remain compatible with old clients',async()=>{
 const h=makeHarness(),day=h.day,p=h.docs.get(h.plannerPath).data;p.mealEntries={};p.mealLibrary={};
 const command={type:'log_described_meal',name:'single shackburger and fries from shake shack',mealType:'Dinner',date:day,today:day,nutrition:null,saveToLibrary:false,keepPlanned:false};
 await assert.rejects(h.preview({command,menuReferenceVersion:3}),{code:'invalid-argument'});
 await assert.rejects(h.preview({command,menuReferenceVersion:2,uid:'other'}),{code:'invalid-argument'});
 const legacy=await h.preview({command});assert.equal(legacy.summary.mealResolution.reference,undefined);
 const current=await h.preview({command,menuReferenceVersion:2});assert.equal(current.summary.mealResolution.reference.reference.catalog,'shake-shack');assert.equal(current.summary.title,'Single Shackburger and Fries from Shake Shack');
 assert.deepEqual(h.docs.get(h.plannerPath).data.mealEntries,{});
 const missing=makeHarness();await assert.rejects(missing.exports.basecampIntelligenceMealEstimate({auth,data:{description:'Chipotle chicken rice bowl',consent:'meal-estimate-v2'}}),{code:'unavailable'});
 // The mocked provider secret fails only after quota reservation; no planner data is read.
 assert.equal(missing.reads.some(r=>JSON.stringify(r).includes('/planner/')),false);
});

test('intent callable requires consent and reserves only global provider quota; never accesses planner',async()=>{
 const h=makeHarness(),message='record dinner: burrito',data={message,today:h.day,consent:'intent-route-v1'};
 await assert.rejects(h.exports.basecampIntelligenceInterpretIntent({auth,data:{...data,consent:'no'}}),{code:'failed-precondition'});
 assert.equal(h.reads.length,0);assert.equal(h.writes.length,0);
 // Mock secret refuses access; accepted request must reserve quota before any provider use.
 await assert.rejects(h.exports.basecampIntelligenceInterpretIntent({auth,data}),{code:'unavailable'});
 assert.deepEqual(h.reads.map(x=>x.path),['basecampIntelligenceAlphaUsage/global']);
 assert.deepEqual(h.writes.map(x=>x.path),['basecampIntelligenceAlphaUsage/global']);
});

test('workout set preview and confirm use native exercise array and never change unrelated records',async()=>{
 const h=makeHarness(),planner=h.docs.get(h.plannerPath).data;
 planner.workoutLogs[h.day]={title:'Workout',importSource:'manual',exercises:[{name:'Bench press',id:'bench',sets:3,block:'Lift'}],sets:{bench:[{done:true,weight:100,actualReps:10}],other:[{done:true}]}};
 const c={type:'log_workout_set',exercise:'Bench press',setNumber:2,actuals:{weight:{value:135,unit:'lb'},reps:10},date:h.day,today:h.day};
 const before=structuredClone(planner),r=await h.preview({command:c});
 assert.deepEqual(h.reads.find(x=>x.mask).mask,['data.workoutLogs','data.workoutRemovedDates']);assert.deepEqual(h.docs.get(h.plannerPath).data,before);
 await h.confirm({command:c,reviewId:r.reviewId,confirm:true});
 assert.deepEqual(h.writes.filter(x=>x.path===h.plannerPath),[{path:h.plannerPath,kind:'update',field:['data','workoutLogs',h.day,'sets','bench']}]);
 const after=h.docs.get(h.plannerPath).data;
 assert.deepEqual(after.workoutLogs[h.day].sets.bench[1],{done:true,weight:135,weightUnit:'lb',actualReps:10});assert.deepEqual(after.workoutLogs[h.day].sets.other,before.workoutLogs[h.day].sets.other);assert.deepEqual(after.mealEntries,before.mealEntries);
});

test('confirmed swap, finish, and reopen update native Train fields and preserve unrelated data',async()=>{
 const h=makeHarness(),p=h.docs.get(h.plannerPath).data;
 p.workoutLogs[h.day]={title:'Workout',importSource:'manual',notes:'Keep',exercises:[{name:'Bench press',id:'bench',sets:3,block:'Lift',reps:'10',rest:'60s',superset:'A'}],sets:{bench:[null],other:[{done:true}]}};
 const swap={type:'swap_exercise',exercise:'Bench press',replacement:'Chest press',date:h.day,today:h.day};
 const r=await h.preview({command:swap});assert.equal(h.docs.get(h.plannerPath).data.workoutLogs[h.day].exercises[0].name,'Bench press');
 await h.confirm({command:swap,reviewId:r.reviewId,confirm:true});
 let log=h.docs.get(h.plannerPath).data.workoutLogs[h.day];assert.equal(log.exercises[0].name,'Chest press');assert.equal(log.exercises[0].id,r.reviewId);assert.equal(log.exercises[0].superset,'Superset A');assert.equal(log.sets.bench,undefined);assert.deepEqual(log.sets.other,[{done:true}]);
 const finish={type:'finish_workout',date:h.day,today:h.day},f=await h.preview({command:finish});await h.confirm({command:finish,reviewId:f.reviewId,confirm:true});
 log=h.docs.get(h.plannerPath).data.workoutLogs[h.day];assert.equal(log.status,'finished');assert.ok(Number.isFinite(Date.parse(log.finishedAt)));assert.equal(log.notes,'Keep');assert.deepEqual(log.sets.other,[{done:true}]);
 const reopen={type:'reopen_workout',date:h.day,today:h.day},rr=await h.preview({command:reopen});await h.confirm({command:reopen,reviewId:rr.reviewId,confirm:true});
 log=h.docs.get(h.plannerPath).data.workoutLogs[h.day];assert.equal(log.status,undefined);assert.equal(log.finishedAt,undefined);assert.equal(log.notes,'Keep');assert.equal(log.exercises[0].name,'Chest press');
});

test('confirmed add and prescription edit update native workout array only; recorded sets remain untouched',async()=>{
 const h=makeHarness(),p=h.docs.get(h.plannerPath).data;
 p.workoutLogs[h.day]={title:'Workout',importSource:'manual',exercises:[{name:'Bench press',id:'bench',sets:3,block:'Lift',reps:'10',rest:'60s'}],sets:{bench:[{done:true,weight:100,actualReps:10}]}};
 const add={type:'add_exercise',exercise:'Lateral raises',section:'Lift',completionMode:'sets',sets:3,target:'12 reps',rest:'60 sec',trackingType:'weight_reps',date:h.day,today:h.day};
 const before=structuredClone(p),r=await h.preview({command:add});assert.deepEqual(h.docs.get(h.plannerPath).data,before);
 await h.confirm({command:add,reviewId:r.reviewId,confirm:true});
 let log=h.docs.get(h.plannerPath).data.workoutLogs[h.day];assert.equal(log.exercises.at(-1).id,r.reviewId);assert.equal(log.exercises.at(-1).reps,'12 reps');assert.deepEqual(log.sets,before.workoutLogs[h.day].sets);
 const edit={type:'edit_exercise_prescription',exercise:'Bench press',changes:{sets:4,target:'8 reps'},date:h.day,today:h.day},r2=await h.preview({command:edit});await h.confirm({command:edit,reviewId:r2.reviewId,confirm:true});
 log=h.docs.get(h.plannerPath).data.workoutLogs[h.day];assert.equal(log.exercises[0].sets,4);assert.equal(log.exercises[0].reps,'8 reps');assert.deepEqual(log.sets,before.workoutLogs[h.day].sets);
 assert.ok(h.writes.filter(w=>w.path===h.plannerPath).every(w=>JSON.stringify(w.field)===JSON.stringify(['data','workoutLogs',h.day,'exercises'])));
});

test('workout generator requires consent, reserves global quota and never accesses planner',async()=>{
 const h=makeHarness(),data={message:'Plan 30-minute push workout',date:h.day,today:h.day,mode:'create',consent:'workout-plan-v1'};
 await assert.rejects(h.exports.basecampIntelligenceWorkoutPlan({auth,data:{...data,consent:'no'}}),{code:'failed-precondition'});
 assert.equal(h.reads.length,0);assert.equal(h.writes.length,0);
 await assert.rejects(h.exports.basecampIntelligenceWorkoutPlan({auth,data}),{code:'unavailable'});
 assert.deepEqual(h.reads.map(x=>x.path),['basecampIntelligenceAlphaUsage/global']);
 assert.deepEqual(h.writes.map(x=>x.path),['basecampIntelligenceAlphaUsage/global']);
});
test('full workout create/replace writes only the selected native workout date, unlogged',async()=>{
 const h=makeHarness(),p=h.docs.get(h.plannerPath).data;const c={type:'plan_workout',date:h.day,today:h.day,mode:'create',title:'Workout',exercises:[{name:'Bench press',block:'Lift',sets:3,reps:'10',rest:'60s',trackingType:'weight_reps',completionMode:'sets',superset:''}]};
 const before=structuredClone(p),r=await h.preview({command:c});assert.deepEqual(h.docs.get(h.plannerPath).data,before);
 assert.deepEqual(h.reads.find(x=>x.mask).mask,['data.workoutLogs','data.workoutRemovedDates','data.trainingRestDays']);
 await h.confirm({command:c,reviewId:r.reviewId,confirm:true});assert.deepEqual(h.writes.filter(x=>x.path===h.plannerPath),[{path:h.plannerPath,kind:'update',field:['data','workoutLogs',h.day]}]);
 let log=h.docs.get(h.plannerPath).data.workoutLogs[h.day];assert.equal(log.title,'Workout');assert.deepEqual(log.sets,{});assert.equal(log.exercises[0].id,r.reviewId+'-1');
 log.notes='Keep';const replace={...c,title:'Replacement',mode:'replace'},r2=await h.preview({command:replace});await h.confirm({command:replace,reviewId:r2.reviewId,confirm:true});
 log=h.docs.get(h.plannerPath).data.workoutLogs[h.day];assert.equal(log.title,'Replacement');assert.equal(log.notes,'Keep');assert.deepEqual(log.sets,{});assert.equal(h.docs.get(h.plannerPath).data.workoutLogs.preserve,true);
});

test('reviewed workout generation reads only approved fields, rejects changed context before quota or provider, and never writes planner',async()=>{
 const h=makeHarness(),p=h.docs.get(h.plannerPath).data,selection={date:h.day,today:h.day,mode:'create',scopes:['history']};
 p.workoutLogs[h.day]={title:'Push',status:'finished',notes:'not shared',exercises:[{id:'bench',name:'Bench',sets:1}],sets:{bench:[{done:true,actualReps:10,weight:100}]}};
 const contextCall=h.exports.basecampIntelligenceWorkoutPlanContext,generate=h.exports.basecampIntelligenceWorkoutPlan;
 await assert.rejects(contextCall({auth:null,data:{...selection,review:true}}),{code:'unauthenticated'});assert.equal(h.reads.length,0);
 const result=await contextCall({auth,data:{...selection,review:true}});assert.equal(result.mode,'workout-context-review');assert.deepEqual(h.reads.find(x=>x.mask).mask,['data.workoutLogs','data.workoutRemovedDates']);assert.ok(!JSON.stringify(result).includes('not shared'));
 const data={...selection,message:'Plan my next workout',consent:'workout-plan-context-v1',digest:result.digest};
 p.workoutLogs[h.day].sets.bench[0].weight=120;
 await assert.rejects(generate({auth,data}),{code:'failed-precondition',message:'Your workout context changed after review. Review the updated records before generating.'});
 assert.equal(h.writes.filter(x=>x.path==='basecampIntelligenceAlphaUsage/global').length,0);
 const updated=await contextCall({auth,data:{...selection,review:true}});
 await assert.rejects(generate({auth,data:{...data,digest:updated.digest}}),{code:'unavailable'}); // mock provider secret throws, after global quota
 assert.equal(h.writes.filter(x=>x.path==='basecampIntelligenceAlphaUsage/global').length,1);
 assert.equal(h.writes.filter(x=>x.path===h.plannerPath).length,0);
});
test('meal plan provider reserves shared quota, never reads planner, and daily recipe save preserves existing records',async()=>{
 const h=makeHarness(),data={message:'Plan meals',date:h.day,today:h.day,mealTypes:['Breakfast','Lunch'],consent:'daily-meal-plan-v1'};
 await assert.rejects(h.exports.basecampIntelligenceMealPlan({auth,data:{...data,consent:'no'}}),{code:'failed-precondition'});assert.equal(h.reads.length,0);
 await assert.rejects(h.exports.basecampIntelligenceMealPlan({auth,data}),{code:'unavailable'});assert.deepEqual(h.reads.map(x=>x.path),['basecampIntelligenceAlphaUsage/global']);
 const p=h.docs.get(h.plannerPath).data,preserved={name:'Lunch already eaten',status:'eaten',notes:'keep'};p.mealEntries[h.day+'|1']=preserved;p.prepMealChecks={[h.day+'|1']:'keep'};
 const recipe={servings:1,portion:1,ingredients:[{name:'Oats',quantity:1,unit:'cup',category:'Bread & grains'}],instructions:'Cook oats.'};
 const command={type:'plan_meals',date:h.day,today:h.day,meals:['Breakfast','Lunch'].map(mealType=>({mealType,name:'New '+mealType,recipe}))};
 const r=await h.preview({command});assert.deepEqual(h.reads.find(x=>x.mask).mask,['data.mealEntries']);assert.deepEqual(r.summary.meals.map(x=>x.kind),['add','keep']);
 await h.confirm({command,reviewId:r.reviewId,confirm:true});
 const current=h.docs.get(h.plannerPath).data;assert.deepEqual(current.mealEntries[h.day+'|1'],preserved);assert.equal(current.prepMealChecks[h.day+'|1'],'keep');
 const saved=Object.values(current.mealEntries).find(x=>x?.mealType==='Breakfast');assert.equal(saved.status,'planned');assert.deepEqual(saved.recipe,recipe);
 assert.equal(h.writes.filter(x=>x.path===h.plannerPath).length,1);assert.equal((await h.confirm({command,reviewId:r.reviewId,confirm:true})).replayed,true);
});
test('meal context preview shares only approved owner fields; changed context rejects generation before global quota or any planner writes',async()=>{
 const h=makeHarness(),p=h.docs.get(h.plannerPath).data,selection={date:h.day,today:h.day,mealTypes:['Breakfast','Dinner'],scopes:['library']};
 p.mealLibrary={meal:{name:'Oatmeal',mealType:'Breakfast',calories:400,notes:'private note'}};
 const contextCall=h.exports.basecampIntelligenceMealPlanContext,generate=h.exports.basecampIntelligenceMealPlan;
 await assert.rejects(contextCall({auth:null,data:{...selection,review:true}}),{code:'unauthenticated'});assert.equal(h.reads.length,0);
 const r=await contextCall({auth,data:{...selection,review:true}});assert.equal(r.mode,'meal-context-review');assert.deepEqual(h.reads.find(x=>x.mask).mask,['data.mealLibrary']);assert.ok(!JSON.stringify(r).includes('private note'));assert.ok(!JSON.stringify(r).includes('400'));
 const data={...selection,message:'Plan meals based on saved foods',consent:'daily-meal-context-v1',digest:r.digest};
 p.mealLibrary.meal.name='Yogurt';await assert.rejects(generate({auth,data}),{code:'failed-precondition',message:'Your meal context changed after review. Review the updated records before generating.'});
 assert.equal(h.writes.filter(x=>x.path==='basecampIntelligenceAlphaUsage/global').length,0);
 const updated=await contextCall({auth,data:{...selection,review:true}});
 await assert.rejects(generate({auth,data:{...data,digest:updated.digest}}),{code:'unavailable'});
 assert.equal(h.writes.filter(x=>x.path==='basecampIntelligenceAlphaUsage/global').length,1);
 assert.equal(h.writes.filter(x=>x.path===h.plannerPath).length,0);
});
test('confirmed saved-meal substitution reads own meal library and prep marks, updates only the reviewed native slot',async()=>{
 const h=makeHarness(),p=h.docs.get(h.plannerPath).data,slot=h.day+'|3';
 p.mealEntries[slot]={name:'Original dinner',status:'planned',calories:123};p.mealLibrary={saved:{name:'Saved dinner',calories:600,protein:40,macroSource:'label',notes:'Saved notes',recipe:{servings:2,portion:1,ingredients:[{name:'Rice',quantity:2,unit:'cup',category:'Bread & grains'}],instructions:'Cook rice.'}}};
 p.mealOrder={[h.day]:['3']};p.prepMealChecks={};
 const command={type:'replace_planned_meals',date:h.day,today:h.day,meals:[{mealType:'Dinner',savedMeal:'Saved dinner'}]};
 const r=await h.preview({command});assert.equal(h.docs.get(h.plannerPath).data.mealEntries[slot].name,'Original dinner');assert.deepEqual(h.reads.find(x=>x.mask).mask,['data.mealEntries','data.mealLibrary','data.prepMealChecks']);assert.equal(r.summary.meals[0].previous,'Original dinner');
 await h.confirm({command,reviewId:r.reviewId,confirm:true});
 const updated=h.docs.get(h.plannerPath).data;assert.equal(updated.mealEntries[slot].name,'Saved dinner');assert.equal(updated.mealEntries[slot].calories,600);assert.deepEqual(updated.mealEntries[slot].recipe,p.mealLibrary.saved.recipe);assert.deepEqual(updated.mealLibrary,p.mealLibrary);assert.deepEqual(updated.mealOrder,p.mealOrder);assert.equal(h.writes.filter(x=>x.path===h.plannerPath).length,1);
});

test('recipe groceries use narrow owner reads, atomically append only reviewed ingredients, and never call OpenAI',async()=>{
 const h=makeHarness(),p=h.docs.get(h.plannerPath).data;
 p.mealEntries[h.day+'|3']={name:'Dinner',mealType:'Dinner',status:'planned',recipe:{servings:2,portion:1,ingredients:[{name:'Rice',quantity:200,unit:'g',category:'Bread & grains'},{name:'Milk',quantity:2,unit:'cup',category:'Dairy & eggs'}],instructions:'Cook.'}};
 const command={type:'plan_groceries',start:h.day,end:h.day,today:h.day,exclude:[]},before=structuredClone(h.docs.get(h.plannerPath)),r=await h.preview({command});
 assert.deepEqual(h.reads.find(x=>x.mask).mask,['data.mealEntries','data.prepMealChecks','data.groceries']);
 assert.deepEqual(h.docs.get(h.plannerPath),before);
 assert.equal(r.summary.groceryRows.find(x=>x.name==='Rice').qty,'100 g');assert.equal(r.summary.groceryRows.find(x=>x.name==='Milk').kind,'keep');
 const payload={command,reviewId:r.reviewId,confirm:true};
 h.db.failCommit=true;await assert.rejects(h.confirm(payload),{code:'unavailable'});assert.deepEqual(h.docs.get(h.plannerPath),before);
 assert.equal((await h.confirm(payload)).replayed,false);assert.equal((await h.confirm(payload)).replayed,true);
 const current=h.docs.get(h.plannerPath).data;
 assert.deepEqual(current.mealEntries,before.data.mealEntries);assert.deepEqual(current.groceries.slice(0,1),before.data.groceries);assert.equal(current.groceries.at(-1).name,'Rice');
 assert.deepEqual(h.writes.filter(w=>w.path===h.plannerPath).map(w=>w.field),[['data','groceries']]);
 const r2=await h.preview({command});assert.ok(r2.summary.groceryRows.every(x=>x.kind==='keep'));await assert.rejects(h.confirm({command,reviewId:r2.reviewId,confirm:true}),{code:'failed-precondition'});
 assert.deepEqual(h.calls.slice(-2).map(o=>o.secrets),[[],[]]);
});

test('weekly meal reviews commit all selected dates atomically and feed the recipe grocery action',async()=>{
 const h=makeHarness(),p=h.docs.get(h.plannerPath).data;
 const next=new Date(Date.parse(h.day)+86400000).toISOString().slice(0,10);
 const recipe={servings:2,portion:1,ingredients:[{name:'Rice',quantity:300,unit:'g',category:'Bread & grains'}],instructions:'Cook.'};
 const command={type:'plan_weekly_meals',date:h.day,end:next,today:h.day,mode:'fill',days:[h.day,next].map(date=>({date,meals:[{mealType:'Dinner',name:'Dinner',recipe}]}))};
 const before=structuredClone(h.docs.get(h.plannerPath)),r=await h.preview({command});
 assert.equal(r.summary.days.length,2);assert.deepEqual(h.reads.find(x=>x.mask).mask,['data.mealEntries']);assert.deepEqual(h.docs.get(h.plannerPath),before);
 const confirmation={command,reviewId:r.reviewId,confirm:true};
 h.db.failCommit=true;await assert.rejects(h.confirm(confirmation),{code:'unavailable'});assert.deepEqual(h.docs.get(h.plannerPath),before);
 await h.confirm(confirmation);assert.equal((await h.confirm(confirmation)).replayed,true);
 const after=h.docs.get(h.plannerPath).data;
 assert.equal(Object.keys(after.mealEntries).filter(k=>k.includes('|extra-')).length,2);assert.deepEqual(after.workoutLogs,before.data.workoutLogs);
 const groceries={type:'plan_groceries',start:h.day,end:next,today:h.day,exclude:[]},g=await h.preview({command:groceries});
 assert.equal(g.summary.groceryRows.find(r=>r.name==='Rice').qty,'300 g');assert.equal(g.summary.coverage.recipes,2);
 await h.confirm({command:groceries,reviewId:g.reviewId,confirm:true});
 assert.equal(h.docs.get(h.plannerPath).data.groceries.at(-1).qty,'300 g');
});

test('general chat callable authorizes before any read and reserves only the shared model quota, not planner records',async()=>{
 const h=makeHarness(),call=h.exports.basecampIntelligenceChat,payload={consent:'general-chat-v1',messages:[{role:'user',text:'Explain the difference between dumbbells and barbells.'}]};
 assert.ok(call);
 await assert.rejects(call({auth:null,data:payload}),{code:'unauthenticated'});
 await assert.rejects(call({auth,data:{...payload,scopes:['fitness']}}),{code:'failed-precondition'});
 assert.equal(h.reads.length,0);assert.equal(h.writes.length,0);
 // Mock provider is unavailable; the callable must still never touch the planner.
 await assert.rejects(call({auth,data:payload}),{code:'unavailable'});
 assert.deepEqual(h.reads.map(r=>r.path),['basecampIntelligenceAlphaUsage/global']);
 assert.ok(h.writes.every(w=>w.path==='basecampIntelligenceAlphaUsage/global'));
});

test('conversation handoff callable rejects unconsented or non-action messages and reads only the shared quota',async()=>{
 const h=makeHarness(),call=h.exports.basecampIntelligenceHandoff,payload={consent:'conversation-handoff-v1',today:h.day,lane:'general',anchorDate:null,messages:[{role:'user',text:'Should I switch Bench press to dumbbell bench press?'},{role:'assistant',text:'Dumbbells are a reasonable option.'},{role:'user',text:"Let's make that change"}]};
 await assert.rejects(call({auth:null,data:payload}),{code:'unauthenticated'});
 await assert.rejects(call({auth,data:{...payload,messages:[...payload.messages.slice(0,2),{role:'user',text:'Sounds good'}]}}),{code:'invalid-argument'});
 assert.equal(h.reads.length,0);assert.equal(h.writes.length,0);
 await assert.rejects(call({auth,data:payload}),{code:'unavailable'});
 assert.deepEqual(h.reads.map(r=>r.path),['basecampIntelligenceAlphaUsage/global']);
 assert.ok(h.writes.every(w=>w.path==='basecampIntelligenceAlphaUsage/global'));
});

test('receipt chat and draft revision validate before touching anything and only reserve shared quota',async()=>{
 const h=makeHarness(),cases=[
  [h.exports.basecampIntelligenceContinueChat,{consent:'receipt-chat-v1',receipt:'Planned workout: Push',messages:[{role:'user',text:'Why this plan?'}]}],
  [h.exports.basecampIntelligenceRefinePlan,{consent:'refine-plan-v1',message:'Use dumbbells instead',originalRequest:'Plan a push workout',draft:{type:'plan_workout',today:h.day,date:h.day,mode:'create',title:'Push',exercises:[{name:'Bench press',block:'Lift',sets:3,reps:'10 reps',rest:'60 sec',trackingType:'weight_reps',completionMode:'sets',superset:''}]}}]
 ];
 for(const [call,payload] of cases){
  await assert.rejects(call({auth:null,data:payload}),{code:'unauthenticated'});
  await assert.rejects(call({auth,data:{...payload,planner:{}}}),{code:'failed-precondition'});
 }
 assert.equal(h.reads.length,0);assert.equal(h.writes.length,0);
 for(const [call,payload] of cases)await assert.rejects(call({auth,data:payload}),{code:'unavailable'});
 assert.deepEqual(h.reads.map(r=>r.path),['basecampIntelligenceAlphaUsage/global','basecampIntelligenceAlphaUsage/global']);
 assert.ok(h.writes.every(w=>w.path==='basecampIntelligenceAlphaUsage/global'));
});

test('preferences are validated before quota, remain optional and cannot grant additional record access or write rights',async()=>{
 const h=makeHarness(),chat=h.exports.basecampIntelligenceChat,plan=h.exports.basecampIntelligenceWorkoutPlan;
 const messages=[{role:'user',text:'Explain supersets'}],pref={consent:'preferences-v1',items:[{category:'fitness',text:'Prefer supersets'}]},chatPayload={consent:'general-chat-v1',messages,preferences:pref};
 const planPayload={consent:'workout-plan-v1',message:'Plan a push workout',date:h.day,today:h.day,mode:'create',preferences:pref};
 await assert.rejects(chat({auth:null,data:chatPayload}),{code:'unauthenticated'});
 await assert.rejects(chat({auth,data:{...chatPayload,preferences:{...pref,consent:'wrong'}}}),{code:'failed-precondition'});
 await assert.rejects(plan({auth,data:{...planPayload,preferences:{...pref,items:[{category:'nutrition',text:'Quick dinners'}]}}}),{code:'invalid-argument'});
 await assert.rejects(h.exports.basecampIntelligenceActionPreview({auth,data:{command:{type:'add_grocery',name:'Eggs'},preferences:pref}}),{code:'invalid-argument'});
 assert.equal(h.reads.length,0);assert.equal(h.writes.length,0);
 await assert.rejects(chat({auth,data:chatPayload}),{code:'unavailable'});
 await assert.rejects(plan({auth,data:planPayload}),{code:'unavailable'});
 assert.deepEqual(h.reads.map(r=>r.path),['basecampIntelligenceAlphaUsage/global','basecampIntelligenceAlphaUsage/global']);
 assert.ok(h.writes.every(w=>w.path==='basecampIntelligenceAlphaUsage/global'));
});

test('private beta callables isolate planner records and action receipts; revocation fails closed',async()=>{
 const h=makeHarness(),first={uid:'one',token:{email:'one@example.invalid',email_verified:true,firebase:{sign_in_provider:'google.com'}}},second={uid:'two',token:{email:'two@example.invalid',email_verified:true,firebase:{sign_in_provider:'google.com'}}};
 const open=h.exports.basecampBetaOpen,preview=h.exports.basecampIntelligenceActionPreview,confirm=h.exports.basecampIntelligenceActionConfirm;
 const command={type:'add_grocery',name:'Beta sample'};
 await assert.rejects(preview({auth:first,data:{command}}),{code:'permission-denied'});
 assert.equal((await open({auth:first,data:{acknowledged:true}})).created,true);
 assert.equal((await open({auth:second,data:{acknowledged:true}})).created,true);
 const reviewed=await preview({auth:first,data:{command}});
 await assert.rejects(confirm({auth:second,data:{reviewId:reviewed.reviewId,command,confirm:true}}),{code:'failed-precondition'});
 await confirm({auth:first,data:{reviewId:reviewed.reviewId,command,confirm:true}});
 assert.equal(h.docs.get('users/one/planner/main').data.groceries[0].name,'Beta sample');
 assert.deepEqual(h.docs.get('users/two/planner/main').data.groceries,[]);
 assert.equal(h.docs.get(h.plannerPath).data.groceries[0].name,'Milk');
 assert.ok(h.docs.has('basecampIntelligenceAlphaUsage/beta-action-usage-one'));
 assert.ok(h.docs.has('basecampIntelligenceAlphaUsage/beta-action-usage-two'));
 const combined={type:'batch_actions',commands:[{type:'add_grocery',name:'Beta eggs'},{type:'add_task',title:'Beta task',date:h.day}]};
 const reviewedBatch=await preview({auth:first,data:{command:combined}});
 await assert.rejects(confirm({auth:second,data:{reviewId:reviewedBatch.reviewId,command:combined,confirm:true}}),{code:'failed-precondition'});
 await confirm({auth:first,data:{reviewId:reviewedBatch.reviewId,command:combined,confirm:true}});
 assert.deepEqual(h.docs.get('users/one/planner/main').data.groceries.map(r=>r.name),['Beta sample','Beta eggs']);
 assert.equal(Object.values(h.docs.get('users/one/planner/main').data.todoItems)[0].title,'Beta task');
 assert.deepEqual(h.docs.get('users/two/planner/main').data.groceries,[]);assert.deepEqual(h.docs.get('users/two/planner/main').data.todoItems,{});
 h.docs.get('basecampBetaMembers/one').active=false;
 await assert.rejects(preview({auth:first,data:{command:combined}}),{code:'permission-denied'});
 await assert.rejects(preview({auth:first,data:{command}}),{code:'permission-denied'});
 await assert.rejects(open({auth:first,data:{acknowledged:true}}),{code:'permission-denied'});
});

test('range preview loads only the authenticated member planner and selected field masks; stale proof blocks provider',async()=>{
 const h=makeHarness(),start=h.day,end=new Date(Date.parse(start)+86400000).toISOString().slice(0,10);
 const member={uid:'one',token:{email:'one@example.invalid',email_verified:true,firebase:{sign_in_provider:'password'}}};
 const other={uid:'two',token:{email:'two@example.invalid',email_verified:true,firebase:{sign_in_provider:'google.com'}}};
 await h.exports.basecampBetaOpen({auth:member,data:{acknowledged:true}});await h.exports.basecampBetaOpen({auth:other,data:{acknowledged:true}});
 h.docs.get('users/one/planner/main').data.mealEntries={[end+'|0']:{name:'Personal oats',status:'planned'}};
 h.docs.get('users/two/planner/main').data.mealEntries={[end+'|0']:{name:'Other account dinner',status:'planned'}};
 const payload={scopes:['nutrition'],date:start,endDate:end,review:true};
 const result=await h.exports.basecampIntelligenceContextGroup({auth:member,data:payload});
 assert.equal(result.endDate,end);assert.match(JSON.stringify(result),/Personal oats/);assert.doesNotMatch(JSON.stringify(result),/Other account dinner/);
 const ref=h.reads.filter(r=>r.mask).at(-1);assert.equal(ref.path,'users/one/planner/main');assert.deepEqual(ref.mask,['data.mealEntries','data.mealOrder']);
 const cross={...payload,uid:'two'};await assert.rejects(h.exports.basecampIntelligenceContextGroup({auth:member,data:cross}),{code:'invalid-argument'});
 h.docs.get('users/one/planner/main').data.mealEntries[end+'|0'].name='Changed meal';
 await assert.rejects(h.exports.basecampIntelligenceContextual({auth:member,data:{scopes:payload.scopes,date:start,endDate:end,digests:{nutrition:result.contexts[0].digest},consent:'context-chat-v1',messages:[{role:'user',text:'What is planned?'}]}}),{code:'failed-precondition'});
 h.docs.get('basecampBetaMembers/one').active=false;
 await assert.rejects(h.exports.basecampIntelligenceContextGroup({auth:member,data:payload}),{code:'permission-denied'});
});



test('catalog preview reads only the verified invited UID and rejects stale/cross-query proofs before provider access',async()=>{
 const h=makeHarness(),owner=h.docs.get(h.plannerPath).data;owner.mealLibrary={a:{name:'Owner breakfast',calories:300}};owner.preferences={basecampPrivateProfile:{version:1,ageYears:31}};
 const friend={uid:'friend-uid',token:{email:'one@example.invalid',email_verified:true,firebase:{sign_in_provider:'password'}}},friendPath='users/friend-uid/planner/main';
 h.docs.set('basecampBetaMembers/'+friend.uid,{active:true});h.docs.set(friendPath,{data:{mealLibrary:{x:{name:'Friend lunch',calories:500}},preferences:{basecampPrivateProfile:{version:1,ageYears:25}}}});
 const request={scopes:['meal_library'],date:h.day,lookup:'Show my saved meals',review:true};
 const result=await h.exports.basecampIntelligenceContextGroup({auth:friend,data:request});
 assert.equal(result.contexts[0].context.rows[0].label,'Friend lunch');assert.doesNotMatch(JSON.stringify(result),/Owner breakfast|ageYears/);
 assert.ok(h.reads.some(r=>r.path===friendPath&&JSON.stringify(r.mask)===JSON.stringify(['data.mealLibrary'])));assert.ok(!h.reads.some(r=>r.path===h.plannerPath));
 await assert.rejects(h.exports.basecampIntelligenceContextGroup({auth:friend,data:{...request,uid:'owner'}}),{code:'invalid-argument'});
 await assert.rejects(h.exports.basecampIntelligenceContextGroup({auth:{...friend,token:{...friend.token,email_verified:false}},data:request}),{code:'permission-denied'});
 const {review,...selection}=request;const payload={...selection,digests:{meal_library:result.contexts[0].digest},consent:'context-chat-v1',messages:[{role:'user',text:request.lookup}]};
 h.docs.get(friendPath).data.mealLibrary.x.name='Changed lunch';
 await assert.rejects(h.exports.basecampIntelligenceContextual({auth:friend,data:payload}),{code:'failed-precondition'});
 assert.ok(!h.writes.some(r=>r.path===friendPath||r.path===h.plannerPath));
});


test('beta workout workflow uses only member fields, rejects another account, and rolls back on failed commit',async()=>{
 const h=makeHarness(),one={uid:'one',token:{email:'one@example.invalid',email_verified:true,firebase:{sign_in_provider:'password'}}},two={uid:'two',token:{email:'two@example.invalid',email_verified:true,firebase:{sign_in_provider:'google.com'}}};
 await h.exports.basecampBetaOpen({auth:one,data:{acknowledged:true}});await h.exports.basecampBetaOpen({auth:two,data:{acknowledged:true}});
 const path1='users/one/planner/main',path2='users/two/planner/main',day=h.day;
 const before=structuredClone(h.docs.get(path1)),other=structuredClone(h.docs.get(path2));
 const command={type:'workout_workflow',plan:{type:'plan_workout',date:day,today:day,title:'New training',mode:'create',exercises:[{name:'Mobility',block:'Warmup',sets:1,reps:'5 min',rest:'-',trackingType:'completion',completionMode:'single',superset:''}]},actions:[{type:'add_task',title:'Pack bag',date:day},{type:'add_grocery',name:'Eggs'}]};
 const preview=h.exports.basecampIntelligenceActionPreview,confirm=h.exports.basecampIntelligenceActionConfirm;
 const r=await preview({auth:one,data:{command}}),data={command,reviewId:r.reviewId,confirm:true};
 assert.equal(r.summary.exercises[0].title,'Mobility');assert.equal(r.summary.actions.length,2);assert.deepEqual(h.docs.get(path1),before);
 assert.deepEqual(h.reads.filter(r=>r.mask).at(-1),{path:path1,mask:['data.workoutLogs','data.workoutRemovedDates','data.trainingRestDays','data.todoItems','data.groceries']});
 await assert.rejects(confirm({auth:two,data}),{code:'failed-precondition'});assert.deepEqual(h.docs.get(path2),other);
 h.db.failCommit=true;await assert.rejects(confirm({auth:one,data}));assert.deepEqual(h.docs.get(path1),before);
 await confirm({auth:one,data});
 const saved=h.docs.get(path1).data;assert.equal(saved.workoutLogs[day].title,'New training');assert.equal(Object.values(saved.todoItems)[0].title,'Pack bag');assert.equal(saved.groceries[0].name,'Eggs');assert.deepEqual(h.docs.get(path2),other);assert.equal(h.docs.get(h.plannerPath).data.groceries[0].name,'Milk');
 assert.equal((await confirm({auth:one,data})).replayed,true);
});
