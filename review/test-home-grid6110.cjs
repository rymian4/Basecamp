'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const dir='releases/6.1.10/',grid=fs.readFileSync(dir+'home-grid.js','utf8').replaceAll('export ','');
const {normalizeGrid,reconcileGrid,applyGridLayout,moveGridTile,gridDropTarget,gridEdgeScroll,gridSizesFor,gridFootprint,placeGridTiles,dashboardWidgetData,moduleWidgetData,widgetMealCanLog,lifeWidgetData,widgetOccurrenceCanComplete,wellnessWidgetData,widgetPreferenceSpec,normalizeWidgetPreferences,mergeWidgetPreferenceDraft,homeGalleryMeta,filterHomeGallery,homeHoldMoved}=new Function(grid+';return {normalizeGrid,reconcileGrid,applyGridLayout,moveGridTile,gridDropTarget,gridEdgeScroll,gridSizesFor,gridFootprint,placeGridTiles,dashboardWidgetData,moduleWidgetData,widgetMealCanLog,lifeWidgetData,widgetOccurrenceCanComplete,wellnessWidgetData,widgetPreferenceSpec,normalizeWidgetPreferences,mergeWidgetPreferenceDraft,homeGalleryMeta,filterHomeGallery,homeHoldMoved}')();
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
 const h=JSON.parse(fs.readFileSync('planner-6.1.10.json','utf8')).editor;
 const out=a.releaseHomeGridEditor(a.releaseAuditEditor(a.releaseWorkoutPreviewEditor(a.releaseWorkoutImportEditor(a.releaseBriefingEditor(a.releaseNutritionGroceriesEditor(a.releaseListHeadersEditor(a.releaseSettingsEditor(a.mobileScrollEditor(a.releaseGuidedEditor(h)),'6.1.10'))))))));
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
 assert.deepEqual(gridSizesFor('c:pinned'),['half','square','wide','large','full']);assert.deepEqual(gridSizesFor('c:briefing'),['half','square','wide','large','full']);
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

test('training widget preserves planned, started, finished, rest and activity state without treating missing records as missed',()=>{
 const date='2026-12-17',log={title:'Push'},stats={status:'progress',count:5,done:8,total:12};
 const m=moduleWidgetData('training',{date,log,stats,sections:['Main Workout','Core']});
 assert.equal(m.title,'Push');assert.equal(m.action,'Continue');assert.equal(m.progress,8/12);assert.deepEqual(m.sections,['Main Workout','Core']);
 assert.equal(moduleWidgetData('training',{date,log,stats:{...stats,status:'finished'}}).action,'Review');
 assert.equal(moduleWidgetData('training',{date,plannedRest:true,stats:{status:'empty'}}).status,'planned-rest');
 assert.equal(moduleWidgetData('training',{date,log:{title:'Rest day'},stats:{status:'rest'}}).progress,null);
 assert.equal(moduleWidgetData('training',{date,log:{title:'Golf'},stats:{status:'activity'}}).workout,false);
 assert.equal(moduleWidgetData('training',{date,stats:{status:'empty'}}).label,'Not planned');
});
test('upcoming training uses actual future workout/rest records, not blocked or missing days',()=>{
 const date='2026-12-17',slots=[{date:'2026-12-18',log:{title:'Pull'},status:'planned'},{date:'2026-12-19',rest:{},status:'planned-rest'},{date:'2026-12-20',status:'blocked'},{date:'2026-12-21',status:'empty'}];
 const m=moduleWidgetData('upcomingTraining',{date,slots});
 assert.deepEqual(m.rows.map(x=>x.title),['Pull','Rest day']);assert.equal(m.workouts,1);assert.equal(m.rest,1);
 assert.deepEqual(moduleWidgetData('upcomingTraining',{date,slots:[]}).rows,[]);
});
test('nutrition widget displays only actual logged sums and permits exact pending meal but rejects stale or repeated clicks',()=>{
 const date='2026-12-17',meals=[{name:'Breakfast',status:'eaten'},{name:'Lunch',status:'eaten'},{name:'Dinner',status:'planned',slot:'dinner',key:date+'|dinner',label:'Dinner',calories:900}];
 const before=JSON.stringify(meals),m=moduleWidgetData('meals',{date,meals,totals:{calories:{count:1,value:400},protein:{count:1,value:0}}});
 assert.equal(m.logged,2);assert.equal(m.count,3);assert.equal(m.remaining,1);assert.equal(m.progress,2/3);
 assert.equal(m.macros[0].value,'400 kcal');assert.equal(m.macros[0].partial,true);assert.equal(m.macros[1].value,'0 g');assert.equal(m.macros[2].value,'—');assert.equal(m.target.name,'Dinner');
 assert.ok(widgetMealCanLog(m.target,meals[2],date));
 assert.equal(widgetMealCanLog(m.target,{...meals[2],status:'eaten'},date),false);
 assert.equal(widgetMealCanLog(m.target,{...meals[2],name:'New dinner'},date),false);
 assert.equal(widgetMealCanLog(m.target,meals[2],'2026-12-18'),false);
 assert.equal(widgetMealCanLog({...m.target,key:date+'|other'},meals[2],date),false);
 assert.equal(JSON.stringify(meals),before);
});

