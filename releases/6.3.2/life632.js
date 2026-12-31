// Apply after the shared Quick Add code has been composed into the editor.
export function polishLife(editor){
 const replace=(before,after)=>{
  const start=editor.indexOf(before);
  if(start<0||editor.indexOf(before,start+before.length)>=0)throw Error('Unexpected Life or Health source near '+before.slice(0,55));
  editor=editor.slice(0,start)+after+editor.slice(start+before.length);
 };
 const quick=(kind,label,id='')=>'<button type="button" class="bc-qa-launch bc-qa-icon bc-life-quick no-print" '+(id?'id="'+id+'" ':'')+'data-life-entry="'+kind+'" aria-label="Quick entry for '+label+'" title="Quick entry for '+label+'" onclick="bcLifeEntry632(this.dataset.lifeEntry)"><span aria-hidden="true">✦</span></button>';
 // Keep the manual paths intact. These shortcuts feed the existing editable, confirm-first preview.
 const manual='<button type="button" class="primary" id="todo-new-button" onclick="a96OpenTaskNew()">＋ New</button>';
 replace(manual,'<div class="bc-life-actions">'+quick('schedule','this list','bc-schedule-quick')+manual+'</div>');
 const target=" const priorityFilter=document.getElementById('a92-priority-filter');";
 replace(target,` const quickEntry=document.getElementById('bc-schedule-quick');
 quickEntry.hidden=document.getElementById('todo-new-button').hidden||a96TaskSource==='groceries';
 quickEntry.title='Quick entry for '+(scoped?.name||sourceOptions.find(([id])=>id===a96TaskSource)?.[1]||'this list');
 quickEntry.setAttribute('aria-label',quickEntry.title);
`+target);
 const item='<input id="custom-quick-name" aria-label="Add an item" placeholder="Add an item…" maxlength="150" required>';
 replace(item,item+quick('list','this list'));
 const check='<h3>Daily check-in</h3><button type="button" class="a81-action ';
 replace(check,'<h3>Daily check-in</h3>'+quick('health','today’s check-in')+'<button type="button" class="a81-action ');
 const measurements='<h3>Body measurements</h3><button type="button" class="a81-action" onclick="a83OpenBodyEditor()">Log measurements</button>';
 replace(measurements,'<h3>Body measurements</h3>'+quick('body','measurements')+'<button type="button" class="a81-action" onclick="a83OpenBodyEditor()">Log measurements</button>');
 replace('<h3>Record a check-in</h3>','<h3>Record a check-in</h3>'+quick('checkin','the selected check-in date'));
 const connect='const capture=bcCaptureUI(send);';
 replace(connect,connect+'\n window.bcLifeEntry632=mode=>{const context=bcEntryContext632(mode);if(context)capture.open(context)};');
 const taskNew='function a96OpenTaskNew(){';
 replace(taskNew,`function bcEntryContext632(mode){
 const el=id=>document.getElementById(id);
 if(mode==='checkin'){
  const field=el('a81-checkin-date');
  if(!field?.reportValidity()||!mealValidDate(field.value)||field.value>localDate())return;
  return {kind:'health',date:field.value};
 }
 if(mode==='health'||mode==='body')return {kind:mode,date:localDate()};
 if(mode==='list'){
  const field=el('custom-quick-name'),list=activeCustomList(state,activeListId);
  if(!field||!list||scheduledList(list))return;
  const initial=field.value;
  return {kind:'list',listId:list.id,initial,close(){
   const current=el('custom-quick-name');
   if(activeListId===list.id&&current?.value===initial)current.value='';
  }};
 }
 if(mode!=='schedule')return;
 const scope=todoListScope||a96TaskSource,list=scheduledListDefinition(state,scope);
 if(scope&&!list)return;
 const day=(!todoListScope&&a96TaskDate)||localDate();
 if(list&&!scheduledList(list))return {kind:'list',listId:scope,date:day};
 const habit=list?.type==='habits',tracked=habit&&todoListScope&&['today','habits'].includes(el('todo-view').value)&&todoDateValid(habitTrackerDate);
 return {kind:habit?'habit':'task',listId:scope==='builtin-todos'?'':scope,scope,date:tracked?habitTrackerDate:day,category:el('todo-category-filter').value,priority:habit?'':el('a92-priority-filter').value};
}
`+taskNew);
 // Respect date, list, category and priority. A scoped bulk action must never move other lists.
 replace("const open=todoOccurrences(state,api.date(),'overdue').filter(o=>o.item.type!=='habit');",`if(ctx.kind==='habit'||ctx.id)throw Error('Open your task list to move overdue tasks.');
   const scope=ctx.scope||ctx.listId;
   const open=todoOccurrences(state,api.date(),'overdue').filter(o=>o.item.type!=='habit'&&
    (!scope||(scope==='builtin-todos'?!activeCustomList(state,o.item.listId):matchesScheduledScope(o.item,scope)))&&
    (!Object.hasOwn(ctx,'scope')||(!ctx.category||todoCategoryName(o.item)===ctx.category)&&(!ctx.priority||(o.item.priority||'normal')===ctx.priority)));`);
 replace("filter(x=>!ctx.listId||matchesScheduledScope(x,ctx.listId));","filter(x=>ctx.scope==='builtin-todos'?!activeCustomList(state,x.listId):!ctx.listId||matchesScheduledScope(x,ctx.listId));");
 replace("listId:ctx.listId||(habit?'builtin-habits':''),icon:'',category,time:'',interval:1,frequency:'days',days:[],priority:'normal'", "listId:ctx.listId||(habit?'builtin-habits':''),icon:'',category,time:'',interval:1,frequency:'days',days:[],priority:ctx.priority||'normal'");
 replace("patch.priority&&cap(item.priority)+' priority'","(patch.priority||ctx.priority)&&cap(item.priority)+' priority',!old&&ctx.category&&item.category");
 replace("listId:newCustomItemListId||state.customListEntries?.[editingCustomItem]?.listId}", "listId:newCustomItemListId||state.customListEntries?.[editingCustomItem]?.listId,date:el('custom-item-date').value}");
 // Editing the definition must retain the start date. Only habit logging uses the tracker day.
 replace("date:el('todo-date').value,category:el('todo-category').value",`date:editingTodoId?(el('todo-type').value==='habit'&&!el('todos').hidden&&el('todos').classList.contains('habits-daily')&&todoDateValid(habitTrackerDate)?habitTrackerDate:api.date()):el('todo-date').value,category:el('todo-category').value`);
 replace("defaultDate(text,ctx.id?api.date():ctx.date||api.date())","defaultDate(text,ctx.id&&ctx.kind!=='habit'?api.date():ctx.date||api.date())");
 replace("habit:['Mark done today','Resume this habit']","habit:['Mark done','Resume this habit']");
 // Keep unsaved changes from being silently dropped by switching an edit to Quick entry.
 const guard="dlg?.addEventListener('input',e=>{if(e.target.matches('input,textarea,select')&&e.target.id&&!['todo-category','todo-list-id','todo-date','a96-grocery-date'].includes(e.target.id))dirty=true});";
 replace(guard,`if(dlg?.id==='todo-editor'){
    dlg.addEventListener('input',e=>{if(e.target.matches('input,textarea,select')&&(editingTodoId||!['todo-category','todo-list-id','todo-date'].includes(e.target.id)))dirty=true});
    dlg.addEventListener('click',e=>{if(editingTodoId&&e.target.closest('[data-a92-day]'))dirty=true});
   }else `+guard);
 // A paused occurrence is not the next due date. Advance by scheduled occurrences, not arbitrary days.
 replace("return recurringNextDate({}, {...item,type:'recurring',id:'preview',date:item.date},today);",`const series={...item,type:'recurring',id:'preview'},paused=new Set(Array.isArray(item.pauseDates)?item.pauseDates:[]);
 let due=recurringNextDate({},series,today);
 while(due&&paused.has(due)){
  if(due==='2199-12-31')return '';
  due=recurringNextDate({},series,todoKey(todoOrdinal(due)+1));
 }
 return due;`);
 replace("const draft={id:editingTodoId||'a92-draft',type:val('type'),date:val('date')","const draft={id:editingTodoId||'a92-draft',pauseDates:state.todoItems?.[editingTodoId]?.pauseDates,type:val('type'),date:val('date')");
 // The form accepts hundredths. Restoring only tenths made distinct saved values look identical.
 replace('String(Number((v*a83BodyFactor(key,unit)).toFixed(1)))','String(Number((v*a83BodyFactor(key,unit)).toFixed(2)))');
 // Detect the current form state rather than latching the first input forever. Switching to a
 // different measurement date rebuilds the fields, and a reverted edit can use Quick entry again.
 replace("let dirty=false;\n   form.addEventListener('input',e=>{if(e.target.name!=='date')dirty=true});",`const edited=()=>Array.from(form.elements).some(field=>{
    if(!field.name||field.name==='date')return false;
    if(field.tagName==='SELECT')return field.selectedIndex!==Math.max(0,Array.from(field.options).findIndex(o=>o.defaultSelected));
    return field.validity?.badInput||field.value!==field.defaultValue;
   });`);
 replace("form.elements.namedItem('date')?.value||date,dirty,close:","form.elements.namedItem('date')?.value||date,dirty:edited(),close:");
 replace('</head>',`<style id="bc-life-632">
#planner-content #todos .bc-life-actions{display:flex;align-items:center;gap:6px;flex:none}
#planner-content #todos .todo-top>div:first-child{min-width:0;overflow-wrap:anywhere}
#planner-content #todos #todo-new-button{min-height:44px;padding-inline:11px;white-space:nowrap}
#planner-content #custom-list #custom-quick-add{grid-template-columns:minmax(0,1fr) auto auto;gap:6px}
#planner-content #custom-list #custom-quick-add .bc-life-quick{grid-column:auto}
#planner-content :is(#todos,#custom-list,#progress) .bc-life-quick{height:44px;width:44px;min-height:44px;min-width:44px;padding:0;flex:none;margin:0}
#planner-content #progress .a81-head:has(.bc-life-quick)>h3{min-width:90px;flex:1}
#planner-content #progress .a81-head:has(.bc-life-quick){gap:6px}
#planner-content #progress .a81-head:has(.bc-life-quick) .a81-action{min-height:44px}
@media(max-width:370px){#planner-content #progress .a81-head:has(.bc-life-quick)>h3{flex-basis:100%}}
</style></head>`);
 return editor;
}
