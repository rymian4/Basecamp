import assert from 'node:assert/strict';
import {createHash,randomBytes} from 'node:crypto';
import {createOAuth,CALLBACKS,RESOURCE,ISSUER,SCOPE,FULL_SCOPE,ALL_SCOPE} from './oauth.mjs';
const sha=s=>createHash('sha256').update(s).digest('base64url');
export const verifier='v'.repeat(64),owner={uid:'fixture-owner',email:'owner@example.invalid',authTime:100},other={uid:'fixture-other',email:'other@example.invalid',authTime:100};
export function fixture(){
 let now=100000000,gen=0;const data=new Map(),disabled=new Set();
 const store={async read(k){return data.has(k)?structuredClone(data.get(k)):null},async write(k,value,g){const old=data.get(k);if(String(old?.generation||0)!==String(g))return false;data.set(k,{generation:++gen,value:structuredClone(value)});return true}};
 const identity={async active(uid){return !disabled.has(uid)},async verify(token){return token==='firebase-owner'?owner:token==='firebase-other'?other:null}};
 const oauth=createOAuth({key:randomBytes(32).toString('base64url'),store,identity,clock:()=>now});
 const register=p=>oauth.register({redirect_uris:[CALLBACKS[p]],token_endpoint_auth_method:'none',grant_types:['authorization_code','refresh_token'],response_types:['code']}).client_id;
 const start=(p,id=register(p),over={})=>({id,request:new URLSearchParams(new URL(oauth.authorize({client_id:id,redirect_uri:CALLBACKS[p],response_type:'code',code_challenge_method:'S256',code_challenge:sha(verifier),state:'opaque-state',resource:RESOURCE,scope:SCOPE,...over})).hash.slice(1)).get('request')});
 const approve=async(p,who=owner,categories=['life'],startData=start(p),writeLife=false,expandedTasks=false,writeGroceries=false)=>{
  const r=await oauth.decide(startData.request,who,true,categories,3,writeLife,writeLife?1:undefined,expandedTasks,writeGroceries,expandedTasks||writeGroceries?1:undefined),u=new URL(r.redirect);
  assert.equal(u.origin+u.pathname,CALLBACKS[p]);assert.equal(u.searchParams.get('iss'),ISSUER);assert.equal(u.searchParams.get('state'),'opaque-state');
  return {grant_type:'authorization_code',client_id:startData.id,code:u.searchParams.get('code'),redirect_uri:CALLBACKS[p],resource:RESOURCE,code_verifier:verifier}
 };
 const connect=async(p,who=owner,categories=['life'])=>{const req=await approve(p,who,categories);return {req,tokens:await oauth.token(req)}};
 const connectWrite=async(p,who=owner,categories=['life'])=>{const req=await approve(p,who,categories,start(p,register(p),{scope:FULL_SCOPE}),true);return {req,tokens:await oauth.token(req)}};
 const connectExpanded=async(p,who=owner,categories=['life','nutrition'],life=true,expanded=true,grocery=true)=>{const req=await approve(p,who,categories,start(p,register(p),{scope:ALL_SCOPE}),life,expanded,grocery);return {req,tokens:await oauth.token(req)}};
 return {oauth,store,data,identity,disabled,advance:ms=>now+=ms,register,start,approve,connect,connectWrite,connectExpanded};
}
