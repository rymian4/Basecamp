'use strict';
const { GuardError, authorizedTester } = require('./alpha-guard.cjs');
const MEMBERS = 'basecampBetaMembers';
function inviteList(owner, additional = '') {
 const parse = value => typeof value === 'string' ? value.split(',').map(v=>v.trim().toLowerCase()).filter(Boolean) : [];
 const entries = [...new Set([...parse(owner), ...parse(additional)])];
 // Reject wildcard or malformed patterns. Never expose this list to clients.
 if(!entries.length||entries.length>20||entries.some(v=>!/^[^\s,@*]+@[^\s,@*]+\.[^\s,@*]+$/.test(v)))throw new GuardError('failed-precondition','Private beta access is not configured.');
 return entries.join(',');
}
function emptyPlanner(){
 return {menu:{},groceries:[],prep:[],progress:[],workoutTemplates:{},workoutLogs:{},workoutRemovedDates:{},trainingRestDays:{},mealEntries:{},mealLibrary:{},todoItems:{},todoCompletions:{},customLists:{},customListEntries:{},goals:{},dailyCheckins:{},bodyMeasurements:{},alphaStorage:{}};
}
function isOriginalOwner(auth,owner){
 return typeof owner==='string'&&!!owner.trim()&&auth?.token?.email?.trim().toLowerCase()===owner.trim().toLowerCase();
}
async function openBeta({db,auth,data,owner,additional,timestamp}){
 authorizedTester(auth,inviteList(owner,additional));
 if(!data||typeof data!=='object'||Array.isArray(data)||Object.keys(data).length!==1||data.acknowledged!==true)throw new GuardError('invalid-argument','Review the beta privacy notice first.');
 const member=db.collection(MEMBERS).doc(auth.uid),planner=db.collection('users').doc(auth.uid).collection('planner').doc('main');
 return db.runTransaction(async tx=>{
  const membership=await tx.get(member),existing=await tx.get(planner);
  if(membership.exists&&membership.data()?.active!==true)throw new GuardError('permission-denied','This beta invitation is no longer active.');
  if(membership.exists&&!existing.exists)throw new GuardError('failed-precondition','Your planner was removed or is unavailable. Contact your inviter.');
  if(isOriginalOwner(auth,owner)&&!existing.exists)throw new GuardError('failed-precondition','No existing owner planner was found.');
  if(!membership.exists)tx.set(member,{active:true,createdAt:timestamp()});
  if(!existing.exists)tx.set(planner,{data:emptyPlanner(),updatedAt:timestamp()});
  return {ready:true,created:!existing.exists};
 });
}
module.exports={MEMBERS,inviteList,isOriginalOwner,emptyPlanner,openBeta};
