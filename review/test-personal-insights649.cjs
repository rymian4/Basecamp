'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('releases/6.0.49/briefing.js','utf8').replaceAll('export ','');
const {buildBriefing,normalizeNoticePreferences:normalize,withNoticePreferences,installBriefing,noticeAction,resolveNoticeAction}=new Function(source+';return {buildBriefing,normalizeNoticePreferences,withNoticePreferences,installBriefing,noticeAction,resolveNoticeAction}')();
const date='2026-12-17',day=(d,fields)=>({date:d,...fields}),base={date,hour:9};
const hs=(n,done,missed=0)=>({habitTotal:n,habitDone:done,habitMissed:missed});
const history=[
 day('2026-12-16',{workoutFinished:true,mealsLogged:2,steps:8100,checkin:true,...hs(4,3),checkedHabits:[{id:'a',name:'Read'}],tasksDone:2}),
 day('2026-12-15',{workoutFinished:true,mealsLogged:1,steps:4000,...hs(4,2,1),checkedHabits:[{id:'a',name:'Read'},{id:'a',name:'Read'}]}),
 day('2026-12-10',{mealsLogged:3,steps:9000,checkin:true,...hs(4,4),checkedHabits:[{id:'a',name:'Read'}]}),
 day('2026-12-09',{workoutFinished:true,mealsLogged:1}),
 day('2026-12-03',{mealsLogged:1}),
 day('2026-12-02',{workoutFinished:true,mealsLogged:99,steps:99999,checkin:true}),
 day(date,{workoutFinished:true,mealsLogged:99,steps:99999,checkin:true}),
 day('2026-12-18',{workoutFinished:true,mealsLogged:99,steps:99999}),
 day('2026-12-16',{workoutFinished:true,mealsLogged:99,steps:99999})
];
const get=(model,k)=>model.insights.find(x=>x.kind===k);
test('two closed seven-day windows exclude today, future, out-of-range, duplicate and malformed data',()=>{
 const input={...base,history},snapshot=JSON.stringify(input),m=buildBriefing(input);
 assert.equal(get(m,'fitness').text,'2 finished workouts recorded, compared with 1 in the prior 7 days.');
 assert.equal(get(m,'nutrition').text,'Meal entries logged on 3 days out of 7, compared with 2 in the prior 7 days.');
 assert.match(get(m,'life').text,/Read was checked off on 3 days/);
 assert.match(get(m,'health').text,/2 days with a recorded wellness check-in/);
 assert.equal(get(m,'fitness').period,'Past 7 days · through yesterday');assert.equal(JSON.stringify(input),snapshot);
 assert.deepEqual(buildBriefing({...base,history:[{date:'invalid',mealsLogged:3},{date:'2026-12-17',mealsLogged:1}]}).insights,[]);
});
test('explicit focus limits eligible insights, rotation is deterministic within a day and does not alter notification logic',()=>{
 const input={...base,history,tasks:[{date,key:'due',item:{id:'due',title:'Due'}}]};
 const a=buildBriefing(input),b=buildBriefing({...input,hour:20});assert.deepEqual(a.insights,b.insights);
 assert.deepEqual(buildBriefing({...input,focus:['nutrition']}).insights.map(r=>r.kind),['nutrition']);
 assert.deepEqual(buildBriefing({...input,focus:['health']}).insights.map(r=>r.kind),['health']);
 assert.deepEqual(buildBriefing({...input,focus:['nutrition'],history:[]}).insights,[]);
 assert.deepEqual(buildBriefing({...input,focus:['nutrition']}).notices,a.notices);
 assert.deepEqual(buildBriefing({...base,focus:['life'],history:[day('2026-12-16',{tasksDone:1})]}).insights.map(r=>r.text),['1 dated item is checked off.']);
});
test('configured goals require real records and denominators; missing data does not count as failure, numeric body metrics not surfaced',()=>{
 const m=buildBriefing({...base,history,goals:{habitPercent:75,steps:8000}});
 assert.match(get(m,'life').text,/75%.*2 of 3 days with recorded habit outcomes/);
 assert.match(get(m,'health').text,/2 of 3 days with recorded steps/);
 assert.doesNotMatch(get(m,'health').text,/8000|8100|4000|9000/);
 const goal=buildBriefing({...base,focus:['fitness'],weeklyGoal:{target:3,finished:3}});assert.equal(goal.insights[0].title,'Workout goal met');assert.match(goal.insights[0].period,/This week/);
 const empty=buildBriefing({...base,goals:{steps:8000,habitPercent:70},history:[day('2026-12-16',{habitTotal:10,habitDone:0,habitMissed:0})]});assert.equal(empty.insights.length,0);
 const sparse=buildBriefing({...base,focus:['health'],goals:{steps:8000},history:[day('2026-12-16',{steps:9000})]});assert.deepEqual(sparse.insights,[]);
});
test('personal insight view reads only own selected planner history, escapes titles, keeps other insights collapsed, revalidates routes and never writes',()=>{
 const calls=[],state={preferences:{basecampSetup:{choices:{focus:['life','nutrition']}}},mealEntries:{'2026-12-16|lunch':{name:'Meal',status:'eaten'},'2026-12-15|dinner':{name:'Meal',status:'eaten'},'2026-12-17|lunch':{name:'Meal',status:'eaten'}}};
 const snapshot=JSON.stringify(state);
 class Clock extends Date{constructor(...args){super(...(args.length?args:['2026-12-17T10:00:00']))}static now(){return new Date('2026-12-17T10:00:00').getTime()}}
 const ctx={state,Date:Clock,localDate:()=>date,homeWorkoutFor:()=>null,homeWorkoutStats:()=>({status:'empty'}),a610RestFor:()=>false,scopedTodoOccurrences:()=>[],habitTrackerRows:(_s,d)=>['2026-12-15','2026-12-16'].includes(d)?[{date:d,completed:true,item:{id:'a',title:'<private>'}}]:[],mealDayEntries:()=>[],esc:x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;'),openProgress:k=>calls.push(k),save:()=>calls.push('save')};
 const ui=vm.runInNewContext('('+installBriefing.toString()+')',ctx)(buildBriefing,normalize,withNoticePreferences,noticeAction,resolveNoticeAction);
 const html=ui.markup();assert.match(html,/More insights \(1\)/);assert.match(html,/&lt;private&gt;/);assert.doesNotMatch(html,/<private>/);assert.match(html,/2 days out of 7/);assert.doesNotMatch(html,/<details class="bc-insight-more" open/);
 ui.setInsightsExpanded(true);assert.match(ui.markup(),/<details class="bc-insight-more" open/);
 ui.visitInsight('life');ui.visitInsight('nutrition');ui.visitInsight('health');ui.visitInsight('unknown');assert.deepEqual(calls,['life','nutrition']);assert.equal(JSON.stringify(state),snapshot);
 state.preferences.basecampSetup.choices.focus=['nutrition'];ui.visitInsight('life');assert.deepEqual(calls,['life','nutrition']);assert.doesNotMatch(ui.markup(),/private|More insights/);
});
