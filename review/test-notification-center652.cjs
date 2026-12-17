'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('releases/6.0.52/briefing.js','utf8').replaceAll('export ','');
const {buildBriefing,normalizeNoticePreferences:normalize,withNoticePreferences,installBriefing,noticeAction,resolveNoticeAction}=new Function(source+';return {buildBriefing,normalizeNoticePreferences,withNoticePreferences,installBriefing,noticeAction,resolveNoticeAction}')();
const date='2026-12-17',row=(id,title,time='',day=date,completed=false)=>({date:day,key:id,item:{id,title,time,type:'task'},completed});
test('next-hour preview is permission-filtered, actual and date-bound; due reminders replace previews without duplicates',()=>{
 const input={date,hour:10,tasks:[row('due','Due','10:00'),row('soon','Upcoming task','10:30'),row('later','Later','11:01'),row('tomorrow','Tomorrow','10:30','2026-12-18'),row('done','Completed','10:30',date,true),row('any','Anytime')],habits:[row('habit','Upcoming habit','11:00'),row('past','Past','09:30')]};
 const m=buildBriefing(input);assert.deepEqual(m.upcomingNotices.map(n=>n.title),['Upcoming task','Upcoming habit']);assert.deepEqual(m.notices.map(n=>n.title),['Due','Anytime','Past']);
 const after=buildBriefing({...input,minute:30});const preview=m.upcomingNotices[0],live=after.notices.find(n=>n.title===preview.title);
 assert.equal(live.id,preview.id);assert.equal(after.upcomingNotices.some(n=>n.id===preview.id),false);
 assert.equal(resolveNoticeAction(m,preview),preview);assert.equal(resolveNoticeAction(after,preview),null);
 assert.deepEqual(buildBriefing({...input,preferences:{tasks:false}}).upcomingNotices.map(n=>n.title),['Upcoming habit']);
 assert.equal(buildBriefing({...input,snoozed:[preview.id]}).upcomingNotices.some(n=>n.id===preview.id),false);
 assert.equal(buildBriefing({...input,tasks:[row('same','A','10:15'),row('same','A','10:15')]}).upcomingNotices.filter(n=>n.title==='A').length,1);
});
test('header bell works without Home markup; live badge, quiet hours, filter, preview action and mark-all stay separate',()=>{
 const nodes={},messages=[],calls=[];let ms=new Date(2026,11,17,10,0).getTime();
 class Clock extends Date{constructor(...args){super(...(args.length?args:[ms]))}static now(){return ms}}
 class Node{constructor(tag){this.tag=tag;this.children=[];this.hidden=false;this.open=false;this.attrs={};this.textContent=''}
  set id(v){this._id=v;nodes[v]=this}get id(){return this._id}setAttribute(k,v){this.attrs[k]=v}append(...xs){this.children.push(...xs)}replaceChildren(...xs){this.children=xs}close(){this.open=false}showModal(){this.open=true}
  set innerHTML(html){this.html=html;if(this.tag==='dialog'){for(const [,id]of html.matchAll(/id="([^"]+)"/g))nodes[id]=new Node('fixture');const p=nodes['bc-inbox-prefs'];p.elements={};for(const [,name]of html.matchAll(/name="([^"]+)"/g))p.elements[name]={checked:false,value:''};p.status=new Node('p');p.querySelector=()=>p.status;}}
  get innerHTML(){return this.html||''}
 }
 const tasks=[row('due','Due task','09:30'),row('soon','Upcoming task','10:30'),row('any','Anytime task')];
 const state={preferences:{},todoItems:Object.fromEntries(tasks.map(r=>[r.item.id,r.item])),todoCompletions:{}};
 const document={body:new Node('body'),getElementById:id=>nodes[id],createElement:t=>new Node(t),querySelector:()=>null,addEventListener(){}};
 for(const id of ['bc-notification-bell','bc-notification-count','bc-notices-settings','v6-settings-dialog'])nodes[id]=new Node('button');
 const ctx={state,document,Date:Clock,window:{addEventListener(){}},setInterval(){},localDate:()=>date,homeWorkoutFor:()=>null,homeWorkoutStats:()=>({status:'empty'}),a610RestFor:()=>false,scopedTodoOccurrences:()=>tasks.map(r=>({...r,completed:!!state.todoCompletions[r.item.id+'|'+date]})),habitTrackerRows:()=>[],mealDayEntries:()=>[],activeHomeDrag:false,esc:String,showTab:(...a)=>calls.push(a),toggleTodoCompletion:(id,d)=>{state.todoCompletions[id+'|'+d]=true;calls.push(['complete',id,d])}};
 const ui=vm.runInNewContext('('+installBriefing.toString()+')',ctx)(buildBriefing,normalize,withNoticePreferences,noticeAction,resolveNoticeAction);
 ui.connect(m=>messages.push(m));const bell=nodes['bc-notification-bell'],count=nodes['bc-notification-count'];
 assert.equal(count.textContent,'2');assert.match(bell.attrs['aria-label'],/2 unread/);assert.equal(count.hidden,false);
 bell.onclick();assert.equal(nodes['bc-inbox-dialog'].open,true);
 const list=nodes['bc-inbox-list'],filter=nodes['bc-inbox-filter'],find=label=>list.children.flatMap(r=>r.children).find(b=>b.attrs['aria-label']===label);
 assert.ok(list.children.some(n=>n.textContent==='Coming up · next hour'));assert.deepEqual(list.children.filter(n=>n.tag==='h3').map(n=>n.textContent),['Needs attention','Coming up · next hour','Today']);assert.ok(find('Complete: Upcoming task'));assert.equal(find('Snooze for one hour: Upcoming task'),undefined);
 filter.onclick();assert.equal(filter.attrs['aria-pressed'],'true');assert.equal(find('Complete: Upcoming task'),undefined);assert.ok(find('Complete: Due task'));
 nodes['bc-inbox-all'].onclick();assert.equal(count.hidden,true);assert.equal(list.children[0].textContent,'No unread notifications.');assert.equal(messages.at(-1).ids.length,2);
 filter.onclick();assert.ok(find('Complete: Upcoming task'));assert.ok(find('Complete: Due task'));
 const action=find('Complete: Upcoming task');action.onclick();action.onclick();assert.deepEqual(calls,[['complete','soon',date]]);
 ms+=31*60000;ui.refresh();assert.equal(count.hidden,true);assert.equal(find('Complete: Upcoming task'),undefined);
 state.preferences.basecampNotifications={quiet:true,quietStart:'10:00',quietEnd:'12:00'};ui.apply({date,ids:[]});assert.equal(count.hidden,true);assert.match(bell.attrs['aria-label'],/Quiet hours/);
 bell.onclick();assert.ok(find('Complete: Due task'));assert.equal(nodes['bc-inbox-dialog'].open,true);
});
test('header installation is scoped to verified editor and never depends on a visible home card',()=>{
 const c=fs.readFileSync('releases/6.0.52/alpha-connected.js','utf8');assert.match(c,/id="bc-notification-bell"/);assert.match(c,/aria-controls="bc-inbox-dialog"/);assert.match(c,/#bc-notification-bell\{[^}]*width:44px[^}]*height:44px/);assert.match(source,/if\(bell\)\{bell\.onclick=open;updateBell\(current\(\)\)\}/);
});
