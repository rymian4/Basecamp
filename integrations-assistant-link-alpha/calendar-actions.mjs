import {randomBytes} from 'node:crypto';
import * as z from 'zod/v4';
import {OAuthError} from './oauth.mjs';
const id=z.string().regex(/^[a-f0-9]{64}$/),date=z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const values={title:z.string().min(1).max(160),allDay:z.boolean(),start:z.string().max(32),end:z.string().max(32)};
export const calendarCommand=z.discriminatedUnion('type',[
 z.strictObject({type:z.literal('create_calendar_event'),calendarId:id,...values}),
 z.strictObject({type:z.literal('update_calendar_event'),calendarId:id,eventId:id,date,...values}),
 z.strictObject({type:z.literal('cancel_calendar_event'),calendarId:id,eventId:id,date})
]);
const fail=(code='insufficient_scope',status=403)=>{throw new OAuthError(code,status)};
const digest=x=>JSON.stringify(x);
const sameGrant=(a,b)=>a.uid===b.uid&&a.grantRevision===b.grantRevision&&a.status.provider===b.status.provider;
const requireGrant=(g,write)=>{if(g?.status?.accountMode!=='owner'||!g.status.selectedCategories?.includes('calendar')||write&&(!g.status.extensionActions?.calendar||!g.extensionScopes?.calendar))fail()};
const nonce=()=>randomBytes(32).toString('base64url');
const AUDIENCE='https://us-central1-basecamp-app-beta.cloudfunctions.net/basecampAppleCalendarActions';
const md='http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/identity';
export function createCalendarClient({url,fetchImpl=fetch}={}){
 // The deployment script supplies the actual canonical Cloud Run URI. No URL
 // or credential may come from assistant prompts or OAuth grant data.
 if(typeof url!=='string'||!/^https:\/\/basecampapplecalendaractions-(?:[a-z0-9-]+-uc\.a|252782198398\.us-central1)\.run\.app$/.test(url))throw Error('Invalid isolated calendar service URL');
 const getToken=async audience=>{
  const r=await fetchImpl(md+'?audience='+encodeURIComponent(audience)+'&format=full',{headers:{'Metadata-Flavor':'Google'},redirect:'error',signal:AbortSignal.timeout(3500)});
  if(!r.ok||r.headers.get('Metadata-Flavor')!=='Google')fail('temporarily_unavailable',503);
  const token=await r.text();if(!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)||token.length>4096)fail('temporarily_unavailable',503);
  return token
 };
 return async data=>{
  let response;
  const [transport,identity]=await Promise.all([getToken(url),getToken(AUDIENCE)]);
  try{response=await fetchImpl(url,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+transport,'X-Basecamp-Service-Identity':identity},body:JSON.stringify(data),redirect:'error',signal:AbortSignal.timeout(46000)})}
  catch{fail(data.op==='commit'?'calendar_outcome_unknown':'temporarily_unavailable',503)}
  let value;try{value=await response.json()}catch{fail(data.op==='commit'?'calendar_outcome_unknown':'temporarily_unavailable',503)}
  if(!response.ok){
   const codes={'permission-denied':['insufficient_scope',403],'failed-precondition':['calendar_access_required',409],'aborted':['stale_calendar_review',409],'invalid-argument':['invalid_request',400],'unknown-outcome':['calendar_outcome_unknown',503]};
   const [code,status]=codes[value?.error]??[data.op==='commit'?'calendar_outcome_unknown':'temporarily_unavailable',503];fail(code,status);
  }
  return value
 }
}
export function createCalendarActions({store,call,clock=Date.now}){
 const recheck=async(grant,get,write)=>{const next=await get();requireGrant(next,write);if(!sameGrant(grant,next))fail('stale_connection',409);return next};
 const payload=(g,data)=>({uid:g.uid,timeZone:g.status.timeZone,...data});
 return {
  async read(grant,{from,days=7},get){
   requireGrant(grant,false);
   if(from===undefined)from=new Intl.DateTimeFormat('en-CA',{timeZone:grant.status.timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(clock()));
   if(!date.safeParse(from).success||!Number.isInteger(days)||days<1||days>7)fail('invalid_request',400);
   const result=await call(payload(grant,{op:'read',from,days}));await recheck(grant,get,false);return result;
  },
  async preview(grant,command,get){
   requireGrant(grant,true);const parsed=calendarCommand.safeParse(command);if(!parsed.success)fail('invalid_request',400);
   const operationId=randomBytes(16).toString('hex'),reviewId=nonce(),expiresAt=clock()+300000;
   const result=await call(payload(grant,{op:'preview',command:parsed.data,operationId}));
   await recheck(grant,get,true);
   if(!calendarCommand.safeParse(result?.command).success||!result.preview||!result.proof||!result.connectionRevision)fail('temporarily_unavailable',503);
   const record={kind:'calendar-review-v1',uid:grant.uid,provider:grant.status.provider,grantRevision:grant.grantRevision,exp:expiresAt,command:result.command,operationId,expected:{preview:result.preview,proof:result.proof,connectionRevision:result.connectionRevision}};
   if(!await store.write('code/'+reviewId,record,0))fail('temporarily_unavailable',503);
   return {state:'review_required',reviewId,command:record.command,preview:result.preview,expiresAt,readOnlyPreview:true,confirmationRequired:true,notice:'No calendar event changed. Show every exact value and the date to the user; wait for a separate explicit affirmative reply.'}
  },
  async confirm(grant,{reviewId,command,confirmed},get){
   requireGrant(grant,true);if(confirmed!==true||typeof reviewId!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(reviewId)||!calendarCommand.safeParse(command).success)fail('invalid_request',400);
   const key='code/'+reviewId,row=await store.read(key),r=row?.value;
   if(!r||r.kind!=='calendar-review-v1'||r.uid!==grant.uid||r.provider!==grant.status.provider||r.grantRevision!==grant.grantRevision||r.exp<=clock()||digest(r.command)!==digest(calendarCommand.parse(command)))fail('stale_calendar_review',409);
   await recheck(grant,get,true);
   // Consume before any external write. Unknown provider outcomes cannot be retried.
   if(!await store.write(key,{used:true,exp:r.exp},row.generation))fail('stale_calendar_review',409);
   await recheck(grant,get,true);
   const result=await call(payload(grant,{op:'commit',command:r.command,operationId:r.operationId,expected:r.expected}));
   if(result?.state!=='saved'||!result.action)fail('calendar_outcome_unknown',503);
   return {...result,notice:'Apple accepted this exact event action. Refresh the calendar to see the change.'}
  }
 }
}
