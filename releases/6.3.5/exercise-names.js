// Use one movement identity for library, pickers, goals and performance.
// Preserve raw log names and saved exercise keys. Never infer grip or load.
function movementNames(){
 const names=new Map(),variants=new Map();
 function normalize(value){
  return b53142ExerciseKey(value).replace(/\bdbs?\b/g,'dumbbell')
   .replace(/\b(single|cross)[ -](arm|body)\b/g,'$1-$2')
   .replace(/\b(curl|rollout|raise|twist|extension|row|lunge|dog|pulldown|pushdown|pressdown|pull|step-up)s$/,'$1')
   .replace(/crunches$/,'crunch').replace(/push[ -]?ups?$/,'push-up')
   .replace(/\bdumbbell biceps? curl$/,'dumbbell curl');
 }
 function add(name,...other){
  const id=normalize(name);
  names.set(id,name);
  variants.set(id,[name,...other]);
  for(const alias of other)names.set(normalize(alias),name);
 }
 add('Ab wheel rollout','Ab rollout','Ab wheel roll out','Ab rollouts','Ab wheel rollouts','Ab rollout — short comfortable range');
 add('Alternating dumbbell curl','Alternating DB curls','Alternating dumbbell biceps curls','DB alternating curl','DB alternating supinating curl','Alternating dumbbell supinating curls');
 add('Alternating dumbbell hammer curl','Alternating DB hammer curl','DB alternating hammer curls');
 add('Dumbbell hammer curl','DB hammer curl');
 add('Incline dumbbell curl','Incline DB curl');
 add('Dumbbell lateral raise','DB lateral raises');
 add('Overhead dumbbell triceps extension','DB overhead triceps extension');
 add('Single-arm dumbbell row','Single arm DB row');
 add('Seated dumbbell shoulder press','Seated DB shoulder press');
 add('Dumbbell bench press','DB Bench');
 add('Barbell incline bench press','Barbell Incline Bench','Incline barbell bench press');
 add('Barbell bench press','Barbell bench press — feet planted');
 add('Barbell back squat','Barbell back squat, light');
 add('Dumbbell squat to press','Dumbbell squat to press — light and controlled');
 add('Lying leg raise','Laying leg raises');
 add('Standing plate side crunch','Standing side crunch with plate');
 add('Rope triceps pushdown','Rope triceps pressdown');
 add('Seated leg curl','Seated hamstring curl');
 add('Push-up','Pushups');
 add('Mobility routine','Optional mobility routine');
 add('Jump rope','Optional jump rope');
 add('Sauna','Optional sauna — after workout');
 add('Incline treadmill walk','Treadmill brisk incline walk','Treadmill walk — gentle incline');
 add('Treadmill walk','Easy treadmill warm-up');
 add('Treadmill run/walk intervals','Treadmill walk/run intervals');
 function label(raw){
  const value=flSwapName(raw);
  const base=value.replace(/^(stationary bike|arc trainer|incline treadmill walk|treadmill walk|elliptical|rowing machine)\s+[—–-]\s+(?:(?:easy )?warm-up|steady (?:cardio|aerobic|moderate pace.*)|zone 2|aerobic endurance|relaxed pedaling|3 min easy, .*)$/i,'$1');
  const id=normalize(base);
  if(names.has(id))return names.get(id);
  if(!id||!/(?:\bdumbbell\b|\b(?:crunch|raise|twist|extension|curl|row|lunge|dog|pulldown|pushdown|pressdown|pull|step-up)$)/.test(id))return base;
  return id[0].toUpperCase()+id.slice(1);
 }
 function key(name){return b53142ExerciseKey(label(name))}
 function search(e){return [...a6421Aliases(e),...(e.searchNames||[]),...(variants.get(key(e.name))||[]),e.name.replace(/dumbbell/ig,'DB')]}
 return {label,key,search};
}

export function exerciseNames(editor){
 function once(a,b){
  if(editor.split(a).length!==2)throw Error('Unexpected exercise source '+a);
  editor=editor.replace(a,()=>b);
 }
 const start='function a643IdentityIndex(records=flExRead()){';
 once(start,'const bcMovement=('+movementNames.toString()+')();\n'+start);
 once('return {exact,aliases}\n}',`const movements=new Map();
 for(const [name,e] of [...exact,...aliases]){
  const k=bcMovement.key(name);
  if(!movements.has(k))movements.set(k,e);
  else if(movements.get(k)!==e)movements.set(k,null);
 }
 return {exact,aliases,movements,ambiguous}
}`);
 once('return index.exact.get(key)||index.aliases.get(key)||null','return index.exact.get(key)||index.aliases.get(key)||(!index.ambiguous?.has(key)&&index.movements?.get(bcMovement.key(name)))||null');
 once('a643CatalogMatch(name,index)?.name||flSwapName(name)','a643CatalogMatch(name,index)?.name||bcMovement.label(name)');
 // Keep instructions embedded in imported and scheduled workout names.
 once('const record=a643CatalogMatch(e.name,identity),name=a643CanonicalName(e.name,identity);',
      'const record=a643CatalogMatch(e.name,identity),name=/[—–]| - |, /.test(flSwapName(e.name))?flSwapName(e.name):a643CanonicalName(e.name,identity);');
 once('map.get(key).sources.add(source)};',`const item=map.get(key);item.sources.add(source);
 const original=flSwapName(e.name);
 if(original!==name)(item.searchNames??=new Set()).add(original)};`);
 // Search synonyms are display-only. User-defined rename aliases stay independent.
 editor=editor.replaceAll('...a6421Aliases(e)].filter(Boolean).join','...bcMovement.search(e)].filter(Boolean).join')
  .replaceAll('...a6421Aliases(ex),ex.muscle','...bcMovement.search(ex),ex.muscle');
 once('e.key===key||a6421Aliases(e).some(n=>flExId(n)===key)','e.key===key||bcMovement.key(e.name)===bcMovement.key(name)||a6421Aliases(e).some(n=>flExId(n)===key)');
 return editor;
}
