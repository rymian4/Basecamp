import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CALLBACKS,RESOURCE,ISSUER,SCOPE,OAuthError} from './oauth.mjs';
import {firebaseIdentity} from './identity.mjs';
import {fixture,owner,other} from './test-fixture.mjs';
const error=code=>e=>e instanceof OAuthError&&e.code===code;
test('both providers link independently, no records or identity exposed in tokens or tool output',async()=>{
 const f=fixture(),a=await f.connect('chatgpt',owner,['fitness']),b=await f.connect('claude',owner,['life','wellness']);
 const aa=await f.oauth.access(a.tokens.access_token),bb=await f.oauth.access(b.tokens.access_token);
 assert.deepEqual(aa.selectedCategories,['fitness']);assert.deepEqual(bb.selectedCategories,['life','wellness']);assert.equal(aa.provider,'chatgpt');assert.equal(bb.provider,'claude');assert.equal(aa.realDataEnabled,false);assert.equal(aa.writesEnabled,false);assert.deepEqual(aa.permissions,[SCOPE]);assert.doesNotMatch(JSON.stringify(aa),/fixture-owner|owner@example/);
 assert.ok([...f.data.values()].every(r=>!JSON.stringify(r).includes(a.tokens.access_token)&&!JSON.stringify(r).includes(a.tokens.refresh_token)));
 assert.equal((await f.oauth.status(owner)).filter(x=>x.linked).length,2);
 assert.equal((await f.oauth.status(other)).some(x=>x.linked),false);
});
test('DCR rejects arbitrary redirect and client authentication, not arbitrary metadata fetch',()=>{
 const f=fixture();
 for(const x of [{redirect_uris:['https://evil.invalid/callback']},{redirect_uris:[CALLBACKS.claude,CALLBACKS.chatgpt]},{redirect_uris:[CALLBACKS.chatgpt],token_endpoint_auth_method:'client_secret_post'},{redirect_uris:[CALLBACKS.chatgpt],scope:'read:all'}])assert.throws(()=>f.oauth.register(x),OAuthError);
 assert.equal(f.data.size,0);
});
test('authorize binds exact redirect, audience, PKCE S256, state and scope; no anonymous storage writes',()=>{
 const f=fixture(),id=f.register('chatgpt');
 for(const over of [{redirect_uri:CALLBACKS.claude},{resource:ISSUER},{resource:ISSUER+'/mcp'},{code_challenge_method:'plain'},{state:''},{scope:'life:read'},{client_id:'forged'}])assert.throws(()=>f.start('chatgpt',id,over),OAuthError);
 assert.ok(f.start('chatgpt',id).request);assert.equal(f.data.size,0);
});
test('authorization code single-use under concurrency and wrong PKCE, resource, or client never consume it',async()=>{
 const f=fixture(),req=await f.approve('chatgpt');
 await assert.rejects(f.oauth.token({...req,code_verifier:'x'.repeat(64)}),error('invalid_grant'));
 await assert.rejects(f.oauth.token({...req,resource:ISSUER}),error('invalid_request'));
 await assert.rejects(f.oauth.token({...req,client_id:f.register('chatgpt')}),error('invalid_grant'));
 const results=await Promise.allSettled([f.oauth.token(req),f.oauth.token(req)]);
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
 await assert.rejects(f.oauth.token(req),error('invalid_grant'));
});
test('denial, bad categories, and consent replay fail closed',async()=>{
 const f=fixture(),s=f.start('claude');
 await assert.rejects(f.oauth.decide(s.request,owner,true,['life','life']),OAuthError);
 await assert.rejects(f.oauth.decide(s.request,owner,true,['private']),OAuthError);
 const deny=await f.oauth.decide(s.request,owner,false,[]);assert.match(deny.redirect,/error=access_denied/);
 await assert.rejects(f.oauth.decide(s.request,owner,true,['life']),OAuthError);
 assert.equal((await f.oauth.status(owner)).some(x=>x.linked),false);
});
test('request, code and access expiration; refresh rotates; no unlimited lifetime',async()=>{
 const f=fixture(),s=f.start('claude');f.advance(11*60000);await assert.rejects(f.oauth.decide(s.request,owner,true,[]),OAuthError);
 const req=await f.approve('chatgpt');f.advance(3*60000);await assert.rejects(f.oauth.token(req),error('invalid_grant'));
 const c=await f.connect('chatgpt');f.advance(11*60000);await assert.rejects(f.oauth.access(c.tokens.access_token),error('invalid_token'));
 const refresh={client_id:c.req.client_id,grant_type:'refresh_token',refresh_token:c.tokens.refresh_token,resource:RESOURCE};
 const rr=await Promise.allSettled([f.oauth.token(refresh),f.oauth.token(refresh)]);assert.equal(rr.filter(x=>x.status==='fulfilled').length,1);const t=rr.find(x=>x.status==='fulfilled').value;
 await f.oauth.access(t.access_token);await assert.rejects(f.oauth.token(refresh),error('invalid_grant'));
 f.advance(31*86400000);await assert.rejects(f.oauth.token({...refresh,refresh_token:t.refresh_token}),error('invalid_grant'));
});
test('disconnect and OAuth revocation isolate providers and accounts',async()=>{
 const f=fixture(),a=await f.connect('chatgpt'),b=await f.connect('claude'),otherLink=await f.connect('chatgpt',other);
 await f.oauth.disconnect(owner,'claude');await assert.rejects(f.oauth.access(b.tokens.access_token),error('invalid_token'));await f.oauth.access(a.tokens.access_token);await f.oauth.access(otherLink.tokens.access_token);
 await f.oauth.revoke({client_id:otherLink.req.client_id,token:a.tokens.access_token});await f.oauth.access(a.tokens.access_token);
 await f.oauth.revoke({client_id:a.req.client_id,token:a.tokens.refresh_token});await assert.rejects(f.oauth.access(a.tokens.access_token),error('invalid_token'));await f.oauth.access(otherLink.tokens.access_token);
});
test('revoking between consent and exchange blocks stale grant; re-consent rotates prior connection',async()=>{
 const f=fixture(),req=await f.approve('chatgpt');await f.oauth.disconnect(owner,'chatgpt');await assert.rejects(f.oauth.token(req),error('invalid_grant'));
 const a=await f.connect('chatgpt'),b=await f.connect('chatgpt');await assert.rejects(f.oauth.access(a.tokens.access_token),error('invalid_token'));await f.oauth.access(b.tokens.access_token);
});
test('disabled or revoked Firebase identity blocks existing link and refresh',async()=>{
 const f=fixture(),a=await f.connect('claude');f.disabled.add(owner.uid);
 await assert.rejects(f.oauth.access(a.tokens.access_token),error('invalid_token'));await assert.rejects(f.oauth.token({client_id:a.req.client_id,grant_type:'refresh_token',resource:RESOURCE,refresh_token:a.tokens.refresh_token}),error('invalid_grant'));
});
test('Firebase identity adapter requires verified owner, supported provider, recent auth, active account and token revocation check',async()=>{
 const now=100000000,valid={uid:owner.uid,email:'owner@example.invalid',email_verified:true,auth_time:Math.floor(now/1000),firebase:{sign_in_provider:'google.com'}};
 let decoded=valid,user={email:valid.email,emailVerified:true,disabled:false,tokensValidAfterTime:new Date(now-1000).toISOString()},checked=false;
 const id=firebaseIdentity({async verifyIdToken(t,rev){checked=rev;return decoded},async getUser(){return user}},valid.email,()=>now);
 assert.ok(await id.verify('mock'));assert.equal(checked,true);
 for(const override of [{email_verified:false},{email:'other@example.invalid'},{firebase:{sign_in_provider:'anonymous'}},{auth_time:1}]){decoded={...valid,...override};assert.equal(await id.verify('mock'),null)}
 decoded=valid;user={...user,disabled:true};assert.equal(await id.verify('mock'),null);assert.equal(await id.active(owner.uid,valid.auth_time),false);
 user={...user,disabled:false,tokensValidAfterTime:new Date(now+1000).toISOString()};assert.equal(await id.active(owner.uid,valid.auth_time),false);
});
