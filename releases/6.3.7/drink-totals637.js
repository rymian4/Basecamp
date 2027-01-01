// Nutrition is a read-only projection. No beverage is persisted in mealEntries,
// scheduled as a meal, included in a meal count, or sent through a habit hook.
export function integrateDrinkTotals(editor){
 function patch(oldText,newText,n=1){
  if(editor.split(oldText).length!==n+1)throw Error('Drink totals source changed near '+oldText.slice(0,90));
  editor=editor.split(oldText).join(newText);
 }
 function bcIntakeTotals(eaten,drinks){
  const logged=eaten.concat(drinks),totals=mealTotals(logged);
  for(const key of mealMacroKeys){
   const t=totals[key];
   t.items=logged.length;
   t.estimated=drinks.some(r=>r.macroSource==='estimated'&&Number.isFinite(r[key]));
  }
  return totals;
 }
 patch('function mealTotals(records){',bcIntakeTotals.toString()+'\nfunction mealTotals(records){');
 // The count badge still refers to meals. A drink-only day can show nutrition
 // with its own badge, and only one copy of the existing fluid controls.
 patch("future=selectedMealDate>mealToday(),main=future?entries:eaten;\n if(!entries.length){",
       "future=selectedMealDate>mealToday(),drinks=future?[]:bcDrinks.nutrition(selectedMealDate),main=future?entries:eaten.concat(drinks);\n if(!entries.length&&!drinks.length){");
 patch("eaten.length+'/'+entries.length+' logged')+'</small></div>'+b5315MacroGrid(main,g,true)",
       "entries.length?eaten.length+'/'+entries.length+' meals':drinks.length+(drinks.length===1?' drink':' drinks'))+'</small></div>'+b5315MacroGrid(main,g,true)");
 patch("Includes logged and remaining planned meals.</p>'+b5315MacroGrid(entries)",
       "Includes logged nutrition and remaining planned meals.</p>'+b5315MacroGrid(entries.concat(drinks))");
 patch(`(partial?'<small class="b5315-known">Totals may be partial: some meal values are missing.</small>':'')`,
       `(partial||drinks.some(r=>r.macroSource==='estimated')?'<small class="b5315-known">'+[drinks.some(r=>r.macroSource==='estimated')?'Includes drink estimates.':'',partial?'Some nutrition values are missing.':''].filter(Boolean).join(' ')+'</small>':'')`);
 patch("(!entries.length||v6ModulePref('nutrition').hidden.includes('totals')?bcDrinks.summary(selectedMealDate):'')",
       "((!entries.length&&!bcDrinks.nutrition(selectedMealDate).length)||v6ModulePref('nutrition').hidden.includes('totals')?bcDrinks.summary(selectedMealDate):'')");
 // Only nutrition changes invalidate meal advice. A renamed drink or an
 // additional glass of plain water should not revive a dismissed suggestion.
 patch('  function signal(date,rows){',`  function drinkSignal(date){
   const totals=bcIntakeTotals([],bcDrinks.nutrition(date));
   return mealMacroKeys.map(k=>[totals[k].value,totals[k].count<totals[k].items]);
  }
  function signal(date,rows){`);
 patch('return JSON.stringify([date,mealMacroKeys.map(k=>goals[k]),items,','return JSON.stringify([date,drinkSignal(date),mealMacroKeys.map(k=>goals[k]),items,');
 patch('skips(date),readGoals(state.goals)]);','skips(date),drinkSignal(date),readGoals(state.goals)]);');
 patch('   const reliable=metrics.length>0&&rows.every(r=>',`   const drinks=bcDrinks.nutrition(date),totals=bcIntakeTotals(rows,drinks);
   // Missing values must never become permission to increase a portion.
   if(drinks.length&&metrics.some(k=>totals[k].count<totals[k].items||totals[k].value>=goals[k]))return null;
   const reliable=metrics.length>0&&rows.every(r=>`);
 patch('const totals=mealTotals(rows),available=reliable?', 'const available=reliable?');
 patch("'Day plan · '+progress(s)","'Day plan · '+(bcDrinks.nutrition(date).some(r=>r.macroSource==='estimated')?'≈ ':'')+progress(s)");
 patch("'<p>Logged and planned · '+mealNumber(s.total)", "'<p>Logged and planned · '+(bcDrinks.nutrition(date).some(r=>r.macroSource==='estimated')?'≈ ':'')+mealNumber(s.total)");
 // History includes drink-only dates and retains By meal and By date filters.
 // Only the display projection is grouped with meals. It carries no meal slot.
 patch('placeholder="Search meals or dates" aria-label="Search meal history"','placeholder="Meals, drinks or dates" aria-label="Search meal and drink history"');
 patch("const today=mealToday(),dates=[...new Set(Object.keys(state.mealEntries||{}).map(k=>k.split('|')[0]).filter(d=>mealValidDate(d)&&d<=today))].sort().reverse();",
       "const today=mealToday(),beverages=bcDrinks.nutritionByDate(state),dates=[...new Set(Object.keys(state.mealEntries||{}).map(k=>k.split('|')[0]).concat([...beverages.keys()]).filter(d=>mealValidDate(d)&&d<=today))].sort().reverse();");
 patch('  const matches=entries.filter(m=>(!filter||',`  const drinks=beverages.get(date)||[];
  const history=entries.concat(drinks.map(r=>({...r,drinkHistory:true,status:'eaten',mealType:'Drink'})));
  const matches=history.filter(m=>(!filter||`);
 patch("id:mealKey(m,''),detail:[m.mealType,m.status==='eaten'?'Logged':m.status==='skipped'?'Skipped':'Planned',mealMacroText(m)]",
       "id:m.drinkHistory?'drink:'+key(m.name):mealKey(m,''),detail:m.drinkHistory?['Drink',m.macroSource==='estimated'?'Estimated':'',Number.isFinite(m.calories)?mealNumber(m.calories)+' kcal':'',Number.isFinite(m.sugar)?mealNumber(m.sugar)+' g sugar':''].filter(Boolean).join(' · '):[m.mealType,m.status==='eaten'?'Logged':m.status==='skipped'?'Skipped':'Planned',mealMacroText(m)]");
 patch("cal=mealTotals(eaten).calories,meta=eaten.length+'/'+entries.length+' logged'+(cal.count?' · '+mealNumber(cal.value)+' known kcal':''),status=eaten.length===entries.length?'logged':eaten.length?'partial':'planned';",
       "drinks=beverages.get(date)||[],cal=bcIntakeTotals(eaten,drinks).calories,meta=(entries.length?eaten.length+'/'+entries.length+' meals':drinks.length+(drinks.length===1?' drink':' drinks'))+(cal.count?' · '+(cal.estimated?'≈':'')+mealNumber(cal.value)+(cal.count<cal.items?' known':'')+' kcal':''),status=eaten.length===entries.length?'logged':eaten.length||drinks.length?'partial':'planned';");
 // Home widgets and date-based overviews keep meal completion independent
 // from complete/partial nutrient readings.
 patch("totals:mealTotals(meals.filter(x=>x.status==='eaten'))","totals:bcIntakeTotals(meals.filter(x=>x.status==='eaten'),bcDrinks.nutrition(today))");
 patch('Math.min(t.count,eaten.length):0;return {key,label:', 'Math.min(t.count,t.items??eaten.length):0;return {key,label:');
 patch("value:known?number(t.value)+(key==='calories'?' kcal':' g'):'—',known,partial:known>0&&known<eaten.length",
       "value:known?(t.estimated?'≈':'')+number(t.value)+(key==='calories'?' kcal':' g'):'—',known,partial:known>0&&known<(t.items??eaten.length)");
 patch("c?.count?num(c.value)+' kcal'+(c.count<logged?", "c?.count?(c.estimated?'≈':'')+num(c.value)+' kcal'+(c.count<(c.items??logged)?");
 patch("p?.count?num(p.value)+' g':'—','nutrition',p?.count?p.count<logged?", "p?.count?(p.estimated?'≈':'')+num(p.value)+' g':'—','nutrition',p?.count?p.count<(p.items??logged)?");
 patch('function overviewDay(planner,date){','function overviewDay(planner,date,drinks=bcDrinks.nutrition(date,planner)){');
 patch('totals=mealTotals(eaten),habits=habitTrackerStats','totals=bcIntakeTotals(eaten,drinks),habits=habitTrackerStats');
 patch("c.count?b539Num(c.value)+(g.calories?", "c.count?(c.estimated?'≈':'')+b539Num(c.value)+(g.calories?");
 patch("d.eaten.length?(d.totals[k].count<d.eaten.length?'Partial macros today':'Logged today'):'No meals logged today'",
       "d.totals[k].items?(d.totals[k].count<d.totals[k].items?'Partial today':d.totals[k].estimated?'Estimated today':'Logged today'):'No nutrition logged today'");
 // Progress uses a single date index per range. Diet soda and days with
 // only drinks do not add a meal-log day or bias the daily meal averages.
 patch('rows=dates.map(date=>overviewDay(planner,date))','drinkDays=bcDrinks.nutritionByDate(planner),rows=dates.map(date=>overviewDay(planner,date,drinkDays.get(date)||[]))');
 patch('r.totals[k].count===r.eaten.length','r.totals[k].count===(r.totals[k].items??r.eaten.length)',2);
 patch("return Array.from({length:span},(_,i)=>{const date=mealShift(start,i),meals=mealDayEntries(planner,date),eaten=meals.filter(r=>r.status==='eaten'),totals=mealTotals(eaten),",
       "const drinkDays=bcDrinks.nutritionByDate(planner);\n return Array.from({length:span},(_,i)=>{const date=mealShift(start,i),meals=mealDayEntries(planner,date),eaten=meals.filter(r=>r.status==='eaten'),totals=bcIntakeTotals(eaten,drinkDays.get(date)||[]),");
 patch('value:t.value,known:t.count,allKnown:t.count===count','value:t.value,known:t.count,items:t.items??count,estimated:!!t.estimated,allKnown:t.count===(t.items??count)',2);
 patch('filter(d=>d.values[k]?.allKnown)','filter(d=>d.count>0&&d.values[k]?.allKnown)',2);
 patch("v.allKnown?'All logged meals have values':v.known+'/'+todayRow.count+' logged meals have values'", "v.allKnown?(v.estimated?'Includes drink estimates':'All logged items have values'):v.known+'/'+v.items+' logged items have values'");
 patch("* Some logged meals lack a value. Dashes indicate missing data, not zero.","* Some items lack a value. Dashes indicate missing data.");
 patch("Only days with a value for every logged meal count for each nutrient.","Averages include meal days with complete nutrient data, including drink estimates.");
 patch("Averages include only days with known values for all logged meals; this does not guarantee full daily intake.","Averages use meal days with complete nutrient data and can include drink estimates.");
 patch("Averages use days when every logged meal has that nutrient recorded.","Averages use meal days with that nutrient recorded for all logged items, including drink estimates.");
 patch("!v?'No known value':!v.allKnown?'Partial values':r.coverage==='partial'?'Some meals unlogged':'Logged values'",
       "!v?'No known value':!v.allKnown?'Partial values':!r.count?'Drinks only':v.estimated?'Includes estimates':r.coverage==='partial'?'Some meals unlogged':'Logged values'");
 return editor;
}
