'use strict';
// Run with a published Alpha wrapper or the standalone snapshot.
const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
const raw=fs.readFileSync(process.argv[2]||'alpha.html','utf8'),wrapped=raw.match(/const snapshot=("(?:\\.|[^"\\])*");/s),s=wrapped?JSON.parse(wrapped[1]):raw;
for(const script of s.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi))if(!/type=["']module|src=/.test(script[1]))new vm.Script(script[2]);
function part(a,b){const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return s.slice(i,j)}
function fn(name,end='\nfunction '){return part('function '+name+'(',end)}
const nodes=Array.from({length:5},(_,i)=>({getBoundingClientRect:()=>({top:i*60,height:60})}));
const {a11ReorderTarget:target,homeReorder:reorder,v6NormalizeNavOrder:normalize}=new Function(fn('a11ReorderTarget')+fn('homeReorder')+part('const v6NavDefaults=', 'let v6NavOrder=')+';return {a11ReorderTarget,homeReorder,v6NormalizeNavOrder}')();
for(const [i,y,expected] of [[0,89,0],[0,91,1],[0,149,1],[1,151,2],[2,90,2],[2,89,1],[4,91,2],[4,15,0],[0,400,4],[1,NaN,1]])assert.equal(target(nodes,i,y),expected);
assert.deepEqual(reorder(['a','b','c','d'],['a','c','d'],'a','c',true),['c','b','a','d']);
assert.deepEqual(normalize(['health','meals','bad','health']),['health','meals','home','workouts','lists']);
const calls=[],spies={},routes=part('const homeActionDefaults=', 'let homeActionDraft=');
for(const name of ['a71OpenAdd','a71OpenPlan','openTodoEditor','openGroceryAdd','openCustomList','openListsQuickAdd','homeOpenWorkout','a610OpenPlan','homeOpenMeals','navigateAppTab','a74OpenPrepToday','openListsOverview','setMealMode','openProgress','openBasecampInsights']){
 assert.ok(s.includes('function '+name+'('),name);spies[name]=(...args)=>calls.push([name,...args]);
}
const {catalog,run,view,normalizeActions}=new Function(...Object.keys(spies),'const mealToday=()=>"2026-12-16";let a73LibraryView="foods";'+routes+fn('runHomeAction')+';return {catalog:homeActionCatalog,run:runHomeAction,view:()=>a73LibraryView,normalizeActions:normalizeHomeActions}')(...Object.values(spies));
assert.equal(Object.keys(catalog).length,19);
for(const key of Object.keys(catalog)){calls.length=0;run(key);assert.ok(calls.length,key);if(key==='meal-library'){assert.equal(view(),'meals');assert.deepEqual(calls,[['setMealMode','library'],['navigateAppTab','menu']]);}if(key==='prep')assert.deepEqual(calls,[['a74OpenPrepToday']]);}
assert.deepEqual(normalizeActions(['bad','add-meal','add-meal','__proto__']),['add-meal']);
const homeFields={home:{hidden:false},progress:{hidden:true}},prefs={state:{},save:()=>{},document:{getElementById:id=>homeFields[id]??={}},renderWorkouts:()=>{},renderWorkoutHistory:()=>{},renderHomeDashboard:()=>calls.push('home'),renderProgressPage:()=>calls.push('progress')};
const {change,read}=new Function(...Object.keys(prefs),part('function a6414Systems(', 'function a6411Number(')+';return {change:a6414Change,read:a6414Systems}')(...Object.values(prefs));
calls.length=0;change('system','metric');assert.deepEqual(calls,['home']);assert.equal(read().mass,'metric');
homeFields.home.hidden=true;homeFields.progress.hidden=false;change('length','us');assert.deepEqual(calls,['home','progress']);assert.equal(homeFields['a6411-system'].value,'custom');assert.equal(read().length,'us');
const summary=new Function('const state={},b5312Schema={},a610RestFor=()=>true,a610Slot=(_s,d)=>({rest:d===3}),mealShift=(_d,n)=>n;'+fn('b533HomeSummary')+';return b533HomeSummary')();
assert.equal(summary('training',{date:'2026-12-16',training:{status:'empty'}}),'Planned rest day');
assert.equal(summary('upcomingTraining',{date:'2026-12-16'}),'1 planned day in the next 7 days');
const todoFields={},mocks={document:{querySelector:()=>({id:'home'}),getElementById:id=>todoFields[id]??={value:''},querySelectorAll:()=>[]},a92ClearTaskFilters:()=>{},todoViewForEntry:()=> 'upcoming',scheduledListDefinition:()=>null,renderTodos:()=>calls.push('todos'),activeSectionGroup:()=> 'lists',refreshAppNavigation:()=>{},v6RefreshSubtabs:()=>{},a761TrackNavigation:()=>{}};
const show=new Function(...Object.keys(mocks),'let activeHomeDrag=null,todoListScope="",todoTabDefault="upcoming",a95TasksIncludeHabits=false;const state={},sectionGroup={todos:"lists"};'+fn('showTab','\nconst KEY=')+';return showTab')(...Object.values(mocks));
calls.length=0;show('todos');assert.deepEqual(calls,['todos']);
console.log('PASS: 19 Home shortcut handlers, card and tab ordering, drop thresholds both directions, current-screen unit refresh, planned rest, default task route.');
