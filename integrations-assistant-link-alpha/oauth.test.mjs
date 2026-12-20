import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CALLBACKS,RESOURCE,ISSUER,SCOPE,OAuthError} from './oauth.mjs';
import {firebaseIdentity} from './identity.mjs';
import {fixture,owner,other} from './test-fixture.mjs';
const error=code=>e=>e instanceof OAuthError&&e.code===code;
test('both providers link independently, no identity exposed in connection status',async()=>{
 const f=fixture(),a=await f.connect('chatgpt',owner,['fitness']),b=await f.connect('claude',owner,['life','wellness']);
 const aa=(await f.oauth.access(a.tokens.access_token)).status,bb=(await f.oauth.access(b.tokens.access_token)).status;
 assert.deepEqual(aa.selectedCategories,['fitness']);assert.deepEqual(bb.selectedCategories,['life','wellness']);assert.equal(aa.provider,'chatgpt');assert.equal(bb.provider,'claude');assert.equal(aa.realDataEnabled,true);assert.equal(aa.writesEnabled,false);assert.deepEqual(aa.permissions,[SCOPE]);assert.doesNotMatch(JSON.stringify(aa),/fixture-owner|owner@example/);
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
 await assert.rejects(f.oauth.decide(s.request,owner,true,['life','life'],3),OAuthError);
 await assert.rejects(f.oauth.decide(s.request,owner,true,['private'],3),OAuthError);
 const deny=await f.oauth.decide(s.request,owner,false,[],3);assert.match(deny.redirect,/error=access_denied/);
 await assert.rejects(f.oauth.decide(s.request,owner,true,['life'],3),OAuthError);
 assert.equal((await f.oauth.status(owner)).some(x=>x.linked),false);
});
test('request, code and access expiration; refresh rotates; no unlimited lifetime',async()=>{
 const f=fixture(),s=f.start('claude');f.advance(11*60000);await assert.rejects(f.oauth.decide(s.request,owner,true,['life'],3),OAuthError);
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
 const id=firebaseIdentity({async verifyIdToken(t,rev){checked=rev;return decoded},async getUser(){return user}},valid.email,owner.uid,()=>now);
 assert.ok(await id.verify('mock'));assert.equal(checked,true);
 for(const override of [{email_verified:false},{email:'other@example.invalid'},{firebase:{sign_in_provider:'anonymous'}},{auth_time:1}]){decoded={...valid,...override};assert.equal(await id.verify('mock'),null)}
 decoded=valid;user={...user,disabled:true};assert.equal(await id.verify('mock'),null);assert.equal(await id.active(owner.uid,valid.auth_time),false);
 user={...user,disabled:false,tokensValidAfterTime:new Date(now+1000).toISOString()};assert.equal(await id.active(owner.uid,valid.auth_time),false);
});
test('legacy authentication-only grants cannot read or refresh; no implicit consent or empty categories',async()=>{
 const f=fixture(),a=await f.connect('chatgpt');
 const g=[...f.data.entries()].find(([k])=>k.startsWith('grant/'));g[1].value.scope='basecamp:link';delete g[1].value.consentVersion;
 await assert.rejects(f.oauth.access(a.tokens.access_token),error('invalid_token'));
 await assert.rejects(f.oauth.token({client_id:a.req.client_id,grant_type:'refresh_token',refresh_token:a.tokens.refresh_token,resource:RESOURCE}),error('invalid_grant'));
 const start=f.start('claude');
 await assert.rejects(f.oauth.decide(start.request,owner,true,['life']),OAuthError);
 await assert.rejects(f.oauth.decide(start.request,owner,true,[],3),OAuthError);
 await assert.rejects(f.oauth.decide(start.request,owner,true,['life'],1),OAuthError);
});

