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
