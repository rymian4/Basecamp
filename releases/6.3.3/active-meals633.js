// Suggestions are derived from the visible day. Only explicit confirmation
// changes a plan. A skip keeps the original meal separate from active entries.
export function adaptMeals(editor){
 function before(needle,insert){
  if(editor.split(needle).length!==2)throw Error('Unexpected Daily log source near '+needle.slice(0,65));
  editor=editor.replace(needle,()=>insert+needle);
 }
 function bcResponsiveMeals(){
  const by=id=>document.getElementById(id),dialog=()=>by('bc-meal-adjust');
  const skippedMap=()=>state.preferences?.skippedMealsByKey||{};
  const skips=date=>Object.entries(skippedMap()).filter(([key,r])=>key.startsWith(date+'|')&&r?.rec?.name&&r.rec.status!=='eaten');
  const label=(key,r)=>mealSlotLabel(key.split('|')[1],r.rec);
  const skipped=(date,type)=>skips(date).some(([key,r])=>label(key,r).toLowerCase()===type.toLowerCase()||type==='Snack'&&/ snack$/i.test(label(key,r)));
  const active=rows=>rows.filter(r=>r.status==='eaten');
  // Silence the specific decision the user just made. A different target,
  // upcoming portion or meal status can justify a new check in the same day.
  function signal(date,rows){
   const goals=readGoals(state.goals);
   const items=rows.map(r=>[r.key,r.name,r.mealType,r.status,r.macroSource,r.recipe?.portion,
    Object.hasOwn(state.prepMealChecks||{},r.key),...mealMacroKeys.map(k=>r[k])]);
   items.sort((a,b)=>a[0].localeCompare(b[0]));
   return JSON.stringify([date,mealMacroKeys.map(k=>goals[k]),items,skips(date).map(([key])=>key).sort()]);
  }
  let dismissed='',pending=null;
  function suggest(date,rows){
   if(date!==mealToday()||!active(rows).length&&!skips(date).length||dismissed===signal(date,rows))return null;
   const goals=readGoals(state.goals),metrics=['protein','calories','carbs','fat'].filter(k=>goals[k]>0);
   const reliable=metrics.length>0&&rows.every(r=>
    (!r.macroSource||r.macroSource==='user-provided')&&metrics.every(k=>Number.isFinite(r[k])&&r[k]>=0));
   const totals=mealTotals(rows),available=reliable?metrics.filter(k=>totals[k].value<goals[k]):[];
   // Consider a quarter serving at most. Never infer a baseline portion or
   // scale a prepared meal, a logged meal or a record with ambiguous values.
   for(const metric of available){
    let best=null;
    for(const row of rows){
     const rec=state.mealEntries[row.key];
     if(rec?.status!=='planned'||!rec.recipe||!rec[metric]||Object.hasOwn(state.prepMealChecks||{},row.key))continue;
     if(mealMacroKeys.some(k=>rec[k]!==undefined&&(!Number.isFinite(rec[k])||rec[k]<0)))continue;
     let recipe,scaled;
     try{
      recipe=b53161ValidateRecipe(rec.recipe);
      if(recipe.portion<.5)continue;
      scaled=b53161ScaleMacros(rec,recipe.portion,recipe.portion+.25);
     }catch{continue}
     const delta=scaled[metric]-rec[metric];
     if(!(delta>=.05)||metrics.some(k=>totals[k].value+scaled[k]-rec[k]>goals[k]+1e-7))continue;
     if(!best||delta>best.delta){
      const next={...rec,...scaled,recipe:{...rec.recipe,portion:recipe.portion+.25}};
      best={kind:'portion',key:row.key,rec,next,metric,delta,total:totals[metric].value,goal:goals[metric]};
     }
    }
    if(best)return best;
   }
   if(rows.some(r=>(r.status!=='eaten'||!reliable)&&/snack/i.test(mealSlotLabel(r.slot,r)))||skipped(date,'Snack'))return null;
   if(reliable&&!available.length)return null;
   // Breakfast alone is too early to suggest a snack from a whole-day goal.
   const mainOpen=bcMealSlots.missing(rows,date).some(t=>t==='Lunch'||t==='Dinner');
   if(!skips(date).length&&(!reliable||mainOpen))return null;
   const metric=available[0];
   return {kind:'snack',metric,total:metric?totals[metric].value:null,goal:metric?goals[metric]:null};
  }
  function progress(s){
   const unit={protein:'g protein',calories:'kcal',carbs:'g carbs',fat:'g fat'}[s.metric];
   return mealNumber(s.total)+' of '+mealNumber(s.goal)+' '+unit;
  }
  function markup(date,rows,s=suggest(date,rows)){
   const undo=skips(date).map(([key,r])=>
    '<div class="bc-meal-skipped"><span>Skipped · '+esc(label(key,r))+' · '+esc(r.rec.name)+'</span><button type="button" data-key="'+esc(key)+'" aria-label="'+esc('Restore planned meal '+r.rec.name)+'" onclick="bcActiveMeals.restore(this.dataset.key)">'+(state.mealEntries?.[key]?'Restore separately':'Undo')+'</button></div>').join('');
   if(!s)return undo;
   const notes=s.metric?'Day plan · '+progress(s):skips(date).length?'After a skipped meal':'For later today';
   const title=s.kind==='portion'?'Add ¼ serving to '+s.rec.name+'?':s.metric?'Room for a snack':'Plan a snack?';
   return undo+'<aside class="bc-meal-adapt no-print" aria-label="Meal suggestion"><div><strong>'+esc(title)+'</strong><small>'+esc(notes)+'</small></div><button type="button" class="bc-adapt-open" aria-haspopup="dialog" onclick="bcActiveMeals.review()">'+(s.kind==='portion'?'Review':'Plan snack')+'</button><button type="button" class="bc-adapt-close" aria-label="Dismiss meal suggestion" onclick="bcActiveMeals.dismiss()">×</button></aside>';
  }
  function home(date,rows){
   const s=suggest(date,rows);
   if(!s)return '';
   const msg=s.kind==='portion'?'Adjust '+s.rec.name+' by ¼ serving?':'Plan a snack?';
   return '<div class="bc-home-adjust"><button type="button" class="home-link" onclick="bcActiveMeals.openToday()">'+homeGlyph('spark')+'<span>'+esc(msg)+'</span><span aria-hidden="true">›</span></button><button class="home-link" type="button" aria-label="Dismiss meal suggestion" onclick="bcActiveMeals.dismissToday()">×</button></div>';
  }
  function openToday(){b5315MealFilter='all';homeOpenMeals();review()}
  function dismissToday(){dismissed=signal(mealToday(),mealDayEntries(state,mealToday()));renderHomeDashboard();renderMenu()}
  function dismiss(){
   dismissed=signal(selectedMealDate,mealDayEntries(state,selectedMealDate));renderMenu();renderHomeDashboard();
  }
  function snapshot(date){
   const rows=mealDayEntries(state,date);
   return JSON.stringify([date,mealToday(),rows,rows.map(r=>state.prepMealChecks?.[r.key]),skips(date),readGoals(state.goals)]);
  }
  function show(change,title,body,button){
   pending={...change,date:selectedMealDate,stamp:snapshot(selectedMealDate)};
   by('bc-adjust-title').textContent=title;
   by('bc-adjust-detail').innerHTML=body;
   by('bc-adjust-confirm').textContent=button;
   by('bc-adjust-snack').hidden=change.kind!=='portion';
   dialog().showModal();dialog().scrollTop=0;
  }
  function snack(){
   const date=selectedMealDate;if(date!==mealToday())return;
   if(dialog().open)dialog().close();pending=null;
   a71OpenAdd(date,'Snack');
   by('a71-add-title').textContent='Plan a snack · '+mealDateText(date);
   const field=by('a71-add-dialog').querySelector('.bc-quick input');
   field.placeholder='What would you like for a snack?';field.focus({preventScroll:true});
  }
  function review(){
   const date=selectedMealDate,s=suggest(date,mealDayEntries(state,date));
   if(!s){renderMenu();return}
   if(s.kind==='snack'){snack();return}
   const lines=mealMacroKeys.filter(k=>Number.isFinite(s.rec[k])).map(k=>{
    const name={calories:'Calories (kcal)',protein:'Protein (g)',carbs:'Carbs (g)',fat:'Fat (g)'}[k];
    return '<div class="bc-adjust-line"><span>'+name+'</span><b>'+b53161Qty(s.rec[k])+' → '+b53161Qty(s.next[k])+'</b></div>';
   }).join('');
   const unit={protein:'g protein',calories:'kcal',carbs:'g carbs',fat:'g fat'}[s.metric];
   show(s,'Review portion','<p>'+esc(mealDateText(date))+' · '+esc(mealSlotLabel(s.key.split('|')[1],s.rec))+'</p><h4>'+esc(s.rec.name)+'</h4><div class="bc-adjust-line"><span>Servings</span><b>'+b53161Qty(s.rec.recipe.portion)+' → '+b53161Qty(s.next.recipe.portion)+'</b></div>'+lines+
    '<p>Logged and planned · '+mealNumber(s.total)+' → '+mealNumber(s.total+s.delta)+' '+unit+'. Your saved goal is '+mealNumber(s.goal)+' '+unit+'.</p>'+b53161RecipeView(s.next)+'<p>Only this planned portion changes. Logged meals and saved recipes stay as they are.</p>','Apply portion');
  }
  function skipButton(date,slot,rec){
   return date<=mealToday()&&rec.status!=='eaten'?'<button type="button" class="bc-meal-skip" data-slot="'+esc(slot)+'" aria-label="'+esc('Skip '+rec.name)+'" aria-haspopup="dialog" onclick="bcActiveMeals.skip(this.dataset.slot)">Skip</button>':'';
  }
  function skip(slot){
   const date=selectedMealDate;
   if(date>mealToday())return;
   const r=a71RemovePatch(state,date,slot)?.removed;
   if(!r)return;
   show({kind:'skip',slot},'Skip this meal?','<p>'+esc(mealDateText(date))+' · '+esc(label(r.key,r))+'</p><h4>'+esc(r.rec.name)+'</h4><p>This removes the meal from the day’s plan and prep list. It stays under Skipped with Undo. No meal or habit will be marked complete.</p>','Skip meal');
  }
  function confirm(){
   const c=pending;if(!c||!dialog().open)return;
   pending=null;dialog().close();
   if(selectedMealDate!==c.date||snapshot(c.date)!==c.stamp){renderMenu();alert('Your plan changed. Review the meal again.');return}
   if(c.kind==='skip'){
    const result=a71RemovePatch(state,c.date,c.slot);if(!result)return;
    const {key,rec,hadPrep,prep}=result.removed;
    const saved={rec,...(hadPrep?{prep}:{})},map={...skippedMap()};
    if(Object.hasOwn(map,key)){
     const prior=map[key],priorKey=mealDateKey(c.date,'extra-'+demoUUID());
     map[priorKey]={...prior,rec:{...prior.rec,mealType:label(key,prior)}};
    }
    map[key]=saved;
    Object.assign(state,result.patch);
    state.preferences={...state.preferences,skippedMealsByKey:map};
   }else{
    const rows=mealDayEntries(state,c.date),s=suggest(c.date,rows);
    if(s?.kind!=='portion'||s.key!==c.key||JSON.stringify(s.next)!==JSON.stringify(c.next))return;
    state.mealEntries={...state.mealEntries,[s.key]:s.next};
    dismissed=signal(c.date,mealDayEntries(state,c.date));
   }
   b5315MealFilter='all';saveMealChanges();
  }
  function restore(key){
   const date=selectedMealDate,r=skippedMap()[key];
   if(!key.startsWith(date+'|')||!r?.rec?.name||r.rec.status==='eaten'||date>mealToday())return;
   const occupied=Object.hasOwn(state.mealEntries||{},key);
   const target=occupied?mealDateKey(date,'extra-'+demoUUID()):key;
   const rec=occupied?{...r.rec,mealType:label(key,r)}:r.rec;
   const patch=a71UndoPatch(state,{key:target,rec,hadPrep:Object.hasOwn(r,'prep'),prep:r.prep});if(!patch)return;
   const prefs={...state.preferences},map={...skippedMap()};
   delete map[key];
   prefs.skippedMealsByKey=map;
   Object.assign(state,patch);state.preferences=prefs;b5315MealFilter='all';saveMealChanges();
  }
  return {home,openToday,dismissToday,markup,skipped,skipButton,skip,restore,dismiss,snack,review,confirm,suggest};
 }
 before('let b53189RenderedMealDate=',bcResponsiveMeals.toString()+'\nconst bcActiveMeals=bcResponsiveMeals();\n');
 before('+bcDrinks.summary(today,true)', '+bcActiveMeals.home(today,mealDayEntries(state,today))');
 before('a71RemoveButton(selectedMealDate,slot,rec)','bcActiveMeals.skipButton(selectedMealDate,slot,rec)+');
 before('+a71UndoMarkup(selectedMealDate)',"+(b5315MealFilter==='all'?bcActiveMeals.markup(selectedMealDate,entries,advice):'')");
 before('<dialog id="meal-editor"',[
  '<dialog id="bc-meal-adjust" aria-labelledby="bc-adjust-title">',
  '<div class="todo-editor-head"><h3 id="bc-adjust-title"></h3><button type="button" aria-label="Cancel" onclick="this.closest(&quot;dialog&quot;).close()">×</button></div>',
  '<div id="bc-adjust-detail"></div>',
  '<button type="button" id="bc-adjust-snack" onclick="bcActiveMeals.snack()">Plan a snack instead</button>',
  '<div class="todo-editor-actions"><button type="button" onclick="this.closest(&quot;dialog&quot;).close()">Cancel</button><button type="button" class="primary" id="bc-adjust-confirm" onclick="bcActiveMeals.confirm()">Apply portion</button></div></dialog>'
 ].join('\n'));
 before('</head>',[
  '<style id="bc-active-meal-styles">',
  '#home .bc-home-adjust{display:flex;align-items:center;gap:5px;background:var(--accent-soft);border-radius:10px;padding-left:8px;margin-top:6px}#home .bc-home-adjust button{display:flex;align-items:center;justify-content:center;gap:7px;text-align:left;min-width:44px;min-height:44px;white-space:normal;overflow-wrap:anywhere}#home .bc-home-adjust button:first-child{flex:1}#home .bc-home-adjust button:first-child span:first-of-type{flex:1}#home .bc-home-adjust button:last-child{font-size:18px}',
  '#dayeditor .bc-meal-adapt,#dayeditor .bc-meal-skipped{display:flex;align-items:center;gap:6px;margin:6px 0;padding:6px 6px 6px 11px;border:1px solid var(--border);border-radius:12px;font-size:13px;line-height:1.3}',
  '#dayeditor .bc-meal-adapt{background:var(--accent-soft);border-color:var(--accent-border)}',
  '#dayeditor .bc-meal-adapt>div,#dayeditor .bc-meal-skipped>span{flex:1;min-width:0;overflow-wrap:anywhere}',
  '#dayeditor .bc-meal-adapt small{display:block;color:var(--muted);font-size:12px;margin-top:2px}',
  '#dayeditor :is(.bc-meal-adapt,.bc-meal-skipped) button,#dayeditor .bc-meal-skip,#bc-meal-adjust button{min-width:44px;min-height:44px}',
  '#dayeditor .bc-meal-adapt button,#dayeditor .bc-meal-skipped button{font-size:13px;padding:6px 8px}',
  '#dayeditor .bc-meal-adapt .bc-adapt-close,#dayeditor .bc-meal-skip{padding:3px 0;border:0;background:transparent;color:var(--muted);box-shadow:none;font-size:20px}',
  '#dayeditor .bc-meal-skip{font-size:13px}#dayeditor .bc-meal-skipped button{max-width:46%;white-space:normal}',
  '#bc-meal-adjust{width:min(92vw,440px);max-height:88dvh;padding:16px;overflow:auto;overflow-wrap:anywhere;box-sizing:border-box;border:1px solid var(--border);border-radius:16px;background:var(--surface);color:var(--ink)}',
  '#bc-meal-adjust [hidden]{display:none!important}#bc-meal-adjust::backdrop{background:#0006}',
  '#bc-meal-adjust .bc-adjust-line{display:flex;flex-wrap:wrap;gap:5px;justify-content:space-between;padding:7px 0;border-bottom:1px solid var(--border);font-size:14px}',
  '#bc-meal-adjust p{font-size:14px;line-height:1.4}#bc-meal-adjust h4{margin:10px 0}#bc-meal-adjust #bc-adjust-snack{width:100%;margin:2px 0 10px}',
  '</style>'
 ].join('\n'));
 return editor;
}
