'use strict';
// Use the production editor compilation in CI. This fixture replaces only the
// drink lookup, HTML shell and non-nutrition domains, never planner data.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
async function check(){
 let html;
 if(fs.existsSync('built637'))html=fs.readFileSync('built637','utf8');
 else if(fs.existsSync('built636')){
  const install=new Function(fs.readFileSync('drink-totals637.js','utf8').replace('export ','')+';return integrateDrinkTotals')();
  html=install(fs.readFileSync('built636','utf8'));
 }else html=(await require('./test637.cjs')()).html;
 for(const m of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi))new vm.Script(m[2]);
 const lines=html.split('\n');
 const get=(name)=>{
  const start=lines.findIndex(l=>l.startsWith('function '+name+'(')||l.startsWith('const '+name+'='));
  assert.ok(start>=0,name);return lines[start].endsWith('{')?lines.slice(start,lines.indexOf('}',start)+1).join('\n'):lines[start];
 };
 const names='mealSlotNames mealValidDate mealShift mealDateText validMealType mealSlotLabel mealTypeOrder mealSlotOrder orderedMealEntries mealDayEntries mealTotals mealMacroText mealNumber b5315MacroGrid mealTotalsMarkup bcIntakeTotals renderMealHistory overviewDay insightsPeriod moduleWidgetData b53172Metrics b53172NutritionData a75Metrics a75NutritionRows a75NutritionStats a75NutritionData b53161ValidateRecipe b53161ScaleMacros bcResponsiveMeals';
 const root={innerHTML:'',querySelectorAll:()=>[]},query={value:''},filter={value:''};
 const document={getElementById:id=>({'b533-meal-history-query':query,'b533-meal-history-filter':filter,'meal-history-list':root})[id]};
 const today='2026-12-31',yesterday='2026-12-30',prior='2026-12-29',previous='2026-12-28';
 const meal={name:'Oats',mealType:'Breakfast',status:'eaten',calories:300,protein:10,carbs:45,fat:5};
 const dinner={name:'Rice bowl',mealType:'Dinner',status:'planned',calories:500,protein:20,carbs:40,fat:10,recipe:{portion:1,servings:1,ingredients:[],instructions:''}};
 const soda={name:'Cola',ml:355,calories:140,protein:0,fat:0,carbs:39,sugar:39,macroSource:'estimated'};
 const diet={...soda,name:'Diet Cola',calories:0,carbs:0,sugar:0};
 const juice={name:'Juice',ml:210,calories:75,sugar:15,macroSource:'user-provided'};
 const state={
  goals:{calories:1000},todoCompletions:{h:'marked'},mealEntries:{
   [today+'|0']:meal,[today+'|3']:dinner,[yesterday+'|0']:meal,[previous+'|0']:meal
  },beverages:new Map([[today,[soda]],[yesterday,[soda]],[prior,[diet]],[previous,[juice]]])
 };
 const original=structuredClone(state);
 const guard=lines.find(l=>l.includes("v6ModulePref('nutrition').hidden.includes('totals')?bcDrinks.summary"));
 assert.ok(guard,'Fluid controls outer condition');
 const expr=guard.slice(guard.indexOf('+(')+1,guard.indexOf("+'<div"));
 const runtime=new Function('state','today','document',[
  'const bcDrinks={nutrition:(date,p=state)=>p.beverages.get(date)||[],nutritionByDate:(p=state)=>p.beverages,summary:()=>"<fluids>"};',
  'const bcCollections={grouped:()=>false},readGoals=g=>g,b533Bar=()=>"",esc=String,mealToday=()=>today,homeGlyph=()=>"",bcMealSlots={missing:()=>[]};',
  'const habitTrackerStats=()=>({total:0,completed:0,missed:0}),homeWorkoutStats=()=>({status:"empty",done:0,total:0}),homeWorkoutFor=()=>null,healthDisplayMetrics=[];',
  'let selectedMealDate=today,b53186ExpandedDate="",b53186PlanExpanded=false;',
  names.split(' ').map(get).join('\n'),
  'function daily(date,hide=false){selectedMealDate=date;const entries=mealDayEntries(state,date),v6ModulePref=()=>({hidden:hide?["totals"]:[]});return (hide?"":mealTotalsMarkup(entries))+'+expr+'}',
  'return {daily,day:overviewDay,stats:a75NutritionData,period:insightsPeriod,history:renderMealHistory,widget:moduleWidgetData,trend:b53172NutritionData,advice:bcResponsiveMeals()};'
 ].join('\n'))(state,today,document);
 const {daily,day,stats,period,history,widget,trend,advice}=runtime;
 let rendered=daily(today);
 assert.match(rendered,/1\/2 meals/);
 assert.match(rendered,/Includes drink estimates/);
 assert.match(rendered,/<strong>440<\/strong>/);
 assert.match(rendered,/<strong>940<\/strong>/,'Full day plan includes the drink once');
 assert.match(rendered,/<strong>84<\/strong>/);
 assert.match(daily(previous),/Some nutrition values are missing/);
 assert.match(daily(prior),/1 drink/);
 assert.match(daily(prior),/<strong>0<\/strong>/,'Diet soda 0 is a known value');
 for(const date of [today,yesterday,prior,previous,'2026-12-25'])for(const hide of [true,false])
  assert.equal(daily(date,hide).split('<fluids>').length,2,'One fluid control per day');
 const d=day(state,today),alone=day(state,prior);
 assert.equal(d.totals.calories.value,440);
 assert.equal(d.totals.carbs.value,84);
 assert.equal(d.eaten.length,1);assert.equal(d.meals.length,2);
 const w=widget('meals',d);
 assert.equal(w.logged,1);assert.equal(w.remaining,1);assert.equal(w.target.name,'Rice bowl');
 assert.equal(w.macros[0].value,'≈440 kcal');assert.equal(w.macros[0].partial,false);
 const single=widget('meals',alone);
 assert.equal(single.macros[0].value,'≈0 kcal');assert.equal(single.logged,0);
 assert.equal(widget('meals',day(state,previous)).macros.find(r=>r.key==='protein').partial,true);
 const range=stats(state,today,7);
 assert.equal(range.todayRow.values.calories.value,440);
 assert.equal(range.current.loggedDays,2);
 assert.equal(range.current.eaten,2);
 assert.equal(range.current.stats.calories.knownDays,2);
 assert.equal(range.current.stats.calories.mean,407.5);
 assert.equal(range.current.stats.protein.knownDays,1);
 const week=period(state,today,7);
 assert.equal(week.averages.calories.days,3);assert.equal(week.averages.carbs.days,2);
 const report=trend(week.rows,[],today,state.goals);
 assert.equal(report.loggedDays,3);assert.equal(report.stats.calories.mean,407.5);
 assert.equal(report.stats.protein.knownDays,1);
 const other={...state,beverages:new Map()};
 assert.equal(day(other,today).totals.calories.value,300);
 assert.equal(stats(other,today,7).current.stats.calories.mean,300);
 history();assert.match(root.innerHTML,/1 drink · ≈0 kcal/);assert.match(root.innerHTML,/≈440 kcal/);
 query.value='diet cola';history();assert.match(root.innerHTML,/Diet Cola/);assert.doesNotMatch(root.innerHTML,/Rice bowl/);
 filter.value='planned';history();assert.doesNotMatch(root.innerHTML,/Diet Cola/);
 assert.deepEqual(state,original,'Rendering and reports are read-only');
 // The 125 calorie increase fits the meal-only plan but not after the soda.
 assert.equal(advice.suggest(today,d.meals)?.kind,'snack');
 state.beverages.set(today,[diet]);
 assert.equal(advice.suggest(today,d.meals)?.kind,'portion');
 state.beverages.set(today,[soda,soda]);
 assert.equal(advice.suggest(today,d.meals),null);
 state.beverages.delete(today);
 assert.equal(day(state,today).totals.calories.value,300);
 assert.equal(advice.suggest(today,d.meals)?.kind,'portion');
 console.log('Drink nutrition passed daily totals, date history, Home, progress, goal checks, partial values, edits and removal.');
}
check().catch(e=>{console.error(e);process.exitCode=1});
