// node review/meal-links632-test.cjs releases/6.3.2/meal-links632.js
const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
async function test(){
 const read=p=>fs.readFileSync(p,'utf8');
 const moduleText=read(process.argv[2]||'meal-links632.js');
 const transform=new Function(moduleText.replace('export ','')+';return linkMealHabits')();
 const base=fs.existsSync('built632')?read('built632'):(await require('./test632.cjs')()).html;
 const html=base.includes('const bcMealLinks=bcMealHabits()')?base:transform(base);
 for(const m of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/ig))new vm.Script(m[2]);
 assert.equal(html.split('bcMealLinks.record(').length,6);
 for(const id of ['bc-link-meals','bc-habit-meal','bc-meal-links-list','bc-meal-links-submit']){
  assert.equal(html.split('id="'+id+'"').length,2,id);
 }
 const lines=html.split('\n');
 const block=name=>{
  const i=lines.findIndex(l=>l.startsWith('function '+name+'(')||l.startsWith('const '+name+'='));
  assert.ok(i>=0,name);
  return lines[i].endsWith('{')?lines.slice(i,lines.indexOf('}',i)+1).join('\n'):lines[i];
 };
 const code='mealSlotNames mealTypes mealValidDate validMealType mealDateKey mealSlotLabel mealDayEntries mealTypeOrder mealSlotOrder orderedMealEntries mealDateText mealNumber mealMacroText mealShift a610Monday a72Snapshot b53161ScaleMacros a72NewSlot a72AppendOrder todoDateValid todoOrdinal todoKey todoDue habitLogStatus setHabitLogModel setHabitLog a71ToggleMeal b53ToggleHomeMeal bcDates bcQuickInstall bcMeals'.split(' ').map(block).join('\n');
 const start=html.indexOf('function bcMealHabits()');
 const end=html.indexOf('function saveMealChanges()',start);
 assert.ok(start>0&&end>start);
 const today='2026-12-31',past='2026-12-30',next='2027-01-01';
 const habit=(id,extras={})=>({id,title:'Eat '+id,type:'habit',date:'2026-01-01',interval:1,frequency:'days',days:[],listId:'builtin-habits',...extras});
 const data={preferences:{theme:'clay'},todoItems:{},mealEntries:{},todoCompletions:{},habitMissed:{}};
 const items=[habit('breakfast'),habit('lunch'),habit('dinner'),habit('duplicate'),habit('off'),habit('paused',{pauseDates:[today]}),habit('mon',{frequency:'weeks',days:[0]}),habit('archived',{listId:'old'}),habit('skipped'),habit('existing'),habit('task',{type:'task'})];
 for(const h of items)data.todoItems[h.id]=h;
 const key=(id,date=today)=>id+'|'+date;
 data.todoCompletions[key('existing')]='2026-12-31T10:00:00.000Z';
 data.habitMissed[key('skipped')]='2026-12-31T09:00:00.000Z';
 const win={},document={getElementById:()=>({close(){}})};
 const init=[
  'const state=data,localDate=()=>today,mealToday=localDate,activeCustomList=()=>null,clone=structuredClone;',
  'let seq=0,saves=0,a71AddContext={date:today};const demoUUID=()=>String(++seq),scheduleMealSlot=()=>demoUUID();',
  'const save=()=>saves++,saveMealChanges=save,renderTodos=()=>{},renderHomeDashboard=()=>{},renderListsOverview=()=>{},announceListCheck=()=>{},selectMealDate=()=>{};',
  code,html.slice(start,end),
  'bcQuickInstall();return {links:bcMealLinks,api:bcMeals(bcDates()),toggle:a71ToggleMeal,fromHome:b53ToggleHomeMeal,mark:setHabitLog,saves:()=>saves};'
 ].join('\n');
 const {links,api,toggle,fromHome,mark,saves}=new Function('data','today','window','document',init)(data,today,win,document);
 const dateSlot=(date,slot)=>date+'|'+slot;
 const dinner={name:'Pasta',mealType:'Dinner',status:'eaten'};
 links.record(dateSlot(past,3),dinner);
 assert.equal(Object.keys(data.todoCompletions).length,1);
 for(const h of items.filter(o=>!['task','archived','off'].includes(o.id)))assert.ok(links.link(h.id,h.id==='dinner'?'Dinner':h.id==='lunch'?'Lunch':'Breakfast'));
 assert.equal(links.link('task','Dinner'),false);
 assert.equal(links.link('archived','Breakfast'),false);
 assert.equal(links.link('off','Unknown'),false);
 assert.equal(data.preferences.theme,'clay');
 assert.equal(data.todoCompletions[key('dinner',past)],undefined);
 // Editing or syncing a logged record is not another logging event.
 links.record(dateSlot(past,3),{...dinner,name:'Pasta and bread'});
 assert.equal(data.todoCompletions[key('dinner',past)],undefined);
 links.record(dateSlot(today,0),{name:'Eggs',status:'planned'});
 assert.equal(data.todoCompletions[key('breakfast')],undefined);
 fromHome('0');
 assert.ok(data.todoCompletions[key('breakfast')]);
 assert.ok(data.todoCompletions[key('duplicate')]);
 assert.equal(saves(),1);
 assert.equal(data.todoCompletions[key('existing')],'2026-12-31T10:00:00.000Z');
 for(const id of ['off','lunch','dinner','paused','mon','skipped','archived','task'])assert.equal(data.todoCompletions[key(id)],undefined,id);
 mark('breakfast',today,'pending');
 assert.equal(data.todoCompletions[key('breakfast')],undefined);
 assert.equal(data.mealEntries[dateSlot(today,0)].status,'eaten');
 toggle(today,'0');toggle(today,'0');
 links.record(dateSlot(today,'extra-second'),{name:'Oats',status:'eaten',mealType:'Breakfast'});
 assert.equal(data.todoCompletions[key('breakfast')],undefined);
 assert.ok(data.todoCompletions[key('duplicate')]);
 assert.equal(toggle(next,'0'),false);
 links.record(dateSlot(next,'extra-dinner'),dinner);
 assert.equal(data.todoCompletions[key('dinner',next)],undefined);
 const history=api.parse('I ate chili for lunch yesterday',{kind:'home'});
 assert.equal(data.todoCompletions[key('lunch',past)],undefined);
 history[0].apply();assert.ok(data.todoCompletions[key('lunch',past)]);
 const box={dataset:{},closest:()=>true},btn={dataset:{}},note={},toggleButton={};
 box.querySelector=s=>({'.primary':btn,'small':note,'.bc-switch':toggleButton})[s];
 const input={value:'I had a salad for lunch',closest:()=>box};
 win.bcQuickPreview(input);
 assert.equal(data.todoCompletions[key('lunch')],undefined);
 win.bcQuickPreview(input,true);assert.ok(data.todoCompletions[key('lunch')],note.textContent);
 const dinnerKey=dateSlot(today,'extra-dinner');
 links.record(dinnerKey,{...dinner,status:'planned'});
 api.parse('I ate half of this',{kind:'meal',id:dinnerKey})[0].apply();
 assert.ok(data.todoCompletions[key('dinner')]);
 links.link('off','Snack');
 links.record(dateSlot(today,'extra-snack'),{name:'Yogurt',mealType:'Afternoon snack',status:'eaten'});
 assert.ok(data.todoCompletions[key('off')],'Any timed snack can complete a general snack habit');
 links.link('dinner','');
 assert.ok(data.todoCompletions[key('dinner')]);
 links.record(dateSlot('2026-12-29','extra'),dinner);
 assert.equal(data.todoCompletions[key('dinner','2026-12-29')],undefined);
 console.log('Meal links passed for Home, manual toggles, inline entry, portions, Quick Add, opt-in, pauses, history and manual overrides.');
}
test().catch(e=>{console.error(e);process.exitCode=1});