test('12.4.2 consent cannot authorize richer reads; existing basecamp:read client can re-consent independently',async()=>{
 const f=fixture(),a=await f.connect('chatgpt',owner,['fitness']),b=await f.connect('claude',owner,['life']);
 const old=[...f.data.entries()].find(([k,r])=>k.startsWith('grant/')&&r.value.provider==='chatgpt')[1].value;
 old.consentVersion=2;
 await assert.rejects(f.oauth.access(a.tokens.access_token),error('invalid_token'));
 await assert.rejects(f.oauth.token({client_id:a.req.client_id,grant_type:'refresh_token',refresh_token:a.tokens.refresh_token,resource:RESOURCE}),error('invalid_grant'));
 assert.equal((await f.oauth.status(owner)).find(x=>x.provider==='chatgpt').linked,false);
 await f.oauth.access(b.tokens.access_token);
 const start=f.start('chatgpt',a.req.client_id);assert.equal((await f.oauth.context(start.request,owner)).consentVersion,3);
 await assert.rejects(f.oauth.decide(start.request,owner,true,['fitness'],2),OAuthError);
 const req=await f.approve('chatgpt',owner,['fitness'],start),tokens=await f.oauth.token(req);
 assert.deepEqual((await f.oauth.access(tokens.access_token)).status.selectedCategories,['fitness']);
 await f.oauth.access(b.tokens.access_token);
});
test('management edits legacy live grants in place; tokens, expiry and independent provider preserved',async()=>{
 const f=fixture(),a=await f.connect('chatgpt',owner,['life','fitness']),b=await f.connect('claude',owner,['fitness']);
 const legacy=[...f.data.values()].find(r=>r.value.provider==='chatgpt'&&r.value.accessHash).value;
 delete legacy.permissionRevision;
 const first=(await f.oauth.status(owner)).find(c=>c.provider==='chatgpt');
 assert.match(first.permissionRevision,/^[A-Za-z0-9_-]{43}$/);
 const request={provider:'chatgpt',categories:['nutrition'],expectedRevision:first.permissionRevision,approved:true,consentVersion:3};
 const refresh=await f.oauth.token({client_id:a.req.client_id,grant_type:'refresh_token',refresh_token:a.tokens.refresh_token,resource:RESOURCE});
 assert.equal((await f.oauth.status(owner))[0].permissionRevision,first.permissionRevision);
 const updated=await f.oauth.editPermissions(owner,request);
 assert.deepEqual(updated.categories,['nutrition']);assert.equal(updated.expiresAt,first.expiresAt);assert.notEqual(updated.permissionRevision,first.permissionRevision);
 assert.deepEqual((await f.oauth.access(refresh.access_token)).status.selectedCategories,['nutrition']);
 assert.deepEqual((await f.oauth.access(b.tokens.access_token)).status.selectedCategories,['fitness']);
 const refreshed=await f.oauth.token({client_id:a.req.client_id,grant_type:'refresh_token',refresh_token:refresh.refresh_token,resource:RESOURCE});
 assert.deepEqual((await f.oauth.access(refreshed.access_token)).status.selectedCategories,['nutrition']);
 assert.doesNotMatch(JSON.stringify(updated),/fixture-owner|owner@example|accessHash|refreshHash|client|authTime/);
 await assert.rejects(f.oauth.editPermissions(owner,request),error('stale_connection'));
});
test('permission edits reject unknown, zero, duplicate, unapproved, wrong revision, disconnected and other-account changes',async()=>{
 const f=fixture(),a=await f.connect('chatgpt',owner,['life']);
 const first=(await f.oauth.status(owner))[0],request={provider:'chatgpt',categories:['life','fitness'],expectedRevision:first.permissionRevision,approved:true,consentVersion:3};
 for(const x of [{provider:'constructor'},{categories:[]},{categories:['life','life']},{categories:['private']},{approved:false},{expectedRevision:'wrong'},{consentVersion:2}])await assert.rejects(f.oauth.editPermissions(owner,{...request,...x}),error('invalid_request'));
 await assert.rejects(f.oauth.editPermissions(other,request),error('stale_connection'));assert.deepEqual((await f.oauth.access(a.tokens.access_token)).status.selectedCategories,['life']);
 const noChange=await f.oauth.editPermissions(owner,{...request,categories:['life']});assert.equal(noChange.permissionRevision,first.permissionRevision);
 const results=await Promise.allSettled([f.oauth.editPermissions(owner,request),f.oauth.editPermissions(owner,{...request,categories:['wellness']})]);
 assert.equal(results.filter(x=>x.status==='fulfilled').length,1);assert.equal(results.find(x=>x.status==='rejected').reason.code,'stale_connection');
 const current=(await f.oauth.status(owner))[0];await f.oauth.disconnect(owner,'chatgpt');await assert.rejects(f.oauth.editPermissions(owner,{...request,expectedRevision:current.permissionRevision}),error('stale_connection'));
 await assert.rejects(f.oauth.access(a.tokens.access_token),error('invalid_token'));
});
test('stale permission editor cannot change a reconnected or disabled grant',async()=>{
 const f=fixture(),a=await f.connect('chatgpt',owner,['life']);
 const first=(await f.oauth.status(owner))[0],request={provider:'chatgpt',categories:['fitness'],expectedRevision:first.permissionRevision,approved:true,consentVersion:3};
 const req=await f.approve('chatgpt',owner,['life'],f.start('chatgpt',a.req.client_id)),b=await f.oauth.token(req);
 const current=(await f.oauth.status(owner))[0];assert.notEqual(first.permissionRevision,current.permissionRevision);
 await assert.rejects(f.oauth.editPermissions(owner,request),error('stale_connection'));
 f.disabled.add(owner.uid);await assert.rejects(f.oauth.editPermissions(owner,{...request,expectedRevision:current.permissionRevision}),error('stale_connection'));
 await assert.rejects(f.oauth.access(b.access_token),error('invalid_token'));
});
test('write scope requires separate explicit Life consent; read-only legacy clients are preserved',async()=>{
 const {FULL_SCOPE,WRITE_SCOPE}=await import('./oauth.mjs'),f=fixture();
 const legacy=f.oauth.register({redirect_uris:[CALLBACKS.chatgpt],scope:SCOPE}).client_id;
 assert.throws(()=>f.start('chatgpt',legacy,{scope:FULL_SCOPE}),error('invalid_scope'));
 const read=await f.connect('chatgpt',owner,['life']),old=(await f.oauth.status(owner))[0];
 await assert.rejects(f.oauth.editPermissions(owner,{provider:'chatgpt',categories:['life'],expectedRevision:old.permissionRevision,approved:true,consentVersion:3,writeLife:true,writeConsentVersion:1}),error('write_reauthorization_required'));
 assert.equal((await f.oauth.access(read.tokens.access_token)).status.writesEnabled,false);
 const s=f.start('claude',f.register('claude'),{scope:FULL_SCOPE});
 assert.equal((await f.oauth.context(s.request,owner)).writeOffered,true);
 for(const [cats,v] of [[['fitness'],1],[['life'],0]])await assert.rejects(f.oauth.decide(s.request,owner,true,cats,3,true,v),OAuthError);
 const req=await f.approve('claude',owner,['life'],s,false),r=await f.oauth.token(req);
 assert.equal(r.scope,SCOPE);assert.equal((await f.oauth.access(r.access_token)).status.writesEnabled,false);
 const w=await f.connectWrite('claude',owner,['life','fitness']),g=await f.oauth.access(w.tokens.access_token);
 assert.equal(w.tokens.scope,FULL_SCOPE);assert.deepEqual(g.status.permissions,[SCOPE,WRITE_SCOPE]);assert.deepEqual(g.status.selectedWriteCategories,['life']);assert.equal(g.writeScope,true);
 const status=(await f.oauth.status(owner)).find(x=>x.provider==='claude');
 assert.equal(status.writeLife,true);assert.equal(status.writeEligible,true);
 const edit=async(c,categories,writeLife)=>f.oauth.editPermissions(owner,{provider:'claude',categories,expectedRevision:c.permissionRevision,approved:true,consentVersion:3,writeLife,writeConsentVersion:1});
 const disabled=await edit(status,['fitness'],false);assert.equal(disabled.writeLife,false);
 const restored=await edit(disabled,['life','fitness'],false);assert.equal(restored.writeLife,false);
 assert.equal((await f.oauth.access(w.tokens.access_token)).status.writesEnabled,false);
 const enabled=await edit(restored,['life'],true);assert.equal(enabled.writeLife,true);assert.notEqual(enabled.permissionRevision,status.permissionRevision);
 const refreshed=await f.oauth.token({client_id:w.req.client_id,grant_type:'refresh_token',refresh_token:w.tokens.refresh_token,resource:RESOURCE});
 assert.equal(refreshed.scope,FULL_SCOPE);assert.equal((await f.oauth.access(refreshed.access_token)).status.writesEnabled,true);assert.equal((await f.oauth.access(read.tokens.access_token)).status.writesEnabled,false);
});
test('expanded task and grocery permissions are independently consented, scoped, revoked and isolated',async()=>{
 const {ALL_SCOPE,GROCERY_FULL_SCOPE,GROCERY_SCOPE,FULL_SCOPE}=await import('./oauth.mjs'),f=fixture(),legacy=await f.connectWrite('chatgpt',owner,['life','nutrition']),s0=(await f.oauth.status(owner))[0];
 const before=await f.oauth.access(legacy.tokens.access_token);assert.equal(before.status.expandedTaskActions,false);assert.equal(before.status.groceryActions,false);
 const edit=(c,extra)=>f.oauth.editPermissions(owner,{provider:c.provider,categories:c.categories,expectedRevision:c.permissionRevision,approved:true,consentVersion:3,...extra});
 await assert.rejects(edit(s0,{writeGroceries:true,expandedConsentVersion:1}),error('write_reauthorization_required'));
 await assert.rejects(edit(s0,{expandedTasks:true}),error('write_reauthorization_required'));
 const expanded=await edit(s0,{expandedTasks:true,expandedConsentVersion:1});assert.equal(expanded.expandedTasks,true);assert.equal((await f.oauth.access(legacy.tokens.access_token)).status.expandedTaskActions,true);
 const oldClient=f.oauth.register({redirect_uris:[CALLBACKS.claude],scope:FULL_SCOPE}).client_id;
 assert.throws(()=>f.start('claude',oldClient,{scope:ALL_SCOPE}),error('invalid_scope'));
 const start=f.start('claude',f.register('claude'),{scope:ALL_SCOPE});
 const ctx=await f.oauth.context(start.request,owner);assert.equal(ctx.groceryOffered,true);
 await assert.rejects(f.oauth.decide(start.request,owner,true,['life'],3,true,1,false,true,1),OAuthError);
 await assert.rejects(f.oauth.decide(start.request,owner,true,['nutrition'],3,false,undefined,true,true,1),OAuthError);
 const groceries=await f.connectExpanded('claude',owner,['nutrition'],false,false,true);
 assert.equal(groceries.tokens.scope,SCOPE+' '+GROCERY_SCOPE);
 const g=await f.oauth.access(groceries.tokens.access_token);assert.equal(g.writeScope,false);assert.equal(g.groceryScope,true);assert.deepEqual(g.status.selectedWriteCategories,['groceries']);
 const c=(await f.oauth.status(owner)).find(c=>c.provider==='claude');
 const removed=await edit(c,{categories:['fitness']});assert.equal(removed.writeGroceries,false);
 const restored=await edit(removed,{categories:['nutrition']});assert.equal(restored.writeGroceries,false);
 await edit(restored,{writeGroceries:true,expandedConsentVersion:1});assert.equal((await f.oauth.access(groceries.tokens.access_token)).status.groceryActions,true);
 assert.equal((await f.oauth.access(legacy.tokens.access_token)).status.expandedTaskActions,true);
 const both=await f.connectExpanded('claude');assert.equal(both.tokens.scope,GROCERY_FULL_SCOPE);assert.deepEqual((await f.oauth.access(both.tokens.access_token)).status.selectedWriteCategories,['life','groceries']);
 const all=(await f.oauth.status(owner)).find(c=>c.provider==='claude');const disabled=await edit(all,{writeLife:false});assert.equal(disabled.expandedTasks,false);assert.equal(disabled.writeGroceries,true);
});
test('all action scopes require explicit opt-in and independent workflow consent',async()=>{
 const {ALL_SCOPE}=await import('./oauth.mjs'),f=fixture(),start=f.start('chatgpt',f.register('chatgpt'),{scope:ALL_SCOPE});
 const ctx=await f.oauth.context(start.request,owner);assert.equal(ctx.fitnessOffered,true);assert.equal(ctx.nutritionOffered,true);
 const decision=await f.oauth.decide(start.request,owner,true,['life','nutrition','fitness'],3,true,1,true,true,1,true,true,true,1);
 const q=new URL(decision.redirect).searchParams;
 const {verifier}=await import('./test-fixture.mjs');
 const tokens=await f.oauth.token({grant_type:'authorization_code',client_id:start.id,code:q.get('code'),redirect_uri:CALLBACKS.chatgpt,resource:RESOURCE,code_verifier:verifier});
 assert.equal(tokens.scope,ALL_SCOPE.split(" ").slice(0,5).join(" "));
 const access=await f.oauth.access(tokens.access_token);assert.equal(access.status.workflowActions,true);assert.deepEqual(access.status.selectedWriteCategories,['life','groceries','fitness','nutrition']);
 const c=(await f.oauth.status(owner))[0];await f.oauth.editPermissions(owner,{provider:'chatgpt',categories:['life'],expectedRevision:c.permissionRevision,approved:true,consentVersion:3,writeLife:true,writeConsentVersion:1});
 const after=await f.oauth.access(tokens.access_token);assert.equal(after.status.fitnessActions,false);assert.equal(after.status.nutritionActions,false);assert.equal(after.status.workflowActions,false);
});

