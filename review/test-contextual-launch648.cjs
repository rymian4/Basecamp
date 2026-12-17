'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('intelligence-6.0.48.html','utf8');
const entry=html.slice(html.indexOf('// ENTRY_CONTEXT_START'),html.indexOf('// ENTRY_CONTEXT_END'));
const {entryHint,entryDestination,intelligenceEmbeddedEntry}=new Function(entry+';return {entryHint,entryDestination,intelligenceEmbeddedEntry}')();
test('Intelligence suggestions match allowlisted subviews including groceries, goals, tasks and habits without passing private data',()=>{
 const expected=[['nutrition','groceries','What is on my grocery list?'],['life','tasks','What tasks do I have left today?'],['life','habits','What habits do I have left today?'],['home','goals','What are my goals?'],['fitness','train','What is my workout today?']];
 for(const [section,destination,prompt] of expected){assert.equal(entryHint(section,destination).prompts[0],prompt);assert.equal(entryDestination('?source=planner&return='+destination,section),destination);assert.deepEqual(intelligenceEmbeddedEntry({type:'basecamp:intelligence-entry',section,destination}),{section,destination})}
 assert.equal(entryHint('fitness','groceries').prompts[0],'What is my workout today?');
 assert.equal(entryDestination('?source=planner&return=tasks&return=habits','life'),null);assert.equal(entryDestination('?source=planner&return=tasks','fitness'),null);
 assert.equal(intelligenceEmbeddedEntry({type:'basecamp:intelligence-entry',section:'fitness',destination:'groceries'}),null);assert.equal(intelligenceEmbeddedEntry({type:'basecamp:intelligence-entry',section:'life',destination:'tasks',data:'private'}),null);
 const sheet=fs.readFileSync('releases/6.0.48/alpha-sheet.js','utf8');assert.match(sheet,/type:'basecamp:intelligence-entry',section,destination/);assert.match(sheet,/owner=r;section=data.section;destination=data.destination;route=next/);
 assert.match(html,/if\(e.source!==window.parent\|\|e.origin!==window.location.origin\)return/);assert.match(html,/applyEntryHints\(entryHint\(route.section,route.destination\)\)/);
});
const code=fs.readFileSync('releases/6.0.48/briefing.js','utf8').replaceAll('export ','');
const {buildBriefing,normalizeNoticePreferences:normalize,withNoticePreferences,installBriefing,noticeAction,resolveNoticeAction}=new Function(code+';return {buildBriefing,normalizeNoticePreferences,withNoticePreferences,installBriefing,noticeAction,resolveNoticeAction}')();
const date='2026-12-17',key=date+'|Dinner';
test('one exact unlogged dated meal offers Log meal; ambiguous or incomplete meal records open the log, never guess',()=>{
 const base={date,hour:19,preferences:{meals:true}},meal={name:'Fixture dinner',key,slot:'Dinner',status:'planned'};
 const n=buildBriefing({...base,meals:[meal]}).notices[0];assert.deepEqual(noticeAction(n),{label:'Log meal',verb:'logMeal'});assert.deepEqual(n.target,{date,source:'meal',key,slot:'Dinner'});
 for(const meals of [[{name:'Fixture dinner',status:'planned'}],[meal,{name:'Other',status:'planned'}],[{...meal,key:'2026-12-18|Dinner'}]])assert.deepEqual(noticeAction(buildBriefing({...base,meals}).notices[0]),{label:'View meals',verb:'openMeals'});
 const updated=buildBriefing({...base,meals:[{...meal,name:'Changed dinner'}]});assert.equal(resolveNoticeAction(updated,n),null);
});
test('native contextual actions: start, reschedule, log exact meal once, skip habit explicitly and avoid generic snooze for list items',()=>{
 const nodes={},calls=[],messages=[];let hour=19;class Clock extends Date{constructor(...a){super(...(a.length?a:[2026,11,17,hour]))}}
 class Node{constructor(tag){this.tag=tag;this.children=[];this.hidden=false;this.open=false;this.attrs={};this.textContent=''}
  set id(v){this._id=v;nodes[v]=this}get id(){return this._id}setAttribute(k,v){this.attrs[k]=v}append(...xs){this.children.push(...xs)}replaceChildren(...xs){this.children=xs}close(){this.open=false}showModal(){this.open=true}
  set innerHTML(html){this.html=html;if(this.tag==='dialog'){for(const [,id]of html.matchAll(/id="([^"]+)"/g))nodes[id]=new Node('fixture');const p=nodes['bc-inbox-prefs'];p.elements={};for(const [,name]of html.matchAll(/name="([^"]+)"/g))p.elements[name]={checked:false,value:''};p.status=new Node('p');p.querySelector=()=>p.status;}}
  get innerHTML(){return this.html||''}
 }
 const overdue='2026-12-16',task={id:'t',title:'Overdue task',type:'task',date:overdue,time:''},habit={id:'h',title:'Stretch routine',type:'habit',date,time:''};
 const state={preferences:{basecampNotifications:{meals:true}},todoItems:{t:task,h:habit},todoCompletions:{},groceries:[{id:'g',name:'Milk',date,checked:false}],customListEntries:{c:{id:'c',listId:'list',name:'Pack bag',date,done:false}},mealEntries:{[key]:{name:'Fixture dinner',status:'planned'}}};
 let workout='planned',missed=false;
 const document={body:new Node('body'),getElementById:id=>nodes[id],createElement:t=>new Node(t),querySelector:()=>null,addEventListener(){}};
 for(const id of ['bc-notification-bell','bc-notification-count','bc-notices-settings','v6-settings-dialog'])nodes[id]=new Node('button');
 const ctx={state,document,Date:Clock,window:{addEventListener(){}},setInterval(){},localDate:()=>date,homeWorkoutFor:()=>({title:'Fixture workout'}),homeWorkoutStats:()=>({status:workout,count:1}),a610RestFor:()=>false,
  scopedTodoOccurrences:()=>[{date:overdue,key:'t',item:task},{date,key:'g',source:'grocery',listId:'groceries',item:{id:'g',title:'Milk'}},{date,key:'c',source:'custom',listId:'list',item:{id:'c',title:'Pack bag'}}],
  habitTrackerRows:()=>[{date,key:'h',item:habit,missed}],mealDayEntries:()=>[{...state.mealEntries[key],key,slot:'Dinner'}],activeHomeDrag:false,esc:String,
  workoutTimer:{running:false},homeOpenWorkout:d=>calls.push(['openWorkout',d]),bcTrainStart:()=>{calls.push(['start']);workout='progress'},openTodoEditor:id=>calls.push(['editTask',id]),openCustomItemEditor:id=>calls.push(['editCustom',id]),habitLogStatus:()=>missed?'missed':'pending',setHabitLog:(id,d,status)=>{calls.push(['habit',id,d,status]);missed=true},a71ToggleMeal:(d,slot)=>{calls.push(['meal',d,slot]);state.mealEntries[key].status='eaten'}};
 const ui=vm.runInNewContext('('+installBriefing.toString()+')',ctx)(buildBriefing,normalize,withNoticePreferences,noticeAction,resolveNoticeAction);
 ui.connect(m=>messages.push(m));ui.open();const list=nodes['bc-inbox-list'],find=label=>list.children.flatMap(r=>r.children).find(b=>b.attrs['aria-label']===label);
 assert.ok(find('Reschedule: Overdue task'));assert.equal(find('Snooze for one hour: Overdue task'),undefined);assert.equal(find('Snooze for one hour: Milk'),undefined);assert.ok(find('Purchased: Milk'));
 find('Reschedule: Overdue task').onclick();assert.deepEqual(calls.at(-1),['editTask','t']);assert.equal(nodes['bc-inbox-dialog'].open,false);assert.equal(task.date,overdue);
 ui.open();find('Edit item: Pack bag').onclick();assert.deepEqual(calls.at(-1),['editCustom','c']);
 ui.open();find('Start workout: Your workout is ready').onclick();assert.deepEqual(calls.slice(-2),[['openWorkout',date],['start']]);
 ui.open();assert.ok(find('Continue: Continue your workout'));assert.equal(find('Snooze for one hour: Continue your workout'),undefined);
 const log=find('Log meal: Fixture dinner');assert.ok(log);log.onclick();log.onclick();assert.equal(calls.filter(x=>x[0]==='meal').length,1);assert.equal(state.mealEntries[key].status,'eaten');
 hour=9;ui.refresh();assert.ok(find('Done: Stretch routine'));assert.ok(find('Not done: Stretch routine'));assert.ok(find('Snooze for one hour: Stretch routine'));const notDone=find('Not done: Stretch routine');notDone.onclick();notDone.onclick();assert.deepEqual(calls.at(-1),['habit','h',date,'missed']);assert.equal(calls.filter(x=>x[0]==='habit').length,1);
 assert.doesNotMatch(ui.markup(),/bc-inbox-link|Notifications/);
});
