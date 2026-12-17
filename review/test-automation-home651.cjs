'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const load=(file,names)=>new Function(fs.readFileSync('releases/6.0.51/'+file,'utf8').replaceAll('export ','')+';return {'+names+'}')();
const {reduceAutomationSnapshot:reduce,validAutomationSummary:valid,createHomeAutomation:create}=load('automation-home.js','reduceAutomationSnapshot,validAutomationSummary,createHomeAutomation');
const {buildBriefing:build}=load('briefing.js','buildBriefing');
const date='2026-12-17',raw={mode:'automations-v1',revision:1,config:{workout:{enabled:true,message:'private'},meals:{enabled:true},focus:{enabled:true}},runs:{workout:{key:date,status:'ready',command:{type:'plan_workout',mode:'create',date,exercises:['private']}},meals:{key:date,status:'ready',command:{type:'plan_weekly_meals',mode:'fill',date:'2026-12-18',end:'2026-12-24'}},focus:{key:date,status:'ready',items:['private']}}};
const empty={revision:0,enabled:[],ready:[]};
test('only bounded enabled kinds and valid dates leave the automation service',()=>{
 const result=reduce(raw);assert.deepEqual(result,{revision:1,enabled:['workout','meals','focus'],ready:[{kind:'workout',date,end:date},{kind:'meals',date:'2026-12-18',end:'2026-12-24'},{kind:'focus',date,end:date}]});
 assert.ok(!JSON.stringify(result).includes('private'));assert.equal(valid({...result,prompt:'private'}),null);
 assert.equal(valid({...result,ready:[{kind:'workout',date:'2026-02-30',end:'2026-02-30'}]}),null);
 assert.equal(reduce({...raw,revision:0}),null);assert.equal(reduce({...raw,runs:{workout:{...raw.runs.workout,command:{...raw.runs.workout.command,mode:'replace'}}}}).ready.length,0);
});
function fixture(){
 let time=new Date(2026,11,17,8).getTime(),active={uid:'a',ready:true};
 const store=new Map(),calls=[],messages=[];let response=raw;
 const api=create({current:r=>r===active,storage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},loadCall:async()=>async p=>{calls.push(p);return {data:response}},post:(r,m)=>messages.push([r.uid,m]),now:()=>time});
 return {api,store,calls,messages,get active(){return active},advance:n=>time+=n,switch:r=>active=r,respond:v=>response=v};
}
test('automatic reads are bounded per account/day, even across new planner sessions; no writes',async()=>{
 const f=fixture();await f.api.sync(f.active);await f.api.sync(f.active);assert.deepEqual(f.calls,[{op:'get'}]);assert.ok(!JSON.stringify([...f.store.values()]).includes('private'));
 f.advance(7200001);await f.api.sync(f.active);f.advance(7200001);f.switch({uid:'a',ready:true});await f.api.sync(f.active);assert.equal(f.calls.length,2);
 f.switch({uid:'b',ready:true,offline:true});await f.api.sync(f.active);assert.equal(f.calls.length,2);assert.equal(f.messages.at(-1)[1].summary,null);
 f.active.offline=false;await f.api.sync(f.active);assert.equal(f.calls.length,3);f.api.forget(f.active);assert.ok(!f.store.has('basecamp.home-automations.v1:b'));
});
test('never configured setup is dismissible; no-enabled cached status limits reads',async()=>{
 const f=fixture();f.respond({...raw,revision:0,config:{workout:{enabled:false},meals:{enabled:false},focus:{enabled:false}},runs:{}});
 await f.api.sync(f.active);f.api.dismiss(f.active);assert.equal(f.messages.at(-1)[1].dismissed,true);f.advance(86400000);await f.api.sync(f.active);assert.equal(f.calls.length,1);assert.equal(f.messages.at(-1)[1].dismissed,true);
});
test('no automatic read when durable quota reservation fails, and late result cannot cross account',async()=>{
 let active={uid:'a',ready:true};let calls=0,resolve;const messages=[];
 const noStore=create({current:r=>r===active,storage:{getItem:()=>null,setItem(){throw Error()}},loadCall:async()=>async()=>{calls++},post(){}});
 await noStore.sync(active);assert.equal(calls,0);
 const map=new Map(),api=create({current:r=>r===active,storage:{getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)},loadCall:async()=>()=>new Promise(r=>resolve=r),post:(r,m)=>messages.push([r.uid,m])});
 const old=active,job=api.sync(old);await Promise.resolve();active={uid:'b',ready:true};resolve({data:raw});await job;
 assert.ok(messages.every(([uid,m])=>uid==='a'&&m.summary===null));assert.equal(api.accept(old,reduce(raw)),false);
});
test('Home presents real drafts, never new unread notifications or already-posted workouts',()=>{
 const base={date,hour:9,automation:{checkedDay:date,summary:reduce(raw)},workout:{status:'empty'}};
 const m=build(base);assert.match(m.automationOpportunity.text,/Workout draft.*Meal plan draft.*Scheduled focus/);
 assert.deepEqual(m.notices,build({...base,automation:null}).notices);
 assert.doesNotMatch(build({...base,workout:{status:'planned',count:5,title:'Saved'}}).automationOpportunity.text,/Workout draft/);
 assert.doesNotMatch(build({...base,automation:{...base.automation,blockedWorkout:true}}).automationOpportunity.text,/Workout draft/);
 assert.equal(build({...base,automation:{...base.automation,checkedDay:'2026-12-16'}}).automationOpportunity,null);
 assert.equal(build({...base,workout:{status:'progress',count:5}}).automationOpportunity,null);
 assert.equal(build({...base,hour:23,preferences:{quiet:true,quietStart:'22:00',quietEnd:'06:00'}}).automationOpportunity,null);
});
test('setup offer uses an explicit unmet goal or weekly planning preference and respects dismissal or pause',()=>{
 const base={date,hour:9,weeklyGoal:{target:4,finished:1},focus:['fitness'],automation:{checkedDay:date,summary:empty}};
 assert.match(build(base).automationOpportunity.text,/4-workout weekly goal/);
 for(const automation of [{...base.automation,dismissed:true},{...base.automation,summary:{...empty,revision:1}}])assert.equal(build({...base,automation}).automationOpportunity,null);
 assert.equal(build({...base,plannedRest:true}).automationOpportunity,null);
 assert.match(build({...base,weeklyGoal:null,focus:['nutrition'],setupChoices:{planning:['weekly']}}).automationOpportunity.text,/weekly meal plan/);
});
