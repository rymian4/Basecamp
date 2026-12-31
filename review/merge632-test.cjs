// Run with node review/merge632-test.cjs, or node merge632-test.cjs in the assembly workspace.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const local=fs.existsSync(path.join(__dirname,'merge632.js'));
const load=(name,file,version='6.3.2')=>fs.readFileSync(local?path.join(__dirname,name):path.join(__dirname,'../releases',version,file),'utf8');
const moduleUrl=src=>'data:text/javascript;base64,'+Buffer.from(src).toString('base64');
const mergeUrl=moduleUrl(load('merge632.js','alpha-merge.js'));
const codecUrl=moduleUrl(load('alpha-codec.js','alpha-codec.js','6.2.5'));
const sandboxUrl=moduleUrl(local&&!fs.existsSync(path.join(__dirname,'alpha-sandbox.js'))
 ?'export const confirmedCopy=s=>structuredClone(s.data().data),STORAGE_KEYS=[];'
 :load('alpha-sandbox.js','alpha-sandbox.js','6.2.5'));
const syncUrl=moduleUrl(load('sync632.js','alpha-sync.js')
 .replace("'./alpha-merge.js'","'"+mergeUrl+"'")
 .replace("'../6.2.5/alpha-codec.js'","'"+codecUrl+"'")
 .replace("'../6.2.5/alpha-sandbox.js'","'"+sandboxUrl+"'"));
(async()=>{
 const {mergePlanner}=await import(mergeUrl);
 const {validateEdit,proposedPlanner,syncPlanner,draftText,recoverDraft}=await import(syncUrl);
 const planner=preferences=>({menu:{},groceries:[],progress:[],workoutTemplates:{},...(preferences?{preferences}:{})});
 const conflict=fn=>assert.throws(fn,{code:'conflict'});
 for(const key of ['drinksById','mealHabitLinks','mealHabitUndo','skippedMealsByKey']){
  const row=data=>planner({[key]:data});
  const a={value:1},b={value:2},c={value:3};
  for(const empty of [planner(),planner({theme:'slate'}),row({})]){
   const r=structuredClone(empty),d=structuredClone(empty);
   r.preferences={...r.preferences,[key]:{a}};
   d.preferences={...d.preferences,[key]:{b}};
   assert.deepEqual(mergePlanner(r,empty,d).preferences[key],{a,b});
  }
  assert.deepEqual(mergePlanner(row({a:b,b}),row({a,b}),row({a,b:c})),row({a:b,b:c}));
  assert.deepEqual(mergePlanner(row({a}),row({a,b}),row({a:c,b})),row({a:c}));
  assert.deepEqual(mergePlanner(row({}),row({a}),row({})),row({}));
  assert.deepEqual(mergePlanner(row({a:b}),row({a}),row({a:b})),row({a:b}));
  conflict(()=>mergePlanner(row({a:b}),row({a}),row({a:c})));
  conflict(()=>mergePlanner(row({a:b}),row({}),row({a:c})));
  conflict(()=>mergePlanner(row({a:b}),row({a}),row({})));
  conflict(()=>mergePlanner(row({}),row({a}),row({a:b})));
  conflict(()=>mergePlanner(row({a:b}),row({a}),planner({})));
  conflict(()=>mergePlanner(row([a]),row({}),row({a})));
  conflict(()=>mergePlanner(row({a:{x:2,y:1}}),row({a:{x:1,y:1}}),row({a:{x:1,y:2}})));
 }
 // Unrelated preferences retain their original atomic conflict semantics.
 conflict(()=>mergePlanner(planner({measurements:{x:1}}),planner({measurements:{}}),planner({measurements:{y:1}})));
 conflict(()=>mergePlanner(planner({theme:'slate'}),planner({theme:'clay'}),planner({theme:'forest'})));
 const base=planner({theme:'slate',drinksById:{a:{date:'2026-12-31',ml:250}},mealHabitLinks:{}});
 const remote=structuredClone(base),edited=structuredClone(base);
 remote.preferences.theme='forest';
 remote.preferences.drinksById.b={date:'2026-12-31',ml:180};
 remote.preferences.mealHabitLinks.dinner={habitId:'h2'};
 remote.dailyCheckins={'2026-12-31':{mood:'Good'}};
 edited.preferences.drinksById.c={date:'2026-12-31',ml:360};
 edited.preferences.mealHabitLinks.lunch={habitId:'h1'};
 const desired=proposedPlanner(base,base,edited);
 assert.deepEqual(validateEdit(base,desired),['preferences']);
 assert.throws(()=>validateEdit(base,{...base,drinksById:{}}),{code:'planner-invalid'});
 assert.throws(()=>validateEdit(base,{...base,preferences:{drinksById:{c:{ml:Infinity}}}}),{code:'planner-invalid'});
 const expected=structuredClone(remote);
 expected.preferences.drinksById.c=edited.preferences.drinksById.c;
 expected.preferences.mealHabitLinks.lunch=edited.preferences.mealHabitLinks.lunch;
 const text=draftText('owner',base,desired);
 assert.deepEqual(recoverDraft(text,'owner',remote).desired,expected);
 assert.throws(()=>recoverDraft(text,'other',remote),{code:'planner-invalid'});
 let writes=[];
 const transaction=data=>syncPlanner({db:{},ref:{},current:()=>true,base,desired,serverTimestamp:()=>123,
  runTransaction:(_,run)=>run({
   get:async()=>({exists:()=>true,metadata:{fromCache:false,hasPendingWrites:false},data:()=>({data})}),
   update:(_,patch)=>writes.push(patch)
  })});
 const result=await transaction(remote);
 assert.deepEqual(result.planner,expected);
 assert.deepEqual(result.written,['preferences']);
 assert.deepEqual(writes,[{'data.preferences':expected.preferences,updatedAt:123}]);
 const racing=structuredClone(remote);racing.preferences.drinksById.c={ml:120};
 await assert.rejects(transaction(racing),{code:'conflict'});
 assert.equal(writes.length,1);
 assert.equal(recoverDraft(text,'owner',racing).conflict,true);
 assert.ok(!Object.hasOwn(remote.preferences.drinksById,'c'));
 console.log('Per-id drink and meal habit merges passed, including conflicts, draft recovery and transactional write masks.');
})().catch(error=>{console.error(error.message);process.exitCode=1});
