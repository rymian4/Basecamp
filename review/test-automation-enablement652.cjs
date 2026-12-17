'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const guide=fs.readFileSync('releases/6.0.52/guide.js','utf8').replaceAll('export ','');
const {GUIDE_CHAPTERS}=new Function(guide+';return {GUIDE_CHAPTERS}')();
const html=fs.readFileSync('intelligence-6.0.52.html','utf8');
const connected=fs.readFileSync('releases/6.0.52/alpha-connected.js','utf8');
test('automations and settings are real guide chapters, with opt-in and draft boundaries',()=>{
 const auto=GUIDE_CHAPTERS.find(c=>c.id==='automations'),settings=GUIDE_CHAPTERS.find(c=>c.id==='settings');
 assert.equal(auto.items.length,4);assert.ok(auto.items.every(r=>r[2]==='automations'));
 assert.match(auto.intro,/optional and off/);assert.match(auto.items[1][1],/Review/);
 assert.ok(settings.items.some(r=>r[2]==='personalize'));assert.ok(settings.items.some(r=>r[2]==='notifications'));assert.ok(settings.items.some(r=>r[2]==='daily-intelligence'));
 assert.match(guide,/\['home','intelligence','automations','settings'\]\.includes\(x\)/);
 assert.match(connected,/msg.type==='automations-open'&&Object.keys\(msg\).length===1/);
 assert.match(html,/e.source!==window.parent\|\|e.origin!==window.location.origin/);
 assert.match(html,/Object.keys\(e.data\).length===1&&e.data.type==='basecamp:intelligence-automations'/);
});
test('direct automation entry requests only a private read, rejects unready and standalone callers',()=>{
 const src=html.slice(html.indexOf('function openAutomationEntry(){'),html.indexOf('function autoControls(){'));
 const events=[],nodes={'context-view':{hidden:false},'view-context':{setAttribute(){}}};
 const ctx={ready:()=>true,inPlannerSheet:true,$:id=>nodes[id],toolsOpen:false,briefingOnly:true,automationOnly:false,autoPanelOpen:false,autoSnapshot:null,autoOriginalConfig:'',readAutoConfig:()=>({}),requestAutomation:r=>events.push(r.op),controls:()=>events.push('controls')};
 const open=vm.runInNewContext(src+';openAutomationEntry',ctx);
 ctx.inPlannerSheet=false;open();assert.deepEqual(events,[]);
 ctx.inPlannerSheet=true;ctx.ready=()=>false;open();assert.deepEqual(events,[]);
 ctx.ready=()=>true;open();assert.deepEqual(events,['get']);assert.equal(ctx.automationOnly,true);assert.equal(ctx.toolsOpen,true);assert.equal(ctx.briefingOnly,false);
 open();assert.deepEqual(events,['get','controls']);ctx.autoSnapshot={};ctx.autoOriginalConfig='{}';open();assert.deepEqual(events,['get','controls','controls','get']);ctx.autoOriginalConfig='different';open();assert.deepEqual(events,['get','controls','controls','get','controls']);
 assert.doesNotMatch(src,/op:'save'|consent:|automationCall\(/);
});
