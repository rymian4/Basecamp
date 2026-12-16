'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const source = readFileSync(join(__dirname, '..', 'alpha-codec.js'));
const modulePromise = import('data:text/javascript;base64,' + source.toString('base64'));
const invalid = {code: 'planner-invalid'};
const oversize = {code: 'planner-size'};

function fixture() {
  const exercise = {kind: 'workout', templateId: 'upper', extra: {items:['keep']}};
  const week = [exercise, null, {kind:'rest'}, exercise, null, null, null];
  const recipe = {servings:2, portion:1, instructions:'Serve ☀️', ingredients:[{name:'Milk', unit:'cup', quantity:2, category:'Dairy'}]};
  const meal = {name:'Oats', mealType:'Breakfast', recipe, components:[{kind:'recipe', amount:1, record:{name:'Oat mix', recipe}}]};
  return {
    menu:{}, groceries:[], healthSnapshot:{exportedAt:'2026-12-12', days:[{steps:8802}]},
    trainingPrograms:{a:{id:'a', name:'Two weeks', goalIds:['goal-a'], weeks:[week,[...week].reverse()]}},
    mealWeekPlans:{b:{id:'b', name:'Simple', days:[[meal],[],[meal],[],[],[],[]], future:'keep'}},
    mealEntries:{'2026-12-17|extra-a':{...meal, status:'eaten'}},
    workoutLogs:{'2026-12-17':{sets:{upper:[null,{weight:100, reps:8, done:true}]}}},
    extension:{mealWeekPlans:{b:{days:[{items:[123]}]}}, weeks:[1,2], items:[{items:['keep']}], 'a.b': true}
  };
}

test('Both reusable schedules survive a Firestore-shaped read and write without mutating inputs', async()=>{
  const {encodePlanner, decodePlanner, validateWrite} = await modulePromise;
  const original = fixture(), wire = encodePlanner(original);
  assert.deepEqual(wire.trainingPrograms.a.weeks[0], {items:original.trainingPrograms.a.weeks[0]});
  assert.deepEqual(wire.mealWeekPlans.b.days[1], {items:[]});
  assert.deepEqual(wire.extension, original.extension);
  assert.deepEqual(wire.healthSnapshot, original.healthSnapshot);
  assert.deepEqual(wire.workoutLogs, original.workoutLogs);
  assert.ok(validateWrite(wire)>0);
  const app = decodePlanner(JSON.parse(JSON.stringify(wire)));
  assert.deepEqual(app, original);
  assert.deepEqual(encodePlanner(app), wire);
  app.mealWeekPlans.b.days[0][0].recipe.ingredients[0].quantity = 100;
  app.extension.items[0].items.push('change');
  wire.trainingPrograms.a.weeks[0].items[0].templateId = 'other';
  assert.deepEqual(original, fixture());
  assert.deepEqual(wire.mealWeekPlans.b.days[0].items,original.mealWeekPlans.b.days[0]);
  assert.deepEqual(wire.extension,original.extension);
  assert.deepEqual(app.trainingPrograms, original.trainingPrograms);
});

test('Legacy planners remain unchanged. Missing maps stay absent. Empty days and rest days survive.',async()=>{
  const {encodePlanner,decodePlanner,validateWrite}=await modulePromise;
  const empty = {menu:{}, groceries:[], prep:[], progress:[], todoItems:{a:{days:[1,2,3]}}};
  for(const data of [empty,{...empty,trainingPrograms:{},mealWeekPlans:{}},{...empty,trainingPrograms:{rest:{weeks:[Array(7).fill({kind:'rest'})]}},mealWeekPlans:{empty:{days:Array.from({length:7},()=>[])}}}]){
    assert.deepEqual(decodePlanner(encodePlanner(data)),data);
    assert.ok(validateWrite(encodePlanner(data))>0);
  }
  assert.deepEqual(encodePlanner(empty),empty);
});

