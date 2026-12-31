// Plugs into the same state, occurrence models and completion maps as manual entry.
export function bcLife(api){
 const norm=v=>String(v||'').trim().toLowerCase().replace(/[-\s]+/g,' ');
 const cap=v=>v.charAt(0).toUpperCase()+v.slice(1);
 const clean=v=>v.replace(/^[,\s.:]+|[,\s.!?]+$/g,'').replace(/\s+/g,' ');
 const parts=v=>v.split(/\s*(?:,\s*(?:and\s+)?|[;\n]|\s+and\s+)\s*/i).map(clean).filter(Boolean);
 const desc=(...a)=>a.filter(Boolean).join(' · ');
 const first=(a,error)=>{if(a.length>1)throw Error(error);return a[0]};
 const validName=(s,n=150)=>{if(!s||s.length>n)throw Error('Use a name between 1 and '+n+' characters.');return s};
 const names=['monday','tuesday','wednesday','thursday','friday','saturday','sunday'];
 const dated=t=>api.datePattern?api.datePattern.test(t):api.stripDay(t).trim()!==t.trim();
 const defaultDate=(t,fallback)=>dated(t)?api.day(t,api.date()):fallback;
 const noDate=t=>clean(api.stripDay(t).replace(/\b(?:by|on|for|until|to)\s*$/i,''));
 const active=()=>Object.values(state.todoItems||{}).filter(x=>x&&todoDateValid(x.date));
 const words=['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve'];
 function parseQuantity(s){
  const found=s.match(/^((?:a |one )?dozen|(?:\d+(?:[\/.]\d+)?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?:\s*(?:dozen|grams?|kg|g|ml|liters?|lbs?|pounds?|oz|ounces?|cups?|packs?|packages?|bags?|boxes|box|cans?|tubs?|jars?|bottles?|loaves|loaf|bunch(?:es)?|gallons?|cartons?|units?))?)\s+(?:of\s+)?(.+)$/i);
  if(!found)return {name:s.replace(/^(?:a|an) /i,''),qty:''};
  return {name:found[2],qty:found[1].replace(/^(?:a|one) dozen$/i,'1 dozen').replace(/^[a-z]+/i,w=>words.includes(w.toLowerCase())?String(words.indexOf(w.toLowerCase())):w)};
 }
 function aisle(s){
  if(/\b(frozen|canned)\b/i.test(s))return 'Canned & frozen';
  if(/\b(eggs?|milk|yogurt|cheese|butter|cream)\b/i.test(s))return 'Dairy & eggs';
  if(/\b(bacon|sausage|chicken|beef|pork|turkey|fish|tuna|salmon|shrimp|steaks?|lamb)\b/i.test(s))return 'Meat & seafood';
  if(/\b(spinach|lettuce|oranges?|onions?|avocados?|tomatoes|tomato|apples?|bananas?|peppers?|grapes?|carrots?|kale|broccoli|potatoes|lemon[s]?|limes?|berries|strawberries|blueberries|cucumbers?|produce)\b/i.test(s))return 'Produce';
  if(/\b(bread|buns?|bagels?|rice|oats|pasta|tortillas?|quinoa)\b/i.test(s))return 'Bread & grains';
  if(/\b(salt|oil|sauce|spice|ketchup|seasoning|flour|sugar|honey|mustard|mayo)\b/i.test(s))return 'Pantry & condiments';
  return 'Other';
 }
 function grocery(name,qty='',category='',date=''){
  name=validName(String(name).trim());qty=String(qty??'').trim();
  if(qty.length>60||date&&!todoDateValid(date))throw Error('Check the grocery amount or date.');
  const existing=first((state.groceries||[]).filter(g=>norm(g.name)===norm(name)),'Several grocery items match '+name+'. Edit the exact row.');
  const cat=existing?.category||category||aisle(name);
  const replacement=existing?.qty&&qty&&qty!==existing.qty;
  const amount=replacement?existing.qty+' → '+qty:qty||existing?.qty;
  return {label:(existing?(existing.checked?'Buy again':'Update'):'Add')+' · '+(existing?.name||cap(name)),detail:desc(amount,cat,date||existing?.date),apply(){
   state.groceries??=[];
   if(existing&&!state.groceries.some(g=>g.id===existing.id))throw Error('The grocery list changed. Review it again.');
   a94GroceryUpsert(state,existing?.name||cap(name),qty,cat,demoUUID,date);
  }};
 }
 function purchase(g){
  return {label:'Purchased · '+g.name,detail:desc(g.qty,g.category),apply(){const item=state.groceries.find(v=>v.id===g.id);if(!item)throw Error('Reopen this grocery item.');item.checked=true}};
 }
 function shop(text,ctx,list){
  if(!list&&/\b(?:finished|done with|completed) (?:my |the )?(?:grocery )?shopping\b/i.test(text)){
   const open=(state.groceries||[]).filter(g=>!g.checked);
   const hint=api.meals?.prepHint?.()||'';
   if(!open.length)throw Error(desc('No groceries left to check off.',hint));
   return open.map((g,i)=>{const action=purchase(g);return {...action,selected:false,detail:desc(action.detail,!i&&hint)}});
  }
  if(ctx.id)return editList(text,ctx,list);
  const date=defaultDate(text,ctx.date||'');
  const raw=noDate(text).replace(/^(?:i )?(?:(?:still )?need(?: to)? |want to )?(?:add |buy |get |pick up |grab |put |shop for )?(?:groceries?[: ,]+|grocery (?:items?|list)[: ,]+)?/i,'').replace(/ (?:to|on) (?:my |the )?(?:groceries|(?:grocery|shopping) list)$/i,'');
  const out=[],seen=new Set();
  let checked=false;
  for(let s of parts(raw.replace(/[.!]\s+(?=(?:i |already |still |need |got |bought ))/gi,','))){
   if(/^(?:i )?(?:(?:just|already) )?(?:got|bought|have|purchased|picked up|check off|mark as purchased|packed) /i.test(s)){
    checked=true;s=s.replace(/^(?:i )?(?:(?:just|already) )?(?:got|bought|have|purchased|picked up|check off|mark as purchased|packed) /i,'');
   }else if(/^(?:i )?(?:still )?(?:need|add|buy|pick up) /i.test(s)){
    checked=false;s=s.replace(/^(?:i )?(?:still )?(?:need(?: to (?:buy|pick up))?|add|buy|pick up) /i,'');
   }
   if(/^(?:delete|remove|don't|do not|skip|except|not)\b/i.test(s))throw Error('Enter only the items to add or check off.');
   const {name,qty}=list&&list.type!=='shopping'?{name:s,qty:''}:parseQuantity(s);
   validName(name);
   if(seen.has(norm(name)))throw Error('Combine the amounts for '+name+' in one entry.');
   seen.add(norm(name));
   if(list){
    const same=listEntries(state,list.id).filter(x=>norm(x.name)===norm(name)&&!x.done);
    const old=first(same,'Open the matching list item to edit it.');
    if(checked&&!old)throw Error(name+' isn’t open on '+list.name+'.');
    if(old&&!checked&&!qty&&!date)continue;
    out.push({label:(checked?'Complete':old?'Update':'Add')+' · '+(old?.name||cap(name)),detail:desc(list.name,qty||old?.qty,date||old?.date),apply(){
     const id=old?.id||demoUUID();
     state.customListEntries??={};
     state.customListEntries[id]={id,listId:list.id,name:cap(name),category:list.type==='shopping'?'Other':'',...old,done:checked,qty:qty||old?.qty||'',date:date||old?.date||''};
    }});
   }else if(checked){
    const g=first((state.groceries||[]).filter(x=>norm(x.name)===norm(name)&&!x.checked),'Open the matching grocery to check it off.');
    if(!g)throw Error(name+' isn’t open on the grocery list.');
    out.push(purchase(g));
   }else out.push(grocery(name,qty,'',date));
  }
  if(!out.length)throw Error('Enter items that are missing from the list.');
  return out;
 }
 function editList(text,ctx,list){
  const x=list?state.customListEntries?.[ctx.id]:(state.groceries||[]).find(g=>g.id===ctx.id);
  if(!x)throw Error('Reopen this item first.');
  const patch={},name=text.match(/^rename(?: (?:it|this))?(?: to)? (.+)$/i);
  const qty=text.match(/^(?:change|make|set|update)(?: (?:it|this|quantity|amount))?(?: to)? (.+)$/i);
  if(name)patch.name=validName(cap(name[1]));
  else if(/^(?:mark (?:it |this )?(?:as )?)?(?:done|complete|purchased|bought|packed|check off)(?: (?:it|this))?$/i.test(text))patch[list?'done':'checked']=true;
  else if(dated(text))patch.date=api.day(text);
  else if(qty&&(!list||list.type==='shopping'))patch.qty=validName(qty[1],60);
  else throw Error('Try “Rename to …”, “Done” or “Move to Friday”.');
  return [{label:'Update · '+x.name,detail:desc(list?.name||'Groceries',patch.name||patch.date||patch.qty||'Completed'),apply(){
   const item=list?state.customListEntries[ctx.id]:state.groceries.find(g=>g.id===ctx.id);
   Object.assign(item,patch);
  }}];
 }
 function schedule(text,existing,fallback){
  let s=text;
  const patch={};
  const time=s.match(/\b(?:at |by )?(noon|midnight|\d{1,2}(?::\d{2})?\s*[ap]\.?m\.?|\d{1,2}:\d{2})\b/i);
  if(time){
   let v=time[1].toLowerCase().replace(/[.\s]/g,'').replace('noon','12pm').replace('midnight','12am');
   let [h,m='00']=v.replace(/[ap]m$/,'').split(':');
   const twelve=/[ap]m$/.test(v);
   if(Number(m)>59||Number(h)>(twelve?12:23)||twelve&&!Number(h))throw Error('Check the time.');
   h=twelve?Number(h)%12+(/pm$/.test(v)?12:0):Number(h);
   patch.time=String(h).padStart(2,'0')+':'+m;
   s=s.replace(time[0],' ');
  }else if(/\b(?:at|by) \d{1,2}\b/i.test(s))throw Error('Include AM or PM, or use a 24-hour time.');
  const priority=s.match(/\b(high|normal|low)[ -]priority\b|\burgent\b/i);
  if(priority){patch.priority=(priority[1]||'high').toLowerCase();s=s.replace(priority[0],' ')}
  const pattern=new RegExp('\\b(?:every (?:other |\\d+ )?(?:weekdays?|weekends?|days?|weeks?|months?|years?|'+names.join('|')+')|daily|weekly|monthly|yearly|weekdays|weekends)\\b','i');
  const repeat=s.match(pattern);
  if(repeat){
   const word=repeat[0].toLowerCase().split(' ').at(-1);
   patch.interval=/other/i.test(repeat[0])?2:Number(repeat[0].match(/\d+/)?.[0]||1);
   if(patch.interval<1||patch.interval>365)throw Error('Choose a repeat interval from 1 to 365.');
   const d=names.indexOf(word);
   patch.frequency=/^month/.test(word)?'months':/^year/.test(word)?'years':/^week/.test(word)||d>=0?'weeks':'days';
   patch.days=d>=0?[d]:/^weekday/.test(word)?[0,1,2,3,4]:/^weekend/.test(word)?[5,6]:[];
   s=s.replace(repeat[0],' ');
   if(d>=0){
    const extra=new RegExp('^\\s*(?:(?:,|and|&)\\s*)+(?:on )?('+names.join('|')+')\\b','i');
    let off=repeat.index+1,other;
    while((other=s.slice(off).match(extra))){
     patch.days.push(names.indexOf(other[1].toLowerCase()));s=s.slice(0,off)+s.slice(off+other[0].length);
    }
    patch.days=[...new Set(patch.days)].sort((a,b)=>a-b);
   }
  }
  const period=s.match(/\b(?:in the |every |each |this |at )?(morning|afternoon|evening|night)s?\b/i);
  if(period){
   const h={morning:8,afternoon:14,evening:18,night:20}[period[1].toLowerCase()];
   if(!patch.time)patch.time=String(h).padStart(2,'0')+':00';
   if(/^(every|each) /i.test(period[0])&&!repeat)Object.assign(patch,{frequency:'days',interval:1,days:[]});
   s=s.replace(period[0],' ');
  }
  if(dated(s))patch.date=api.day(s,api.date());
  else if(!existing)patch.date=fallback||api.date();
  if(patch.days?.length){
   let next=patch.date||api.date();
   for(let i=0;i<7&&!patch.days.includes((new Date(next+'T00:00:00Z').getUTCDay()+6)%7);i++)next=todoKey(todoOrdinal(next)+1);
   patch.date=next;
  }
  return {patch,title:clean(noDate(s).replace(/\b(?:on|at|by|starting|for|due|from)\s*$/i,'')),period:period?.[1]?.toLowerCase()};
 }
 function task(text,ctx){
  const old=ctx.id?state.todoItems?.[ctx.id]:null;
  if(ctx.id&&!old)throw Error('Reopen this task.');
  const habit=old?old.type==='habit':ctx.kind==='habit';
  if(old&&habit&&/^(?:resume|unpause)\b/i.test(text)){
   const pauseDates=old.pauseDates||[];
   if(!pauseDates.some(d=>d>=api.date()))throw Error('This habit has no upcoming pauses.');
   return [{label:'Resume · '+old.title,detail:'Restore upcoming scheduled days',apply(){state.todoItems[old.id].pauseDates=pauseDates.filter(d=>d<api.date())}}];
  }
  const {patch,title,period}=schedule(text,old,ctx.date);
  if(patch.date&&!todoDateValid(patch.date))throw Error('Check the due date.');
  if(old){
   const rename=text.match(/^rename(?: (?:this|it))?(?: to)? (.+)$/i);
   if(rename){for(const key in patch)delete patch[key];patch.title=validName(cap(rename[1]))}
   if(!Object.keys(patch).length)throw Error('Try “Move this to Friday”, “Every other Friday” or “Rename to …”.');
   if(patch.date&&old.type==='task'&&state.todoCompletions?.[old.id+'|'+old.date])throw Error('This task is already complete.');
   if(!habit&&patch.frequency)patch.type='recurring';
   if(old.type==='recurring'&&patch.date&&!patch.frequency&&old.frequency==='weeks'&&old.days?.length)patch.days=[(new Date(patch.date+'T00:00:00Z').getUTCDay()+6)%7];
  }
  const name=old?.title||clean(title.replace(/^(?:i )?(?:(?:need|want) to |remind me to |please )?(?:(?:add|create|new|make(?= (?:a |an )?(?:to[- ]?do|task|habit|reminder))) )?(?:(?:a |an )?(?:new )?(?:to[- ]?do|task|habit|reminder)\b[: ]*(?:(?:to|for) )?)?/i,''));
  if(!old&&/^(?:change|move|push|update|reschedule|mark|make this|make it)\b/i.test(name))throw Error('Open the item to edit it.');
  const category=habit?({morning:'Morning',afternoon:'Afternoon',evening:'Night',night:'Night'}[period]||ctx.category||'Morning'):ctx.category||'Personal';
  const item=old?{...old,...patch}:{title:cap(validName(name)),type:habit?'habit':patch.frequency?'recurring':'task',listId:ctx.listId||(habit?'builtin-habits':''),icon:'',category,time:'',interval:1,frequency:'days',days:[],priority:'normal',notes:'',...patch};
  const target=activeCustomList(state,item.listId);
  if(item.listId&&!['builtin-habits','builtin-todos'].includes(item.listId)&&(!target||target.type!==(habit?'habits':'tasks')))throw Error('Select the right list first.');
  const due=item.type==='recurring'&&old?recurringNextDate(state,item):item.date;
  const already=!old&&active().some(x=>norm(x.title)===norm(item.title)&&x.date===item.date&&x.type===item.type&&x.listId===item.listId);
  if(already)throw Error('That item is already on this list.');
  return [{label:(old?'Edit':habit?'Add habit':'Add to-do')+' · '+item.title,
   detail:desc(target?.name,due,todoTime(item.time),item.type!=='task'&&todoScheduleText(item),old&&item.type!=='task'&&'Applies to the series',patch.priority&&cap(item.priority)+' priority'),
   apply(){
    const id=old?.id||demoUUID();
    state.todoItems??={};state.todoItems[id]={...item,id};
   }}];
 }
 const keyTitle=v=>norm(v).replace(/^(?:i |my |the |a |an |just |already )+/,'').replace(/\b(?:my|the|a|an)\b/g,'').replace(/\b(walked|stretched|took|drank|finished|read|called|did|brushed|ran|meditated|flossed|journaled|cleaned|fed)\b/g,m=>({walked:'walk',stretched:'stretch',took:'take',drank:'drink',finished:'finish',called:'call',did:'do',brushed:'brush',ran:'run',meditated:'meditate',flossed:'floss',journaled:'journal',cleaned:'clean',fed:'feed'}[m]||m)).replace(/\s+/g,' ').trim();
 function lookup(subject,ctx={}){
  const q=keyTitle(subject);
  const pool=active().filter(x=>ctx.kind==='habit'?x.type==='habit':ctx.kind==='task'?x.type!=='habit':true).filter(x=>!ctx.listId||matchesScheduledScope(x,ctx.listId));
  const exact=pool.filter(x=>keyTitle(x.title)===q);
  const alias=v=>v.replace(/^(take|do|drink|log|complete|finish|go for) /,'').replace(/ (?:for )?\d+ (?:min|minutes?|mins?)$/,'').replace(/^stretching$/,'stretch');
  const approximate=pool.filter(x=>alias(keyTitle(x.title))===alias(q));
  return first(exact.length?exact:approximate,'Several items match '+subject+'. Open the one you want.');
 }
 function complete(item,day,missed){
  if(!item)throw Error('Choose a matching task or habit.');
  const habit=item.type==='habit';
  const date=habit?day:item.type==='recurring'?recurringNextDate(state,item):item.date;
  if(!date||date>api.date()||day>api.date())throw Error('Cannot log a future occurrence.');
  if(habit&&!todoDue(item,date))throw Error(item.title+' isn’t scheduled for '+date+'.');
  if(missed&&!habit)throw Error('Only habits can be marked missed.');
  const status=missed?'missed':'done';
  if((habit?habitLogStatus(state,item.id,date)===status:!!state.todoCompletions?.[item.id+'|'+date]))throw Error(item.title+' is already logged.');
  return {label:(missed?'Missed':'Complete')+' · '+item.title,detail:desc(habit?'Habit':'Task',date),apply(){
   const stamp=new Date().toISOString();
   if(!habit&&state.todoCompletions?.[item.id+'|'+date])throw Error('Already complete.');
   const change=habit?setHabitLogModel(state,item.id,date,status,stamp):changeTodoCompletionModel(state,item.id,date,stamp,day);
   if(!change)throw Error('The schedule changed. Reopen it.');
  }};
 }
 function parse(raw,ctx={kind:'home'}){
  let text=clean(raw.replace(/[\r\n]+/g,', ')).replace(/^(?:please )?(?:i )?(?:just )?/i,'');
  if(!text)return null;
  if(/\b(?:do not|don't|didn't|did not|delete|remove|except)\b/i.test(text))return null;
  if(ctx.kind==='grocery')return shop(text,ctx,null);
  if(ctx.kind==='list'){
   const list=activeCustomList(state,ctx.listId);
   if(!list||scheduledList(list))throw Error('Choose an active shopping list or checklist.');
   return shop(text,ctx,list);
  }
  if(!['task','habit','home','life'].includes(ctx.kind))return null;
  if(/^(?:move|push|reschedule|shift) (?:all )?(?:my |the )?overdue (?:tasks|to-?dos)\b/i.test(text)){
   if(!dated(text))throw Error('Include the new due date.');
   const open=todoOccurrences(state,api.date(),'overdue').filter(o=>o.item.type!=='habit');
   if(!open.length)throw Error('No overdue tasks.');
   return open.flatMap(o=>task(text,{kind:'task',id:o.item.id}));
  }
  if(!ctx.id){
   const target=noDate(text).match(/^(?:add |put )?(.+?) (?:to|on) (?:the |my )?(.+)$/i);
   if(target){
    const key=s=>norm(s).replace(/ list$/,'');
    const list=first(customLists(state).filter(x=>key(x.name)===key(target[2])),'Choose the target list first.');
    if(list){
     const c={listId:list.id,date:defaultDate(text,'')};
     if(scheduledList(list))return parts(target[1]).flatMap(t=>task(t,{...c,kind:list.type==='tasks'?'task':'habit'}));
     return shop(target[1],c,list);
    }
    if(/ list$/i.test(target[2])&&!/^(?:grocery|shopping) list$/i.test(target[2]))throw Error('Open or create '+target[2]+' before adding items.');
   }
   if(/^(?:(?:need|want) to )?(?:buy|pick up|grab|shop for|bought|picked up|already got|finished grocery shopping|done with grocery shopping|completed grocery shopping|groceries?\b|grocery (?:item|list)\b)\b/i.test(text)||/ (?:to|on) (?:my |the )?(?:groceries|(?:grocery|shopping) list)\b/i.test(text)){
    if(ctx.kind!=='task'&&ctx.kind!=='habit')return shop(text,{},null);
   }
   const edit=text.match(/^(?:move|reschedule|push|shift|change) (.+?) (?:to|until) (.+)$/i);
   if(edit){
    const match=lookup(edit[1],ctx);
    if(!match)throw Error('Open the matching task or habit first.');
    return task(edit[2],{...ctx,id:match.id});
   }
  }
  const done=/^(?:done|complete[d]?|mark(?:ed)?|missed|did|took|stretched|walked|brushed|flossed|meditated|journaled|called|fed|checked off|check off)\b/i.test(text);
  if(done||/ (?:as )?done$/i.test(text)){
   const date=defaultDate(text,ctx.id?api.date():ctx.date||api.date());
   const missed=/^missed\b/i.test(text);
   if(ctx.id)return [complete(state.todoItems?.[ctx.id],date,missed)];
   const entry=noDate(text).replace(/^(?:complete[d]?|mark(?:ed)?|missed|did|done|checked off|check off) /i,'').replace(/ (?:as )?done$/i,'');
   const exact=lookup(entry,ctx);
   if(exact)return [complete(exact,date,missed)];
   const found=parts(entry).map(x=>lookup(x,ctx));
   if(!found.length||found.some(x=>!x)){
    if(ctx.kind==='home'&&!found.some(Boolean))return null;
    throw Error('Use the names of existing tasks or habits to log them.');
   }
   return [...new Set(found)].map(x=>complete(x,date,missed));
  }
  if(ctx.kind==='task'||ctx.kind==='habit')return task(text,ctx);
  if(/^(?:(?:add|create|new|make) )?(?:a |an )?(?:new )?habit\b/i.test(text))return task(text,{kind:'habit'});
  if(/^(?:remind me|need to|call|email|text|schedule|book|pay|send|take out|follow up|renew|return|submit|order|clean|check|finish|wash|do|(?:add |create |new |make )?(?:a )?(?:task|to[- ]?do|reminder))\b/i.test(text))return task(text,{kind:'task'});
  if(/\b(?:every|daily|weekdays)\b/i.test(text)&&!/(?:meal|breakfast|lunch|dinner|workout|sets? of|recipe|gym)\b/i.test(text))return task(text,{kind:'habit'});
  return null;
 }
 function travel(start,end){
  if(!todoDateValid(start)||!todoDateValid(end)||end<start||todoOrdinal(end)-todoOrdinal(start)>365)return [];
  const actions=[];
  for(const item of active().filter(x=>x.type==='habit')){
   const dates=[];
   for(let i=Math.max(todoOrdinal(start),todoOrdinal(api.date()));i<=todoOrdinal(end);i++){
    const d=todoKey(i);
    if(todoDue(item,d)&&habitLogStatus(state,item.id,d)==='pending')dates.push(d);
   }
   if(!dates.length)continue;
   actions.push({label:'Pause · '+item.title,detail:desc(dates[0],dates.length>1&&'through '+dates.at(-1),dates.length+' scheduled day'+(dates.length>1?'s':'')),selected:false,apply(){
    const x=state.todoItems[item.id];x.pauseDates=[...new Set([...(x.pauseDates||[]),...dates])].sort();
   }});
  }
  return actions;
 }
 function mount(){
  const due=todoDue;
  if(!due.bcPause){
   todoDue=(item,date)=>!(item.type==='habit'&&Array.isArray(item.pauseDates)&&item.pauseDates.includes(date))&&due(item,date);
   todoDue.bcPause=true;
  }
  const el=id=>document.getElementById(id);
  const attach=(query,make,example)=>{
   const node=document.querySelector(query);
   if(!node)return;
   const dlg=node.closest('dialog');
   let dirty=false;
   dlg?.addEventListener('input',e=>{if(e.target.matches('input,textarea,select')&&e.target.id&&!['todo-category','todo-list-id','todo-date','a96-grocery-date'].includes(e.target.id))dirty=true});
   dlg?.addEventListener('close',()=>{dirty=false});
   api.attach(node,()=>({...make(),dirty,close:()=>dlg?.close()}),example);
  };
  attach('#todo-form .todo-title-block',()=>({kind:el('todo-type').value==='habit'?'habit':'task',id:editingTodoId,listId:el('todo-list-id').value,date:el('todo-date').value,category:el('todo-category').value}),'Call the tailor Friday at 2pm, high priority');
  attach('#groceryadd label',()=>({kind:'grocery',date:el('a96-grocery-date').value}),'A dozen eggs, spinach and two pounds of chicken');
  attach('#custom-item-form label',()=>({kind:'list',id:editingCustomItem,listId:newCustomItemListId||state.customListEntries?.[editingCustomItem]?.listId}),'Dress shoes, cufflinks and a shirt');
  attach('#a94-bulk-form label',()=>({kind:a94BulkList==='groceries'?'grocery':'list',listId:a94BulkList}),'Add several items at once');
  attach('#lists-quick-add-options',()=>({kind:'life'}),'Remind me to call the tailor Friday');
  const dialog=el('todo-editor');
  if(dialog){
   const note=document.createElement('small');note.className='muted';note.hidden=true;
   dialog.querySelector('.todo-title-block')?.before(note);
   new MutationObserver(()=>{
    const dates=(state.todoItems?.[editingTodoId]?.pauseDates||[]).filter(d=>d>=api.date());
    note.hidden=!dates.length;note.textContent=dates.length?'Paused for '+dates.length+' scheduled day'+(dates.length===1?'':'s')+' through '+dates.at(-1)+'. Use “Resume” in quick entry to restore.':'';
   }).observe(dialog,{attributes:true,attributeFilter:['open']});
  }
  const group=el('grocerygroups');
  if(group){
   const observe=()=>{
    const controls=group.querySelector('.grocery-item .list-edit-actions');
    if(!controls||controls.dataset.quickLife)return;
    controls.dataset.quickLife='1';
    const row=controls.closest('[data-id]');
    if(!row)return;
    let dirty=false;
    row.addEventListener('input',()=>{dirty=true});
    api.button(controls,()=>({kind:'grocery',id:row.dataset.id,dirty,close:()=>{editingGrocery=null}}));
   };
   new MutationObserver(observe).observe(group,{childList:true});observe();
  }
 }
 return {parse,mount,grocery,travel};
}
