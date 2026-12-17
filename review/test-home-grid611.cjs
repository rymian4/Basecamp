'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const dir='releases/6.1.1/',grid=fs.readFileSync(dir+'home-grid.js','utf8').replaceAll('export ','');
const {normalizeGrid,reconcileGrid,applyGridLayout,moveGridTile,gridDropTarget,gridEdgeScroll}=new Function(grid+';return {normalizeGrid,reconcileGrid,applyGridLayout,moveGridTile,gridDropTarget,gridEdgeScroll}')();
const keys=['briefing','training','meals','habits','pinned'],actions={'add-meal':{},habits:{}};
const old={actions:['add-meal','habits'],order:['briefing','meals','habits','training','pinned'],hidden:['habits','pinned'],collapsed:['meals'],pinnedLists:['groceries'],cardSettings:{meals:{density:'compact'}},tones:{meals:'dark'},todoView:'today'};
test('legacy migration keeps visible cards, shortcut order, card preferences and pins; collapsed summaries become wide',()=>{
 const orig=JSON.stringify(old),m=reconcileGrid(old,keys,actions);
 assert.deepEqual(m,[{id:'a:add-meal',size:'action'},{id:'a:habits',size:'action'},{id:'c:briefing',size:'full'},{id:'c:meals',size:'wide'},{id:'c:training',size:'full'}]);
 assert.equal(JSON.stringify(old),orig);
 const edited=moveGridTile(m,'c:meals','a:habits',false);edited[1]={id:'c:meals',size:'square'};
 const next=applyGridLayout(old,edited,keys,actions);
 assert.deepEqual(reconcileGrid(next,keys,actions),edited);
 assert.deepEqual(next.cardSettings,old.cardSettings);assert.deepEqual(next.pinnedLists,old.pinnedLists);assert.deepEqual(next.tones,old.tones);assert.deepEqual(next.hidden,old.hidden);
});
test('invalid IDs, duplicate tiles and invalid sizes are fail-safe; removal and empty layout are explicit',()=>{
 assert.deepEqual(normalizeGrid([{id:'a:constructor',size:'wide'},{id:'a:habits',size:'full'},{id:'a:habits',size:'action'},{id:'c:briefing',size:'square'},{id:'c:training',size:'oops'},{id:'c:bogus',size:'square'}],keys,actions),[{id:'a:habits',size:'action'},{id:'c:briefing',size:'full'},{id:'c:training',size:'full'}]);
 const empty=applyGridLayout(old,[],keys,actions);assert.deepEqual(reconcileGrid(empty,keys,actions),[]);assert.deepEqual(empty.hidden,keys);
 const pinned={...empty,hidden:empty.hidden.filter(k=>k!=='pinned')};assert.deepEqual(reconcileGrid(pinned,keys,actions),[{id:'c:pinned',size:'full'}]);
});
test('the full verified editor receives the grid without mutating the planner payload; code parses',()=>{
 const source=fs.readFileSync(dir+'alpha-connected.js','utf8'),code=source.slice(source.indexOf('function mobileScrollEditor('),source.indexOf('function status(message='));
 const lib=['briefing.js','guide.js','home-grid.js'].map(f=>fs.readFileSync(dir+f,'utf8').replaceAll('export ','')).join('\n');
 const a=new Function(lib+'\n'+code+';return {releaseHomeGridEditor,releaseAuditEditor,releaseWorkoutPreviewEditor,releaseWorkoutImportEditor,releaseBriefingEditor,releaseGuidedEditor,mobileScrollEditor,releaseSettingsEditor,releaseListHeadersEditor,releaseNutritionGroceriesEditor}')();
 const h=JSON.parse(fs.readFileSync('planner-6.1.1.json','utf8')).editor;
 const out=a.releaseHomeGridEditor(a.releaseAuditEditor(a.releaseWorkoutPreviewEditor(a.releaseWorkoutImportEditor(a.releaseBriefingEditor(a.releaseNutritionGroceriesEditor(a.releaseListHeadersEditor(a.releaseSettingsEditor(a.mobileScrollEditor(a.releaseGuidedEditor(h)),'6.1.1'))))))));
 const script=out.match(/<script id="private-source" type="text\/plain">([\s\S]*?)<\/script>/)[1];
 assert.doesNotThrow(()=>new vm.Script(script));assert.match(out,/function toggleHomeLayoutEditor\(\)\{bcHomeGrid.open\(\)\}/);assert.match(out,/homeGridTour:\(\)=>/);assert.match(out,/bcHomeGrid.apply\(root\)/);
 assert.match(out,/grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
});

test('mixed-size placement uses stable grid geometry and supports row gaps without a visible card underneath',()=>{
 const bounds={left:0,right:400,top:0,bottom:310},r=[
  {id:'a',left:0,right:92,top:0,bottom:80},{id:'b',left:100,right:192,top:0,bottom:80},
  {id:'c',left:200,right:400,top:0,bottom:150},{id:'wide',left:0,right:400,top:160,bottom:220},
  {id:'last',left:0,right:92,top:230,bottom:310}];
 assert.deepEqual(gridDropTarget(r,{x:110,y:45},bounds,'a'),{id:'b',after:false});
 assert.deepEqual(gridDropTarget(r,{x:180,y:45},bounds,'a'),{id:'b',after:true});
 assert.deepEqual(gridDropTarget(r,{x:350,y:175},bounds,'a'),{id:'wide',after:false});
 assert.deepEqual(gridDropTarget(r,{x:12,y:210},bounds,'a'),{id:'wide',after:true});
 assert.deepEqual(gridDropTarget(r,{x:265,y:290},bounds,'a'),{id:'last',after:true});
 assert.deepEqual(gridDropTarget(r,{x:5,y:340},bounds,'a'),{id:'last',after:true});
 assert.equal(gridDropTarget(r,{x:30,y:40},bounds,'a'),null);
 assert.equal(gridDropTarget(r,{x:450,y:40},bounds,'a'),null);
});
test('edge scrolling accelerates toward the viewport edge and stops in the center or outside the editor',()=>{
 const bounds={left:0,right:390,top:100,bottom:700};
 assert.equal(gridEdgeScroll({x:180,y:400},bounds),0);
 assert.equal(gridEdgeScroll({x:180,y:100},bounds),-18);
 assert.equal(gridEdgeScroll({x:180,y:700},bounds),18);
 assert.ok(gridEdgeScroll({x:180,y:665},bounds)>0&&gridEdgeScroll({x:180,y:665},bounds)<18);
 assert.equal(gridEdgeScroll({x:500,y:700},bounds),0);
});
