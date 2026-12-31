// node review/nutrition632-test.cjs releases/6.3.2/nutrition632.js
const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
async function test(){
 const read=p=>fs.readFileSync(p,'utf8');
 const src=read(process.argv[2]||'nutrition632.js');
 const polish=new Function(src.replaceAll('export ','')+';return polishNutrition')();
 const base=fs.existsSync('built631')?read('built631'):(await require('./test631.cjs')()).html;
 const html=polish(base);
 for(const m of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/ig))new vm.Script(m[2]);
 const lines=html.split('\n');
 const source=name=>{
  const i=lines.findIndex(s=>s.startsWith('function '+name+'(')||s.startsWith('const '+name+'='));
  assert.ok(i>=0,name);
  return lines[i].endsWith('{')?lines.slice(i,lines.indexOf('}',i)+1).join('\n'):lines[i];
 };
 const code='bcQuickInstall bcLife bcMeals bcDates mealSlotNames mealValidDate mealShift mealDateText mealSlotLabel mealDateKey mealTypeOrder mealSlotOrder orderedMealEntries mealDayEntries mealMacroText mealNumber validMealType a72Snapshot a72DateAllowed a72Norm a72Preview a72ApplyPreview a72NewSlot a72AppendOrder a73SourceRecord a610Monday b53161ValidateRecipe scheduleMealSlot todoDue'.split(' ').map(source).join('\n');
 const date='2026-12-31',next='2027-01-01',state={mealEntries:{},recipeLibrary:{b:{name:'Breakfast burrito',mealType:'Breakfast',protein:24,calories:420,recipe:{servings:1,portion:1,ingredients:[],instructions:''}}}};
 const field={},note={},save={dataset:{}},toggle={},box={dataset:{},closest:()=>true,querySelector:s=>({'.primary':save,'small':note,'.bc-switch':toggle})[s]};
 const input={closest:()=>box};
 let followed='',advanced=0,launch,formHandlers={},key;
 const form={querySelector:()=>({}),addEventListener:(type,fn)=>formHandlers[type]=fn};
 const dom={getElementById:id=>({'a71-add-dialog':{close(){}},'bc-advanced-meal':{click:()=>advanced++},'newGName':{value:'Spinach, yogurt',addEventListener:(type,fn)=>key=fn},newGQty:field,newGCat:{value:'Other'},'a96-grocery-date':{value:next},groceryadd:form})[id],querySelector:()=>null};
 const win={},launcher={setAttribute(){},click(){this.clicked=true}};
 const api=new Function('window','document','state','date','selectMealDate','attach',code+
 '\nlet seq=0,a71AddContext={date};const demoUUID=()=>String(++seq),clone=structuredClone,localDate=()=>date,mealToday=localDate,saveMealChanges=()=>{};bcQuickInstall();const api={...bcDates(),attach};bcLife(api).mount();return {set:d=>a71AddContext={date:d},meals:bcMeals(api)}')(win,dom,state,date,d=>followed=d,(_,get)=>{launch=get;return launcher});
 function type(value){
  input.value=value;
  win.bcQuickPreview(input);
 }
 function confirm(value){
  type(value);
  assert.ok(!save.hidden,note.textContent);
  win.bcQuickPreview(input,true);
 }
 confirm('Plan breakfast burrito');
 const rec=()=>Object.values(state.mealEntries)[0];
 assert.equal(rec().name,'Breakfast burrito');
 assert.equal(rec().status,'planned');assert.equal(rec().protein,24);
 api.set(date);
 confirm('I had a breakfast burrito for breakfast');
 assert.equal(rec().status,'eaten');assert.equal(Object.keys(state.mealEntries).length,1);
 assert.equal(rec().calories,420);
 api.set(date);
 type('I had my breakfast burrito');assert.ok(save.hidden);assert.match(note.textContent,/Already/);
 api.set(next);type('I ate a sandwich for lunch');assert.ok(save.hidden);
 type('Plan a sandwich for lunch');assert.ok(toggle.hidden);
 confirm('I had lunch today');assert.equal(advanced,1);
 api.set(date);confirm('Plan eggs for breakfast 2027-01-01');assert.equal(advanced,2);
 const [plan]=api.meals.parse('Plan eggs for breakfast tomorrow',{kind:'meal',date,followDaily:true});
 plan.apply();assert.equal(followed,date);plan.after();assert.equal(followed,next);
 field.value='';formHandlers.input();assert.ok(!launcher.hidden);
 assert.equal(launch().initial,'Spinach, yogurt');assert.equal(launch().date,next);
 key({key:'Enter',preventDefault(){}});assert.ok(launcher.clicked);
 field.value='3';formHandlers.input();assert.ok(launcher.hidden);
 console.log('Nutrition quick entry, date handling and grocery draft handoff passed.');
}
test().catch(e=>{console.error(e);process.exitCode=1});
