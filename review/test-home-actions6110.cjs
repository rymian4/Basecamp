'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync('releases/6.1.10/briefing.js','utf8').replaceAll('export ','');
const {buildBriefing,normalizeNoticePreferences:normalize,withNoticePreferences,installBriefing,noticeAction,resolveNoticeAction}=new Function(src+';return {buildBriefing,normalizeNoticePreferences,withNoticePreferences,installBriefing,noticeAction,resolveNoticeAction}')();
const date='2026-12-17',past='2026-12-11';
const row=(id,title,day=date,time='',type='task')=>({date:day,key:id,item:{id,title,date:day,time,type},completed:false});
test('Home identifies actionable exact dated priority and next occurrence even when reminders are off',()=>{
 const tasks=[row('a','Find gift',past),row('b','Vacuum')],habits=[row('c','Brush Remi',date,'14:00','habit')];
 const m=buildBriefing({date,hour:13,minute:32,tasks,habits,preferences:{tasks:false,habits:false}});
 assert.equal(m.notices.length,0);assert.equal(m.focusNotice.target.id,'a');assert.equal(m.focusNotice.target.date,past);assert.equal(m.nextTarget.target.id,'c');assert.equal(m.focusNotice.preview,false);
 assert.match(m.focusNotice.token,/^focus:\d{4}-\d\d-\d\d:[a-f0-9]{16}$/);
 const renamed=buildBriefing({date,hour:13,minute:32,tasks:[row('a','Different gift',past)],habits});
 assert.notEqual(m.focusNotice.token,renamed.focusNotice.token);
 assert.notEqual(m.focusNotice.token,buildBriefing({date,hour:13,tasks:[{...tasks[0],completed:true},tasks[1]],habits}).focusNotice.token);
});
test('Home completes and reschedules exactly the displayed task, rejects stale/repeated actions and opens upcoming habit',()=>{
 const tasks=[row('a','Find gift',past),row('b','Vacuum')],habits=[row('c','Brush Remi',date,'14:00','habit')],calls=[],state={preferences:{basecampNotifications:{tasks:false}},todoItems:Object.fromEntries([...tasks,...habits].map(r=>[r.item.id,r.item])),todoCompletions:{}};
 class Clock extends Date{constructor(...a){super(...(a.length?a:[2026,11,17,13,32]))}}
 const ctx={state,homeLayout:{widgetPrefs:{}},Date:Clock,document:{getElementById:()=>null,querySelector:()=>null,querySelectorAll:()=>[]},localDate:()=>date,homeWorkoutFor:()=>null,homeWorkoutStats:()=>({status:'finished'}),a610RestFor:()=>false,scopedTodoOccurrences:()=>tasks.map(r=>({...r,completed:!!state.todoCompletions[r.item.id+'|'+r.date]})),habitTrackerRows:()=>habits,mealDayEntries:()=>[],activeHomeDrag:false,esc:String,showTab:(...args)=>calls.push(args),openCustomList:id=>calls.push(['list',id]),openTodoEditor:id=>calls.push(['edit',id]),toggleTodoCompletion:(id,d)=>{state.todoCompletions[id+'|'+d]=true;calls.push(['complete',id,d])}};
 const ui=vm.runInNewContext('('+installBriefing.toString()+')',ctx)(buildBriefing,normalize,withNoticePreferences,noticeAction,resolveNoticeAction);
 const html=ui.markup(),token=html.match(/actFocus\('(focus:[^']+)'/)[1],next=html.match(/visitNext\('(next:[^']+)'/)[1];
 const compact=ui.widget('wide');assert.match(compact,/Find gift/);assert.match(compact,/Overdue/);assert.match(compact,/Complete: Find gift/);assert.match(ui.widget('large'),/Reschedule: Find gift/);assert.doesNotMatch(ui.widget('half'),/actFocus/);ctx.homeLayout.widgetPrefs['c:briefing']={actions:false,context:false};assert.match(ui.widget('large'),/Find gift/);assert.doesNotMatch(ui.widget('large'),/actFocus|bc-intel-context/);ctx.homeLayout.widgetPrefs={};
 assert.match(html,/Find gift/);assert.match(html,/Reschedule/);assert.match(html,/Complete/);assert.match(html,/Up next/);assert.match(html,/So far today/);
 ui.visitNext(next);assert.deepEqual(calls.shift(),['list','builtin-habits']);ui.actFocus(token,'reschedule');assert.deepEqual(calls.shift(),['edit','a']);
 tasks[0].item.title='Renamed';ui.actFocus(token,'completeTask');assert.equal(calls.length,0);
 const token2=ui.markup().match(/actFocus\('(focus:[^']+)'/)[1];ui.actFocus(token2,'completeTask');ui.actFocus(token2,'completeTask');assert.deepEqual(calls,[['complete','a',past]]);
 assert.doesNotMatch(ui.markup(),/Renamed/);
});
test('release styles isolate header from native overflow and preserve touch target sizes',()=>{
 const c=fs.readFileSync('releases/6.1.10/alpha-connected.js','utf8');
 assert.match(c,/#bc-inbox-dialog\[open\]\{display:flex;flex-direction:column\}/);assert.match(c,/#bc-inbox-dialog #bc-inbox-main,#bc-inbox-dialog #bc-inbox-prefs\{[^}]*overflow:auto/);
 assert.match(c,/\.bc-focus-actions button\{min-height:44px/);
});