test('Only the two supported paths accept nested arrays. Reject mixed formats or lossy wrappers.', async()=>{
  const {encodePlanner,decodePlanner,validateWrite}=await modulePromise;
  const local=fixture(),wire=encodePlanner(local);
  assert.throws(()=>encodePlanner(wire),invalid);
  assert.throws(()=>decodePlanner(local),invalid);
  assert.throws(()=>validateWrite(local),invalid);
  for(const row of [{items:[],extra:true},{days:[]},{items:null},null,{items:[null]},[]]){
    const data=structuredClone(wire);
    data.mealWeekPlans.b.days[0]=row;
    assert.throws(()=>decodePlanner(data),invalid);
    assert.throws(()=>validateWrite(data),invalid);
  }
  for(const data of [{days:[[]]}, {other:{trainingPrograms:{a:{weeks:[[1]]}}}}, {mealEntries:{a:{components:[[1]]}}}, {mealWeekPlans:{b:{...local.mealWeekPlans.b,days:[[{name:'A',parts:[[]]}],[],[],[],[],[],[]]}}}]){
    assert.throws(()=>encodePlanner(data),invalid);
  }
});

test('Schedule constraints follow the editors, including twelve weeks and twenty meals per day',async()=>{
  const {encodePlanner,decodePlanner}=await modulePromise;
  const plan=fixture(),week=plan.trainingPrograms.a.weeks[0],meal=plan.mealWeekPlans.b.days[0][0];
  plan.trainingPrograms.a.weeks=Array(12).fill(week);
  plan.mealWeekPlans.b.days[0]=Array(20).fill(meal);
  assert.deepEqual(decodePlanner(encodePlanner(plan)),plan);
  for(const bad of [null,[],{a:{}},{a:{weeks:[]}},{a:{weeks:Array(13).fill(week)}},{a:{weeks:[week.slice(1)]}},{a:{weeks:[[{},...week.slice(1)]]}},{a:{weeks:[[{kind:'workout'},...week.slice(1)]]}},{a:{id:'different',weeks:[week]}}]){
    assert.throws(()=>encodePlanner({trainingPrograms:bad}),invalid);
  }
  for(const bad of [null,[],{a:{}},{a:{days:[]}},{a:{days:[[],[],[],[],[],[],Array(21).fill(meal)]}},{a:{days:[[{name:' '}],[],[],[],[],[],[]]}}]){
    assert.throws(()=>encodePlanner({mealWeekPlans:bad}),invalid);
  }
});

test('No silent coercion of unsupported values, ambiguous keys, sparse arrays or cycles',async()=>{
  const {encodePlanner,decodePlanner,validateWrite}=await modulePromise;
  const cycle={};cycle.a=cycle;
  let invoked=false;
  const getter=Object.defineProperty({},'data',{get(){invoked=true;return true},enumerable:true});
  const odd=Object.assign([],{custom:true});
  for(const value of [NaN,Infinity,2**54,undefined,()=>1,new Date(),new Map(),1n,'\udc00',Symbol(),Object.create({}),new Array(4),odd,cycle,getter,JSON.parse('{"__proto__":{}}'),{constructor:2},{prototype:1},{__unsafe__:1},{[Symbol()]:1}]){
    for(const check of [encodePlanner,decodePlanner,validateWrite])assert.throws(()=>check({nested:{value}}),invalid);
  }
  assert.equal(invoked,false);
  for(const data of [null,[],1])assert.throws(()=>validateWrite(data),invalid);
});

test('Bound depth, UTF-8 field paths and total encoded size with headroom for metadata',async()=>{
  const {encodePlanner,decodePlanner,validateWrite}=await modulePromise;
  const ok={note:'🧗'.repeat(230000)};
  assert.ok(validateWrite(ok)>920000);
  const tooLarge={note:'🧗'.repeat(250000)};
  assert.throws(()=>validateWrite(tooLarge),oversize);
  assert.throws(()=>encodePlanner(tooLarge),oversize);
  assert.deepEqual(decodePlanner(tooLarge),tooLarge); // The preview can still read a large planner.
  assert.throws(()=>validateWrite({['é'.repeat(800)]:1}),invalid);
  assert.throws(()=>validateWrite({['a'.repeat(800)]:{['b'.repeat(700)]:1}}),invalid);
  let nested={};
  for(let i=1;i<20;i++)nested={x:nested};
  assert.ok(validateWrite(nested)>0);
  assert.throws(()=>validateWrite({x:nested}),invalid);
  const data=fixture();
  data.mealWeekPlans.b.days[0][0].nested=nested;
  assert.throws(()=>encodePlanner(data),invalid);
});
