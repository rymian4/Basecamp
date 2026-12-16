import fs from 'node:fs';
import assert from 'node:assert/strict';
import {webkit} from 'playwright';
const root=fs.readFileSync('index.html','utf8'), {editor}=JSON.parse(fs.readFileSync('planner-6.0.3.json','utf8'));
const styles=s=>[...s.matchAll(/<style(?:[^>]*)>([\s\S]*?)<\/style>/g)].map(m=>'<style>'+m[1]+'</style>').join('');
const fixture=(n,theme)=>`<!doctype html><html data-theme="${theme}"><head><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">${styles(editor)}</head><body><header class="hub-header"><h1>Basecamp</h1></header><main class="wrap"><div id="planner-content"><div id="home"><div id="home-dashboard"><div class="home-quick-actions b538-launchpad" data-overflow="${n>4}"><div class="home-action-grid">${Array.from({length:n},(_,i)=>'<button class="home-action" data-home-action="add-meal"><span class="home-action-icon">+</span><span class="home-action-content"><b>'+['Add meal','Add to-do','Add grocery','Habits','Long action label'][i%5]+'</b></span></button>').join('')}</div></div><div class="home-reorder-card" style="height:850px">A tall dashboard card</div></div></div><nav class="app-bottom-nav">${['Home','Fitness','Nutrition','H&W','Life'].map(t=>'<button>'+t+'</button>').join('')}</nav></div></main></body></html>`;
const browser=await webkit.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:393,height:852},isMobile:true,hasTouch:true,deviceScaleFactor:3});
 for(const [width,height,n,theme,top,bottom] of [[393,852,4,'slate',59,34],[375,812,8,'midnight',0,0],[320,700,4,'ocean',0,34],[430,932,4,'forest',62,34],[393,610,4,'slate',0,0]]){
  await page.setViewportSize({width,height});
  await page.setContent('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'+styles(root)+'<style>:root{--bc-safe-top:'+top+'px;--bc-safe-bottom:'+bottom+'px}</style><body class="viewing" data-planner-theme="'+theme+'"><header></header><div id="preview"><iframe title="Planner"></iframe></div><div id="bc-top-edge" class="bc-native-edge"></div><div id="bc-bottom-edge" class="bc-native-edge"></div></body>');
  const frame=page.frames()[1];await frame.setContent(fixture(n,theme));
  const result=await frame.evaluate(()=>{const rect=x=>{const r=x.getBoundingClientRect();return {y:r.y,height:r.height,bottom:r.bottom,width:r.width}};return {tiles:[...document.querySelectorAll('.home-action')].map(rect),grid:rect(document.querySelector('.home-action-grid')),nav:rect(document.querySelector('.app-bottom-nav')),header:rect(document.querySelector('.hub-header')),height:innerHeight}});
  for(const tile of result.tiles)assert.ok(Math.abs(tile.height-76)<=1,'Quick-action height '+JSON.stringify({width,height,tile}));
  assert.ok(result.grid.height<=84,'Quick-action row stretched');
  assert.ok(Math.abs(result.nav.bottom-result.height)<=1,'Bottom nav not attached to frame bottom');
  assert.ok(result.nav.height<75,'Bottom nav is oversized');
  assert.ok(result.header.height<=60,'Header is oversized');
  const host=await page.evaluate(()=>{const f=document.querySelector('iframe').getBoundingClientRect();const preview=document.querySelector('#preview');const edge=id=>{const n=document.getElementById(id),r=n.getBoundingClientRect(),s=getComputedStyle(n);return {top:r.top,bottom:r.bottom,width:r.width,height:r.height,color:s.backgroundColor,position:s.position,pointer:s.pointerEvents}};return {top:f.top,bottom:f.bottom,background:getComputedStyle(preview).backgroundColor,topEdge:edge('bc-top-edge'),bottomEdge:edge('bc-bottom-edge')}});
  assert.ok(Math.abs(host.top-top)<1,'Top inset counted more than once');
  assert.ok(Math.abs(host.bottom-(height-bottom))<2,'Bottom inset counted more than once');
  assert.equal(host.background,theme==='midnight'?'rgb(26, 37, 54)':'rgb(255, 255, 255)');
  assert.equal(host.topEdge.position,'fixed');assert.equal(host.bottomEdge.position,'fixed');
  assert.equal(host.topEdge.pointer,'none');assert.equal(host.bottomEdge.pointer,'none');
  assert.ok(Math.abs(host.topEdge.top)<=1&&Math.abs(host.bottomEdge.bottom-height)<=1);
  assert.ok(host.topEdge.width>=width*.95&&host.bottomEdge.width>=width*.95);
  assert.equal(host.topEdge.height,Math.max(8,top));assert.equal(host.bottomEdge.height,Math.max(8,bottom));
  assert.equal(host.topEdge.color,({slate:'rgb(36, 52, 71)',midnight:'rgb(16, 29, 48)',ocean:'rgb(23, 55, 86)',forest:'rgb(24, 63, 52)'})[theme]);
  assert.equal(host.bottomEdge.color,host.background);
  // No extra vertical gutter when iOS exposes no safe area, and no tap interception.
  await page.evaluate(()=>document.body.setAttribute('data-soft-keyboard',''));
  assert.equal(await page.locator('#bc-bottom-edge').isVisible(),false);
  console.log('PASS WebKit simulated iPhone',width,height,n,theme,result.tiles[0].height,result.nav.height);
 }
}finally{await browser.close()}
