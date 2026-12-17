'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const build='6.0.14',index=fs.readFileSync('index.html','utf8'),script=fs.readFileSync('releases/'+build+'/alpha-connected.js','utf8');
const {editor}=JSON.parse(fs.readFileSync('planner-'+build+'.json','utf8'));
assert.equal(crypto.createHash('sha256').update(editor).digest('hex'),index.match(/data-editor-hash="([^"]+)"/)[1]);
const transforms=script.slice(script.indexOf('function mobileScrollEditor('),script.indexOf('async function releaseEditor('));
const transformed=new Function(transforms+"return (editor)=>releaseListHeadersEditor(releaseSettingsEditor(mobileScrollEditor(editor),'6.0.14'));")()(editor);
function verify(assert,transformed){
 const s=transformed.slice(transformed.indexOf('function bcRefreshListHeader(){'),transformed.indexOf('function a761RefreshReturn(){'));
 const el=(text='',hidden=false)=>{
  const attributes=new Map(),classes=new Set();
  return {textContent:text,hidden,attributes,classes,onclick:null,firstElementChild:null,
   setAttribute:(k,v)=>attributes.set(k,v),getAttribute:k=>attributes.get(k)||null,removeAttribute:k=>attributes.delete(k),
   classList:{add:k=>classes.add(k),remove:k=>classes.delete(k),contains:k=>classes.has(k)}};
 };
 const root=el(),returnRow=el(),returnButton=el('\u2039 Life \u00b7 Overview'),edit=el('Edit list',false);
 returnButton.setAttribute('aria-label','Back to Life overview');
 const make=(id,actions)=>{const row=el(),back=el('\u2039 All lists');row.firstElementChild=back;row.children=[back,...actions];return {id,row,back,querySelector:()=>row};};
 const pin=el('Pin to Home'),grocery=make('groceries',[pin]),custom=make('custom-list',[el('Pin to Home'),el('Edit list')]),todo=make('todos',[edit]);
 let current=grocery,trailClicks=0,listClicks=0;
 const doc={getElementById:id=>({'planner-content':root,'a761-return-row':returnRow,'a761-return-button':returnButton,'todo-list-edit':edit})[id],querySelector:()=>current};
 const refresh=new Function('document','a761GoBack','openListsOverview',s+';return bcRefreshListHeader;')(doc,()=>trailClicks++,()=>listClicks++);
 refresh();assert.equal(grocery.back.textContent,returnButton.textContent);assert.equal(grocery.back.getAttribute('aria-label'),'Back to Life overview');assert.ok(root.classes.has('bc-inline-list-return'));assert.equal(grocery.row.getAttribute('data-bc-compact-header'),'true');assert.equal(grocery.row.children[1],pin);grocery.back.onclick();assert.equal(trailClicks,1);
 // Repin and regenerate the list: action nodes are never replaced by this helper.
 pin.textContent='Unpin Home';refresh();assert.equal(grocery.row.children[1],pin);assert.equal(pin.textContent,'Unpin Home');
 current=custom;refresh();assert.equal(custom.row.children.length,3);assert.ok(root.classes.has('bc-inline-list-return'));
 current=make('custom-list',[el('Unpin Home'),el('Edit list')]);refresh();assert.equal(current.back.textContent,returnButton.textContent);current.back.onclick();assert.equal(trailClicks,2);
 current=todo;refresh();assert.ok(root.classes.has('bc-inline-list-return'));
 edit.hidden=true;refresh();assert.ok(!root.classes.has('bc-inline-list-return'));assert.equal(todo.row.getAttribute('data-bc-compact-header'),null);
 current=grocery;returnRow.hidden=true;refresh();assert.ok(!root.classes.has('bc-inline-list-return'));assert.equal(grocery.back.textContent,'\u2039 All lists');grocery.back.onclick();assert.equal(listClicks,1);
 grocery.row.hidden=true;returnRow.hidden=false;refresh();assert.ok(!root.classes.has('bc-inline-list-return'));assert.equal(grocery.row.getAttribute('data-bc-compact-header'),null);
 current={id:'workouts',querySelector:()=>null};refresh();assert.ok(!root.classes.has('bc-inline-list-return'));
 current={id:'home',querySelector:()=>null};refresh();assert.ok(!root.classes.has('bc-inline-list-return'));
 assert.ok(transformed.includes('bc-inline-list-return>#a761-return-row{display:none!important}'));
 assert.ok(transformed.includes('min-height:44px'));
 assert.ok(transformed.includes("control.closest('#a761-return-row,[data-bc-inline-back=\"true\"]')"));
 assert.ok(transformed.includes('bindCustomListRows(root);\n bcRefreshListHeader();'));
 assert.equal((transformed.match(/id="bc-release-list-header"/g)||[]).length,1);
 assert.equal((transformed.match(/id="release-sync"/g)||[]).length,1);
 assert.ok(transformed.includes('App build 6.0.14'));
 assert.ok(transformed.includes('id="bc-mobile-scroll"'));
}
verify(assert,transformed);
console.log('PASS: grocery, custom list and editable tasks share one navigation row; back trail, regenerated actions, direct entry, hidden cases, build and mobile scroll preserved.');
