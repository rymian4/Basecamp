// Meal links are explicit user preferences. Local meal transitions and habit
// marks are saved by the same editor action. Reading or syncing old meals
// never creates a new completion.
export function linkMealHabits(editor){
 function once(before,after){
  if(editor.split(before).length!==2)throw Error('Unexpected meal link source near '+before.slice(0,60));
  editor=editor.replace(before,()=>after);
 }
 function addBefore(target,text){once(target,text+target)}
 function bcMealHabits(){
  const types=['Breakfast','Lunch','Dinner','Brunch','Snack',...mealTypes.filter(type=>!['Breakfast','Lunch','Dinner','Other'].includes(type))];
  const by=id=>document.getElementById(id);
  const available=item=>item?.type==='habit'&&!item.archived&&(!item.listId||item.listId==='builtin-habits'||activeCustomList(state,item.listId)?.type==='habits');
  const value=id=>{
   const type=state.preferences?.mealHabitLinks?.[id];
   return types.includes(type)?type:'';
  };
  function link(id,type){
   if(!id||type&&(!available(state.todoItems?.[id])||!types.includes(type))||value(id)===type)return false;
   const prefs={...state.preferences},map={...prefs.mealHabitLinks};
   if(type)map[id]=type;else delete map[id];
   if(Object.keys(map).length)prefs.mealHabitLinks=map;else delete prefs.mealHabitLinks;
   if(prefs.mealHabitUndo){
    const undo=Object.fromEntries(Object.entries(prefs.mealHabitUndo).filter(([k])=>!k.startsWith(id+'|')));
    if(Object.keys(undo).length)prefs.mealHabitUndo=undo;else delete prefs.mealHabitUndo;
   }
   state.preferences=prefs;
   return true;
  }
  function unchecked(id,date,change){
   if(!change.oldDone||!value(id))return;
   const prefs=state.preferences;
   state.preferences={...prefs,mealHabitUndo:{...prefs.mealHabitUndo,[id+'|'+date]:true}};
  }
  function record(key,next){
   const old=state.mealEntries?.[key];
   state.mealEntries={...state.mealEntries,[key]:next};
   if(next.status!=='eaten'||old?.status==='eaten'||!next.name||!state.preferences?.mealHabitLinks)return;
   const [date,slot]=key.split('|');
   if(!slot||!mealValidDate(date)||date>localDate())return;
   const meal=mealSlotLabel(slot,next).trim().toLowerCase();
   for(const id of Object.keys(state.preferences.mealHabitLinks)){
    if(value(id).toLowerCase()!==meal||state.preferences.mealHabitUndo?.[id+'|'+date])continue;
    const item=state.todoItems?.[id];
    if(!available(item)||item.pauseDates?.includes(date)||!todoDue(item,date)||habitLogStatus(state,id,date)!=='pending')continue;
    setHabitLogModel(state,id,date,'done',new Date().toISOString());
   }
  }
  function options(select,id){
   select.replaceChildren(new Option('Off',''));
   for(const type of types)select.add(new Option(type,type));
   select.value=value(id);
  }
  function open(){
   const dialog=by('bc-meal-links'),list=by('bc-meal-links-list');
   const habits=Object.values(state.todoItems||{}).filter(available).sort((a,b)=>a.title.localeCompare(b.title));
   list.replaceChildren();
   for(const habit of habits){
    const label=document.createElement('label'),title=document.createElement('span'),select=document.createElement('select');
    const group=activeCustomList(state,habit.listId)?.name||habit.category;
    title.textContent=habit.title;
    if(group){
     const sub=document.createElement('small');sub.textContent=group;title.appendChild(sub);
    }
    options(select,habit.id);select.dataset.habit=habit.id;
    label.append(title,select);list.appendChild(label);
   }
   by('bc-meal-links-empty').hidden=habits.length>0;
   by('bc-meal-links-submit').hidden=!habits.length;
   dialog.showModal();list.scrollTop=0;
  }
  function confirm(event){
   event.preventDefault();
   let changed=false;
   for(const select of by('bc-meal-links-list').querySelectorAll('select')){
    if(available(state.todoItems?.[select.dataset.habit])&&link(select.dataset.habit,select.value))changed=true;
   }
   if(changed)save(true);
   by('bc-meal-links').close();
  }
  return {link,record,unchecked,open,confirm,options,value};
 }
 addBefore('function saveMealChanges(){',bcMealHabits.toString()+'\nconst bcMealLinks=bcMealHabits();\n');
 // These are the five writes that can turn a planned or new meal into a
 // logged meal. Other meal changes (including imported snapshots) stay inert.
 once('state.mealEntries={...(state.mealEntries||{}),[c.key]:{...rec,status}};','bcMealLinks.record(c.key,{...rec,status});');
 once("state.mealEntries={...state.mealEntries,[key]:{...rec,status:rec.status==='eaten'?'planned':'eaten'}};",
      "bcMealLinks.record(key,{...rec,status:rec.status==='eaten'?'planned':'eaten'});");
 once('state.mealEntries={...state.mealEntries,[key]:rec};','bcMealLinks.record(key,rec);');
 once('state.mealEntries={...state.mealEntries,[mealDateKey(date,id)]:clone(result)};','bcMealLinks.record(mealDateKey(date,id),clone(result));');
 once('state.mealEntries[ctx.id]=result;','bcMealLinks.record(ctx.id,result);');
 addBefore(" save(true);renderTodos();renderHomeDashboard();renderListsOverview();\n announceListCheck(state.todoItems?.[id]?.title,",
           " if(status==='pending')bcMealLinks.unchecked(id,date,change);\n");
 // Linking in the editor takes effect only on Save, including a new habit.
 addBefore('<div class="a92-task-date">',
   '<label id="bc-habit-meal-field" hidden>Complete when I log<select id="bc-habit-meal"></select><small>Only on scheduled days. You can still uncheck this habit separately.</small></label>');
 addBefore("document.getElementById('a92-task-priority-field').hidden=type.value==='habit';",
   "document.getElementById('bc-habit-meal-field').hidden=type.value!=='habit';");
 addBefore(" el('editor-title').textContent=item?'Edit item':'New item';",
   " bcMealLinks.options(document.getElementById('bc-habit-meal'),id);\n");
 once('state.todoItems={...(state.todoItems||{}),[id]:item};saveTodoChange();',
   "state.todoItems={...(state.todoItems||{}),[id]:item};bcMealLinks.link(id,item.type==='habit'?document.getElementById('bc-habit-meal').value:'');saveTodoChange();");
 once('const removed=clone(state.todoItems[editingTodoId]);delete state.todoItems[editingTodoId];saveTodoChange();',
   "const removed=clone(state.todoItems[editingTodoId]),linkedType=bcMealLinks.value(removed.id);bcMealLinks.link(removed.id,'');delete state.todoItems[editingTodoId];saveTodoChange();");
 once('state.todoItems[removed.id]=removed;saveTodoChange()','state.todoItems[removed.id]=removed;bcMealLinks.link(removed.id,linkedType);saveTodoChange()');
 // Nutrition has one bulk editor for all active habit lists. Render titles as text.
 addBefore('<button type="button" id="b53169-groceries"',
   '<button type="button" id="bc-link-meals" onclick="bcMealLinks.open()" aria-haspopup="dialog">Link meal habits <span class="b531613-chevron" aria-hidden="true"></span></button>');
 addBefore('<dialog id="todo-editor"',`<dialog id="bc-meal-links" aria-labelledby="bc-meal-links-heading" aria-describedby="bc-meal-links-note">
<form onsubmit="bcMealLinks.confirm(event)">
 <div class="todo-editor-head"><h3 id="bc-meal-links-heading">Link meal habits</h3><button type="button" aria-label="Close" onclick="this.closest('dialog').close()">×</button></div>
 <p id="bc-meal-links-note">Logging a meal as eaten completes the matching habits scheduled for that day. Earlier logs stay unchanged. You can uncheck a habit separately.</p>
 <div id="bc-meal-links-list"></div>
 <div hidden id="bc-meal-links-empty">Create a habit to link it to a meal.<button type="button" onclick="this.closest('dialog').close();openTodoEditor(null,'builtin-habits')">Create habit</button></div>
 <div class="todo-editor-actions"><button type="button" onclick="this.closest('dialog').close()">Cancel</button><button id="bc-meal-links-submit" type="submit" class="primary">Save links</button></div>
</form></dialog>`);
 addBefore('</head>',`<style id="bc-meal-link-styles">
#bc-meal-links{width:min(calc(100% - 24px),490px);overflow:auto;max-height:90dvh}
#bc-meal-links form{display:flex;flex-direction:column;gap:12px;max-height:calc(90dvh - 48px)}
#bc-meal-links-list{min-height:0;overflow-y:auto;overscroll-behavior:contain}
#bc-meal-links-list label{display:grid;align-items:center;grid-template-columns:minmax(0,1fr) minmax(120px,45%);gap:10px;text-align:left;padding-block:10px;border-top:1px solid var(--border)}
#bc-meal-links-list label span{font-size:14px;font-weight:650;overflow-wrap:anywhere}
#bc-meal-links-list small,#bc-meal-links-note,#bc-habit-meal-field small{display:block;font-size:13px;color:var(--muted);font-weight:400;line-height:1.4;margin:0}
#bc-meal-links-list select,#todo-form #bc-habit-meal{font-size:16px;width:100%;min-height:44px;margin:0;min-width:0;max-width:100%;box-sizing:border-box}
#bc-meal-links button{min-height:44px}
#bc-meal-links-empty button{display:block;margin-top:10px}
#todo-form #bc-habit-meal-field[hidden],#bc-meal-links [hidden]{display:none!important}
</style>`);
 return editor;
}