test('native existing-session verifier is owner-only and revocation checked; connector recency is unchanged',async()=>{
 const now=100000000,valid={uid:owner.uid,email:'owner@example.invalid',email_verified:true,auth_time:Math.floor(now/1000)-86400,firebase:{sign_in_provider:'google.com'}};
 let decoded=valid,user={email:valid.email,emailVerified:true,disabled:false,tokensValidAfterTime:new Date((valid.auth_time-1)*1000).toISOString()},revoked=false,calls=0;
 const id=firebaseIdentity({async verifyIdToken(_t,check){assert.equal(check,true);calls++;if(revoked)throw Error('revoked');return decoded},async getUser(){return user}},valid.email,owner.uid,()=>now);
 assert.ok(await id.verifyNative('mock'));assert.equal(await id.verify('mock'),null);
 for(const override of [{uid:'fixture-other'},{email_verified:false},{email:'other@example.invalid'},{firebase:{sign_in_provider:'anonymous'}},{auth_time:0},{auth_time:Math.floor(now/1000)+61}]){decoded={...valid,...override};assert.equal(await id.verifyNative('mock'),null)}
 decoded=valid;user.disabled=true;assert.equal(await id.verifyNative('mock'),null);user.disabled=false;revoked=true;assert.equal(await id.verifyNative('mock'),null);revoked=false;
 user.tokensValidAfterTime=new Date(now).toISOString();assert.equal(await id.verifyNative('mock'),null);assert.ok(calls>=10);
});
