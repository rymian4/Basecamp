// All meal actions use the planner's normal meal, portion, shopping and prep records.
// This function is copied into the isolated editor, so its only dependencies are editor helpers and api.
export function bcMeals(api){
 const norm=s=>String(s||'').trim().toLowerCase().replace(/^(?:an?|the|my) /,'').replace(/[\s-]+/g,' ');
 const cap=s=>s.charAt(0).toUpperCase()+s.slice(1);
 const fail=s=>{throw Error(s)};
 const days='mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:rs?(?:day)?)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?';
 const dayNames=['monday','tuesday','wednesday','thursday','friday','saturday','sunday'];
 const types='breakfast|lunch|dinner|brunch|dessert|morning snack|afternoon snack|evening snack|snack|pre-workout|post-workout';
 const notPast=d=>d<api.date()?api.date():d;
 const weekIndex=d=>dayNames.findIndex(x=>x.startsWith(d.toLowerCase().slice(0,3)));
 const dayList=(from,to)=>{
  if(!mealValidDate(from)||!mealValidDate(to)||to<from||to>mealShift(from,30))fail('Choose a range of up to 31 days.');
  const dates=[];for(let d=from;d<=to;d=mealShift(d,1))dates.push(d);
  return dates;
 };
 function datesFor(text,ctx){
  const today=api.date(),base=ctx.date||today;
  const week=text.match(/\b(this|next) week\b/i);
  const range=text.match(new RegExp('\\b(?:from )?('+days+')\\s*(?:through|thru|to|[-–])\\s*('+days+')\\b','i'));
  const start=week?mealShift(a610Monday(today),/^next/i.test(week[1])?7:0):a610Monday(base);
  if(week)text=text.replace(week[0],'').trim();
  if(range){
   const first=weekIndex(range[1]),last=weekIndex(range[2]);
   let from=mealShift(start,first);
   if(!week&&from<today)from=mealShift(from,7);
   const to=mealShift(from,(last-first+7)%7);
   return {text:text.replace(range[0],'').trim(),dates:dayList(from,to)};
  }
  if(week)return {text,dates:dayList(notPast(start),mealShift(start,6))};
  const canonical=text.replace(new RegExp('\\b('+days+')\\b','gi'),d=>dayNames[weekIndex(d)]);
  const stripped=api.stripDay(canonical).trim(),explicit=stripped!==canonical;
  const date=explicit?api.day(canonical,today):base;
  const span=ctx.kind==='prep'&&!explicit?ctx.span||1:1;
  return {text:stripped,dates:dayList(date,mealShift(date,span-1))};
 }
 function library(name){
  for(const [kind,map] of [['saved',state.mealLibrary],['recipe',state.recipeLibrary],['food',state.foodLibrary]]){
   const ids=Object.keys(map||{}).filter(k=>norm(map[k]?.name)===norm(name));
   if(ids.length>1)fail('Multiple matches for '+name+'. Choose one in your library.');
   if(ids.length){
    const source=a73SourceRecord(state,kind,ids[0]);
    if(!source)fail('Check the saved details for '+name+'.');
    return a72Snapshot(source);
   }
  }
  return null;
 }
 function readName(text){
  const macros={};
  const name=text.replace(/^my /i,'').replace(/\b(\d+(?:\.\d+)?)\s*(?:g(?:rams?)?\s*(?:of )?)?(calories|kcal|cals?|protein|carbs|fat)\b/gi,(_,v,k)=>{
   k=/cal/i.test(k)?'calories':k.toLowerCase();
   if(Object.hasOwn(macros,k)||Number(v)>(k==='calories'?20000:2000))fail('Check the nutrition amounts.');
   macros[k]=Number(v);return '';
  }).replace(/(?:[,\s·-]|\band\b)+$/gi,'').trim();
  if(!name||name.length>250||/^(?:add|plan|change|move|remove|delete|replace|repeat|copy|skip|log|this|it|my|a|an|the|and|for)\b/i.test(name.replace(/^(a|an|the|my) (?=\S)/i,'')))fail('Include the name of the meal.');
  return {name,macros};
 }
 function parseType(text){
  const match=text.match(new RegExp('(?:^|\\s)(?:for|as|at) (?:my )?(?:an? )?('+types+')\\b|^('+types+')\\s*[:,]\\s*','i'));
  return {mealType:match?cap((match[1]||match[2]).toLowerCase()):'',name:text.replace(match?.[0]||'',' ').trim()};
 }
 function sourceFor(text,mealType){
  const {name,macros}=readName(text),saved=library(name);
  const rec=saved||{name:cap(name),notes:''};
  rec.mealType=mealType||rec.mealType||'Snack';
  if(Object.keys(macros).length)delete rec.macroSource;
  return {rec:Object.assign(rec,macros),macros,saved:!!saved};
 }
 const nutrition=r=>mealMacroText(r)||'No nutrition entered';
 const same=(a,b)=>norm(a.name)===norm(b.name)&&norm(mealSlotLabel(a.slot,a))===norm(b.mealType);
 function checkDates(dates,done){
  if(done&&dates.some(d=>d>api.date()))fail('A future meal can only be planned.');
  if(!done&&dates.some(d=>!a72DateAllowed(d,api.date())))fail('Plan a date from today through the next year.');
 }
 function plan(record,dates,shop=false,allowExtra=false){
  checkDates(dates,false);
  const rows=dates.map(date=>({date,record}));
  const preview=a72Preview(state,rows,allowExtra);
  if(!preview.ready.length)fail('These meal slots are already filled. Use Swap meal to replace a plan.');
  const valid=preview.ready.map(r=>r.date);
  const detail=[valid.map(d=>mealDateText(d)).join(', '),nutrition(record)];
  if(preview.skipped.length)detail.push('Already filled, skipping '+preview.skipped.map(x=>mealDateText(x.date)).join(', '));
  if(shop&&!a74Recipe(record))detail.push('Add ingredients to your saved recipe to calculate groceries.');
  const actions=[{label:'Plan '+record.name+' · '+record.mealType,detail:detail.join(' · '),apply(){
   Object.assign(state,a72ApplyPreview(state,preview,allowExtra));
  }}];
  if(shop&&a74Recipe(record)){
   const records=valid.map(date=>({...record,key:date})),extra=groceries(records,true);
   actions.push(...extra);
   if(!extra.length)actions[0].detail+=' · Already listed, check '+a74Consolidate(records).items.map(i=>i.name+' '+i.qty).join(', ');
  }
  return actions;
 }
 function log(record,date,macros={},slot=''){
  checkDates([date],true);
  const matches=mealDayEntries(state,date).filter(r=>same(r,record));
  if(!slot&&matches.length>1)fail('Select the matching meal in your daily log.');
  const target=slot||matches[0]?.slot;
  const key=target&&mealDateKey(date,target),previous=key&&state.mealEntries?.[key];
  if(target&&!previous)fail('Reopen your meal.');
  if(previous?.status==='eaten')fail('Already logged. Add another serving manually.');
  const result={...(previous||record),...macros,status:'eaten'};
  if(Object.keys(macros).length)delete result.macroSource;
  const snapshot=JSON.stringify(previous);
  return {label:'Log '+result.name+' · '+record.mealType,detail:[mealDateText(date),nutrition(result),previous?'Use existing plan':''].filter(Boolean).join(' · '),apply(){
   if(key&&JSON.stringify(state.mealEntries?.[key])!==snapshot||!key&&mealDayEntries(state,date).some(r=>same(r,record)))fail('The meal log changed. Please review again.');
   const id=target||a72NewSlot(state.mealEntries||{},date);
   state.mealEntries={...state.mealEntries,[mealDateKey(date,id)]:clone(result)};
   if(!target&&state.mealOrder)a72AppendOrder(state.mealOrder,date,id);
  }};
 }
 function groceries(records,optional=false){
  const {items,missing}=a74Consolidate(records);
  if(!items.length&&!optional)fail('No ingredients found. Save ingredients with the meal or recipe first.');
  const existing=items.filter(i=>(state.groceries||[]).some(g=>norm(g.name)===norm(i.name)));
  const available=items.filter(i=>!existing.includes(i));
  if(!available.length&&!optional)fail('All matching ingredients are already on your grocery list. Check quantities in Build groceries.');
  return available.map((i,index)=>{
   const action=api.life.grocery(i.name,i.qty,i.category);
   const note=index===0?[existing.length?'Already on list, check quantities for '+existing.map(i=>i.name).join(', '):'',missing.length?'No ingredients saved for '+missing.map(i=>i.name).join(', '):''].filter(Boolean).join(' · '):'';
   return {...action,group:'Groceries',selected:!optional,detail:[action.detail,note].filter(Boolean).join(' · ')};
  });
 }
 function edit(text,ctx){
  const [date,slot]=ctx.id.split('|'),old=state.mealEntries?.[ctx.id];
  if(!old||!slot)fail('Reopen the meal first.');
  const record=a72Snapshot(old,slot),snapshot=JSON.stringify(old);
  if(/^(?:repeat|copy|schedule|plan)\b/i.test(text)){
   const parsed=datesFor(text.replace(/^(?:repeat|copy|schedule|plan)(?: (?:this|it)(?: meal)?)?/i,'').trim(),{...ctx,date:mealShift(date,1)});
   const type=parseType(parsed.text);
   if(type.name)fail('Try “Repeat this for lunch tomorrow”.');
   return plan({...record,mealType:type.mealType||record.mealType},parsed.dates);
  }
  if(/\b(?:groceries|grocery list|ingredients)\b/i.test(text))return groceries([record]);
  const part=text.match(/^(?:i )?(?:just )?(?:only )?(?:(ate|had|log|finished|eaten|set(?: (?:the )?portion)?(?: to)?) )?(?:only )?(half|1\/2|½|a quarter|one quarter|1\/4|¼|three quarters|3\/4|¾|\d{1,3}\s*%)(?: of)?(?: (?:this|it|my meal|the meal|this meal))?$/i);
  if(part){
   const portion=part[2].toLowerCase(),fraction=portion.includes('%')?parseInt(portion,10)/100:/^(half|1\/2|½)$/.test(portion)?.5:/^(three quarters|3\/4|¾)$/.test(portion)?.75:.25;
   if(fraction<=0||fraction>1)fail('Choose a portion between 1% and 100%.');
   if(date>api.date()&&part[1]&&!/^set/i.test(part[1]))fail('A future meal can only be planned.');
   const done=old.status==='eaten'||date<=api.date()&&!/^set/i.test(part[1]||'');
   const base=old.recipe?.portion||1,scaled=b53161ScaleMacros(old,base,base*fraction);
   const percent=Math.round(fraction*100)+'%';
   const result={...old,...scaled,status:done?'eaten':'planned'};
   if(old.recipe)result.recipe={...old.recipe,portion:base*fraction};
   else result.notes=[old.notes,'Portion '+percent+' of previous amount'].filter(Boolean).join('\n');
   if((result.notes||'').length>5000)fail('Shorten the notes first.');
   return [{label:(done?'Log ':'Set ')+percent+' of '+old.name,detail:mealDateText(date)+' · '+nutrition(result),apply(){
    if(JSON.stringify(state.mealEntries?.[ctx.id])!==snapshot)fail('Meal changed. Review the portion again.');
    state.mealEntries[ctx.id]=result;
    if(state.prepMealChecks)delete state.prepMealChecks[ctx.id];
   }}];
  }
  if(/^(?:add|include|i (?:also )?(?:had|ate)) /i.test(text)){
   const items=text.replace(/^(?:add|include|i (?:also )?(?:had|ate)) /i,'').replace(/ (?:to|with) (?:this|it|this meal)$/i,'').split(/\s*(?:,\s*(?:and )?|\band\b)\s*/i).filter(Boolean);
   if(items.length>8||!items.length)fail('Add one to eight foods at a time.');
   const seen=new Set();
   return items.flatMap(item=>{
    const {rec,macros}=sourceFor(item,record.mealType);
    if(seen.has(norm(rec.name)))fail('Include the quantity with each food.');
    seen.add(norm(rec.name));
    return old.status==='eaten'||/^i /i.test(text)?[log(rec,date,macros)]:plan(rec,[date],false,true);
   });
  }
  if(/^(?:i )?(?:(?:just )?(?:ate|had|log|finished|mark) (?:this|it)(?: as eaten)?|mark as eaten|log|eaten)$/i.test(text))return [log(record,date,{},slot)];
  fail('Try “I ate half of this”, “Add a banana” or “Repeat this for lunch tomorrow”.');
 }
 function prepHint(){
  const upcoming=b53162PrepRows(state,api.date(),3).filter(r=>!r.prepared);
  if(!upcoming.length)return 'No meals waiting for prep in the next three days.';
  const names=[...new Set(upcoming.map(r=>r.name))];
  return 'Next to prep · '+names.slice(0,3).join(', ')+(names.length>3?' and '+(names.length-3)+' more':'');
 }
 function prep(text,ctx){
  const shopping=/\b(?:groceries|grocery list|ingredients)\b/i.test(text);
  const cleaned=text.replace(/^(?:i )?(?:just )?(?:prepped|prepared|made|finished prepping|mark|add|build|get|buy|show|make) /i,'').replace(/^(?:the )?(?:groceries|grocery list|ingredients)(?: (?:for|from))?\b/i,'').replace(/ (?:as )?(?:prepped|prepared|ready)$/i,'').trim();
  const {text:name,dates}=datesFor(cleaned,ctx);
  const all=/^(?:all|my|the)?\s*(?:my )?(?:planned )?(?:meal plan|meals|everything|all|this|these)?$/i.test(name);
  const records=dates.flatMap(date=>mealDayEntries(state,date).filter(r=>r.status!=='eaten'&&!a74IsPrepared(state,r.key,r)&&(all||norm(r.name)===norm(name)||norm(mealSlotLabel(r.slot,r))===norm(name))).map(r=>({...r,date})));
  if(shopping){
   if(!records.length&&!all){
    const saved=library(name);
    if(saved)return groceries([saved]);
   }
   if(!records.length)fail('No matching meals awaiting prep on these dates.');
   return groceries(records);
  }
  if(!records.length)fail('No pending meals match. Try “I prepped egg bites”.');
  return records.map(r=>({label:'Mark prepared · '+r.name,detail:mealDateText(r.date)+' · '+mealSlotLabel(r.slot,r),apply(){
   const patch=a74BatchPatch(state,[{key:r.key,signature:b53162PrepSignature(r)}]);
   if(!patch)fail('This meal changed. Review prep again.');
   state.prepMealChecks=patch.checks;
  }}));
 }
 function travel(start,end){
  const dates=dayList(start,end),delay=dates.length;
  return dates.flatMap(date=>mealDayEntries(state,date).flatMap(r=>{
   if(r.status==='eaten'||a74IsPrepared(state,r.key,r))return [];
   const target=mealShift(date,delay),type=mealSlotLabel(r.slot,r);
   if(!a72DateAllowed(target,api.date())||mealDayEntries(state,target).some(t=>norm(mealSlotLabel(t.slot,t))===norm(type)))return [];
   const original=JSON.stringify(state.mealEntries[r.key]);
   return [{label:'Move '+r.name+' · '+type,detail:mealDateText(date)+' → '+mealDateText(target),group:'Meal plan',apply(){
    if(JSON.stringify(state.mealEntries?.[r.key])!==original||a74IsPrepared(state,r.key)||mealDayEntries(state,target).some(t=>norm(mealSlotLabel(t.slot,t))===norm(type)))fail('The meal schedule changed. Review again.');
    Object.assign(state,a72MovePatch(state,date,r.slot,target,api.date()));
   }}];
  }));
 }
 function parse(input,ctx={}){
  const text=input.replace(/[’]/g,"'").trim().replace(/\s+/g,' ').replace(/[.!]+$/,'');
  const local=['meal','mealPlan','prep'].includes(ctx.kind);
  if(!text)return null;
  if(!local&&/\b(workout|exercise|reps?|sets?|habits?|call|appointment|meeting|to-do|grocer(?:ies|y)|shopping list|schedule a|remind me)\b/i.test(text)&&!/\b(?:groceries|ingredients) (?:for|from)\b/i.test(text))return null;
  if(ctx.dirty)fail("Save manual changes to the meal first.");
  if(ctx.kind==='meal'&&ctx.id)return edit(text,ctx);
  if(ctx.kind==='prep'||/^(?:i )?(?:just )?(?:prepped|prepared|finished prepping)\b/i.test(text)||/^(?:(?:add|build|make|buy|show|get) )?(?:the )?(?:groceries|ingredients) (?:for|from)\b/i.test(text))return prep(text,ctx);
  const eaten=/^(?:i )?(?:just )?(?:ate|had|drank|consumed|logged|log)\b/i.test(text);
  const denotesMeal=new RegExp('\\b('+types+'|meal)\\b','i').test(text);
  if(!local&&!denotesMeal&&(!eaten||/^log\b/i.test(text))){
   if(!/\b(?:plan|log|through|thru|this week|next week)\b/i.test(text))return null;
   const candidate=datesFor(text.replace(/^(?:plan|log) /i,''),ctx).text;
   if(!library(candidate))return null;
  }
  if(!local&&/^(?:add|buy|pick up|need|remember|change|move|set|make a task|push|schedule)\b/i.test(text)&&!/\bfor (breakfast|lunch|dinner|brunch|dessert|snack)\b/i.test(text))return null;
  if(/\b(?:not|don't|didn't|cancel|delete|remove|skip|never)\b/i.test(text))fail('Enter only the meal to plan or log.');
  const cleaned=text.replace(/^(?:i(?:'m| am)? )?(?:just )?(?:ate|had|drank|consumed|logged|log|want(?: to (?:plan|make|eat))?|planning|making|plan|make|add|schedule|prepare|having)\s+/i,'').replace(/^my meal\s+/i,'');
  const parsed=datesFor(cleaned,ctx),type=parseType(parsed.text.trim());
  let mealType=type.mealType||ctx.preset||'';
  const {rec,macros}=sourceFor(type.name,mealType);
  if(eaten){
   if(parsed.dates.length!==1)fail('Choose one day to log a meal.');
   if(!mealType){
    const found=mealDayEntries(state,parsed.dates[0]).filter(r=>norm(r.name)===norm(rec.name)&&r.status!=='eaten');
    if(found.length>1)fail('Include the meal type to pick the right plan.');
    if(found.length===1)rec.mealType=mealSlotLabel(found[0].slot,found[0]);
   }
   return [log(rec,parsed.dates[0],macros)];
  }
  return plan(rec,parsed.dates,parsed.dates.length>1||/\b(?:making|prepare)\b/i.test(text),parsed.dates.length===1);
 }
 function mount(){
  const by=id=>document.getElementById(id);
  const planRoot=by('a71-plan-content'),prepRoot=by('b53162-prep-plan');
  if(planRoot)api.attach(planRoot,()=>({kind:'mealPlan',date:notPast(a71MealWeek||api.date())}),'Egg bites for breakfast Monday through Thursday');
  if(prepRoot)api.attach(prepRoot,()=>({kind:'prep',date:b53162PrepDate||api.date(),span:b53162PrepDays}),'I prepped egg bites');
  const editor=by('meal-editor'),tools=by('a72-editor-tools');
  if(editor&&tools){
   let dirty=false;
   editor.addEventListener('close',()=>{dirty=false});
   editor.addEventListener('input',e=>{if(!tools.contains(e.target))dirty=true});
   const entry=document.createElement('span');
   entry.style.marginLeft='auto';
   by('meal-editor-heading').after(entry);
   const sync=()=>{entry.hidden=tools.hidden};
   sync();
   new MutationObserver(sync).observe(tools,{attributes:true,attributeFilter:['hidden']});
   api.button(entry,()=>({kind:'meal',id:mealEditContext?.key,date:mealEditContext?.date,dirty,close:()=>editor.close()}));
  }
  const options=by('a72-action-dialog'),list=options?.querySelector('.a72-action-list');
  if(list)api.attach(list,()=>({kind:'meal',date:a72Actions.date,id:mealDateKey(a72Actions.date,a72Actions.slot),close:()=>options.close()}),'Repeat this for lunch tomorrow');
 }
 return {parse,mount,travel,prepHint};
}