test('Life summaries retain exact due occurrences, separate missed habits from completed, and never complete a future item',()=>{
 const today='2026-12-17',prior='2026-12-16',future='2026-12-18';
 const make=(id,date,extra={})=>({key:id+'|'+date,date,item:{id,title:id,type:'task'},completed:false,missed:false,...extra});
 const overdue=make('overdue',prior),done=make('done',today,{completed:true}),missed=make('missed',today,{missed:true}),futureTask=make('future',future),rows=[overdue,done,missed,futureTask];
 const original=JSON.stringify(rows),s=lifeWidgetData(rows,today);
 assert.deepEqual([s.total,s.done,s.missed,s.remaining,s.overdue,s.future],[4,1,1,2,1,1]);assert.equal(s.action,overdue);assert.equal(s.next,overdue);
 assert.equal(widgetOccurrenceCanComplete(overdue,rows,today),true);
 assert.equal(widgetOccurrenceCanComplete(overdue,[{...overdue,completed:true}],today),false);
 assert.equal(widgetOccurrenceCanComplete(overdue,[{...overdue,item:{...overdue.item,title:'Changed'}}],today),false);
 assert.equal(widgetOccurrenceCanComplete(overdue,[{...overdue,date:today}],today),false);
 assert.equal(widgetOccurrenceCanComplete(futureTask,rows,today),false);
 assert.equal(lifeWidgetData([futureTask],today).action,null);
 assert.equal(lifeWidgetData([futureTask],today).next,futureTask);
 assert.equal(lifeWidgetData([],today).remaining,0);assert.equal(JSON.stringify(rows),original);
});
test('completion token identifies dated groceries/custom entries and cannot complete a different list',()=>{
 const date='2026-12-17',item={id:'item',title:'Item',type:'task'},target={item,date,key:'custom:item',entryId:'item',listId:'list1',source:'custom',completed:false};
 assert.ok(widgetOccurrenceCanComplete(target,[target],date));
 assert.equal(widgetOccurrenceCanComplete(target,[{...target,listId:'list2'}],date),false);
 assert.equal(widgetOccurrenceCanComplete(target,[{...target,source:'grocery'}],date),false);
 assert.equal(widgetOccurrenceCanComplete(target,[{...target,missed:true}],date),false);
});
test('wellness metrics use selected data, keep missing readings distinct from actual zero, and expand by size',()=>{
 const rows=[{key:'steps',value:'0',detail:'Today'},{key:'sleep',value:'—',detail:'No reading'},{key:'hrv',value:'42 ms',detail:'Last Dec 16'},...['a','b','c','d'].map(key=>({key,value:'—'}))],selected=rows.map(r=>r.key);
 assert.deepEqual(wellnessWidgetData(rows,selected,'half').metrics,[rows[0]]);
 assert.deepEqual(wellnessWidgetData(rows,selected,'square').metrics,rows.slice(0,2));
 assert.deepEqual(wellnessWidgetData(rows,selected,'wide').metrics,rows.slice(0,3));
 assert.equal(wellnessWidgetData(rows,selected,'large').more,1);
 assert.deepEqual(wellnessWidgetData(rows,['sleep'],'large').metrics,[rows[1]]);
 assert.ok(wellnessWidgetData(rows,[],'large').empty);
});
test('pinned lists can resize without changing existing saved pins or automatic default full card',()=>{
 const layout={...old,hidden:[],grid:[{id:'c:pinned',size:'square'}]};
 assert.equal(reconcileGrid(layout,keys,actions)[0].size,'square');
 assert.deepEqual(applyGridLayout(layout,layout.grid,keys,actions).pinnedLists,old.pinnedLists);
 assert.equal(reconcileGrid({...layout,grid:null},keys,actions).find(t=>t.id==='c:pinned').size,'full');
});

