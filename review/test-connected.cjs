const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const read=name=>readFileSync(path.join(__dirname,'..',name),'utf8');
globalThis.crypto ||= require('node:crypto').webcrypto;
const helperCode=read('alpha-sandbox.js');
const helpers=import('data:text/javascript;base64,'+Buffer.from(helperCode).toString('base64'));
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
 assert.doesNotMatch(controller,/\.setDoc|setDoc\(|updateDoc|deleteDoc|runTransaction|onSnapshot|localStorage|cloudSave|signInWithRedirect/);
 assert.match(controller,/browserSessionPersistence/);
 assert.match(controller,/initializeApp\(CONFIG,'basecamp-planner-preview-11'\)/);
});
async function harness(){
 const ports=[],frames=[],reads=[],events={},elements={},bindings=[];
 const user={uid:'u1',email:'alice@example.test',emailVerified:true,providerData:[{providerId:'google.com'}]};
 const auth={currentUser:null};
 const byId=id=>elements[id]??={id,textContent:'',classList:{toggle(){}},focus(){},appendChild(node){frames.push(node)}};
 const document={body:byId('body'),getElementById:byId,createElement:()=>({
  contentWindow:{},setAttribute(key,value){this[key]=value},remove(){this.removed=true},focus(){}
 })};
 const window={addEventListener:(key,callback)=>{events[key]=callback},BasecampAccess:{bind:uid=>bindings.push(uid)}};
 const source=controller.replace(/^import .*$/m,'').replace(/^initialize\(\);$/m,'return start;');
 const start=new Function('window','document','location','fetch','confirm','helpers',
  'const {extractSnapshot,sandboxPage,confirmedCopy,FRAME_PERMISSIONS}=helpers;\n'+source
 )(window,document,{origin:'https://example.test'},async url=>{
  assert.equal(url,'./alpha.html?build=11.1.1');return {ok:true,text:async()=>alpha}
 },()=>true,await helpers);
 let notify;
 function change(value){auth.currentUser=value;notify(value)}
 start({},auth,{
  onAuthStateChanged(_auth,fn){notify=fn;change(null)},
  signOut:async()=>change(null),
  GoogleAuthProvider:class{setCustomParameters(){}},
  signInWithPopup:async()=>change(user)
 },{
  getFirestore:()=>({}),doc:(_, ...segments)=>segments,
  getDocFromServer:segments=>new Promise(resolve=>reads.push({segments,resolve}))
 });
 function handshake(frame,overrides={}){
  const port={sent:[],postMessage(data){this.sent.push(data)},close(){this.closed=true}};
  ports.push(port);
  events.message({data:'basecamp:preview-port',source:frame.contentWindow,origin:'null',ports:[port],...overrides});
  return port;
 }
 const waitRead=async index=>{
  for(let i=0;i<500&&!reads[index];i++)await new Promise(resolve=>setTimeout(resolve,5));
  assert.ok(reads[index],'a read was expected');
  return reads[index];
 };
 return {events,byId,frames,handshake,bindings,change,user,reads,waitRead};
}
test('explicit load, correct account and frame, single delivery and disposal',async()=>{
 const h=await harness(),el=h.byId;
 await el('login').onclick();
 assert.equal(h.reads.length,0);
 assert.equal(h.bindings.at(-1),h.user.uid);
 const request=el('load').onclick();
 await el('load').onclick();
 const read=await h.waitRead(0);
 assert.deepEqual(read.segments,['users','u1','planner','main']);
 const data={menu:{},groceries:[{id:'row1',name:'Private example </script>'}]};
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
 port.onmessage({data:'ready'});
 assert.equal(el('preview').hidden,false);
 el('close').onclick();
 assert.ok(port.closed&&frame.removed&&el('preview').hidden);
 assert.equal(h.handshake(frame).sent.length,0);
 port.onmessage({data:'ready'});
 assert.equal(el('preview').hidden,true);
 await el('logout').onclick();
 assert.equal(h.bindings.at(-1),undefined);
});
test('cancellation, account change, stale responses and cached data cannot reopen planner',async()=>{
 const h=await harness(),el=h.byId;
 h.change({...h.user,emailVerified:false});
 await el('load').onclick();
 assert.equal(h.reads.length,0);
 h.change(h.user);
 const first=el('load').onclick();
 const response=await h.waitRead(0);
 el('cancel').onclick();
 const second=el('load').onclick();
 const r2=await h.waitRead(1);
 response.resolve(snapshot());await first;
 assert.equal(h.frames.length,0);
 h.change({...h.user,uid:'u2'});
 r2.resolve(snapshot());await second;
 assert.equal(h.frames.length,0);
 const third=el('load').onclick();
 const r3=await h.waitRead(2);
 assert.equal(r3.segments[1],'u2');
 r3.resolve(snapshot(undefined,{fromCache:true,hasPendingWrites:false}));await third;
 assert.equal(h.frames.length,0);
 assert.match(el('status').textContent,/verify/);
 const fourth=el('load').onclick();
 const r4=await h.waitRead(3);
 r4.resolve(snapshot());await fourth;
 const [frame]=h.frames;
 const port=h.handshake(frame);port.onmessage({data:'ready'});
 h.events.pagehide();
 assert.ok(port.closed&&frame.removed&&el('preview').hidden);
 h.events.pageshow({persisted:true});
 assert.equal(h.reads.length,4);
 assert.equal(el('preview').hidden,true);
});
