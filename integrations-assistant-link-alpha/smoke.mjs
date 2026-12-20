import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {API,APP,ISSUER,RESOURCE,RESOURCE_METADATA,VERSION,CALLBACKS,ALL_SCOPE,LINK_PAGE,authorizationMetadata,resourceMetadata} from './oauth.mjs';
const request=(url,options={})=>fetch(url,{...options,redirect:'manual',signal:AbortSignal.timeout(15000)});
const json=async(response,status)=>{assert.equal(response.status,status);assert.match(response.headers.get('content-type')||'',/^application\/json\b/i);return response.json()};
const health=await json(await request(API+'/healthz'),200);assert.equal(health.version,VERSION);assert.equal(health.routing,'direct-functions');assert.equal(health.mode,'confirmed-actions-invite-alpha');assert.equal(health.realDataEnabled,true);assert.equal(health.writesEnabled,true);assert.equal(health.confirmationRequired,true);assert.equal(health.calendarActionsEnabled,true);
// Follow the exact discovery chain a real MCP client uses, rather than assuming
// that the metadata and dynamic endpoints live at the same origin.
const protectedResponse=await request(RESOURCE,{method:'POST',headers:{'content-type':'application/json'},body:'{}'});assert.equal(protectedResponse.status,401);
const metadataUrl=/resource_metadata="([^"]+)"/.exec(protectedResponse.headers.get('www-authenticate')||'')?.[1];assert.equal(metadataUrl,RESOURCE_METADATA);
const resource=await json(await request(metadataUrl),200);assert.deepEqual(resource,resourceMetadata());
const md=await json(await request(resource.authorization_servers[0]+'/.well-known/oauth-authorization-server'),200);assert.deepEqual(md,authorizationMetadata());
const preflight=await request(API+'/link/status',{method:'OPTIONS',headers:{origin:APP,'access-control-request-method':'POST','access-control-request-headers':'authorization, content-type'}});assert.equal(preflight.status,204);assert.equal(preflight.headers.get('access-control-allow-origin'),APP);
const permissionsPreflight=await request(API+'/link/permissions',{method:'OPTIONS',headers:{origin:APP,'access-control-request-method':'POST','access-control-request-headers':'authorization, content-type'}});assert.equal(permissionsPreflight.status,204);
const permissionsMissingAuth=await request(API+'/link/permissions',{method:'POST',headers:{origin:APP,'content-type':'application/json'},body:'{}'});assert.equal(permissionsMissingAuth.status,401);
const missingAuth=await request(API+'/link/status',{method:'POST',headers:{origin:APP,'content-type':'application/json'},body:'{}'});assert.equal(missingAuth.status,401);
for(const [provider,redirect] of Object.entries(CALLBACKS)){
 const registration=await json(await request(md.registration_endpoint,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({redirect_uris:[redirect],token_endpoint_auth_method:'none'})}),201);assert.ok(registration.client_id);assert.equal(registration.scope,ALL_SCOPE);assert.equal(registration.token_endpoint_auth_method,'none');
 const query=new URLSearchParams({client_id:registration.client_id,redirect_uri:redirect,response_type:'code',code_challenge_method:'S256',code_challenge:createHash('sha256').update('s'.repeat(64)).digest('base64url'),state:'smoke-test',resource:RESOURCE,scope:ALL_SCOPE});
 const auth=await request(md.authorization_endpoint+'?'+query);assert.equal(auth.status,302);const link=new URL(auth.headers.get('location'));assert.equal(link.origin+link.pathname,LINK_PAGE);assert.ok(new URLSearchParams(link.hash.slice(1)).has('request'));
 console.log(provider+': registration, PKCE authorization redirect and protected discovery passed.');
}
console.log('Direct Functions gateway, static OAuth issuer and browser preflight passed. No user was linked.');
