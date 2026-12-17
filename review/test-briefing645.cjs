'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const file=fs.readFileSync('releases/6.0.45/briefing.js','utf8').replaceAll('export ','');
const {buildBriefing,readNotices,saveNotices,validNoticeState,installBriefing}=new Function(file+';return {buildBriefing,readNotices,saveNotices,validNoticeState,installBriefing}')();
const date='2026-12-17',row=(id,title,time='',day=date,flags={})=>({date:day,key:id,item:{id,title,time},...flags});
test('morning workout notification is grounded in a real dated workout; empty and rest dates remain honest',()=>{
 const base={date,hour:8},a=buildBriefing({...base,workout:{status:'planned',count:3,title:'Push session'}});
 assert.match(a.headline,/workout is posted/);assert.equal(a.notices[0].detail,'Push session');
 assert.deepEqual(buildBriefing({...base,workout:{status:'planned',count:0}}).notices,[]);
 assert.match(buildBriefing({...base,plannedRest:true}).headline,/rest/);
 assert.match(buildBriefing({...base,workout:{status:'finished',count:5}}).headline,/checked off/);
 assert.match(buildBriefing({...base,hour:20,workout:{status:'planned',count:5}}).headline,/ready whenever/);
});
test('only actually due unfinished tasks and habits notify; later times, missed and completed items do not',()=>{
 const input={date,hour:8,minute:30,tasks:[row('late','Overdue','22:00','2026-12-16'),row('now','Due now','08:30'),row('future','Later','08:31'),row('done','Done','',date,{completed:true})],habits:[row('h','Walk'),row('missed','Missed','',date,{missed:true}),row('h2','Later habit','09:00')],meals:[{status:'eaten'},{status:'planned'}]};
 const snapshot=JSON.stringify(input),a=buildBriefing(input);
 assert.deepEqual(a.notices.map(x=>x.title),['Overdue','Due now','Walk']);assert.equal(a.summary,'3 to-dos left · 2 habits left · 1 meal logged');
 assert.equal(JSON.stringify(input),snapshot);assert.equal(buildBriefing({...input,hour:9}).notices.length,5);
 assert.equal(a.notices[0].id,buildBriefing({...input,hour:10}).notices[0].id);assert.ok(!a.notices[0].id.includes('Overdue'));
});
test('read receipts are per account, per day, opaque and bounded; invalid values are rejected',()=>{
 const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
 const ids=buildBriefing({date,hour:8,tasks:[row('a','Private title'),row('b','Other')]}).notices.map(n=>n.id);
 saveNotices(storage,'one',{date,ids:[ids[0],'secret',ids[0]]});saveNotices(storage,'one',{date,ids:[ids[1]]});
 assert.deepEqual(readNotices(storage,'one'),{date,ids});assert.deepEqual(readNotices(storage,'two'),{date:'',ids:[]});
 assert.ok(![...map.values()].join('').includes('Private title'));
 saveNotices(storage,'one',{date:'2026-12-18',ids});assert.deepEqual(readNotices(storage,'one'),{date:'2026-12-18',ids:[]});
 assert.deepEqual(validNoticeState({date,ids:['workout:2026-12-18:1234567890abcdef']}),{date,ids:[]});
 saveNotices(storage,'one',{date,ids});assert.equal(readNotices(storage,'one').date,'2026-12-18');
 const many=Array.from({length:120},(_,i)=>row('id'+i,'Item '+i));const overflow=buildBriefing({date,hour:8,tasks:many});assert.equal(overflow.notices.length,100);assert.equal(overflow.overflow,20);
});
test('release wires account-bound notifications into the verified native editor, settings and compact mobile shortcut row',()=>{
 const connected=fs.readFileSync('releases/6.0.45/alpha-connected.js','utf8'),guide=fs.readFileSync('releases/6.0.45/guide.js','utf8').replaceAll('export ','');
 const code=connected.slice(connected.indexOf('function mobileScrollEditor('),connected.indexOf('function status(message='));
 const f=new Function(file+'\n'+guide+'\n'+code+';return {releaseBriefingEditor,releaseGuidedEditor}')();
 const editor=JSON.parse(fs.readFileSync('planner-6.0.45.json','utf8')).editor,out=f.releaseBriefingEditor(f.releaseGuidedEditor(editor));
 const script=out.match(/<script id="private-source" type="text\/plain">([\s\S]*?)<\/script>/)[1];assert.doesNotThrow(()=>new vm.Script(script));
 assert.match(out,/id="bc-notices-settings"/);assert.match(out,/htmlParts\.push\(bcBriefing\.markup\(\)\)/);
 assert.match(out,/grid-template-rows:66px/);assert.match(out,/if\(!order\.includes\('briefing'\)\)order\.unshift\('briefing'\)/);
 assert.match(connected,/saveNotices\(localStorage,request.uid,msg\)/);
 assert.match(connected,/postMessage\(\{type:'notices-init',\.\.\.readNotices\(localStorage,request.uid\)\}\)/);
});
