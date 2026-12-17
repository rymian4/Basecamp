'use strict';
// Small, versioned US menu references, not an exhaustive or live restaurant database.
// Sources checked 2026-12-16. Values are calories, protein g, carbohydrate g, fat g.
const REFERENCES={
 'chick-fil-a':{name:'Chick-fil-A',url:'https://www.chick-fil-a.com/nutrition-allergens',checkedAt:'2026-12-16'},
 chipotle:{name:'Chipotle',url:'https://www.chipotle.com/content/dam/chipotle/menu/nutrition/US-Nutrition-Facts-Paper-Menu-3-2025.pdf',checkedAt:'2026-12-16'}
};
const CFA={
 'spicy chicken sandwich':[450,28,44,18],
 'chicken sandwich':[420,29,41,16],
 'grilled chicken sandwich':[390,28,45,11],
 'medium fries':[420,5,45,24]
};
const CHIPOTLE={
 'white rice':[210,4,40,4],'brown rice':[210,4,36,6],
 'black beans':[130,8,22,1.5],'pinto beans':[130,8,21,1.5],
 'chicken':[180,32,0,7],'steak':[150,21,1,6],'barbacoa':[170,24,2,7],
 'carnitas':[210,23,0,12],'sofritas':[150,8,9,10],
 'fajita vegetables':[20,1,5,0],'fresh tomato salsa':[25,0,4,0],
 'corn salsa':[80,3,16,1.5],'green salsa':[15,0,4,0],'red salsa':[30,0,4,0],
 'cheese':[110,6,1,8],'sour cream':[110,2,2,9],'guacamole':[230,2,8,22],
 'queso blanco':[120,5,4,9]
};
function clean(input){
 return typeof input==='string'?input.toLowerCase().replace(/chick[\s-]*fil[\s-]*a|chik[\s-]*fil[\s-]*a/g,'chick-fil-a')
  .replace(/[’']/g,'').replace(/\bwaffle (?:potato )?fries\b/g,'fries').replace(/\bfry\b/g,'fries').replace(/\s+/g,' ').trim():'';
}
function result(brand,keys,catalog){
 const [calories,protein,carbs,fat]=keys.reduce((a,k)=>a.map((v,i)=>v+catalog[k][i]),[0,0,0,0]);
 return {reference:{catalog:brand,...REFERENCES[brand],items:keys},nutrition:{source:'estimated',calories,protein,carbs,fat}};
}
function menuNutrition(input){
 const s=clean(input);
 // Do not match partial orders, custom quantities, unlisted sauces/sides, or modifications.
 if(/\bchick-fil-a\b/.test(s)&&!/\bchipotle\b/.test(s)){
  const words=s.replace(/\b(?:from|at) chick-fil-a\b|\bchick-fil-a\b/g,' ').replace(/\b(?:a|an|the|one)\b/g,' ').trim();
  const items=words.split(/\s*(?:,|\band\b|\bplus\b|&)\s*/).map(k=>k.trim().replace(/\s+/g,' '));
  if(items.length&&items.length<=3&&new Set(items).size===items.length&&items.every(k=>Object.hasOwn(CFA,k)))return result('chick-fil-a',items,CFA);
 }
 if(/\bchipotle\b/.test(s)&&/\bbowl\b/.test(s)&&!/\bchick-fil-a\b/.test(s)){
  let remaining=s.replace(/\b(?:from|at) chipotle\b|\bchipotle\b|\bburrito bowl\b|\bbowl\b|\b(?:with|and|a|an|the|one)\b/g,' ')
   .replace(/[,;&+]/g,' ').replace(/\s+/g,' ').trim();
  const keys=[],options=Object.keys(CHIPOTLE).sort((a,b)=>b.length-a.length);
  while(remaining){
   const k=options.find(x=>remaining===x||remaining.startsWith(x+' '));
   if(!k||keys.includes(k))return null;
   keys.push(k);remaining=remaining.slice(k.length).trim();
  }
  // A bowl description needs both an explicit protein and rice choice, and lists
  // only what the user actually names; no implied toppings.
  if(keys.some(k=>['chicken','steak','barbacoa','carnitas','sofritas'].includes(k))&&keys.some(k=>['white rice','brown rice'].includes(k))&&keys.length<=12)return result('chipotle',keys,CHIPOTLE);
 }
 return null;
}
function needsMenuDetails(input){
 const s=clean(input);
 return !menuNutrition(input)&&(/\bchipotle\b/.test(s)&&/\bbowl\b/.test(s)||/\bchick-fil-a\b/.test(s)&&(/\bfries\b/.test(s)&&!/\b(?:small|medium|large)\b/.test(s)||/\b(?:combo|meal)\b/.test(s)));
}
function matchesReference(nutrition,ref){
 return !!(nutrition&&ref&&nutrition.source==='estimated'&&['calories','protein','carbs','fat'].every(k=>nutrition[k]===ref.nutrition[k]));
}
module.exports={menuNutrition,needsMenuDetails,matchesReference};
