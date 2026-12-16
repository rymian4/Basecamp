'use strict';
// Reuse the existing mock DOM, callable protocol assertions and offline fixtures.
// Run from the repository root alongside test-intelligence-actions-ui.cjs.
const fs=require('node:fs'),assert=require('node:assert/strict');
const html=fs.readFileSync('intelligence-actions.html','utf8'),base=fs.readFileSync('test-intelligence-actions-ui.cjs','utf8');
const code=html.split('<script type="module">')[1].split('</script>')[0].replace(/^import .*;$/gm,'');
assert.ok(code.includes('// REMEMBERED_ACCESS_START'));
const start=base.indexOf('class El{'),end=base.indexOf(" assert.equal(els.question.disabled,true);",start);
assert.ok(start>0&&end>start);
const fixtures=base.slice(start,end).replace('(async()=>{','').replace("requests.push({name:n,payload:structuredClone(payload)});","requests.push({name:n,payload:structuredClone(payload)});if(gate)await gate(n);").replace("addEventListener:()=>{}};doc.referrer","addEventListener:(name,fn)=>events[name]=fn};doc.referrer");
const run=async function(){
 const events={};let gate=null;
 // TEST_FIXTURES
 let config={enabled:true,scopes:[]},decision='cancel',badStorage=false;
 const prompts=[],saved=new Map();
 const account=()=>({uid:'test'});
 windowMock.BasecampAccess={
  read(uid){if(badStorage)throw Error('denied');return uid==='test'?config:saved.get(uid)||null;},
  async request(uid,missing){prompts.push({uid,missing});if(decision==='always'){config={enabled:true,scopes:[...config.scopes,...missing]};events['basecamp-access-change']();}return decision;}
 };
 const namesSince=since=>requests.slice(since).map(x=>x.name);
 const count=n=>requests.filter(r=>r.name===n).length;
 await click('sign-in');await ask('What is the capital of France?');assert.equal(count(chatName),1);assert.equal(prompts.length,0);
 config={enabled:false,scopes:[]};events['basecamp-access-change']();
 await ask('Explain progressive overload');assert.equal(count(chatName),1);assert.equal(els['chat-consent'].hidden,false);await click('chat-cancel');
 await click('clear');
 config={enabled:true,scopes:['fitness']};
 const before=requests.length;
 await ask('What is my workout today?');
 assert.deepEqual(namesSince(before),[previewName,modelName]);assert.equal(prompts.length,0);assert.equal(els['review-flow'].hidden,true);
 assert.equal(els['approved-bar'].hidden,false);assert.deepEqual(models()[0].payload.scopes,['fitness']);
 assert.deepEqual(Object.keys(models()[0].payload).sort(),['consent','date','digests','messages','scopes']);assert.equal(models()[0].payload.consent,'context-chat-v1');
 await ask('What about that workout?');assert.equal(models().length,2);assert.equal(models().at(-1).payload.messages.length,3);
 config={enabled:true,scopes:[]};events['basecamp-access-change']();assert.equal(els['approved-bar'].hidden,true);
 const n=requests.length;
 await ask('What is my workout today?');assert.equal(requests.length,n);assert.deepEqual(prompts.at(-1),{uid:'test',missing:['fitness']});
 decision='once';await ask('What is my workout today?');assert.equal(models().length,3);assert.equal(models().at(-1).payload.messages.length,1);assert.deepEqual(config.scopes,[]);
 decision='cancel';const p=prompts.length;await ask('What about that workout?');assert.equal(prompts.length,p+1);assert.equal(models().length,3);
 decision='always';await ask('What is my workout today?');assert.equal(models().length,4);assert.deepEqual(config.scopes,['fitness']);
 await click('clear');const q=prompts.length;await ask('What is my workout today?');assert.equal(prompts.length,q);assert.equal(models().length,5);
 await ask('How am I doing today?');assert.deepEqual(prompts.at(-1).missing,['nutrition','activity','life','goals']);assert.equal(models().length,6);
 const m=models().length;
 await ask('My email is test@example.invalid. What is my workout today?');assert.equal(models().length,m);
 await click('clear');await ask('What did I do last week?');assert.equal(models().length,m);assert.equal(els['review-flow'].hidden,false);await click('cancel-review');
 for(const value of [null,{enabled:false,scopes:['fitness']},{enabled:true,scopes:['bogus']},{enabled:true,scopes:['fitness','fitness']},{enabled:true,scopes:'fitness'}]){
  config=value;await click('clear');await ask('What is my workout today?');assert.equal(models().length,m);assert.equal(els['review-flow'].hidden,false);await click('cancel-review');
 }
 badStorage=true;await ask('What is my workout today?');assert.equal(models().length,m);assert.equal(els['review-flow'].hidden,false);await click('cancel-review');badStorage=false;
 config={enabled:true,scopes:['fitness']};
 gate=async name=>{if(name===previewName)config={enabled:true,scopes:[]};};
 await ask('What is my workout today?');assert.equal(models().length,m);assert.equal(els['review-flow'].hidden,false);await click('cancel-review');
 config={enabled:true,scopes:['fitness']};gate=async name=>{if(name===previewName)listener({uid:'other'});};
 await ask('What is my workout today?');assert.equal(models().length,m);assert.equal(els['approved-bar'].hidden,true);
 gate=null;listener(account());
 stale=true;await ask('What is my workout today?');assert.equal(models().length,m+1);assert.equal(els['review-flow'].hidden,false);await click('cancel-review');
 await click('clear');config={enabled:true,scopes:['fitness']};
 await ask('Generate a workout for tomorrow');els['plan-history'].checked=true;els['plan-history'].handlers.change();
 assert.equal(els['plan-go'].textContent,'Generate workout');
 const w=requests.length;await click('plan-go');assert.deepEqual(namesSince(w),[planContextName,planName,actionPreview]);assert.equal(count(actionConfirm),0);await click('action-cancel');
 decision='once';await ask('Generate meals tomorrow using my meal library');assert.equal(els['mealplan-go'].textContent,'Choose access');
 const f=requests.length;await click('mealplan-go');assert.deepEqual(prompts.at(-1).missing,['nutrition']);assert.deepEqual(namesSince(f),[mealContextName,mealPlanName,actionPreview]);assert.equal(count(actionConfirm),0);await click('action-cancel');
 config={enabled:true,scopes:['nutrition']};gate=async name=>{if(name===mealContextName)config=null;};
 await ask('Generate meals tomorrow using my meal library');const r=requests.length;await click('mealplan-go');assert.deepEqual(namesSince(r),[mealContextName]);assert.equal(els['mealplan-go'].textContent,'Approve & generate');await click('mealplan-cancel');
 gate=null;config={enabled:true,scopes:[...order]};
 await ask('Add eggs to my grocery list');assert.equal(count(actionConfirm),0);assert.equal(els['action-panel'].hidden,false);
 await click('action-confirm');assert.equal(count(actionConfirm),1);
 await click('clear');config={enabled:true,scopes:[]};events['basecamp-access-change']();
 const intentAt=requests.length;
 await ask('Put eggs on my grocery list');
 assert.deepEqual(namesSince(intentAt),[intentName,actionPreview]);assert.deepEqual(Object.keys(requests[intentAt].payload).sort(),['consent','message','today']);assert.equal(count(actionConfirm),1);
 await click('action-cancel');
 config={enabled:false,scopes:[]};events['basecamp-access-change']();
 await ask('Put eggs on my grocery list');assert.equal(els['intent-panel'].hidden,false);await click('intent-allow');await click('action-cancel');
 await ask('Explain progressive overload');assert.equal(els['chat-consent'].hidden,false);await click('chat-enable');
 await ask('What is my workout today?');await click('approve');const manualCount=requests.length;
 config={enabled:true,scopes:['fitness']};events['basecamp-access-change']();
 config={enabled:false,scopes:[]};events['basecamp-access-change']();
 await ask('Put eggs on my grocery list');assert.equal(els['intent-panel'].hidden,false);await click('intent-cancel');
 await ask('Explain progressive overload');assert.equal(els['chat-consent'].hidden,false);await click('chat-cancel');
 await ask('What is my workout today?');assert.deepEqual(namesSince(manualCount),[previewName]);assert.equal(els['review-flow'].hidden,false);await click('cancel-review');
 config={enabled:true,scopes:['fitness']};gate=async name=>{if(name===previewName){config=null;events['basecamp-access-change']();config={enabled:true,scopes:['fitness']};events['basecamp-access-change']();}};
 const cycled=requests.length;await ask('What is my workout today?');assert.deepEqual(namesSince(cycled),[previewName]);assert.equal(els['review-flow'].hidden,false);await click('cancel-review');
 console.log('PASS: scoped automatic chat and plan reviews, consent fallback, once/always/cancel, stale data, revoked access, cross-account isolation and explicit action confirmation.');
};
const AsyncFunction=Object.getPrototypeOf(async()=>{}).constructor;
const body=run.toString().slice(run.toString().indexOf('{')+1,-1).replace('// TEST_FIXTURES',()=>fixtures);
new AsyncFunction('assert','html','code','order',body)(assert,html,code,['fitness','nutrition','activity','life','goals']).catch(e=>{console.error(e);process.exitCode=1;});
