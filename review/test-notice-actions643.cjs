'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('releases/6.0.43/briefing.js','utf8').replaceAll('export ','');
const {buildBriefing,normalizeNoticePreferences:normalize,withNoticePreferences,installBriefing,noticeAction,resolveNoticeAction}=new Function(source+';return {buildBriefing,normalizeNoticePreferences,withNoticePreferences,installBriefing,noticeAction,resolveNoticeAction}')();
const date='2026-12-17',row=(id,title,source='',listId='')=>({date,key:source?source+':'+id:id,item:{id,title,time:'',type:'task'},...(source?{source,listId}: {})});
test('notification labels and record-bound targets distinguish workout, task, habit, grocery and custom list',()=>{
 const model=buildBriefing({date,hour:7,workout:{status:'planned',count:1},tasks:[row('t','Task'),row('g','Milk','grocery','groceries'),row('c','List item','custom','list')],habits:[row('h','Habit')]});
 assert.deepEqual(model.notices.map(n=>noticeAction(n).verb),['startWorkout','completeTask','purchase','completeList','checkHabit']);
 assert.equal(model.notices[2].target.source,'grocery');assert.equal(model.notices[3].target.listId,'list');
 const n=model.notices[1];assert.equal(resolveNoticeAction(model,n),n);
 assert.equal(resolveNoticeAction({...model,notices:[]},n),null);
 assert.equal(resolveNoticeAction({...model,notices:[{...n,title:'Renamed'}]},n),null);
 assert.equal(resolveNoticeAction({...model,notices:[{...n,target:{...n.target,date:'2026-12-18'}}]},n),null);
});
test('inbox actions use real native action entrypoints, do not toggle completed work, and read-all has no planner side effect',()=>{
 const nodes={},messages=[],calls=[];let workoutStatus='planned';const state={preferences:{},todoItems:{t:{id:'t',title:'Task',type:'task'},h:{id:'h',title:'Habit',type:'habit'}},todoCompletions:{},groceries:[{id:'g',name:'Milk',checked:false,date}],customListEntries:{c:{id:'c',name:'List item',listId:'list',date,done:false}}};
 class Node{constructor(tag){this.tag=tag;this.children=[];this.hidden=false;this.open=false;this.attrs={};this.textContent=''}
  set id(v){this._id=v;nodes[v]=this}get id(){return this._id}setAttribute(k,v){this.attrs[k]=v}append(...xs){this.children.push(...xs)}replaceChildren(...xs){this.children=xs}close(){this.open=false}showModal(){this.open=true}
  set innerHTML(html){this.html=html;if(this.tag==='dialog'){for(const [,id]of html.matchAll(/id="([^"]+)"/g))nodes[id]=new Node('fixture');let p=nodes['bc-inbox-prefs'];p.elements={};for(const [,name]of html.matchAll(/name="([^"]+)"/g))p.elements[name]={checked:false,value:''};p.status=new Node('p');p.querySelector=()=>p.status;}}
  get innerHTML(){return this.html||''}
 }
 const document={body:new Node('body'),getElementById:id=>nodes[id],createElement:t=>new Node(t),querySelector:()=>null,addEventListener(){}};
 nodes['bc-notices-settings']=new Node('button');nodes['v6-settings-dialog']=new Node('dialog');
 const ctx={state,document,window:{addEventListener(){}},setInterval(){},localDate:()=>date,homeWorkoutFor:()=>({title:'Fixture workout'}),homeWorkoutStats:()=>({status:workoutStatus,count:1}),a610RestFor:()=>false,
  scopedTodoOccurrences:()=>[{...row('t',state.todoItems.t.title),completed:!!state.todoCompletions['t|'+date]},{...row('g','Milk','grocery','groceries'),completed:state.groceries[0].checked},{...row('c','List item','custom','list'),completed:state.customListEntries.c.done}],
  habitTrackerRows:()=>[{...row('h','Habit'),completed:!!state.todoCompletions['h|'+date],item:{id:'h',title:'Habit',type:'habit'}}],mealDayEntries:()=>[],activeHomeDrag:false,esc:String,
  workoutTimer:{running:false},homeOpenWorkout:d=>calls.push(['workout',d]),showTab:(...a)=>calls.push(a),openListGroceries:()=>calls.push(['groceries']),openCustomList:id=>calls.push(['list',id]),
  toggleTodoCompletion:(id,d)=>{calls.push(['task',id,d]);state.todoCompletions[id+'|'+d]=true},
  habitLogStatus:(_p,id,d)=>state.todoCompletions[id+'|'+d]?'done':'pending',setHabitLog:(id,d,status)=>{calls.push(['habit',id,d,status]);state.todoCompletions[id+'|'+d]=true},
  toggleCustomItem:id=>{calls.push(['custom',id]);state.customListEntries[id].done=true},
  save:()=>calls.push(['save']),renderGroceries:()=>{},refreshListViews:()=>{},announceListCheck:()=>{}};
 const ui=vm.runInNewContext('('+installBriefing.toString()+')',ctx)(buildBriefing,normalize,withNoticePreferences,noticeAction,resolveNoticeAction);
 ui.connect(m=>messages.push(m));ui.open();
 const list=nodes['bc-inbox-list'],find=label=>list.children.flatMap(r=>r.children).find(b=>b.attrs['aria-label']===label);
 const original=JSON.stringify(state);nodes['bc-inbox-all'].onclick();assert.equal(JSON.stringify(state),original);assert.ok(messages.every(m=>m.type==='notices-read'&&m.ids.every(id=>/^[a-z]+:\d{4}-\d\d-\d\d:[0-9a-f]{16}$/.test(id))));
 assert.ok(find('Complete: Task'));let stale=find('Complete: Task');state.todoItems.t.title='Renamed';stale.onclick();assert.equal(calls.length,0);
 const complete=find('Complete: Renamed');complete.onclick();complete.onclick();assert.equal(calls.filter(x=>x[0]==='task').length,1);assert.equal(find('Complete: Renamed'),undefined);
 find('Check in: Habit').onclick();assert.deepEqual(calls.find(x=>x[0]==='habit'),['habit','h',date,'done']);
 find('Purchased: Milk').onclick();assert.equal(state.groceries[0].checked,true);assert.equal(calls.filter(x=>x[0]==='save').length,1);
 find('Complete: List item').onclick();assert.equal(state.customListEntries.c.done,true);
 find('Start workout: Your workout is ready').onclick();assert.deepEqual(calls.find(x=>x[0]==='workout'),['workout',date]);assert.equal(workoutStatus,'planned');assert.equal(nodes['bc-inbox-dialog'].open,false);
});
test('compact release keeps preferences inline with header and touch-sized specific actions',()=>{
 const c=fs.readFileSync('releases/6.0.43/alpha-connected.js','utf8');
 assert.match(c,/\.bc-notice-row\{[^}]*padding:2px 0/);assert.match(c,/#bc-inbox-dialog button\{min-height:44px/);assert.match(source,/<h2 id="bc-inbox-title">Notifications<\/h2><button type="button" id="bc-inbox-pref-toggle"/);assert.match(source,/button\.className='bc-notice-action'/);
});
