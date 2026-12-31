// node review/meal-slots633-test.cjs releases/6.3.3/meal-slots633.js
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),vm=require('node:vm');
async function test(){
 const read=p=>fs.readFileSync(p,'utf8'),file=process.argv[2]||'meal-slots633.js';
 const transform=new Function(read(file).replace('export ','')+';return installMealSlots')();
 let html=fs.existsSync('built633')?read('built633'):(await require('./test633.cjs')()).html;
 if(!html.includes('const bcMealLinks=bcMealHabits()')){
  const link=new Function(read((fs.existsSync('built633')?'meal-links632.js':'releases/6.3.2/meal-links632.js')).replace('export ','')+';return linkMealHabits')();
  html=link(html);
 }
 if(!html.includes('const bcMealSlots=bcMealSlotTools()'))html=transform(html);
 for(const m of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/ig))new vm.Script(m[2]);
 const lines=html.split('\n');
 const block=name=>{
  const i=lines.findIndex(l=>l.startsWith('function '+name+'(')||l.startsWith('const '+name+'='));
  assert.ok(i>=0,name);
  return lines[i].endsWith('{')?lines.slice(i,lines.indexOf('}',i)+1).join('\n'):lines[i];
 };
 const code='mealSlotNames mealTypes mealValidDate validMealType mealDateKey mealSlotLabel mealDayEntries mealTypeOrder mealSlotOrder orderedMealEntries mealDateText mealNumber mealMacroText mealShift scheduleMealSlot todoDateValid todoOrdinal todoKey todoDue habitLogStatus setHabitLogModel bcDates bcQuickInstall bcMeals'.split(' ').map(block).join('\n');
 const today='2026-12-31',future='2027-01-01',state={
  preferences:{theme:'clay',mealHabitLinks:{h:'Breakfast'}},
  todoItems:{h:{id:'h',type:'habit',date:today,interval:1,frequency:'days',days:[]}},
  mealEntries:{}
 };
 const btn={dataset:{}},note={},toggle={},box={dataset:{},closest:()=>true,querySelector:s=>({'.primary':btn,'small':note,'.bc-switch':toggle})[s]};
 const input={closest:()=>box,focus(){}},win={},fake={focus(){},close(){},querySelector:()=>input};
 const local={
  selected:'',skip:'',choices:[],saved:0,
  document:{getElementById:()=>fake},
  setupMealType:t=>local.selected=t
 };
 fake.querySelectorAll=()=>local.choices.map(value=>({value}));
 function injected(start,end){
  const i=html.indexOf(start),j=html.indexOf(end,i);
  assert.ok(i>=0&&j>i,start);return html.slice(i,j);
 }
 const runtime=new Function('state','local','window','today',[
  'const {document,setupMealType}=local;let seq=0,selectedMealDate=today,a71AddContext=null;',
  'const mealToday=()=>today,localDate=mealToday,esc=String,demoUUID=()=>String(++seq),save=()=>local.saved++,renderMenu=()=>{},saveMealChanges=save,selectMealDate=()=>{},openMealEditor=()=>{};',
  'const bcActiveMeals={skipped:(date,type)=>type===local.skip};',
  'function a71OpenAdd(date,preset){a71AddContext={date,preset}}',
  'const b5315RefreshMealLogAction=()=>{};',block('a71ChooseMeal'),
  code,injected('function bcMealHabits()','const bcMealLinks=bcMealHabits();'),
  injected('function bcMealSlotTools()','const bcMealSlots=bcMealSlotTools();'),
  'const bcMealLinks=bcMealHabits();bcQuickInstall();return {slots:bcMealSlotTools(),choose:a71ChooseMeal,entries:()=>mealDayEntries(state,selectedMealDate),date:d=>selectedMealDate=d};'
 ].join('\n'))(state,local,win,today);
 const {slots,entries}=runtime;
 const before=structuredClone(state);
 assert.deepEqual(slots.missing([],today),['Breakfast','Lunch','Dinner','Snack']);
 assert.equal(slots.markup([],'eaten',today),'');
 assert.equal(slots.markup([],'planned',today),'');
 assert.equal(slots.markup([],'all',today).match(/class="bc-slot-quick"/g).length,4);
 assert.doesNotMatch(slots.markup([],'all',today),/bc-slot-manual/);
 const suggested=slots.markup([],'all',today,{kind:'snack'});
 assert.doesNotMatch(suggested,/data-type="Snack"/);
 assert.equal(suggested.match(/class="bc-slot-quick"/g).length,3);
 assert.deepEqual(slots.missing([{slot:'0',name:'Oats',status:'planned'},{slot:'extra-1',name:'Apple',mealType:'Morning snack',status:'eaten'}],today),['Lunch','Dinner']);
 slots.open('Lunch');assert.match(fake.textContent,/^Log lunch/);
 runtime.choose('manual');assert.equal(local.selected,'Lunch');assert.equal(fake.value,'eaten');
 slots.open('Breakfast');input.value='Toast';win.bcQuickPreview(input);
 assert.ok(!btn.hidden,note.textContent);assert.match(btn.textContent,/Log · Breakfast/);
 assert.deepEqual(state,before);
 win.bcQuickPreview(input,true);
 assert.equal(entries().length,1);assert.equal(entries()[0].status,'eaten');
 assert.ok(state.todoCompletions['h|'+today]);
 assert.deepEqual(slots.missing(entries(),today),['Lunch','Dinner','Snack']);
 runtime.date(future);slots.open('Lunch');assert.match(fake.textContent,/^Plan lunch/);
 runtime.choose('manual');assert.equal(fake.value,'planned');assert.equal(entries().length,0);
 slots.open('Dinner');input.value='Tacos';win.bcQuickPreview(input);
 assert.match(btn.textContent,/Plan · Dinner/);assert.ok(toggle.hidden);
 win.bcQuickPreview(input,true);
 assert.equal(entries()[0].status,'planned');
 assert.deepEqual(slots.missing(entries(),future),['Breakfast','Lunch','Snack']);
 local.skip='Lunch';assert.deepEqual(slots.missing(entries(),future),['Breakfast','Snack']);
 const original=structuredClone(state.mealEntries);
 local.choices=['Morning snack','Afternoon snack','Evening snack'];
 slots.confirm({preventDefault(){}});
 assert.deepEqual(slots.missing(entries(),future),local.choices);
 local.choices=[];slots.confirm({preventDefault(){}});
 assert.equal(slots.markup([],'all',future),'');assert.equal(state.preferences.theme,'clay');
 assert.equal(state.preferences.mealHabitLinks.h,'Breakfast');assert.deepEqual(original,state.mealEntries);
 console.log('Daily meal placeholders, empty state, filters, manual and quick entry, future dates, linked habits and preferences passed.');
}
test().catch(e=>{console.error(e);process.exitCode=1});
