// A placeholder is a shortcut in the Daily log. It never joins mealEntries,
// prep, macros, completion counts or the user's saved ordering.
export function installMealSlots(editor){
 const once=(before,after)=>{
  if(editor.split(before).length!==2)throw Error('Unexpected Daily log source near '+before.slice(0,60));
  editor=editor.replace(before,()=>after);
 };
 function before(marker,s){once(marker,s+marker)}
 function bcMealSlotTools(){
  const defaults=['Breakfast','Lunch','Dinner','Snack'];
  const choices=[...defaults,'Morning snack','Afternoon snack','Evening snack','Brunch','Pre-workout','Post-workout','Protein shake','Dessert'];
  const by=id=>document.getElementById(id);
  function enabled(){
   const pref=state.preferences?.dailyMealSlots;
   return Array.isArray(pref)?choices.filter(t=>pref.includes(t)):defaults;
  }
  function missing(entries,date){
   const filled=new Set(entries.filter(r=>r?.name).map(r=>mealSlotLabel(r.slot,r).trim().toLowerCase()));
   if([...filled].some(t=>/^(?:morning|afternoon|evening) snack$/.test(t)))filled.add('snack');
   return enabled().filter(t=>!filled.has(t.toLowerCase())&&!(date&&typeof bcActiveMeals!=='undefined'&&bcActiveMeals?.skipped?.(date,t)));
  }
  function markup(entries,filter,date,advice){
   if(filter!=='all'||!mealValidDate(date))return '';
   const slots=missing(entries,date).filter(t=>t!=='Snack'||advice?.kind!=='snack');
   if(!slots.length)return '';
   const op=date>mealToday()?'Plan ':'Add ';
   return '<div class="bc-meal-slots no-print" role="group" aria-label="Add a meal">'+slots.map(type=>
    '<button type="button" class="bc-slot-quick" aria-haspopup="dialog" data-type="'+esc(type)+'" aria-label="'+op+esc(type)+'" onclick="bcMealSlots.open(this.dataset.type)"><span aria-hidden="true">+</span>'+esc(type)+'</button>'
   ).join('')+'</div>';
  }
  function open(type){
   const date=selectedMealDate||mealToday();
   if(!mealValidDate(date)||!missing(mealDayEntries(state,date),date).includes(type)){renderMenu();return}
   const future=date>mealToday();
   a71OpenAdd(date,type);
   a71AddContext.fromSlot=true;
   by('a71-add-title').textContent=(future?'Plan ':'Log ')+type.toLowerCase()+' · '+mealDateText(date);
   const field=by('a71-add-dialog').querySelector('.bc-quick input');
   field.placeholder=future?'What are you planning?':'What did you have?';
   field.focus({preventScroll:true});
  }
  function edit(){
   const current=enabled(),rows=by('bc-slot-choices');
   rows.replaceChildren();
   for(const type of choices){
    const row=document.createElement('label'),check=document.createElement('input');
    check.type='checkbox';check.value=type;check.checked=current.includes(type);
    check.onchange=()=>{
     if(!check.checked||!type.toLowerCase().endsWith('snack'))return;
     for(const other of rows.querySelectorAll('input')){
      if(type==='Snack'&&other.value.endsWith(' snack')||type!=='Snack'&&other.value==='Snack')other.checked=false;
     }
    };
    row.append(check,document.createTextNode(type));rows.appendChild(row);
   }
   by('bc-meal-slot-dialog').showModal();rows.scrollTop=0;
  }
  function confirm(event){
   event.preventDefault();
   const slots=[...by('bc-slot-choices').querySelectorAll('input:checked')].map(el=>el.value).filter(t=>choices.includes(t));
   if(JSON.stringify(slots)!==JSON.stringify(enabled())){
    state.preferences={...state.preferences,dailyMealSlots:slots};
    save(true);renderMenu();
   }
   by('bc-meal-slot-dialog').close();
  }
  return {enabled,missing,markup,open,edit,confirm};
 }
 // Prioritize the empty slots on small screens. Keep configured goals visible
 // even before a meal is logged, without four empty nutritional counters.
 before(" const totals=mealTotals(main),partial=main.length&&",[
  " if(!entries.length){",
  "  const goals=[['calories',' kcal'],['protein',' g protein'],['carbs',' g carbs'],['fat',' g fat']].filter(([k])=>g[k]>0).map(([k,unit])=>mealNumber(g[k])+unit);",
  "  return goals.length?'<p class=\"bc-day-goals\"><strong>Daily goals</strong> '+esc(goals.join(' · '))+'</p>':'';",
  " }",""
 ].join('\n'));
 before('function renderMenu(){',bcMealSlotTools.toString()+'\nconst bcMealSlots=bcMealSlotTools();\n');
 before(" const mealList=shown.map(row).join('');"," const advice=b5315MealFilter==='all'?bcActiveMeals.suggest(selectedMealDate,entries):null;\n const openSlots=bcMealSlots.markup(entries,b5315MealFilter,selectedMealDate,advice);\n");
 once('+a71UndoMarkup(selectedMealDate)+(shown.length?mealList:', '+a71UndoMarkup(selectedMealDate)+(shown.length||openSlots?mealList+openSlots:');
 // An explicit placeholder always wins over a saved food's default meal type.
 once('const {date,preset,replaceSlot}=a71AddContext;\n let rec,type;', 'const {date,preset,replaceSlot,fromSlot}=a71AddContext;\n let rec,type;');
 once("else if(validMealType(preset))setupMealType(preset,true);", "else if(validMealType(preset))setupMealType(preset,true);\n if(fromSlot&&!replaceSlot&&validMealType(preset)){document.getElementById('meal-editor-status').value=date>mealToday()?'planned':'eaten';document.getElementById('meal-editor-heading').textContent=(date>mealToday()?'Plan ':'Log ')+preset.toLowerCase()+' · '+mealDateText(date)}");
 once('preset:a71AddContext.preset,initial:','preset:a71AddContext.preset,fromSlot:!!a71AddContext.fromSlot,initial:');
 once('  if(eaten){\n   if(parsed.dates.length!==1)',"  const shouldLog=eaten||(ctx.fromSlot&&parsed.dates.length===1&&parsed.dates[0]<=api.date()&&!/^(?:i(?: am|'m)? )?(?:want|planning|plan|add|schedule|making|make|prepare|having)\\b/i.test(text));\n  if(shouldLog){\n   if(parsed.dates.length!==1)"); 
 once('const updates=eaten?[log(rec,parsed.dates','const updates=shouldLog?[log(rec,parsed.dates');
 once("'+unit+(showTargets&&target>0?' / '+mealNumber(target):'')+'", "'+(showTargets&&target>0?'of '+mealNumber(target)+' ':'')+unit+'");
 once('setupMealType(validMealType(type)?type:preset,true)','setupMealType(validMealType(preset)?preset:type,true)');
 once("const done=box.dataset.mode?box.dataset.mode==='log':/^(did|completed|finished|log|ate|had|drank|ran|walked)\\b/i.test(clean);",
      "const done=box.dataset.mode?box.dataset.mode==='log':/^(did|completed|finished|log|ate|had|drank|ran|walked)\\b/i.test(clean)||(food&&a71AddContext.fromSlot&&date<=localDate()&&!/^(?:want|plan|add|schedule)\\b/i.test(clean));");
 // Keep generic snack as a prefilled option without forcing a Custom field.
 once("function setupMealType(value,visible){const field=", "function setupMealType(value,visible){const options=value==='Snack'||value==='Brunch'?[...mealTypes,value]:mealTypes;const field=");
 once("'+mealTypes.map(t=>'<option value=", "'+options.map(t=>'<option value=");
 once("select.value=mealTypes.includes(value)?value:validMealType(value)?", "select.value=options.includes(value)?value:validMealType(value)?");
 before('<button type="button" id="b53169-groceries"',
   '<button type="button" id="bc-daily-slots" aria-haspopup="dialog" onclick="bcMealSlots.edit()">Meal placeholders <span class="b531613-chevron" aria-hidden="true"></span></button>');
 before('<dialog id="meal-editor"',`<dialog id="bc-meal-slot-dialog" aria-labelledby="bc-meal-slot-heading">
<form onsubmit="bcMealSlots.confirm(event)">
 <div class="todo-editor-head"><h3 id="bc-meal-slot-heading">Meal placeholders</h3><button type="button" aria-label="Close" onclick="this.closest('dialog').close()">×</button></div>
 <p>Choose shortcuts for meals you haven’t added yet. Tap a shortcut to describe a meal, pick a favorite or enter it manually.</p>
 <div id="bc-slot-choices"></div>
 <button type="button" class="home-link" onclick="this.form.querySelectorAll('input').forEach(box=>box.checked=false)">Hide all</button>
 <div class="todo-editor-actions"><button type="button" onclick="this.closest('dialog').close()">Cancel</button><button class="primary" type="submit">Save choices</button></div>
</form></dialog>`);
 before('</head>',`<style id="bc-meal-slot-styles">
#dayeditor .bc-day-goals{margin:10px 0 4px;font-size:13px;line-height:1.45;color:var(--muted)}#dayeditor .bc-day-goals strong{color:var(--ink);margin-right:4px}
#dayeditor .bc-meal-slots{display:flex;flex-wrap:wrap;margin:8px 0 12px;gap:7px}
#planner-content #dayeditor .bc-meal-slots button{display:flex;flex:1 1 max(27%,84px);gap:5px;justify-content:center;align-items:center;min-height:44px;min-width:0;border:1px solid var(--border);border-radius:12px;background:var(--surface);color:var(--accent-text);font-size:14px;font-weight:600;line-height:1.25;white-space:normal;overflow-wrap:anywhere;box-shadow:none;padding:7px 4px;margin:0}
#planner-content #dayeditor .bc-meal-slots button span{font-size:17px;font-weight:500}
#planner-content #dayeditor .bc-meal-slots button:active{background:var(--accent-soft)}
#planner-content #dayeditor .bc-meal-slots:has(>:nth-child(4):last-child) button{flex-basis:40%}
#planner-content #dayeditor .bc-meal-slots:has(>:nth-child(5)):has(>:last-child:nth-child(3n+1)) button:nth-last-child(-n+4){flex-basis:39%}
@media(max-width:360px){#planner-content #dayeditor .bc-meal-slots button{gap:3px;font-size:13px}#planner-content #menu .b5315-metric:not([hidden]) small:not(.b53186-macro-label){font-size:10px;letter-spacing:-.015em}}
#bc-meal-slot-dialog{width:min(94vw,465px);max-height:90dvh;box-sizing:border-box;overflow:auto}
#bc-meal-slot-dialog form{display:flex;flex-direction:column;gap:8px;max-height:calc(90dvh - 48px)}
#bc-meal-slot-dialog p{font-size:13px;margin:0;color:var(--muted);line-height:1.45}
#bc-meal-slot-dialog button{min-height:44px}
#bc-slot-choices{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:2px 6px;overflow:auto;min-height:0}
#bc-slot-choices label{display:flex;align-items:center;gap:6px;min-width:0;min-height:44px;font-size:13px;overflow-wrap:anywhere}
#bc-slot-choices input{flex:0 0 18px;margin:0;width:18px;height:18px}
@media(max-width:330px){#bc-slot-choices{grid-template-columns:minmax(0,1fr)}}
</style>`);
 return editor;
}
