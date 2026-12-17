'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {menuNutrition,needsMenuDetails,matchesReference}=require('./menu-nutrition.cjs');
test('published sandwich and medium fry reference handles common brand spelling and exact components',()=>{
 const meal=menuNutrition('spicy chicken sandwich and medium fry from chik fil a');
 assert.deepEqual(meal.nutrition,{source:'estimated',calories:870,protein:33,carbs:89,fat:42});
 assert.equal(meal.reference.catalog,'chick-fil-a');
 assert.equal(matchesReference(meal.nutrition,meal),true);
 assert.equal(matchesReference({...meal.nutrition,source:'user-provided'},meal),false);
 assert.deepEqual(menuNutrition('Chick-fil-A grilled chicken sandwich').nutrition,{source:'estimated',calories:390,protein:28,carbs:45,fat:11});
});
test('never invents sizes, sauces, quantities, modifications, toppings or unknown menu items',()=>{
 for(const text of ['spicy chicken sandwich and fries from Chick-fil-A','2 spicy chicken sandwiches and medium fries from Chick-fil-A','spicy chicken sandwich no bun from Chick-fil-A','spicy chicken sandwich and medium fries and sauce from Chick-fil-A','spicy chicken sandwich and medium fries from another restaurant','chicken rice bowl from Chipotle','Chipotle chicken bowl with white rice and extra cheese','Chipotle chicken bowl white rice and unknown sauce','chipotle chicken bowl with white rice white rice'])assert.equal(menuNutrition(text),null,text);
 assert.equal(needsMenuDetails('chicken rice bowl from Chipotle'),true);
 assert.equal(needsMenuDetails('spicy chicken sandwich and fries from Chick-fil-A'),true);
 assert.equal(needsMenuDetails('homemade soup'),false);
});
test('Chipotle references sum only explicit standard ingredients',()=>{
 const meal=menuNutrition('Chipotle chicken bowl with white rice, black beans and cheese');
 assert.deepEqual(meal.nutrition,{source:'estimated',calories:630,protein:50,carbs:63,fat:20.5});
 assert.deepEqual(meal.reference.items,['chicken','white rice','black beans','cheese']);
});
test('expanded US menu references require exact items, counts, portion types and explicit sides',()=>{
 for(const [input,brand,calories] of [
  ['8 ct nuggets and small fries from Chick-fil-A','chick-fil-a',570],
  ['double double and fries from In-N-Out','in-n-out',970],
  ['Panda Express bowl with orange chicken and fried rice','panda-express',1170],
  ['cup of broccoli cheddar soup and half grilled cheese from Panera Bread','panera',680],
  ['bowl mac and cheese from Panera','panera',980],
  ['single ShackBurger and regular fries from Shake Shack','shake-shack',970]
 ]){const r=menuNutrition(input);assert.equal(r.reference.catalog,brand,input);assert.equal(r.nutrition.calories,calories,input);}
 for(const input of ['nuggets from Chick-fil-A','Panda Express plate with orange chicken and fried rice','Panda Express bowl with orange chicken','double-double animal style from In-N-Out','broccoli cheddar soup from Panera','shackburger from Shake Shack','single ShackBurger with extra cheese from Shake Shack','double-double from In-N-Out and Panera grilled cheese'])assert.equal(menuNutrition(input),null,input);
});
