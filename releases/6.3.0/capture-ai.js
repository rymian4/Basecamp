// The planner has no credentials or network access. Quick entry can only
// request an optional, one-use rewrite of text reviewed in the parent window.
const kinds=new Set(['home','life','task','habit','list','grocery','health','body','meal','mealPlan','prep','exercise','training']);
export async function rewriteEntry(call,text,kind,valid){
 if(typeof text!=='string'||text.length>1200||!text.trim()||!kinds.has(kind))throw Error('Invalid request');
 const prompt='Rewrite a personal planner entry as plain, concise commands for '+kind+'. Output only rewritten text. Do not do the actions or give advice. Keep every fact, date, name, quantity, unit, negation, and whether planned or already done. Never invent missing values. Use one line per separate action on Home. Keep lists and sets together. Examples: I had eggs for breakfast. Call Sam Friday at 2pm. Pick up milk and eggs. I did 3 sets of 100 jump rope swings. If unclear, repeat the original. Entry follows.\n'+text;
 let token;
 try{
  const start=await call('session',{read:[],write:[],analysis:[],contextPlanning:false,conversation:false,workflows:false,timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone,confirmed:true,consent:'native-session-v1'});
  token=start?.session;
  if(!token||!valid())throw Error('Session unavailable');
  const result=await call('ask',{session:token,message:prompt,consent:'native-prompt-v1'});
  if(!valid()||result?.state!=='answer'||result.contextual||result.contextSource||typeof result.text!=='string'||result.text.length>1200||!result.text.trim())throw Error('No rewrite');
  return result.text.trim();
 }finally{
  if(token)try{await call('revoke',{session:token})}catch{}
 }
}
export function quickAIHost(current,transport){
 let pending=null;
 function clear(){const old=pending;pending=null;if(old?.dialog){old.dialog.close();old.dialog.remove()}}
 function handle(owner,msg){
  const {id,type}=msg;
  if(!Number.isSafeInteger(id)||id<1||!current(owner))return;
  if(type==='quick-cancel'){if(pending?.owner===owner&&pending.id===id)clear();return}
  if(type!=='quick-refine'||!kinds.has(msg.kind)||typeof msg.text!=='string'||msg.text.length>1200||!msg.text.trim()||Object.keys(msg).length!==4)return;
  const reply=(text='',error='')=>{if(current(owner))owner.port.postMessage({type:'quick-reply',id,text,error})};
  if(pending||document.querySelector('dialog[open]')){reply('','Close the other dialog and try again.');return}
  const dialog=document.createElement('dialog');
  dialog.setAttribute('aria-labelledby','bc-ai-qa-title');
  dialog.style.cssText='max-width:440px;width:calc(100% - 32px);max-height:80dvh;border:1px solid #cfd8e1;border-radius:20px;padding:20px;background:#fff;color:#223448;box-shadow:0 12px 60px #11294042;font:15px/1.45 system-ui';
  dialog.innerHTML='<h2 id="bc-ai-qa-title" style="font-size:19px;margin:0">Refine with Intelligence?</h2><p>Send the text below to the AI provider for a rewrite. This session has no access to your saved records. Review the suggestion before saving.</p><blockquote style="margin:10px 0 16px;padding:12px;background:#f0f4f8;border-radius:12px;white-space:pre-wrap;overflow-wrap:anywhere;max-height:30dvh;overflow:auto"></blockquote><div style="display:flex;justify-content:flex-end;gap:10px"><button type="button" style="min-height:44px;padding:10px 15px">Cancel</button><button type="button" style="background:#223448;color:white;border-radius:10px;min-height:44px;padding:10px 15px">Send for rewrite</button></div>';
  dialog.querySelector('blockquote').textContent=msg.text;
  const ticket=pending={owner,id,dialog},valid=()=>pending===ticket&&current(owner);
  const [cancel,submit]=dialog.querySelectorAll('button');
  cancel.onclick=dialog.oncancel=e=>{e.preventDefault();if(valid()){clear();reply()}};
  submit.onclick=async()=>{
   if(!valid()||submit.disabled)return;
   submit.disabled=true;submit.textContent='Refining…';
   try{
    const text=await rewriteEntry((path,body)=>transport(owner,path,body),msg.text,msg.kind,valid);
    if(valid())reply(text);
   }catch{if(valid())reply('','Intelligence is unavailable. Your original entry is still here.')}
   finally{if(pending===ticket)clear()}
  };
  document.body.appendChild(dialog);dialog.showModal();
 }
 return {handle,clear};
}
