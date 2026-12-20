// The planner's existing settings remain its source of truth. Styling applies
// only to the isolated Alpha iframe; all existing controls and IDs are retained.
export function polishSettings(html){
 const css=`<style id="bc-alpha-settings-polish">
#v6-settings-dialog{border:1px solid var(--border);border-radius:20px 20px 0 0;background:var(--surface);color:var(--ink);max-height:88dvh;overflow:auto;overscroll-behavior:contain}
#v6-settings-dialog .v6-settings-groups{display:grid;gap:16px;padding:4px 0 12px}
#v6-settings-dialog .v6-settings-group{display:block;border:1px solid var(--border);border-radius:12px;background:var(--surface);padding:0;overflow:hidden;box-shadow:0 2px 5px #14203312}
#v6-settings-dialog .v6-settings-group>h3{margin:0;padding:12px 14px;font-size:12px;font-weight:800;letter-spacing:.04em;text-transform:uppercase;color:var(--accent-text);background:color-mix(in srgb,var(--accent) 13%,var(--surface));border-bottom:1px solid var(--border)}
#v6-settings-dialog .v6-settings-group>button,#v6-settings-dialog .v6-settings-group>details>summary{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;text-align:left;min-height:50px;padding:12px 14px;box-sizing:border-box;border:0;border-radius:0;background:transparent;color:var(--ink);font-weight:650;font-size:15px;line-height:1.35;white-space:normal}
#v6-settings-dialog .v6-settings-group>button+button,#v6-settings-dialog .v6-settings-group>button+details,#v6-settings-dialog .v6-settings-group>details+details,#v6-settings-dialog .v6-settings-group>details+button{border-top:1px solid var(--border)}
#v6-settings-dialog .v6-settings-group>button::after,#v6-settings-dialog .v6-settings-group>details>summary::after{content:'›';font-size:23px;color:var(--muted);font-weight:500;margin-left:auto}
#v6-settings-dialog .v6-settings-group>details[open]>summary::after{transform:rotate(90deg)}
#v6-settings-dialog .v6-settings-group>details>summary{list-style:none}
#v6-settings-dialog .v6-settings-group>details>summary::-webkit-details-marker{display:none}
#v6-settings-dialog .theme-menu{position:static;width:auto;max-width:none;margin:0;padding:12px 14px;border:0;box-shadow:none;border-top:1px solid var(--border);border-radius:0}
#v6-settings-dialog .theme-menu>h3{display:none}
#v6-settings-dialog .theme-menu>p{margin:0 0 12px}
#v6-settings-dialog .theme-grid{gap:8px}
#v6-settings-dialog .theme-option{min-height:48px}
#v6-settings-dialog #a6413-measurement-settings>div,#v6-settings-dialog #a6413-measurement-settings>p{margin:10px 14px}
#v6-settings-dialog #a6413-measurement-settings label{font-size:13px;font-weight:650}
#v6-settings-dialog #a6413-measurement-settings select{min-height:44px;width:100%;font-size:14px}
#v6-settings-dialog .a6411-pref-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:12px}
#v6-settings-dialog .hub-update-controls{padding:12px 14px}
#v6-settings-dialog .hub-update-controls .app-build{margin:0}
#v6-nav-dialog .v6-nav-row{min-height:48px;border:1px solid var(--border);border-radius:10px;margin:6px 0;padding:8px}
#v6-settings-dialog button:focus-visible,#v6-settings-dialog summary:focus-visible{outline:2px solid var(--accent);outline-offset:-3px}

/* Dedicated sub-sheets retain native controls, values and saving logic. */
.bc-setting-subdialog,#v6-nav-dialog,#bc-inbox-dialog:has(#bc-inbox-prefs:not([hidden])),#bc-guide-dialog{box-sizing:border-box;border:1px solid var(--border);border-radius:16px;background:var(--surface);color:var(--ink);padding:0;max-height:88dvh;max-width:calc(100% - 24px);width:min(460px,calc(100% - 24px));overflow:auto;overscroll-behavior:contain;box-shadow:0 12px 36px #17283d36}
.bc-setting-subdialog::backdrop,#v6-nav-dialog::backdrop,#bc-guide-dialog::backdrop{background:#152b4170}
.bc-setting-subhead,#v6-nav-dialog>.todo-editor-head,#bc-inbox-dialog:has(#bc-inbox-prefs:not([hidden]))>.bc-inbox-head,#bc-guide-dialog>.bc-guide-top{position:sticky;top:0;z-index:3;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 16px;margin:0;background:var(--surface);border-bottom:1px solid var(--border)}
.bc-setting-subhead h2,#v6-nav-dialog>.todo-editor-head h3,#bc-inbox-dialog .bc-inbox-head h2{font-size:19px;line-height:1.3;margin:0}
.bc-setting-subhead button,#v6-nav-dialog>.todo-editor-head button,#bc-inbox-dialog .bc-inbox-head button,#bc-guide-dialog>.bc-guide-top button{min-height:44px;min-width:44px;border:1px solid var(--border);border-radius:9px;background:var(--surface);color:var(--accent-text);font-weight:650;padding:8px 11px}
.bc-setting-subdialog>details{display:block;padding:16px}
.bc-setting-subdialog>details>summary{display:none}
.bc-setting-subdialog .theme-menu{display:block;position:static;inset:auto;width:auto;max-width:none;padding:0;background:transparent;border:0;box-shadow:none}
.bc-setting-subdialog .theme-menu h3{display:none}
.bc-setting-subdialog .theme-menu p{margin:0 0 14px;color:var(--muted);font-size:14px}
.bc-setting-subdialog .theme-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.bc-setting-subdialog .theme-option{display:flex;align-items:center;gap:9px;min-height:56px;border:1px solid var(--border);border-radius:11px;background:var(--surface);color:var(--ink);padding:10px;box-shadow:0 1px 4px #1420330e}
.bc-setting-subdialog .theme-option[aria-pressed="true"],.bc-setting-subdialog .theme-option.active{border-color:var(--accent);background:color-mix(in srgb,var(--accent) 11%,var(--surface));box-shadow:0 0 0 1px var(--accent)}
.bc-setting-subdialog .theme-swatch{width:28px;height:28px;flex:none;border-radius:8px}
.bc-setting-subdialog #a6413-measurement-settings .a6414-system,.bc-setting-subdialog #a6413-measurement-settings .a6411-pref-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:0;margin:0 0 14px;padding:4px 12px;border:1px solid var(--border);border-radius:12px;background:var(--surface)}
.bc-setting-subdialog #a6413-measurement-settings label{display:grid;grid-template-columns:1fr minmax(0,1.25fr);align-items:center;gap:12px;min-height:62px;padding:9px 0;font-size:14px;font-weight:650;color:var(--ink)}
.bc-setting-subdialog #a6413-measurement-settings label+label{border-top:1px solid var(--border)}
.bc-setting-subdialog #a6413-measurement-settings select{min-height:44px;width:100%;max-width:100%;font-size:14px;background:var(--surface);border:1px solid var(--border);border-radius:8px}
.bc-setting-subdialog #a6413-measurement-settings .a6411-pref-note{margin:0;font-size:13px;line-height:1.5;color:var(--muted)}
#v6-nav-dialog>p,#v6-nav-dialog #v6-nav-preview,#v6-nav-dialog #v6-nav-rows{margin:12px 16px}
#v6-nav-dialog #v6-nav-preview{border:1px solid var(--border);border-radius:12px;background:color-mix(in srgb,var(--accent) 8%,var(--surface));padding:10px}
#v6-nav-dialog .v6-nav-row{min-height:54px;padding:8px;border:1px solid var(--border);border-radius:11px;background:var(--surface);box-shadow:0 2px 4px #1420330b;gap:8px}
#v6-nav-dialog .v6-nav-row button{min-width:38px;min-height:44px}
#v6-nav-dialog>.todo-editor-actions{position:sticky;bottom:0;z-index:2;background:var(--surface);border-top:1px solid var(--border);padding:12px 16px;margin:0;gap:8px}
#v6-nav-dialog>.todo-editor-actions button{min-height:44px}
#bc-inbox-dialog:has(#bc-inbox-prefs:not([hidden])) #bc-inbox-prefs{padding:14px 16px;margin:0;display:grid;gap:12px}
#bc-inbox-prefs fieldset{background:var(--surface);border:1px solid var(--border);border-radius:12px;padding:10px 12px;min-width:0}
#bc-inbox-prefs fieldset[hidden]{display:none!important}
#bc-inbox-prefs legend{font-size:14px;font-weight:750;color:var(--accent-text);padding:0 5px}
#bc-inbox-prefs .bc-pref-switch,#bc-inbox-prefs .bc-pref-time{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:48px;padding:8px 0;border-bottom:1px solid var(--border);font-size:14px}
#bc-inbox-prefs input[type=checkbox]{width:22px;height:22px;flex:none;accent-color:var(--accent)}
#bc-inbox-prefs input[type=time]{font-size:14px;min-height:44px;border:1px solid var(--border);border-radius:8px;background:var(--surface)}
#bc-inbox-prefs .bc-pref-help{font-size:13px;color:var(--muted);line-height:1.45;margin:8px 0}
#bc-guide-dialog>.bc-guide-nav,#bc-guide-dialog>.bc-guide-items,#bc-guide-dialog>h3,#bc-guide-dialog>p{margin-inline:16px}
#bc-guide-dialog>.bc-guide-footer{bottom:0;padding:12px 16px;margin:0;border-top:1px solid var(--border)}
#bc-guide-dialog .bc-guide-footer button,#bc-guide-dialog .bc-guide-nav select{min-height:44px}
#bc-home-grid-dialog .bc-grid-editor-head{padding:12px 14px;gap:7px;border-bottom:1px solid var(--border);background:var(--surface)}
#bc-home-grid-dialog .bc-grid-editor-head button{min-height:44px}
#bc-home-grid-dialog .bc-grid-editor-label{padding-block:8px}
@media(max-width:520px){.bc-setting-subdialog,#v6-nav-dialog,#bc-inbox-dialog:has(#bc-inbox-prefs:not([hidden])),#bc-guide-dialog{position:fixed;inset:auto 0 0;margin:0;width:100%;max-width:100%;border-radius:18px 18px 0 0}}
</style>`;
 html=html.replace('function connectEditor(send){','function connectEditor(send){\n ('+installSettingsViews.toString()+')();');
 html=html.replace("    if(type==='focus'&&n===1)return ui.focus();","    if(type==='focus'&&n===1)return ui.focus();\n    if(type==='settings-return'&&n===1)return ui.openSettings();");
 html=html.replace('focus:()=>{(opener===access','openSettings:()=>{if(!document.getElementById("v6-settings-dialog").open)toggleAppSettings()}, focus:()=>{(opener===access');
 html=html.replace("const picker=by('theme-picker');if(picker){picker.open=true;picker.scrollIntoView?.({block:'nearest',behavior:'auto'})}","by('bc-appearance-settings')?.click()");
 html=html.replace("document.getElementById('bc-automations-settings').onclick=()=>{if(document.getElementById('v6-settings-dialog').open)toggleAppSettings();send({type:'automations-open'})}","document.getElementById('bc-automations-settings').onclick=()=>{if(document.getElementById('v6-settings-dialog').open)toggleAppSettings();send({type:'automations-settings-open'})}");
 return html.replace('<h3>Personalization</h3>','<h3>Preferences</h3>')
 .replace('<summary>Measurement Preferences</summary>','<summary>Measurement units</summary>')
 .replace('<h3>Intelligence</h3>','<h3>Basecamp Intelligence</h3>')
 .replace('>Intelligence access</button>','>Built-in Intelligence data access</button>')
 .replace('</head>',css+'</head>');
}

