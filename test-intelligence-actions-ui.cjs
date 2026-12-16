'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const html=fs.readFileSync('intelligence-actions.html','utf8');
const code=html.split('<script type="module">')[1].split('</script>')[0].replace(/^import .*;$/gm,'');
const router=code.split('// ROUTER_START')[1].split('// ROUTER_END')[0];
const plan=new Function(router+';return planContext;')();
const today='2026-12-15',opts={today};
const actionRoute=new Function(router+code.split('// ACTION_ROUTER_START')[1].split('// ACTION_ROUTER_END')[0]+';return actionCommand;')();
assert.deepEqual(actionRoute('Add a to-do to call dentist tomorrow',today),{command:{type:'add_task',title:'call dentist',date:'2026-12-16'}});
assert.deepEqual(actionRoute('Please add call dentist to my to-do list today',today),{command:{type:'add_task',title:'call dentist',date:today}});
assert.deepEqual(actionRoute('Can you add eggs to my grocery list?',today),{command:{type:'add_grocery',name:'eggs'}});
assert.deepEqual(actionRoute('Mark call dentist as done',today),{command:{type:'complete_task',title:'call dentist',today}});
assert.ok(actionRoute('Add eggs and milk to my grocery list',today).error);
assert.ok(actionRoute('Remind me to call dentist every Monday',today).error);
assert.ok(actionRoute('Delete my workouts',today).error);
assert.equal(actionRoute('Can you add up my calories?',today),null);
assert.equal(actionRoute('How many steps today?',today),null);
assert.deepEqual(actionRoute('Complete my morning habits',today),{command:{type:'complete_habit_category',category:'morning',today}});
assert.deepEqual(actionRoute('Mark all my Morning habits as done today',today),{command:{type:'complete_habit_category',category:'Morning',today}});
assert.deepEqual(actionRoute('Complete my habit Drink water today',today),{command:{type:'complete_habit',title:'Drink water',today}});
assert.deepEqual(actionRoute('Mark habit Drink water as not done today',today),{command:{type:'miss_habit',title:'Drink water',today}});
assert.deepEqual(actionRoute('Mark Stretch habit as done',today),{command:{type:'complete_habit',title:'Stretch',today}});
assert.deepEqual(actionRoute('Mark Stretch as not done',today),{command:{type:'miss_habit',title:'Stretch',today}});
assert.deepEqual(actionRoute('Add screws to my hardware list',today),{command:{type:'add_custom_item',name:'screws',list:'hardware'}});
assert.deepEqual(actionRoute('Add screws to my custom Shopping list',today),{command:{type:'add_custom_item',name:'screws',list:'Shopping'}});
assert.deepEqual(actionRoute('Check off screws in my hardware list',today),{command:{type:'complete_custom_item',name:'screws',list:'hardware'}});
assert.deepEqual(actionRoute('Mark screws in my Hardware list as done',today),{command:{type:'complete_custom_item',name:'screws',list:'Hardware'}});
assert.ok(actionRoute('Mark morning habits as not done',today).error);
assert.ok(actionRoute('Add tape and screws to my hardware list',today).error);
const order=['fitness','nutrition','activity','life','goals'];
assert.deepEqual(plan('How am I doing today?',opts).scopes,order);
assert.deepEqual(plan('How many steps today?',opts).scopes,['activity']);
assert.deepEqual(plan('How do meals and workouts look yesterday?',opts),{scopes:['fitness','nutrition'],date:'2026-12-14',unsupported:false});
assert.deepEqual(plan('How many more until I hit my goal?',{today,lastScopes:['activity'],lastDate:'2026-12-14'}),{scopes:['activity'],date:'2026-12-14',unsupported:false});
assert.deepEqual(plan('What is the capital of France?',opts).scopes,[]);
assert.equal(plan('Compare yesterday and today',opts).unsupported,true);
assert.equal(plan('What did I do last week?',opts).unsupported,true);
class El{
 constructor(id='',tag='div'){this.id=id;this.tag=tag;this.children=[];this.dataset={};this.hidden=false;this.disabled=false;this.value='';this._text='';this.handlers={};this.validity={valid:true};this.attributes={};this.className='';this.parent=null;}
 addEventListener(n,f){this.handlers[n]=f;}append(...nodes){for(const n of nodes){n.parent=this;this.children.push(n);}}
 remove(){if(this.parent)this.parent.children=this.parent.children.filter(n=>n!==this);}
 replaceChildren(...nodes){this.children=[];this._text='';this.append(...nodes);}
 setAttribute(k,v){this.attributes[k]=v;}
 querySelectorAll(s){return s==='.turn'?this.children.filter(n=>n.className.split(' ').includes('turn')):[];}
 set textContent(v){this._text=String(v);this.children=[];}get textContent(){return this._text+this.children.map(x=>x.textContent).join('');}
}
(async()=>{
 const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
 const els=Object.fromEntries(ids.map(id=>[id,new El(id)]));
 const choices=order.map(s=>Object.assign(new El(s,'input'),{value:s,checked:false}));
 const starters=['How am I doing today?','What is my workout today?'].map(s=>{const b=new El('','button');b.textContent=s;return b;});
 const doc={getElementById:id=>{assert.ok(els[id],'Missing '+id);return els[id];},createElement:tag=>new El('',tag),createTextNode:s=>{const e=new El('','#text');e.textContent=s;return e;},querySelectorAll:s=>s==='#scope-choice input'?choices:s==='[data-starter]'?starters:[]};
 let listener,requests=[],stale=false,actionFailure='',actionStale=false;
 const previewName='basecampIntelligenceContextGroup',modelName='basecampIntelligenceContextual',actionPreview='basecampIntelligenceActionPreview',actionConfirm='basecampIntelligenceActionConfirm';
 const mock=(f,n,options)=>{assert.ok([previewName,modelName,actionPreview,actionConfirm].includes(n),'Wrong callable name: '+n);assert.equal(options.timeout,35000);return async payload=>{
  requests.push({name:n,payload:structuredClone(payload)});
  if(n===actionPreview){
   const c=payload.command,batch=c.type==='complete_habit_category',summary={type:c.type,title:batch?'Morning habits':c.title||c.name,list:c.list||(c.type==='add_grocery'?'Groceries':c.type.includes('habit')?'Habits':'To-Dos'),detail:c.date||'Other · unchecked'};
   if(batch)summary.items=[{title:'Stretch',detail:'07:00'},{title:'Drink water <img src=x>',detail:''}];
   return {data:{mode:'action-review-only',reviewId:'12345678-1234-4234-9234-123456789abc',summary,expiresAt:1234567890}};
  }
  if(n===actionConfirm){if(actionFailure){const code=actionFailure;actionFailure='';throw {code,message:code.endsWith('failed-precondition')?'The target changed after review. Ask again before confirming.':'Unavailable'};}return {data:{mode:'action-committed',replayed:false}};}
  if(n===previewName)return {data:{mode:'context-review-only',date:payload.date,contexts:payload.scopes.map(scope=>({scope,digest:String(order.indexOf(scope)+1).repeat(64),context:{category:scope,date:payload.date,rows:[{label:'Sample',value:'5120 <img src=x>'}],limitations:['Partial day.']}}))}};
  if(stale){stale=false;throw {code:'functions/failed-precondition',message:'Your Basecamp records changed after review. Review the updated data before sending.'};}
  return {data:{mode:'live-contextual',text:'**Sample reply** <img src=x>'}};
 }};
 const names=['document','initializeApp','getAuth','GoogleAuthProvider','signInWithPopup','signInWithRedirect','getRedirectResult','onAuthStateChanged','signOut','setPersistence','browserSessionPersistence','getFunctions','httpsCallable'];
 const args=[doc,()=>({}),()=>({}),class{},async()=>listener({uid:'test'}),async()=>{},async()=>null,(_a,cb)=>{listener=cb;cb(null)},async()=>listener(null),async()=>{}, {},()=>({}),mock];
 await new (Object.getPrototypeOf(async function(){}).constructor)(...names,code)(...args);
 const click=async id=>{await els[id].handlers.click();};
 const ask=async q=>{els.question.value=q;els.question.handlers.input();els.composer.handlers.submit({preventDefault(){}});await new Promise(r=>setImmediate(r));};
 const reviews=()=>requests.filter(r=>r.name===previewName);
 const models=()=>requests.filter(r=>r.name===modelName);
 assert.equal(els.question.disabled,true);await ask('How am I doing today?');assert.equal(requests.length,0);
 await click('sign-in');await ask('How am I doing today?');
 assert.equal(reviews().length,1);assert.equal(models().length,0);assert.deepEqual(reviews()[0].payload.scopes,order);assert.deepEqual(Object.keys(reviews()[0].payload).sort(),['date','review','scopes']);
 assert.ok(els['context-list'].textContent.includes('<img src=x>'));assert.equal(els.approve.disabled,false);
 await click('approve');assert.equal(models().length,1);assert.deepEqual(Object.keys(models()[0].payload).sort(),['consent','date','digests','messages','scopes']);
 assert.equal(models()[0].payload.messages.length,1);assert.equal(models()[0].payload.consent,'context-chat-v1');assert.equal(els['approved-bar'].hidden,false);assert.ok(els.log.textContent.includes('<img src=x>'));
 await ask('How many steps today?');assert.equal(reviews().length,1);assert.deepEqual(models().at(-1).payload.scopes,['activity']);assert.equal(models().at(-1).payload.messages.length,3);
 await ask('How many more until I hit my goal?');assert.equal(reviews().length,1);assert.deepEqual(models().at(-1).payload.scopes,['activity']);
 await click('clear');assert.equal(els['approved-rows'].children.length,0);assert.equal(els.log.children.length,0);
 await ask('How many steps today?');await click('approve');const m=models().length,r=reviews().length;
 await ask('What meals are planned today?');assert.equal(models().length,m);assert.equal(reviews().length,r+1);assert.deepEqual(reviews().at(-1).payload.scopes,['nutrition']);
 await click('approve');assert.equal(models().at(-1).payload.messages.length,1);assert.deepEqual(models().at(-1).payload.scopes,['nutrition']);
 await ask('What meals were planned yesterday?');assert.equal(els['review-flow'].hidden,false);const when=reviews().at(-1).payload.date;assert.notEqual(when,reviews().at(-2).payload.date);
 choices[0].checked=true;choices[0].handlers.change();assert.equal(els.approve.disabled,true);assert.equal(els['context-list'].children.length,0);await click('refresh-review');assert.deepEqual(reviews().at(-1).payload.scopes,['fitness','nutrition']);await click('cancel-review');assert.equal(els['approved-bar'].hidden,false);
 await click('view-context');assert.equal(els['context-view'].hidden,false);
 stale=true;await ask('How many meals are planned today?');assert.equal(els['review-flow'].hidden,false);assert.equal(els['approved-rows'].children.length,0);assert.equal(els['context-view'].hidden,true);
 await click('approve');assert.equal(models().at(-1).payload.messages.length,1);
 const oldCount=models().length;await ask('my email is test@example.invalid');assert.equal(models().length,oldCount);
 const ap=()=>requests.filter(r=>r.name===actionPreview),ac=()=>requests.filter(r=>r.name===actionConfirm);
 const modelBefore=models().length,reviewBefore=reviews().length;
 await ask('Can you add eggs to my grocery list?');assert.equal(ap().length,1);assert.equal(ac().length,0);assert.equal(models().length,modelBefore);assert.equal(reviews().length,reviewBefore);
 assert.equal(els['action-panel'].hidden,false);assert.equal(els['action-confirm'].disabled,false);assert.equal(els.question.disabled,true);assert.ok(els['action-title'].textContent.includes('eggs'));
 await click('action-cancel');assert.equal(ac().length,0);assert.equal(els['action-panel'].hidden,true);
 await ask('Add a to-do to call dentist tomorrow');assert.equal(ac().length,0);await click('action-confirm');assert.equal(ac().length,1);
 assert.deepEqual(Object.keys(ac()[0].payload).sort(),['command','confirm','reviewId']);assert.equal(ac()[0].payload.confirm,true);assert.equal(ac()[0].payload.command.type,'add_task');
 assert.equal(els['action-panel'].hidden,true);assert.equal(els['approved-bar'].hidden,true);assert.ok(els.log.textContent.includes('Added to To-Dos'));assert.equal(els['status-label'].textContent,'Action saved to Basecamp');
 await ask('Mark call dentist as done');actionFailure='functions/unavailable';await click('action-confirm');assert.equal(els['action-panel'].hidden,false);assert.ok(els['action-feedback'].textContent.includes('Retry'));
 const first=ac().at(-1).payload;await click('action-confirm');assert.deepEqual(ac().at(-1).payload,first);assert.equal(els['action-panel'].hidden,true);
 await ask('Add milk to my grocery list');actionFailure='functions/failed-precondition';await click('action-confirm');assert.equal(els['action-panel'].hidden,true);assert.ok(els.feedback.textContent.includes('changed after review'));
 const before=ap().length;await ask('Delete my workouts');assert.equal(ap().length,before);assert.ok(els.feedback.textContent.includes('For now'));assert.equal(models().length,modelBefore);
 await ask('How many steps today?');assert.equal(reviews().length,reviewBefore+1);
 await click('cancel-review');
 const beforeBatch=ac().length;await ask('Complete my morning habits');
 assert.equal(ac().length,beforeBatch);assert.equal(els['action-targets'].hidden,false);
 assert.equal(els['action-targets'].children.length,2);assert.ok(els['action-targets'].textContent.includes('Stretch'));assert.ok(els['action-targets'].textContent.includes('<img src=x>'));assert.equal(els['action-confirm'].textContent,'Confirm 2 habits');
 await click('action-cancel');assert.equal(ac().length,beforeBatch);assert.equal(els['action-targets'].children.length,0);assert.equal(els['action-targets'].hidden,true);
 await ask('Complete my morning habits');await click('action-confirm');assert.equal(ac().at(-1).payload.command.type,'complete_habit_category');assert.ok(els.log.textContent.includes('Completed 2 Morning habits'));
 await ask('Mark habit Stretch as not done');await click('action-confirm');assert.equal(ac().at(-1).payload.command.type,'miss_habit');assert.ok(els.log.textContent.includes('Habit marked not done'));
 await ask('Complete habit Stretch');await click('action-confirm');assert.equal(ac().at(-1).payload.command.type,'complete_habit');
 await ask('Add screws to my hardware list');await click('action-confirm');assert.equal(ac().at(-1).payload.command.type,'add_custom_item');assert.ok(els.log.textContent.includes('Added to hardware'));
 await ask('Mark screws as done in my hardware list');await click('action-confirm');assert.equal(ac().at(-1).payload.command.type,'complete_custom_item');assert.ok(els.log.textContent.includes('Completed in hardware'));
 assert.equal(models().length,modelBefore);
 await ask('Complete my morning habits');assert.equal(els['action-targets'].children.length,2);
 await click('sign-out');assert.equal(els['action-panel'].hidden,true);assert.equal(els['action-targets'].children.length,0);assert.equal(els['action-targets'].hidden,true);assert.equal(els['action-title'].textContent,'');assert.equal(els.question.disabled,true);assert.equal(els['approved-rows'].children.length,0);assert.equal(els.log.children.length,0);
 console.log('PASS: contextual and earlier action regressions; individual/batch habits; explicit not-done; custom-list add/check-off; complete reviewed target list; cancel, retry, stale and sign-out.');
})().catch(e=>{console.error(e);process.exit(1)});
