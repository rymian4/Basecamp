// Run from repo root: node test-lifehealth.cjs [path-to-snapshot-or-alpha.html]
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
let text=fs.readFileSync(process.argv[2]||'alpha.html','utf8');
const encoded=text.match(/const snapshot=("(?:\\.|[^"\\])*");\s*\/\/ LIVE_ENTRY_START/s);
if(encoded)text=JSON.parse(encoded[1]);
for(const m of text.matchAll(/<script(?:\s+[^>]*)?>([\s\S]*?)<\/script>/g))new vm.Script(m[1]);
function chunk(start,end){
 const i=text.indexOf(start),j=text.indexOf(end,i+start.length);
 assert.ok(i>=0&&j>i,start+' to '+end);return text.slice(i,j);
}
function fn(name){
 const a=text.indexOf('function '+name+'(');assert.ok(a>=0,name);
 const body=text.slice(a).split('\n');
 return body[0].trim().endsWith('}')?body[0]:body.slice(0,body.indexOf('}')+1).join('\n');
}
const ctx={
 document:{getElementById:id=>elements[id]},state:{},localDate:()=>today,
 a6411Prefs:()=>({long:distance}),b5312Pref:()=>({range:7,density:'compact'}),esc:String,
 mealShift:(date,step)=>new Date(Date.parse(date)+step*86400000).toISOString().slice(0,10),
 a83IsBody:()=>false, todoListScope:'builtin-habits',scheduledListDefinition:()=>({type:'habits'}),activeCustomList:()=>null,
 openTodoEditor:()=>{elements['todo-date'].value=today},refreshTodoRepeatSummary:()=>{},a96TaskSource:'',a96TaskDate:'',
 habitTrackerDate:'2026-12-15', b5310OpenCheckin:d=>opened.push(d),a81CheckinDate:'2026-12-15'
};
const today='2026-12-16',elements={'todo-view':{value:'today'},'todo-date':{},'a81-checkin-date':{value:'',reportValidity(){return !!this.value},focus(){}}},opened=[];
let distance='km';
vm.createContext(ctx);
const fns=['mealValidDate','todoDateValid','todoKey','todoOrdinal','a96OpenTaskNew','a81OpenSelectedCheckin','a81Rows','healthRows','a81MetricDef','a81DisplayMetric','a81DisplayReading','a81Unit','a84UnitValue','b539Num','b539HealthCell','a81Period','p521ChartKey','p521SelectChart','a84WeekBounds'];
vm.runInContext(chunk('const todoTabViews=', 'function todoViewForEntry')+'\n'+fn('a111TaskView')+'\n'+chunk('const healthDisplayMetrics=', '// Alpha 8.2')+'\n'+fns.map(fn).join('\n'),ctx);
const {a111TaskView,a96OpenTaskNew,a81OpenSelectedCheckin,b539HealthCell,a84UnitValue,a81Period,p521ChartKey,a84WeekBounds}=ctx;
assert.equal(a111TaskView('habits'),'upcoming');assert.equal(a111TaskView('completed'),'completed');assert.equal(a111TaskView('bogus'),'upcoming');
assert.doesNotMatch(chunk('<select id="custom-list-view">','</select>'),/value="habits"/);
a96OpenTaskNew();assert.equal(elements['todo-date'].value,'2026-12-15');
elements['todo-view'].value='all';a96OpenTaskNew();assert.equal(elements['todo-date'].value,today);
ctx.todoListScope='';ctx.a96TaskDate='2026-12-20';a96OpenTaskNew();assert.equal(elements['todo-date'].value,'2026-12-20');
const input=elements['a81-checkin-date'];
for(const value of ['', '2026-12-17', '2026-11-31', '2026-12-11']){input.value=value;a81OpenSelectedCheckin()}
assert.deepEqual(opened,['2026-12-11']);
ctx.state.healthSnapshot={series:{distanceMiles:[{date:today,value:2},{date:today,value:3}],steps:[{date:'2026-12-09',value:3},{date:'2026-12-15',value:2},{date:'2026-12-15',value:4},{date:today,value:6}]}};
assert.match(b539HealthCell(['distanceMiles'],today),/Distance 4.8 km/); assert.equal(a84UnitValue('distanceMiles',1),1.609344);
distance='mi';assert.match(b539HealthCell(['distanceMiles'],today),/Distance 3 mi/);assert.equal(a84UnitValue('distanceMiles',1),1);
const period=a81Period(ctx.state.healthSnapshot,'steps',today,7);assert.equal(period.complete.length,2);assert.equal(period.complete.at(-1).value,4);
assert.equal(a84WeekBounds(today).end,'2026-12-13');
const label={dataset:{}},marker={setAttribute(){},querySelector(){return {setAttribute(){}}}},svg={dataset:{},querySelectorAll(){return ['One','Two','Three'].map(x=>({dataset:{chartPoint:x,x:'1',y:'1'}}))},querySelector(){return marker},closest(){return {querySelector:()=>label}}};
for(const [key,want] of [['ArrowRight','One'],['ArrowRight','Two'],['End','Three'],['ArrowRight','Three'],['Home','One'],['ArrowLeft','One']]){p521ChartKey({key,preventDefault(){}},svg);assert.equal(label.textContent,want)}
console.log('PASS Life and Health: task view fallback, date-bound new habits/tasks, check-in validation, distance units, duplicate readings, completed periods and keyboard chart navigation.');
