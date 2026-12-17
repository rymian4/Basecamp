import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {planSetupChanges} from '../../setup-schema.mjs';
import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';
import {collection,doc,getDoc,getDocs,setDoc,updateDoc,deleteDoc,deleteField,serverTimestamp,Timestamp,runTransaction} from 'firebase/firestore';
const projectId='demo-basecamp-beta';
const OWNER='fixture-owner-uid',ONE='fixture-invite-one',TWO='fixture-invite-two',UNKNOWN='fixture-not-invited';
const claims={email:'user@example.invalid',email_verified:true,firebase:{sign_in_provider:'google.com'}};
const fresh=()=>({data:{menu:{},groceries:[],prep:[],progress:[],workoutTemplates:{},workoutLogs:{},workoutRemovedDates:{},trainingRestDays:{},mealEntries:{},mealLibrary:{},todoItems:{},todoCompletions:{},customLists:{},customListEntries:{},goals:{},dailyCheckins:{},bodyMeasurements:{},alphaStorage:{}},updatedAt:Timestamp.fromMillis(0)});
const ref=(db,uid,id='main')=>doc(db,'users',uid,'planner',id);
test('real Firestore rules: owner compatibility, independent invited accounts and default-deny boundary',async t=>{
 const env=await initializeTestEnvironment({projectId,firestore:{rules:readFileSync('firestore.rules','utf8')}});
 try {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async ctx=>{
   const db=ctx.firestore();
   for(const uid of [OWNER,ONE,TWO,UNKNOWN])await setDoc(ref(db,uid),fresh());
   for(const uid of [ONE,TWO])await setDoc(doc(db,'basecampBetaMembers',uid),{active:true,createdAt:Timestamp.now()});
   await setDoc(doc(db,'basecampIntelligenceAlphaUsage','global'),{fixture:true});
  });
  const db=uid=>env.authenticatedContext(uid,claims).firestore();
  const owner=db(OWNER),one=db(ONE),two=db(TWO),unknown=db(UNKNOWN),guest=env.unauthenticatedContext().firestore();
  await t.test('owner retains original own-planner access without membership',async()=>{
   await assertSucceeds(getDoc(ref(owner,OWNER)));
   await assertSucceeds(updateDoc(ref(owner,OWNER),{'data.ownerLegacyField':'preserved',updatedAt:serverTimestamp()}));
   await assertFails(getDoc(ref(owner,ONE)));
   await assertFails(updateDoc(ref(owner,ONE),{'data.groceries':[],updatedAt:serverTimestamp()}));
  });
  await t.test('two beta users can read and transactionally edit only their own main planner',async()=>{
   await assertSucceeds(getDoc(ref(one,ONE)));
   await assertSucceeds(getDoc(ref(two,TWO)));
   await assertSucceeds(runTransaction(one,async tx=>{
    await tx.get(ref(one,ONE));
    tx.update(ref(one,ONE),{'data.groceries':[{id:'a',name:'Sample'}],updatedAt:serverTimestamp()});
   }));
   await assertSucceeds(updateDoc(ref(two,TWO),{'data.todoItems.test':{title:'Isolated'},updatedAt:serverTimestamp()}));
   assert.equal((await getDoc(ref(one,ONE))).data().data.groceries.length,1);
   assert.equal((await getDoc(ref(two,TWO))).data().data.groceries.length,0);
   await assertFails(getDoc(ref(one,TWO)));
   await assertFails(getDoc(ref(two,ONE)));
   await assertFails(getDoc(ref(one,OWNER)));
   await assertFails(updateDoc(ref(one,TWO),{'data.groceries':[],updatedAt:serverTimestamp()}));
   await assertFails(updateDoc(ref(two,OWNER),{'data.groceries':[],updatedAt:serverTimestamp()}));
  });
  await t.test('valid multi-section app transaction saves atomically',async()=>{
   await assertSucceeds(runTransaction(one,async tx=>{
    await tx.get(ref(one,ONE));
    tx.update(ref(one,ONE),{
     'data.mealEntries':{'2026-12-16':{items:[]}},
     'data.mealOrder':{'2026-12-16':[]},
     'data.workoutLogs':{'2026-12-16':{exercises:[]}},
     'data.workoutRemovedDates':{},
     'data.trainingRestDays':{'2026-12-17':true},
     'data.todoCompletions':{'sample':true},
     'data.alphaStorage.basecamp-v6-nav-order':'["home"]',
     updatedAt:serverTimestamp()
    });
   }));
   const saved=await getDoc(ref(one,ONE));
   assert.equal(saved.data().data.trainingRestDays['2026-12-17'],true);
   assert.equal(saved.data().data.todoCompletions.sample,true);
  });
  await t.test('onboarding atomically applies selected native settings and starter habits only to the signed in planner',async()=>{
   const own=ref(two,TWO);
   await assertSucceeds(runTransaction(two,async tx=>{
    const snapshot=await tx.get(own);
    const result=planSetupChanges(snapshot.data().data,{units:'metric',focus:['fitness','nutrition','life'],sessions:'3',starters:['plan','walk'],location:'gym',nutritionNote:'Quick dinners'},'2026-12-16');
    const patch=Object.fromEntries(Object.entries(result.updates).map(([key,value])=>['data.'+key,value]));
    tx.update(own,{...patch,updatedAt:serverTimestamp()});
   }));
   const d=(await getDoc(own)).data().data;
   assert.equal(d.preferences.measurements.systems.mass,'metric');assert.equal(d.goals.weeklyWorkouts,3);
   assert.equal(d.todoItems['basecamp-setup-plan'].type,'habit');assert.ok(d.todoItems.test);
   assert.equal(d.preferences.basecampSetup.choices.nutritionNote,'Quick dinners');
   assert.ok(!((await getDoc(ref(one,ONE))).data().data.preferences?.basecampSetup));
   await assertFails(updateDoc(ref(one,TWO),{'data.preferences.basecampSetup':{},updatedAt:serverTimestamp()}));
  });
  await t.test('private personal profiles stay within their own account and can be cleared',async()=>{
   const own=ref(two,TWO),person={ageYears:31,heightCm:175.26,weightKg:77.11,gender:'man'};
   await assertSucceeds(runTransaction(two,async tx=>{
    const snap=await tx.get(own),plan=planSetupChanges(snap.data().data,{focus:['nutrition'],personal:person},'2026-12-16');
    tx.update(own,{'data.preferences':plan.updates.preferences,updatedAt:serverTimestamp()});
   }));
   const d=(await getDoc(own)).data().data;
   assert.deepEqual(d.preferences.basecampPrivateProfile,{version:1,...person});
   assert.ok(!d.preferences.basecampSetup.choices.personal);
   assert.ok(!(await getDoc(ref(one,ONE))).data().data.preferences?.basecampPrivateProfile);
   await assertFails(getDoc(ref(one,TWO)));
   await assertFails(updateDoc(ref(one,TWO),{'data.preferences.basecampPrivateProfile':{},updatedAt:serverTimestamp()}));
   const cleared=planSetupChanges(d,{focus:['nutrition'],personal:{}},'2026-12-16');
   await assertSucceeds(updateDoc(own,{'data.preferences':cleared.updates.preferences,updatedAt:serverTimestamp()}));
   assert.equal((await getDoc(own)).data().data.preferences.basecampPrivateProfile.weightKg,null);
  });
  await t.test('unknown and signed-out users denied, even if a planner exists',async()=>{
   for(const actor of [unknown,guest]){
    await assertFails(getDoc(ref(actor,UNKNOWN)));
    await assertFails(getDoc(ref(actor,ONE)));
    await assertFails(setDoc(ref(actor,'other'),fresh()));
    await assertFails(updateDoc(ref(actor,UNKNOWN),{updatedAt:serverTimestamp()}));
    await assertFails(getDocs(collection(actor,'users',ONE,'planner')));
   }
  });
  await t.test('verified Google or password sign-in and active membership are required',async()=>{
   const password=uid=>env.authenticatedContext(uid,{...claims,firebase:{sign_in_provider:'password'}}).firestore();
   const passOne=password(ONE);
   await assertSucceeds(getDoc(ref(passOne,ONE)));
   await assertSucceeds(updateDoc(ref(passOne,ONE),{'data.todoItems.password':{title:'Private'},updatedAt:serverTimestamp()}));
   await assertFails(getDoc(ref(passOne,TWO)));
   await assertFails(updateDoc(ref(passOne,TWO),{'data.groceries':[],updatedAt:serverTimestamp()}));
   await assertFails(getDoc(ref(password(UNKNOWN),UNKNOWN)));
   for(const provider of ['google.com','password']){
    const unverified=env.authenticatedContext(ONE,{...claims,email_verified:false,firebase:{sign_in_provider:provider}}).firestore();
    await assertFails(getDoc(ref(unverified,ONE)));
   }
   const otherProvider=env.authenticatedContext(ONE,{...claims,firebase:{sign_in_provider:'anonymous'}}).firestore();
   await assertFails(getDoc(ref(otherProvider,ONE)));
  });
  await t.test('no beta creation, deletion, alternate doc IDs, or collection lists',async()=>{
   await assertFails(setDoc(ref(one,ONE,'alternate'),fresh()));
   await assertFails(getDoc(ref(one,ONE,'alternate')));
   await assertFails(deleteDoc(ref(one,ONE)));
   await assertFails(getDocs(collection(one,'users',ONE,'planner')));
   await assertFails(getDocs(collection(one,'users')));
  });
  await t.test('no role escalation, grants, member introspection or quota/receipt access',async()=>{
   for(const path of ['basecampBetaMembers/'+ONE,'basecampBetaMembers/'+TWO,'basecampBetaMembers/'+UNKNOWN,'basecampIntelligenceAlphaUsage/global','basecampIntelligenceAlphaUsage/beta-global-'+ONE]){
    const target=doc(one,path);
    await assertFails(getDoc(target));
    await assertFails(setDoc(target,{active:true,role:'admin'}));
    await assertFails(deleteDoc(target));
   }
   await assertFails(setDoc(doc(one,'users',ONE),{role:'admin'}));
   await assertFails(updateDoc(ref(one,ONE),{'data.role':'admin',updatedAt:serverTimestamp()}));
  });
  await t.test('invalid updates denied, required fields and immutable fields protected',async()=>{
   for(const patch of [
    {'data.groceries':{},updatedAt:serverTimestamp()},
    {'data.groceries':deleteField(),updatedAt:serverTimestamp()},
    {'data.menu':{surprise:[]},updatedAt:serverTimestamp()},
    {'data.workoutTemplates':{x:{}},updatedAt:serverTimestamp()},
    {'data.preferences':1,updatedAt:serverTimestamp()},
    {'data.alphaStorage.unrecognized':'x',updatedAt:serverTimestamp()},
    {'data.alphaStorage.basecamp-v6-nav-order':'x'.repeat(2001),updatedAt:serverTimestamp()},
    {'data.groceries':Array.from({length:1001},(_,i)=>({id:String(i),name:'x'})),updatedAt:serverTimestamp()},
    {data:{},updatedAt:serverTimestamp()},
    {'data.groceries':[],updatedAt:Timestamp.fromMillis(0)},
    {ownerId:TWO,updatedAt:serverTimestamp()},
   ])await assertFails(updateDoc(ref(one,ONE),patch));
   await assertSucceeds(updateDoc(ref(one,ONE),{'data.alphaStorage.basecamp-v6-nav-order':'["home"]',updatedAt:serverTimestamp()}));
  });
  await t.test('revocation cuts off existing authenticated session',async()=>{
   await env.withSecurityRulesDisabled(async ctx=>updateDoc(doc(ctx.firestore(),'basecampBetaMembers',ONE),{active:false}));
   await assertFails(getDoc(ref(one,ONE)));
   await assertFails(updateDoc(ref(one,ONE),{'data.groceries':[],updatedAt:serverTimestamp()}));
   await assertSucceeds(getDoc(ref(two,TWO)));
   await assertSucceeds(getDoc(ref(owner,OWNER)));
  });
 }finally{await env.cleanup()}
});
