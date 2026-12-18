'use strict';
// A conventional server-to-server HTTPS client with an honest app-specific
// User-Agent, normal certificate verification, no redirects, no proxy,
// no browser impersonation, and bounded, sanitized upstream diagnostics.
const https=require('node:https');
const {Readable}=require('node:stream');
const {createGunzip,createInflate,createBrotliDecompress}=require('node:zlib');
const ROUTES=new Map([['/v1/connect/oauth2/token','POST'],['/v1/locations','GET'],['/v1/products','GET']]);
const USER_AGENT='Basecamp-KrogerCatalog/12.3.3';
const referencePattern=/(?:reference\s*#|reference\s+(?:id|number)\s*[:#]?)[ \t]*([a-f\d][a-f\d.-]{7,99})\b/i;
const canonicalType=value=>{const type=String(value||'').toLowerCase();return type.includes('json')?'application/json':type.includes('html')?'text/html':'application/octet-stream'};
function edgeLabel(value){const server=String(value||'').toLowerCase();return server.includes('akamai')?'akamai':server.includes('cloudflare')?'cloudflare':'not-identified'}
async function errorReference(res){
 if(canonicalType(res.headers?.['content-type'])!=='text/html'){res.resume();return null;}
 let size=0;const parts=[];
 try{for await(const chunk of res){const bytes=Buffer.from(chunk);size+=bytes.length;if(size>8192){res.destroy();break;}parts.push(bytes)}}
 catch{return null}
 if(size>8192)return null;
 return Buffer.concat(parts).toString('utf8').match(referencePattern)?.[1]||null;
}
function makeHttpsTransport({requestImpl=https.request}={}){
 return (url,options)=>new Promise((resolve,reject)=>{
  if(!(url instanceof URL)||url.origin!=='https://api.kroger.com'||url.username||url.password||url.hash||ROUTES.get(url.pathname)!==options?.method||options.redirect!=='error'){reject(Error('Unsupported catalog request'));return}
  const headers={...options.headers,'User-Agent':USER_AGENT,'Accept-Encoding':'identity'};
  if(typeof options.body==='string')headers['Content-Length']=Buffer.byteLength(options.body);
  let req;
  try{req=requestImpl(url,{method:options.method,headers,signal:options.signal},async res=>{
   try{
    const status=res.statusCode,contentType=canonicalType(res.headers?.['content-type']);
    if(!Number.isInteger(status)||status<200||status>599){res.destroy();reject(Error('Invalid response'));return}
    const outputHeaders={'Content-Type':contentType};
    const info={edge:edgeLabel(res.headers?.server),reference:null};
    let body=null;
    if(status>=200&&status<300&&status!==204&&status!==205){
     let stream=res;const encoding=String(res.headers?.['content-encoding']||'identity').toLowerCase();
     if(encoding==='gzip'||encoding==='deflate'||encoding==='br'){
      const decoder=encoding==='gzip'?createGunzip():encoding==='deflate'?createInflate():createBrotliDecompress();
      res.on('error',e=>decoder.destroy(e));stream=res.pipe(decoder);decoder.on('close',()=>{if(!res.complete)res.destroy()});
     }else if(encoding!=='identity'){res.destroy();reject(Error('Unsupported response encoding'));return}
     else if(/^\d+$/.test(String(res.headers?.['content-length']||'')))outputHeaders['Content-Length']=res.headers['content-length'];
     body=Readable.toWeb(stream);
    }else if(status===403){info.reference=await errorReference(res)}
    else res.resume();
    const response=new Response(body,{status,headers:outputHeaders});
    Object.defineProperty(response,'basecampDiagnostics',{value:info});
    resolve(response);
   }catch{res.destroy();reject(Error('Unable to read upstream response'))}
  });req.on('error',()=>reject(Error('HTTPS request failed')));req.end(options.body);}
  catch{reject(Error('HTTPS request failed'))}
 });
}
module.exports={makeHttpsTransport,USER_AGENT};
