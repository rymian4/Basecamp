// node review/drink-match637-test.cjs releases/6.3.7/drinks-parser637.js releases/6.3.7/drink-presets637.js
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const load=file=>import('data:text/javascript;base64,'+fs.readFileSync(file).toString('base64'));
async function check(){
 const parser=await load(process.argv[2]||'drinks-parser637.js'),catalog=await load(process.argv[3]||'drink-presets637.js');
 // Match the app's isolated planner, which receives only function source.
 const isolated=fn=>new Function('return ('+fn.toString()+')')();
 const parse=isolated(parser.bcDrinkParser),match=isolated(parser.matchDrinkPreset),presets=isolated(catalog.drinkPresets)();
 const today='2026-12-31';
 const home=s=>parse(s,today,today,'oz',true);
 const preset=(phrase,ml)=>{
  const rows=home(phrase);
  assert.equal(rows?.length,1,phrase);
  const row=rows[0],item=match(presets,row.name,row.type);
  assert.ok(item,phrase+' should match');
  assert.equal(row.ml,ml,phrase);
  return item;
 };
 for(const p of presets){
  assert.equal(match(presets,p.name,p.type),p,'Canonical name '+p.name);
  for(const alias of p.aliases||[]){
   assert.equal(match(presets,alias,p.type),p,'Exact alias '+alias);
   assert.equal(preset('12 oz '+alias,355),p,'Quantity first for '+alias);
   assert.equal(preset(alias+' 12 oz',355),p,'Quantity last for '+alias);
  }
  assert.equal(preset('12 oz '+p.name,355),p,'Quick entry for '+p.name);
 }
 const coke=preset('12 oz Coke',355),diet=preset('I had a 12oz can of Diet Coke with lunch',355);
 const zero=preset('Coke Zero 12 oz',355);
 assert.notEqual(coke,diet);assert.notEqual(diet,zero);
 assert.ok(coke.sugar>0&&coke.calories>0);
 assert.equal(diet.sugar,0);assert.equal(zero.sugar,0);
 assert.equal(preset('two 12 fl oz cans of Coca-Cola Zero Sugar',710),zero);
 assert.equal(preset('12 oz Coke 0 Sugar',355),zero);
 assert.equal(preset('20 oz Zero Sugar Coke',591),zero);
 assert.equal(preset('12 oz Diet Dr. Pepper',355).sugar,0);
 assert.equal(preset('20oz Mountain Dew Zero Sugar',591).sugar,0);
 assert.equal(preset('500 ml Diet Pepsi',500).sugar,0);
 assert.equal(preset('330 mL diet soda',330).id,'diet-soda');
 assert.equal(preset('12 oz zero sugar soda',355).id,'zero-soda');
 assert.equal(preset('12 oz diet citrus soda',355).id,'diet-soda');
 const oj=preset('8 oz OJ',237);
 assert.equal(preset('1 cup orange juice',237),oj);
 assert.equal(preset('8 oz 100% orange juice',237),oj);
 assert.notEqual(oj,preset('8 oz juice',237));
 assert.notEqual(oj,preset('8 oz cranberry juice',237));
 assert.equal(home('I drank 8 oz cranberry juice cocktail')[0].type,'juice');
 assert.equal(home('I had 12 oz soda water')[0].type,'sparkling');
 const both=home('I had 12 oz Coke Zero and 8 oz OJ yesterday');
 assert.deepEqual(both.map(r=>match(presets,r.name,r.type)),[zero,oj]);
 assert.ok(both.every(r=>r.date==='2026-12-30'));
 for(const [name,type] of [['Orange juice','soda'],['Diet Coke','coffee'],['Unknown berry-flavored Coke','soda'],['Coke float','soda'],['Diet Coke with ice cream','soda'],['Coke Zero and rum','soda'],['No sugar added apple juice','juice'],['Mystery cherry juice','juice'],['','juice']]){
  assert.equal(match(presets,name,type),null,name);
 }
 for(const s of ['Buy 12 oz Diet Coke','Add 8 oz OJ to my grocery list','Grab two 12oz cans of Diet Coke','12 oz Diet Coke with a pizza','I ate eggs and had juice','Remind me to get Diet Coke','I drank coffee with a sandwich','Habit for drinking 12 oz soda'])assert.equal(home(s),null,s);
 for(const s of ['I drank a can of Diet Coke','I drank 12 oz Coke Zero tomorrow','I drank 12 oz apple juice and cranberry juice','I drank 0 oz OJ'])assert.throws(()=>home(s),Error,s);
 console.log('Drink Quick Add, brand aliases, diet and zero variants, unmatched drinks and food/list routing passed for '+presets.length+' presets.');
}
check().catch(e=>{console.error(e);process.exitCode=1});
