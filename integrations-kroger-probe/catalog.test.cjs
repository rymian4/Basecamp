'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createCatalog,locationRows,productRows}=require('./catalog.cjs');
const json=(x,status=200)=>new Response(JSON.stringify(x),{status});
const creds={clientId:'fake-client-id',clientSecret:'fake-client-secret'};
test('client credentials, fixed endpoints, scoped store and encoded query; token reused',async()=>{
 const calls=[];
 const catalog=createCatalog({...creds,fetchImpl:async(u,o)=>{calls.push([u,o]);
  if(u.pathname.endsWith('/token'))return json({access_token:'fake-token',token_type:'Bearer',expires_in:1800});
  if(u.pathname.endsWith('/locations'))return json({data:[{locationId:'00600001',name:'Store',chain:'KINGSOOPERS',address:{addressLine1:'1 Main',city:'City',state:'CO'}}]});
  return json({data:[{productId:'0001',description:'Milk',items:[{size:'1 gal',price:{regular:3.99,promo:2.99},fulfillment:{curbside:true}}]}]});
 }});
 const stores=await catalog.locations('80001');const products=await catalog.products(stores[0].locationId,'milk & eggs');
 assert.equal(stores[0].locationId,'00600001');assert.equal(products[0].items[0].regular,3.99);
 assert.equal(calls.length,3);assert.equal(calls[0][0].href,'https://api.kroger.com/v1/connect/oauth2/token');
 assert.equal(calls[0][1].method,'POST');assert.equal(new URLSearchParams(calls[0][1].body).get('scope'),'product.compact');
 assert.equal(calls[1][0].searchParams.get('filter.zipCode.near'),'80001');assert.equal(calls[2][0].searchParams.get('filter.locationId'),'00600001');assert.equal(calls[2][0].searchParams.get('filter.term'),'milk & eggs');
 for(const [url,options] of calls){assert.equal(url.origin,'https://api.kroger.com');assert.equal(options.redirect,'error');assert.ok(options.signal);}
 assert.equal(calls[2][1].headers.Authorization,'Bearer fake-token');
});
test('invalid inputs stop before auth; provider errors do not leak raw body or credentials',async()=>{
 let count=0;const catalog=createCatalog({...creds,fetchImpl:async()=>{count++;return json({secret:'fake-client-secret'},403)}});
 await assert.rejects(catalog.locations('address'),/ZIP/);await assert.rejects(catalog.products('https://evil.test','milk'),/store/);assert.equal(count,0);
 await assert.rejects(catalog.locations('80001'),e=>/rejected the API authorization/.test(e.message)&&!e.message.includes('fake-client-secret'));assert.equal(count,1);
 assert.throws(()=>createCatalog({...creds,clientId:'bad:id'}));
});
test('unknown prices and fulfillment remain unknown; leading-zero IDs and variants preserved',()=>{
 const [p]=productRows({data:[{productId:'00001',description:'Milk',items:[{size:'1 gal',price:{regular:-1,promo:'2.99'}},{size:'1 qt',price:{regular:0},fulfillment:{curbside:false}}]}]});
 assert.equal(p.productId,'00001');assert.deepEqual(p.items[0],{size:'1 gal',regular:null,promo:null,pickup:null,stock:null});assert.equal(p.items[1].regular,0);assert.equal(p.items[1].pickup,false);
 assert.deepEqual(locationRows({data:[{locationId:'',name:'bad'}]}),[]);assert.throws(()=>productRows({unexpected:true}));
});
test('malformed or expired token, huge body, redirect/network error and 429 fail safely',async()=>{
 for(const [response,pattern] of [[json({access_token:'bad',token_type:'Bearer',expires_in:0}),/invalid application token/],[json({},429),/limit reached/],[new Response('x'.repeat(2000001)),/exceeded/]]){
  const catalog=createCatalog({...creds,fetchImpl:async()=>response});await assert.rejects(catalog.locations('80001'),pattern);
 }
 const network=createCatalog({...creds,fetchImpl:async()=>{throw Error('private provider data')}});await assert.rejects(network.locations('80001'),e=>/failed or timed out/.test(e.message)&&!e.message.includes('private provider data'));
});
test('expired application token is renewed before product request',async()=>{
 let now=0,auths=0;const catalog=createCatalog({...creds,clock:()=>now,fetchImpl:async(u)=>u.pathname.endsWith('/token')?json({access_token:'token'+(++auths),token_type:'Bearer',expires_in:60}):json({data:[]})});
 await catalog.locations('80001');now=61000;await catalog.products('001','milk');assert.equal(auths,2);
});
test('runtime diagnostics expose only fixed stage/status and response format, never secrets, tokens, search, headers or response body',async()=>{
 const events=[];const catalog=createCatalog({...creds,observe:e=>events.push(e),fetchImpl:async u=>u.pathname.endsWith('/token')?new Response(JSON.stringify({access_token:'private-token',token_type:'Bearer',expires_in:1800}),{headers:{'Content-Type':'application/json'}}):new Response('<html>private provider error</html>',{status:403,headers:{'Content-Type':'text/html'}})});
 await assert.rejects(catalog.locations('80004'),/rejected the API authorization/);
 assert.deepEqual(events,[{stage:'oauth-token',status:200,format:'json'},{stage:'locations',status:403,format:'html'}]);
 assert.doesNotMatch(JSON.stringify(events),/80004|private|fake-client/);
 const fails=[];const network=createCatalog({...creds,observe:e=>fails.push(e),fetchImpl:async()=>{throw new Error('private transport credentials')}});
 await assert.rejects(network.locations('80004'),/failed or timed out/);
 assert.deepEqual(fails,[{stage:'oauth-token',status:null,format:'transport'}]);
});
