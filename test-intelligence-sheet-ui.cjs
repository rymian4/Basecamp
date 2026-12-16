'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
// The original 5.x planner still needs to interoperate with the current chat client.
const prod=fs.readFileSync('classic.html','utf8'),chat=fs.readFileSync('intelligence-actions.html','utf8'),part=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i);assert.ok(i>=0&&j>i);return s.slice(i+a.length,j)};
const code=part(prod,'// INTELLIGENCE_SHEET_START','// INTELLIGENCE_SHEET_END'),entry=part(chat,'// ENTRY_CONTEXT_START','// ENTRY_CONTEXT_END');
const {embeddedPlanner,intelligenceEmbeddedContext}=new Function(entry+';return {embeddedPlanner,intelligenceEmbeddedContext};')();
const {intelligenceSheetUrl,intelligenceSheetMessage}=new Function(code+';return {intelligenceSheetUrl,intelligenceSheetMessage};')();
const origin='https://example.test',base=origin+'/Basecamp/index.html',url='https://example.test/Basecamp/intelligence-actions.html?from=nutrition&source=planner&return=nutrition';
const embedded=intelligenceSheetUrl(url,base);
assert.equal(embedded.section,'nutrition');assert.equal(embedded.href,url+'&embed=1&build=11.1');
for(const bad of ['https://else.test/Basecamp/intelligence-actions.html?from=nutrition&source=planner&return=nutrition','./alpha.html?from=nutrition&source=planner&return=nutrition',url+'&from=life',url+'&private=secret',url.replace('return=nutrition','return=life'),url.replace('source=planner','source=alpha')])assert.equal(intelligenceSheetUrl(bad,base),null,bad);
assert.equal(embeddedPlanner(new URL(embedded.href).search,embedded.href,base,true),true);
assert.equal(embeddedPlanner(new URL(embedded.href).search,embedded.href,origin+'/Basecamp/',true),true);
const classic=origin+'/Basecamp/classic.html';
assert.equal(embeddedPlanner(new URL(embedded.href).search,embedded.href,classic,true),true);
for(const [href,framed] of [[classic,false],[origin+'/other/classic.html',true],['https://else.test/Basecamp/classic.html',true],[base,false],[origin+'/other.html',true],['https://else.test/Basecamp/index.html',true],['',true]])assert.equal(embeddedPlanner(new URL(embedded.href).search,embedded.href,href,framed),false);
assert.equal(embeddedPlanner('?embed=1&embed=1&source=planner',url,base,true),false);
assert.equal(intelligenceEmbeddedContext({type:'basecamp:intelligence-context',section:'fitness'}),'fitness');
for(const data of [{type:'basecamp:intelligence-context',section:'constructor'},{type:'basecamp:intelligence-context',section:'fitness',notes:'private'},null,[]])assert.equal(intelligenceEmbeddedContext(data),null);
for(const destination of ['train','nutrition','groceries','tasks','habits','life','health','goals'])assert.deepEqual(intelligenceSheetMessage({type:'basecamp:intelligence-navigate',destination}),{type:'basecamp:intelligence-navigate',destination});
for(const data of [{type:'basecamp:intelligence-navigate',destination:'constructor'}, {type:'basecamp:intelligence-navigate',destination:'https://outside.test'}, {type:'basecamp:intelligence-navigate',destination:'train',extra:'private'}, {type:'basecamp:intelligence-close',payload:'private'}, null, []])assert.equal(intelligenceSheetMessage(data),null);
function harness(mobile=true,dialogSupported=true){
 const events={},nav=[],posted=[],assigned=[],classes=new Set(),focus=[];
 class El {constructor(){this.events={};this.hidden=false;}addEventListener(k,f){(this.events[k]??=[]).push(f)}emit(k,e={}){for(const f of this.events[k]||[])f(e);}focus(){focus.push(this);}removeAttribute(k){delete this[k];}}
 const launcher=new El();launcher.href=url;const full=new El(),close=new El(),toggle=new El(),frame=new El();frame.contentWindow={postMessage:(data,origin)=>posted.push({data,origin})};
 const sheet=new El();sheet.open=false;sheet.style={setProperty(k,v){this[k]=v;}};
 if(dialogSupported)sheet.showModal=()=>{sheet.open=true;};
 sheet.close=()=>{sheet.open=false;sheet.emit('close');};
 const doc={documentElement:{dataset:{privateIntelligence:'on'},classList:{add:k=>classes.add(k),remove:k=>classes.delete(k)}},getElementById:id=>({'private-intelligence-launch':launcher,'private-intelligence-sheet':sheet,'private-intelligence-frame':frame,'private-intelligence-close':close,'private-intelligence-full':full,'private-intelligence-toggle':toggle}[id])};
 const win={location:{href:base,origin,assign:u=>assigned.push(u)},innerHeight:844,matchMedia:()=>({matches:mobile}),visualViewport:{height:844,offsetTop:0,addEventListener:(k,f)=>events['viewport:'+k]=f},addEventListener:(k,f)=>events[k]=f};
 new Function('document','window','openBasecampLaunchSection',code+';initializeIntelligenceSheet();')(doc,win,s=>nav.push(s));
 function click(mods={}){let prevented=false;launcher.emit('click',{button:0,preventDefault(){prevented=true;},...mods});return prevented;}
 function message(data,source=frame.contentWindow,from=origin){events.message({data,source,origin:from});}
 return {launcher,full,close,toggle,frame,sheet,doc,win,classes,click,message,events,posted,nav,assigned,focus};
}
const h=harness();assert.equal(h.frame.src,undefined);assert.equal(h.click({ctrlKey:true}),false);assert.equal(h.click(),true);
assert.equal(h.sheet.open,true);assert.equal(h.full.href,url);assert.equal(h.frame.src,embedded.href);assert.ok(h.classes.has('bc-intelligence-sheet-open'));assert.equal(h.sheet.style['--bc-sheet-height'],'793px');
h.frame.emit('load');assert.deepEqual(h.posted.at(-1),{data:{type:'basecamp:intelligence-context',section:'nutrition'},origin});
h.message({type:'basecamp:intelligence-ready'});
h.win.visualViewport.height=480;h.events['viewport:resize']();assert.equal(h.sheet.style['--bc-sheet-height'],'480px');assert.equal(h.sheet.style['--bc-sheet-bottom'],'364px');
h.message({type:'basecamp:intelligence-navigate',destination:'train'},{});h.message({type:'basecamp:intelligence-navigate',destination:'train'},h.frame.contentWindow,'https://else.test');assert.equal(h.sheet.open,true);assert.deepEqual(h.nav,[]);
h.close.emit('click');assert.equal(h.sheet.open,false);assert.equal(h.frame.src,embedded.href);assert.ok(!h.classes.has('bc-intelligence-sheet-open'));assert.equal(h.focus.at(-1),h.launcher);
h.launcher.href=url.replace('from=nutrition','from=fitness').replace('return=nutrition','return=train');h.click();assert.equal(h.frame.src,embedded.href);assert.equal(h.posted.at(-1).data.section,'fitness');
h.message({type:'basecamp:intelligence-navigate',destination:'habits'});assert.equal(h.sheet.open,false);assert.deepEqual(h.nav,['?bc-open=habits']);h.message({type:'basecamp:intelligence-navigate',destination:'train'});assert.deepEqual(h.nav,['?bc-open=habits']);
h.click();h.message({type:'basecamp:intelligence-close'});assert.equal(h.sheet.open,false);
h.doc.documentElement.dataset.privateIntelligence='off';h.toggle.emit('click');assert.equal(h.frame.src,undefined);
const desktop=harness(false);desktop.click();assert.equal(desktop.sheet.style['--bc-sheet-height'],'742px');
assert.equal(harness(true,false).click(),false,'unsupported dialog keeps standalone link');
assert.ok(prod.includes('<iframe id="private-intelligence-frame"')&&!/id="private-intelligence-frame"[^>]*\ssrc=/.test(prod));
assert.ok(chat.includes("status('Pop-up blocked. Use Full page to sign in there."));
console.log('PASS: lazy loading, retained chat on close, viewport/keyboard sizing, close/focus, exact source/origin/route validation, in-place module return, context refresh, opt-out, standalone fallback.');
