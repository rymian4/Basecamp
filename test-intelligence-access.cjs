'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('intelligence-access.js','utf8');
const profile=new Map(),events=new Map(),listeners=new Map();
let current,blocked=false,revocations=0;
const anchor={hidden:true},data={getItem(k){if(blocked)throw Error('blocked');return profile.get(k)??null},setItem(k,v){if(blocked)throw Error('blocked');profile.set(k,v)}};
class Modal{
 constructor(){this.find={'#bca-enabled':{checked:false},fieldset:{disabled:false},'.bca-error':{hidden:true,scrollIntoView(){}}};this.events={};this.inputs=['fitness','nutrition','activity','life','goals'].map(value=>({value}));}
 setAttribute(k,v){this[k]=v}
 querySelector(s){return this.find[s]}
 querySelectorAll(s){assert.equal(s,'.bca-category input');return this.inputs}
 addEventListener(name,fn){this.events[name]=fn}
 showModal(){this.open=true}
 close(){this.open=false}
 remove(){this.removed=true}
 select(choice){this.events.click({target:{closest:()=>({dataset:{choice}})}})}
}
const win={localStorage:data,addEventListener:(name,cb)=>listeners.set(name,cb),dispatchEvent:e=>{assert.equal(e.type,'basecamp-access-change');revocations++}};
const document={createElement:()=>new Modal(),getElementById:()=>anchor,body:{appendChild:m=>current=m}};
vm.runInNewContext(source,{window:win,document,Event});
const api=win.BasecampAccess;
const select=async (names,enabled=true)=>{const p=api.edit('A');const master=current.find['#bca-enabled'];master.checked=enabled;master.onchange();for(const el of current.inputs)el.checked=names.includes(el.value);current.select('save');assert.equal(await p,'save');};
(async()=>{
 api.bind(null);assert.equal(api.read('A'),null);assert.equal(await api.request('A',['fitness']),'cancel');
 api.bind('A');assert.equal(anchor.hidden,false);assert.equal(api.read('A'),null);
 await select(['life','fitness']);assert.equal(revocations,1);
 assert.equal(api.read('A').scopes.join(','),'fitness,life');assert.equal(profile.size,1);
 assert.equal(api.read('B'),null);api.bind('B');assert.equal(api.read('B'),null);api.bind('A');
 const key=[...profile.keys()][0],previous=profile.get(key);
 for(const scope of [['unknown'],['constructor'],['fitness'],['activity','activity'],[],null]){
  assert.equal(await api.request('A',scope),'cancel');
 }
 for(const v of ['cancel','once','always']){
  const p=api.request('A',['activity']);assert.ok(current.innerHTML.includes('Share Activity data?'));
  assert.ok(!current.innerHTML.includes('Workouts, schedules'));current.select(v);assert.equal(await p,v);
  if(v!=='always')assert.equal(profile.get(key),previous);
 }
 assert.equal(api.read('A').scopes.join(','),'fitness,activity,life');
 let p=api.request('A',['goals']);api.bind('B');assert.equal(await p,'cancel');api.bind('A');assert.equal(api.read('A').scopes.includes('goals'),false);
 p=api.request('A',['goals']);profile.set(key,previous);listeners.get('storage')({key});assert.equal(await p,'cancel');assert.equal(api.read('A').scopes.join(','),'fitness,life');
 p=api.edit('A');profile.set(key,'invalid');current.select('save');assert.equal(current.find['.bca-error'].hidden,false);current.select('cancel');assert.equal(await p,'cancel');assert.equal(api.read('A'),null);
 for(const v of [{version:0,enabled:true,scopes:[]},{version:1,enabled:'yes',scopes:[]},{version:1,enabled:true,scopes:['unknown']},{version:1,enabled:true,scopes:['life','life']},{version:1,enabled:false,scopes:['activity']},{version:1,enabled:true,scopes:[],extra:true}]){
  profile.set(key,JSON.stringify(v));assert.equal(api.read('A'),null);
 }
 await select([]);assert.equal(api.read('A').enabled,true);assert.equal(api.read('A').scopes.length,0);
 await select(['goals'],false);assert.equal(api.read('A').enabled,false);assert.equal(api.read('A').scopes.length,0);
 blocked=true;assert.equal(api.read('A'),null);p=api.edit('A');current.select('save');assert.equal(current.find['.bca-error'].hidden,false);current.select('cancel');await p;
 assert.equal(await api.request('A',['activity']),'cancel');
 api.bind(null);assert.ok(anchor.hidden);
 for(const fn of ['index.html','classic.html','alpha-connected.html','intelligence-actions.html']){
  const html=fs.readFileSync(fn,'utf8');
  assert.equal(html.match(/id="bc-access-open"/g)?.length,1,fn);
  const access=html.match(/<script\b[^>]*\bsrc="\.\/((?:releases\/\d+\.\d+\.\d+\/)?intelligence-access\.js)(?:\?[^"]*)?"/);
  assert.ok(access,fn);
  assert.equal(fs.readFileSync(access[1],'utf8'),source,fn);
  const controller=html.match(/<script\b[^>]*\bsrc="(?:\.\/)?((?:releases\/\d+\.\d+\.\d+\/)?alpha-connected\.js)(?:\?[^"]*)?"/);
  const entryCode=controller?fs.readFileSync(controller[1],'utf8'):html;
  assert.ok(entryCode.includes('window.BasecampAccess?.bind'),fn);
 }
 console.log('PASS: access dialog defaults, category permissions, one-time grants, revocation, account isolation, storage failures and stale changes.');
})().catch(e=>{console.error(e);process.exitCode=1;});
