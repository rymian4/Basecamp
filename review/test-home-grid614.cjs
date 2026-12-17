'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const dir='releases/6.1.4/',grid=fs.readFileSync(dir+'home-grid.js','utf8').replaceAll('export ','');
const {normalizeGrid,reconcileGrid,applyGridLayout,moveGridTile,gridDropTarget,gridEdgeScroll,gridSizesFor,gridFootprint,placeGridTiles,dashboardWidgetData}=new Function(grid+';return {normalizeGrid,reconcileGrid,applyGridLayout,moveGridTile,gridDropTarget,gridEdgeScroll,gridSizesFor,gridFootprint,placeGridTiles,dashboardWidgetData}')();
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
 assert.deepEqual(normalizeGrid([{id:'a:constructor',size:'wide'},{id:'a:habits',size:'full'},{id:'a:habits',size:'action'},{id:'c:briefing',size:'square'},{id:'c:training',size:'oops'},{id:'c:bogus',size:'square'}],keys,actions),[{id:'a:habits',size:'action'},{id:'c:briefing',size:'square'},{id:'c:training',size:'full'}]);
 const empty=applyGridLayout(old,[],keys,actions);assert.deepEqual(reconcileGrid(empty,keys,actions),[]);assert.deepEqual(empty.hidden,keys);
 const pinned={...empty,hidden:empty.hidden.filter(k=>k!=='pinned')};assert.deepEqual(reconcileGrid(pinned,keys,actions),[{id:'c:pinned',size:'full'}]);
});
test('the full verified editor receives the grid without mutating the planner payload; code parses',()=>{
 const source=fs.readFileSync(dir+'alpha-connected.js','utf8'),code=source.slice(source.indexOf('function mobileScrollEditor('),source.indexOf('function status(message='));
 const lib=['briefing.js','guide.js','home-grid.js'].map(f=>fs.readFileSync(dir+f,'utf8').replaceAll('export ','')).join('\n');
 const a=new Function(lib+'\n'+code+';return {releaseHomeGridEditor,releaseAuditEditor,releaseWorkoutPreviewEditor,releaseWorkoutImportEditor,releaseBriefingEditor,releaseGuidedEditor,mobileScrollEditor,releaseSettingsEditor,releaseListHeadersEditor,releaseNutritionGroceriesEditor}')();
 const h=JSON.parse(fs.readFileSync('planner-6.1.4.json','utf8')).editor;
 const out=a.releaseHomeGridEditor(a.releaseAuditEditor(a.releaseWorkoutPreviewEditor(a.releaseWorkoutImportEditor(a.releaseBriefingEditor(a.releaseNutritionGroceriesEditor(a.releaseListHeadersEditor(a.releaseSettingsEditor(a.mobileScrollEditor(a.releaseGuidedEditor(h)),'6.1.4'))))))));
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

test('size choices are valid per tile and persist with the existing preferences',()=>{
 const more={...actions,'add-grocery':{}},draft=[{id:'a:add-meal',size:'square'},{id:'c:meals',size:'half'},{id:'a:habits',size:'half'},{id:'c:training',size:'large'},{id:'a:add-grocery',size:'wide'},{id:'c:briefing',size:'full'}];
 assert.deepEqual(gridSizesFor('a:habits'),['action','half','square','wide']);
 assert.deepEqual(gridSizesFor('c:training'),['half','square','wide','large','full']);
 assert.deepEqual(gridSizesFor('c:pinned'),['full']);assert.deepEqual(gridSizesFor('c:briefing'),['half','square','wide','large','full']);
 assert.deepEqual(normalizeGrid(draft,keys,more),draft);
 const saved=applyGridLayout(old,draft,keys,more);
 assert.deepEqual(reconcileGrid(saved,keys,more),draft);assert.deepEqual(saved.cardSettings,old.cardSettings);assert.deepEqual(saved.pinnedLists,old.pinnedLists);
});
test('four-cell packing stacks shortcuts on both rows of a square and accommodates full-width types',()=>{
 const sizes=['square','action','action','action','action','half','half','large','full'];
 const slots=placeGridTiles(sizes.map((size,i)=>({id:String(i),size})));
 assert.deepEqual(slots.map(s=>[s.row,s.column,s.rows,s.columns]),[[1,1,2,2],[1,3,1,1],[1,4,1,1],[2,3,1,1],[2,4,1,1],[3,1,1,2],[3,3,1,2],[4,1,2,4],[6,1,1,4]]);
 const occupied=new Set();let prior=-1;
 const mixed=placeGridTiles(Array.from({length:40},(_,i)=>({id:String(i),size:sizes[(i*7+3)%sizes.length]})));
 for(const t of mixed){const start=(t.row-1)*4+t.column-1;assert.ok(start>prior);prior=start;assert.ok(t.column+t.columns-1<=4);for(let y=0;y<t.rows;y++)for(let x=0;x<t.columns;x++){const cell=start+y*4+x;assert.ok(!occupied.has(cell));occupied.add(cell)}}
 assert.deepEqual(gridFootprint('wide'),{columns:4,rows:1});assert.deepEqual(gridFootprint('large'),{columns:4,rows:2});
});

test('daily tiles favor real habits, meals and training, expand to six selected metrics and preserve missing readings',()=>{
 const day={date:'2026-12-17',meals:[{},{},{}],eaten:[{},{}],habits:{total:15,completed:7,remaining:8},training:{status:'finished',done:12,total:12},totals:{calories:{count:1,value:600},protein:{count:1,value:35}},health:{steps:0}};
 const selected=['training','calories','habits','protein','steps','exerciseMinutes'];
 const small=dashboardWidgetData('overview','half',day,[],null,{},selected);
 assert.deepEqual(small.metrics.map(x=>[x.key,x.value]),[['habits','7/15']]);
 const square=dashboardWidgetData('overview','square',day,[],null,{},selected);
 assert.deepEqual(square.metrics.map(x=>[x.key,x.value]),[['habits','7/15'],['calories','2/3'],['training','Finished']]);
 assert.equal(square.metrics[1].note,'600 kcal known');
 const large=dashboardWidgetData('overview','large',day,[],null,{},selected);
 assert.equal(large.metrics.length,6);assert.equal(large.metrics.find(m=>m.key==='steps').value,'0');assert.equal(large.metrics.find(m=>m.key==='exerciseMinutes').value,'—');
 assert.deepEqual(dashboardWidgetData('overview','wide',day,[],null,{},['protein']).metrics.map(m=>m.key),['protein']);
 assert.deepEqual(dashboardWidgetData('overview','square',day,[],null,{},[]).metrics,[]);
});
test('weekly tiles distinguish future, planned, recorded and rest days without inventing goals',()=>{
 const day={date:'2026-12-17'},week=['finished','rest','planned','progress','empty','empty','empty'].map((status,i)=>({date:'2026-12-'+(14+i),status,plannedRest:i===2})),p={training:{finished:1},loggedDays:3,habits:{total:4,completed:3},activity:{steps:{value:null,days:0}}},selected=['training','nutrition','calendar','habits','steps'];
 const square=dashboardWidgetData('week','square',day,week,p,{},selected);
 assert.deepEqual(square.metrics.map(x=>x.value),['1','3/4']);assert.equal(square.metrics[0].progress,null);
 assert.deepEqual(square.calendar.map(d=>d.status),['finished','rest','rest-planned','progress','future','future','future']);
 const large=dashboardWidgetData('week','large',day,week,p,{weeklyWorkouts:5},selected);
 assert.deepEqual(large.metrics.map(x=>x.value),['1/5','3/4','75%','—']);assert.equal(large.metrics[0].progress,0.2);
 assert.equal(dashboardWidgetData('week','half',day,week,p,{},['calendar']).calendar.length,7);
 assert.equal(dashboardWidgetData('week','square',day,week,p,{},['training']).calendar.length,0);
});
