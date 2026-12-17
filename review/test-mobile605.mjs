import fs from 'node:fs';
import assert from 'node:assert/strict';
import {webkit} from 'playwright';
const root=fs.readFileSync('index.html','utf8'), {editor}=JSON.parse(fs.readFileSync('planner-6.0.5.json','utf8'));
const styles=s=>[...s.matchAll(/<style(?:[^>]*)>([\s\S]*?)<\/style>/g)].map(m=>'<style>'+m[1]+'</style>').join('');
const fixture=(n,theme)=>`<!doctype html><html data-theme="${theme}"><head><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">${styles(editor)}</head><body><header class="hub-header"><h1>Basecamp</h1></header><main class="wrap"><div id="planner-content"><div id="home"><div id="home-dashboard"><div class="home-quick-actions b538-launchpad" data-overflow="${n>4}"><div class="home-action-grid">${Array.from({length:n},(_,i)=>'<button class="home-action" data-home-action="add-meal"><span class="home-action-icon">+</span><span class="home-action-content"><b>'+['Add meal','Add to-do','Add grocery','Habits','Long action label'][i%5]+'</b></span></button>').join('')}</div></div><div class="home-reorder-card" style="height:850px">A tall dashboard card</div></div></div><nav class="app-bottom-nav">${['Home','Fitness','Nutrition','H&W','Life'].map(t=>'<button>'+t+'</button>').join('')}</nav></div></main></body></html>`;
const browser=await webkit.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:393,height:852},isMobile:true,hasTouch:true,deviceScaleFactor:3});
 for(const [width,height,n,theme,top,bottom] of [[393,852,4,'slate',59,34],[375,812,8,'midnight',0,0],[320,700,4,'ocean',0,34],[430,932,4,'forest',62,34],[393,610,4,'slate',0,0]]){
  await page.setViewportSize({width,height});
  await page.setContent('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'+styles(root)+'<style>:root{--bc-safe-top:'+top+'px;--bc-safe-bottom:'+bottom+'px}</style><body class="viewing" data-planner-theme="'+theme+'"><header></header><div id="preview"><iframe title="Planner"></iframe></div><div id="bc-top-edge" class="bc-native-edge"></div><div id="bc-bottom-edge" class="bc-native-edge"></div></body>');
  const frame=page.frames()[1];await frame.setContent(fixture(n,theme));
  const result=await frame.evaluate(()=>{const rect=x=>{const r=x.getBoundingClientRect();return {y:r.y,height:r.height,bottom:r.bottom,width:r.width}};return {tiles:[...document.querySelectorAll('.home-action')].map(rect),grid:rect(document.querySelector('.home-action-grid')),nav:rect(document.querySelector('.app-bottom-nav')),header:rect(document.querySelector('.hub-header')),height:innerHeight,canvas:getComputedStyle(document.documentElement).backgroundColor,headingColor:getComputedStyle(document.querySelector('.hub-header')).backgroundColor}});
  for(const tile of result.tiles)assert.ok(Math.abs(tile.height-76)<=1,'Quick-action height '+JSON.stringify({width,height,tile}));
  assert.ok(result.grid.height<=84,'Quick-action row stretched');
  assert.ok(Math.abs(result.nav.bottom-result.height)<=1,'Bottom nav not attached to frame bottom');
  assert.ok(result.nav.height<75,'Bottom nav is oversized');
  assert.ok(result.header.height<=60,'Header is oversized');assert.equal(result.canvas,result.headingColor,'Embedded pull-down canvas should match themed header');
  const host=await page.evaluate(()=>{const f=document.querySelector('iframe').getBoundingClientRect();const preview=document.querySelector('#preview');const edge=id=>{const n=document.getElementById(id),r=n.getBoundingClientRect(),s=getComputedStyle(n);return {top:r.top,bottom:r.bottom,width:r.width,height:r.height,color:s.backgroundColor,position:s.position,pointer:s.pointerEvents}};return {top:f.top,bottom:f.bottom,background:getComputedStyle(preview).backgroundColor,topEdge:edge('bc-top-edge'),bottomEdge:edge('bc-bottom-edge')}});
  assert.ok(Math.abs(host.top-top)<1,'Top inset counted more than once');
  assert.ok(Math.abs(host.bottom-(height-bottom))<2,'Bottom inset counted more than once');
  assert.equal(host.background,host.topEdge.color,'Pull-down backdrop should match header');
  assert.equal(host.topEdge.position,'fixed');assert.equal(host.bottomEdge.position,'fixed');
  assert.equal(host.topEdge.pointer,'none');assert.equal(host.bottomEdge.pointer,'none');
  assert.ok(Math.abs(host.topEdge.top)<=1&&Math.abs(host.bottomEdge.bottom-height)<=1);
  assert.ok(host.topEdge.width>=width*.95&&host.bottomEdge.width>=width*.95);
  assert.equal(host.topEdge.height,Math.max(8,top));assert.equal(host.bottomEdge.height,Math.max(8,bottom));
  assert.equal(host.topEdge.color,({slate:'rgb(36, 52, 71)',midnight:'rgb(16, 29, 48)',ocean:'rgb(23, 55, 86)',forest:'rgb(24, 63, 52)'})[theme]);
  assert.equal(host.bottomEdge.color,theme==='midnight'?'rgb(26, 37, 54)':'rgb(255, 255, 255)');
  // No extra vertical gutter when iOS exposes no safe area, and no tap interception.
  await page.evaluate(()=>document.body.setAttribute('data-soft-keyboard',''));
  assert.equal(await page.locator('#bc-bottom-edge').isVisible(),false);
  console.log('PASS WebKit simulated iPhone',width,height,n,theme,result.tiles[0].height,result.nav.height);
 }
 // Update-ready header shows only the immediately actionable button.
 await page.setViewportSize({width:393,height:852});
 await page.setContent('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'+styles(root)+'<body class="viewing"><header><div id="toolbar"><button id="sync-details">Synced</button><button id="update-dot" type="button">Update app ↑</button><button id="refresh">Reload</button><button id="close">Close</button></div><p id="update-feedback" hidden role="status"></p></header><div id="preview"><iframe></iframe></div><div id="bc-top-edge" class="bc-native-edge"></div><div id="bc-bottom-edge" class="bc-native-edge"></div></body>');
 assert.equal(await page.locator('#update-dot').isVisible(),true);
 assert.equal(await page.locator('#sync-details').isVisible(),false);
 assert.equal(await page.locator('#refresh').isVisible(),false);
 const box=await page.locator('#update-dot').boundingBox();assert.ok(box.height>=44&&box.x+box.width<=394,'Update touch target '+JSON.stringify(box));
 await page.locator('#update-dot').evaluate(x=>x.hidden=true);assert.equal(await page.locator('#toolbar').isVisible(),false);
 console.log('PASS WebKit direct update button');
 // Exercise the actual profile UI with an isolated in-memory account fixture.
 const setup=fs.readFileSync('setup.html','utf8').replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/,'').replace(/<script type="module"[^>]*><\/script>/,'');
 await page.setContent(setup);
 const schema=fs.readFileSync('setup-schema.mjs','utf8').replace(/^export /gm,'');
 const script=fs.readFileSync('setup.js','utf8').replace(/^import .*;$/gm,'');
 await page.addScriptTag({content:`
 const account={uid:'fixture-only',email:'fixture@example.invalid'},fixtureAuth={currentUser:account};
 const initializeApp=()=>({}),getAuth=()=>fixtureAuth,getFirestore=()=>({}),doc=()=>({}),serverTimestamp=()=>0;
 const savedDoc={preferences:{theme:'slate'},bodyMeasurements:{},todoItems:{},goals:{},alphaStorage:{}};
 const storage={};window.fixtureStorage=storage;const localStorage={getItem:key=>storage[key]??null,setItem:(key,val)=>storage[key]=String(val),removeItem:key=>delete storage[key]};
 const snapshot=()=>({exists:()=>true,data:()=>({data:savedDoc})});
 const getDocFromServer=async()=>snapshot(),onAuthStateChanged=(auth,cb)=>cb(account);
 class FieldPath{constructor(...parts){this.parts=parts}}
 const runTransaction=async(db,fn)=>fn({get:async()=>snapshot(),update:(ref,...fields)=>{for(let i=0;i<fields.length;i+=2)if(fields[i] instanceof FieldPath)savedDoc[fields[i].parts[1]]=fields[i+1];window.fixtureSaved=savedDoc;}});
 `+schema+'\n'+script});
 await page.locator('#wizard').waitFor({state:'visible'});
 assert.equal(await page.locator('.private-profile').getAttribute('open'),null);
 await page.locator('.private-profile summary').click();
 await page.locator('#personal-age').fill('32');
 await page.locator('#personal-height-ft').fill('5');
 await page.locator('#personal-height-in').fill('9');
 await page.locator('#personal-weight').fill('170');
 await page.locator('#personal-gender').selectOption('man');
 await page.locator('#field-units').selectOption('metric');
 assert.equal(await page.locator('#personal-height').inputValue(),'175.26');
 assert.equal(await page.locator('#personal-weight').inputValue(),'77.1');
 await page.locator('label.choice').filter({hasText:'Nutrition'}).click();
 await page.locator('#next').click();
 assert.equal(await page.locator('#heading').textContent(),'Nutrition');
 await page.locator('#next').click();
 assert.equal(await page.locator('#heading').textContent(),'Review & finish');
 assert.equal(await page.locator('#quickSaveActions').isChecked(),false);await page.locator('#quickSaveActions').check();
 await page.locator('#next').click();
 await page.locator('#saved').waitFor({state:'visible'});
 assert.equal(await page.evaluate(()=>window.fixtureStorage['basecamp.intelligence.quick-save.v1:fixture-only']),'true');
 const privateSaved=await page.evaluate(()=>window.fixtureSaved.preferences.basecampPrivateProfile);
 assert.deepEqual(privateSaved,{version:1,ageYears:32,heightCm:175.26,weightKg:77.11,gender:'man'});
 await page.locator('#editAgain').click();await page.locator('.private-profile summary').click();await page.locator('.private-profile button').click();
 assert.equal(await page.locator('#personal-age').inputValue(),'');assert.equal(await page.locator('#personal-height').inputValue(),'');
 console.log('PASS WebKit optional profile, unit conversion and nutrition-only flow');
}finally{await browser.close()}
