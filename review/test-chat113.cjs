'use strict';
// Exercise the actual Intelligence client with the existing offline DOM and
// Functions fixtures. No Google account, planner data or live service is used.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const html=read('intelligence-actions.html');
const code=html.split('<script type="module">')[1].split('</script>')[0].replace(/^import .*;$/gm,'');
const library=read('test-intelligence-actions-ui.cjs');
const fixture=library.slice(library.indexOf('class El{'),library.indexOf(' let returnBack=0;')).replace('(async()=>{','');
const order=['fitness','nutrition','activity','life','goals'];
const makeFixture=new Function('assert','html','order',fixture+'\nreturn {els,doc,mock,requests,localStore,nav,fail:code=>{actionFailure=code}};');
const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;
const origin='https://example.test',folder=origin+'/Basecamp/',page=folder+'alpha-connected.html?build=11.4';
const query='?from=nutrition&source=planner&return=groceries&embed=1&build=11.4&alpha=1';
const saved={type:'basecamp:intelligence-saved'},ready={type:'basecamp:intelligence-ready'};
async function harness({parent=page,search=query,account='alice',expected='alice',unavailable=false,noBridge=false}={}){
 const {els,doc,mock,requests,localStore,nav,fail}=makeFixture(assert,html,order);
 const events={},posted=[],apps=[],sessions=[],legacy=[],bindings=[],accessReads=[],steps=[];
 const auth={currentUser:account?{uid:account}:null};
 let authChange;
 const owner={uid:expected};
 const win={
  location:{origin,href:folder+'intelligence-actions.html'+search,search},
  addEventListener:(k,fn)=>events[k]=fn,
  BasecampAccess:{bind:uid=>bindings.push(uid),read:uid=>{accessReads.push(uid);return {enabled:true,scopes:['fitness']}}}
 };
 win.parent=parent?{
  location:{href:parent},
  postMessage:(data,target)=>{assert.equal(target,origin);posted.push(data)},
  basecampAlphaAccountMatches:noBridge?undefined:(frame,uid)=>frame===win&&uid===owner.uid
 }:win;
 doc.querySelector=()=>null;
 const sdk={
  window:win,document:doc,navigator:nav,localStorage:localStore,
  initializeApp:(_config,name)=>{apps.push(name);return {name}},
  initializeAuth:(app,config)=>{sessions.push(config);if(unavailable)throw Error('Storage unavailable');return auth},
  getAuth:()=>{legacy.push('getAuth');return auth},
  signInWithPopup:()=>legacy.push('popup'),signInWithRedirect:()=>legacy.push('redirect'),
  getRedirectResult:async()=>legacy.push('redirectResult'),signOut:async()=>legacy.push('signOut'),
  setPersistence:async()=>legacy.push('setPersistence'),browserSessionPersistence:'session',
  browserPopupRedirectResolver:'popup',GoogleAuthProvider:class{},
  onAuthStateChanged:(a,fn)=>{authChange=fn;fn(a.currentUser)},
  getFunctions:app=>app,
  httpsCallable:(f,n,o)=>{const service=mock(f,n,o);return async payload=>{
   const reply=await service(payload);if(steps.length)steps.shift()(reply);return reply;
  }}
 };
 const client=await new AsyncFunction(...Object.keys(sdk),code+'\nreturn {ask,alphaSessionHint};')(...Object.values(sdk));
 return {els,events,posted,requests,apps,sessions,legacy,bindings,accessReads,steps,owner,fail,win,client,
  click:id=>els[id].handlers.click(),change:uid=>{auth.currentUser=uid?{uid}:null;authChange(auth.currentUser)}};
}
test('only the connected sibling and exact planner route can open the shared session',async()=>{
 for(const bad of [
  {parent:null},{parent:folder+'index.html'},{parent:folder+'sub/alpha-connected.html'},
  {parent:'https://other.example/Basecamp/alpha-connected.html'},{noBridge:true},
  {search:query+'&from=life'},{search:query+'&also=notes'},{search:query.replace('alpha=1','alpha=0')},
  {search:query.replace('&alpha=1','')},{search:query.replace('11.4','11.1')},
  {search:query.replace('groceries','train')},{search:query.replace('nutrition','constructor')}
 ]){
  const h=await harness(bad);
  assert.deepEqual(h.apps,[]);assert.deepEqual(h.legacy,[]);
  assert.equal(h.els.question.disabled,true);assert.equal(h.els['sign-in'].hidden,true);
  assert.deepEqual(h.requests,[]);assert.deepEqual(h.posted,[]);
 }
 const regular=await harness({parent:null,search:'?from=fitness'});
 assert.deepEqual(regular.apps,['basecamp-intelligence-alpha']);
 assert.deepEqual(regular.legacy,['getAuth','setPersistence','redirectResult']);
 assert.deepEqual(regular.sessions,[]);assert.deepEqual(regular.posted,[]);
 const live=await harness({parent:folder+'index.html',search:query.replace('&alpha=1','').replace('11.4','11.1')});
 assert.deepEqual(live.apps,regular.apps);assert.deepEqual(live.posted,[ready]);
 await live.client.ask('Add eggs to my grocery list');await live.click('action-confirm');assert.deepEqual(live.posted,[ready]);
});
test('connected mode shares only session auth and retains the current account’s permissions',async()=>{
 const h=await harness();
 assert.deepEqual(h.apps,['basecamp-planner-preview-11']);
 assert.deepEqual(h.sessions,[{persistence:'session',popupRedirectResolver:'popup'}]);
 assert.deepEqual(h.bindings,['alice']);assert.deepEqual(h.requests,[]);
 assert.ok(h.els['sign-in'].hidden&&h.els['sign-out'].hidden&&!h.els.question.disabled);
 await h.click('sign-in');await h.click('sign-out');assert.deepEqual(h.legacy,[]);
 assert.equal(h.els.workspace.dataset.embedded,'planner');
 await h.client.ask('What is my workout today?');
 assert.deepEqual(h.requests.map(v=>v.name),['basecampIntelligenceContextGroup','basecampIntelligenceContextual']);
 assert.ok(h.accessReads.length>0&&h.accessReads.every(uid=>uid==='alice'));
 assert.deepEqual(h.posted,[ready]);
 h.change(null);assert.ok(h.els.question.disabled);assert.equal(h.bindings.at(-1),undefined);
});
test('missing, unavailable and stale sessions stay signed out without default auth or service calls',async()=>{
 for(const variant of [{account:null},{expected:'other'},{unavailable:true}]){
  const h=await harness(variant);
  assert.ok(h.els.question.disabled&&h.els['sign-in'].hidden&&h.els['sign-out'].hidden);
  assert.equal(h.els['intro-copy'].textContent,h.client.alphaSessionHint);
  await h.client.ask('Add eggs to my grocery list');assert.deepEqual(h.requests,[]);
  assert.deepEqual(h.legacy,[]);assert.deepEqual(h.accessReads,[]);
 }
 const h=await harness();
 await h.client.ask('Add eggs to my grocery list');
 h.owner.uid='other';await h.click('action-confirm');
 assert.equal(h.requests.length,1);assert.equal(h.els.question.disabled,true);
 assert.deepEqual(h.posted,[ready]);
 const stale=await harness();
 stale.steps.push(()=>{stale.owner.uid='other'});
 await stale.client.ask('What is my workout today?');
 assert.equal(stale.requests.length,1);assert.ok(stale.els.question.disabled);
 assert.equal(stale.els['approved-bar'].hidden,true);
});
test('only confirmed changes trigger a single generic refresh, and navigation stays in the planner',async()=>{
 const h=await harness();
 await h.client.ask('Add eggs to my grocery list');await h.click('action-cancel');
 assert.deepEqual(h.posted,[ready]);
 await h.client.ask('Add eggs to my grocery list');h.fail('functions/failed-precondition');await h.click('action-confirm');
 assert.deepEqual(h.posted,[ready]);
 await h.client.ask('Add eggs to my grocery list');await h.click('action-confirm');
 assert.deepEqual(h.posted,[ready,saved]);
 assert.equal(h.els['status-label'].textContent,'Action saved to Basecamp');
 const href=new URL(h.els['planner-single'].href,h.win.location.href).href;
 let prevented=false;
 h.els['planner-links'].handlers.click({target:{closest:()=>({href})},preventDefault(){prevented=true}});
 assert.ok(prevented);
 assert.deepEqual(h.posted.at(-1),{type:'basecamp:intelligence-navigate',destination:'groceries'});
 h.events.keydown({key:'Escape',preventDefault(){}});
 assert.deepEqual(h.posted.at(-1),{type:'basecamp:intelligence-close'});
});
test('unverified or stale confirmations do not report a successful change',async()=>{
 for(const testCase of ['stale','unverified']){
  const h=await harness();
  await h.client.ask('Add eggs to my grocery list');
  h.steps.push(reply=>{if(testCase==='stale')h.owner.uid='other';else reply.data.mode='interrupted'});
  await h.click('action-confirm');
  assert.deepEqual(h.posted,[ready]);
 }
});
test('published sheet reuses default auth at root and index only, never starts an independent session',async()=>{
 const search=query.replace('build=11.4&alpha=1','build=6.0.0&release=1');
 for(const parent of [folder,folder+'index.html?build=6.0.0']){
  const live=await harness({parent,search});
  assert.deepEqual(live.apps,[undefined]);assert.deepEqual(live.legacy,['getAuth']);
  assert.deepEqual(live.posted,[ready]);assert.deepEqual(live.requests,[]);
  await live.client.ask('Add eggs to my grocery list');await live.click('action-confirm');
  assert.deepEqual(live.posted,[ready,saved]);
 }
 for(const parent of [folder+'alpha-connected.html',folder+'classic.html','https://other.example/Basecamp/index.html',null]){
  const h=await harness({parent,search});
  assert.deepEqual(h.apps,[]);assert.deepEqual(h.requests,[]);
 }
});
