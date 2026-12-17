'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const code=fs.readFileSync('releases/6.0.52/daily-ai.js','utf8').replaceAll('export ','');
const {homeBriefingPlan,generateHomeBriefing,createHomeAI}=new Function(code+';return {homeBriefingPlan,generateHomeBriefing,createHomeAI}')();
const day='2026-12-17';
const access={enabled:true,scopes:['fitness','nutrition','profile','performance_goals','lists','training_library']};
const result=p=>({data:{mode:'context-review-only',date:p.date,endDate:p.endDate,contexts:p.scopes.map(scope=>({scope,context:{date:p.date,endDate:p.endDate,rows:[{private:'fixture'}],limitations:[]},digest:'a'.repeat(64)}))}});
test('morning request uses only enabled relevant categories, one fixed seven-day read-only prompt and no client planner payload',async()=>{
 const p=homeBriefingPlan(access,day);assert.deepEqual(p.scopes,['fitness','nutrition','performance_goals','profile']);assert.equal(p.date,'2026-12-11');assert.equal(p.endDate,day);assert.equal(p.lookup,p.question);
 assert.match(p.question,/No changes/);assert.match(p.question,/not private body statistics/);assert.equal(homeBriefingPlan({enabled:false,scopes:['fitness']},day),null);assert.equal(homeBriefingPlan({enabled:true,scopes:['meal_library']},day),null);
 const calls=[];const text=await generateHomeBriefing(p,{preview:async x=>{calls.push(x);return result(x)},context:async x=>{calls.push(x);return {data:{mode:'live-contextual',text:'Nice work on your recorded routine.'}}}},()=>true);
 assert.equal(text,'Nice work on your recorded routine.');assert.deepEqual(Object.keys(calls[0]).sort(),['date','endDate','lookup','review','scopes']);assert.deepEqual(calls[1].messages,[{role:'user',text:p.question}]);assert.equal(calls[1].consent,'context-chat-v1');assert.ok(!JSON.stringify(calls[1]).includes('private":"fixture'));assert.deepEqual(Object.keys(calls[1].digests),p.scopes);
});
test('revoking access or changing account before review returns prevents a provider call; malformed responses fail closed',async()=>{
 const p=homeBriefingPlan(access,day);let allowed=true,n=0;
 const text=await generateHomeBriefing(p,{preview:async x=>{allowed=false;return result(x)},context:async()=>{n++;return {data:{mode:'live-contextual',text:'Never'}}}},()=>allowed);assert.equal(text,null);assert.equal(n,0);
 await assert.rejects(()=>generateHomeBriefing(p,{preview:async()=>({data:{mode:'context-review-only'}}),context:async()=>{n++}},()=>true));assert.equal(n,0);
});
function harness(auto=false){
 const map=new Map(),notifications=[],calls=[],r={uid:'one',ready:true,base:{preferences:{basecampNotifications:{morningAI:auto}}}},r2={uid:'two',ready:true,base:{preferences:{basecampNotifications:{morningAI:auto}}}};
 let active=r,grant=access,clock=new Date(2026,11,17,8,0),setup=0;
 const storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
 const options={current:x=>x===active,access:()=>grant,storage,now:()=>clock,post:(x,m)=>notifications.push([x.uid,m]),openAccess:async()=>{setup++},loadCalls:async()=>({preview:async x=>{calls.push('preview');return result(x)},context:async()=>{calls.push('AI');return {data:{mode:'live-contextual',text:'A private fixture briefing'}}}})};
 const ai=createHomeAI(options);
 return {ai,options,r,r2,map,notifications,calls,changeGrant:v=>grant=v,setActive:x=>active=x,setDate:d=>clock=d,setup:()=>setup};
}
const settle=()=>new Promise(r=>setImmediate(r));
test('default is one-tap only; grant checked, manual response cached in active session, no persistent private output without opt-in',async()=>{
 const h=harness();h.ai.sync(h.r);await settle();assert.deepEqual(h.calls,[]);
 await h.ai.request(h.r);assert.deepEqual(h.calls,['preview','AI']);assert.equal(h.notifications.at(-1)[1].status,'ready');assert.equal(h.map.size,0);
 await h.ai.request(h.r);assert.equal(h.calls.length,2);
 h.changeGrant({enabled:false,scopes:[]});h.ai.invalidate(h.r);assert.equal(h.notifications.at(-1)[1].status,'access');assert.equal(h.notifications.at(-1)[1].text,'');await h.ai.request(h.r);assert.equal(h.setup(),1);assert.equal(h.calls.length,2);
});
test('explicit auto opt-in generates on morning open, reuses same-day account cache and does not run in afternoon or for another account',async()=>{
 const h=harness(true);h.ai.sync(h.r);await settle();assert.deepEqual(h.calls,['preview','AI']);assert.equal(h.notifications.at(-1)[1].status,'ready');
 const reload=createHomeAI(h.options);reload.sync(h.r);await settle();assert.equal(h.calls.length,2);assert.equal(h.notifications.at(-1)[1].text,'A private fixture briefing');
 h.setActive(h.r2);h.setDate(new Date(2026,11,17,14));reload.sync(h.r2);await settle();assert.equal(h.calls.length,2);assert.equal(h.notifications.at(-1)[0],'two');assert.equal(h.notifications.at(-1)[1].text,'');
 h.setActive(h.r);h.setDate(new Date(2026,11,18,8));reload.sync(h.r);await settle();assert.equal(h.calls.length,4);
 reload.forget(h.r);assert.equal(h.map.has('basecamp.home-ai.v1:one'),false);
});
test('persisted reservation prevents repeated automatic attempts after provider errors and opt-out erases cached content',async()=>{
 const h=harness(true);let count=0;h.options.loadCalls=async()=>({preview:async x=>result(x),context:async()=>{count++;throw Error('fixture')}});
 const ai=createHomeAI(h.options);ai.sync(h.r);await settle();assert.equal(count,1);assert.equal(h.notifications.at(-1)[1].status,'error');
 const reload=createHomeAI(h.options);reload.sync(h.r);await settle();assert.equal(count,1);
 h.r.base.preferences.basecampNotifications.morningAI=false;reload.sync(h.r);assert.equal(h.map.size,0);
});
test('host is account-bound, accepts only a fieldless briefing intent and permits the existing Firebase callable origin',()=>{
 const c=fs.readFileSync('releases/6.0.52/alpha-connected.js','utf8'),index=fs.readFileSync('index.html','utf8');
 assert.match(c,/msg\.type==='ai-briefing-request'&&Object\.keys\(msg\)\.length===1/);
 assert.match(c,/access:uid=>window\.BasecampAccess\?\.read\(uid\)/);assert.match(c,/basecampIntelligenceContextGroup/);assert.match(c,/basecampIntelligenceContextual/);
 assert.match(index,/connect-src[^;]+https:\/\/us-central1-basecamp-app-beta\.cloudfunctions\.net/);
});

