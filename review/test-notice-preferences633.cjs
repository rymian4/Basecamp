'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('releases/6.0.33/briefing.js','utf8').replaceAll('export ','');
const {buildBriefing,normalizeNoticePreferences:normalize,withNoticePreferences,installBriefing,noticeAction,resolveNoticeAction}=new Function(source+';return {buildBriefing,normalizeNoticePreferences,withNoticePreferences,installBriefing,noticeAction,resolveNoticeAction}')();
const date='2026-12-17',row=(id,title,time='',day=date)=>({date:day,key:id,item:{id,title,time}});
const base={date,hour:7,minute:0,workout:{status:'planned',count:3,title:'Workout'},tasks:[row('o','Overdue','','2026-12-16'),row('a','Anytime'),row('t','Early','06:30'),row('l','Later','09:00')],habits:[row('h','Habit'),row('th','Timed habit','07:00')]};
const kinds=x=>x.notices.map(n=>n.kind),titles=x=>x.notices.map(n=>n.title);
test('absent preference preserves existing behavior; selections alter only inbox reminders, not the daily briefing',()=>{
 const before=JSON.stringify(base),a=buildBriefing(base);
 const b=buildBriefing({...base,preferences:{workouts:false,habits:false,overdue:false}});
 assert.deepEqual(titles(b),['Anytime','Early']);assert.equal(a.headline,b.headline);assert.equal(a.summary,b.summary);assert.equal(JSON.stringify(base),before);
 assert.deepEqual(kinds(a),['workout','task','task','task','habit','habit']);
 const disabled=buildBriefing({...base,preferences:{workouts:false,tasks:false,habits:false}});assert.equal(disabled.allDisabled,true);assert.deepEqual(disabled.notices,[]);assert.equal(disabled.headline,a.headline);
});
test('daily start affects only untimed and overdue reminders; explicit scheduled times win',()=>{
 const p={dailyStart:'08:00'};
 assert.deepEqual(titles(buildBriefing({...base,preferences:p})),['Early','Timed habit']);
 assert.equal(buildBriefing({...base,preferences:p}).waitUntil,'8:00 AM');
 assert.deepEqual(titles(buildBriefing({...base,hour:8,preferences:p})),['Your workout is ready','Overdue','Anytime','Early','Habit','Timed habit']);
 assert.ok(titles(buildBriefing({...base,hour:9,preferences:p})).includes('Later'));
 assert.match(buildBriefing(base).notices.find(n=>n.title==='Timed habit').detail,/7:00 AM/);
});
test('quiet periods can cross midnight, end precisely, and never hide available inbox items',()=>{
 const p={quiet:true,quietStart:'22:00',quietEnd:'06:00'};
 for(const [hour,minute,expected] of [[21,59,false],[22,0,true],[0,0,true],[5,59,true],[6,0,false]]){
  const x=buildBriefing({...base,hour,minute,preferences:p}),control=buildBriefing({...base,hour,minute});
  assert.equal(x.quietNow,expected);assert.deepEqual(x.notices,control.notices);
 }
 const p2={quiet:true,quietStart:'13:00',quietEnd:'14:00'};
 assert.equal(buildBriefing({...base,hour:13,preferences:p2}).quietNow,true);assert.equal(buildBriefing({...base,hour:14,preferences:p2}).quietNow,false);
 assert.equal(normalize({quiet:true,quietStart:'12:00',quietEnd:'12:00'}).quiet,false);
});
test('only the explicit bounded preference fields are persisted and the existing planner merge preserves other settings',()=>{
 const planner={preferences:{theme:'forest',basecampPrivateProfile:{age:30},measurements:{mass:'metric'}},todoItems:{a:{title:'Fixture'}}};
 const prior=JSON.stringify(planner),prefs=withNoticePreferences(planner,{dailyStart:'99:61',quiet:true,quietStart:'oops',quietEnd:'07:00',unexpected:'private text',tasks:false});
 assert.equal(prefs.basecampNotifications.dailyStart,'00:00');assert.equal(prefs.basecampNotifications.quietStart,'22:00');assert.equal(prefs.basecampNotifications.tasks,false);assert.equal(prefs.basecampNotifications.unexpected,undefined);
 assert.deepEqual(prefs.basecampPrivateProfile,planner.preferences.basecampPrivateProfile);assert.equal(JSON.stringify(planner),prior);
 const merge=new Function(fs.readFileSync('releases/6.0.33/alpha-merge.js','utf8').replaceAll('export ','')+';return mergePlanner')();
 const desired={...planner,preferences:prefs},remote={...planner,preferences:{...planner.preferences,theme:'clay'}},merged=merge(remote,planner,desired);
 assert.equal(merged.preferences.theme,'clay');assert.deepEqual(merged.preferences.basecampNotifications,prefs.basecampNotifications);assert.deepEqual(merged.todoItems,planner.todoItems);
 const v={...planner,preferences:{...planner.preferences,basecampNotifications:normalize({dailyStart:'07:00'})}};
 assert.throws(()=>merge(v,planner,desired),err=>err.code==='conflict');
});
test('notification preference UI applies only explicit saves, handles cancel and invalid quiet intervals, and does not send preference values to the notification bridge',()=>{
 const nodes={},messages=[];let saves=0;class Node{
  constructor(tag){this.tag=tag;this.children=[];this.open=false;this.hidden=false;this.attrs={};this.textContent=''}
  set id(value){this._id=value;nodes[value]=this}get id(){return this._id}
  setAttribute(k,v){this.attrs[k]=v}append(...xs){this.children.push(...xs)}replaceChildren(...xs){this.children=xs}close(){this.open=false}showModal(){this.open=true}
  set innerHTML(html){this.html=html;if(this.tag==='dialog'){for(const [,id] of html.matchAll(/id="([^"]+)"/g))nodes[id]=new Node('fixture');const panel=nodes['bc-inbox-prefs'];panel.hidden=true;panel.elements={};for(const [,name]of html.matchAll(/name="([^"]+)"/g))panel.elements[name]={value:'',checked:false,disabled:false};panel.status=new Node('p');panel.querySelector=()=>panel.status;}}
  get innerHTML(){return this.html||''}
 }
 const document={body:new Node('body'),createElement:tag=>new Node(tag),getElementById:id=>nodes[id],querySelector:()=>null,addEventListener(){}};
 nodes['bc-notices-settings']=new Node('button');nodes['v6-settings-dialog']=new Node('dialog');
 const planner={preferences:{theme:'forest'},todoItems:{a:{title:'Fixture'}}},ctx={state:planner,document,window:{addEventListener(){}},setInterval(){},localDate:()=>date,homeWorkoutFor:()=>null,homeWorkoutStats:()=>({status:'empty'}),a610RestFor:()=>false,scopedTodoOccurrences:()=>[],habitTrackerRows:()=>[],mealDayEntries:()=>[],activeHomeDrag:false,save:()=>saves++,esc:s=>String(s)};
 const ui=vm.runInNewContext('('+installBriefing.toString()+')',ctx)(buildBriefing,normalize,withNoticePreferences,noticeAction,resolveNoticeAction);ui.connect(m=>messages.push(m));ui.open();
 const p=nodes['bc-inbox-prefs'],toggle=nodes['bc-inbox-pref-toggle'],done=nodes['bc-inbox-done'];toggle.onclick();assert.equal(p.hidden,false);assert.equal(p.elements.workouts.checked,true);assert.equal(p.elements.dailyStart.value,'00:00');
 p.elements.dailyStart.value='07:15';done.onclick();assert.equal(saves,0);ui.open();toggle.onclick();assert.equal(p.elements.dailyStart.value,'00:00');
 p.elements.quiet.checked=true;p.elements.quietStart.value=p.elements.quietEnd.value='22:00';p.onsubmit({preventDefault(){},currentTarget:p});assert.equal(saves,0);assert.match(p.status.textContent,/different/);
 p.elements.quietEnd.value='06:00';p.elements.dailyStart.value='07:15';p.elements.workouts.checked=false;p.onsubmit({preventDefault(){},currentTarget:p});
 assert.equal(saves,1);assert.equal(ctx.state.preferences.theme,'forest');assert.equal(ctx.state.preferences.basecampNotifications.dailyStart,'07:15');assert.equal(ctx.state.preferences.basecampNotifications.workouts,false);assert.deepEqual(ctx.state.todoItems,{a:{title:'Fixture'}});assert.deepEqual(messages,[]);assert.equal(nodes['bc-inbox-dialog'].open,false);
 ui.open();toggle.onclick();assert.equal(p.elements.dailyStart.value,'07:15');p.onsubmit({preventDefault(){},currentTarget:p});assert.equal(saves,1);
});
