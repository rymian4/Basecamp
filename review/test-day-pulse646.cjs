'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {homeBriefingPhase,homeBriefingPlan,createHomeAI}=new Function(fs.readFileSync('releases/6.0.46/daily-ai.js','utf8').replaceAll('export ','')+';return {homeBriefingPhase,homeBriefingPlan,createHomeAI}')();
const {buildBriefing,normalizeNoticePreferences}=new Function(fs.readFileSync('releases/6.0.46/briefing.js','utf8').replaceAll('export ','')+';return {buildBriefing,normalizeNoticePreferences}')();
const day='2026-12-17',grant={enabled:true,scopes:['fitness','life']};
const result=p=>({data:{mode:'context-review-only',date:p.date,endDate:p.endDate,contexts:p.scopes.map(scope=>({scope,context:{date:p.date,endDate:p.endDate,rows:[],limitations:[]},digest:'a'.repeat(64)}))}});
const settle=()=>new Promise(r=>setImmediate(r));
function harness(prefs={},hour=8){
 const map=new Map(),calls=[],messages=[],r={uid:'fixture',ready:true,base:{preferences:{basecampNotifications:prefs}}};
 let clock=new Date(2026,11,17,hour),access=grant,active=r;
 const options={current:x=>x===active,access:()=>access,now:()=>clock,storage:{getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)},post:(x,m)=>messages.push(m),openAccess:async()=>{},loadCalls:async()=>({preview:async x=>result(x),context:async x=>{calls.push(x);return {data:{mode:'live-contextual',text:'Fixture note '+calls.length}}}})};
 return {r,map,calls,messages,options,ai:createHomeAI(options),hour:h=>{clock=new Date(2026,11,17,h)},grant:g=>access=g,clear:()=>active=null};
}
test('periods have strict boundaries, separate prompts and identical narrow reviewed date and scope selection',()=>{
 assert.deepEqual([0,11,12,17,18,23].map(homeBriefingPhase),['morning','morning','midday','midday','evening','evening']);
 const a=homeBriefingPlan(grant,day),b=homeBriefingPlan(grant,day,'midday'),c=homeBriefingPlan(grant,day,'evening');
 assert.match(b.question,/remaining scheduled commitments/);assert.match(c.question,/Do not infer tomorrow/);
 for(const p of [a,b,c]){assert.deepEqual(p.scopes,['fitness','life']);assert.equal(p.date,'2026-12-11');assert.equal(p.endDate,day);assert.match(p.question,/No changes/)}
 assert.equal(homeBriefingPlan(grant,day,'arbitrary'),null);
 const p=normalizeNoticePreferences({morningAI:true});assert.equal(p.morningAI,true);assert.equal(p.middayAI,false);assert.equal(p.eveningAI,false);
});
test('local midday progress counts today’s actual records without double counting recurring tasks or treating unlogged items as failures',()=>{
 const item=(id,date=day,completed=true)=>({date,key:id,item:{id,title:id},completed});
 const source={date:day,hour:12,tasks:[item('a'),item('pending',day,false)],completedTasks:[item('a'),item('b'),item('past','2026-12-16')],habits:[item('h'),{...item('missed'),missed:true}],meals:[{name:'Lunch',status:'eaten'},{name:'Dinner',status:'planned'}],workout:{status:'rest'}};
 const a=buildBriefing(source);assert.equal(a.phase,'midday');assert.equal(a.middayReview,'Rest day recorded · 2 to-dos checked off · 1 habit checked off · 1 meal logged');assert.equal(a.eveningReview,null);
 assert.equal(buildBriefing({...source,hour:11}).middayReview,null);assert.equal(buildBriefing({...source,hour:18}).middayReview,null);
 assert.equal(buildBriefing({date:day,hour:13}).middayReview,'No completed items recorded for today yet.');
});
test('opt-ins are independent, each period is cached once and old text is never displayed in a new period',async()=>{
 const h=harness({morningAI:true,middayAI:true,eveningAI:false});
 h.ai.sync(h.r);await settle();assert.equal(h.calls.length,1);assert.equal(h.messages.at(-1).phase,'morning');
 h.hour(12);h.ai.sync(h.r);await settle();assert.equal(h.calls.length,2);assert.equal(h.messages.at(-1).phase,'midday');assert.equal(h.messages.at(-1).text,'Fixture note 2');
 const reload=createHomeAI(h.options);reload.sync(h.r);await settle();assert.equal(h.calls.length,2);
 h.hour(18);reload.sync(h.r);await settle();assert.equal(h.calls.length,2);assert.equal(h.messages.at(-1).phase,'evening');assert.equal(h.messages.at(-1).text,'');
 await reload.request(h.r);assert.equal(h.calls.length,3);assert.equal(h.map.size,2);
 h.r.base.preferences.basecampNotifications.middayAI=false;reload.sync(h.r);assert.equal(h.map.size,1);
 h.grant({enabled:false,scopes:[]});reload.invalidate(h.r);assert.equal(h.map.size,0);assert.equal(h.messages.at(-1).status,'access');
});
test('quiet hours and daily start suppress automatic provider calls, manual requests remain possible',async()=>{
 const h=harness({morningAI:true,eveningAI:true,quiet:true,quietStart:'22:00',quietEnd:'06:00',dailyStart:'07:00'},5);
 h.ai.sync(h.r);await settle();assert.equal(h.calls.length,0);
 h.hour(6);h.ai.sync(h.r);await settle();assert.equal(h.calls.length,0);
 h.hour(7);h.ai.sync(h.r);await settle();assert.equal(h.calls.length,1);
 h.hour(22);h.ai.sync(h.r);await settle();assert.equal(h.calls.length,1);
 await h.ai.request(h.r);assert.equal(h.calls.length,2);
});
test('period switch while reviewing context prevents stale provider calls; access and sign-out clear private cached records',async()=>{
 const h=harness({morningAI:true,middayAI:true});
 let finish;h.options.loadCalls=async()=>({preview:async p=>new Promise(r=>{finish=()=>r(result(p))}),context:async x=>{h.calls.push(x);return {data:{mode:'live-contextual',text:'Unexpected'}}}});
 const ai=createHomeAI(h.options);ai.sync(h.r);await settle();h.hour(12);ai.sync(h.r);finish();await settle();assert.equal(h.calls.length,0);assert.equal(h.messages.at(-1).phase,'midday');assert.equal(h.messages.at(-1).text,'');
 ai.forget(h.r);h.clear();assert.equal(h.map.size,0);
});
