import test from 'node:test';
import assert from 'node:assert/strict';
import {installUpdates} from '../release-update.js';

const tick=()=>new Promise(resolve=>setImmediate(resolve));
function target(props={}){
 const events={};
 return {...props,addEventListener:(type,fn)=>{events[type]=fn},emit:(type,e)=>events[type](e)};
}
async function fixture({build='6.0.2',latest='6.0.10',hidden=false}={}){
 let now=0;
 const requests=[],navigation=[],timers=new Set(),dialog=target();
 const elements={check:{},dot:{hidden:true},feedback:{hidden:true},status:{},install:{hidden:true,closest:()=>dialog}};
 const doc=target({hidden,getElementById:id=>elements[id.slice('update-'.length)]});
 const api={guard:async()=>true,calls:0,latest};
 const timer=(fn,ms,repeat)=>{const key={fn,ms,at:now+ms,repeat};timers.add(key);return key};
 const advance=async ms=>{
  const stop=now+ms;
  for(;;){
   const next=[...timers].sort((a,b)=>a.at-b.at)[0];
   if(!next||next.at>stop)break;
   now=next.at;
   if(next.repeat)next.at+=next.ms;else timers.delete(next);
   next.fn();await tick();
  }
  now=stop;
 };
 const win=target({
  Date:{now:()=>now},setTimeout:(fn,ms)=>timer(fn,ms,false),clearTimeout:key=>timers.delete(key),
  setInterval:(fn,ms)=>timer(fn,ms,true),
  location:{href:'https://example.test/Basecamp/?bc-open=train&old=1#private',replace:url=>navigation.push(url)},
  fetch:async(url,options)=>{
   requests.push({url,options});
   if(api.offline)throw Error('Offline');
   if(api.stalled)return new Promise((_,reject)=>options.signal.addEventListener('abort',()=>reject(Error('Timed out'))));
   return {ok:!api.failed,redirected:!!api.redirected,text:async()=>api.latest?'<p class="app-build">App build '+api.latest+'</p>':''};
  },
  DOMParser:class{
   parseFromString(html,format){
    assert.equal(format,'text/html');
    return {querySelector:key=>{assert.equal(key,'.app-build');return html?{textContent:html.split('>')[1].split('<')[0]}:null}};
   }
  }
 });
 installUpdates({win,doc,build,canUpdate:()=>{api.calls++;return api.guard()}});
 await tick();
 return Object.assign(api,{doc,win,dialog,requests,navigation,advance,timers,...elements});
}

test('a newer numeric production build only opens on tap and drops launch parameters',async()=>{
 const h=await fixture();
 assert.equal(h.requests.length,1);
 assert.equal(h.install.hidden,false);
 assert.equal(h.dot.hidden,false);
 assert.match(h.status.textContent,/6\.0\.10/);
 assert.equal(h.calls,0);assert.deepEqual(h.navigation,[]);
 const {url,options}=h.requests[0];
 assert.equal(url,'https://example.test/Basecamp/index.html?hub_refresh=0');
 assert.equal(options.cache,'no-store');assert.equal(options.credentials,'omit');
 assert.equal(options.redirect,'error');assert.equal(options.referrerPolicy,'no-referrer');
 await h.advance(250);
 await h.install.onclick();
 assert.equal(h.requests.length,2);
 assert.equal(h.calls,1);
 assert.deepEqual(h.navigation,['https://example.test/Basecamp/index.html?hub_refresh=250&build=6.0.10']);
});

test('legacy, equal, unrecognized and prerelease labels are never installable',async()=>{
 for(const latest of ['5.3.18.22','6.0.2.0','6.1','6.1.0-alpha.11.4','6.0.3?redirect=bad','', '6.0.9007199254740992']){
  const h=await fixture({latest});
  assert.equal(h.dot.hidden,true);assert.equal(h.install.hidden,true);
  await h.install.onclick();assert.deepEqual(h.navigation,[]);assert.equal(h.calls,0);
 }
 const legacy=await fixture({build:'5.3.18.22',latest:'6.0.0'});
 assert.equal(legacy.install.hidden,false);
});

test('visibility, connectivity, page restoration and foreground polling use bounded checks',async()=>{
 const h=await fixture({hidden:true});
 await h.advance(60000);assert.equal(h.requests.length,0);
 h.doc.hidden=false;await h.doc.emit('visibilitychange');await h.win.emit('pageshow');
 assert.equal(h.requests.length,1);
 await h.advance(60000);assert.equal(h.requests.length,2);
 await h.win.emit('online');await h.win.emit('pageshow',{persisted:true});
 assert.equal(h.requests.length,4);
 h.doc.hidden=true;h.doc.emit('visibilitychange');await h.advance(60000);
 assert.equal(h.requests.length,4);assert.deepEqual(h.navigation,[]);
});

test('a changed, withdrawn or unreachable release cannot be installed from a stale notice',async()=>{
 const h=await fixture();
 h.latest='6.0.11';await h.install.onclick();assert.match(h.status.textContent,/6\.0\.11/);
 for(const flag of ['offline','redirected','failed']){
  h[flag]=true;await h.install.onclick();h[flag]=false;
  assert.match(h.status.textContent,/connection/);
 }
 h.latest='6.0.2';await h.install.onclick();
 assert.equal(h.dot.hidden,true);assert.equal(h.install.hidden,true);
 assert.equal(h.calls,0);assert.deepEqual(h.navigation,[]);
});

test('a stalled network check is aborted and overlapping checks are skipped',async()=>{
 const h=await fixture();
 h.stalled=true;
 const pending=h.check.onclick();
 await h.check.onclick();await h.install.onclick();await h.win.emit('online');
 assert.equal(h.requests.length,2);
 assert.equal(h.check.disabled,true);
 await h.advance(12000);await pending;
 assert.ok(h.requests.at(-1).options.signal.aborted);
 assert.equal(h.timers.size,1);assert.equal(h.check.disabled,false);
 h.stalled=false;await h.check.onclick();assert.equal(h.requests.length,3);
 assert.deepEqual(h.navigation,[]);
});

test('unsynced changes, guard errors and switching away during an install never reload',async()=>{
 const h=await fixture();
 h.guard=async()=>'Stop the workout timer first.';await h.install.onclick();
 assert.match(h.status.textContent,/timer/);
 h.guard=async()=>{throw Error()};await h.install.onclick();assert.match(h.status.textContent,/syncing/);
 for(const interrupt of [()=>h.dialog.emit('close'),()=>h.win.emit('pagehide'),()=>{h.doc.hidden=true;h.doc.emit('visibilitychange')}]){
  let resolve;
  h.guard=()=>new Promise(done=>{resolve=done});
  const installing=h.install.onclick();
  await tick();await h.install.onclick();interrupt();resolve(true);await installing;
 }
 assert.equal(h.calls,5);assert.deepEqual(h.navigation,[]);
});

test('visible header button installs directly without opening sync details, and gives visible guard feedback',async()=>{
 const h=await fixture();
 assert.equal(h.dot.hidden,false);assert.equal(h.dot.textContent,'Update app ↑');assert.match(h.dot.title,/6\.0\.10/);
 h.guard=async()=>'Finish syncing your planner before leaving.';await h.dot.onclick();
 assert.deepEqual(h.navigation,[]);assert.equal(h.feedback.hidden,false);assert.match(h.feedback.textContent,/Finish syncing/);
 h.guard=async()=>true;await h.dot.onclick();assert.equal(h.navigation.length,1);
});
