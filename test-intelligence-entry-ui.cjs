'use strict';
// Run from repo root: node test-intelligence-entry-ui.cjs
// Also accepts strings so the exact prospective GitHub release can be checked.
function runEntryTests(alpha,live){
 const eq=(actual,expected,label)=>{if(JSON.stringify(actual)!==JSON.stringify(expected))throw Error(label+' expected '+JSON.stringify(expected)+', got '+JSON.stringify(actual));};
 const ok=(condition,label)=>{if(!condition)throw Error(label);};
 const part=(s,start,end)=>{const a=s.indexOf(start),b=s.indexOf(end,a);ok(a>=0&&b>a,'missing section '+start);return s.slice(a+start.length,b);};
 const match=alpha.match(/const snapshot=("(?:\\.|[^"\\])*");\s*\/\/ LIVE_ENTRY_START/s);
 ok(match,'embedded sample snapshot');const sample=JSON.parse(match[1]);
 ok(alpha.includes('sandbox="allow-scripts allow-modals allow-forms"'),'sample sandbox unchanged');
 ok(sample.includes("connect-src 'none'"),'sample still cannot connect to backend');
 ok(!sample.includes("firebase-functions.js")&&!sample.includes("intelligence-actions.html?from="),'sample cannot access authenticated provider');
 const contextCode=part(live,'// ENTRY_CONTEXT_START','// ENTRY_CONTEXT_END');
 const {entrySection,returnToPreview,canReturnThroughHistory,ENTRY_CONTEXTS}=new Function(contextCode+';return {entrySection,returnToPreview,canReturnThroughHistory,ENTRY_CONTEXTS};')();
 const sections=['home','fitness','nutrition','health','life'];
 for(const section of sections){
  eq(entrySection('?from='+section),section,'read scope');
  eq(returnToPreview(section),'./alpha.html?build=10.10.1&section='+section,'safe return link');
  eq(ENTRY_CONTEXTS[section].prompts.length,4,'four starter prompts');
 }
 for(const search of ['?from=constructor','?from=__proto__','?from=https://attacker.test','?from=fitness&from=nutrition','?from=%3Cscript%3E',''])eq(entrySection(search),'home','reject unknown/duplicate section');
 const liveURL='https://example.test/Basecamp/intelligence-actions.html?from=fitness';
 eq(canReturnThroughHistory('https://example.test/Basecamp/alpha.html?section=fitness&build=10.10',liveURL,2,'fitness'),true,'same-origin known return history');
 for(const ref of ['https://else.test/Basecamp/alpha.html?section=fitness','https://example.test/Basecamp/other.html?section=fitness','https://example.test/Basecamp/alpha.html?section=nutrition','https://example.test/Basecamp/alpha.html?section=fitness&section=fitness',''])eq(canReturnThroughHistory(ref,liveURL,2,'fitness'),false,'no unexpected history return');
 eq(canReturnThroughHistory('https://example.test/Basecamp/alpha.html?section=fitness',liveURL,1,'fitness'),false,'new tab falls back to route');
 // Run the exact outer wrapper bridge with fake DOM/window, no account or real planner.
 const bridge=part(alpha,'// LIVE_ENTRY_START','// LIVE_ENTRY_END');
 function parentHarness(query){
  const events={},posted=[],navigated=[],replaced=[],listeners={};
  const frame={contentWindow:{postMessage:(data,origin)=>posted.push({data,origin})},addEventListener:(k,f)=>events[k]=f};
  const link={addEventListener:(k,f)=>listeners[k]=f},reset={},buttons=['desktop','phone'].map(v=>({dataset:{previewSize:v},setAttribute(k,x){this[k]=x;}}));
  const doc={body:{dataset:{}},getElementById:id=>({demo:frame,'preview-live':link,reset}[id]),querySelectorAll:()=>buttons};
  const win={location:{search:query,href:'https://example.test/Basecamp/alpha.html'+query,assign:url=>navigated.push(url)},history:{replaceState:(_state,_unused,url)=>replaced.push(url)},addEventListener:(k,f)=>events[k]=f};
  new Function('document','window','snapshot',bridge)(doc,win,sample);
  const message=(data,source=frame.contentWindow,origin='null')=>events.message({data,source,origin});
  return{frame,link,reset,buttons,doc,events,posted,navigated,replaced,message,listeners};
 }
 const parent=parentHarness('?build=10.10.1&section=nutrition&size=phone');
 eq(parent.link.href,'./intelligence-actions.html?from=nutrition','context-aware initial link');
 eq(parent.doc.body.dataset.viewport,'phone','restore preview size');
 parent.message({type:'basecamp:section',section:'home'});
 eq(parent.link.href,'./intelligence-actions.html?from=nutrition','ignore startup section race');
 parent.events.load();
 eq(parent.posted.at(-1),{data:{type:'basecamp:focus-section',section:'nutrition'},origin:'*'},'restore only allowlisted section');
 for(const [data,source,origin] of [
  [{type:'basecamp:open-live-intelligence',section:'life'}, {},'null'],
  [{type:'basecamp:open-live-intelligence',section:'life'},parent.frame.contentWindow,'https://example.test'],
  [{type:'basecamp:open-live-intelligence',section:'__proto__'},parent.frame.contentWindow,'null'],
  [{type:'basecamp:open-live-intelligence',section:'life',meal:'private'},parent.frame.contentWindow,'null'],
  ['basecamp:open-live-sample-chat',parent.frame.contentWindow,'null']
 ])parent.message(data,source,origin);
 eq(parent.navigated,[],'reject forged, legacy and overbroad messages');
 for(const section of sections){
  parent.message({type:'basecamp:section',section});
  eq(parent.link.href,'./intelligence-actions.html?from='+section,'update link for '+section);
 }
 parent.message({type:'basecamp:open-live-intelligence',section:'fitness'});
 eq(parent.navigated.at(-1),'./intelligence-actions.html?from=fitness','live launch carries section only');
 eq(new URL(parent.replaced.at(-1)).searchParams.get('section'),'fitness','record return module in parent URL');
 eq(new URL(parent.replaced.at(-1)).searchParams.get('size'),'phone','preserve viewport size');
 parent.message({type:'basecamp:section',section:'health'});
 let prevented=false;parent.listeners.click({preventDefault(){prevented=true;},button:0});
 ok(prevented,'normal click uses parent navigation');
 eq(parent.navigated.at(-1),'./intelligence-actions.html?from=health','parent header live launch matches current section');
 parent.reset.onclick();parent.events.load();
 eq(parent.posted.at(-1).data.section,'home','reset home');
 eq(parentHarness('?section=constructor').link.href,'./intelligence-actions.html?from=home','invalid parent hint falls back');
 // Sample receives only the parent restoration event.
 const childBridge=part(sample,'// SAMPLE_ENTRY_START','// SAMPLE_ENTRY_END');
 const childEvents={},routed=[],childPosted=[];
 let current='home';
 const childParent={postMessage:(data,origin)=>childPosted.push({data,origin})};
 const childWindow={parent:childParent,addEventListener:(k,f)=>childEvents[k]=f};
 const route=key=>{current=key;routed.push(key);};
 new Function('window','currentSource','showTab','openProgress',childBridge)(childWindow,()=>current,key=>route(({home:'home',workouts:'fitness',menu:'nutrition',lists:'life'})[key]),key=>route(key));
 for(const section of sections)childEvents.message({source:childParent,data:{type:'basecamp:focus-section',section}});
 eq(routed,['fitness','nutrition','health','life'],'restore each sample module');
 eq(childPosted.at(-1),{data:{type:'basecamp:section',section:'life'},origin:'*'},'sample shares section only');
 const previous=routed.length;
 childEvents.message({source:{},data:{type:'basecamp:focus-section',section:'home'}});
 childEvents.message({source:childParent,data:{type:'basecamp:focus-section',section:'constructor'}});
 childEvents.message({source:childParent,data:{type:'basecamp:focus-section',section:'home',anything:'private'}});
 eq(routed.length,previous,'ignore invalid parent focus events');
 return 'PASS: contextual entry hints, exact live return route, sandbox source/origin checks, forged-message rejection, all section launches and returns, no sample record transfer.';
}
if(typeof require==='function'&&typeof module!=='undefined'&&require.main===module){
 const fs=require('node:fs');console.log(runEntryTests(fs.readFileSync('alpha.html','utf8'),fs.readFileSync('intelligence-actions.html','utf8')));
}
if(typeof module!=='undefined')module.exports={runEntryTests};