test('explicit refresh reviews current context again, does not auto-repeat, and respects scope revocation',async()=>{
 const h=harness(false);
 await h.ai.request(h.r);assert.equal(h.calls.length,2);
 h.ai.sync(h.r);await settle();assert.equal(h.calls.length,2);
 await h.ai.refresh(h.r);assert.deepEqual(h.calls,['preview','AI','preview','AI']);assert.equal(h.map.size,0);
 const revoked=harness(false);await revoked.ai.request(revoked.r);
 revoked.changeGrant({enabled:false,scopes:[]});await revoked.ai.refresh(revoked.r);assert.equal(revoked.calls.length,2);assert.equal(revoked.notifications.at(-1)[1].status,'access');
 const c=fs.readFileSync('releases/6.0.52/alpha-connected.js','utf8');assert.match(c,/msg\.type==='ai-briefing-refresh'&&Object\.keys\(msg\)\.length===1/);
});

test('offline briefing neither calls providers nor consumes auto reservation; reconnect recovers and cached notes remain readable',async()=>{
 const h=harness(true);h.r.offline=true;h.ai.sync(h.r);await settle();
 assert.equal(h.notifications.at(-1)[1].status,'offline');assert.equal(h.map.size,0);assert.deepEqual(h.calls,[]);
 await h.ai.request(h.r);assert.deepEqual(h.calls,[]);
 h.r.offline=false;h.ai.sync(h.r);await settle();assert.deepEqual(h.calls,['preview','AI']);assert.equal(h.notifications.at(-1)[1].status,'ready');
 h.r.offline=true;h.ai.sync(h.r);assert.equal(h.notifications.at(-1)[1].status,'ready');
 assert.equal(homeBriefingPlan(access,'2026-02-30'),null);
});
test('connection loss during context review prevents the subsequent provider call',async()=>{
 const h=harness();let n=0;h.options.loadCalls=async()=>({preview:async x=>{h.r.offline=true;return result(x)},context:async()=>{n++}});
 const ai=createHomeAI(h.options);await ai.request(h.r);assert.equal(n,0);assert.equal(h.notifications.at(-1)[1].status,'offline');
});
