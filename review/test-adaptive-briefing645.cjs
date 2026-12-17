'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const source=fs.readFileSync('releases/6.0.45/briefing.js','utf8').replaceAll('export ','');
const {buildBriefing}=new Function(source+';return {buildBriefing}')();
const date='2026-12-17',row=(id,title,time='',priority='normal',day=date,flags={})=>({date:day,key:id,item:{id,title,time,priority},...flags});
const workout={status:'planned',count:4,title:'Upper body'},base={date,hour:9,workout};
test('overdue and time-sensitive real commitments outrank flexible focus; underway training remains available',()=>{
 const tasks=[row('late','Return call','','normal','2026-12-16'),row('high','Submit form','','high'),row('now','Check appointment','09:00'),row('next','Meet friend','09:45')];
 const input={...base,tasks,focus:['fitness','nutrition']},before=JSON.stringify(input);
 const a=buildBriefing(input);assert.equal(a.kind,'task');assert.equal(a.target.id,'late');assert.match(a.detail,/Return call.*Overdue/);assert.match(a.next,/9:45 AM.*Meet friend/);assert.equal(JSON.stringify(input),before);
 assert.equal(buildBriefing({...input,tasks:tasks.slice(1)}).target.id,'high');
 assert.equal(buildBriefing({...input,tasks:tasks.slice(2)}).target.id,'now');
 const b=buildBriefing({...input,workout:{...workout,status:'progress',total:10,done:3}});assert.equal(b.kind,'workout');assert.match(b.detail,/3\/10 sets checked/);
});
test('daypart and selected domains prioritize flexible items, not future or completed items',()=>{
 const task=row('t','Pack bag'),input={...base,hour:14,tasks:[task,row('done','Done','','normal',date,{completed:true}),row('future','Tomorrow','','high','2026-12-18')]};
 assert.equal(buildBriefing(input).target.id,'t');assert.equal(buildBriefing({...input,focus:['fitness']}).kind,'workout');
 assert.equal(buildBriefing({...base,hour:14,meals:[{status:'planned'}],focus:['nutrition']}).kind,'meal');
 const evening=buildBriefing({...base,hour:20,habits:[row('h','Read'),row('missed','Missed','','normal',date,{missed:true})]});assert.equal(evening.kind,'habit');assert.equal(evening.target.id,'h');
});
test('a snoozed item is omitted from briefing focus but remains in inbox counts and records',()=>{
 const input={...base,tasks:[row('late','Return call','','normal','2026-12-16')]};
 const a=buildBriefing(input),id=a.notices.find(n=>n.kind==='task').id;
 const b=buildBriefing({...input,snoozed:[id]});assert.equal(b.kind,'workout');assert.equal(a.summary,b.summary);assert.deepEqual(a.notices,b.notices);
});
test('upcoming and completed records remain truthful; weekly progress requires a valid user-set target',()=>{
 const task=row('next','Appointment','10:30'),input={date,hour:10,tasks:[task]};
 const a=buildBriefing(input);assert.equal(a.target.id,'next');assert.match(a.headline,/Coming up at 10:30 AM/);assert.equal(a.next,'');assert.equal(a.notices.length,0);
 const due=buildBriefing({...input,hour:11});assert.match(due.headline,/scheduled to-do/);assert.equal(due.notices.length,1);
 const finished=buildBriefing({...input,tasks:[{...task,completed:true}],workout:{status:'finished'},weeklyGoal:{target:5,finished:2}});
 assert.match(finished.headline,/checked off/);assert.equal(finished.progress,'2/5 weekly workouts completed');
 assert.equal(buildBriefing({...input,weeklyGoal:{target:0,finished:2}}).progress,'');
 assert.equal(buildBriefing(input).progress,'');
 const rest=buildBriefing({...input,tasks:[],plannedRest:true});assert.match(rest.headline,/rest/);assert.doesNotMatch(rest.headline,/ready/);
 const completed=buildBriefing({...input,tasks:[{...task,completed:true}],habits:[row('h','Read','','normal',date,{completed:true})]});assert.match(completed.progress,/1 to-do completed.*1 habit checked off/);
});
test('briefing preserves exact custom-list destination and respects snooze without changing notifications preferences',()=>{
 const item=row('g','Buy milk','09:00','normal',date,{source:'grocery',listId:'grocery',listName:'Groceries'});
 const a=buildBriefing({...base,tasks:[item]});assert.deepEqual(a.target,{id:'g',date,source:'grocery',listId:'grocery'});assert.match(a.detail,/Groceries/);
 assert.equal(buildBriefing({...base,tasks:[item],preferences:{tasks:false}}).headline,a.headline);
});
