'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('releases/6.0.46/briefing.js','utf8').replaceAll('export ','');
const {buildBriefing,normalizeNoticePreferences:normalize,withNoticePreferences,installBriefing,noticeAction,resolveNoticeAction,validSnoozes,readSnoozes,setNoticeSnooze}=new Function(source+';return {buildBriefing,normalizeNoticePreferences,withNoticePreferences,installBriefing,noticeAction,resolveNoticeAction,validSnoozes,readSnoozes,setNoticeSnooze}')();
const date='2026-12-17',row=(id,title,time='',priority='normal',day=date)=>({date:day,key:id,item:{id,title,time,type:'task',priority}});
const tasks=[row('any','Anytime'),row('urgent','Important','','high'),row('time','Scheduled','18:00'),row('old','Overdue','','low','2026-12-16')];
test('urgent and timed tasks, overdue items and in-progress training are prioritized without inventing new work',()=>{
 const model=buildBriefing({date,hour:19,tasks,workout:{status:'progress',count:2,title:'Upper body'},habits:[row('h','Timed habit','18:00')]});
 assert.deepEqual(model.notices.filter(n=>n.attention).map(n=>n.title),['Continue your workout','Important','Scheduled','Overdue','Timed habit']);
 assert.match(model.notices.find(n=>n.title==='Important').detail,/High priority/);
 const later=buildBriefing({date,hour:17,tasks});assert.ok(!later.notices.some(n=>n.title==='Scheduled'));
});
test('meal check-in is opt-in, follows the user time, requires a real unlogged planned meal, and opens the log instead of marking eaten',()=>{
 const base={date,hour:19,meals:[{name:'Lunch',status:'eaten'},{name:'Dinner',status:'planned'}]};
 assert.equal(buildBriefing(base).notices.length,0);
 const p={meals:true,mealCheckTime:'19:00'};
 assert.equal(buildBriefing({...base,hour:18,minute:59,preferences:p}).notices.length,0);
 const n=buildBriefing({...base,preferences:p}).notices[0];assert.equal(n.kind,'meal');assert.match(n.detail,/1 planned meal not logged/);assert.deepEqual(noticeAction(n),{label:'View meals',verb:'openMeals'});
 assert.equal(buildBriefing({...base,meals:[{status:'eaten'}],preferences:p}).notices.length,0);
 const off={tasks:false,habits:false,workouts:false,meals:true};assert.equal(buildBriefing({...base,preferences:off}).allDisabled,false);
 assert.equal(normalize({meals:true,mealCheckTime:'99:99'}).mealCheckTime,'19:00');
});
test('one-hour snoozes are bounded, expire, isolate accounts and store only opaque IDs and timestamps',()=>{
 const mem=new Map(),storage={getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,v)},now=123000;
 const id=buildBriefing({date,hour:19,tasks}).notices[0].id;
 const s=setNoticeSnooze(storage,'one',date,id,60,now);assert.deepEqual(s,{date,entries:[{id,until:now+3600000}]});
 assert.deepEqual(readSnoozes(storage,'one',now+3600000-1),s);
 assert.deepEqual(readSnoozes(storage,'one',now+3600000),{date,entries:[]});
 assert.deepEqual(readSnoozes(storage,'two',now),{date:'',entries:[]});
 assert.equal(validSnoozes({date,entries:[{id,until:now+3600001},{id:'private title',until:now+1}]},now).entries.length,0);
 assert.deepEqual(setNoticeSnooze(storage,'one',date,id,5,now),s);
 assert.deepEqual(setNoticeSnooze(storage,'one',date,id,0,now),{date,entries:[]});
 assert.ok(![...mem.values()].join('').includes('Anytime'));
});
test('inbox groups due items, snoozes without a planner write, leaves snoozed unread on read-all and restores expired reminders',()=>{
 const nodes={},messages=[],calls=[];let now=new Date('2026-12-17T19:02:00').getTime();class Clock extends Date{constructor(...args){super(...(args.length?args:[now]))}static now(){return now}}
 class Node{constructor(tag){this.tag=tag;this.children=[];this.hidden=false;this.open=false;this.attrs={};this.textContent=''}
  set id(v){this._id=v;nodes[v]=this}get id(){return this._id}setAttribute(k,v){this.attrs[k]=v}append(...xs){this.children.push(...xs)}replaceChildren(...xs){this.children=xs}close(){this.open=false}showModal(){this.open=true}
  set innerHTML(html){this.html=html;if(this.tag==='dialog'){for(const [,id]of html.matchAll(/id="([^"]+)"/g))nodes[id]=new Node('fixture');let p=nodes['bc-inbox-prefs'];p.elements={};for(const [,name]of html.matchAll(/name="([^"]+)"/g))p.elements[name]={checked:false,value:''};p.status=new Node('p');p.querySelector=()=>p.status;}}
  get innerHTML(){return this.html||''}
 }
 const state={preferences:{basecampNotifications:{meals:true}},todoItems:{}},meals=[{name:'Dinner',status:'planned'}],before=JSON.stringify(state);
 const document={body:new Node('body'),getElementById:id=>nodes[id],createElement:t=>new Node(t),querySelector:()=>null,addEventListener(){}};
 nodes['bc-notices-settings']=new Node('button');nodes['v6-settings-dialog']=new Node('dialog');
 const ctx={state,document,Date:Clock,window:{addEventListener(){}},setInterval(){},localDate:()=>date,homeWorkoutFor:()=>null,homeWorkoutStats:()=>({status:'empty'}),a610RestFor:()=>false,scopedTodoOccurrences:()=>tasks,habitTrackerRows:()=>[],mealDayEntries:()=>meals,activeHomeDrag:false,esc:String,homeOpenMeals:()=>calls.push('view meals'),save:()=>calls.push('save')};
 const ui=vm.runInNewContext('('+installBriefing.toString()+')',ctx)(buildBriefing,normalize,withNoticePreferences,noticeAction,resolveNoticeAction);
 ui.connect(m=>messages.push(m));ui.open();
 const list=nodes['bc-inbox-list'],find=label=>list.children.flatMap(r=>r.children).find(b=>b.attrs['aria-label']===label);
 assert.equal(list.children[0].textContent,'Needs attention');assert.equal(list.children[1].children[0].children[0].textContent,'Important');
 find('Snooze for one hour: Important').onclick();assert.equal(JSON.stringify(state),before);
 const last=messages.at(-1);assert.equal(last.type,'notices-snooze');assert.equal(last.minutes,60);assert.ok(!JSON.stringify(last).includes('Important'));
 assert.ok(find('Show now: Important'));assert.match(nodes['bc-inbox-status'].textContent,/1 snoozed/);
 nodes['bc-inbox-all'].onclick();assert.ok(!messages.at(-1).ids.includes(last.id));
 now+=3600001;ui.refresh();assert.ok(find('Snooze for one hour: Important'));assert.doesNotMatch(nodes['bc-inbox-status'].textContent,/snoozed/);
 find('Snooze for one hour: Important').onclick();find('Show now: Important').onclick();assert.equal(messages.at(-1).minutes,0);
 find('View meals: Review today’s meals').onclick();assert.deepEqual(calls,['view meals']);assert.equal(meals[0].status,'planned');
});
test('release bridge is account-bound and accepts snooze messages only for today and supported durations',()=>{
 const c=fs.readFileSync('releases/6.0.46/alpha-connected.js','utf8');
 assert.match(c,/msg\.type==='notices-snooze'&&Object\.keys\(msg\)\.length===4&&msg\.date===today\(\)&&typeof msg\.id==='string'&&\[0,60\]\.includes\(msg\.minutes\)/);
 assert.match(c,/setNoticeSnooze\(localStorage,request.uid,msg.date,msg.id,msg.minutes\)/);assert.match(c,/readSnoozes\(localStorage,request.uid\)/);
});
