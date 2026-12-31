import {bcLife} from './life-actions.js';
import {bcMeals} from './meal-actions.js';
import {bcFitness} from './fitness-actions.js';
import {bcDates,bcWellness,bcCapturePlan} from './capture-core.js';
import {bcCaptureUI} from './capture-ui.js';

export function installCapture(editor){
 const once=(key,replacement)=>{
  if(editor.split(key).length!==2)throw Error('Unexpected quick entry source: '+key.slice(0,70));
  editor=editor.replace(key,()=>replacement);
 };
 const source=[bcLife,bcMeals,bcFitness,bcDates,bcWellness,bcCapturePlan,bcCaptureUI].map(f=>f.toString()).join('\n');
 const start='window.connectAlphaControls(function connectEditor(send){';
 once(start,source+'\n'+start+'\n const capture=bcCaptureUI(send);');
 once('status(key){\n   if(indicator','quickReply:msg=>capture.reply(msg),\n  status(key){\n   if(indicator');
 once("if(type==='focus'&&n===1)return ui.focus();","if(type==='quick-reply'&&n===4)return ui.quickReply(msg);\n    if(type==='focus'&&n===1)return ui.focus();");
 once("const item={id,title,type:scheduledListDefinition(state,val(","const item={...(type==='habit'&&Array.isArray(state.todoItems?.[id]?.pauseDates)?{pauseDates:state.todoItems[id].pauseDates}:{}),id,title,type:scheduledListDefinition(state,val(");
 once('const homeActionCatalog={',"const homeActionCatalog={\n 'quick-add':{label:'Quick Add',icon:'spark',run:()=>bcQuickHome()},");
 once("'a:add-meal':['Nutrition'","'a:quick-add':['Overview','Type or dictate updates across your day'],\n  'a:add-meal':['Nutrition'");
 const spark='<path d="M10 4c1 6 2 7 8 8-6 1-7 2-8 8-1-6-2-7-8-8 6-1 7-2 8-8ZM19 2v6m-3-3h6"/>';
 once("const paths={pulse:","const paths={spark:'"+spark+"',pulse:");
 once('<div class="v6-home-head-actions">','<div class="v6-home-head-actions"><button type="button" class="home-link bc-home-capture" aria-label="Quick Add" title="Quick Add" onclick="bcQuickHome()"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">'+spark+'</svg></button>');
 once('a71AddContext={date,preset,replaceSlot};','a71AddContext={date,preset,replaceSlot};document.getElementById("bc-advanced-meal").hidden=!!replaceSlot;');
 once('<h3 id="a71-add-title">Add meal</h3>','<h3 id="a71-add-title">Add meal</h3><button class="bc-qa-launch bc-qa-icon" id="bc-advanced-meal" type="button" title="Plan multiple meals" aria-label="Plan multiple meals with quick entry">✦</button>');
 // Keep the short one-tap form. Hand ranges to the same preview as Meal plan.
 once("const date=food?a71AddContext.date:workoutDate;",`const date=food?a71AddContext.date:workoutDate;
   if(food&&!a71AddContext.replaceSlot&&/\\b(through|thru|this week|next week|tomorrow|yesterday|mon(day)?|tue(sday)?|wed(nesday)?|thu(rsday)?|fri(day)?|sat(urday)?|sun(day)?)\\b/i.test(text)){
    if(commit){document.getElementById('bc-advanced-meal').click();return}
    button.hidden=false;button.textContent='Review meal dates';return;
   }`);
 once('</head>','<style>'+CAPTURE_CSS+'</style></head>');
 return editor;
}
const CAPTURE_CSS=`
#planner-content button.bc-qa-launch,body button.bc-qa-launch{
 display:inline-flex;align-items:center;justify-content:center;gap:7px;grid-column:1/-1;
 width:fit-content;max-width:100%;min-height:40px;padding:6px 12px;margin:2px 0 6px;
 color:var(--accent-text);border:1px solid var(--accent-border);border-radius:12px;
 background:var(--accent-soft);font:650 14px/1.25 system-ui;box-shadow:none;white-space:normal
}
body button.bc-qa-launch span{font-size:17px;line-height:1}
#planner-content button.bc-qa-icon,body button.bc-qa-icon{margin:0;width:42px;min-width:42px;height:42px;padding:0;flex:0 0 auto}
#planner-content button.bc-qa-launch[hidden],body button.bc-qa-launch[hidden],#bc-capture [hidden]{display:none!important}
#planner-content #home .home-intro .v6-home-head-actions .bc-home-capture{width:42px;background:var(--accent);color:var(--on-accent);border-color:transparent;min-height:42px}
@media(max-width:500px){
 #planner-content #home .home-intro .v6-home-head-actions .v6-goals-link span{display:none}
 #planner-content #home .home-intro .v6-home-head-actions .v6-goals-link svg{display:block}
 #planner-content #home .home-intro .v6-home-head-actions .v6-goals-link{width:40px}
 #planner-content #home .home-intro{gap:5px;flex-wrap:wrap}
}
#bc-capture{position:fixed;inset:auto 0 0;margin:0 auto;width:min(100%,520px);max-width:100%;
 border:0;border-radius:24px 24px 0 0;background:var(--surface);color:var(--ink);
 padding:17px 17px max(16px,env(safe-area-inset-bottom));box-shadow:0 -8px 48px #0d1b322b;
 max-height:min(88dvh,710px);overflow:hidden;font-family:inherit;box-sizing:border-box}
#bc-capture *{box-sizing:border-box;min-width:0}
#bc-capture > *{width:100%;max-width:100%;margin-inline:0}
#bc-capture .qa-heading>div{display:block}
#bc-capture .qa-tools small{flex:1}
#bc-capture .qa-heading,#bc-capture .qa-footer,#bc-capture .qa-tools{flex-wrap:wrap}
#bc-capture[open]{display:flex;flex-direction:column;gap:10px}
#bc-capture::backdrop{background:rgba(10,22,39,.4)}
#bc-capture .qa-heading,#bc-capture .qa-footer,#bc-capture .qa-tools{display:flex;position:static;align-items:center;justify-content:space-between;gap:8px;background:none;color:inherit;border:0;padding:0;margin:0;flex:none}
#bc-capture h3{margin:2px 0 0;font-size:21px;letter-spacing:-.45px;line-height:1.2}
#bc-capture .qa-kicker{color:var(--accent-text);font:700 10px/1.2 system-ui;letter-spacing:1.6px}
#bc-capture button{margin:0;box-shadow:none;min-height:42px;padding:8px 13px;width:auto;font:650 14px/1.28 system-ui;border-radius:12px;cursor:pointer}
#bc-capture #bc-cap-close{width:42px;height:42px;border:none;border-radius:50%;padding:0;font-size:22px;background:var(--subtle-surface);color:var(--ink)}
#bc-cap-input{width:100%;font:400 16px/1.4 system-ui;min-height:72px;height:76px;flex:none;background:var(--subtle-surface);border:1px solid var(--input-border);padding:12px;border-radius:14px;resize:none;margin:0;color:var(--ink)}
#bc-cap-input:focus{outline:2px solid var(--accent);outline-offset:1px}
#bc-capture small,#bc-cap-message{font-size:13px;line-height:1.4;color:var(--muted);overflow-wrap:anywhere}
#bc-cap-message{white-space:pre-line}
#bc-capture .qa-tools{margin:-8px 0}
#bc-capture #bc-cap-ai{background:none;border:0;color:var(--accent-text);font-size:13px;padding:3px;flex:none}
#bc-cap-results{overflow:auto;overscroll-behavior:contain;min-height:48px;padding:0 2px}
#bc-cap-examples{display:grid;gap:6px}
#bc-cap-examples button{text-align:left;border:1px solid var(--border);background:var(--surface);color:var(--ink);line-height:1.4;font-weight:480;white-space:normal}
#bc-cap-rows label{display:flex;flex-direction:row;gap:11px;align-items:center;padding:10px 0;min-height:48px;cursor:pointer;margin:0;border-bottom:1px solid var(--border)}
#bc-cap-rows input{margin:0;width:21px;height:21px;flex:none;accent-color:var(--accent)}
#bc-cap-rows label span{display:grid;gap:3px;min-width:0;overflow-wrap:anywhere}
#bc-cap-rows h4{color:var(--accent-text);font-size:12px;margin:14px 0 0}
#bc-cap-rows strong{font-size:15px;color:var(--ink);font-weight:640}
#bc-capture .qa-footer button{min-height:46px}
#bc-cap-save{flex:1;background:var(--accent);color:var(--on-accent);border:none}
#bc-capture button:disabled{opacity:.5;cursor:default}
@media(min-width:620px){#bc-capture{inset:0;margin:auto;border-radius:22px}}
@media(max-height:490px){#bc-capture{max-height:96dvh;gap:6px;padding:10px 14px}#bc-capture .qa-kicker{display:none}#bc-cap-input{height:58px;min-height:58px;padding:6px 10px}}
`;
