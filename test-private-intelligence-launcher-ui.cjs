'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
// The original 5.x planner still needs to interoperate with the current chat client.
const prod=fs.readFileSync('classic.html','utf8'),chat=fs.readFileSync('intelligence-actions.html','utf8');
const part=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i);assert.ok(i>=0&&j>i,a);return s.slice(i+a.length,j);};
const code=part(prod,'// PRIVATE_INTELLIGENCE_START','// PRIVATE_INTELLIGENCE_END');
const entry=part(chat,'// ENTRY_CONTEXT_START','// ENTRY_CONTEXT_END');
const {entrySection,plannerEntryReturn}=new Function(entry+';return {entrySection,plannerEntryReturn};')();
const {privateIntelligencePreference,privateIntelligenceContext,privateIntelligenceUrl,PRIVATE_INTELLIGENCE_KEY}=new Function(code+';return {privateIntelligencePreference,privateIntelligenceContext,privateIntelligenceUrl,PRIVATE_INTELLIGENCE_KEY};')();
assert.ok(prod.includes('id="private-intelligence-launch"'));
assert.ok(prod.includes('target="_blank" rel="noopener noreferrer" hidden><svg'));
assert.ok(prod.includes('refreshAppNavigation(id);refreshPrivateIntelligenceLink(id);'));
assert.ok(prod.includes("renderProgressPage();refreshPrivateIntelligenceLink('progress');"));
assert.ok(!/fetch\(|firebase|signIn|transaction|savePlanner|applyCloudPlanner/.test(code));
for(const [search,stored,enabled,change] of [
 ['',null,false,null],['', '1',true,null],['?bc-intelligence=1',null,true,'1'],
 ['?bc-intelligence=0','1',false,'0'],['?bc-intelligence=constructor','1',false,null],
 ['?bc-intelligence=1&bc-intelligence=0','1',false,null],['?bc-open=train',null,false,null]
 ])assert.deepEqual(privateIntelligencePreference(search,stored),{enabled,change});
const cases=[
 ['home','overview',false,false,false,'home','home'],
 ['workouts','overview',false,false,false,'fitness','train'],
 ['history','overview',false,false,false,'fitness','train'],
 ['menu','overview',false,false,false,'nutrition','nutrition'],
 ['prep','overview',false,false,false,'nutrition','nutrition'],
 ['groceries','overview',false,false,false,'nutrition','groceries'],
 ['groceries','overview',false,false,true,'life','groceries'],
 ['todos','overview',false,false,false,'life','tasks'],
 ['todos','overview',true,false,false,'life','habits'],
 ['todos','overview',false,true,false,'life','life'],
 ['custom-list','overview',false,true,false,'life','life'],
 ['progress','health',false,false,false,'health','health'],
 ['progress','goals',false,false,false,'home','goals'],
 ['progress','reviews',false,false,false,'home','home']
 ];
for(const [panel,progress,habit,custom,groceries,section,destination] of cases){
 const ctx=privateIntelligenceContext(panel,progress,habit,custom,groceries);
 assert.deepEqual(ctx,{section,destination});
 const u=new URL(privateIntelligenceUrl(ctx),'https://example.test/Basecamp/index.html');
 assert.equal(u.origin,'https://example.test');assert.equal(u.pathname,'/Basecamp/intelligence-actions.html');
 assert.deepEqual([...u.searchParams],[['from',section],['source','planner'],['return',destination]]);
 assert.equal(entrySection(u.search),section);const ret=plannerEntryReturn(u.search,section);
 const v=new URL(ret.href,u.href);assert.equal(v.pathname,'/Basecamp/index.html');assert.deepEqual([...v.searchParams],[['bc-open',destination],['bc-intelligence','1'],['build','6.0.0']]);
}
assert.equal(privateIntelligenceUrl({section:'https://outside.test',destination:'train'}),'./intelligence-actions.html?from=home&source=planner&return=home');
assert.equal(privateIntelligenceUrl({section:'fitness',destination:'train&password=abc'}),'./intelligence-actions.html?from=home&source=planner&return=home');
assert.equal(plannerEntryReturn('?from=fitness','fitness'),null);
assert.equal(plannerEntryReturn('?source=planner&source=alpha&return=train','fitness'),null);
assert.equal(plannerEntryReturn('?source=planner&return=../evil','fitness').href,'./index.html?bc-open=train&bc-intelligence=1&build=6.0.0');
assert.equal(plannerEntryReturn('?source=planner&return=groceries&return=habits','life').href,'./index.html?bc-open=life&bc-intelligence=1&build=6.0.0');
// Execute the exact classic UI preference/launcher implementation with a mocked local browser.
function harness(search,storage=new Map(),deny=false){
 const calls=[],history=[],link={hidden:true,removeAttribute(k){delete this[k]}},toggle={hidden:false,setAttribute(k,v){this[k]=v}},active={id:'home'},doc={documentElement:{dataset:{}},getElementById:id=>({'private-intelligence-launch':link,'private-intelligence-toggle':toggle}[id]),querySelector:()=>active};
 const win={location:{search,href:'https://example.test/Basecamp/index.html'+search},history:{replaceState(_a,_b,url){history.push(url);win.location.href=url;win.location.search=new URL(url).search;}}};
 const local={getItem(k){if(deny)throw Error('denied');return storage.get(k)??null;},setItem(k,v){if(deny)throw Error('denied');calls.push(['set',k,v]);storage.set(k,v);},removeItem(k){if(deny)throw Error('denied');calls.push(['delete',k]);storage.delete(k);}};
 const helpers=new Function('document','window','localStorage','progressView','todoListScope','listsGroceries',code+';initializePrivateIntelligence();return {refreshPrivateIntelligenceLink};')(doc,win,local,'health','',false);
 return{calls,history,link,toggle,active,doc,win,storage,...helpers};
}
const normal=harness('?bc-open=train');
assert.equal(normal.link.hidden,true);assert.equal(normal.toggle.hidden,false);assert.equal(normal.toggle.textContent,'Enable Intelligence preview');assert.equal(normal.toggle['aria-pressed'],'false');assert.deepEqual(normal.calls,[]);assert.deepEqual(normal.history,[]);
normal.toggle.onclick();assert.equal(normal.link.hidden,false);assert.equal(normal.toggle.textContent,'Hide Intelligence preview');assert.equal(normal.toggle['aria-pressed'],'true');assert.deepEqual(normal.calls,[['set',PRIVATE_INTELLIGENCE_KEY,'1']]);
const phoneReload=harness('',normal.storage);assert.equal(phoneReload.link.hidden,false);phoneReload.toggle.onclick();assert.equal(phoneReload.link.hidden,true);assert.equal(phoneReload.toggle.textContent,'Enable Intelligence preview');assert.equal(phoneReload.toggle['aria-pressed'],'false');assert.equal(harness('',normal.storage).link.hidden,true);
const enabled=harness('?bc-open=train&bc-intelligence=1&build=5.3.18.22');
assert.equal(enabled.link.hidden,false);assert.equal(enabled.toggle.hidden,false);assert.equal(enabled.doc.documentElement.dataset.privateIntelligence,'on');
assert.deepEqual(enabled.calls,[['set',PRIVATE_INTELLIGENCE_KEY,'1']]);assert.equal(new URL(enabled.history[0]).search,'?bc-open=train&build=5.3.18.22');
enabled.refreshPrivateIntelligenceLink('workouts');assert.equal(enabled.link.href,'./intelligence-actions.html?from=fitness&source=planner&return=train');
enabled.refreshPrivateIntelligenceLink('progress');assert.equal(enabled.link.href,'./intelligence-actions.html?from=health&source=planner&return=health');
const reloaded=harness('',enabled.storage);assert.equal(reloaded.link.hidden,false);assert.deepEqual(reloaded.calls,[]);
reloaded.toggle.onclick();assert.equal(reloaded.link.hidden,true);assert.equal(reloaded.toggle.hidden,false);assert.equal(reloaded.link.href,undefined);assert.equal(enabled.storage.has(PRIVATE_INTELLIGENCE_KEY),false);
assert.equal(harness('',enabled.storage).link.hidden,true);
assert.equal(harness('?bc-intelligence=0',new Map([[PRIVATE_INTELLIGENCE_KEY,'1']])).link.hidden,true);
assert.equal(harness('?bc-intelligence=1',new Map(),true).link.hidden,false);
assert.equal(harness('',new Map(),true).link.hidden,true);
const blocked=harness('',new Map(),true);blocked.toggle.onclick();assert.equal(blocked.link.hidden,false);blocked.toggle.onclick();assert.equal(blocked.link.hidden,true);
assert.ok(prod.includes('id="private-intelligence-toggle" aria-pressed="false"'));
console.log('PASS: Settings on/off and reload, URL opt-in, denied storage, hidden by default, section-aware private header links and exact safe live-planner round trips.');
