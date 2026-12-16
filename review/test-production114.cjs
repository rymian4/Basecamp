'use strict';
// Exercise production boot, edits and recovery without contacting Google,
// Firestore, Intelligence or the live planner. Controller and codec are real.
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {createHash,webcrypto}=require('node:crypto');
const path=require('node:path');
globalThis.crypto ||= webcrypto;
const read=file=>readFileSync(path.join(__dirname,'..',file),'utf8');
const origin='https://example.test',build='6.0.1';
const alice={uid:'a1',emailVerified:true,providerData:[{providerId:'google.com'}],email:'alice@example.test'};
const bob={...alice,uid:'b2',email:'bob@example.test'};
const key='basecamp.pending.v6:basecamp-app-beta:'+alice.uid,legacy='fitness-hub-pending-v1:'+alice.uid;
const groceries=(name='Oats',checked=false)=>({menu:{},groceries:[{id:'row',name,checked}]});
const snapshot=data=>({exists:()=>true,metadata:{fromCache:false,hasPendingWrites:false},data:()=>({data})});
const settle=()=>new Promise(resolve=>setImmediate(resolve));
const bundle=import('../alpha-sandbox.js').then(async mod=>{
 const editor=mod.sandboxPage(await mod.extractSnapshot(read('alpha.html')),origin);
 return {content:JSON.stringify({editor}),hash:createHash('sha256').update(editor).digest('hex')};
});
function defer(){
 let resolve,reject;
 const promise=new Promise((ok,fail)=>{resolve=ok;reject=fail});
 return {promise,resolve,reject};
}
async function harness({storage=new Map(),search='',corrupt=false}={}){
 const page=await bundle;
 const location={origin,search,href:origin+'/Basecamp/index.html'+search,pathname:'/Basecamp/index.html'};
 const frames=[],reads=[],requests=[],transactions=[],writes=[],listeners=[],bindings=[],apps=[],events={},elements={};
 const auth={currentUser:null},db={};
 let authChange,now=0,sequence=0;
 const timers=new Map();
 function later(fn,ms=0){timers.set(++sequence,{fn,at:now+ms});return sequence}
 async function advance(ms=1500){
  const until=now+ms;
  await settle();
  while(true){
   const due=[...timers].filter(([,v])=>v.at<=until).sort((a,b)=>a[1].at-b[1].at)[0];
   if(!due)break;
   const [id,{fn,at}]=due;now=at;timers.delete(id);fn();await settle();
  }
  now=until;
 }
 function node(id){
  return {id,open:false,children:[],dataset:{},textContent:'',classList:{toggle(){}},style:{setProperty(){}},events:{},
   addEventListener(type,fn){this.events[type]=fn},
   toggleAttribute(k,v){this[k]=v},setAttribute(k,v){this[k]=v},
   focus(){},scrollIntoView(){},remove(){this.removed=true},
   appendChild(child){this.children.push(child);if(id==='preview')frames.push(child)},
   replaceChildren(){this.children=[]},
   showModal(){this.open=true},close(){this.open=false;this.events.close?.()}
  };
 }
 const el=id=>elements[id]??=node(id);
 const document={body:el('body'),documentElement:el('root'),hidden:false,getElementById:el,
  addEventListener:(name,fn)=>{events[name]=fn},
  createElement:tag=>({...node(tag),...(tag==='iframe'?{contentWindow:{}}:{})})};
 document.body.dataset={release:build,editorHash:corrupt?'0'.repeat(64):page.hash};
 const window={location,innerWidth:390,innerHeight:844,
  addEventListener:(name,fn)=>{events[name]=fn},BasecampAccess:{bind:uid=>bindings.push(uid)},
  localStorage:{getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)},
  sessionStorage:{getItem:()=>null,setItem:()=>assert.fail('Production draft must survive tab closure')},
  setTimeout:later,clearTimeout:id=>timers.delete(id)};
 function change(value){auth.currentUser=value;authChange(value)}
 const services={
  app:{initializeApp:(_config,name)=>{apps.push(name);return {}}},
  auth:{getAuth:()=>auth,onAuthStateChanged:(_auth,fn)=>{authChange=fn;change(null)},getRedirectResult:async()=>null,
   GoogleAuthProvider:class{setCustomParameters(){}},signInWithPopup:async()=>change(alice),signOut:async()=>change(null)},
  firestore:{getFirestore:()=>db,doc:(_, ...parts)=>parts,serverTimestamp:()=>'server',
   getDocFromServer(ref){const request={ref,...defer()};reads.push(request);return request.promise},
   onSnapshot(ref,options,next,error){const sub={ref,options,next,error};listeners.push(sub);return ()=>{sub.stopped=true}},
   async runTransaction(database,fn){
    assert.equal(database,db);
    const tx={read:defer(),ack:defer()};transactions.push(tx);
    const result=await fn({get(ref){tx.ref=ref;return tx.read.promise},update(ref,patch){writes.push({ref,patch:structuredClone(patch)})}});
    await tx.ack.promise;
    return result;
   }
  }
 };
 const updates={};
 const modules={...await import('../alpha-sandbox.js'),...await import('../alpha-sheet.js'),
  ...await import('../alpha-merge.js'),...await import('../alpha-sync.js'),installUpdates(options){Object.assign(updates,options)}};
 const code=read('alpha-connected.js').replace(/^import .*$/gm,'')
  .replace(/import\(['"]https:\/\/www\.gstatic\.com\/firebasejs\/[^'"]+\/firebase-(app|auth|firestore)\.js['"]\)/g,'services.$1')
  .replace(/^initialize\(\);$/m,'return initialize();');
 const boot=new Function('window','document','location','fetch','confirm','modules','services','setTimeout','clearTimeout',
  'const {'+Object.keys(modules).join(',')+'}=modules;\n'+code);
 await boot(window,document,location,async (url,options)=>{
  requests.push({url,options});return {ok:true,text:async()=>page.content};
 },()=>false,modules,services,later,window.clearTimeout);
 assert.deepEqual(apps,[undefined],'reuse the existing default Firebase app');
 assert.equal(typeof authChange,'function','boot should observe authentication');
 async function open(data=groceries(),user=alice){
  const index=reads.length;
  change(user);
  for(let i=0;i<300&&!reads[index];++i)await new Promise(resolve=>setTimeout(resolve,3));
  assert.ok(reads[index],el('status').textContent||'Expected automatic planner read');
  assert.deepEqual(reads[index].ref,['users',user.uid,'planner','main']);
  reads[index].resolve(snapshot(data));await settle();
  const frame=frames.at(-1);assert.ok(frame&&!frame.removed,'Expected a planner frame');
  const port={sent:[],statuses:[],postMessage(data){(data.type==='status'?this.statuses:this.sent).push(structuredClone(data))},close(){this.closed=true},
   receive(data){this.onmessage({data:structuredClone(data)})},edit(data){this.receive({type:'edit',data})}};
  events.message({data:'basecamp:preview-port',source:frame.contentWindow,origin:'null',ports:[port]});
  port.receive({type:'ready',data:port.sent[0]});
  assert.equal(el('preview').hidden,false);
  return port;
 }
 async function readTx(index,data,ack=true){
  const tx=transactions[index];assert.ok(tx,'Expected transaction '+index);
  tx.read.resolve(snapshot(data));await settle();
  if(ack){tx.ack.resolve();await settle()}
 }
 return {updates,window,advance,open,el,change,storage,events,reads,requests,transactions,writes,listeners,bindings,readTx};
}
test('installed app opens the saved account, honors one valid destination and never writes just for opening',async()=>{
 const h=await harness({search:'?build=5.3.18.22&bc-open=groceries'});
 h.change({...alice,emailVerified:false});h.change({...alice,providerData:[]});
 await h.advance();assert.equal(h.requests.length,0);
 const port=await h.open();
 assert.equal(h.requests[0].url,'./planner-6.0.1.json');
 assert.equal(h.bindings.at(-1),alice.uid);
 assert.deepEqual(port.sent,[groceries(),{type:'navigate',destination:'groceries'}]);
 await h.advance();assert.equal(h.transactions.length,0);
 const bad=await harness({search:'?bc-open=train&bc-open=groceries'});
 assert.deepEqual((await bad.open()).sent,[groceries()]);
});
test('unsynced Classic changes block loading and survive retries for that account only',async()=>{
 const old=JSON.stringify({base:groceries(),desired:groceries('Classic')});
 const h=await harness({storage:new Map([[legacy,old]])});
 h.change(alice);await h.el('load').onclick();await h.advance();
 assert.equal(h.reads.length,0);assert.equal(h.storage.get(legacy),old);
 assert.equal(h.transactions.length,0);
 const port=await h.open(groceries('Bob'),bob);
 assert.deepEqual(port.sent[0],groceries('Bob'));assert.equal(h.storage.get(legacy),old);
});
test('coalesced autosave writes only the changed section and removes recovery only after acknowledgement',async()=>{
 const h=await harness(),port=await h.open();
 port.edit(groceries('Pear'));port.edit(groceries('Pears'));
 assert.equal(h.transactions.length,0);
 assert.match(h.storage.get(key),/Pears/);
 await h.advance();
 assert.equal(h.transactions.length,1);
 await h.readTx(0,{...groceries(),healthSnapshot:{steps:300}},false);
 assert.deepEqual(h.writes,[{ref:['users',alice.uid,'planner','main'],patch:{'data.groceries':groceries('Pears').groceries,updatedAt:'server'}}]);
 assert.ok(h.storage.has(key));
 h.transactions[0].ack.resolve();await h.advance();
 assert.ok(!h.storage.has(key));
 assert.equal(h.transactions.length,1);
});
test('a second tap during commit can undo the first tap without being lost to the first acknowledgement',async()=>{
 const h=await harness(),port=await h.open();
 const checked=groceries('Oats',true);
 port.edit(checked);await h.advance();await h.readTx(0,groceries(),false);
 port.edit(groceries());await h.advance();
 assert.equal(h.transactions.length,1);
 h.transactions[0].ack.resolve();await h.advance();
 await h.readTx(1,checked);await h.advance();
 assert.deepEqual(h.writes.map(w=>w.patch['data.groceries'][0].checked),[true,false]);
 assert.equal(h.transactions.length,2);assert.ok(!h.storage.has(key));
 assert.deepEqual(port.statuses.map(row=>row.state),['busy','connected']);
});
test('a recovered draft waits for explicit review, retains unrelated cloud updates and stays scoped to its owner',async()=>{
 const first=await harness(),port=await first.open();
 port.edit(groceries('Tea'));first.events.pagehide();await first.advance();
 const next=await harness({storage:first.storage});
 const current={...groceries(),goals:{steps:8900}};
 const restored=await next.open(current);
 assert.deepEqual(restored.sent[0],{...groceries('Tea'),goals:current.goals});
 await next.advance(10000);
 assert.equal(next.transactions.length,0);assert.equal(next.el('review').hidden,false);
 next.el('review').onclick();const saving=next.el('save').onclick();
 await next.readTx(0,current);await saving;
 assert.equal(next.writes[0].patch['data.groceries'][0].name,'Tea');
 assert.deepEqual(Object.keys(next.writes[0].patch).sort(),['data.groceries','updatedAt']);
 assert.ok(!next.storage.has(key));
});
test('conflicts and protected fields fail closed without repeated background retries',async()=>{
 const h=await harness(),port=await h.open();
 port.edit({...groceries(),healthSnapshot:{steps:1234}});await h.advance();
 assert.equal(h.transactions.length,0);
 port.edit(groceries('Mine'));await h.advance();
 await h.readTx(0,groceries('Another device'));
 await h.advance(10000);
 assert.equal(h.transactions.length,1);assert.equal(h.writes.length,0);
 assert.ok(h.storage.has(key));assert.equal(h.el('review').hidden,false);
});
test('an account switch while a transaction is reading cannot submit stale edits',async()=>{
 const h=await harness(),port=await h.open();
 port.edit(groceries('Mine'));await h.advance();
 h.change(null);await h.readTx(0,groceries());
 assert.ok(port.closed&&h.listeners[0].stopped);
 const guest=await h.open(groceries('Bob'),bob);
 assert.deepEqual(guest.sent[0],groceries('Bob'));
 port.edit(groceries('Stale'));await h.advance();
 assert.equal(h.writes.length,0);assert.equal(h.transactions.length,1);
});
test('a stale or corrupted editor bundle is stopped before the first private read',async()=>{
 const h=await harness({corrupt:true});
 h.change(alice);
 for(let i=0;i<300&&!h.reads.length&&h.el('cancel').hidden===false;++i)await new Promise(resolve=>setTimeout(resolve,3));
 assert.equal(h.requests.length,1);assert.equal(h.reads.length,0);
 assert.equal(h.el('preview').hidden,true);
 assert.ok(h.el('status').textContent);assert.equal(h.transactions.length,0);
});
test('relaunching from the iPhone page cache discards stale ports and rechecks the current account',async()=>{
 const h=await harness(),port=await h.open();
 h.events.pagehide();
 assert.ok(port.closed&&h.listeners[0].stopped);
 h.change(bob);
 h.events.pageshow({persisted:true});
 port.edit(groceries('Stale Alice'));
 for(let i=0;i<300&&!h.reads[1];++i)await new Promise(resolve=>setTimeout(resolve,3));
 assert.deepEqual(h.reads[1]?.ref,['users',bob.uid,'planner','main']);
 await h.advance();assert.equal(h.writes.length,0);assert.equal(h.transactions.length,0);
});
test('the production chat sheet shares the signed-in account and refreshes only from server records',async()=>{
 const h=await harness(),port=await h.open();
 port.receive({type:'intelligence',section:'life',destination:'groceries'});
 const frame=h.el('chat-host').children.at(-1),source=frame.contentWindow,url=new URL(frame.src,origin);
 assert.equal(url.pathname,'/intelligence-6.0.1.html');
 assert.equal(url.searchParams.get('build'),build);
 assert.equal(url.searchParams.get('release'),'1');
 assert.equal(url.searchParams.get('return'),'groceries');
 assert.equal(url.searchParams.has('alpha'),false);
 assert.equal(h.window.basecampAlphaAccountMatches(source,alice.uid),true);
 assert.equal(h.window.basecampAlphaAccountMatches(source,bob.uid),false);
 source.postMessage=()=>{};
 const signal=(type,extra={})=>h.events.message({origin,source,data:{type},...extra});
 signal('basecamp:intelligence-ready');
 signal('basecamp:intelligence-saved',{source:{}});
 assert.equal(h.reads.length,1);
 signal('basecamp:intelligence-saved');
 h.reads[1].resolve(snapshot(groceries('Rice')));await settle();
 assert.equal(port.sent.at(-1).type,'refresh');
 assert.deepEqual(port.sent.at(-1).data,groceries('Rice'));
 h.el('chat-close').onclick();h.change(null);
 signal('basecamp:intelligence-saved');assert.equal(h.reads.length,2);
 assert.equal(h.window.basecampAlphaAccountMatches(source,alice.uid),false);
 assert.equal(h.transactions.length,0);
});
test('a Google sign-in callback before its popup promise resolves still loads the planner once',async()=>{
 const h=await harness();
 await h.el('login').onclick();
 for(let i=0;i<300&&!h.reads[0];++i)await new Promise(resolve=>setTimeout(resolve,3));
 assert.deepEqual(h.reads[0]?.ref,['users',alice.uid,'planner','main']);
 assert.equal(h.requests.length,1);
 assert.equal(h.transactions.length,0);
});
test('a phone interruption during a reversal preserves the latest tap after the first write reaches the server',async()=>{
 const h=await harness(),port=await h.open(),checked=groceries('Oats',true);
 port.edit(checked);await h.advance();await h.readTx(0,groceries(),false);
 assert.equal(h.writes[0].patch['data.groceries'][0].checked,true);
 port.edit(groceries());
 assert.ok(h.storage.has(key),'The pending undo must survive a screen close');
 h.events.pagehide();
 h.transactions[0].ack.resolve();await h.advance();
 const retry=await harness({storage:h.storage});
 const cloud={...checked,goals:{steps:7500}},reopened=await retry.open(cloud);
 assert.deepEqual(reopened.sent[0],{...groceries(),goals:cloud.goals});
 await retry.advance(10000);
 assert.equal(retry.transactions.length,0);
 assert.equal(retry.el('review').hidden,false);
 retry.el('review').onclick();const saving=retry.el('save').onclick();
 await retry.readTx(0,cloud);await saving;
 assert.deepEqual(retry.writes[0].patch,{'data.groceries':groceries().groceries,updatedAt:'server'});
 assert.ok(!h.storage.has(key));
});
test('closing a clean tab cannot remove unsaved changes in a separate window',async()=>{
 const first=await harness(),port=await first.open();
 const second=await harness({storage:first.storage});await second.open();
 port.edit(groceries('Keep me'));
 const pending=first.storage.get(key);
 assert.match(pending,/Keep me/);
 second.el('close').onclick();
 assert.equal(first.storage.get(key),pending);
});
test('a pending edit while offline waits for a verified server snapshot before resuming',async()=>{
 const h=await harness(),port=await h.open();
 h.listeners[0].next({...snapshot(groceries('Stale')),metadata:{fromCache:true,hasPendingWrites:false}});
 port.edit(groceries('Fresh'));await h.advance(10000);
 assert.equal(h.transactions.length,0);
 assert.match(h.storage.get(key),/Fresh/);
 h.events.online();
 const current={...groceries(),healthSnapshot:{steps:5200}};
 h.reads[1].resolve(snapshot(current));await settle();
 const refresh=port.sent.at(-1);
 assert.deepEqual(refresh.data,{...groceries('Fresh'),healthSnapshot:current.healthSnapshot});
 port.receive({type:'applied',id:refresh.id});
 await h.advance();await h.readTx(0,current);
 assert.deepEqual(h.writes[0].patch,{'data.groceries':groceries('Fresh').groceries,updatedAt:'server'});
 assert.ok(!h.storage.has(key));
});
test('release, account and beta welcome switches recheck the live editor and fail safely on timeout or a late edit',{timeout:5000},async()=>{
 const h=await harness(),port=await h.open();
 port.receive({type:'sync'});assert.ok(h.el('activity-dialog').open);
 const guard=ok=>port.receive({type:'can-leave',id:port.sent.findLast(m=>m.type==='guard').id,ok});
 const allowed=h.updates.canUpdate();
 assert.equal(port.sent.at(-1).type,'guard');
 guard(true);assert.equal(await allowed,true);
 const timer=h.updates.canUpdate();guard(false);assert.notEqual(await timer,true);
 const expired=h.updates.canUpdate();await h.advance(2500);assert.notEqual(await expired,true);
 const raced=h.updates.canUpdate();port.edit(groceries('Juice'));guard(true);
 assert.notEqual(await raced,true);
 assert.notEqual(await h.updates.canUpdate(),true);
});
test('a lost acknowledgement while reversing a tap preserves recovery against either possible server outcome',async()=>{
 const h=await harness(),port=await h.open(),checked=groceries('Oats',true);
 port.edit(checked);await h.advance();await h.readTx(0,groceries(),false);
 port.edit(groceries());
 const pending=h.storage.get(key);
 assert.ok(pending);
 h.transactions[0].ack.reject(Object.assign(Error('Connection lost'),{code:'unavailable'}));
 await h.advance(10000);
 assert.equal(h.transactions.length,1);
 assert.equal(h.storage.get(key),pending);
 h.el('close').onclick();assert.equal(h.storage.get(key),pending);
 for(const server of [checked,groceries()]){
  const retry=await harness({storage:new Map(h.storage)}),reopened=await retry.open(server);
  assert.deepEqual(reopened.sent[0],groceries());
  await retry.advance(10000);assert.equal(retry.transactions.length,0);
  assert.equal(retry.el('review').hidden,!server.groceries[0].checked);
 }
});
