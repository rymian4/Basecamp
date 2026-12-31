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
 // Resolve legacy descriptions on read. Only materialize effort on plan writes.
 function parts(ex){
  const raw=String(ex.name||'').trim(),clean=flSwapName(raw);
  let base=clean,detail='';
  const pair=/^(.+?)(?:\s+[—–-]\s+|\s*[—–:]\s*|,\s+|\s+\()(.+)$/.exec(clean);
  const machine=/^(arc trainer|stationary bike|elliptical|rowing machine|treadmill|treadmill walk|incline treadmill walk|treadmill run|treadmill intervals|stair climber|stairmaster|air bike|spin bike|rower)$/i;
  const effort=/^(?:(?:very |steady |easy |moderate |hard |light |high |low )?(?:zone\s*[1-5]|z[1-5]|warm[ -]?up|cool[ -]?down|intervals?|intensity|effort|pace|tempo)|easy|moderate|brisk|light|hard|steady|aerobic|recovery|relaxed|gentle (?!incline)|vigorous|sprints?|high intensity|low intensity|hiit|endurance|comfortable|conversational|progressive|pyramid|threshold|resistance|level|rpe\s*\d|\d+\s*(?:min|sec|mph|%|rpm)|short comfortable range|feet planted|after workout)(?:\b|$)/i;
  if(pair&&(effort.test(pair[2])||(machine.test(pair[1])&&/\b(?:intervals?|zone [1-5]|effort|pace|rpm|intensity|resistance|rpe|minutes?|mins?)\b/i.test(pair[2])))&&!/^(?:light|heavy) (?:band|dumbbell|kettlebell)/i.test(pair[2])){
   base=pair[1];detail=pair[2].replace(/\)$/,'');
   if(!clean.includes('('+pair[2]))detail=pair[2];
  }else{
   const direct=/^(arc trainer|stationary bike|elliptical|rowing machine|treadmill walk|treadmill run|stair climber|air bike|spin bike|rower)\s+(.+)$/i.exec(clean);
   if(direct&&effort.test(direct[2])){base=direct[1];detail=direct[2]}
   else if(/^easy treadmill warm-up$/i.test(clean)){base='Treadmill walk';detail='Easy warm-up'}
  }
  if(machine.test(base))base=base[0].toUpperCase()+base.slice(1).toLowerCase();
  if(/^arc trainer$/i.test(base))base='Arc Trainer';
  const extra=typeof ex.effort==='string'?ex.effort.trim():'';
  return {name:base,effort:[detail,extra&&extra.toLowerCase()!==detail.toLowerCase()?extra:''].filter(Boolean).join(' · ')};
 }
 function write(ex){
  const p=parts(ex);
  if(p.effort.length>240)throw Error('Keep exercise instructions within 240 characters.');
  const raw=ex.name.trim(),clean=flSwapName(raw);
  if(p.name!==clean){
   const section=workoutSection(ex);
   ex.name=raw.slice(0,raw.length-clean.length)+p.name;
   if(workoutSection(ex)!==section){ex.block=section;ex.sectionExplicit=true}
  }
  if(p.effort)ex.effort=p.effort;else delete ex.effort;
  return ex;
 }
 function note(ex){
  const s=parts(ex).effort;
  return s?'<small class="bc-effort">'+esc(s)+'</small>':'';
 }
 function label(raw){
  const base=parts({name:raw}).name;
  const id=normalize(base);
  if(names.has(id))return names.get(id);
  if(!id||!/(?:\bdumbbell\b|\b(?:crunch|raise|twist|extension|curl|row|lunge|dog|pulldown|pushdown|pressdown|pull|step-up)$)/.test(id))return base;
  return id[0].toUpperCase()+id.slice(1);
 }
 function key(name){return b53142ExerciseKey(label(name))}
 function search(e){return [...a6421Aliases(e),...(e.searchNames||[]),...(variants.get(key(e.name))||[]),e.name.replace(/dumbbell/ig,'DB')]}
 // Project legacy saved prescriptions to one card. Keep storage records intact
 // until an explicit edit and use the original key for writes.
 function saved(records){
  const groups=new Map();
  for(const e of records){
   const {name,effort}=parts(e);
   const display=effort?name:e.name;
   const k=flExId(display),prior=groups.get(k);
   const item=effort?{...e,name:display,storageName:e.name,aliases:[...a6421Aliases(e),e.name]}:{...e};
   if(!prior){groups.set(k,item);continue}
   const winner=item.storageName?prior:item;
   groups.set(k,{...winner,favorite:!!(prior.favorite||item.favorite),aliases:[...new Set([...a6421Aliases(prior),...a6421Aliases(item)])]});
  }
  return [...groups.values()];
 }
 function warm(ex){return /\bwarm[ -]?up\b/i.test(parts(ex).effort)||ex.block==='Warmup'}
 return {label,key,search,parts,write,note,saved,warm};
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
 // Keep each prescription with its workout, including imported interval targets.
 once('const record=a643CatalogMatch(e.name,identity),name=a643CanonicalName(e.name,identity);',
  "const record=a643CatalogMatch(e.name,identity),name=bcMovement.parts(e).effort?flSwapName(e.name):a643CanonicalName(e.name,identity);");
 once('next.trackingType=a64TrackingOverride(e)||a642LibraryType(defaults);',`next.trackingType=a64TrackingOverride(e)||a642LibraryType(defaults);
 if(e.effort!=null&&typeof e.effort!=='string')throw Error('Invalid effort for '+name);
 next.effort=e.effort||'';bcMovement.write(next);`);
 once('function flPlan(e){const p={name:',"function flPlan(e){const p={effort:e.effort||'',name:");
 once('p.completionMode=a6422TemplateMode(e);','bcMovement.write(p);p.completionMode=a6422TemplateMode(e);');
 once('a6426PrepareGroups(flDraft.exercises);','a6426PrepareGroups(flDraft.exercises);flDraft.exercises.forEach(bcMovement.write);');
 once("field('name','Exercise Name')+'<label>Completion Method",`field('name','Exercise Name')+'<label>Effort / instructions<input data-field="effort" maxlength="240" placeholder="Steady Zone 2 or RPE 5" value="'+esc(e.effort||'')+'"></label><label>Completion Method`);
 once("function a633TemplateSummary(e){return [WORKOUT_BLOCKS","function a633TemplateSummary(e){return [e.effort,WORKOUT_BLOCKS");
 once("esc(e.name)+'</span><small>'+esc((e.completionMode", "esc(e.name)+bcMovement.note(e)+'</span><small>'+esc((e.completionMode");
 const nameField=editor.match(/<label class="wide">Exercise Name<input id="exercise-editor-name"[^>]+><\/label>/)[0];
 once(nameField,nameField+'<label class="wide">Effort / instructions<input id="exercise-editor-effort" maxlength="240" placeholder="Steady Zone 2 or RPE 5"></label>');
 once("for(const k of ['name','reps','rest','sets'])field(k).value=ex[k]??'';",`for(const k of ['reps','rest','sets'])field(k).value=ex[k]??'';
 field('name').value=bcMovement.parts(ex).name;field('effort').value=bcMovement.parts(ex).effort;`);
 once('log.exercises[index]=next;\n a6427Assign',`try{
  next.effort=val('effort');
  next.block=val('block');next.sectionExplicit=true;
  bcMovement.write(next);
 }catch(err){exerciseEditorError(err.message);return}
 log.exercises[index]=next;
 a6427Assign`);
 once('<label class="full">Completion Method<select class="add-exercise-completion"', '<label class="full">Effort / instructions<input class="add-exercise-effort" maxlength="240" placeholder="Steady Zone 2 or RPE 5"></label><label class="full">Completion Method<select class="add-exercise-completion"');
 once("block,completionMode};const tracking=form.querySelector('.add-exercise-tracking')",`block,completionMode,sectionExplicit:true,effort:form.querySelector('.add-exercise-effort').value};
 try{bcMovement.write(ex)}catch(err){alert(err.message);return}
 const tracking=form.querySelector('.add-exercise-tracking')`);
 once(editor.slice(editor.indexOf('function workoutExerciseDisplayName(ex){'),editor.indexOf('function workoutSupersetLabel(ex){')), "function workoutExerciseDisplayName(ex){return bcMovement.parts(ex).name}\n");
 once('member?flSwapName(ex.name)||workoutExerciseDisplayName(ex):workoutExerciseDisplayName(ex)','workoutExerciseDisplayName(ex)');
 once('</h3><span class="b5313-exercise-count">','</h3>${bcMovement.note(ex)}<span class="b5313-exercise-count">');
 editor=editor.replaceAll('(flSwapName(ex.name)||workoutExerciseDisplayName(ex))','workoutExerciseDisplayName(ex)');
 once("</svg></button></div>'+(prescription?", "</svg></button></div>'+bcMovement.note(ex)+(prescription?");
 once("+'</span></div>'+(target?'<small class=\"a644-review-target", "+'</span></div>'+bcMovement.note(ex)+(target?'<small class=\"a644-review-target");
 once("document.getElementById('set-log-title').textContent=ex.name;","document.getElementById('set-log-title').textContent=workoutExerciseDisplayName(ex);");
 once("document.getElementById('set-log-target').textContent='Target: '","document.getElementById('set-log-target').textContent=(bcMovement.parts(ex).effort?bcMovement.parts(ex).effort+' · ':'')+'Target: '");
 once('</head>','<style>#planner-content .bc-effort{display:block;white-space:normal;overflow-wrap:anywhere;font-size:13px;line-height:1.4;font-weight:500;color:var(--muted);margin:3px 0}</style></head>');
 once('map.get(key).sources.add(source)};',`const item=map.get(key);item.sources.add(source);
 const original=flSwapName(e.name);
 if(original!==name)(item.searchNames??=new Set()).add(original)};`);
 // Search synonyms are display-only. User-defined rename aliases stay independent.
 editor=editor.replaceAll('...a6421Aliases(e)].filter(Boolean).join','...bcMovement.search(e)].filter(Boolean).join')
  .replaceAll('...a6421Aliases(ex),ex.muscle','...bcMovement.search(ex),ex.muscle');
 once('e.key===key||a6421Aliases(e).some(n=>flExId(n)===key)','e.key===key||bcMovement.key(e.name)===bcMovement.key(name)||a6421Aliases(e).some(n=>flExId(n)===key)');
 once('function a643IdentityIndex(records=flExRead()){','function a643IdentityIndex(records=bcMovement.saved(flExRead())){');
 once('const saved=flExRead(),index=a643IdentityIndex(saved);','const saved=bcMovement.saved(flExRead()),index=a643IdentityIndex(saved);');
 once('flExRead().filter(x=>flExId(x.name)!==key),next','flExRead().filter(x=>flExId(x.name)!==flExId(e.storageName||e.name)),next');
 once('flExRead().filter(x=>flExId(x.name)!==flExDraft.key),e','flExRead().filter(x=>flExId(x.name)!==(flExId(flExDraft.original?.storageName)||flExDraft.key)),e');
 once('flExRead().filter(e=>flExId(e.name)!==flExDraft.key)','flExRead().filter(e=>flExId(e.name)!==(flExId(flExDraft.original?.storageName)||flExDraft.key))');
 once("const e={name,block:val('block'),muscle:",`if(bcMovement.parts({name}).effort){err.textContent='Use the exercise name here. Add effort in your workout.';return}
 const e={name,block:val('block'),muscle:`);
 // Keep warm-up sets out of working-set suggestions, while retaining them in session totals.
 once('fields=a641Fields(ex),key=a643IdentityKey(ex.name,identity);','fields=a641Fields(ex),key=a643IdentityKey(ex.name,identity),warm=bcMovement.warm(ex);');
 once('const log=state.workoutLogs[date],matches=(log?.exercises||[]).filter(e=>a643IdentityKey(e.name,identity)===key);','const log=state.workoutLogs[date],matches=(log?.exercises||[]).filter(e=>bcMovement.warm(e)===warm&&a643IdentityKey(e.name,identity)===key);');
 editor=editor.replaceAll('filter(e=>a643IdentityKey(e.name,identity)===key&&isLoadTrackable(e))','filter(e=>!bcMovement.warm(e)&&a643IdentityKey(e.name,identity)===key&&isLoadTrackable(e))')
  .replaceAll('filter(ex=>a643IdentityKey(ex.name,index)===identity)','filter(ex=>!bcMovement.warm(ex)&&a643IdentityKey(ex.name,index)===identity)')
  .replaceAll('for(const ex of row.log.exercises){const key=a643IdentityKey(ex.name,index);counts','for(const ex of row.log.exercises){if(bcMovement.warm(ex))continue;const key=a643IdentityKey(ex.name,index);counts')
  .replaceAll('const key=a643IdentityKey(ex.name,index);if(!key)continue;','const key=a643IdentityKey(ex.name,index);if(!key||bcMovement.warm(ex))continue;');
 once("const k=a643IdentityKey(ex.name,index);counts.set(k,", "const k=bcMovement.warm(ex)?null:a643IdentityKey(ex.name,index);counts.set(k,");
 once("const unique=key&&counts.get(key)===1;","const unique=!bcMovement.warm(ex)&&key&&counts.get(key)===1;");
 once("if(!isLoadTrackable(ex))continue;const key=a643IdentityKey(ex.name,identity);if(seen.has(key))","if(!isLoadTrackable(ex)||bcMovement.warm(ex))continue;const key=a643IdentityKey(ex.name,identity);if(seen.has(key))");
 once("if(!key||!sets.length||duplicates.has(key))continue;","if(!key||bcMovement.warm(ex)||!sets.length||duplicates.has(key))continue;");
 once("'<strong>Workout ready to finish</strong>')+(next?", "'<strong>Workout ready to finish</strong>')+(next?bcMovement.note(next.ex):'')+(next?");
 return editor;
}
