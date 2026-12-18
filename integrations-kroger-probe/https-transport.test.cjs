'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {Readable}=require('node:stream'),{EventEmitter}=require('node:events');
const {makeHttpsTransport,USER_AGENT}=require('./https-transport.cjs');
const {createCatalog}=require('./catalog.cjs');
function stub(items,calls=[]){return (url,opts,cb)=>{const req=new EventEmitter();req.end=body=>{calls.push({url,opts,body});const x=items.shift(),res=Readable.from([Buffer.from(x.body)]);res.statusCode=x.status;res.headers=x.headers;process.nextTick(()=>cb(res));};return req}}
test('standard HTTPS client uses honest identity, exact fixed endpoints, normal TLS and no redirects',async()=>{
 const calls=[],events=[];
 const transport=makeHttpsTransport({requestImpl:stub([
  {status:200,headers:{'content-type':'application/json'},body:JSON.stringify({access_token:'fake-token',token_type:'Bearer',expires_in:1200})},
  {status:200,headers:{'content-type':'application/json'},body:JSON.stringify({data:[{locationId:'001',name:'Store'}]})}
 ],calls)});
 const catalog=createCatalog({clientId:'id',clientSecret:'key',fetchImpl:transport,observe:e=>events.push(e)});
 assert.equal((await catalog.locations('80004')).length,1);assert.equal(calls.length,2);
 assert.equal(calls[0].url.pathname,'/v1/connect/oauth2/token');assert.equal(calls[0].opts.headers['Content-Length'],Buffer.byteLength(calls[0].body));assert.equal(calls[1].opts.headers.Authorization,'Bearer fake-token');
 for(const c of calls){assert.equal(c.opts.headers['User-Agent'],USER_AGENT);assert.equal(c.opts.headers['Accept-Encoding'],'identity');assert.equal(c.opts.rejectUnauthorized,undefined);assert.equal(c.url.origin,'https://api.kroger.com');}
 assert.deepEqual(events.map(e=>e.status),[200,200]);assert.doesNotMatch(JSON.stringify(events),/80004|fake-token/);
 await assert.rejects(transport(new URL('https://other.example/v1/locations'),{method:'GET',redirect:'error'}),/Unsupported/);
 await assert.rejects(transport(new URL('https://api.kroger.com/v1/cart'),{method:'GET',redirect:'error'}),/Unsupported/);
});
test('HTML deny response produces only validated edge classification and reference, not raw error content',async()=>{
 const events=[],transport=makeHttpsTransport({requestImpl:stub([
  {status:200,headers:{'content-type':'application/json'},body:JSON.stringify({access_token:'fake-token',token_type:'Bearer',expires_in:1200})},
  {status:403,headers:{'content-type':'text/html',server:'AkamaiGHost'},body:'<html>Access denied. Reference #18.abcdef12.1234abcd.5678abcd<br>secret body</html>'}
 ])});
 const catalog=createCatalog({clientId:'id',clientSecret:'key',fetchImpl:transport,observe:e=>events.push(e)});
 await assert.rejects(catalog.locations('80004'),/rejected the API authorization/);
 assert.deepEqual(events[1],{stage:'locations',status:403,format:'html',edge:'akamai',reference:'18.abcdef12.1234abcd.5678abcd'});
 assert.doesNotMatch(JSON.stringify(events),/secret body|fake-token|80004/);
});
test('redirect returns error rather than following location header',async()=>{
 const calls=[],transport=makeHttpsTransport({requestImpl:stub([{status:302,headers:{location:'https://other.example/'},body:''}],calls)});
 const catalog=createCatalog({clientId:'id',clientSecret:'key',fetchImpl:transport});
 await assert.rejects(catalog.locations('80004'),/rejected the request \(302\)/);assert.equal(calls.length,1);
});
