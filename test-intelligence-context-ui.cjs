'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const html=fs.readFileSync('intelligence-context.html','utf8');
const code=html.split('<script type="module">')[1].split('</script>')[0].replace(/^import .*;$/gm,'');
const router=code.split('// ROUTER_START')[1].split('// ROUTER_END')[0];
const plan=new Function(router+';return planContext;')();
const today='2026-12-15',opts={today};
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
 let listener,requests=[],stale=false;
 const previewName='basecampIntelligenceContextGroup',modelName='basecampIntelligenceContextual';
 const mock=(f,n,options)=>{assert.ok([previewName,modelName].includes(n),'Wrong callable name: '+n);assert.equal(options.timeout,35000);return async payload=>{
  requests.push({name:n,payload:structuredClone(payload)});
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
 await click('sign-out');assert.equal(els.question.disabled,true);assert.equal(els['approved-rows'].children.length,0);assert.equal(els.log.children.length,0);
 console.log('PASS: router, callable wiring, auth, review, multi-category chat, scoped follow-ups, date/category changes, stale records, safe rendering, clear and sign-out.');
})().catch(e=>{console.error(e);process.exit(1)});
