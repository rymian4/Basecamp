import {APP,OAuthError} from './oauth.mjs';
import {NATIVE_VERSION} from './native-intelligence.mjs';
const HEADERS={'Cache-Control':'private, no-store','Content-Type':'application/json; charset=utf-8','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY'};
const paths=new Set(['/session','/ask','/read','/confirm','/revoke','/revise','/discard','/preferences','/preferences-save']);
export function createNativeHandler({identity,native}){
 return async(req,res)=>{
  const send=(status,body)=>{res.writeHead(status,HEADERS);res.end(body===undefined?'':JSON.stringify(body))};
  try{
   if(req.url==='/healthz'&&req.method==='GET'&&!req.headers.origin)return send(200,{version:NATIVE_VERSION,mode:'native-owner-alpha',confirmedWrites:true});
   if(!paths.has(req.url)||req.headers.origin!==APP)return send(403,{error:'invalid_origin_or_route'});
   res.setHeader('Access-Control-Allow-Origin',APP);res.setHeader('Vary','Origin');
   if(req.method==='OPTIONS'){res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');res.setHeader('Access-Control-Allow-Headers','authorization, content-type');return send(204)}
   if(req.method!=='POST')return send(405,{error:'method_not_allowed'});
   const token=/^Bearer ([A-Za-z0-9._~-]{1,8192})$/.exec(req.headers.authorization||'')?.[1];
   if(!token)return send(401,{error:'invalid_token'});
   if(!Buffer.isBuffer(req.rawBody)||req.rawBody.length>16384||Number(req.headers['content-length'])>16384||!/^application\/json(?:;|$)/i.test(req.headers['content-type']||'')||req.headers['content-encoding']&&req.headers['content-encoding']!=='identity')return send(400,{error:'invalid_request'});
   const verify=()=>identity.verify(token),who=await verify();
   if(!who||who.accountMode!=='owner')return send(403,{error:'owner_sign_in_required'});
   let body;try{body=JSON.parse(req.rawBody.toString('utf8'))}catch{return send(400,{error:'invalid_request'})}
   return send(200,await native({path:req.url.slice(1),who,body,verify}))
  }catch(e){
   const status=e instanceof OAuthError?e.status:503,code=e instanceof OAuthError?e.code:'temporarily_unavailable';
   if(res.headersSent)return res.end();
   return send(status,{error:code})
  }
 }
}
