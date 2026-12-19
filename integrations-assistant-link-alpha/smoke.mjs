import assert from 'node:assert/strict';
import {ISSUER,RESOURCE,VERSION,CALLBACKS} from './oauth.mjs';
const get=path=>fetch(ISSUER+path,{signal:AbortSignal.timeout(15000)});
const health=await get('/healthz');assert.equal(health.status,200);const h=await health.json();assert.equal(h.version,VERSION);assert.equal(h.realDataEnabled,false);
const md=await (await get('/.well-known/oauth-authorization-server')).json();assert.equal(md.issuer,ISSUER);assert.deepEqual(md.code_challenge_methods_supported,['S256']);
const resource=await (await get('/.well-known/oauth-protected-resource/mcp')).json();assert.equal(resource.resource,RESOURCE);
const protectedResponse=await fetch(RESOURCE,{method:'POST',headers:{'content-type':'application/json'},body:'{}',signal:AbortSignal.timeout(10000)});assert.equal(protectedResponse.status,401);assert.match(protectedResponse.headers.get('www-authenticate')||'',/resource_metadata/);
for(const redirect of Object.values(CALLBACKS)){const r=await fetch(ISSUER+'/register',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({redirect_uris:[redirect],token_endpoint_auth_method:'none'}),signal:AbortSignal.timeout(10000)});assert.equal(r.status,201);const registration=await r.json();assert.ok(registration.client_id);assert.equal(registration.token_endpoint_auth_method,'none')}
console.log('Both OAuth callback registrations, public discovery and unauthenticated denial passed. No user was linked.');
