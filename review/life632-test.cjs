'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),vm=require('node:vm');
function check(html){
 for(const chunk of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi))new vm.Script(chunk[2]);
 for(const mode of ['body','health','checkin','list','schedule'])assert.equal(html.split('data-life-entry="'+mode+'"').length,2,mode);
 const names='bcLife bcDates bcEntryContext632 mealValidDate mealShift todoOrdinal todoKey todoDateValid todoDue recurringCompletionDay recurringNextDate nextHabitScheduledDate changeTodoCompletionModel todoOccurrences todoTime todoScheduleText habitLogStatus setHabitLogModel matchesScheduledScope scheduledList todoCategoryName a83BodyFactor a83BodyInput a83BodyValid a83ParseBody';
 const functions=names.split(' ').map(name=>{
  const start=html.indexOf('function '+name+'(');assert.ok(start>=0,name);
  const first=html.slice(start,html.indexOf('\n',start));
  return first.trimEnd().endsWith('}')?first:html.slice(start,html.indexOf('\n}',start)+2);
 }).join('\n');
 const today='2026-12-31',past='2026-12-30',tomorrow='2027-01-01';
 const task=(id,listId,priority='high')=>({id,listId,title:id,category:'Work',priority,type:'task',date:past});
 const state={todoItems:{call:task('call','work'),email:task('email','other'),fax:task('fax','work','low'),jog:{id:'jog',title:'Jog',listId:'habits',type:'habit',date:past,frequency:'days',interval:1,pauseDates:[today,tomorrow]}},
  customLists:{work:{id:'work',name:'Work',type:'tasks'},other:{id:'other',name:'Other',type:'tasks'},habits:{id:'habits',name:'Habits',type:'habits'},pack:{id:'pack',type:'checklist',name:'Packing'}}};
 const fields={'todo-view':{value:'today'},'a92-priority-filter':{value:'high'},'todo-category-filter':{value:'Work'},'custom-quick-name':{value:'Shirt and socks'},'a81-checkin-date':{value:past,reportValidity:()=>true}};
 const api=new Function('state','document','today','past',`
 const localDate=()=>today,customLists=p=>Object.values(p.customLists),activeCustomList=(p,id)=>p.customLists[id],scheduledListDefinition=activeCustomList;
 const todoWeekdayNames=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'],demoUUID=()=>'new',a83BodyDefs=[['weightLb','Weight','lb',1,.1,1000]];
 let todoListScope='work',a96TaskSource='',a96TaskDate='',habitTrackerDate=past,activeListId='pack';
 `+functions+`
 const life=bcLife(bcDates());life.mount();
 return {life,entry:bcEntryContext632,scope:id=>todoListScope=id,next:nextHabitScheduledDate,input:a83BodyInput,parse:a83ParseBody};
 `)(state,{getElementById:id=>fields[id],querySelector:()=>null},today,past);
 const work=api.entry('schedule');
 assert.equal(work.listId,'work');
 const changes=api.life.parse('Move all overdue tasks to tomorrow',work);
 assert.equal(changes.length,1);assert.equal(state.todoItems.call.date,past);
 changes[0].apply();
 assert.equal(state.todoItems.call.date,tomorrow);assert.equal(state.todoItems.email.date,past);assert.equal(state.todoItems.fax.date,past);
 api.life.parse('Call supervisor',work)[0].apply();
 assert.deepEqual([state.todoItems.new.priority,state.todoItems.new.category,state.todoItems.new.listId],['high','Work','work']);
 api.scope('habits');
 const habit=api.entry('schedule');assert.equal(habit.date,past);assert.equal(habit.kind,'habit');
 assert.equal(api.next(state.todoItems.jog,today),'2027-01-02');
 api.life.parse('Mark done',{...habit,id:'jog'})[0].apply();
 assert.ok(state.todoCompletions['jog|'+past]);assert.ok(!state.todoCompletions['jog|'+today]);
 assert.throws(()=>api.life.parse('Move all overdue tasks to tomorrow',habit),/task list/);
 const list=api.entry('list');assert.equal(list.initial,'Shirt and socks');assert.equal(list.listId,'pack');
 fields['custom-quick-name'].value='Changed';list.close();assert.equal(fields['custom-quick-name'].value,'Changed');
 api.entry('list').close();assert.equal(fields['custom-quick-name'].value,'');
 assert.equal(api.entry('checkin').date,past);fields['a81-checkin-date'].value=tomorrow;assert.equal(api.entry('checkin'),undefined);
 assert.equal(api.input('weightLb','lb',173.37),'173.37');
 const metric=api.input('weightLb','kg',173.37);
 assert.equal(api.parse('weightLb','kg',metric,173.37).value,173.37);
 console.log('Life and Health quick entry passed scoped tasks, paused habits, historic dates, list drafts and measurement precision.');
}
module.exports=check;
if(require.main===module){
 if(process.argv[2]||fs.existsSync('built631')){
  const raw=fs.readFileSync(process.argv[2]||'built631','utf8');
  const local=fs.existsSync('life632.js')?'life632.js':path.resolve(__dirname,'../releases/6.3.2/life632.js');
  check(raw.includes('function bcEntryContext632(')?raw:new Function(fs.readFileSync(local,'utf8').replace('export ','')+';return polishLife')()(raw));
 }else require('./test632.cjs')().then(({html})=>check(html)).catch(e=>{console.error(e);process.exitCode=1});
}
