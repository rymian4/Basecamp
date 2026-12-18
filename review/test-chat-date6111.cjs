'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const html=fs.readFileSync('intelligence-6.1.11.html','utf8');
const router=html.split('// ROUTER_START')[1].split('// ROUTER_END')[0];
const {localDay,shiftedDay,planContext,conversationRoute}=new Function(router+';return {localDay,shiftedDay,planContext,conversationRoute};')();
test('same UTC instant uses Colorado, Tokyo and UTC local calendar dates',()=>{
 const old=process.env.TZ;
 try{
  const instant=new Date('2026-12-18T01:47:00Z');
  for(const [zone,today,tomorrow] of [['America/Denver','2026-12-17','2026-12-18'],['Asia/Tokyo','2026-12-18','2026-12-19'],['UTC','2026-12-18','2026-12-19']]){
   process.env.TZ=zone;assert.equal(localDay(instant),today);
   const route=conversationRoute('What should my workout be for tomorrow?',{today:localDay(instant)});
   assert.equal(route.kind,'context');assert.deepEqual(route.plan,{scopes:['fitness'],date:shiftedDay(today,-6),endDate:tomorrow,unsupported:false});
   assert.deepEqual(planContext('What is my workout for tomorrow?',{today}),{scopes:['fitness'],date:tomorrow,unsupported:false});
  }
  process.env.TZ='America/Denver';
  for(const [instant,day,tomorrow] of [['2026-03-08T06:59:00Z','2026-03-07','2026-03-08'],['2026-03-08T07:00:00Z','2026-03-08','2026-03-09'],['2026-11-01T06:00:00Z','2026-11-01','2026-11-02'],['2027-01-01T02:00:00Z','2026-12-31','2027-01-01']]){
   assert.equal(localDay(new Date(instant)),day);assert.equal(shiftedDay(day,1),tomorrow);
  }
 }finally{if(old===undefined)delete process.env.TZ;else process.env.TZ=old;}
});
test('explicit dates, other scopes and non-advisory lookup stay narrow',()=>{
 const today='2026-12-17';
 assert.deepEqual(planContext('What is my workout on 2026-12-19?',{today}),{scopes:['fitness'],date:'2026-12-19',endDate:'2026-12-19',unsupported:false});
 assert.equal(planContext('What meals do I have tomorrow?',{today}).date,'2026-12-18');
 assert.deepEqual(planContext('What should my workout and meals be for tomorrow?',{today}),{scopes:['fitness','nutrition'],date:'2026-12-18',unsupported:false});
 assert.equal(planContext('What did I do yesterday at the gym?',{today}).date,'2026-12-16');
});
