'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const html=fs.readFileSync('integrations-alpha/kroger-catalog.html','utf8'),ui=fs.readFileSync('integrations-alpha/kroger-catalog-ui.mjs','utf8'),app=fs.readFileSync('integrations-alpha/kroger-catalog-app.mjs','utf8');
test('catalog screen includes native forms, accessibility, private endpoint and no browser credential or cart client',()=>{
 for(const id of ['catalog-store-form','catalog-zip','catalog-store','catalog-product-form','catalog-term','catalog-results','catalog-auth','catalog-signout'])assert.match(html,new RegExp('id="'+id+'"'));
 assert.match(html,/role="status" aria-live="polite"/);assert.match(html,/form-action 'none'/);
 assert.match(app,/inMemoryPersistence/);assert.match(app,/basecampKrogerCatalog/);
 assert.doesNotMatch(html+ui+app,/KROGER_CLIENT_SECRET|api\.kroger\.com|localStorage|sessionStorage|innerHTML|op:'cart'/);
 assert.match(ui,/version!==epoch\|\|ticket!==request/);assert.match(ui,/locationId!==target/);assert.match(ui,/consent:true/);
});
class El{
 constructor(){this.children=[];this.hidden=false;this.disabled=false;this.value='';this._text='';this.handlers={};}
 set textContent(v){this._text=String(v);this.children=[]}get textContent(){return this._text+this.children.map(c=>c.textContent).join(' ')}
 append(...els){this.children.push(...els)}replaceChildren(...els){this.children=els;this._text=''}
 addEventListener(name,fn){this.handlers[name]=fn}
 fire(name){return this.handlers[name]?.({preventDefault(){}})}
}
const tick=()=>new Promise(r=>setImmediate(r));
test('mocked sign-in, store and product lookup, unknown values, and stale responses after sign-out',async()=>{
 const {mountCatalog}=await import('../integrations-alpha/kroger-catalog-ui.mjs');
 const elements=new Map(),doc={getElementById(id){if(!elements.has(id))elements.set(id,new El());return elements.get(id)},createElement(){return new El()}},$=id=>doc.getElementById('catalog-'+id);
 let observe,release,delay=false;const calls=[];
 const data={mode:'owner-only-read',locationId:'0007',readAt:'2026-12-18T19:10:00Z',products:[{name:'Cereal',brand:'Brand',aisle:'AISLE 8',items:[{size:'12 oz',regular:3.99,promo:2.79,pickup:true,stock:'HIGH'}]},{name:'Unknown',items:[{regular:null,promo:null,pickup:null,stock:null}]}]};
 mountCatalog({doc,auth:{observe:fn=>{observe=fn;fn(null)},google:async()=>observe({uid:'owner'}),email:async()=>observe({uid:'owner'}),signout:async()=>observe(null)},call:async d=>{
  calls.push(d);if(d.op==='availability')return {available:true,mode:'owner-only-read'};
  if(d.op==='locations')return {mode:'owner-only-read',stores:[{locationId:'0007',name:'Store',address:'Arvada'}]};
  return delay?new Promise(r=>{release=r}):data;
 }});
 await $('google').onclick();await tick();assert.equal($('tools').hidden,false);
 $('zip').value='80004';$('store-form').fire('submit');await tick();
 assert.equal($('store-choice').hidden,false);$('store').value='0007';$('store').fire('change');
 $('term').value='cereal';$('product-form').fire('submit');await tick();
 assert.deepEqual(calls,[{op:'availability'},{op:'locations',consent:true,zip:'80004'},{op:'products',consent:true,locationId:'0007',term:'cereal'}]);
 assert.match($('products').textContent,/\$2\.79/);assert.match($('products').textContent,/Price not returned/);assert.equal($('results').hidden,false);
 delay=true;$('product-form').fire('submit');await tick();await $('signout').onclick();release(data);await tick();
 assert.equal($('results').hidden,true);assert.equal($('products').textContent,'');assert.equal($('tools').hidden,true);
});
test('diagnostic hotfix shows safe provider errors but never arbitrary raw details',async()=>{
 const {catalogErrorMessage}=await import('../integrations-alpha/kroger-catalog-ui.mjs');
 const safe='Kroger rejected the API authorization. Check app credentials, environment, and registered APIs.';
 assert.equal(catalogErrorMessage({code:'functions/unavailable',message:safe}),safe);
 assert.equal(catalogErrorMessage({code:'functions/unavailable',message:'Kroger rejected the request (400).'}),'Kroger rejected the request (400).');
 for(const message of ['raw provider token abc123','Kroger rejected the request (400). secret=abc123','https://api.kroger.com/private?token=abc123'])assert.doesNotMatch(catalogErrorMessage({code:'functions/unavailable',message}),/abc123/);
 assert.doesNotMatch(catalogErrorMessage({code:'functions/permission-denied',message:safe}),/API authorization/);
});
