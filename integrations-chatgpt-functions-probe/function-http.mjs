// Firebase onRequest adapter: Functions Framework may have already consumed
// the request stream. Only req.rawBody is accepted; never reserialize req.body.
import {connection} from './fixtures.mjs';
export const MAX_BODY=12*1024;
export const FUNCTION_NAME='basecampChatGPTProbe';
export const FUNCTION_HOST='us-central1-basecamp-app-beta.cloudfunctions.net';
export const FUNCTION_PATH='/'+FUNCTION_NAME;
export const FUNCTION_ORIGIN='https://'+FUNCTION_HOST;
export const FUNCTION_MCP_URL=FUNCTION_ORIGIN+FUNCTION_PATH+'/mcp';
// The Functions gateway can preserve the public host or forward to the
// function's known Cloud Run service aliases. Never trust client forward headers.
const allowedHosts=Object.freeze([
 FUNCTION_HOST,
 'basecampchatgptprobe-252782198398.us-central1.run.app',
 'basecampchatgptprobe-r7jeoiky6a-uc.a.run.app'
]);
function error(res,status,message,allow){
 if(res.headersSent)return res.end();
 res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff',...(allow?{allow}:{})});
 res.end(JSON.stringify({error:message}));
}
export function createFunctionHandler(handler){
 if(!handler||typeof handler.fetch!=='function')throw TypeError('Explicit MCP handler required');
 const allowedOrigins=new Set([FUNCTION_ORIGIN,'https://chatgpt.com',...allowedHosts.map(x=>'https://'+x)]);
 return async(req,res)=>{
  if(!allowedHosts.includes(req.headers.host))return error(res,403,'Host not allowed');
  if(req.headers.origin&&!allowedOrigins.has(req.headers.origin))return error(res,403,'Origin not allowed');
  if(req.headers.authorization!==undefined||req.headers.cookie!==undefined)return error(res,400,'This demonstration does not accept credentials');
  // cloudfunctions.net may strip the function name or preserve it. Accept
  // only the two explicit path forms, no query parameters or extra paths.
  const path=req.url?.startsWith(FUNCTION_PATH+'/')?req.url.slice(FUNCTION_PATH.length):req.url;
  if(path==='/healthz'){
   if(req.method!=='GET')return error(res,405,'Method not allowed','GET');
   res.writeHead(200,{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});
   return res.end(JSON.stringify(connection()));
  }
  if(path!=='/mcp')return error(res,404,'Not found');
  if(req.method!=='POST')return error(res,405,'Stateless MCP accepts POST only','POST');
  if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||''))return error(res,415,'JSON required');
  if(req.headers['content-encoding']&&req.headers['content-encoding']!=='identity')return error(res,415,'Compressed requests are not accepted');
  const raw=req.rawBody;
  if(Number(req.headers['content-length'])>MAX_BODY||Buffer.isBuffer(raw)&&raw.length>MAX_BODY)return error(res,413,'Request too large');
  if(!Buffer.isBuffer(raw))return error(res,400,'Raw HTTP body required');
  try{
   const parsed=JSON.parse(raw.toString('utf8')),headers=new Headers();
   if(Array.isArray(parsed)||['subscriptions/listen','events/stream'].includes(parsed?.method))return error(res,400,'Batch and subscription streams are unavailable in this probe');
   for(const [k,v] of Object.entries(req.headers))if((['accept','content-type'].includes(k)||k.startsWith('mcp-'))&&typeof v==='string')headers.set(k,v);
   const result=await handler.fetch(new Request(FUNCTION_MCP_URL,{method:'POST',headers,body:raw,signal:AbortSignal.timeout(10000)}));
   const out=Buffer.from(await result.arrayBuffer()),responseHeaders={'cache-control':'no-store','x-content-type-options':'nosniff'};
   for(const [k,v] of result.headers)if(k==='content-type'||k.startsWith('mcp-'))responseHeaders[k]=v;
   res.writeHead(result.status,responseHeaders);res.end(out);
  }catch{error(res,400,'Invalid MCP request')}
 };
}