test('widget preferences validate tile-specific settings and ignore invalid ids, fields and values',()=>{
 const schema={health:{steps:'Steps',hrv:'HRV'},week:{training:'Training',calendar:'Calendar'}};
 const raw={'a:add-meal':{tone:'dark',actions:false,primary:'steps'},'c:health':{primary:'hrv',tone:'light',fields:['steps']},'c:meals':{fields:['protein','invalid','protein'],progress:false,actions:false},'c:training':{fields:[],actions:true,progress:'false'},'c:upcomingTraining':{days:3,fields:['rest','workouts']},'c:briefing':{actions:false,context:false},'c:week':{primary:'invalid'},'c:bogus':{primary:'steps'}};
 const result=normalizeWidgetPreferences(raw,['health','meals','training','week','upcomingTraining','briefing'],actions,schema);
 assert.deepEqual(result,{'c:health':{primary:'hrv'},'c:meals':{fields:['protein'],actions:false,progress:false},'c:training':{fields:[]},'c:upcomingTraining':{fields:['workouts','rest'],days:3},'c:briefing':{actions:false,context:false},'a:add-meal':{tone:'dark'}});
 assert.deepEqual(normalizeWidgetPreferences(null,keys,actions,schema),{});
 assert.equal(widgetPreferenceSpec('c:health',schema).actions,false);
 assert.equal(widgetPreferenceSpec('c:todos',schema).actions,true);
});
test('a preference-only Save retains live layout and merges independently changed widgets, fields and pins',()=>{
 const original={...old,widgetPrefs:{'c:meals':{fields:['protein'],actions:false}},pinnedLists:['groceries'],collapsed:['meals']};
 const draft=structuredClone(original);draft.widgetPrefs['c:meals'].fields=['calories'];draft.cardSettings.meals.density='detailed';draft.tones.training='light';draft.pinnedLists.push('custom1');draft.collapsed=[];
 const live=structuredClone(original);live.grid=[{id:'c:training',size:'large'}];live.widgetPrefs['c:meals'].progress=false;live.widgetPrefs['a:add-meal']={tone:'dark'};live.cardSettings.meals.other='external';live.tones.habits='dark';live.pinnedLists.push('custom2');live.collapsed.push('training');
 const next=mergeWidgetPreferenceDraft(live,original,draft);
 assert.deepEqual(next.grid,live.grid);
 assert.deepEqual(next.widgetPrefs['c:meals'],{fields:['calories'],actions:false,progress:false});
 assert.deepEqual(next.widgetPrefs['a:add-meal'],{tone:'dark'});
 assert.deepEqual(next.cardSettings.meals,{density:'detailed',other:'external'});
 assert.equal(next.tones.training,'light');assert.equal(next.tones.habits,'dark');
 assert.deepEqual(next.pinnedLists,['groceries','custom2','custom1']);assert.deepEqual(next.collapsed,['training']);
 assert.equal(original.widgetPrefs['c:meals'].fields[0],'protein');assert.equal(live.widgetPrefs['c:meals'].fields[0],'protein');
 assert.deepEqual(mergeWidgetPreferenceDraft(live,original,original),live);
});
test('primary metric moves ahead of other selected metrics; unchecked primary is never reintroduced',()=>{
 const rows=[{key:'steps',value:'1,234'},{key:'hrv',value:'42 ms'}];
 assert.deepEqual(wellnessWidgetData(rows,['steps','hrv'],'half','hrv').metrics,[rows[1]]);
 assert.deepEqual(wellnessWidgetData(rows,['steps'],'half','hrv').metrics,[rows[0]]);
 const day={date:'2026-12-17',meals:[],eaten:[],habits:{total:2,completed:1},training:{status:'finished'},totals:{},health:{steps:1234}};
 assert.equal(dashboardWidgetData('overview','half',day,[],null,{},['habits','steps'],'steps').metrics[0].key,'steps');
 assert.equal(dashboardWidgetData('overview','half',day,[],null,{},['habits'],'steps').metrics[0].key,'habits');
 const week=Array.from({length:7},(_,i)=>({date:'2026-12-'+(14+i),status:'finished'})),period={training:{finished:1},loggedDays:1,habits:{},activity:{}};
 const primaryCalendar=dashboardWidgetData('week','wide',day,week,period,{},['training','calendar'],'calendar');
 assert.equal(primaryCalendar.calendar.length,7);assert.equal(primaryCalendar.metrics.length,0);
 assert.equal(dashboardWidgetData('week','half',day,week,period,{},['training'],'calendar').metrics[0].key,'training');
});

