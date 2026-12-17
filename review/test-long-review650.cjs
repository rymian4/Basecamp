'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const code=fs.readFileSync('releases/6.0.50/briefing.js','utf8').replaceAll('export ','');
const {buildBriefing:build,normalizeNoticePreferences:normalize,withNoticePreferences,installBriefing,noticeAction,resolveNoticeAction}=new Function(code+';return {buildBriefing,normalizeNoticePreferences,withNoticePreferences,installBriefing,noticeAction,resolveNoticeAction}')();
const date='2026-12-17',base={date,hour:9},shift=n=>new Date(Date.parse(date+'T00:00:00Z')-n*86400000).toISOString().slice(0,10),day=(n,values)=>({date:shift(n),...values});
const hs=(total,done,missed=0)=>({habitTotal:total,habitDone:done,habitMissed:missed});
const history=[
 day(1,{workoutFinished:true,mealsLogged:3,steps:8500,...hs(4,4)}),
 day(2,{workoutFinished:true,mealsLogged:1,steps:3000,...hs(4,2,2)}),
 day(3,{mealsSaved:true,...hs(4,2)}),
 day(7,{workoutFinished:true,mealsLogged:2}),
 day(8,{workoutFinished:true,mealsLogged:1,steps:9500,...hs(4,3,1)}),
 day(14,{workoutFinished:true,checkin:true,...hs(4,0,4)}),
 day(15,{workoutFinished:true,mealsLogged:1,steps:2500}),
 day(21,{workoutFinished:true}),
 day(22,{workoutFinished:true,mealsLogged:1}),
 day(28,{workoutFinished:true,mealsLogged:1}),
 day(29,{workoutFinished:true,mealsLogged:1,steps:99000}),
 day(0,{workoutFinished:true,mealsLogged:1,steps:99000}),
 day(-1,{workoutFinished:true,mealsLogged:1,steps:99000}),
 day(1,{mealsLogged:100,steps:99000}),{date:'2026-02-30',mealsLogged:5}
];
const goals={weeklyWorkouts:3,habitPercent:75,steps:8000,milestone:'2027-04-01'};
const row=(m,k)=>m.longReview.rows.find(r=>r.kind===k);
test('four nonoverlapping closed weeks, oldest to newest; no current/future/old/duplicate dates; previous insights unchanged',()=>{
 const input={...base,history,goals},snapshot=JSON.stringify(input),m=build(input);
 assert.deepEqual(row(m,'fitness').values,[2,2,2,3]);assert.equal(row(m,'fitness').total,9);
 assert.match(row(m,'fitness').detail,/Current goal: 3\/week\. 1 of these 7-day periods/);
 assert.deepEqual(row(m,'nutrition').values,[2,1,1,3]);assert.match(row(m,'nutrition').detail,/1 day with saved meals but no meal logs/);
 assert.deepEqual(row(m,'life').values,[0,0,2,3]);
 assert.match(row(m,'life').detail,/2 of 4 fully marked days/);
 assert.deepEqual(row(m,'health').values,[0,1,1,2]);assert.match(row(m,'health').detail,/2 of 4 days with recorded steps/);
 assert.ok(m.longReview.multi>=2);assert.equal(m.longReview.milestone.days,105);
 assert.match(m.insights.find(r=>r.kind==='fitness').text,/3 finished workouts recorded, compared with 2 in the prior 7 days/);
 assert.equal(JSON.stringify(input),snapshot);
});
test('sparse/new data does not invent missed workouts, failed goals or adherence; no calorie, weight or treatment suggestions',()=>{
 assert.equal(build({...base,goals:{weeklyWorkouts:5,steps:8000,habitPercent:100},history:[]}).longReview,null);
 assert.equal(build({...base,history:[day(1,{workoutFinished:true,steps:8500,mealsLogged:1,...hs(4,1)})]}).longReview,null);
 const m=build({...base,history:[day(1,{steps:0,...hs(10,1)}),day(28,{steps:8000,...hs(10,2)})],goals:{steps:8000,habitPercent:100,calories:1200,weightLow:100}});
 assert.match(row(m,'health').detail,/1 of 2 days with recorded steps/);assert.doesNotMatch(row(m,'life').detail,/failed|reached it/);
 assert.doesNotMatch(JSON.stringify(m.longReview),/calories|weightLow|1200|100% habit goal/);
});
test('focus and read-only behavior: no new reminders, no goal edits, clear alternate record types',()=>{
 const input={...base,history,goals,tasks:[{date,key:'due',item:{id:'due',title:'Due'}}]},m=build(input);
 const filtered=build({...input,focus:['nutrition']});assert.deepEqual(filtered.longReview.rows.map(r=>r.kind),['nutrition']);assert.equal(filtered.longReview.multi,null);
 assert.deepEqual(filtered.notices,m.notices);
 const other=build({...base,history:[day(1,{tasksDone:3,checkin:true}),day(8,{tasksDone:1,checkin:true})]});
 assert.equal(row(other,'life').metric,'Days with completed to-dos');assert.equal(row(other,'health').metric,'Days with wellness check-ins');
 assert.equal(build({...base,goals:{milestone:'2026-12-16'}}).longReview,null);
 assert.equal(build({...base,goals:{milestone:'2026-12-17'}}).longReview.milestone.days,0);
 assert.equal(build({...base,goals:{milestone:'2027-02-30'}}).longReview,null);
});
test('review is compact and collapsed by default; its exact live drill-down is revalidated, no save or external data',()=>{
 const calls=[],state={preferences:{basecampSetup:{choices:{focus:['nutrition']}}},goals:{milestone:'2027-04-01'},mealEntries:{[shift(1)+'|Lunch']:{name:'Meal',status:'eaten'},[shift(28)+'|Dinner']:{name:'Meal',status:'eaten'}}};
 class Clock extends Date{constructor(...args){super(...(args.length?args:['2026-12-17T10:00:00']))}static now(){return Date.parse('2026-12-17T10:00:00')}}
 const ctx={state,Date:Clock,localDate:()=>date,readGoals:g=>g,homeWorkoutFor:()=>null,homeWorkoutStats:()=>({status:'empty'}),a610RestFor:()=>false,scopedTodoOccurrences:()=>[],habitTrackerRows:()=>[],mealDayEntries:()=>[],esc:x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'),openProgress:k=>calls.push(k),homeOpenMeals:()=>calls.push('meals'),openCustomList:k=>calls.push(k),save:()=>calls.push('save')};
 const ui=vm.runInNewContext('('+installBriefing.toString()+')',ctx)(build,normalize,withNoticePreferences,noticeAction,resolveNoticeAction);
 const before=JSON.stringify(state),html=ui.markup();assert.match(html,/bc-long-review"\s+ontoggle/);
 assert.match(html,/Past 28 days/);assert.match(html,/oldest to newest: 1, 0, 0, 1/);assert.match(html,/105 days to your milestone/);
 ui.setReviewExpanded(true);assert.match(ui.markup(),/bc-long-review" open/);
 const tokens=[...html.matchAll(/visitLongReview\('([^']+)'\)/g)].map(m=>m[1]);assert.equal(tokens.length,2);
 ui.visitLongReview(tokens[0]);ui.visitLongReview(tokens[1]);assert.deepEqual(calls,['goals','meals']);assert.equal(JSON.stringify(state),before);
 state.preferences.basecampSetup.choices.focus=['fitness'];ui.visitLongReview(tokens[1]);assert.deepEqual(calls,['goals','meals']);
 state.goals={};ui.visitLongReview(tokens[0]);assert.deepEqual(calls,['goals','meals']);assert.doesNotMatch(ui.markup(),/4-week review/);
});
