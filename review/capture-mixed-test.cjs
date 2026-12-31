// node review/capture-mixed-test.cjs releases/6.3.0
// Real quick-action routing with the planner's date, meal, habit and training helpers.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const dir=process.argv[2]||(fs.existsSync('capture-core.js')?'.':'releases/6.3.0');
const raw=fs.existsSync('editor')?fs.readFileSync('editor','utf8'):JSON.parse(fs.readFileSync('planner-6.1.15.json','utf8')).editor;
const lines=raw.split('\n');
function helper(name){
 const i=lines.findIndex(s=>s.startsWith('function '+name+'(')||s.startsWith('const '+name+'='));
 assert.ok(i!==-1,'Missing planner helper '+name);
 if(lines[i].endsWith('['))return lines.slice(i,lines.indexOf('];',i)+1).join('\n');
 if(lines[i].endsWith('{'))return lines.slice(i,lines.indexOf('}',i)+1).join('\n');
 return lines[i];
}
const dependencies=[
 'mealValidDate mealShift mealDateText mealSlotNames mealSlotLabel mealSlotOrder mealDateKey mealTypeOrder orderedMealEntries mealDayEntries mealMacroText mealNumber validMealType',
 'a610Monday a72Snapshot a72DateAllowed a72Norm a72Preview a72ApplyPreview a72NewSlot a72AppendOrder a72MovePatch a72Record a73SourceRecord a74IsPrepared a74Norm a74Consolidate a74Unit a74Recipe a74BatchPatch b53161Qty b53161ValidateRecipe b53161ScaleMacros b53162PrepSignature b53162PrepRows',
 'todoOrdinal todoKey todoDateValid todoDue recurringCompletionDay recurringNextDate changeTodoCompletionModel todoOccurrences todoTime todoScheduleText habitLogStatus setHabitLogModel matchesScheduledScope scheduledList a94GroceryUpsert activeCustomList',
 'a82ValidSleep a82SleepText a82SleepQuality b5310CheckinOptions a83BodyDefs a83BodyMetric a83ParseBody a83BodyFactor a83BodyValid a83BodyInput',
 'a643ReplaceReason b53142HasActual hasPerformanceValue a610SlotTitle a610Slot a610RestFor a610Map a610DateAllowed a610Protected a610Occupied a610FindMovable a610MovePatch homeWorkoutFor homeWorkoutStats isNonWorkoutDay'
].join(' ').split(' ').map(helper).join('\n');
const src=['capture-core','meal-actions','life-actions','fitness-actions'].map(n=>fs.readFileSync(path.join(dir,n+'.js'),'utf8').replaceAll('export function ','function ')).join('\n');
const today='2026-12-31',tomorrow='2027-01-01';
const state={
 todoItems:{nac:{id:'nac',title:'Take NAC',type:'habit',date:'2026-12-30',interval:1,frequency:'days',days:[],listId:'builtin-habits',category:'Morning',time:''}},
 groceries:[],mealEntries:{},workoutLogs:{[tomorrow]:{title:'Push',exercises:[{id:'e1',name:'Bench press',sets:3,reps:'10',block:'Lift',rest:'60 sec'}],sets:{}}},
 dailyCheckins:{[today]:{note:'Preserve me'}},bodyMeasurements:{[today]:{waistIn:32}}
};
const scaffold=[
 'let n=0;const demoUUID=()=>String(++n),clone=structuredClone,localDate=()=>today,mealToday=localDate;',
 'const workoutTimer={running:false},isUntouchedTemplate=()=>false,dayForDate=d=>d;',
 'const a6411Prefs=()=>({weight:"lb",length:"in"}),todoWeekdayNames=["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];',
 'const customLists=p=>Object.values(p.customLists||{}),listEntries=(p,id)=>Object.values(p.customListEntries||{}).filter(x=>x.listId===id);',
 'const document={getElementById:()=>null,querySelector:()=>null};'
].join('\n');
const engine=new Function('state','today',[scaffold,dependencies,src,
 'const api=bcDates();api.meals=bcMeals(api);api.fitness=bcFitness(api);api.life=bcLife(api);api.wellness=bcWellness(api);api.life.mount();return bcCapturePlan(api);'
].join('\n'))(state,today);
function preview(text){
 const before=structuredClone(state);
 const actions=engine.plan(text,{kind:'home'});
 assert.deepEqual(state,before,'Preview changed the planner for '+text);
 assert.ok(actions.every(a=>a.label&&typeof a.apply==='function'));
 return actions;
}
function apply(rows){for(const r of rows)r.apply()}
const mixed=preview('I had two eggs for breakfast, took my NAC, and need to pick up dog food tomorrow.');
assert.equal(mixed.length,3);
apply(mixed);
assert.equal(state.groceries[0].name,'Dog food');
assert.equal(state.groceries[0].date,tomorrow);
assert.ok(state.todoCompletions['nac|'+today]);
const [key]=Object.keys(state.mealEntries);
assert.ok(key.startsWith(today+'|'));
assert.deepEqual(state.mealEntries[key],{name:'Two eggs',notes:'',mealType:'Breakfast',status:'eaten'});
const wellness=preview('Slept 7 hours, feeling good, a little sore, weighed 171.4 lb.');
assert.equal(wellness.length,4);
apply(wellness);
assert.equal(state.dailyCheckins[today].sleepMinutes,420);
assert.equal(state.dailyCheckins[today].mood,'Good');
assert.equal(state.dailyCheckins[today].soreness,'Mild');
assert.equal(state.dailyCheckins[today].note,'Preserve me');
assert.equal(state.bodyMeasurements[today].weightLb,171.4);
assert.equal(state.bodyMeasurements[today].waistIn,32);
const partial=preview('Plan turkey wraps for lunch tomorrow; call the suit guy Friday at 2pm, high priority; pick up apples');
assert.equal(partial.length,3);
apply(partial.slice(0,2));
assert.equal(state.groceries.length,1);
const task=Object.values(state.todoItems).find(x=>x.type==='task');
assert.equal(task.priority,'high');assert.equal(task.date,tomorrow);assert.equal(task.time,'14:00');
const trip=preview('I’m traveling Thursday through Sunday.');
assert.ok(trip.find(a=>a.selected===false&&a.label.includes('NAC')));
apply(trip.filter(a=>a.selected!==false));
assert.ok(!state.todoItems.nac.pauseDates);
assert.equal(state.workoutLogs['2027-01-04'].title,'Push');
assert.ok(state.trainingRestDays[tomorrow]);
assert.equal(Object.entries(state.mealEntries).find(([k])=>k.startsWith('2027-01-05|'))[1].name,'Turkey wraps');
assert.equal(state.mealEntries[key].status,'eaten');
apply(trip.filter(a=>a.selected===false));
assert.deepEqual(state.todoItems.nac.pauseDates,['2027-01-01','2027-01-02','2027-01-03']);
assert.throws(()=>preview('I ate toast for breakfast tomorrow'),/future/);
assert.throws(()=>preview('I took my NAC tomorrow'),/future/);
console.log('Mixed Home capture, partial confirmation, travel and wellness passed.');
