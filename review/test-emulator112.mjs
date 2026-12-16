// Optional integration test. Install firebase@11.10.0 in a disposable
// directory and run this file there using "firebase emulators:exec --only
// firestore --project demo-basecamp". Only loopback and demo data are used.
import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
import {randomUUID} from 'node:crypto';
import {readPlanner, syncPlanner} from '../alpha-sync.js';

const address = process.env.FIRESTORE_EMULATOR_HOST;
test('Alpha 11.2 against the Firestore emulator', {
  skip: !address && 'Set FIRESTORE_EMULATOR_HOST to run the local integration test',
  timeout: 45_000
}, async t => {
  const match = /^127\.0\.0\.1:(\d+)$/.exec(address);
  assert.ok(match && +match[1]>0 && +match[1]<=65535, 'Only an IPv4 loopback emulator is allowed');
  const load = createRequire(process.cwd() + '/package.json');
  const {initializeApp,deleteApp} = load('firebase/app');
  const {doc, getFirestore, setDoc, getDocFromServer, updateDoc, Timestamp, connectFirestoreEmulator,
         runTransaction, serverTimestamp, terminate} = load('firebase/firestore');
  const app = initializeApp({projectId:'demo-basecamp'}, 'test-' + randomUUID());
  const db = getFirestore(app);
  connectFirestoreEmulator(db, '127.0.0.1', Number(match[1]));
  t.after(async () => {await terminate(db); await deleteApp(app)});
  const makeRef = () => doc(db,'users','synthetic-'+randomUUID(),'planner','main');
  const ref = makeRef();
  const serverValue = Timestamp.fromMillis(123456789);
  const record = {
    menu:{}, groceries:[{id:'e',name:'Eggs',checked:false}],
    healthSnapshot:{source:'test',observedAt:serverValue},
    mealEntries:{'2026-12-15|0':{name:'Oats',status:'planned'}},
    extra:{untouched:true}
  };
  await setDoc(ref,{data:record,serverValue,updatedAt:serverTimestamp()});
  const read = async () => readPlanner(await getDocFromServer(ref));
  const fetchRaw = async () => (await getDocFromServer(ref)).data();
  const sync = (base,desired,options={}) => syncPlanner({db,ref,runTransaction,serverTimestamp,current:()=>true,base,desired,...options});

  await t.test('round-trips weekly templates and merges an independent edit',async () => {
    const base = await read();
    const template = {id:'t',name:'Upper body',exercises:[]};
    const desired = {...base,
      trainingPrograms:{p:{id:'p',weeks:[[{kind:'workout',templateId:'t'},null,{kind:'rest'},null,null,null,null]]}},
      mealWeekPlans:{m:{id:'m',days:[[],[],[{name:'Rice'}],[],[],[],[]]}},
      alphaStorage:{'basecamp-v6-fitness-library-v1':JSON.stringify([template])},
      groceries:base.groceries.map(g=>({...g,checked:true}))
    };
    await updateDoc(ref,{'data.groceries':[...base.groceries,{id:'a',name:'Apples'}],'data.extra.flag':true});
    const {planner,written} = await sync(base,desired);
    assert.deepEqual(written.sort(),['alphaStorage','groceries','mealWeekPlans','trainingPrograms']);
    assert.deepEqual(planner,await read());
    assert.equal(planner.groceries[0].checked,true);
    assert.equal(planner.groceries[1].name,'Apples');
    assert.deepEqual(planner.extra,{flag:true,untouched:true});
    assert.deepEqual(planner.trainingPrograms,desired.trainingPrograms);
    assert.deepEqual(planner.mealWeekPlans,desired.mealWeekPlans);
    const raw = await fetchRaw();
    assert.ok(raw.serverValue.isEqual(serverValue));
    assert.ok(raw.data.healthSnapshot.observedAt.isEqual(serverValue));
    assert.ok(raw.updatedAt instanceof Timestamp);
    assert.deepEqual(raw.data.trainingPrograms.p.weeks[0].items,desired.trainingPrograms.p.weeks[0]);
    assert.deepEqual(raw.data.mealWeekPlans.m.days[0],{items:[]});
    assert.equal(raw.data.alphaStorage['basecamp-v6-fitness-library-v1'],JSON.stringify([template]));
    assert.deepEqual((await sync(base,desired)).written,[]);
    assert.deepEqual(await fetchRaw(),raw);
  });
  await t.test('two independent transactions on a shared baseline retain both edits',async () => {
    const base = await read();
    await Promise.all(['first','second'].map(id=>sync(base,{...base,todoItems:{[id]:{id,title:id,type:'task'}}})));
    assert.deepEqual(Object.keys((await read()).todoItems).sort(),['first','second']);
  });
  await t.test('a competing edit blocks all changes in the losing batch',async () => {
    const base = await read();
    const update = name => ({...base,mealEntries:{'2026-12-15|0':{name,status:'planned'}}});
    await sync(base,update('Blueberries'));
    const before = await fetchRaw();
    await assert.rejects(sync(base,{...update('Toast'),groceries:[]}),{code:'conflict'});
    assert.deepEqual(await fetchRaw(),before);
  });
  await t.test('stale accounts, missing planners and invalid changes cannot write',async () => {
    const base = await read(),desired = {...base,groceries:[]};
    const before = await fetchRaw();
    let calls=0;
    await assert.rejects(sync(base,desired,{current:()=>++calls<3}),{code:'stale'});
    const missing = makeRef();
    await assert.rejects(sync(base,desired,{ref:missing}),{code:'missing'});
    assert.equal((await getDocFromServer(missing)).exists(),false);
    await assert.rejects(sync(base,{...base,healthSnapshot:{}}),{code:'planner-invalid'});
    await assert.rejects(sync(base,{...base,mealLibrary:{m:{name:'X'.repeat(1_000_100)}}}),{code:'planner-size'});
    assert.deepEqual(await fetchRaw(),before);
  });
});
