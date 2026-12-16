const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const read=name=>readFileSync(path.join(__dirname,'..',name),'utf8');
globalThis.crypto ||= require('node:crypto').webcrypto;
const helpers=import('../alpha-sandbox.js');
const sync=import('../alpha-sync.js');
const alpha=read('alpha.html');
const controller=read('alpha-connected.js');
const snapshot=(data={menu:{},groceries:[]},metadata={fromCache:false,hasPendingWrites:false})=>({data:()=>({data}),metadata,exists:()=>true});
test('only verified, structurally sound copies enter the frame', async()=>{
 const {confirmedCopy}=await helpers;
 const item={name:'A </script> $&',id:'a'};
 const original={menu:{},groceries:[item]};
 const copy=confirmedCopy(snapshot(original));
 assert.deepEqual(copy,original);
 copy.groceries[0].name='renamed';
 assert.notEqual(item.name,'renamed');
 for(const sample of [snapshot(undefined,{fromCache:true}),snapshot(undefined,{fromCache:false,hasPendingWrites:true}),snapshot({},{}),{...snapshot(),exists:()=>false},snapshot({menu:null,groceries:[]}),snapshot({menu:{},groceries:[{}]}),snapshot({...original,goals:[]}),snapshot({...original,extra:JSON.parse('{"__proto__":{}}')})]){
  assert.throws(()=>confirmedCopy(sample));
 }
});
test('only the pinned Alpha renders, with no sample seeding, cloud paths or exports',async()=>{
 const {extractSnapshot,sandboxPage,FRAME_PERMISSIONS}=await helpers;
 const text=await extractSnapshot(alpha);
 await assert.rejects(extractSnapshot(alpha.replace('<script>const snapshot="','<script>const snapshot=" ')));
 await assert.rejects(extractSnapshot(''));
 assert.throws(()=>sandboxPage(text,'*'));
 assert.doesNotMatch(FRAME_PERMISSIONS,/same-origin|popups|downloads|top-navigation/);
 const frame=sandboxPage(text,'https://example.test');
 assert.match(frame,/connect-src 'none'/);
 assert.match(frame,/window.parent.postMessage\('basecamp:preview-port',"https:\/\/example.test",\[channel.port2\]\)/);
 assert.match(frame,/let state=\{\.\.\.defaultState\(\),\.\.\.window.takePreviewCopy\(\)\}/);
 assert.doesNotMatch(frame,/\.cloudSave|setDoc|onSnapshot|\bfetch\(|seedDemo|a7[34]Seed|\.localStorage|\.sessionStorage|\bdailyTemplate\b|navigator.clipboard|type="file"|importWorkoutFile|importNutritionFile|togglePasteWorkout|toggleNutritionPaste|allowWorkoutAutoImport|b53162CopyPrep|\.openIntegrationStatus|<script[^>]+src=/);
 for(const [,body] of frame.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g))new vm.Script(body);
 assert.doesNotMatch(controller,/setDoc\(|updateDoc|deleteDoc|cloudSave/);
 assert.match(controller,/production\s*\?\s*window\.localStorage\s*:\s*window\.sessionStorage/);
 assert.match(controller,/await syncPlanner\(/);
 assert.match(controller,/browserSessionPersistence/);
 assert.match(controller,/initializeApp\(CONFIG,'basecamp-planner-preview-11'\)/);
});

// Exercise the deployed controller and the real codec/merge logic. Only DOM,
// session storage, auth callbacks and the SDK's network boundary are replaced.
const blank=()=>({menu:{},groceries:[]});
const example=name=>({...blank(),groceries:[{id:'row1',name,checked:false}]});
function deferred(){
 let resolve,reject;
 const promise=new Promise((yes,no)=>{resolve=yes;reject=no});
 return {promise,resolve,reject};
}
async function harness({storage=new Map(),blocked=false}={}){
 const frames=[],reads=[],transactions=[],writes=[],listeners=[],bindings=[],events={},elements={},prompts=[];
 const user={uid:'u1',email:'alice@example.test',emailVerified:true,providerData:[{providerId:'google.com'}]};
 const auth={currentUser:null},db={},timestamp='server-time';
 function node(id){
  return {id,textContent:'',open:false,children:[],classList:{toggle(){}},events:{},style:{setProperty(){}},
   addEventListener(type,fn){this.events[type]=fn},
   toggleAttribute(key,value){this[key]=value},
   setAttribute(key,value){this[key]=value},
   focus(){},scrollIntoView(){},remove(){this.removed=true},
   appendChild(child){this.children.push(child);if(id==='preview')frames.push(child)},
   replaceChildren(){this.children=[]},
   showModal(){this.open=true},close(){this.open=false},
   cancel(){
    let blocked=false;
    this.events.cancel({preventDefault(){blocked=true}});
    if(!blocked)this.close();
   }
  };
 }
 const byId=id=>elements[id]??=node(id);
 const document={body:byId('body'),getElementById:byId,createElement:tag=>({...node(tag),...(tag==='iframe'?{contentWindow:{}}:{})})};
 const window={addEventListener:(key,callback)=>{events[key]=callback},BasecampAccess:{bind:uid=>bindings.push(uid)},
  sessionStorage:{
   getItem:key=>storage.get(key)??null,
   setItem(key,value){if(blocked)throw Error('Quota exceeded');storage.set(key,value)},
   removeItem:key=>storage.delete(key)
  }
 };
 const source=controller.replace(/^import .*$/gm,'').replace(/^initialize\(\);$/m,'return start;');
 const modules={...await helpers,...await sync,...await import('../alpha-sheet.js'),...await import('../alpha-merge.js')};
 const start=new Function('window','document','location','fetch','confirm','modules','setTimeout',
  'const {'+Object.keys(modules).join(',')+'}=modules;\n'+source
 )(window,document,{origin:'https://example.test'},async (url,opts)=>{
  assert.equal(url,'./alpha.html?build=11.4');
  assert.equal(opts.credentials,'omit');
  assert.equal(opts.cache,'no-store');
  return {ok:true,text:async()=>alpha}
 },message=>{prompts.push(message);return h.allowDiscard},modules,(fn,ms)=>setTimeout(fn,ms).unref());
 let notify;
 function change(value){auth.currentUser=value;notify(value)}
 start({},auth,{
  onAuthStateChanged(_auth,fn){notify=fn;change(null)},
  signOut:async()=>change(null),
  GoogleAuthProvider:class{setCustomParameters(){}},
  signInWithPopup:async()=>change(user)
 },{
  getFirestore:()=>db,doc:(_, ...segments)=>segments,
  getDocFromServer:segments=>{
   const request={segments,...deferred()};reads.push(request);return request.promise;
  },
  onSnapshot(ref,options,next,error){
   const l={ref,options,next,error};listeners.push(l);return ()=>{l.stopped=true};
  },
  serverTimestamp:()=>timestamp,
  runTransaction(database,fn){
   assert.equal(database,db);
   const read=deferred();
   transactions.push(read);
   return fn({
    get(ref){read.ref=ref;return read.promise},
    update(ref,patch){writes.push({ref,patch:structuredClone(patch)})}
   });
  }
 });
 function handshake(frame,overrides={}){
  const port={sent:[],postMessage(data){this.sent.push(structuredClone(data))},close(){this.closed=true},
   receive(type,data){this.onmessage({data:{type,data:structuredClone(data)}})},
   ready(){this.receive('ready',this.sent[0])},
   edit(data){this.receive('edit',data)}};
  events.message({data:'basecamp:preview-port',source:frame.contentWindow,origin:'null',ports:[port],...overrides});
  return port;
 }
 const waitRead=async index=>{
  for(let i=0;i<450&&!reads[index];i++)await new Promise(resolve=>setTimeout(resolve,5));
  assert.ok(reads[index],'a read was expected');
  return reads[index];
 };
 async function open(data=blank(),button='load'){
  const index=reads.length;
  const task=byId(button).onclick();
  const req=await waitRead(index);req.resolve(snapshot(data));await task;
  const frame=frames.at(-1);assert.ok(frame&&!frame.removed);
  const port=handshake(frame);port.ready();
  assert.equal(byId('preview').hidden,false);
  return port;
 }
 function leaving(){
  let prevented=false;
  events.beforeunload({preventDefault(){prevented=true}});
  return prevented;
 }
 const h={window,events,byId,frames,handshake,bindings,change,user,reads,waitRead,transactions,writes,listeners,prompts,storage,open,leaving,allowDiscard:false};
 return h;
}
test('explicit load, correct account, single delivery, no writes on open or disposal',async()=>{
 const h=await harness(),el=h.byId;
 await el('login').onclick();
 assert.equal(h.reads.length,0);
 assert.equal(h.bindings.at(-1),h.user.uid);
 const request=el('load').onclick();
 await el('load').onclick();
 const read=await h.waitRead(0);
 assert.deepEqual(read.segments,['users','u1','planner','main']);
 const data=example('Private example </script>');
 read.resolve(snapshot(data));await request;
 assert.equal(h.reads.length,1);
 const [frame]=h.frames;
 assert.equal(frame.srcdoc.includes('Private example'),false);
 assert.equal(h.handshake(frame,{source:{}}).sent.length,0);
 assert.equal(h.handshake(frame,{origin:'https://example.test'}).sent.length,0);
 const port=h.handshake(frame);
 assert.deepEqual(port.sent,[data]);
 assert.equal(h.handshake(frame).sent.length,0);
 assert.equal(el('preview').hidden,true);
 port.ready();
 assert.equal(el('preview').hidden,false);
 port.edit(data);
 assert.equal(h.leaving(),false);
 assert.equal(el('review').hidden,true);
 assert.equal(h.storage.size,0);
 assert.deepEqual(h.listeners[0].ref,read.segments);
 el('close').onclick();
 assert.ok(port.closed&&frame.removed&&el('preview').hidden&&h.listeners[0].stopped);
 assert.equal(h.handshake(frame).sent.length,0);
 port.ready();port.edit(example('Stale'));
 assert.equal(el('preview').hidden,true);
 await el('logout').onclick();
 assert.equal(h.bindings.at(-1),undefined);
 assert.equal(h.transactions.length,0);
});
test('cancellation, account changes, stale responses and pending or cached snapshots cannot open the planner',async()=>{
 const h=await harness(),el=h.byId;
 h.change({...h.user,emailVerified:false});await el('load').onclick();
 h.change({...h.user,providerData:[]});await el('load').onclick();
 assert.equal(h.reads.length,0);
 h.change(h.user);
 const first=el('load').onclick();
 const response=await h.waitRead(0);el('cancel').onclick();
 const second=el('load').onclick();
 const r2=await h.waitRead(1);
 response.resolve(snapshot());await first;
 assert.equal(h.frames.length,0);
 h.change({...h.user,uid:'u2'});
 r2.resolve(snapshot());await second;
 assert.equal(h.frames.length,0);
 for(const meta of [{fromCache:true,hasPendingWrites:false},{fromCache:false,hasPendingWrites:true}]){
  const i=h.reads.length,task=el('load').onclick(),read=await h.waitRead(i);
  assert.equal(read.segments[1],'u2');
  read.resolve(snapshot(undefined,meta));await task;
  assert.equal(h.frames.length,0);assert.match(el('status').textContent,/verify/);
 }
 const port=await h.open();
 const reads=h.reads.length;
 h.events.pagehide();
 assert.ok(port.closed&&h.frames[0].removed&&el('preview').hidden);
 h.events.pageshow({persisted:true});
 assert.equal(h.reads.length,reads);
 assert.equal(el('preview').hidden,true);
});
test('review, Back and Escape never write. One explicit save sends only the reviewed section',async()=>{
 const h=await harness(),el=h.byId,dialog=el('changes');
 h.change(h.user);
 const port=await h.open();
 port.edit(example('Apples'));
 assert.ok(h.leaving()&&!el('review').hidden);
 assert.equal(h.storage.size,1);
 await el('save').onclick();
 el('review').onclick();
 assert.ok(dialog.open);
 assert.equal(el('review-account').textContent,h.user.email);
 assert.equal(el('change-list').children[0].textContent,'Groceries');
 assert.match(el('change-list').children[0].children[0].textContent,/1 added/);
 el('back-edit').onclick();assert.equal(dialog.open,false);
 await el('save').onclick();
 el('review').onclick();dialog.cancel();assert.equal(dialog.open,false);
 el('review').onclick();port.edit(example('Pears'));assert.equal(dialog.open,false);
 await el('save').onclick();
 assert.equal(h.transactions.length,0);
 el('review').onclick();
 const saving=el('save').onclick();
 await el('save').onclick();
 el('close').onclick();el('back-edit').onclick();dialog.cancel();
 assert.ok(dialog.open&&el('save').disabled&&el('close').disabled&&!port.closed);
 assert.equal(h.transactions.length,1);
 assert.equal(h.writes.length,0);
 h.transactions[0].resolve(snapshot());await saving;
 assert.deepEqual(h.writes,[{ref:['users','u1','planner','main'],patch:{'data.groceries':example('Pears').groceries,updatedAt:'server-time'}}]);
 assert.ok(!dialog.open&&el('review').hidden&&!h.leaving());
 assert.equal(h.storage.size,0);
 assert.match(el('sync-state').textContent,/Saved/);
});
test('dirty close and reload require discard. A page refresh offers same-tab recovery without writing',async()=>{
 const h=await harness(),el=h.byId;
 h.change(h.user);const port=await h.open();
 port.edit(example('Oats'));
 el('refresh').onclick();el('close').onclick();
 assert.equal(h.prompts.length,2);
 assert.equal(h.reads.length,1);
 assert.ok(!port.closed&&h.leaving());
 h.events.pagehide();
 assert.equal(h.storage.size,1);
 const next=await harness({storage:h.storage});
 next.change(next.user);
 assert.equal(next.byId('load').textContent,'Resume draft');
 const restored=await next.open({...blank(),preferences:{theme:'forest'}});
 assert.deepEqual(restored.sent[0],{...example('Oats'),preferences:{theme:'forest'}});
 assert.ok(next.leaving()&&!next.byId('review').hidden);
 assert.equal(next.transactions.length,0);
 next.allowDiscard=true;
 const clean=await next.open(blank(),'refresh');
 assert.ok(restored.closed&&!next.leaving());
 assert.deepEqual(clean.sent[0],blank());
 assert.equal(next.storage.size,0);
});
test('cloud edits wait for the editor, independent changes survive later saves',async()=>{
 const h=await harness(),el=h.byId;
 h.change(h.user);
 const port=await h.open(),listener=h.listeners[0];
 const cloud={...blank(),preferences:{theme:'ocean'}};
 listener.next(snapshot(cloud,{hasPendingWrites:true,fromCache:false}));
 assert.doesNotMatch(el('sync-state').textContent,/Updates/);
 listener.next(snapshot(cloud));
 assert.equal(port.sent.at(-1).type,'refresh');
 assert.deepEqual(port.sent.at(-1).data,cloud);
 const receive=(type,id)=>port.onmessage({data:{type,id}});
 // A change typed between a server event and the matching render must win.
 port.edit(example('Tea'));receive('deferred',port.sent.at(-1).id);
 el('review').onclick();
 assert.match(el('review-info').textContent,/changed elsewhere/);
 const save=el('save').onclick();h.transactions[0].resolve(snapshot(cloud));await save;
 assert.equal(port.sent.at(-1).type,'refresh');
 assert.equal(port.sent.at(-1).revision,1);
 receive('applied',port.sent.at(-1).id);
 assert.equal(el('review').hidden,true);
 assert.deepEqual(Object.keys(h.writes[0].patch).sort(),['data.groceries','updatedAt']);
 port.edit({...cloud,...example('Juice')});el('review').onclick();
 const again=el('save').onclick();h.transactions[1].resolve(snapshot({...cloud,...example('Tea')}));await again;
 assert.deepEqual(Object.keys(h.writes[1].patch).sort(),['data.groceries','updatedAt']);
 assert.equal(h.writes[1].patch['data.groceries'][0].name,'Juice');
});
test('conflict, failed transaction and denied storage keep the user in control of edits',async()=>{
 const h=await harness(),el=h.byId;
 h.change(h.user);const port=await h.open(example('Carrots'));
 port.edit(example('Lettuce'));el('review').onclick();
 const saving=el('save').onclick();h.transactions[0].resolve(snapshot(example('Celery')));await saving;
 assert.ok(h.leaving()&&el('changes').open&&!el('save').disabled);
 assert.match(el('problem').textContent,/same records/);
 assert.equal(h.storage.size,1);
 const retry=el('save').onclick();
 h.transactions[1].reject(Object.assign(Error('private details'),{code:'permission-denied'}));await retry;
 assert.ok(h.leaving()&&el('changes').open&&!port.closed);
 assert.match(el('problem').textContent,/refused/);
 assert.doesNotMatch(el('problem').textContent,/private details/);
 assert.equal(h.writes.length,0);
 const alt=await harness({blocked:true});alt.change(alt.user);
 (await alt.open()).edit(example('Juice'));
 assert.match(alt.byId('sync-state').textContent,/Keep tab open/);
 assert.ok(alt.leaving()&&!alt.byId('review').hidden);
});
test('revoking the account or changing an edit during the transaction invalidates approval',async()=>{
 const h=await harness(),el=h.byId;
 h.change(h.user);
 const port=await h.open();
 port.edit(example('Oats'));el('review').onclick();
 const pending=el('save').onclick();
 port.edit(example('Milk'));h.transactions[0].resolve(snapshot());await pending;
 assert.ok(!el('changes').open&&h.leaving());
 assert.equal(h.writes.length,0);
 el('review').onclick();
 const second=el('save').onclick();
 h.change({...h.user,uid:'u2',email:'bob@example.test'});
 h.transactions[1].resolve(snapshot());await second;
 assert.ok(el('preview').hidden&&port.closed&&h.listeners[0].stopped&&!el('changes').open);
 assert.equal(h.storage.size,0);
 port.edit(example('Stale'));
 h.listeners[0].next(snapshot(example('Stale')));
 const guest=await h.open();
 assert.deepEqual(guest.sent[0],blank());
 assert.equal(h.writes.length,0);
});
test('initial render discrepancies, protected changes and failed ports cannot authorize a write',async()=>{
 const h=await harness(),el=h.byId;
 h.change(h.user);
 const task=el('load').onclick(),read=await h.waitRead(0);
 read.resolve(snapshot());await task;
 const bad=h.handshake(h.frames[0]);
 bad.receive('ready',example('Unexpected'));
 assert.ok(bad.closed&&el('preview').hidden);
 const port=await h.open();
 port.edit({...blank(),healthSnapshot:{steps:5000}});
 assert.ok(el('review').hidden&&h.leaving());
 el('review').onclick();await el('save').onclick();
 assert.equal(h.transactions.length,0);
 port.edit(example('Apples'));el('review').onclick();
 port.onmessageerror();
 assert.ok(h.frames.at(-1).inert&&!el('changes').open&&el('review').hidden);
 assert.equal(h.storage.size,1);
 await el('save').onclick();
 assert.equal(h.transactions.length,0);
});
test('a new health reading and workout merge into a grocery draft without writing them back',async()=>{
 const h=await harness(),el=h.byId;h.change(h.user);
 const port=await h.open(),listener=h.listeners[0];
 const delivered={...blank(),healthSnapshot:{series:{steps:[{date:'2026-12-16',value:4260}]}},
  workoutLogs:{'2026-12-16':{title:'Delivery',exercises:[],sourceSha:'a1',importSource:'chatgpt'}}};
 port.edit(example('Pears'));listener.next(snapshot(delivered));
 const req=port.sent.at(-1);
 assert.deepEqual(req,{type:'refresh',id:1,revision:1,data:{...delivered,...example('Pears')}});
 port.onmessage({data:{type:'applied',id:1}});
 assert.equal(h.transactions.length,0);
 el('review').onclick();assert.equal(el('change-list').children.length,1);
 assert.equal(el('change-list').children[0].textContent,'Groceries');
 const take=el('save').onclick();h.transactions[0].resolve(snapshot(delivered));await take;
 assert.deepEqual(Object.keys(h.writes[0].patch),['data.groceries','updatedAt']);
});
test('deferral, stale replies, later events and colliding records cannot erase a local draft',async()=>{
 const h=await harness(),el=h.byId;h.change(h.user);
 const port=await h.open(example('Tea')),listener=h.listeners[0];
 const act=(type,id)=>port.onmessage({data:{type,id}});
 listener.next(snapshot({...example('Tea'),goals:{steps:5000}}));
 listener.next(snapshot({...example('Tea'),goals:{steps:6000}}));
 assert.equal(port.sent.length,2);
 act('deferred',1);act('idle');assert.equal(port.sent.at(-1).data.goals.steps,6000);
 act('applied',1);act('applied',2);assert.equal(h.leaving(),false);
 port.edit({...example('Coffee'),goals:{steps:6000}});
 listener.next(snapshot({...example('Water'),goals:{steps:6000}}));
 assert.equal(port.sent.length,3);
 el('review').onclick();assert.match(el('problem').textContent,/same records/);
 assert.equal(h.storage.size,1);assert.equal(h.transactions.length,0);
});
test('an Intelligence receipt refreshes from Firestore only, same account, no write or navigation replay',async()=>{
 const h=await harness(),el=h.byId;h.change(h.user);
 const port=await h.open();
 port.onmessage({data:{type:'intelligence',section:'life',destination:'tasks'}});
 const chat=el('chat-host').children.at(-1),source=chat.contentWindow;
 source.postMessage=()=>{};
 assert.equal(h.window.basecampAlphaAccountMatches(source,'u1'),true);
 assert.equal(h.window.basecampAlphaAccountMatches(source,'u2'),false);
 const signal=(type,extra={})=>h.events.message({origin:'https://example.test',source,data:{type},...extra});
 signal('basecamp:intelligence-ready');
 signal('basecamp:intelligence-saved',{origin:'null'});
 signal('basecamp:intelligence-saved',{source:{}});
 signal('basecamp:intelligence-saved',{data:{type:'basecamp:intelligence-saved',data:example('Forged')}});
 assert.equal(h.reads.length,1);
 el('chat-close').onclick();
 signal('basecamp:intelligence-saved');
 assert.equal(h.reads.length,2);
 const saved=example('Confirmed');
 h.reads[1].resolve(snapshot(saved));
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(port.sent.at(-1).type,'refresh');assert.deepEqual(port.sent.at(-1).data,saved);
 port.onmessage({data:{type:'applied',id:port.sent.at(-1).id}});
 assert.equal(h.transactions.length,0);assert.equal(h.storage.size,0);
 h.change({...h.user,uid:'u2'});
 signal('basecamp:intelligence-saved');assert.equal(h.reads.length,2);
 assert.equal(h.window.basecampAlphaAccountMatches(source,'u1'),false);
});
test('sync details reflect only the signed-in account’s latest receipts and flag a workout on a rest day',async()=>{
 const h=await harness(),el=h.byId;h.change(h.user);
 const date='2026-12-16',at='2026-12-16T19:00:00.000Z';
 const imported={...blank(),workoutImportReceipts:{[date]:{appliedAt:at},'2026-01-10':{appliedAt:'2026-01-09T12:00:00.000Z'}},
  workoutLogs:{[date]:{importSource:'chatgpt',title:'Routine',exercises:[],sets:{}}},
  trainingRestDays:{[date]:{planned:true}},healthSnapshot:{exportedAt:at}};
 await h.open(imported);
 el('sync-details').onclick();
 assert.equal(el('activity-dialog').open,true);
 assert.ok(el('activity-workout').textContent.startsWith(el('activity-health').textContent+' · For '));
 assert.match(el('activity-health').textContent,/2026/);
 assert.equal(el('activity-warning').hidden,false);
 assert.match(el('activity-warning').textContent,/rest day/);
 h.listeners[0].next(snapshot(blank()));
 assert.equal(el('activity-warning').hidden,true);
 assert.match(el('activity-health').textContent,/No dated/);
 assert.match(el('activity-workout').textContent,/No import/);
 el('activity-done').onclick();
 assert.equal(el('activity-dialog').open,false);
 el('sync-details').onclick();h.change(null);
 assert.equal(el('activity-dialog').open,false);
 assert.equal(el('activity-workout').textContent,'');
 assert.equal(el('activity-health').textContent,'');
 assert.equal(h.transactions.length,0);
});
