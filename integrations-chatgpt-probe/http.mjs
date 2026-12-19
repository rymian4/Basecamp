import {createServer} from 'node:http';
import {connection} from './fixtures.mjs';
export const MAX_BODY=12*1024;
function error(res,status,message,allow){
 if(res.headersSent)return res.end();
 res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff',...(allow?{allow}:{})});
 res.end(JSON.stringify({error:message}));
}
function body(req){
 return new Promise((resolve,reject)=>{
  let chunks=[],size=0,failed=false;
  req.on('data',chunk=>{
   if(failed)return;
   size+=chunk.length;
   if(size>MAX_BODY){failed=true;chunks=[];reject(Object.assign(Error('Request too large'),{status:413}));return}
   chunks.push(chunk);
  });
  req.on('end',()=>{if(!failed)resolve(Buffer.concat(chunks))});
  req.on('aborted',()=>reject(Error('Request aborted')));
  req.on('error',reject);
 });
}
export function createProbeServer({handler,host,scheme='http'}){
 if(!handler||typeof handler.fetch!=='function'||typeof host!=='string'||!host||!['http','https'].includes(scheme))throw TypeError('Explicit MCP handler and host required');
 const origin=new URL(scheme+'://'+host).origin;
 if(new URL(origin).host!==host)throw TypeError('Invalid configured host');
 const local=scheme==='http'&&/^(127\.0\.0\.1|localhost):\d+$/.test(host);
 if(scheme==='http'&&!local)throw TypeError('HTTP is loopback only');
 const allowedOrigins=new Set([origin,'https://chatgpt.com']);
 const server=createServer({maxHeaderSize:8192},async(req,res)=>{
  // DNS rebinding and cross-origin protection. No forwarded host is trusted,
  // and this public synthetic endpoint never accepts authorization secrets.
  if(req.headers.host!==host)return error(res,403,'Host not allowed');
  if(req.headers.origin&&!allowedOrigins.has(req.headers.origin))return error(res,403,'Origin not allowed');
  if(req.headers.authorization!==undefined||req.headers.cookie!==undefined)return error(res,400,'This demonstration does not accept credentials');
  if(req.url==='/healthz'){
   if(req.method!=='GET')return error(res,405,'Method not allowed','GET');
   res.writeHead(200,{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});
   return res.end(JSON.stringify(connection()));
  }
  if(req.url!=='/mcp')return error(res,404,'Not found');
  if(req.method!=='POST')return error(res,405,'Stateless MCP accepts POST only','POST');
  if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||''))return error(res,415,'JSON required');
  if(req.headers['content-encoding']&&req.headers['content-encoding']!=='identity')return error(res,415,'Compressed requests are not accepted');
  if(Number(req.headers['content-length'])>MAX_BODY)return error(res,413,'Request too large');
  try{
   const raw=await body(req),headers=new Headers();
   // The probe offers no subscriptions or events. Refuse long-lived stream
   // requests before the SDK so a public caller cannot hold open an edge worker.
   const parsed=JSON.parse(raw.toString('utf8'));
   if(Array.isArray(parsed)||['subscriptions/listen','events/stream'].includes(parsed?.method))return error(res,400,'Batch and subscription streams are unavailable in this probe');
   for(const [k,v] of Object.entries(req.headers)){
    // Only protocol headers are forwarded. No cookie, token, proxy identity
    // or arbitrary browser headers are supplied to the MCP server.
    if((['accept','content-type'].includes(k)||k.startsWith('mcp-'))&&typeof v==='string')headers.set(k,v);
   }
   const result=await handler.fetch(new Request(origin+'/mcp',{method:'POST',headers,body:raw,signal:AbortSignal.timeout(10000)}));
   const out=Buffer.from(await result.arrayBuffer()),responseHeaders={'cache-control':'no-store','x-content-type-options':'nosniff'};
   for(const [k,v] of result.headers)if(k==='content-type'||k.startsWith('mcp-'))responseHeaders[k]=v;
   res.writeHead(result.status,responseHeaders);res.end(out);
  }catch(e){error(res,e?.status===413?413:400,e?.status===413?'Request too large':'Invalid MCP request')}
 });
 server.requestTimeout=15000;server.headersTimeout=10000;server.keepAliveTimeout=3000;
 return server;
}
