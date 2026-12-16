// Exercise the connected host with synthetic accounts and frames only.
import assert from 'node:assert/strict';
import test from 'node:test';
import {chatRoute,createAlphaSheet} from '../alpha-sheet.js';

const origin='https://example.test';
const request=(section='home',destination='home')=>({type:'intelligence',section,destination});
const signal=(kind,extra)=>({type:'basecamp:intelligence-'+kind,...extra});
const account=uid=>{
 const posted=[];
 return {uid,ready:true,posted,port:{postMessage:data=>posted.push(data)}};
};
function target(props={}){
 const events={};
 return {...props,addEventListener:(type,fn)=>{events[type]=fn},emit:(type,e)=>events[type](e)};
}
function fixture(t,viewport=true){
 const owner=account('one'),active={value:owner},frames=[],saved=[],returned=[],style={};
 const win=target({innerWidth:390,innerHeight:840,visualViewport:viewport?target({height:800,offsetTop:0}):null});
 const sheet=target({
  open:false,style:{setProperty:(k,v)=>{style[k]=v}},
  showModal(){assert.equal(this.open,false);this.open=true},
  close(){if(this.open){this.open=false;this.emit('close')}}
 });
 const el={'chat-sheet':sheet,'chat-host':{appendChild:frame=>frames.push(frame)},
  'chat-state':{},'chat-notice':{},'chat-load':{},'chat-retry':{},'chat-close':{}};
 const doc={
  getElementById:id=>el[id],
  createElement(tag){
   assert.equal(tag,'iframe');
   const posted=[];
   return {posted,contentWindow:{postMessage:(data,to)=>{assert.equal(to,origin);posted.push(data)}},
    remove(){this.removed=true}};
  }
 };
 const api=createAlphaSheet({win,doc,origin,current:r=>active.value===r,dirty:r=>!!r.dirty,
  onSaved:r=>saved.push(r),onReturn:r=>returned.push(r)});
 t.after(api.reset);
 const open=(data=request(),r=active.value)=>api.open(r,data);
 const send=(data,overrides)=>api.message({origin,source:frames.at(-1)?.contentWindow,data,...overrides});
 return {owner,active,frames,saved,returned,style,win,sheet,el,api,open,send,matches:win.basecampAlphaAccountMatches};
}

test('only section-specific return destinations yield an Alpha sheet URL',()=>{
 const routes={home:['home','goals'],fitness:['train'],nutrition:['nutrition','groceries'],
               health:['health','goals'],life:['life','tasks','habits','groceries']};
 for(const [section,choices] of Object.entries(routes)){
  for(const dest of new Set(Object.values(routes).flat())){
   assert.equal(chatRoute(request(section,dest)),choices.includes(dest)?
    './intelligence-actions.html?from='+section+'&source=planner&return='+dest+'&embed=1&build=11.4&alpha=1':null);
  }
 }
 for(const invalid of [null,[],{},request('constructor'),request('home','home&user=x'),
  {...request(),type:'navigate'},{...request(),data:'private'}])assert.equal(chatRoute(invalid),null);
});

test('only the active ready planner opens a single sheet, with a draft notice when needed',t=>{
 const {owner,frames,sheet,el,api,open}=fixture(t);
 open(request(),account(owner.uid));
 open(request('fitness','tasks'));
 for(const flag of [{ready:false},{saving:true},{broken:true}]){
  Object.assign(owner,{ready:true,saving:false,broken:false},flag);
  open();
 }
 assert.equal(sheet.open,false);assert.equal(frames.length,0);
 owner.broken=false;owner.dirty=true;
 open(request('nutrition','groceries'));open();
 assert.equal(sheet.open,true);assert.equal(frames.length,1);
 assert.equal(frames[0].src,chatRoute(request('nutrition','groceries')));
 assert.equal(frames[0].referrerPolicy,'no-referrer');
 assert.equal(el['chat-notice'].hidden,false);
 assert.match(el['chat-notice'].textContent,/unsaved/i);
 api.annotate(account('two'));assert.equal(el['chat-notice'].hidden,false);
 owner.dirty=false;api.annotate(owner);
 assert.equal(el['chat-notice'].hidden,true);
});

