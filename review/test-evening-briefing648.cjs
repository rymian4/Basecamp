'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const code=fs.readFileSync('releases/6.0.48/briefing.js','utf8').replaceAll('export ','');
const {buildBriefing,normalizeNoticePreferences:normalize,withNoticePreferences,installBriefing,noticeAction,resolveNoticeAction}=new Function(code+';return {buildBriefing,normalizeNoticePreferences,withNoticePreferences,installBriefing,noticeAction,resolveNoticeAction}')();
const date='2026-12-17',next='2026-12-18',row=(id,day=date,flags={},time='')=>({date:day,key:id,item:{id,title:id,time},...flags});
const done=row('Completed',date,{completed:true}),recurring=row('Recurring',date,{completed:true});
const outlook={date:next,workout:{status:'planned',count:4,title:'Pull day'},tasks:[row('Appointment',next,{},'08:15'),row('Not tomorrow','2026-12-19'),row('Complete',next,{completed:true}),row('Old task',date)],habits:[row('Read',next,{},'07:00'),row('Missed',next,{missed:true})],meals:[{name:'Lunch',status:'planned'},{name:'Dinner',status:'eaten'}]};
test('evening recap is grounded in recorded accomplishments; no double count, missing or future data',()=>{
 const input={date,hour:19,workout:{status:'finished'},tasks:[done,row('Unfinished'),row('Other day',next,{completed:true})],completedTasks:[done,recurring],habits:[row('Walk',date,{completed:true}),row('Missed',date,{missed:true})],meals:[{status:'eaten'},{status:'planned'}],tomorrow:outlook};
 const before=JSON.stringify(input),a=buildBriefing(input).eveningReview;assert.equal(a.recap,'Workout finished · 2 to-dos checked off · 1 habit checked off · 1 meal logged');
 assert.equal(a.outlook.summary,'Pull day · 1 to-do · 1 habit · 1 meal planned');assert.equal(a.outlook.first,'First timed item: 7:00 AM · Read');
 assert.deepEqual(a.outlook.links.map(l=>l.kind),['workout','task','habit','meal']);assert.equal(JSON.stringify(input),before);
 assert.equal(buildBriefing({...input,hour:17,minute:59}).eveningReview,null);assert.ok(buildBriefing({...input,hour:18}).eveningReview);
});
test('empty, rest, partially logged and calendar rollover cases stay truthful',()=>{
 const empty=buildBriefing({date,hour:20,tomorrow:{date:next}}).eveningReview;assert.equal(empty.recap,'No completed items recorded for today yet.');assert.equal(empty.outlook.summary,'Nothing on the planner yet.');assert.deepEqual(empty.outlook.links,[]);
 const rest=buildBriefing({date,hour:20,workout:{status:'rest'},tomorrow:{date:next,plannedRest:true}}).eveningReview;assert.equal(rest.recap,'Rest day recorded');assert.equal(rest.outlook.summary,'Rest day planned');
 assert.equal(buildBriefing({date,hour:20,plannedRest:true}).eveningReview.recap,empty.recap);
 assert.equal(buildBriefing({date,hour:20,workout:{status:'progress',count:3,total:9,done:2}}).eveningReview.recap,'2/9 workout sets checked');
 assert.equal(buildBriefing({date:'2026-12-31',hour:20,tomorrow:{date:'2027-01-01'}}).eveningReview.outlook.date,'2027-01-01');
 assert.equal(buildBriefing({date,hour:20,tomorrow:{date:'2026-12-19'}}).eveningReview.outlook,null);
});
test('urgent priority is retained, snoozed priority is removed, tomorrow is not a new notification',()=>{
 const input={date,hour:20,tasks:[row('Overdue','2026-12-16')],tomorrow:outlook};
 const a=buildBriefing(input);assert.equal(a.eveningReview.priority,true);assert.equal(a.notices.length,1);assert.equal(a.notices[0].title,'Overdue');
 const b=buildBriefing({...input,snoozed:[a.notices[0].id]});assert.equal(b.eveningReview.priority,false);assert.deepEqual(b.notices,a.notices);
});
test('evening shortcuts are date-specific, escaped, read-only, and rechecked before routing',()=>{
 let day=date,now=new Date('2026-12-17T20:00:00'),hasWorkout=true;
 class Clock extends Date{constructor(...args){super(...(args.length?args:[now.getTime()]))}static now(){return now.getTime()}}
 const calls=[],state={preferences:{}},dataBefore=JSON.stringify(state);
 const ctx={state,Date:Clock,localDate:()=>day,homeWorkoutFor:(_s,d)=>d===next&&hasWorkout?{title:'<unsafe>',exercises:[{}]}:null,homeWorkoutStats:l=>l?{status:'planned',count:1}:{status:'empty'},a610RestFor:()=>false,
 scopedTodoOccurrences:(_s,_d,v)=>v==='upcoming'?outlook.tasks:[],habitTrackerRows:(_s,d)=>d===next?outlook.habits:[],mealDayEntries:(_s,d)=>d===next?outlook.meals:[],
 esc:x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;'),workoutTimer:{running:false},homeOpenWorkout:d=>calls.push(['training',d]),a96OpenDayTasks:d=>calls.push(['tasks',d]),a96OpenDayMeals:d=>calls.push(['meals',d]),openCustomList:d=>calls.push(['list',d]),setHabitTrackerDate:d=>calls.push(['habit',d]),save:()=>calls.push(['save']),showTab:k=>calls.push(['tab',k])};
 const ui=vm.runInNewContext('('+installBriefing.toString()+')',ctx)(buildBriefing,normalize,withNoticePreferences,noticeAction,resolveNoticeAction);
 const html=ui.markup();assert.match(html,/Today’s recap/);assert.match(html,/Tomorrow/);assert.match(html,/&lt;unsafe&gt;/);assert.doesNotMatch(html,/<unsafe>/);
 for(const k of ['workout','task','meal','habit','bad'])ui.visitTomorrow(k);
 assert.deepEqual(calls,[['training',next],['tasks',next],['meals',next],['list','builtin-habits'],['habit',next]]);
 ctx.workoutTimer.running=true;ui.visitTomorrow('workout');assert.deepEqual(calls.at(-1),['tab','workouts']);
 hasWorkout=false;ui.visitTomorrow('workout');assert.equal(calls.length,6);
 now=new Date('2026-12-18T08:00:00');day=next;ui.visitTomorrow('task');assert.equal(calls.length,6);assert.doesNotMatch(ui.markup(),/Today’s recap/);
 assert.equal(JSON.stringify(state),dataBefore);
});
