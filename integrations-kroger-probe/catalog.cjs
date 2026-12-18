'use strict';
// Read-only Kroger public catalog adapter: no customer accounts, cart, orders,
// planner access, redirects, or credential/token logging.
const BASE='https://api.kroger.com/v1/';
const MAX_BODY=2_000_000;
class CatalogError extends Error {}
const fail=message=>{throw new CatalogError(message)};
const safeText=(value,max=160)=>typeof value==='string'?value.replace(/[\u0000-\u001f\u007f-\u009f]/g,' ').trim().slice(0,max):'';
const price=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0?value:null;
const tokenText=v=>typeof v==='string'&&v.length>0&&v.length<=8192&&!/[\s\u0000-\u001f\u007f]/.test(v);
const id=v=>typeof v==='string'&&/^\d{1,32}$/.test(v)?v:null;
function credentials(clientId,clientSecret){
 if(!tokenText(clientId)||clientId.includes(':')||!tokenText(clientSecret))fail('Kroger application credentials are missing or invalid.');
 return 'Basic '+Buffer.from(clientId+':'+clientSecret).toString('base64');
}
async function readJson(response){
 if(!response.ok){
  if(response.status===401||response.status===403)fail('Kroger rejected the API authorization. Check app credentials, environment, and registered APIs.');
  if(response.status===429)fail('Kroger API limit reached. Try again later.');
  if(response.status>=500)fail('Kroger is temporarily unavailable.');
  fail('Kroger rejected the request ('+response.status+').');
 }
 if(Number(response.headers?.get?.('content-length'))>MAX_BODY)fail('Kroger response exceeded the test limit.');
 if(!response.body?.getReader)fail('Kroger returned an unreadable response.');
 const reader=response.body.getReader();let size=0;const chunks=[];
 try{
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_BODY){await reader.cancel();fail('Kroger response exceeded the test limit.')}chunks.push(Buffer.from(value));}
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
 }catch(error){if(error instanceof CatalogError)throw error;fail('Kroger returned invalid or incomplete JSON.');}
 finally{reader.releaseLock()}
}
function locationRows(payload){
 if(!Array.isArray(payload?.data))fail('Unexpected Kroger store response.');
 return payload.data.slice(0,20).map(store=>{
  const locationId=id(store?.locationId),name=safeText(store?.name),a=store?.address||{};
  if(!locationId||!name)return null;
  return {locationId,name,chain:safeText(store.chain,60),address:[a.addressLine1,a.city,a.state,a.zipCode].map(x=>safeText(x,90)).filter(Boolean).join(', ')};
 }).filter(Boolean);
}
function productRows(payload){
 if(!Array.isArray(payload?.data))fail('Unexpected Kroger product response.');
 return payload.data.slice(0,20).map(p=>{
  const productId=id(p?.productId),name=safeText(p?.description);
  if(!productId||!name)return null;
  const items=(Array.isArray(p.items)?p.items:[]).slice(0,4).map(i=>({
   size:safeText(i?.size,60),regular:price(i?.price?.regular),promo:price(i?.price?.promo),
   pickup:typeof i?.fulfillment?.curbside==='boolean'?i.fulfillment.curbside:null,
   stock:safeText(i?.inventory?.stockLevel,35)||null
  }));
  return {productId,name,brand:safeText(p.brand,80),items,aisle:safeText(p.aisleLocations?.[0]?.description,80)||safeText(p.aisleLocations?.[0]?.number,20)||null};
 }).filter(Boolean);
}
function createCatalog({clientId,clientSecret,fetchImpl=globalThis.fetch,clock=Date.now,observe=()=>{}}){
 const authorization=credentials(clientId,clientSecret);let cached=null;
 async function request(stage,url,options){
  let response;
  try{response=await fetchImpl(url,{...options,redirect:'error',signal:AbortSignal.timeout(15000)});}
  catch{try{observe({stage,status:null,format:'transport'});}catch{}fail('Kroger request failed or timed out. No account or cart was changed.');}
  // Diagnostics disclose only the fixed operation, numeric HTTP status and broad
  // response format. No headers, URL parameters, raw body, credential, or token.
  const type=String(response.headers?.get?.('content-type')||'').toLowerCase();
  const format=type.includes('json')?'json':type.includes('html')?'html':'other';
  const meta=response.basecampDiagnostics;
  const edge=['akamai','cloudflare','not-identified'].includes(meta?.edge)?meta.edge:null;
  const reference=typeof meta?.reference==='string'&&/^[a-f\d][a-f\d.-]{7,99}$/i.test(meta.reference)?meta.reference:null;
  try{observe({stage,status:Number.isInteger(response.status)?response.status:null,format,...(edge?{edge}:{}),...(reference?{reference}:{})});}catch{}
  return readJson(response);
 }
 async function token(){
  if(cached&&cached.until>clock())return cached.value;
  const data=await request('oauth-token',new URL('connect/oauth2/token',BASE),{method:'POST',headers:{Authorization:authorization,'Content-Type':'application/x-www-form-urlencoded',Accept:'application/json'},body:new URLSearchParams({grant_type:'client_credentials',scope:'product.compact'}).toString()});
  if(!tokenText(data?.access_token)||String(data.token_type).toLowerCase()!=='bearer'||!Number.isFinite(Number(data.expires_in))||Number(data.expires_in)<=0)fail('Kroger returned an invalid application token.');
  cached={value:data.access_token,until:clock()+Math.max(0,Math.min(Number(data.expires_in),86400)-30)*1000};return cached.value;
 }
 async function get(path,params){
  const url=new URL(path,BASE);for(const [k,v] of Object.entries(params))url.searchParams.set(k,v);
  return request(path,url,{method:'GET',headers:{Authorization:'Bearer '+await token(),Accept:'application/json'}});
 }
 return Object.freeze({
  async locations(zip){if(typeof zip!=='string'||!/^\d{5}$/.test(zip))fail('Enter a five-digit U.S. ZIP code.');return locationRows(await get('locations',{'filter.zipCode.near':zip,'filter.limit':'20'}));},
  async products(locationId,term){if(!id(locationId)||typeof term!=='string'||term.trim().length<2||term.trim().length>80||/[\u0000-\u001f\u007f]/.test(term))fail('Choose a store and enter a product name (2–80 characters).');return productRows(await get('products',{'filter.locationId':locationId,'filter.term':term.trim(),'filter.limit':'15'}));}
 });
}
module.exports={CatalogError,createCatalog,locationRows,productRows};
