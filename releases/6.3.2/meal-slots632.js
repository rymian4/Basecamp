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
  function markup(entries,filter,date){
   if(filter!=='all'||!mealValidDate(date))return '';
   const slots=missing(entries,date);
   if(!slots.length)return '';
   const op=date>mealToday()?'Plan ':'Add ';
   return '<div class="bc-meal-slots no-print" role="group" aria-label="Open meal slots">'+slots.map(type=>{
    const attr=' type="button" aria-haspopup="dialog" data-type="'+esc(type)+'"';
    return '<div><button'+attr+' class="bc-slot-manual" aria-label="'+op+esc(type)+' manually" onclick="bcMealSlots.open(this.dataset.type,false)"><span aria-hidden="true">+</span>'+esc(type)+'</button><button'+attr+' class="bc-slot-quick" aria-label="Quick entry for '+esc(type)+'" onclick="bcMealSlots.open(this.dataset.type,true)"><span aria-hidden="true">✦</span></button></div>';
   }).join('')+'</div>';
  }
  function open(type,quick){
   const date=selectedMealDate||mealToday();
   if(!mealValidDate(date)||!missing(mealDayEntries(state,date),date).includes(type)){renderMenu();return}
   const future=date>mealToday();
   if(!quick){
    openMealEditor('extra-'+demoUUID());
    setupMealType(type,true);
    by('meal-editor-heading').textContent=type+' · '+mealDateText(date);
    by('meal-library-pick-field').hidden=true;
    by('meal-editor-value').focus();
    return;
   }
   a71OpenAdd(date,type);
   a71AddContext.fromSlot=true;
   by('a71-add-title').textContent=type+' · '+mealDateText(date);
   const field=by('a71-add-dialog').querySelector('.bc-quick input');
   field.placeholder=future?'✦  What are you planning?':'✦  What did you have?';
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
 before(" const mealList=shown.map(row).join('');"," const openSlots=bcMealSlots.markup(entries,b5315MealFilter,selectedMealDate);\n");
 once('+a71UndoMarkup(selectedMealDate)+(shown.length?mealList:', '+a71UndoMarkup(selectedMealDate)+openSlots+(shown.length||openSlots?mealList:');
 // An explicit placeholder always wins over a saved food's default meal type.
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
 <p>Choose shortcuts for meals you haven’t added yet. Tap a meal to enter details or ✦ to describe it.</p>
 <div id="bc-slot-choices"></div>
 <button type="button" class="home-link" onclick="this.form.querySelectorAll('input').forEach(box=>box.checked=false)">Hide all</button>
 <div class="todo-editor-actions"><button type="button" onclick="this.closest('dialog').close()">Cancel</button><button class="primary" type="submit">Save choices</button></div>
</form></dialog>`);
 before('</head>',`<style id="bc-meal-slot-styles">
#dayeditor .bc-day-goals{margin:10px 0 4px;font-size:13px;line-height:1.45;color:var(--muted)}#dayeditor .bc-day-goals strong{color:var(--ink);margin-right:4px}
#dayeditor .bc-meal-slots{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;margin:6px 0 10px}
#dayeditor .bc-meal-slots>div{display:grid;grid-template-columns:minmax(0,1fr) 44px;align-items:center;border-radius:12px;background:var(--surface);border:1px dashed var(--input-border,var(--border));min-width:0}
#dayeditor .bc-meal-slots button{margin:0;padding:5px 3px;min-width:0;min-height:44px;border:0;background:transparent;box-shadow:none;font-weight:600;color:var(--text);white-space:normal;overflow-wrap:anywhere;border-radius:10px}
#dayeditor .bc-meal-slots .bc-slot-manual{display:flex;align-items:center;gap:4px;text-align:left;line-height:1.2;font-size:13px;padding-left:8px}
#dayeditor .bc-meal-slots .bc-slot-manual span{color:var(--muted)}
#dayeditor .bc-meal-slots .bc-slot-quick{color:var(--accent-text);font-size:17px;background:var(--accent-soft)}
#dayeditor .bc-meal-slots button:active{background:var(--accent-soft)}
#bc-meal-slot-dialog{width:min(94vw,465px);max-height:90dvh;box-sizing:border-box;overflow:auto}
#bc-meal-slot-dialog form{display:flex;flex-direction:column;gap:8px;max-height:calc(90dvh - 48px)}
#bc-meal-slot-dialog p{font-size:13px;margin:0;color:var(--muted);line-height:1.45}
#bc-meal-slot-dialog button{min-height:44px}
#bc-slot-choices{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:2px 6px;overflow:auto;min-height:0}
#bc-slot-choices label{display:flex;align-items:center;gap:6px;min-width:0;min-height:44px;font-size:13px;overflow-wrap:anywhere}
#bc-slot-choices input{flex:0 0 18px;margin:0;width:18px;height:18px}
@media(max-width:330px){#dayeditor .bc-meal-slots,#bc-slot-choices{grid-template-columns:minmax(0,1fr)}}
</style>`);
 return editor;
}
