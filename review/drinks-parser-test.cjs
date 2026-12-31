// node review/drinks-parser-test.cjs releases/6.3.2/drinks-parser.js
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const src=fs.readFileSync(process.argv[2]||'drinks-parser.js','utf8');
const parse=new Function(src.replace('export ','')+';return bcDrinkParser')();
const today='2026-12-31',chosen='2026-12-28';
const drink=(s,u='oz')=>parse(s,chosen,today,u);
const row=(name,type,ml,date=chosen)=>({name,type,ml,date});
const water=ml=>row('Water','water',ml);
for(const [s,expected] of [
 ['I drank 16 oz water',water(473)],['I had a 12oz Coke',row('Coke','soda',355)],
 ['two 16.9 oz bottles of water',water(1000)],['500 ml of sparkling water',row('Sparkling Water','sparkling',500)],
 ['24 oz',water(710)],['24',water(710)],['water 1L',water(1000)],['1,000 mL',water(1000)],
 ['2 x 16 fl oz of water',water(946)],['2 cans of 12oz Diet Coke',row('Diet Coke','soda',710)],
 ['2 bottles of water 16 oz each',water(946)],['12 oz x 2 soda',row('Soda','soda',710)],
 ['a pint of beer',row('Beer','alcohol',473)],['half a gallon of water',water(1893)],
 ['one and a half liters of water',water(1500)],['½ cup of milk',row('Milk','milk',118)],
 ['1 1/2 cups of apple juice',row('Apple Juice','juice',355)],['1½ cups of tea',row('Tea','tea',355)],
 ['I had 8 oz coffee yesterday',row('Coffee','coffee',237,'2026-12-30')],
 ['I just had 12 fl. oz. of black coffee with breakfast.',row('Black Coffee','coffee',355)],
 ['I drank 500 ml of Gatorade today',row('Gatorade','sports',500,today)],
 ['330 ml LaCroix',row('LaCroix','sparkling',330)],['12 oz Dr. Pepper',row('Dr. Pepper','soda',355)],
 ['16 oz protein shake',row('Protein Shake','other',473)],['I drank 300ml kombucha',row('Kombucha','other',300)],
 ['2 cups of green tea on 2024-02-29',row('Green Tea','tea',473,'2024-02-29')]
])assert.deepEqual(drink(s),[expected],s);
assert.deepEqual(drink('350','ml'),[water(350)]);
assert.deepEqual(drink('12 oz Coke Zero and 8 oz of water'),[row('Coke Zero','soda',355),water(237)]);
assert.deepEqual(drink('12 oz water yesterday, 8 oz tea today'),[row('Water','water',355,'2026-12-30'),row('Tea','tea',237,today)]);
assert.deepEqual(parse('8 oz coffee yesterday','2026-01-01','2026-01-01','ml'),[row('Coffee','coffee',237,'2025-12-31')]);
for(const s of ['','I ate a peach','Log 8 oz salmon','8 oz steak','I had a 12oz burger','2 cups of rice','12 oz flour','10 oz of tofu','coffee cake','buy milk','Add water to my grocery list','Remind me to drink water','3 sets of 100 jump rope swings','180 lb','I slept 7 hours'])assert.equal(drink(s),null,s);
for(const s of ['water','I drank a glass of water','two bottles of water','2 cans of Coke','8-16 oz water','0oz water','-12 oz water','12 oz tea or 16 oz coffee','12 oz water and tea','300 ml of water 8 oz','2 waters','I want to drink 16 oz of water','I did not drink 8 oz tea','I drank 12 oz water tomorrow','water 12 oz on Monday','10oz water last week','12 oz water 2027-01-01','water 4 oz 2026-02-29','11 L water','12 oz '+('x'.repeat(65))+' tea'])assert.throws(()=>drink(s),Error,s);
assert.throws(()=>parse('water 12 oz','2027-01-01',today,'oz'));
const home=s=>parse(s,today,today,'oz',true);
for(const s of ['add coffee to my list','need to get milk tomorrow','log coffee habit','buy 1L water','I had a protein shake','I had coffee cake','24','12 oz', 'schedule coffee tomorrow at 9'])assert.equal(home(s),null,s);
assert.equal(home('I drank 12 oz pop')[0].type,'soda');
assert.equal(home('I had a 12oz Fanta')[0].type,'soda');
assert.equal(home('I had 8 oz of matcha')[0].type,'tea');
console.log('Drink amounts, dates, categories, lists, food exclusions and ambiguity checks passed.');
