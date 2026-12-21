import {createHash,createHmac,randomBytes,timingSafeEqual} from 'node:crypto';
import {DEFAULT_ZONE,normalizeZone} from './timezone.mjs';
export const EXTENSION_SCOPES=Object.freeze({fitnessLibrary:'basecamp:write:fitness-library',nutritionLibrary:'basecamp:write:nutrition-library',customLists:'basecamp:write:custom-lists',habits:'basecamp:write:habits',checkins:'basecamp:write:checkins',calendar:'basecamp:write:calendar'});
const EXTENSION_CONSENT_VERSION=1,EXTENSION_KEYS=Object.keys(EXTENSION_SCOPES);
export const VERSION='12.8.1',ISSUER='https://basecamp-ai-link-252782198398.web.app',API='https://us-central1-basecamp-app-beta.cloudfunctions.net/basecampAssistantLink',RESOURCE=API+'/mcp',RESOURCE_METADATA=API+'/.well-known/oauth-protected-resource/mcp',APP='https://rymian4.github.io',LINK_PAGE=APP+'/Basecamp/assistant-link-alpha.html',SCOPE='basecamp:read',CONSENT_VERSION=3,WRITE_SCOPE='basecamp:write:life',FULL_SCOPE=SCOPE+' '+WRITE_SCOPE,WRITE_CONSENT_VERSION=1,GROCERY_SCOPE='basecamp:write:groceries',GROCERY_FULL_SCOPE=FULL_SCOPE+' '+GROCERY_SCOPE,FITNESS_SCOPE='basecamp:write:fitness',NUTRITION_SCOPE='basecamp:write:nutrition',PROFILE_SCOPE='basecamp:write:profile',GOALS_SCOPE='basecamp:write:goals',ALL_SCOPE=GROCERY_FULL_SCOPE+' '+FITNESS_SCOPE+' '+NUTRITION_SCOPE+' '+PROFILE_SCOPE+' '+GOALS_SCOPE+' '+Object.values(EXTENSION_SCOPES).join(' '),SETUP_CONSENT_VERSION=1,EXPANDED_CONSENT_VERSION=1,DOMAIN_CONSENT_VERSION=1;
export const CALLBACKS=Object.freeze({chatgpt:'https://chatgpt.com/connector_platform_oauth_redirect',claude:'https://claude.ai/api/mcp/auth_callback'});
export const CATEGORIES=Object.freeze(['life','fitness','nutrition','wellness','profile','goals',...EXTENSION_KEYS]);
const DAY=86400000,ACCESS=600000,LINK=30*DAY,REQUEST=10*60000,CODE=2*60000;
const nonce=()=>randomBytes(32).toString('base64url'),hash=s=>createHash('sha256').update(s).digest('base64url');
const equal=(a,b)=>typeof a==='string'&&typeof b==='string'&&Buffer.byteLength(a)===Buffer.byteLength(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const word=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{43}$/.test(s);
const str=(s,n)=>typeof s==='string'&&s.length>0&&s.length<=n;
const isObject=x=>x&&Object.getPrototypeOf(x)===Object.prototype;
const validCategories=a=>Array.isArray(a)&&a.length<=CATEGORIES.length&&new Set(a).size===a.length&&a.every(x=>CATEGORIES.includes(x));
export class OAuthError extends Error{constructor(code,status=400){super(code);this.code=code;this.status=status}}
const fail=(code='invalid_request',status=400)=>{throw new OAuthError(code,status)};
export const authorizationMetadata=()=>({issuer:ISSUER,authorization_endpoint:API+'/authorize',token_endpoint:API+'/token',registration_endpoint:API+'/register',revocation_endpoint:API+'/revoke',response_types_supported:['code'],grant_types_supported:['authorization_code','refresh_token'],code_challenge_methods_supported:['S256'],token_endpoint_auth_methods_supported:['none'],revocation_endpoint_auth_methods_supported:['none'],scopes_supported:[SCOPE,WRITE_SCOPE,GROCERY_SCOPE,FITNESS_SCOPE,NUTRITION_SCOPE,PROFILE_SCOPE,GOALS_SCOPE,...Object.values(EXTENSION_SCOPES)],authorization_response_iss_parameter_supported:true});
export const resourceMetadata=()=>({resource:RESOURCE,authorization_servers:[ISSUER],scopes_supported:[SCOPE,WRITE_SCOPE,GROCERY_SCOPE,FITNESS_SCOPE,NUTRITION_SCOPE,PROFILE_SCOPE,GOALS_SCOPE,...Object.values(EXTENSION_SCOPES)],bearer_methods_supported:['header']});
export const grantKey=(uid,provider)=>'grant/'+hash(uid+'\0'+provider);
const grantId=(uid,p)=>grantKey(uid,p).slice(6);
const supported=[SCOPE,WRITE_SCOPE,GROCERY_SCOPE,FITNESS_SCOPE,NUTRITION_SCOPE,PROFILE_SCOPE,GOALS_SCOPE,...Object.values(EXTENSION_SCOPES)];
const normalizeScope=s=>{if(typeof s!=='string'||s.length>512)return null;const a=s.split(' ');return a.includes(SCOPE)&&new Set(a).size===a.length&&a.every(x=>supported.includes(x))?supported.filter(x=>a.includes(x)).join(' '):null};
const hasScope=(scope,v)=>normalizeScope(scope)?.split(' ').includes(v)===true;
const scopeAllowed=(scope,max)=>!!normalizeScope(scope)&&normalizeScope(scope).split(' ').every(x=>hasScope(max,x));
const writeEnabled=g=>hasScope(g?.scope,WRITE_SCOPE)&&g.writeLife===true&&g.writeConsentVersion===WRITE_CONSENT_VERSION&&Array.isArray(g.categories)&&g.categories.includes('life');
const groceryEnabled=g=>hasScope(g?.scope,GROCERY_SCOPE)&&g.writeGroceries===true&&g.expandedConsentVersion===EXPANDED_CONSENT_VERSION&&Array.isArray(g.categories)&&g.categories.includes('nutrition');
const expandedEnabled=g=>writeEnabled(g)&&g.expandedTasks===true&&g.expandedConsentVersion===EXPANDED_CONSENT_VERSION;
const fitnessEnabled=g=>hasScope(g?.scope,FITNESS_SCOPE)&&g.writeFitness===true&&g.domainConsentVersion===DOMAIN_CONSENT_VERSION&&g.categories?.includes('fitness');
const nutritionEnabled=g=>hasScope(g?.scope,NUTRITION_SCOPE)&&g.writeNutrition===true&&g.domainConsentVersion===DOMAIN_CONSENT_VERSION&&g.categories?.includes('nutrition');
const profileEnabled=g=>hasScope(g?.scope,PROFILE_SCOPE)&&g.writeProfile===true&&g.setupConsentVersion===SETUP_CONSENT_VERSION&&g.categories?.includes('profile');
const goalsEnabled=g=>hasScope(g?.scope,GOALS_SCOPE)&&g.writeGoals===true&&g.setupConsentVersion===SETUP_CONSENT_VERSION&&g.categories?.includes('goals');
const extensionFlags=v=>v===undefined||isObject(v)&&Object.keys(v).every(k=>EXTENSION_KEYS.includes(k)&&typeof v[k]==='boolean');
const extensionEnabled=(g,k)=>g?.extensionWrites?.[k]===true&&g.extensionConsentVersion===EXTENSION_CONSENT_VERSION&&hasScope(g.scope,EXTENSION_SCOPES[k])&&g.categories?.includes(k);
const extensionActions=g=>Object.fromEntries(EXTENSION_KEYS.map(k=>[k,extensionEnabled(g,k)]));
const extensionEligible=g=>Object.fromEntries(EXTENSION_KEYS.map(k=>[k,hasScope(g?.scope,EXTENSION_SCOPES[k])]));
const selectedExtension=g=>EXTENSION_KEYS.filter(k=>extensionEnabled(g,k));
const extensionValid=g=>extensionFlags(g?.extensionWrites)&&EXTENSION_KEYS.every(k=>g?.extensionWrites?.[k]!==true||extensionEnabled(g,k));
const countEnabled=g=>[writeEnabled(g),groceryEnabled(g),fitnessEnabled(g),nutritionEnabled(g)].filter(Boolean).length;
const workflowEnabled=g=>g?.workflows===true&&g.domainConsentVersion===DOMAIN_CONSENT_VERSION&&countEnabled(g)>=2;
const effectiveScope=(life,groceries,fitness,nutrition,profile,goals,ext)=>[SCOPE,...(life?[WRITE_SCOPE]:[]),...(groceries?[GROCERY_SCOPE]:[]),...(fitness?[FITNESS_SCOPE]:[]),...(nutrition?[NUTRITION_SCOPE]:[]),...(profile?[PROFILE_SCOPE]:[]),...(goals?[GOALS_SCOPE]:[]),...EXTENSION_KEYS.filter(k=>ext?.[k]===true).map(k=>EXTENSION_SCOPES[k])].join(' ');

const mode=g=>g?.accountMode??'owner';
const canWrite=g=>mode(g)!=='read-only';
const zone=g=>g?.timeZone??DEFAULT_ZONE;
const calendarAllowed=(g,categories)=>!categories?.includes('calendar')||mode(g)==='owner';
const validEnrollment=g=>['owner','read-only','confirmed'].includes(mode(g))&&(mode(g)==='owner'?g.enrollment===undefined||g.enrollment==='owner':word(g.enrollment))&&normalizeZone(zone(g))===zone(g);
const validEffectiveScope=g=>!!g&&calendarAllowed(g,g.categories)&&validEnrollment(g)&&(canWrite(g)||g.scope===SCOPE)&&normalizeScope(g.scope)===g.scope&&['writeLife','writeGroceries','expandedTasks','writeFitness','writeNutrition','workflows','writeProfile','writeGoals'].every(k=>g[k]===undefined||typeof g[k]==='boolean')&&(!g.writeLife||writeEnabled(g))&&(!g.writeGroceries||groceryEnabled(g))&&(!g.expandedTasks||expandedEnabled(g))&&(!g.writeFitness||fitnessEnabled(g))&&(!g.writeNutrition||nutritionEnabled(g))&&(!g.workflows||workflowEnabled(g))&&(!g.writeProfile||profileEnabled(g))&&(!g.writeGoals||goalsEnabled(g))&&extensionValid(g);
export function createOAuth({key,store,identity,clock=Date.now}){
 if(typeof key!=='string'||!word(key))throw Error('Link signing key required');
 const sign=(kind,data)=>{
  const payload=Buffer.from(JSON.stringify({kind,...data})).toString('base64url');
  return payload+'.'+createHmac('sha256',key).update(payload).digest('base64url');
 };
 const unpack=(token,kind)=>{
  if(!str(token,4096)||!/^[-\w]+\.[-\w]{43}$/.test(token))return null;
  const [payload,mac]=token.split('.');
  if(!equal(mac,createHmac('sha256',key).update(payload).digest('base64url')))return null;
  try{const x=JSON.parse(Buffer.from(payload,'base64url'));return x.kind===kind&&Number.isSafeInteger(x.exp)&&x.exp>clock()?x:null}catch{return null}
 };
 const client=id=>{
  const c=unpack(id,'client');if(!c||!normalizeScope(c.scope)||!Object.hasOwn(CALLBACKS,c.provider)||!word(c.nonce))fail('invalid_client',401);return c
 };
 const request=id=>{const r=unpack(id,'request');if(!r||!normalizeScope(r.scope)||r.consentVersion!==CONSENT_VERSION||!word(r.nonce)||!Object.hasOwn(CALLBACKS,r.provider))fail('invalid_request');return r};
 const redirect=(r,params)=>{const u=new URL(CALLBACKS[r.provider]);for(const [k,v] of Object.entries({...params,state:r.state,iss:ISSUER}))u.searchParams.set(k,v);return u.href};
 const isActive=async g=>g&&!g.revoked&&validEffectiveScope(g)&&g.audience===RESOURCE&&g.consentVersion===CONSENT_VERSION&&validCategories(g.categories)&&g.categories.length>0&&g.exp>clock()&&await identity.active(g.uid,g.authTime,g.enrollment,g.accountMode);
 // An opaque revision binds the editor to the same grant and permissions. Legacy
 // v3 grants get a stable derivation; token refresh never changes this revision.
 const revision=g=>word(g.permissionRevision)?g.permissionRevision:createHmac('sha256',key).update(JSON.stringify(['legacy-permissions',g.id,g.client,g.authTime,g.exp,g.categories])).digest('base64url');
 const connection=(provider,g)=>({provider,linked:!!g,...(g?{timeZone:zone(g),accountMode:mode(g)}:{}),categories:g?[...g.categories]:[],extensionEligible:extensionEligible(g),extensionWrites:extensionActions(g),...(g?{expiresAt:g.exp,permissionRevision:revision(g),writeEligible:hasScope(g.scope,WRITE_SCOPE),writeLife:writeEnabled(g),groceryEligible:hasScope(g.scope,GROCERY_SCOPE),writeGroceries:groceryEnabled(g),expandedTasks:expandedEnabled(g),fitnessEligible:hasScope(g.scope,FITNESS_SCOPE),nutritionEligible:hasScope(g.scope,NUTRITION_SCOPE),writeFitness:fitnessEnabled(g),writeNutrition:nutritionEnabled(g),workflows:workflowEnabled(g),profileEligible:hasScope(g.scope,PROFILE_SCOPE),goalsEligible:hasScope(g.scope,GOALS_SCOPE),writeProfile:profileEnabled(g),writeGoals:goalsEnabled(g)}:{writeEligible:false,writeLife:false,groceryEligible:false,writeGroceries:false,expandedTasks:false,fitnessEligible:false,nutritionEligible:false,writeFitness:false,writeNutrition:false,workflows:false,profileEligible:false,goalsEligible:false,writeProfile:false,writeGoals:false})});
 const mint=(g)=>{
  const access=sign('access',{id:g.id,nonce:nonce(),exp:Math.min(clock()+ACCESS,g.exp)});
  const refresh=sign('refresh',{id:g.id,nonce:nonce(),exp:g.exp});
  return {record:{...g,accessHash:hash(access),refreshHash:hash(refresh)},reply:{access_token:access,token_type:'Bearer',expires_in:Math.max(1,Math.floor((Math.min(clock()+ACCESS,g.exp)-clock())/1000)),refresh_token:refresh,scope:g.scope}}
 };
 return {
  register(body){
   if(!isObject(body)||!Array.isArray(body.redirect_uris)||body.redirect_uris.length!==1||body.token_endpoint_auth_method!==undefined&&body.token_endpoint_auth_method!=='none')fail('invalid_client_metadata');
   const provider=Object.keys(CALLBACKS).find(p=>CALLBACKS[p]===body.redirect_uris[0]);
   if(!provider)fail('invalid_redirect_uri');
   if(body.grant_types!==undefined&&(!Array.isArray(body.grant_types)||!body.grant_types.includes('authorization_code')||body.grant_types.some(x=>!['authorization_code','refresh_token'].includes(x))))fail('invalid_client_metadata');
   if(body.response_types!==undefined&&(!Array.isArray(body.response_types)||body.response_types.length!==1||body.response_types[0]!=='code'))fail('invalid_client_metadata');
   const scope=normalizeScope(body.scope===undefined?ALL_SCOPE:body.scope);if(!scope)fail('invalid_scope');
   const client_id=sign('client',{provider,scope,nonce:nonce(),exp:clock()+365*DAY});
   return {client_id,client_id_issued_at:Math.floor(clock()/1000),redirect_uris:[CALLBACKS[provider]],grant_types:['authorization_code','refresh_token'],response_types:['code'],token_endpoint_auth_method:'none',scope}
  },
  authorize(q){
   const c=client(q.client_id);
   if(q.redirect_uri!==CALLBACKS[c.provider])fail('invalid_request');
   const scope=normalizeScope(q.scope??c.scope);if(!scopeAllowed(scope,c.scope))fail('invalid_scope');
   if(q.response_type!=='code'||q.code_challenge_method!=='S256'||!word(q.code_challenge)||!str(q.state,1024)||q.resource!==RESOURCE )fail('invalid_request');
   const r=sign('request',{scope,consentVersion:CONSENT_VERSION,nonce:nonce(),provider:c.provider,client:q.client_id,state:q.state,challenge:q.code_challenge,exp:clock()+REQUEST});
   return LINK_PAGE+'#request='+encodeURIComponent(r)
  },
  async context(id,who){
   const r=request(id);return {provider:r.provider,scope:r.scope,accountMode:mode(who),timeZone:DEFAULT_ZONE,writeOffered:canWrite(who)&&hasScope(r.scope,WRITE_SCOPE),groceryOffered:canWrite(who)&&hasScope(r.scope,GROCERY_SCOPE),fitnessOffered:canWrite(who)&&hasScope(r.scope,FITNESS_SCOPE),nutritionOffered:canWrite(who)&&hasScope(r.scope,NUTRITION_SCOPE),profileOffered:canWrite(who)&&hasScope(r.scope,PROFILE_SCOPE),goalsOffered:canWrite(who)&&hasScope(r.scope,GOALS_SCOPE),extensionOffered:Object.fromEntries(EXTENSION_KEYS.map(k=>[k,canWrite(who)&&(k!=='calendar'||mode(who)==='owner')&&hasScope(r.scope,EXTENSION_SCOPES[k])])),extensionConsentVersion:EXTENSION_CONSENT_VERSION,setupConsentVersion:SETUP_CONSENT_VERSION,domainConsentVersion:DOMAIN_CONSENT_VERSION,writeConsentVersion:WRITE_CONSENT_VERSION,expandedConsentVersion:EXPANDED_CONSENT_VERSION,categories:CATEGORIES.filter(k=>k!=='calendar'||mode(who)==='owner'),account:who.email,expiresAt:r.exp,realDataEnabled:true,consentVersion:CONSENT_VERSION}
  },
  async decide(id,who,approved,categories,consentVersion,writeLife=false,writeConsentVersion,expandedTasks=false,writeGroceries=false,expandedConsentVersion,writeFitness=false,writeNutrition=false,workflows=false,domainConsentVersion,timeZone,writeProfile=false,writeGoals=false,setupConsentVersion,extensionWrites={},extensionConsentVersion){
   const r=request(id);
   const selectedZone=!approved||timeZone===undefined&&mode(who)==='owner'?DEFAULT_ZONE:normalizeZone(timeZone);
   if(!selectedZone||!canWrite(who)&&[writeLife,expandedTasks,writeGroceries,writeFitness,writeNutrition,workflows,writeProfile,writeGoals].some(Boolean))fail('invalid_request');
   if(typeof approved!=='boolean'||!validCategories(categories)||!calendarAllowed(who,categories)||consentVersion!==CONSENT_VERSION||(approved?categories.length===0:categories.length!==0)||typeof writeLife!=='boolean'||writeLife&&(!approved||!hasScope(r.scope,WRITE_SCOPE)||!categories.includes('life')||writeConsentVersion!==WRITE_CONSENT_VERSION)||typeof expandedTasks!=='boolean'||typeof writeGroceries!=='boolean'||expandedTasks&&(!writeLife||expandedConsentVersion!==EXPANDED_CONSENT_VERSION)||writeGroceries&&(!approved||!hasScope(r.scope,GROCERY_SCOPE)||!categories.includes('nutrition')||expandedConsentVersion!==EXPANDED_CONSENT_VERSION))fail();
   if([writeFitness,writeNutrition,workflows].some(v=>typeof v!=='boolean')||writeFitness&&(!approved||!hasScope(r.scope,FITNESS_SCOPE)||!categories.includes('fitness')||domainConsentVersion!==DOMAIN_CONSENT_VERSION)||writeNutrition&&(!approved||!hasScope(r.scope,NUTRITION_SCOPE)||!categories.includes('nutrition')||domainConsentVersion!==DOMAIN_CONSENT_VERSION)||workflows&&(!approved||[writeLife,writeGroceries,writeFitness,writeNutrition].filter(Boolean).length<2||domainConsentVersion!==DOMAIN_CONSENT_VERSION))fail();
   if([writeProfile,writeGoals].some(v=>typeof v!=='boolean')||writeProfile&&(!approved||!hasScope(r.scope,PROFILE_SCOPE)||!categories.includes('profile')||setupConsentVersion!==SETUP_CONSENT_VERSION)||writeGoals&&(!approved||!hasScope(r.scope,GOALS_SCOPE)||!categories.includes('goals')||setupConsentVersion!==SETUP_CONSENT_VERSION))fail();
   if(!extensionFlags(extensionWrites)||EXTENSION_KEYS.some(k=>extensionWrites[k]===true&&(!approved||!canWrite(who)||!categories.includes(k)||!hasScope(r.scope,EXTENSION_SCOPES[k])||extensionConsentVersion!==EXTENSION_CONSENT_VERSION)))fail();
   const enabledExtensions=Object.fromEntries(EXTENSION_KEYS.map(k=>[k,extensionWrites[k]===true]));
   const key=grantKey(who.uid,r.provider),old=await store.read(key);
   const code=sign('code',{id:r.nonce,nonce:nonce(),exp:clock()+CODE});
   const put=await store.write('code/'+r.nonce,{accountMode:mode(who),enrollment:who.enrollment??'owner',timeZone:selectedZone,...(who.accessUntil?{accessUntil:who.accessUntil}:{}),scope:effectiveScope(writeLife,writeGroceries,writeFitness,writeNutrition,writeProfile,writeGoals,enabledExtensions),extensionWrites:enabledExtensions,extensionConsentVersion:Object.values(enabledExtensions).some(Boolean)?EXTENSION_CONSENT_VERSION:0,writeProfile,writeGoals,setupConsentVersion:(writeProfile||writeGoals)?SETUP_CONSENT_VERSION:0,writeFitness,writeNutrition,workflows,domainConsentVersion:(writeFitness||writeNutrition||workflows)?DOMAIN_CONSENT_VERSION:0,writeLife,expandedTasks,writeGroceries,expandedConsentVersion:(expandedTasks||writeGroceries)?EXPANDED_CONSENT_VERSION:0,writeConsentVersion:writeLife?WRITE_CONSENT_VERSION:0,consentVersion:CONSENT_VERSION,codeHash:hash(code),used:!approved,exp:clock()+CODE,uid:who.uid,authTime:who.authTime,provider:r.provider,client:r.client,challenge:r.challenge,expectedGeneration:old?.generation||0,categories},0);
   if(!put)fail('invalid_request');
   return {redirect:redirect(r,approved?{code}:{error:'access_denied'})}
  },
  async token(q){
   const c=client(q.client_id);
   if(q.resource!==RESOURCE||(q.scope!==undefined&&!scopeAllowed(q.scope,c.scope))||q.client_secret!==undefined)fail('invalid_request');
   if(q.grant_type==='authorization_code'){
    const code=unpack(q.code,'code');
    if(!code||!word(code.id)||!word(code.nonce)||q.redirect_uri!==CALLBACKS[c.provider]||typeof q.code_verifier!=='string'||!/^[-._~A-Za-z0-9]{43,128}$/.test(q.code_verifier))fail('invalid_grant');
    const key='code/'+code.id,row=await store.read(key),r=row?.value;
    if(!r||!validEffectiveScope(r)||!scopeAllowed(r.scope,c.scope)||r.consentVersion!==CONSENT_VERSION||!validCategories(r.categories)||!r.categories.length||r.used||r.exp<=clock()||r.provider!==c.provider||r.client!==q.client_id||!equal(r.codeHash,hash(q.code))||!equal(r.challenge,hash(q.code_verifier))||!await identity.active(r.uid,r.authTime,r.enrollment,r.accountMode))fail('invalid_grant');
    if(!await store.write(key,{used:true,exp:r.exp},row.generation))fail('invalid_grant');
    const g={id:grantId(r.uid,r.provider),uid:r.uid,authTime:r.authTime,accountMode:mode(r),enrollment:r.enrollment??'owner',timeZone:zone(r),provider:r.provider,client:r.client,categories:r.categories,permissionRevision:nonce(),consentVersion:CONSENT_VERSION,scope:r.scope,extensionWrites:extensionActions(r),extensionConsentVersion:r.extensionConsentVersion===EXTENSION_CONSENT_VERSION?EXTENSION_CONSENT_VERSION:0,writeProfile:r.writeProfile===true,writeGoals:r.writeGoals===true,setupConsentVersion:r.setupConsentVersion===SETUP_CONSENT_VERSION?SETUP_CONSENT_VERSION:0,writeFitness:r.writeFitness===true,writeNutrition:r.writeNutrition===true,workflows:r.workflows===true,domainConsentVersion:r.domainConsentVersion===DOMAIN_CONSENT_VERSION?DOMAIN_CONSENT_VERSION:0,writeLife:r.writeLife===true,expandedTasks:r.expandedTasks===true,writeGroceries:r.writeGroceries===true,expandedConsentVersion:r.expandedConsentVersion===EXPANDED_CONSENT_VERSION?EXPANDED_CONSENT_VERSION:0,writeConsentVersion:r.writeLife===true?WRITE_CONSENT_VERSION:0,audience:RESOURCE,exp:Math.min(clock()+LINK,r.accessUntil??Infinity),revoked:false};
    const next=mint(g);
    if(!await store.write('grant/'+g.id,next.record,r.expectedGeneration))fail('invalid_grant');
    return next.reply
   }
   if(q.grant_type==='refresh_token'){
    const t=unpack(q.refresh_token,'refresh');if(!t||!word(t.id)||!word(t.nonce))fail('invalid_grant');
    const key='grant/'+t.id,row=await store.read(key),g=row?.value;
    if(!g||g.id!==t.id||grantId(g.uid,g.provider)!==t.id||g.client!==q.client_id||g.provider!==c.provider||g.audience!==RESOURCE||!scopeAllowed(g.scope,c.scope)||q.scope!==undefined&&!scopeAllowed(q.scope,g.scope)||!equal(g.refreshHash,hash(q.refresh_token))||!await isActive(g))fail('invalid_grant');
    const next=mint(g);if(!await store.write(key,next.record,row.generation))fail('invalid_grant');
    return next.reply
   }
   fail('unsupported_grant_type')
  },
  async access(token){
   const t=unpack(token,'access');if(!t||!word(t.id)||!word(t.nonce))fail('invalid_token',401);
   const row=await store.read('grant/'+t.id),g=row?.value;
   if(!g||g.id!==t.id||grantId(g.uid,g.provider)!==t.id||g.audience!==RESOURCE||!equal(g.accessHash,hash(token))||!await isActive(g))fail('invalid_token',401);
   return {uid:g.uid,grantRevision:revision(g),writeScope:hasScope(g.scope,WRITE_SCOPE),groceryScope:hasScope(g.scope,GROCERY_SCOPE),fitnessScope:hasScope(g.scope,FITNESS_SCOPE),nutritionScope:hasScope(g.scope,NUTRITION_SCOPE),profileScope:hasScope(g.scope,PROFILE_SCOPE),goalsScope:hasScope(g.scope,GOALS_SCOPE),extensionScopes:extensionEligible(g),status:{version:VERSION,accountMode:mode(g),timeZone:zone(g),provider:g.provider,accountLinked:true,selectedCategories:[...g.categories],permissions:[SCOPE,...(writeEnabled(g)?[WRITE_SCOPE]:[]),...(groceryEnabled(g)?[GROCERY_SCOPE]:[]),...(fitnessEnabled(g)?[FITNESS_SCOPE]:[]),...(nutritionEnabled(g)?[NUTRITION_SCOPE]:[]),...(profileEnabled(g)?[PROFILE_SCOPE]:[]),...(goalsEnabled(g)?[GOALS_SCOPE]:[]),...selectedExtension(g).map(k=>EXTENSION_SCOPES[k])],realDataEnabled:true,selectedWriteCategories:[...(writeEnabled(g)?['life']:[]),...(groceryEnabled(g)?['groceries']:[]),...(fitnessEnabled(g)?['fitness']:[]),...(nutritionEnabled(g)?['nutrition']:[]),...(profileEnabled(g)?['profile']:[]),...(goalsEnabled(g)?['goals']:[]),...selectedExtension(g)],extensionActions:extensionActions(g),profileActions:profileEnabled(g),goalsActions:goalsEnabled(g),fitnessActions:fitnessEnabled(g),nutritionActions:nutritionEnabled(g),workflowActions:workflowEnabled(g),expandedTaskActions:expandedEnabled(g),groceryActions:groceryEnabled(g),writesEnabled:countEnabled(g)>0||profileEnabled(g)||goalsEnabled(g)||selectedExtension(g).length>0,confirmationRequired:true,notice:'Only explicitly selected categories may be read. Every action domain and combined workflow requires separate authorization and one-time confirmation.'}}
  },
  async status(who){
   const result=[];for(const provider of Object.keys(CALLBACKS)){const row=await store.read(grantKey(who.uid,provider)),g=row?.value;const linked=!!(g&&g.uid===who.uid&&await isActive(g));result.push(connection(provider,linked?g:null))}return result
  },
  async editPermissions(who,{provider,categories,expectedRevision,approved,consentVersion,writeLife,writeConsentVersion,expandedTasks,writeGroceries,expandedConsentVersion,writeFitness,writeNutrition,workflows,domainConsentVersion,writeProfile,writeGoals,setupConsentVersion,extensionWrites,extensionConsentVersion}){
   // This is an authenticated browser management action only, never an MCP tool.
   if(!Object.hasOwn(CALLBACKS,provider)||!validCategories(categories)||!calendarAllowed(who,categories)||!categories.length||!word(expectedRevision)||approved!==true||consentVersion!==CONSENT_VERSION||['writeLife','expandedTasks','writeGroceries'].some(k=>({writeLife,expandedTasks,writeGroceries})[k]!==undefined&&typeof ({writeLife,expandedTasks,writeGroceries})[k]!=='boolean'))fail();
   if([writeFitness,writeNutrition,workflows,writeProfile,writeGoals].some(v=>v!==undefined&&typeof v!=='boolean'))fail();
   if(!extensionFlags(extensionWrites))fail();
   if(!canWrite(who)&&[writeLife,expandedTasks,writeGroceries,writeFitness,writeNutrition,workflows,writeProfile,writeGoals].some(Boolean))fail('write_reauthorization_required',403);
   const canonical=CATEGORIES.filter(c=>categories.includes(c)),key=grantKey(who.uid,provider);
   for(let n=0;n<4;n++){
    const row=await store.read(key),g=row?.value;
    if(!g||g.uid!==who.uid||g.provider!==provider||!await isActive(g)||!equal(revision(g),expectedRevision))fail('stale_connection',409);
    const enabled=canonical.includes('life')&&(writeLife===undefined?writeEnabled(g):writeLife);
    if(writeLife===true&&(!canonical.includes('life')||!hasScope(g.scope,WRITE_SCOPE)||writeConsentVersion!==WRITE_CONSENT_VERSION))fail('write_reauthorization_required',403);
    const groceries=canonical.includes('nutrition')&&(writeGroceries===undefined?groceryEnabled(g):writeGroceries);
    const expanded=enabled&&(expandedTasks===undefined?expandedEnabled(g):expandedTasks);
    if(expandedTasks===true&&(!enabled||expandedConsentVersion!==EXPANDED_CONSENT_VERSION)||writeGroceries===true&&(!canonical.includes('nutrition')||!hasScope(g.scope,GROCERY_SCOPE)||expandedConsentVersion!==EXPANDED_CONSENT_VERSION))fail('write_reauthorization_required',403);
    const fitness=canonical.includes('fitness')&&(writeFitness===undefined?fitnessEnabled(g):writeFitness);
    const nutrition=canonical.includes('nutrition')&&(writeNutrition===undefined?nutritionEnabled(g):writeNutrition);
    const combined=[enabled,groceries,fitness,nutrition].filter(Boolean).length>=2&&(workflows===undefined?workflowEnabled(g):workflows);
    if(writeFitness===true&&(!fitness||!hasScope(g.scope,FITNESS_SCOPE)||domainConsentVersion!==DOMAIN_CONSENT_VERSION)||writeNutrition===true&&(!nutrition||!hasScope(g.scope,NUTRITION_SCOPE)||domainConsentVersion!==DOMAIN_CONSENT_VERSION)||workflows===true&&(!combined||domainConsentVersion!==DOMAIN_CONSENT_VERSION))fail('write_reauthorization_required',403);
    const profile=canonical.includes('profile')&&(writeProfile===undefined?profileEnabled(g):writeProfile),goals=canonical.includes('goals')&&(writeGoals===undefined?goalsEnabled(g):writeGoals);
    if(writeProfile===true&&(!profile||!hasScope(g.scope,PROFILE_SCOPE)||setupConsentVersion!==SETUP_CONSENT_VERSION)||writeGoals===true&&(!goals||!hasScope(g.scope,GOALS_SCOPE)||setupConsentVersion!==SETUP_CONSENT_VERSION))fail('write_reauthorization_required',403);
    const extensions=Object.fromEntries(EXTENSION_KEYS.map(k=>[k,canonical.includes(k)&&(extensionWrites?.[k]===undefined?extensionEnabled(g,k):extensionWrites[k])]));
    if(EXTENSION_KEYS.some(k=>extensionWrites?.[k]===true&&(!canWrite(who)||!extensions[k]||!hasScope(g.scope,EXTENSION_SCOPES[k])||extensionConsentVersion!==EXTENSION_CONSENT_VERSION)))fail('write_reauthorization_required',403);
    if(canonical.length===g.categories.length&&canonical.every(c=>g.categories.includes(c))&&enabled===writeEnabled(g)&&groceries===groceryEnabled(g)&&expanded===expandedEnabled(g)&&fitness===fitnessEnabled(g)&&nutrition===nutritionEnabled(g)&&combined===workflowEnabled(g)&&profile===profileEnabled(g)&&goals===goalsEnabled(g)&&EXTENSION_KEYS.every(k=>extensions[k]===extensionEnabled(g,k)))return connection(provider,g);
    const updated={...g,categories:canonical,extensionWrites:extensions,extensionConsentVersion:Object.values(extensions).some(Boolean)?EXTENSION_CONSENT_VERSION:0,writeProfile:profile,writeGoals:goals,setupConsentVersion:(profile||goals)?SETUP_CONSENT_VERSION:0,writeFitness:fitness,writeNutrition:nutrition,workflows:combined,domainConsentVersion:(fitness||nutrition||combined)?DOMAIN_CONSENT_VERSION:0,writeLife:enabled,expandedTasks:expanded,writeGroceries:groceries,expandedConsentVersion:(expanded||groceries)?EXPANDED_CONSENT_VERSION:0,writeConsentVersion:enabled?WRITE_CONSENT_VERSION:0,permissionRevision:nonce()};
    // CAS preserves concurrent token rotations, rejects intervening edits/reconnects.
    if(await store.write(key,updated,row.generation))return connection(provider,updated);
   }
   fail('temporarily_unavailable',503)
  },
  async disconnect(who,provider){
   if(!Object.hasOwn(CALLBACKS,provider))fail();
   const key=grantKey(who.uid,provider);
   for(let n=0;n<4;n++){const row=await store.read(key);if(await store.write(key,{revoked:true,exp:clock()+LINK},row?.generation||0))return {revoked:true,provider}}
   fail('temporarily_unavailable',503)
  },
  async revoke(q){
   const c=client(q.client_id);if(!str(q.token,4096))fail();
   const t=unpack(q.token,'access')||unpack(q.token,'refresh');
   if(!t||!word(t.id))return {};
   const key='grant/'+t.id;
   for(let n=0;n<4;n++){
    const row=await store.read(key),g=row?.value;if(!g||g.client!==q.client_id||g.provider!==c.provider||!(equal(g.accessHash,hash(q.token))||equal(g.refreshHash,hash(q.token))))return {};
    if(await store.write(key,{revoked:true,exp:clock()+LINK},row.generation))return {}
   }
   fail('temporarily_unavailable',503)
  }
 }
}
