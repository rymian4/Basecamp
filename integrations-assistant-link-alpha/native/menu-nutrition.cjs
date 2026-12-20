'use strict';
// Small, versioned US menu references, not an exhaustive or live restaurant database.
// Sources checked 2026-12-16. Values are calories, protein g, carbohydrate g, fat g.
const REFERENCES={
 'chick-fil-a':{name:'Chick-fil-A',url:'https://www.chick-fil-a.com/nutrition-allergens',checkedAt:'2026-12-16'},
 'in-n-out':{name:'In-N-Out',url:'https://www.in-n-out.com/menu/nutrition-info',checkedAt:'2026-12-16'},
 'panda-express':{name:'Panda Express',url:'https://www.pandaexpress.com/nutritioninformation',checkedAt:'2026-12-16'},
 panera:{name:'Panera Bread',url:'https://www.panerabread.com/content/dam/panerabread/documents/c10-26-nutrition-guide.pdf',checkedAt:'2026-12-16'},
 'shake-shack':{name:'Shake Shack',url:'https://shakeshack.com/nutritionandallergeninfo',checkedAt:'2026-12-16'},
 chipotle:{name:'Chipotle',url:'https://www.chipotle.com/content/dam/chipotle/menu/nutrition/US-Nutrition-Facts-Paper-Menu-3-2025.pdf',checkedAt:'2026-12-16'}
};
const CFA={
 'spicy chicken sandwich':[450,28,44,18],
 'chicken sandwich':[420,29,41,16],
 'grilled chicken sandwich':[390,28,45,11],
 'medium fries':[420,5,45,24],'small fries':[320,4,35,19],'large fries':[600,7,65,35],
 '8 count nuggets':[250,27,11,11],'12 count nuggets':[380,40,16,17],'30 count nuggets':[950,100,41,43],
 '8 count grilled nuggets':[130,25,1,3],'12 count grilled nuggets':[200,38,2,4.5],
 '2 count chick-n-strips':[200,19,11,9],'3 count chick-n-strips':[310,29,16,14],'4 count chick-n-strips':[410,39,22,19]
};
const INNOUT={'double-double':[610,34,42,34],cheeseburger:[430,20,40,21],hamburger:[360,16,38,16],fries:[360,6,49,15]};
const PANDA={'orange chicken':[560,19,63,25],'grilled teriyaki chicken':[280,38,13,9],'beijing beef':[480,14,46,27],'chow mein':[520,14,89,12],'fried rice':[610,15,109,13],'3 cream cheese rangoons':[190,5,24,8]};
const PANERA={'cup broccoli cheddar soup':[280,8,17,20],'bowl broccoli cheddar soup':[420,12,25,31],'broccoli cheddar soup bread bowl':[930,29,152,23],'half grilled cheese':[400,16,37,21],'whole grilled cheese':[810,32,74,42],'half smokehouse bbq chicken':[410,22,56,11],'half grilled chicken avocado blt':[470,24,33,27],'whole grilled chicken avocado blt':[940,48,66,55],'cup chicken noodle soup':[120,10,14,3],'chicken noodle soup bread bowl':[770,30,150,5],'bowl mac-and-cheese':[980,32,68,64]};
const SHAKE={'single shackburger':[500,29,26,30],'double shackburger':[760,51,27,48],'single smokeshack':[600,36,28,38],'double smokeshack':[860,58,28,56],'single hamburger':[370,25,24,18],'double hamburger':[560,44,24,30],'single cheeseburger':[440,29,25,24],'double cheeseburger':[700,51,25,42],'regular fries':[470,6,63,22],'cheese fries':[710,12,64,44]};
const CATALOGS={'chick-fil-a':CFA,'in-n-out':INNOUT,'panda-express':PANDA,panera:PANERA,'shake-shack':SHAKE};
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
  .replace(/[’']/g,'').replace(/\bwaffle (?:potato )?fries\b/g,'fries').replace(/\bfry\b/g,'fries').replace(/\bin[ -]+(?:n|and)[ -]+out\b/g,'in-n-out').replace(/\bpanda[ -]+express\b/g,'panda-express').replace(/\bpanera bread\b/g,'panera').replace(/\bshake[ -]+shack\b/g,'shake-shack').replace(/\bfrench fries\b/g,'fries').replace(/\s+/g,' ').trim():'';
}
function result(brand,keys,catalog){
 const [calories,protein,carbs,fat]=keys.reduce((a,k)=>a.map((v,i)=>v+catalog[k][i]),[0,0,0,0]);
 return {reference:{catalog:brand,...REFERENCES[brand],items:keys},nutrition:{source:'estimated',calories,protein,carbs,fat}};
}
function menuNutrition(input){
 const s=clean(input);
 // Do not match partial orders, custom quantities, unlisted sauces/sides, or modifications.
 const brands=Object.keys(REFERENCES).filter(b=>new RegExp('\\b'+b+'\\b').test(s));
 if(brands.length!==1)return null;
 const brand=brands[0],catalog=CATALOGS[brand];
 if(catalog){
  let words=s.replace(new RegExp('\\b(?:from|at) '+brand+'\\b|\\b'+brand+'\\b','g'),' ').replace(/\b(?:a|an|the|one)\b/g,' ').replace(/\s+/g,' ').trim();
  if(brand==='chick-fil-a')words=words.replace(/\b(\d+)[ -]*(?:ct|count|piece|pc)(?=\s)/g,'$1 count').replace(/\b(\d+) (grilled nuggets|nuggets|chick-n-strips)\b/g,'$1 count $2');
  if(brand==='in-n-out')words=words.replace(/\bdouble double\b/g,'double-double');
  if(brand==='panera')words=words.replace(/\b(cup|bowl) of /g,'$1 ').replace(/\bmac (?:and|&) cheese\b/g,'mac-and-cheese').replace(/\bgrilled cheese sandwich\b/g,'grilled cheese');
  let pandaCount=0;
  if(brand==='panda-express'){const m=/^(bigger plate|plate|bowl)(?: with| of)?\s+/.exec(words);if(m){pandaCount=m[1]==='bigger plate'?3:m[1]==='plate'?2:1;words=words.slice(m[0].length);}}
  const items=words.split(/\s*(?:,|&)\s*|\s+(?:and|plus)\s+/).map(k=>k.trim().replace(/\s+/g,' ')).map(k=>brand==='shake-shack'&&k==='fries'?'regular fries':k);
  if(!items.length||items.length>4||new Set(items).size!==items.length||!items.every(k=>Object.hasOwn(catalog,k)))return null;
  if(pandaCount){const sides=['fried rice','chow mein'],entrees=['orange chicken','grilled teriyaki chicken','beijing beef'];if(items.length!==pandaCount+1||items.filter(k=>sides.includes(k)).length!==1||items.filter(k=>entrees.includes(k)).length!==pandaCount)return null;}
  return result(brand,items,catalog);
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
 return !menuNutrition(input)&&(/\bchipotle\b/.test(s)&&/\bbowl\b/.test(s)||/\bchick-fil-a\b/.test(s)&&(/\bfries\b/.test(s)&&!/\b(?:small|medium|large)\b/.test(s)||/\b(?:combo|meal)\b/.test(s)||/\b(?:nuggets|strips)\b/.test(s))||/\bpanda-express\b/.test(s)&&/\b(?:bowl|plate)\b/.test(s)||/\bpanera\b/.test(s)&&/\b(?:soup|sandwich|mac|grilled cheese|pick two)\b/.test(s)||/\bshake-shack\b/.test(s)&&/\b(?:shackburger|smokeshack|burger|hamburger|cheeseburger)\b/.test(s));
}
function matchesReference(nutrition,ref){
 return !!(nutrition&&ref&&nutrition.source==='estimated'&&['calories','protein','carbs','fat'].every(k=>nutrition[k]===ref.nutrition[k]));
}
module.exports={menuNutrition,needsMenuDetails,matchesReference};
