// node review/active-meals633-test.cjs releases/6.3.3/active-meals633.js
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
async function test(){
 const read=p=>fs.readFileSync(p,'utf8');
 const transform=new Function(read(process.argv[2]||'active-meals633.js').replace('export ','')+';return adaptMeals')();
 const base=fs.existsSync('built633')?read('built633'):(await require('./test633.cjs')()).html;
 const html=base.includes('const bcActiveMeals=bcResponsiveMeals()')?base:transform(base);
 for(const m of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/ig))new vm.Script(m[2]);
 for(const needle of ['id="bc-meal-adjust"','bcActiveMeals.skipButton(selectedMealDate,slot,rec)','bcActiveMeals.markup(selectedMealDate,entries,advice)','bcActiveMeals.home(today,mealDayEntries(state,today))'])assert.equal(html.split(needle).length,2,needle);
 const lines=html.split('\n');
 const block=name=>{
  const i=lines.findIndex(l=>l.startsWith('function '+name+'(')||l.startsWith('const '+name+'='));
  assert.ok(i>=0,name);
  return lines[i].endsWith('{')?lines.slice(i,lines.indexOf('}',i)+1).join('\n'):lines[i];
 };
 const code='mealSlotNames mealTypes mealValidDate validMealType mealDateKey mealSlotLabel mealDayEntries mealTypeOrder mealSlotOrder orderedMealEntries mealDateText mealNumber mealTotals mealMacroText scheduleMealSlot readGoals b53161Qty b53161ValidateRecipe b53161ScaleMacros a71RemovePatch a71UndoPatch bcDates bcMeals bcQuickInstall a71OpenAdd'.split(' ').map(block).join('\n');
 const source=(a,b)=>{const i=html.indexOf(a),j=html.indexOf(b,i);assert.ok(i>0&&j>i,a);return html.slice(i,j)};
 const today='2026-12-31',past='2026-12-30',next='2027-01-01',done=today+'|0',plan=today+'|1';
 const logged={name:'Eggs',mealType:'Breakfast',status:'eaten',protein:10,calories:200};
 const planned={name:'Rice bowl',mealType:'Lunch',status:'planned',protein:20,calories:400,recipe:{servings:2,portion:1,ingredients:[{name:'rice',quantity:2,unit:'cups',category:'Other'}],instructions:''}};
 const original={goals:{protein:40},preferences:{theme:'forest'},mealEntries:{[done]:logged,[plan]:planned},prepMealChecks:{},todoCompletions:{existing:true}};
 const state=structuredClone(original),actions={saves:0,alerts:[]};
 const byId={},button={dataset:{}},note={},toggle={};
 const box={dataset:{},closest:()=>true,querySelector:s=>s==='.primary'?button:s==='small'?note:toggle};
 const field={parentNode:box,closest:()=>box,focus(){this.focused=true}};
 const by=id=>byId[id]??={open:false,showModal(){this.open=true},close(){this.open=false},querySelector(){return field}};
 const document={getElementById:by,querySelector:()=>field};
 const init=[
  'const mealToday=()=>today,localDate=mealToday,esc=String,saveMealChanges=()=>actions.saves++,renderMenu=()=>{},demoUUID=()=>"test",alert=m=>actions.alerts.push(m);',
  'let selectedMealDate=today,b5315MealFilter="all",a71AddContext,a71Source,bcActiveMeals;',
  'const renderHomeDashboard=()=>{},homeGlyph=()=>"";',
  'const window={},a71RenderChooser=()=>{},selectMealDate=()=>{},bcMealLinks={record:(key,rec)=>state.mealEntries[key]=rec};',
  source('const goalFields=[','function readGoals(raw)'),code,source('function b53161RecipeView(','function fillMealEditor('),
  source('function bcResponsiveMeals()','const bcActiveMeals=bcResponsiveMeals()'),
  source('function bcMealSlotTools()','const bcMealSlots=bcMealSlotTools()'),
  'const bcMealSlots=bcMealSlotTools();bcQuickInstall();const bcQuickPreview=window.bcQuickPreview;return {newSession:()=>bcActiveMeals=bcResponsiveMeals(),rows:()=>mealDayEntries(state,today),preview:bcQuickPreview};'
 ].join('\n');
 const {newSession,rows,preview}=new Function('state','today','document','actions',init)(state,today,document,actions);
 let ui=newSession();
 const suggest=()=>ui.suggest(today,rows());
 const reset=()=>{Object.assign(state,structuredClone(original));ui=newSession()};
 assert.equal(suggest().kind,'portion');
 assert.equal(ui.suggest(past,rows()),null);
 assert.match(ui.markup(today,rows()),/30 of 40 g protein/);
 assert.equal(ui.skipButton(next,'1',planned),'');
 assert.equal(ui.skipButton(today,'0',logged),'');
 ui.review();
 assert.ok(by('bc-meal-adjust').open);
 for(const x of ['1 → 1.25','20 → 25','400 → 500','1.25 cups rice','30 → 35 g protein'])assert.ok(by('bc-adjust-detail').innerHTML.includes(x),x);
 assert.deepEqual(state,original);
 by('bc-meal-adjust').close();ui.confirm();
 assert.equal(actions.saves,0);
 ui.review();ui.confirm();
 assert.equal(actions.saves,1);
 assert.deepEqual(state.mealEntries[plan],{...planned,protein:25,calories:500,recipe:{...planned.recipe,portion:1.25}});
 assert.deepEqual(state.mealEntries[done],logged);
 assert.equal(suggest(),null);
 assert.equal(ui.home(today,rows()),'','Accepting a portion never prompts for another right away');
 state.goals={protein:60};
 assert.equal(suggest()?.kind,'portion','A new nutrition goal must reopen the check');
 assert.match(ui.home(today,rows()),/Adjust Rice bowl/);
 ui.dismissToday();
 assert.equal(suggest(),null);
 state.mealEntries[plan].protein=15;
 assert.equal(suggest()?.kind,'portion','Editing a remaining meal also refreshes advice');
 reset();ui.review();state.mealEntries[done].protein=11;ui.confirm();
 assert.equal(actions.alerts.length,1);assert.deepEqual(state.mealEntries[plan],planned);
 for(const change of [
  ()=>state.goals={},()=>state.goals={protein:'40'},()=>state.goals={protein:40,calories:650},
  ()=>state.prepMealChecks[plan]='prepared',()=>delete state.mealEntries[done].protein,
  ()=>state.mealEntries[plan].macroSource='estimated',()=>delete state.mealEntries[plan].recipe.portion,
  ()=>state.mealEntries[plan].recipe.portion=.1,()=>state.mealEntries[plan].fat=NaN
 ]){
  reset();change();assert.equal(suggest(),null,'Dinner remains open, no generic snack for '+String(change));
 }
 reset();state.goals={protein:30};assert.equal(suggest(),null);
 state.goals={protein:25};assert.equal(suggest(),null);
 reset();delete state.mealEntries[done];assert.equal(suggest(),null);
 reset();delete state.mealEntries[plan];
 assert.equal(suggest(),null,'Breakfast by itself is too early even with a known goal');
 assert.equal(ui.home(today,rows()),'');assert.equal(ui.markup(today,rows()),'');
 state.goals={};assert.equal(suggest(),null);
 reset();state.prepMealChecks[plan]='prepared';
 state.mealEntries[today+'|extra-dinner']={name:'Soup',mealType:'Dinner',status:'eaten',protein:5};
 assert.deepEqual(suggest(),{kind:'snack',metric:'protein',total:35,goal:40});
 assert.match(ui.markup(today,rows()),/Room for a snack.*35 of 40 g protein/);
 assert.match(ui.home(today,rows()),/Plan a snack/);
 ui.dismissToday();assert.equal(ui.home(today,rows()),'');assert.equal(ui.markup(today,rows()),'');
 state.mealEntries[done].name='Omelet';assert.equal(suggest().kind,'snack');
 for(const goals of [{protein:35},{protein:34},{}]){
  state.goals=goals;assert.equal(suggest(),null,'No snack without a demonstrated gap or a skip');
 }
 reset();state.goals={};
 state.preferences.skippedMealsByKey={[today+'|extra-dinner']:{rec:{name:'Soup',mealType:'Dinner',status:'planned'}}};
 assert.match(ui.markup(today,rows()),/Plan a snack.*After a skipped meal/);
 ui.dismiss();assert.equal(suggest(),null);
 state.mealEntries[done].name='Omelet';assert.equal(suggest().kind,'snack');
 // Use the actual Add Meal and Quick Add parser, including the plan/log switch.
 ui.review();assert.ok(field.focused&&by('a71-add-dialog').open);
 field.value='Greek yogurt';preview(field);
 assert.match(button.textContent,/Plan · Snack · Greek yogurt/);
 assert.equal(rows().length,2);
 preview(field,true);
 const added=state.mealEntries[today+'|extra-test'];
 assert.equal(added.status,'planned');assert.equal(added.mealType,'Snack');assert.equal(suggest(),null);
 added.status='eaten';added.mealType='Evening snack';assert.equal(suggest(),null);
 reset();state.prepMealChecks[plan]='prepared';
 ui.skip('0');assert.equal(by('bc-meal-adjust').open,false);
 ui.skip('1');assert.equal(by('bc-adjust-confirm').textContent,'Skip meal');
 assert.deepEqual(state.mealEntries[plan],planned);ui.confirm();
 assert.equal(state.mealEntries[plan],undefined);assert.equal(state.prepMealChecks[plan],undefined);
 assert.equal(state.preferences.theme,'forest');assert.deepEqual(state.todoCompletions,original.todoCompletions);
 ui=newSession();assert.ok(ui.skipped(today,'Lunch'));assert.ok(!ui.skipped(past,'Lunch'));
 assert.match(ui.markup(today,rows()),/Skipped · Lunch · Rice bowl.*Undo/);
 assert.deepEqual(suggest(),{kind:'snack',metric:'protein',total:10,goal:40});
 state.goals={protein:9};assert.equal(suggest(),null,'No snack above the goal even after skipping lunch');
 state.goals={protein:40};
 ui.restore(plan);assert.deepEqual(state.mealEntries[plan],planned);assert.equal(state.prepMealChecks[plan],'prepared');
 assert.deepEqual(state.preferences.skippedMealsByKey,{});
 ui.skip('1');ui.confirm();state.mealEntries[plan]={...logged,mealType:'Lunch'};
 ui.restore(plan);
 assert.deepEqual(state.mealEntries[plan],{...logged,mealType:'Lunch'});
 assert.deepEqual(state.mealEntries[today+'|extra-test'],planned);
 assert.deepEqual(state.todoCompletions,original.todoCompletions);
 console.log('Meal suggestions, portion previews, snack Quick Add, skip, restore and stale-plan checks passed.');
}
test().catch(e=>{console.error(e);process.exitCode=1});