test('only the mounted, same-origin child can signal readiness or trigger an action',t=>{
 const {owner,frames,sheet,el,saved,send,open}=fixture(t);
 open();
 const navigate=signal('navigate',{destination:'train'});
 const rejected=[{origin:'null'},{origin:origin+'.other'},{source:null},{source:{}}];
 for(const wrong of rejected)send(signal('ready'),wrong);
 send(signal('ready',{extra:1}));
 send(signal('close'));send(navigate);send(signal('saved'));
 assert.equal(el['chat-state'].hidden,false);assert.equal(frames[0].posted.length,0);
 assert.ok(sheet.open);
 send(signal('ready'));
 assert.equal(el['chat-state'].hidden,true);
 assert.deepEqual(frames[0].posted,[signal('context',{section:'home'})]);
 for(const wrong of rejected)for(const m of [navigate,signal('close'),signal('saved')])send(m,wrong);
 for(const m of [null,[],{...navigate,uid:'one'},signal('navigate',{destination:'settings'}),
  signal('close',{extra:true}),signal('saved',{data:'text'})])send(m);
 assert.ok(sheet.open);assert.deepEqual(saved,[]);assert.deepEqual(owner.posted,[]);
 send(signal('saved'));assert.deepEqual(saved,[owner]);
});

test('collapse preserves session and accepts late saves, reopening updates context without a reload',t=>{
 const {owner,frames,sheet,saved,returned,send,open,matches}=fixture(t);
 open(request('fitness','train'));send(signal('ready'));send(signal('close'));
 assert.equal(sheet.open,false);assert.deepEqual(returned,[owner]);
 assert.ok(matches(frames[0].contentWindow,owner.uid));
 send(signal('navigate',{destination:'health'}));send(signal('close'));send(signal('saved'));
 assert.deepEqual(owner.posted,[{type:'focus'}]);assert.deepEqual(saved,[owner]);
 open(request('life','tasks'));
 assert.equal(frames.length,1);
 assert.deepEqual(frames[0].posted,[signal('context',{section:'fitness'}),signal('context',{section:'life'})]);
 send(signal('navigate',{destination:'groceries'}));
 assert.equal(sheet.open,false);
 assert.deepEqual(owner.posted,[{type:'focus'},{type:'navigate',destination:'groceries'}]);
 assert.deepEqual(returned,[owner,owner]);
});

test('close button and backdrop restore planner focus, inside clicks leave the sheet open',t=>{
 const {owner,el,open,sheet,send,frames}=fixture(t);
 open();sheet.emit('click',{target:el['chat-host']});assert.ok(sheet.open);
 el['chat-close'].onclick();assert.equal(sheet.open,false);
 send(signal('ready'));assert.deepEqual(frames[0].posted,[]);
 open(request('health','goals'));
 assert.deepEqual(frames[0].posted,[signal('context',{section:'health'})]);
 sheet.emit('click',{target:sheet});assert.equal(sheet.open,false);
 assert.deepEqual(owner.posted,[{type:'focus'},{type:'focus'}]);
});

test('switching accounts and resetting revoke the previous window even if its messages arrive later',t=>{
 const {owner,active,frames,returned,saved,sheet,api,open,send,matches}=fixture(t);
 open();send(signal('ready'));
 const first=frames[0].contentWindow;
 assert.ok(matches(first,owner.uid));
 for(const [source,uid] of [[{},owner.uid],[null,owner.uid],[first,'two'],[first,''],[first,null]])assert.equal(matches(source,uid),false);
 owner.broken=true;assert.equal(matches(first,owner.uid),false);send(signal('saved'));
 owner.broken=false;send(signal('close'));
 active.value=account('two');assert.equal(matches(first,owner.uid),false);send(signal('saved'));
 open();assert.ok(frames[0].removed);assert.equal(frames.length,2);
 const second=frames[1].contentWindow;
 assert.ok(matches(second,'two'));assert.equal(matches(first,'two'),false);
 send(signal('ready'),{source:first});assert.deepEqual(frames[1].posted,[]);
 send(signal('ready'));send(signal('saved'),{source:first});assert.deepEqual(saved,[]);
 api.reset();assert.equal(sheet.open,false);assert.ok(frames[1].removed);
 assert.equal(matches(second,'two'),false);send(signal('saved'));assert.deepEqual(saved,[]);
 assert.deepEqual(returned,[owner]);assert.deepEqual(active.value.posted,[]);
});

test('visual viewport follows keyboard and scrolling, with a desktop fallback',t=>{
 const {win,style,sheet,open}=fixture(t);
 open();assert.deepEqual(style,{'--height':'752px','--bottom':'40px'});
 win.visualViewport.height=501;win.visualViewport.emit('resize');
 assert.deepEqual(style,{'--height':'501px','--bottom':'339px'});
 win.visualViewport.offsetTop=22;win.visualViewport.emit('scroll');
 assert.equal(style['--bottom'],'317px');
 win.innerWidth=1024;win.visualViewport.height=840;win.emit('resize');
 assert.deepEqual(style,{'--height':'739px','--bottom':'0px'});
 sheet.close();win.innerWidth=390;win.emit('resize');assert.equal(style['--height'],'739px');
 const fallback=fixture(t,false);
 fallback.open();assert.deepEqual(fallback.style,{'--height':'789px','--bottom':'0px'});
});