test('gallery categories and multi-term search use real catalogue metadata and omit tiles in the draft',()=>{
 const ids=['c:health','c:checkin','c:meals','a:add-meal','a:history','c:health'];
 const entries=ids.map(id=>{const [category,description]=homeGalleryMeta(id);return {id,label:id,category,description}});
 assert.deepEqual(filterHomeGallery(entries,[],{query:'sleep selected'}).map(x=>x.id),['c:health']);
 assert.deepEqual(filterHomeGallery(entries,[{id:'c:health'}],{category:'Health & Wellness'}).map(x=>x.id),['c:checkin']);
 assert.deepEqual(filterHomeGallery(entries,[],{type:'actions',category:'Nutrition'}).map(x=>x.id),['a:add-meal']);
 assert.deepEqual(filterHomeGallery(entries,[],{query:'unavailable'}),[]);
 assert.deepEqual(filterHomeGallery(entries,[]).map(x=>x.id),ids.slice(0,-1));
});
test('long press cancellation distinguishes a steady touch from scrolling or swiping',()=>{
 const origin={x:10,y:10};
 assert.equal(homeHoldMoved(origin,{x:16,y:18}),false);
 assert.equal(homeHoldMoved(origin,{x:18,y:18}),true);
 assert.equal(homeHoldMoved(origin,{x:10,y:22}),true);
 assert.equal(homeHoldMoved(origin,{x:0,y:10}),false);
});

test('compact to-do and habit navigation does not include a generic completion action; sheet uses native rows',()=>{
 const a=grid.indexOf("if(k==='todos'||k==='habits'){"),b=grid.indexOf("}else if(k==='pinned'){",a);
 const section=grid.slice(a,b);
 assert.ok(section.includes('lifeWidgetData(getRows(),today)'));
 assert.doesNotMatch(section,/actionText=|toggleTodoCompletion|setHabitLog/);
 assert.match(grid,/function mountDetail\(node,card\)/);
 assert.match(grid,/shell\.append\(card\)/);
 assert.match(grid,/card\.hidden=true;owner\.append\(card\)/);
 assert.match(grid,/if\(this\.isConnected\)run\.call\(this,e\)/);
});

test('simulated cross-device sync keeps saved Home layout and widget preferences across unrelated writes, rejects competing edits',()=>{
 const merge=new Function(fs.readFileSync(dir+'alpha-merge.js','utf8').replaceAll('export ','')+';return mergePlanner')();
 const k='basecamp-home-layout-v1',start=applyGridLayout(old,reconcileGrid(old,keys,actions),keys,actions);
 const next=applyGridLayout(start,[{id:'c:meals',size:'large'},{id:'a:add-meal',size:'half'}],keys,actions);
 next.widgetPrefs={'c:meals':{fields:['protein'],actions:false},'a:add-meal':{tone:'dark'}};
 const base={alphaStorage:{[k]:JSON.stringify(start),'other-settings':'original'},preferences:{theme:'ocean'}};
 const deviceA={...base,alphaStorage:{...base.alphaStorage,[k]:JSON.stringify(next)}};
 const deviceB={...base,alphaStorage:{...base.alphaStorage,'other-settings':'updated'},preferences:{theme:'forest'}};
 const synced=merge(deviceB,base,deviceA);
 assert.deepEqual(JSON.parse(synced.alphaStorage[k]),next);
 assert.equal(synced.alphaStorage['other-settings'],'updated');
 assert.equal(synced.preferences.theme,'forest');
 assert.deepEqual(merge(deviceA,base,deviceB),synced);
 assert.throws(()=>merge({...deviceB,alphaStorage:{...deviceB.alphaStorage,[k]:JSON.stringify({...start,grid:[]})}},base,deviceA),e=>e.code==='conflict');
});