// Runs solely inside the existing sandbox editor. The original details and all
// input elements are moved intact; there is only one instance of each control.
function installSettingsViews(){
 const by=id=>document.getElementById(id);
 for(const [detailId,buttonId,title] of [['theme-picker','bc-appearance-settings','Appearance'],['a6413-measurement-settings','bc-measurement-settings','Measurement units']]){
  const detail=by(detailId);
  if(!detail)continue;
  const trigger=document.createElement('button');trigger.type='button';trigger.id=buttonId;trigger.textContent=title;trigger.setAttribute('aria-haspopup','dialog');
  detail.before(trigger);
  const dialog=document.createElement('dialog');dialog.id=buttonId+'-dialog';dialog.className='bc-setting-subdialog';dialog.setAttribute('aria-labelledby',buttonId+'-title');
  const head=document.createElement('div');head.className='bc-setting-subhead';
  const label=document.createElement('h2');label.id=buttonId+'-title';label.textContent=title;
  const done=document.createElement('button');done.type='button';done.textContent='Done';done.onclick=()=>dialog.close();
  head.append(label,done);dialog.append(head,detail);document.body.append(dialog);
  trigger.onclick=()=>{if(dialog.open)return;detail.open=true;dialog.showModal();dialog.scrollTop=0;};
  detail.addEventListener('toggle',()=>{if(dialog.open&&!detail.open)dialog.close()});
  dialog.addEventListener('close',()=>{detail.open=false;if(by('v6-settings-dialog').open)trigger.focus({preventScroll:true})});
 }
 // Notifications and Daily Intelligence share a native preference editor.
 // Return only when opened from Settings (not when browsed as an inbox).
 let fromSettings=false;
 for(const id of ['bc-notices-settings','bc-daily-intelligence-settings']){
  by(id)?.addEventListener('click',()=>{fromSettings=!!by('v6-settings-dialog').open},{capture:true});
 }
 // The inbox is created later in connectEditor; listen at document capture.
 document.addEventListener('close',event=>{
  if(event.target.id!=='bc-inbox-dialog'||!fromSettings)return;
  fromSettings=false;
  if(!by('v6-settings-dialog').open)toggleAppSettings();
 },true);
}
