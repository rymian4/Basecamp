// Runs inside the existing planner sandbox. No chat, network or permission changes.
function bcQuickInstall(){
 const norm=s=>s.toLowerCase().replace(/[-\s]+/g,' ').trim();
 const title=s=>s.charAt(0).toUpperCase()+s.slice(1);
 function workout(text,box,done){
  const group=box.closest('.workout-group'),{block,sectionRun:key}=group.dataset;
  const log=getWorkoutLog();
  if(!log||addingExerciseIn!==key||homeWorkoutStats(log).status==='finished')throw Error('Open an editable workout first.');
  const run=bcWorkoutRuns(log.exercises,workoutSection,true).find(r=>r.key===key);
  if(!run)throw Error('Reopen this section.');
  const edit=text.match(/^(?:change|update|set|make) (.+?) (?:to )?(\d+) sets?$/i);
  const prefix=text.match(/^(?:(\d+)\s*(?:sets? of|rounds? of|[x×])\s*)?(\d+)\s*(minutes?|mins?|seconds?|secs?|reps?)?\s+(?:of )?(.+)$/i);
  const suffix=text.match(/^(.+?)\s+(?:for )?(?:(\d+)\s*(?:sets? of|[x×])\s*)?(\d+)\s*(minutes?|mins?|seconds?|secs?|reps?)?$/i);
  if(!edit&&!prefix&&!suffix)throw Error('Try “3 × 100 jump rope swings” or “Change curls to 4 sets”.');
  const raw=edit?.[1]||prefix?.[4]||suffix?.[1];
  const name=title(raw.replace(/^of /i,'').replace(/^jump[ -]?rope(?: swings?| jumps?)?$/i,'Jump rope'));
  const sets=Number(edit?.[2]||prefix?.[1]||suffix?.[2]||1);
  const count=Number(prefix?.[2]||suffix?.[3]),unit=prefix?.[3]||suffix?.[4]||'';
  if(!name||name.length>120||!/^[a-z]/i.test(name)||/\d|\b(and|sets?|reps?|lbs?|kg|at|with|miles?|km|minutes?|seconds?)\b/i.test(name)||sets<1||sets>20||(!edit&&(!count||count>9999)))throw Error('Use one exercise, 1–20 sets and a count or time.');
  const seconds=/^(min|sec)/i.test(unit)?count*(/^min/i.test(unit)?60:1):0;
  const reps=seconds?count+(/^min/i.test(unit)?' min':' sec'):String(count);
  const matches=bcWorkoutRunExercises(log.exercises,run).filter(e=>norm(e.name).replace(/^jump rope swings?$/,'jump rope')===norm(name));
  if(matches.length>1||edit&&!matches.length)throw Error('Use the pencil on the exact exercise to edit it.');
  const old=matches[0],records=log.sets?.[old?.id]||[];
  if(!edit&&old&&old.sets>sets)throw Error('Use “Change '+name+' to '+sets+' sets” before reducing a plan.');
  if(old&&(old.skipped||Object.keys(records).some(i=>Number(i)>=sets&&a641HasValuesOrDone(records[i]))))throw Error('Use the pencil to review existing sets first.');
  function a641HasValuesOrDone(r){return r&&(r.done||a641HasValues(r))}
  if(old&&!edit&&Object.values(records).some(a641HasValuesOrDone))throw Error('Already started. Use “Change '+name+' to 4 sets” or the pencil to keep your actuals.');
  const label=(edit?'Update':done?'Log':old?'Update':'Add')+' · '+name+' · '+sets+(edit?' sets':' × '+reps);
  return {label,edit:!!edit,save(){
   const ex=old||{id:demoUUID(),name,block,sectionExplicit:true,rest:WORKOUT_ADD_DEFAULTS[block]?.rest||'—'};
   ex.sets=sets;ex.completionMode='sets';
   if(!edit){
    ex.reps=reps;
    const tracking=old?.trackingType||a642Default(ex);
    ex.trackingType=seconds?'duration':tracking==='weight_reps'?'weight_reps':'reps';
   }
   if(!old)insertExerciseAtBlockEnd(log,ex,block,key);
   if(done&&!edit){
    log.sets??={};
    log.sets[ex.id]=Array.from({length:sets},()=>seconds?{done:true,durationSeconds:seconds}:{done:true,actualReps:count});
   }
   addingExerciseIn=null;save();renderWorkouts();renderWorkoutHistory();
  }};
 }
 function meal(text,done){
  const {date,preset,replaceSlot}=a71AddContext;
  const typePattern='breakfast|lunch|dinner|afternoon snack|morning snack|snack';
  let name=text;
  const macros={};
  name=name.replace(/\b(\d+(?:\.\d+)?)\s*(?:g(?:rams?)?\s*(?:of )?)?(calories|kcal|cals?|protein|carbs|fat)\b/gi,(_,v,k)=>{
   k=/cal/i.test(k)?'calories':k.toLowerCase();
   if(k in macros||Number(v)>(k==='calories'?20000:2000))throw Error('Check the nutrition amounts.');
   macros[k]=Number(v);return '';
  }).replace(/(?:[,\s·-]|\band\b)+$/gi,'').trim();
  const typeMatch=name.match(new RegExp('^(?:for )?('+typePattern+')(?:[:,]? |$)| for ('+typePattern+')$','i'));
  const type=title(typeMatch?.[1]||typeMatch?.[2]||preset||'');
  name=name.replace(typeMatch?.[0]||'','').trim();
  if(!name||/^(change|update|remove|delete|replace)\b/i.test(name))throw Error('Enter a meal name or use Swap meal.');
  const same=r=>norm(r.name)===norm(name);
  const planned=mealDayEntries(state,date).filter(r=>r.status!=='eaten'&&same(r)&&(!type||norm(mealSlotLabel(r.slot,r))===norm(type)));
  if(!replaceSlot&&planned.length>1)throw Error('Choose the matching planned meal on the day.');
  const slot=replaceSlot||planned[0]?.slot,prior=slot&&state.mealEntries?.[mealDateKey(date,slot)];
  if(slot&&(!prior||prior.status==='eaten'))throw Error('Reopen this meal.');
  if(done&&!slot&&mealDayEntries(state,date).some(r=>r.status==='eaten'&&same(r)&&(!type||norm(mealSlotLabel(r.slot,r))===norm(type))))throw Error('Already logged. Add a separate serving manually.');
  const saved=Object.values(state.mealLibrary||{}).filter(same);
  const source=(!replaceSlot&&prior)||(saved.length===1?saved[0]:null);
  const mealType=type||(prior&&mealSlotLabel(slot,prior))||source?.mealType||'Snack';
  const rec={...(source||{name:title(name),notes:''}),mealType,status:done?'eaten':'planned',...macros};
  if(Object.keys(macros).length)delete rec.macroSource;
  const label=(done?'Log':slot?'Update':'Plan')+' · '+mealType+' · '+rec.name;
  return {label,detail:mealMacroText(rec)||'No nutrition entered',save(){
   const key=mealDateKey(date,slot||scheduleMealSlot(date,mealType,state.mealEntries));
   state.mealEntries={...state.mealEntries,[key]:rec};
   if(replaceSlot&&state.prepMealChecks)delete state.prepMealChecks[key];
   document.getElementById('a71-add-dialog').close();a71AddContext=null;
   selectMealDate(date);saveMealChanges();
  }};
 }
 window.bcQuickPreview=(input,commit=false)=>{
  const box=input.closest('.bc-quick'),button=box.querySelector('.primary'),note=box.querySelector('small');
  const food=!!box.closest('#a71-add-dialog'),toggle=box.querySelector('.bc-switch');
  const text=input.value.trim().replace(/\s+/g,' ').replace(/[.!]$/,'');
  button.hidden=toggle.hidden=true;note.textContent='';
  if(!text)return;
  try{
   const date=food?a71AddContext.date:workoutDate;
   if(/\b(yesterday|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i.test(text)||/\btoday\b/i.test(text)&&date!==localDate())throw Error('Select the day first, then enter the item without a date.');
   if(/\b(didn't|did not|don't|do not|never|skip|cancel|delete|remove)\b/i.test(text))throw Error('Enter only what you want to add or log.');
   const clean=text.replace(/\btoday\b/i,'').trim().replace(/^(?:i )?(?:just )?/i,'');
   const done=box.dataset.mode?box.dataset.mode==='log':/^(did|completed|finished|log|ate|had|drank|ran|walked)\b/i.test(clean);
   let item=clean.replace(/^(?:want(?: to add| to do)?|plan(?: to do)?|do|add|did|completed|finished|log|ate|had|drank)\s+/i,'').replace(/^ran /i,'Running ').replace(/^walked /i,'Walking ');
   if(!food)item=item.replace(/^(one|two|three|four|five|six|seven|eight|nine|ten) (?=sets? of)/i,w=>String('one two three four five six seven eight nine ten'.split(' ').indexOf(w.trim().toLowerCase())+1)+' ');
   if(!item.trim()||/^(?:want|add|log|ate|had|did|plan|i just did|i want|i had)$/i.test(clean))throw Error('Include what you want to add.');
   const action=food?meal(item,done):workout(item,box,done);
   toggle.hidden=!!action.edit;
   toggle.textContent=done?'Plan instead':'Log instead';
   toggle.onclick=()=>{box.dataset.mode=done?'plan':'log';bcQuickPreview(input)};
   if(done&&date>localDate())throw Error('Only planned items can be added to future days.');
   const preview=JSON.stringify([date,text,action.label,action.detail]);
   if(commit&&button.dataset.preview===preview){button.dataset.preview='';action.save();return}
   button.dataset.preview=preview;button.textContent=action.label;button.hidden=false;
   note.textContent=action.detail||'';
  }catch(e){note.textContent=e.message}
 };
}
export function addQuickActions(editor){
 const field=placeholder=>'<div class="bc-quick"><input type="text" maxlength="250" autocomplete="off" aria-label="Quick entry" placeholder="'+placeholder+'" oninput="this.parentNode.dataset.mode=\'\';bcQuickPreview(this)" onkeydown="if(event.key===\'Enter\'){event.preventDefault();if(!event.isComposing&&!this.parentNode.querySelector(\'.primary\').hidden)this.parentNode.querySelector(\'.primary\').click()}"><small aria-live="polite"></small><button type="button" class="primary" hidden onclick="bcQuickPreview(this.parentNode.firstElementChild,true)"></button><button type="button" class="bc-switch" hidden></button></div>';
 return editor.replace('function a71OpenAdd(',()=>bcQuickInstall.toString()+'\nbcQuickInstall();\nfunction a71OpenAdd(')
 .replace('<div class="a71-add-top">',()=>'<div class="a71-add-top">'+field('✦  I had two eggs for breakfast'))
 .replace('a71AddContext={date,preset,replaceSlot};',"$&document.querySelector('#a71-add-dialog .bc-quick input').value='';bcQuickPreview(document.querySelector('#a71-add-dialog .bc-quick input'));")
 .replace('<form class="workout-add-form"',()=>field('✦  I did 3 × 100 jump rope swings')+'<form class="workout-add-form"')
 .replace('"] .add-exercise-name\')?.focus()', '"] .bc-quick input\')?.focus()')
 .replace('</head>',`<style>
 .bc-quick{display:grid;gap:6px;min-width:0;grid-template-columns:minmax(0,1fr);padding-bottom:10px;border-bottom:1px solid #8496ab44}
 .bc-quick input,.bc-quick button{width:100%;min-width:0;min-height:44px;margin:0;box-sizing:border-box;font-size:16px;white-space:normal;overflow-wrap:anywhere}
 .bc-quick input{border:1px solid #7294b8;border-radius:12px;padding:10px}
 .bc-quick small:empty,.bc-quick [hidden]{display:none!important}
 .bc-quick .bc-switch{background:transparent;border:none;font-size:14px;color:inherit}
 </style></head>`);
}
