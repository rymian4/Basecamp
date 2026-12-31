// Shell changes apply after the domain-specific installers. The planner's
// stored state, original action handlers and sync contract stay unchanged.
export function polishPlanner(editor){
 const once=(key,next)=>{
  if(editor.split(key).length!==2)throw Error('Unexpected planner markup near '+key.slice(0,65));
  editor=editor.replace(key,()=>next);
 };
 // Keep the real settings rows and open dialogs, including their focus targets.
 function searchSettings(){
  const dialog=document.getElementById('v6-settings-dialog'),panel=document.getElementById('cloud-panel');
  const search=panel.querySelector('#bc-find-setting'),empty=panel.querySelector('#bc-no-setting');
  const aliases={
   'bc-personalize':'name interests user profile',
   'theme-picker':'theme color colour dark mode',
   'a6413-measurement-settings':'pounds kilograms miles kilometers length units metric temperature oz kg lb',
   'alpha-access':'data privacy permissions ai memory',
   'bc-native-access':'apple access privacy calendar sharing',
   'bc-daily-intelligence-settings':'briefing daily ai',
   'bc-automations-settings':'schedule plans workout meal',
   'bc-assistant-settings':'chatgpt link',
   'bc-notices-settings':'alerts reminders quiet hours',
   'bc-guide-settings':'guide tour help',
   'bc-release-notes':'release notes changes',
   'release-sync':'updates version sync status cloud app build',
   'bc-demo-settings':'sample sandbox'
  };
  const groups=[...panel.querySelectorAll('.v6-settings-group')].map(group=>{
   const title=group.querySelector('h3').textContent;
   const rows=[...group.children].filter(node=>node.matches('button,details,.hub-update-controls')).map(node=>{
    const words=[title,node.textContent,node.getAttribute('aria-label')||'',aliases[node.id]||'',node.hasAttribute('onclick')&&node.getAttribute('onclick').includes('NavSettings')?'tabs reorder menu':''].join(' ').toLowerCase();
    return {node,words};
   });
   return {group,rows};
  });
  function filter(){
   const words=search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
   let found=false;
   for(const {group,rows} of groups){
    let any=false;
    for(const {node,words:haystack} of rows){
     const match=words.every(w=>haystack.includes(w));
     node.toggleAttribute('data-filtered',!match);
     any=any||match;
    }
    group.toggleAttribute('data-filtered',!any);
    found=found||any;
   }
   empty.hidden=found;
   dialog.scrollTop=0;
  }
  search.addEventListener('input',filter);
  search.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&search.value){e.preventDefault();e.stopPropagation();search.value='';filter()}
   if(e.key==='Enter'){e.preventDefault();search.blur()}
  });
  dialog.addEventListener('close',()=>{if(!dialog.open){search.value='';filter()}});
 }
 const groups='<div class="v6-settings-groups">';
 once(groups,'<div class="bc-find"><input type="search" id="bc-find-setting" placeholder="Search settings" aria-label="Search settings" enterkeyhint="search" autocomplete="off" autocapitalize="none" spellcheck="false"><p role="status" id="bc-no-setting" hidden>No matching settings. Try a different word.</p></div>'+groups);
 once('function toggleAppSettings(){','('+searchSettings.toString()+')();\nfunction toggleAppSettings(){');
 once('>Measurement Preferences</summary>','>Measurement preferences</summary>');
 once('<span>Sync details</span>','<span>Sync &amp; updates</span>');
 once("?'View rest plan':'View today'", "?'View rest plan':'Open Fitness'");
 once(":'Open Fitness to add a workout or record a rest day.'",":'Add a workout, rest day or other activity.'");
 editor=editor.replaceAll('＋','+');

 // More useful examples and a compact, explicit review when only part of a
 // mixed request was understood. Choosing a subset must be clear before Save.
 once("placeholder||ideas[0]||'What changed?'","placeholder||(ctx.kind==='home'?'Describe one or more updates…':ideas[0])||'What changed?'");
 once("'Type or dictate with your keyboard'","'Type or dictate'");
 once('id="bc-cap-results"','id="bc-cap-results" tabindex="0" aria-label="Quick Add preview"');
 once('<div id="bc-cap-rows"></div>', '<div id="bc-cap-summary" hidden><span role="status" id="bc-cap-count"></span><button type="button" id="bc-cap-all">Select all</button></div><div id="bc-cap-rows"></div>');
 once("  saveBtn.textContent=!count?'Save':count===rows.length&&count>1?'Confirm all ('+count+')':count===1?'Save change':'Save '+count+' changes';",`  saveBtn.textContent=!count?'Save':count===1?'Save change':'Save '+count+' changes';
  by('bc-cap-summary').hidden=rows.length<2;
  by('bc-cap-count').textContent=count+' of '+rows.length+' selected';
  by('bc-cap-all').textContent=count===rows.length?'Clear selection':'Select all';`);
 once("input.oninput=()=>{reset();inputTimer=setTimeout(preview,210)};",`by('bc-cap-all').onclick=()=>{
  const all=rows.every(row=>row.check.checked);
  rows.forEach(row=>{row.check.checked=!all});selection();
 };
 input.oninput=()=>{
  previousAI='';ai.textContent='✦ Refine with AI';
  reset();inputTimer=setTimeout(preview,210)
 };`);
 once("examples.hidden=!!input.value.trim();by('bc-cap-results').scrollTop=0;", "examples.hidden=!!input.value.trim();by('bc-cap-summary').hidden=true;note.removeAttribute('data-warning');by('bc-cap-results').scrollTop=0;");
 once("note.textContent=changes.warning||(changes.length>1?'Choose what to save.':'');", "note.toggleAttribute('data-warning',!!changes.warning);note.textContent=changes.warning||'';");
 once("if(msg.error)note.textContent=msg.error;","if(msg.error)note.textContent=[msg.error,note.textContent].filter(Boolean).join(' ');");
 const styles=`
 /* Primary views use the same underline across all four subnavs. */
 #planner-content :is(#workout-subtabs,#meal-subtabs,#v6-life-subtabs,#a81-health-views):not([hidden]) {
  align-items:stretch;gap:0;min-width:0;margin:0 0 10px;border-bottom:1px solid var(--border);
  overflow-x:auto;overflow-y:hidden;overscroll-behavior-inline:contain;scrollbar-width:none
 }
 #planner-content :is(#workout-subtabs,#meal-subtabs,#v6-life-subtabs,#a81-health-views)>button {
  margin:0;line-height:1.2;flex:1 0 auto;min-width:44px;min-height:44px;padding:5px 6px;
  white-space:nowrap;border:0;border-radius:0;border-bottom:2px solid transparent;
  background:transparent;color:var(--muted);font-size:12px;letter-spacing:-.01em
 }
 #planner-content :is(#workout-subtabs,#meal-subtabs,#v6-life-subtabs,#a81-health-views)>button:is(.active,[aria-pressed=true]) {
  background:transparent;color:var(--accent-text);font-weight:750;border-bottom-color:var(--accent)
 }
 #planner-content :is(#workout-subtabs,#meal-subtabs,#v6-life-subtabs,#a81-health-views)::-webkit-scrollbar{display:none}
 @media(max-width:385px){
  #planner-content #meal-subtabs:not([hidden])>button{font-size:11.5px;padding-inline:5px}
 }
 @media(pointer:coarse),(max-width:700px){
  #planner-content #home .home-card .home-card-head button.home-collapse-toggle[data-home-collapse]{min-width:40px;min-height:40px;height:40px;flex:0 0 40px}
  #planner-content #home .home-card .home-card-head button.home-link{min-width:40px;min-height:40px}
  #planner-content :is(.p52-link,#category-manage-link,.a72-plan-day button,.a74-tabs button){min-height:40px}
  #planner-content #home .home-hero[data-training-status=empty] .home-state{display:none}
  #planner-content :is(input,select,textarea):focus,dialog :is(input,select,textarea):focus{font-size:max(16px,1em)}
 }
 #bc-home-grid-dialog .bc-grid-editor-head>div{display:block}
 #bc-home-grid-dialog .bc-grid-editor-head #bc-grid-title{color:var(--ink);font-size:17px;line-height:1.18;margin:0}
 #bc-home-grid-dialog .bc-grid-editor-head small{display:none}
 #bc-home-grid-dialog .bc-grid-editor-head button{padding-inline:10px}
 #v6-settings-dialog #cloud-panel .v6-settings-groups{gap:12px;margin-top:12px}
 #v6-settings-dialog #cloud-panel .v6-settings-group{margin:0}
 #v6-settings-dialog #cloud-panel [data-filtered],#cloud-panel.app-settings-closed .bc-find{display:none!important}
 #v6-settings-dialog #cloud-panel .bc-find{display:block;margin:0}
 #v6-settings-dialog #bc-find-setting{margin:0;display:block;width:100%;box-sizing:border-box;min-height:44px;padding:9px 13px;font:inherit;font-size:16px;line-height:1.3;border:1px solid var(--input-border);border-radius:12px;background:var(--input-bg,var(--surface));color:var(--ink)}
 #v6-settings-dialog #bc-no-setting{font-size:14px;line-height:1.45;color:var(--muted);margin:14px 4px}
 #v6-settings-dialog:has(#bc-find-setting:focus){height:calc(100dvh - 12px);max-height:min(900px,calc(100dvh - 12px))}
 #bc-capture #bc-cap-summary{display:flex;align-items:center;justify-content:space-between;gap:8px;color:var(--muted);font-size:13px}
 #bc-capture #bc-cap-all{background:none;border:0;font-size:13px;min-height:40px;padding:6px 2px;color:var(--accent-text)}
 #bc-capture #bc-cap-results{scrollbar-width:thin;scroll-padding-block:8px}
 #bc-capture #bc-cap-message[data-warning]{background:var(--subtle-surface);border-inline-start:3px solid var(--bc-attention-text);padding:9px 10px;color:var(--ink);border-radius:6px}
 #bc-capture #bc-cap-input{padding:9px 11px}
 #bc-capture #bc-cap-examples button{min-height:44px}
 #bc-capture .qa-footer{border-top:1px solid var(--border-soft);padding-top:10px}
 #bc-capture .qa-tools{margin-block:-8px}
 #bc-capture #bc-cap-rows label{min-height:48px;align-items:center}
 @media(max-height:515px) {
  #bc-capture[open]{max-height:100dvh;gap:6px;padding:6px 12px 8px;overflow-y:auto;border-radius:14px 14px 0 0}
  #bc-capture h3{font-size:17px}
  #bc-capture .qa-heading{min-height:40px}
  #bc-capture #bc-cap-close{min-height:40px;height:40px}
  #bc-capture #bc-cap-hint{display:none}
  #bc-capture .qa-tools{position:absolute;top:6px;right:65px;margin:0;width:auto;max-width:36%}
  #bc-capture #bc-cap-ai{min-height:40px;line-height:1.1;font-size:12px}
  #bc-capture .qa-heading>div{max-width:46%}
  #bc-capture #bc-cap-input{padding:6px 10px;line-height:1.32;min-height:56px;height:56px}
  #bc-capture .qa-footer{padding-top:6px}
  #bc-capture #bc-cap-results{min-height:54px}
  #bc-capture #bc-cap-rows label{padding:7px 0}
  #bc-capture #bc-cap-rows strong{font-size:14px}
 }
 @media(max-height:310px){
  #bc-capture[open]{overflow-y:auto}
  #bc-capture #bc-cap-results{flex:none;max-height:none}
 }
 @media(prefers-reduced-motion:reduce){
  #bc-capture *,#v6-settings-dialog *,#planner-content button{transition:none!important;animation:none!important}
 }
 `;
 once('</head>','<style id="bc-planner-polish">'+styles+'</style></head>');
 return editor;
}
