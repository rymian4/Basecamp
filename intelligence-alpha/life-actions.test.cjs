'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {validateCommand,fieldsFor,createReview,confirmPlan}=require('./action-provider.cjs');
const today='2026-12-15',now=Date.parse(today+'T16:00:00Z'),id='12345678-1234-4234-9234-123456789abc',stamp=new Date(now).toISOString();
const habit=(id,title,extra={})=>({id,title,type:'habit',date:'2026-12-14',category:'Morning',frequency:'days',interval:1,...extra});
const dayKey=id=>id+'|'+today;
const template={
 todoItems:{stretch:habit('stretch','Stretch',{time:'07:00'}),water:habit('water','Drink water'),future:habit('future','Future',{date:'2026-12-16'}),weekly:habit('weekly','Weekly',{frequency:'weeks',days:[0]}),alternate:habit('alternate','Alternate',{interval:2}),night:habit('night','Read',{category:'Night'}),old:habit('old','Old',{listId:'archived'}),recurring:{...habit('recurring','Recurring'),type:'recurring'}},
 todoCompletions:{},habitMissed:{},customLists:{hardware:{id:'hardware',name:'Hardware',type:'shopping',archived:false},check:{id:'check',name:'Checklist',type:'checklist',archived:false},archived:{id:'archived',name:'Old',type:'habits',archived:true},tasks:{id:'tasks',name:'Projects',type:'tasks',archived:false}},
 customListEntries:{tape:{id:'tape',name:'Tape',listId:'hardware',done:false,date:'',qty:'2',category:'Tools'},done:{id:'done',name:'Finished',listId:'hardware',done:true,date:'',qty:'',category:''}}
};
const done=(title)=>({type:'complete_habit',title,today}),miss=(title)=>({type:'miss_habit',title,today}),batch={type:'complete_habit_category',category:'Morning',today};
const add={type:'add_custom_item',name:'Screws',list:'Hardware'},check={type:'complete_custom_item',name:'Tape',list:'Hardware'};
function review(cmd,planner=template){return createReview(validateCommand(cmd,now),planner,now,id);}
function confirm(cmd,planner,plan){return confirmPlan(plan.record,id,validateCommand(cmd,now),planner,now+1);}
test('new commands have exact schemas, normalized labels, today-only dates and narrow field masks',()=>{
 for(const cmd of [done('Stretch'),miss('Stretch'),batch,add,check])assert.deepEqual(validateCommand(cmd,now),cmd);
 for(const cmd of [{...batch,today:'2026-12-12'},{...add,path:'users/other'},{...check,list:'someone@example.invalid'},{...done('Stretch'),today:undefined},{...miss('Stretch'),status:'pending'}])assert.throws(()=>validateCommand(cmd,now),{code:'invalid-argument'});
 assert.deepEqual(fieldsFor(batch),['data.todoItems','data.todoCompletions','data.habitMissed','data.recurringCompletionDays','data.customLists']);
 assert.deepEqual(fieldsFor(add),['data.customLists','data.customListEntries']);
});
test('only a unique active due habit is eligible; weekly, alternate, future, archived and recurring records are excluded',()=>{
 for(const name of ['Weekly','Alternate','Future','Old','Recurring'])assert.throws(()=>review(done(name)),{code:'failed-precondition'});
 const duplicate={...template,todoItems:{...template.todoItems,duplicate:habit('duplicate','Stretch')}};
 assert.throws(()=>review(done('Stretch'),duplicate),{code:'failed-precondition'});
 const r=review(done('stretch'));assert.equal(r.summary.title,'Stretch');assert.match(r.summary.detail,/mark complete/);
 const result=confirm(done('stretch'),template,r);assert.deepEqual(result.writes,[{path:['data','todoCompletions',dayKey('stretch')],value:new Date(now+1).toISOString()}]);
});
test('native habit outcome change clears opposing state; no toggle, other dates/statuses untouched',()=>{
 const p=structuredClone(template);p.habitMissed[dayKey('stretch')]=stamp;p.habitMissed['stretch|2026-12-14']=stamp;
 const r=review(done('Stretch'),p);assert.match(r.summary.detail,/change Not done to Complete/);
 assert.deepEqual(confirm(done('Stretch'),p,r).writes,[{path:['data','todoCompletions',dayKey('stretch')],value:new Date(now+1).toISOString()},{path:['data','habitMissed',dayKey('stretch')],remove:true}]);
 p.todoCompletions[dayKey('water')]=stamp;const r2=review(miss('Drink water'),p);
 assert.match(r2.summary.detail,/change Complete to Not done/);assert.deepEqual(confirm(miss('Drink water'),p,r2).writes,[{path:['data','habitMissed',dayKey('water')],value:new Date(now+1).toISOString()},{path:['data','todoCompletions',dayKey('water')],remove:true}]);
 assert.throws(()=>review(done('Drink water'),p),{code:'already-exists'});assert.throws(()=>review(miss('Stretch'),p),{code:'already-exists'});
});
test('category review enumerates every pending due habit and excludes completed/not-done outcomes',()=>{
 const p=structuredClone(template);p.todoItems.done=habit('done','Already done');p.todoCompletions[dayKey('done')]=stamp;p.todoItems.missed=habit('missed','Already missed');p.habitMissed[dayKey('missed')]=stamp;
 const before=structuredClone(p),r=review(batch,p);assert.deepEqual(p,before);assert.deepEqual(r.summary.items,[{title:'Stretch',detail:'07:00'},{title:'Drink water',detail:''}]);assert.match(r.summary.detail,/1 already done/);assert.match(r.summary.detail,/1 marked not done/);assert.ok(!JSON.stringify(r.record).includes('Stretch'));
 assert.deepEqual(confirm(batch,p,r).writes.map(x=>x.path),[['data','todoCompletions',dayKey('stretch')],['data','todoCompletions',dayKey('water')]]);
 const changed=structuredClone(p);changed.todoCompletions[dayKey('water')]=stamp;assert.throws(()=>confirm(batch,changed,r),{code:'failed-precondition'});
 const extra=structuredClone(p);extra.todoItems.new=habit('new','New habit');assert.throws(()=>confirm(batch,extra,r),{code:'failed-precondition'});
 const many=structuredClone(template);for(let i=0;i<21;i++)many.todoItems['h'+i]=habit('h'+i,'Habit '+i);assert.throws(()=>review(batch,many),{code:'failed-precondition'});
});
test('add a native item only to a unique active shopping/checklist list; no duplicate or implicit list creation',()=>{
 const r=review(add),result=confirm(add,template,r);
 assert.deepEqual(result.writes,[{path:['data','customListEntries',id],value:{id,listId:'hardware',done:false,name:'Screws',date:'',qty:'',category:''}}]);
 assert.equal(review({...add,list:'Checklist'}).summary.list,'Checklist');
 for(const list of ['Projects','Old','Missing'])assert.throws(()=>review({...add,list}),{code:'failed-precondition'});
 assert.throws(()=>review({...add,name:'Tape'}),{code:'already-exists'});assert.throws(()=>review({...add,name:'Finished'}),{code:'already-exists'});
 const changed=structuredClone(template);changed.customLists.hardware.archived=true;assert.throws(()=>confirm(add,changed,r),{code:'failed-precondition'});
 const duplicate=structuredClone(template);duplicate.customLists.same={id:'same',name:'hardware',type:'shopping'};assert.throws(()=>review(add,duplicate),{code:'failed-precondition'});
});
test('custom check-off only changes done flag of unique open item; changed target rejected, unrelated entry preserved',()=>{
 const r=review(check),result=confirm(check,template,r);assert.deepEqual(result.writes,[{path:['data','customListEntries','tape','done'],value:true}]);
 const changed=structuredClone(template);changed.customListEntries.tape.qty='3';assert.throws(()=>confirm(check,changed,r),{code:'failed-precondition'});
 const other=structuredClone(template);other.customListEntries.done.name='Changed unrelated';assert.deepEqual(confirm(check,other,r).writes,result.writes);
 const duplicate=structuredClone(template);duplicate.customListEntries.tape2={...duplicate.customListEntries.tape,id:'tape2'};assert.throws(()=>review(check,duplicate),{code:'failed-precondition'});
 assert.throws(()=>review({...check,name:'Finished'}),{code:'failed-precondition'});
});
