// Applied after planner quick entry. Keep the add sheet, saved-meal chooser and
// full editor on the same date and use the same library resolution as Home.
export function polishNutrition(editor){
 function once(from,to){
  if(editor.split(from).length!==2)throw Error('Unexpected Nutrition source near '+from.slice(0,60));
  editor=editor.replace(from,()=>to);
 }
 function between(start,end,next){
  const i=editor.indexOf(start),j=editor.indexOf(end,i+start.length);
  if(i===-1||j===-1||editor.indexOf(start,i+1)!==-1)throw Error('Unexpected Nutrition block near '+start);
  once(editor.slice(i,j),next);
 }

 // Keep typed food names intact, especially “breakfast burrito”, and match
 // articles in dictated names to the same stored meal, recipe or food.
 once('return {parse,mount,travel,prepHint};','return {parse,mount,travel,prepHint,library,parseType,readName,norm};');
 between('  const typePattern=','  const planned=mealDayEntries(state,date)',String.raw`  const parser=bcMeals(bcDates());
  const parts=parser.parseType(text);
  const {name,macros}=parser.readName(parts.name);
  const type=parts.mealType||preset;
  const same=r=>parser.norm(r.name)===parser.norm(name);
`);
 once('  const saved=Object.values(state.mealLibrary||{}).filter(same);\n  const source=(!replaceSlot&&prior)||(saved.length===1?saved[0]:null);',
      '  const source=(!replaceSlot&&prior)||parser.library(name);');
 once("  const label=(done?'Log':slot?'Update':'Plan')+' · '+mealType+' · '+rec.name;",
      "  const label=(done?'Log':replaceSlot?'Swap':slot?'Update':'Plan')+' · '+mealType+' · '+rec.name;");
 once("return {label,detail:mealMacroText(rec)||'No nutrition entered',save(){",
      "return {label,detail:[mealDateText(date),prior&&!replaceSlot?'Existing plan':'',mealMacroText(rec)||'No nutrition entered'].filter(Boolean).join(' · '),save(){");

 // Reset the mode on each opening, including same-date re-entry. Don't allow
 // the switch to offer a future log. Enter during dictation cannot submit.
 once("document.querySelector('#a71-add-dialog .bc-quick input').value='';bcQuickPreview(document.querySelector('#a71-add-dialog .bc-quick input'));",
      "const field=document.querySelector('#a71-add-dialog .bc-quick input');field.parentNode.dataset.mode='';field.value='';field.placeholder=date>mealToday()?'✦  Egg bites for breakfast':'✦  I had two eggs for breakfast';bcQuickPreview(field);");
 once('aria-label="Quick entry" placeholder="✦  I had two eggs for breakfast"',
      'aria-label="Describe a meal to log or plan" enterkeyhint="done" autocapitalize="sentences" placeholder="✦  I had two eggs for breakfast"');
 once("   toggle.hidden=!!action.edit;","   toggle.hidden=!!action.edit||(food&&!done&&date>localDate());");
 between('   if(food&&!a71AddContext.replaceSlot&&','    if(commit){document.getElementById',String.raw`   if(food&&!a71AddContext.replaceSlot&&(/\b(through|thru|this week|next week)\b/i.test(text)||(bcDates().datePattern.test(text)&&(!/\btoday\b/i.test(text)||date!==localDate())))){
`);
 once("   const clean=text.replace(/\\btoday\\b/i,'').trim().replace(/^(?:i )?(?:just )?/i,'');",
      "   const clean=(food?text.replace(/^(?:i )?(?:just )?(?:consumed|logged|finished) /i,'log '):text).replace(/\\btoday\\b/i,'').trim().replace(/^(?:i )?(?:just )?/i,'');");
 once("const dlg=document.getElementById('a71-add-dialog');if(!dlg.open)dlg.showModal();",
      "const dlg=document.getElementById('a71-add-dialog');if(!dlg.open)dlg.showModal();dlg.scrollTop=0;");

 // Following a dated add is scoped to the daily log. Home, prep, swaps and
 // actions from a plan week must not change the selected day on another tab.
 once("open({kind:'meal',date:a71AddContext.date,preset:a71AddContext.preset,initial:",
      "open({kind:'meal',followDaily:!by('menu').hidden&&mealMode==='plan',date:a71AddContext.date,preset:a71AddContext.preset,initial:");
 once("const actions=[{label:'Plan '+record.name+' · '+record.mealType,",
      "const actions=[{mealDate:valid[0],label:'Plan '+record.name+' · '+record.mealType,");
 once("return {label:'Log '+result.name+' · '+record.mealType,",
      "return {mealDate:date,label:'Log '+result.name+' · '+record.mealType,");
 once("   return [log(rec,parsed.dates[0],macros)];\n  }\n  return plan(rec,parsed.dates,parsed.dates.length>1||/\\b(?:making|prepare)\\b/i.test(text),parsed.dates.length===1);",
      "  }\n  const updates=eaten?[log(rec,parsed.dates[0],macros)]:plan(rec,parsed.dates,parsed.dates.length>1||/\\b(?:making|prepare)\\b/i.test(text),parsed.dates.length===1);\n  if(ctx.followDaily&&updates[0]?.mealDate)updates[0].after=()=>selectMealDate(updates[0].mealDate);\n  return updates;");
 once("if(c.scheduling){selectedMealDate=c.date;mealMode='plan'}document.getElementById('meal-editor').close();saveMealChanges();",
      "if(c.scheduling){selectedMealDate=c.date;mealMode='plan'}if(c.mode==='plan'&&b5315MealFilter!==state.mealEntries[c.key].status)b5315MealFilter='all';document.getElementById('meal-editor').close();saveMealChanges();");
 once('onchange="selectMealDate(this.value)"','onchange="if(mealValidDate(this.value))selectMealDate(this.value);else this.value=selectedMealDate||mealToday()"');
 once(":'Log a meal to start tracking today’s nutrition.'",":'Log a meal to see nutrition for this day.'");
 once("status.value==='eaten'?'Save changes':'Save planned'","status.value==='eaten'?'Save logged meal':'Save plan'");
 once('>Save &amp; log</button></div></form></dialog><dialog id="v6-module-dialog"',
      '>Log as eaten</button></div></form></dialog><dialog id="v6-module-dialog"');

 // Allow a dictated grocery list started in the manual item field to be
 // reviewed as separate items. Preserve the requested date and protect edits
 // to quantity or category. Returning from the review leaves the draft intact.
 once("attach('#groceryadd label',()=>({kind:'grocery',date:el('a96-grocery-date').value}),'A dozen eggs, spinach and two pounds of chicken');",String.raw`const groceryForm=el('groceryadd');
  if(groceryForm){
   const name=el('newGName'),qty=el('newGQty'),cat=el('newGCat');
   const launcher=api.attach(groceryForm.querySelector('label'),()=>({
    kind:'grocery',date:el('a96-grocery-date').value,initial:name.value.trim(),
    close:()=>el('grocery-add-dialog').close()
   }),'A dozen eggs, spinach and two pounds of chicken');
   const update=()=>{
    const draft=name.value.trim();
    launcher.hidden=!!qty.value.trim()||cat.value!=='Other';
    launcher.textContent=draft?'✦  Review with Quick Add':'✦  Quick entry';
    launcher.setAttribute('aria-label',launcher.textContent.replace('✦','').trim());
   };
   groceryForm.addEventListener('input',update);
   groceryForm.addEventListener('change',update);
   name.addEventListener('keydown',e=>{
    if(e.key!=='Enter'||e.isComposing)return;
    e.preventDefault();
    if(!launcher.hidden&&/[,;].*\S/.test(name.value))launcher.click();
    else qty.focus();
   });
  }`);
 once('id="newGName" placeholder="e.g. Apples" required autofocus enterkeyhint="done"',
      'id="newGName" placeholder="e.g. Apples" required autofocus enterkeyhint="next" autocapitalize="sentences"');
 once('id="newGQty" placeholder="e.g. 6"','id="newGQty" placeholder="e.g. 6" enterkeyhint="done"');
 once("if(!dialog.open)dialog.showModal();\n document.getElementById('newGName').focus();", 
      "document.getElementById('newGName').dispatchEvent(new Event('input',{bubbles:true}));if(!dialog.open)dialog.showModal();\n document.getElementById('newGName').focus();");
 once('</head>',String.raw`<style id="bc-nutrition-632">
#a71-add-dialog .a71-add-top{gap:8px}
#a71-add-dialog .bc-quick{gap:5px;padding-bottom:10px;border-bottom:1px solid var(--border)}
#a71-add-dialog .bc-quick>small{color:var(--muted);line-height:1.4;overflow-wrap:anywhere}
#a71-add-dialog .bc-quick input,#a71-add-dialog #a71-meal-search,#groceries .edit-fields input,#groceries .edit-fields select{font-size:16px;min-height:44px;max-width:100%;min-width:0;box-sizing:border-box}
#a71-add-dialog .todo-editor-head h3,#meal-editor-heading{min-width:0;overflow-wrap:anywhere;flex:1}
#a71-add-dialog #bc-advanced-meal[hidden],#groceryadd .bc-qa-launch[hidden],#meal-editor #b5315-log-save[hidden]{display:none!important}
#meal-editor #a71-save-meal,#meal-editor #b5315-log-save{min-height:44px;flex:1 1 125px;white-space:normal}
#meal-editor:has(#b5315-log-save:not([hidden])) #a71-save-meal{color:var(--accent-text);background:var(--accent-soft);border:1px solid var(--border)}
#groceries .list-edit-actions{flex-wrap:wrap;min-width:0}
#groceries .grocery-item .grocery-name{min-width:0;overflow-wrap:anywhere}
#menu .meal-view-body strong{overflow-wrap:anywhere}
</style>`+'</head>');
 return editor;
}
