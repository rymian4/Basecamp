import {integrateDrinkTotals} from './drink-totals637.js';
import {exerciseNames} from '../6.3.6/exercise-names.js';
import {organize} from '../6.3.4/collections.js';
import {adaptMeals} from '../6.3.3/active-meals633.js';
import {adaptFitness} from '../6.3.3/active-fitness633.js';
import {installHydration} from './hydration637.js';
import {installMealSlots} from '../6.3.3/meal-slots633.js';
import {linkMealHabits} from '../6.3.2/meal-links632.js';
import {polishFitness} from '../6.3.2/fitness632.js';
import {polishNutrition} from '../6.3.2/nutrition632.js';
import {polishLife} from '../6.3.2/life632.js';
import {polishPlanner} from '../6.3.2/planner632.js';
import {installCapture} from "../6.3.0/capture-install.js";
import {quickAIHost} from "../6.3.0/capture-ai.js";
import {addQuickActions} from "../6.2.6/quick-actions.js";
import {addWorkoutEditing} from "../6.2.5/workout-editing.js";
import {preserveWorkoutOrder} from "../6.2.5/workout-order.js";
import {addVisualPolish} from "../6.2.5/visual-polish.js";
import {addSurfaceContrast} from "../6.2.5/surface-contrast.js";
import {homeGalleryMeta,filterHomeGallery,homeHoldMoved,widgetPreferenceSpec,normalizeWidgetPreferences,mergeWidgetPreferenceDraft,lifeWidgetData,widgetOccurrenceCanComplete,wellnessWidgetData,moduleWidgetData,widgetMealCanLog,dashboardWidgetData,gridSizesFor,gridFootprint,placeGridTiles,normalizeGrid,reconcileGrid,applyGridLayout,moveGridTile,gridDropTarget,gridEdgeScroll,installHomeGrid,HOME_GRID_CSS} from '../6.2.5/home-grid.js';
import {buildBriefing,installBriefing,readNotices,saveNotices,readSnoozes,setNoticeSnooze,normalizeNoticePreferences,withNoticePreferences,noticeAction,resolveNoticeAction} from '../6.2.5/briefing.js';
import {createHomeAI} from '../6.2.5/daily-ai.js';
import {createHomeAutomation} from '../6.2.5/automation-home.js';
import {syncDeliveryStatus} from '../6.2.5/sync-status.js';
import {readGuideState,dismissGuide,setShellTheme,GUIDE_IDS,connectGuide,GUIDE_CHAPTERS,guideEmpty,cacheShellTheme,readLaunchRoute} from '../6.2.5/guide.js';
// Keep the 11.2 recovery key so a reload never strands an existing tab draft.
// Alpha 11.4. Separate tab session, live reads, explicit review and transactional saves.
import {FRAME_PERMISSIONS,extractSnapshot,sandboxPage} from '../6.2.5/alpha-sandbox.js';
import {createAlphaSheet} from '../6.3.1/alpha-sheet.js';
import {mergePlanner} from '../6.3.2/alpha-merge.js';
import {installUpdates} from '../6.2.5/release-update.js';
import {mountReleaseNotes,registerRelease,acknowledgeRelease,releaseUpdateEntry} from './release-notes.js';
import {mountEmailAuth,supportedUser} from '../6.2.5/email-auth.js';
import {unprotectedRestDates,protectRestDates,readPlanner,validateEdit,equal,describeChanges,proposedPlanner,syncPlanner,draftText,recoverDraft} from '../6.3.2/alpha-sync.js';
const CONFIG={apiKey:"AIzaSyCe4b5NCWGqz6br51aLN2ahKDsAfOkJOc0",authDomain:"basecamp-app-beta.firebaseapp.com",projectId:"basecamp-app-beta",storageBucket:"basecamp-app-beta.firebasestorage.app",messagingSenderId:"252782198398",appId:"1:252782198398:web:06c21a1adad0fc5e00222f"};
const byId=id=>document.getElementById(id);
const production=document.body.dataset?.release==='6.3.7';
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
function mobileScrollEditor(editor){
 // One native scroll surface owns the header and page. Sticky headers keep
 // their resting positions, but the browser can carry the same drag directly
 // into its top-edge rubber band. Navigation remains a separate flex sibling.
 const nav=editor.match(/<nav id="app-bottom-nav"[\s\S]*?<\/nav>/g);
 if(nav?.length!==1||editor.split('<header class="hub-header">').length!==2||editor.split('<main class="wrap">').length!==2||editor.split('</main>').length!==2||editor.split('</head>').length!==2)throw Error('Unexpected planner layout');
 const style=`<style id="bc-mobile-scroll-layout">
 #bc-mobile-scroll{display:contents}
 @media(max-width:700px), (pointer:coarse) and (max-height:500px){
  html:root{height:100%;overflow:hidden;overscroll-behavior-y:none;background:var(--hero)}
  html:root body{height:100%;min-height:0;display:flex;flex-direction:column;overflow:hidden;overscroll-behavior-y:none;background:var(--hero)}
  html body #bc-mobile-scroll{display:block;flex:1 1 0;min-height:0;min-width:0;overflow-y:auto;overscroll-behavior-y:contain;-webkit-overflow-scrolling:touch;background:var(--hero);scrollbar-width:none;--bc-scroll-header:59px;--p521-sticky-top:var(--bc-scroll-header)}
  html body #bc-mobile-scroll::-webkit-scrollbar{display:none}
  html body #bc-mobile-scroll>.hub-header{position:sticky;top:0;z-index:100}
  html body #bc-mobile-scroll>main.wrap{width:100%;min-height:calc(100% - var(--bc-scroll-header) + 2px);margin:0 auto;padding-bottom:14px;background:var(--page)}
  html body>.app-bottom-nav{position:relative;inset:auto;flex:none;padding:8px 5px 3px;gap:2px;box-shadow:none}
  body:has(#planner-content.locked)>.app-bottom-nav{opacity:.5;pointer-events:none}
 }
 @media print{html body #bc-mobile-scroll{display:contents;overflow:visible}html body{height:auto;overflow:visible}}
 </style><script>
 function bcScrollViewport(){return matchMedia('(max-width:700px), (pointer:coarse) and (max-height:500px)').matches?document.getElementById('bc-mobile-scroll'):null}
 function bcScrollTo(...args){const viewport=bcScrollViewport();return viewport?viewport.scrollTo(...args):window.scrollTo(...args)}
 function bcScrollY(){const viewport=bcScrollViewport();return viewport?Math.max(0,viewport.scrollTop):window.scrollY}
 function bcScrollX(){const viewport=bcScrollViewport();return viewport?viewport.scrollLeft:window.scrollX}
 // Measure the real header, including wrapping and accessibility sizing.
 // The extra 2px gives even a short dashboard a native scroll boundary.
 function bcMeasureHeader(){
  const viewport=document.getElementById('bc-mobile-scroll'),header=viewport?.querySelector('.hub-header');
  if(!header)return;
  const refresh=()=>viewport.style.setProperty('--bc-scroll-header',Math.ceil(header.getBoundingClientRect().height)+'px');
  refresh();if(typeof ResizeObserver==='function')new ResizeObserver(refresh).observe(header);
  else window.addEventListener('resize',refresh);
 }
 document.addEventListener('DOMContentLoaded',bcMeasureHeader,{once:true});
 </script>`;
 return editor.replace(nav[0],'')
  .replace('<header class="hub-header">','<div id="bc-mobile-scroll"><header class="hub-header">')
  .replace('</main>','</main></div>'+nav[0])
  .replaceAll('#planner-content.locked>.app-bottom-nav','body:has(#planner-content.locked)>.app-bottom-nav')
  .replaceAll('html body #planner-content>.app-bottom-nav','html body>.app-bottom-nav')
  .replaceAll('body.app-keyboard-open #planner-content>.app-bottom-nav','body.app-keyboard-open>.app-bottom-nav')
  .replaceAll(':focus) #planner-content>.app-bottom-nav',':focus)>.app-bottom-nav')
  .replaceAll('#planner-content>.app-bottom-nav','body>.app-bottom-nav')
  .replaceAll('#planner-content .app-bottom-nav','body>.app-bottom-nav')
  .replaceAll('window.scrollTo','bcScrollTo')
  .replaceAll('window.scrollY','bcScrollY()')
  .replaceAll('window.scrollX','bcScrollX()')
  .replace('</head>',style+'</head>');
}
function releaseSettingsEditor(editor,build){
 if(!/^\d+\.\d+\.\d+$/.test(build))throw Error('Invalid release build');
 const sync=/<button type="button" id="release-sync"[\s\S]*?<\/button>/g;
 const buttons=editor.match(sync)||[];
 const about=/<section class="v6-settings-group"><h3>About Basecamp<\/h3><div class="hub-update-controls"><p class="app-build">App build [^<]+<\/p><\/div><\/section>/g;
 if(buttons.length!==1||(editor.match(about)||[]).length!==1)throw Error('Unexpected settings layout');
 const row=buttons[0].replace('</button>','<span>Sync details</span><span class="bc-sync-state" aria-hidden="true"></span></button>');
 const css='<style id="bc-release-settings-css">'+
 '#release-sync.app-sync-indicator{width:100%;height:auto;min-height:44px;display:flex;align-items:center;justify-content:flex-start;gap:10px;padding:10px 2px;border:0;border-bottom:1px solid var(--border,#dce3eb);border-radius:0;color:inherit;background:transparent;font-weight:650;text-align:left}'+
 '#release-sync.app-sync-indicator svg{flex:none;width:21px;height:21px}#release-sync[data-state=connected] svg{color:#16835b}#release-sync[data-state=busy] svg{color:#ad7a2d}#release-sync[data-state=attention] svg{color:#b33946}'+
 '#release-sync .bc-sync-state{margin-left:auto;font-size:12px;font-weight:500;opacity:.8}#release-sync[data-state=connected] .bc-sync-state:before{content:"Synced";}#release-sync[data-state=busy] .bc-sync-state:before{content:"Syncing";}#release-sync[data-state=attention] .bc-sync-state:before{content:"Check sync";}'+
 'body:has(#release-sync[data-state=attention]) #app-settings-toggle{position:relative}body:has(#release-sync[data-state=attention]) #app-settings-toggle:after{content:"";position:absolute;width:8px;height:8px;right:6px;top:6px;border-radius:50%;background:#ffb15b}</style>';
 const opener="if(indicator)indicator.onclick=()=>send({type:'sync'});";
 if(editor.split(opener).length!==2)throw Error('Unexpected sync handoff');
 const focus="document.getElementById('v6-settings-done').focus({preventScroll:true});";
 if(editor.split(focus).length!==2||editor.split('id="v6-settings-title"').length!==2)throw Error('Unexpected settings header');
 return editor.replace('id="v6-settings-title"','id="v6-settings-title" tabindex="-1"').replace(focus,"document.getElementById('v6-settings-title').focus({preventScroll:true});").replace(opener,"if(indicator)indicator.onclick=()=>{if(document.getElementById('v6-settings-dialog')?.open)toggleAppSettings();send({type:'sync'})};").replace(sync,'').replace(about,'<section class="v6-settings-group"><h3>About Basecamp</h3>'+row+'<div class="hub-update-controls"><p class="app-build">App build '+build+'</p></div></section>').replace('</head>',css+'</head>');
}
function releaseListHeadersEditor(editor){
 // Keep list actions and the existing navigation trail in one native row.
 // Never move the real action elements: custom list markup can be regenerated.
 const helper=String.raw`function bcRefreshListHeader(){
 const root=document.getElementById('planner-content'),returnRow=document.getElementById('a761-return-row'),returnButton=document.getElementById('a761-return-button');
 if(!root||!returnRow||!returnButton)return;
 root.classList.remove('bc-inline-list-return');
 const current=document.querySelector('.tab-panel:not([hidden])');
 if(!current||!['groceries','custom-list','todos'].includes(current.id))return;
 const row=current.querySelector('.lists-back-row'),back=row?.firstElementChild;
 if(!row||!back)return;
 if(row.hidden){row.removeAttribute('data-bc-compact-header');back.removeAttribute('data-bc-inline-back');return;}
 if(current.id==='todos'&&document.getElementById('todo-list-edit')?.hidden){
  row.removeAttribute('data-bc-compact-header');back.removeAttribute('data-bc-inline-back');return;
 }
 const hasTrail=!returnRow.hidden;
 row.setAttribute('data-bc-compact-header','true');
 back.setAttribute('data-bc-inline-back','true');
 back.textContent=hasTrail?returnButton.textContent:'\u2039 All lists';
 if(hasTrail){
  root.classList.add('bc-inline-list-return');
  back.setAttribute('aria-label',returnButton.getAttribute('aria-label')||'Back');
  back.onclick=()=>a761GoBack();
 }else{
  back.setAttribute('aria-label','Back to all lists');
  back.onclick=()=>openListsOverview();
 }
}
`;
 const css=String.raw`<style id="bc-release-list-header">
 #planner-content.bc-inline-list-return>#a761-return-row{display:none!important}
 #planner-content .tab-panel:not([hidden]) .lists-back-row[data-bc-compact-header]:not([hidden]){
  display:flex!important;align-items:center;justify-content:flex-start;flex-wrap:nowrap;
  gap:8px;min-width:0;margin:0 0 4px;padding:0;
 }
 #planner-content .tab-panel:not([hidden]) .lists-back-row[data-bc-compact-header]:not([hidden])>.home-link:not([hidden]){
  display:inline-block!important;box-sizing:border-box;flex:0 0 auto;
  width:auto;min-width:0;min-height:44px;padding:6px 2px!important;
  background:transparent;border:0;white-space:nowrap;font-size:12px;line-height:1.3;
 }
 #planner-content .tab-panel:not([hidden]) .lists-back-row[data-bc-compact-header]:not([hidden])>.home-link:first-child{
  flex:1 1 auto;text-align:left;overflow:hidden;text-overflow:ellipsis;
 }
 @media(max-width:350px){
  #planner-content .tab-panel:not([hidden]) .lists-back-row[data-bc-compact-header]:not([hidden]){gap:5px}
  #planner-content .tab-panel:not([hidden]) .lists-back-row[data-bc-compact-header]:not([hidden])>.home-link:not([hidden]){font-size:11px}
 }
 </style>`;
 const replaceOnce=(from,to)=>{
  if(editor.split(from).length!==2)throw Error('Unexpected list header layout');
  editor=editor.replace(from,()=>to);
 };
 replaceOnce('function a761RefreshReturn(){',helper+'function a761RefreshReturn(){');
 replaceOnce("btn.setAttribute('aria-label','Back to '+r.label)}","btn.setAttribute('aria-label','Back to '+r.label)}\n bcRefreshListHeader();");
 replaceOnce("if(control.closest('#a761-return-row'))return;","if(control.closest('#a761-return-row,[data-bc-inline-back=\"true\"]'))return;");
 replaceOnce("bindCustomListRows(root);\n}","bindCustomListRows(root);\n bcRefreshListHeader();\n}");
 replaceOnce("This list is unavailable.</p>';return}","This list is unavailable.</p>';bcRefreshListHeader();return}");
 replaceOnce("document.getElementById('todo-list-edit').hidden=!scoped||!!builtinScheduledLists[scoped.id];","document.getElementById('todo-list-edit').hidden=!scoped||!!builtinScheduledLists[scoped.id];bcRefreshListHeader();");
 replaceOnce('</head>',css+'</head>');
 return editor;
}
function releaseNutritionGroceriesEditor(editor){
 const replaceOnce=(from,to)=>{if(editor.split(from).length!==2)throw Error('Unexpected Nutrition navigation layout');editor=editor.replace(from,()=>to);};
 replaceOnce('<button type="button" data-v6-view="meal-plan" onclick="a71OpenPlan()">Plan</button>','<button type="button" data-v6-view="meal-plan" onclick="a71OpenPlan()">Plan</button><button type="button" data-v6-view="groceries" onclick="v6Nav(()=>openNutritionGroceries())">Groceries</button>');
 replaceOnce("let listsGroceries=false,activeListId=", "let bcGroceriesGroup='lists',listsGroceries=false,activeListId=");
 replaceOnce("if(id==='groceries')listsGroceries=true;", "if(id==='groceries'){listsGroceries=true;bcGroceriesGroup=todoView==='meals'?'meals':'lists';}");
 replaceOnce("if(id==='groceries')return 'lists';return sectionGroup[id]", "if(id==='groceries')return bcGroceriesGroup;return sectionGroup[id]");
 replaceOnce("function openListGroceries(){", "function openNutritionGroceries(){showTab('groceries','meals')}\nfunction openListGroceries(){");
 replaceOnce("else if(id==='groceries'){r.label='Groceries'}","else if(id==='groceries'){r.scope=bcGroceriesGroup;r.label=bcGroceriesGroup==='meals'?'Nutrition \\u00b7 Groceries':'Groceries'}");
 replaceOnce("else if(r.id==='custom-list'){activeCustomList", "else if(r.id==='groceries'){showTab(r.id,r.scope==='meals'?'meals':'lists')}\n  else if(r.id==='custom-list'){activeCustomList");
 replaceOnce("back.textContent=hasTrail?returnButton.textContent:'\\u2039 All lists';","const nutrition=current.id==='groceries'&&bcGroceriesGroup==='meals';\n back.textContent=hasTrail?returnButton.textContent:nutrition?'\\u2039 Nutrition':'\\u2039 All lists';");
 replaceOnce("back.setAttribute('aria-label','Back to all lists');\n  back.onclick=()=>openListsOverview();","back.setAttribute('aria-label',nutrition?'Back to Nutrition today':'Back to all lists');\n  back.onclick=()=>nutrition?v6Nav(()=>v6OpenNutrition('plan')):openListsOverview();");
 replaceOnce("b.setAttribute('aria-pressed',String(active))})}\nfunction navigateAppTab", "b.setAttribute('aria-pressed',String(active))});if(group==='meals'){const tabs=document.getElementById('meal-subtabs'),active=tabs.querySelector('button.active');if(active&&tabs.clientWidth){const a=active.getBoundingClientRect(),t=tabs.getBoundingClientRect();if(a.left<t.left)tabs.scrollLeft+=a.left-t.left;else if(a.right>t.right)tabs.scrollLeft+=a.right-t.right;}}}\nfunction navigateAppTab");
 replaceOnce('</head>','<style id="bc-nutrition-grocery-tabs">#meal-subtabs:not([hidden]){overflow-x:auto;overflow-y:hidden;overscroll-behavior-x:contain;scrollbar-width:none;flex-wrap:nowrap}#meal-subtabs::-webkit-scrollbar{display:none}#meal-subtabs>button{flex:1 0 auto;min-width:max-content;white-space:nowrap;padding-inline:4px} @media(max-width:350px){#meal-subtabs>button{padding-inline:5px}}</style></head>');
 return editor;
}
function releaseGuidedEditor(editor){
 const replaceOnce=(from,to)=>{if(editor.split(from).length!==2)throw Error('Unexpected walkthrough layout');editor=editor.replace(from,()=>to);};
 replaceOnce('<h3>Personalization</h3>','<h3>Personalization</h3><button type="button" id="bc-personalize">Profile &amp; interests</button>');
 replaceOnce('const homeActionCatalog={',`const homeActionCatalog={
 'health-today':{label:'Health today',icon:'pulse',run:()=>a81OpenHealth('today')},
 'health-checkin':{label:'Check in',icon:'check',run:()=>b5310OpenCheckin()},
 'health-trends':{label:'Health trends',icon:'chart',run:()=>a81OpenHealth('trends')},`);
 replaceOnce('function connectEditor(send){','function connectEditor(send){\n const guide=('+connectGuide.toString()+')(send,'+JSON.stringify(GUIDE_CHAPTERS)+','+guideEmpty.toString()+');\n document.getElementById("bc-personalize").onclick=()=>{if(document.getElementById("v6-settings-dialog").open)toggleAppSettings();send({type:"personalize"})};');
 replaceOnce("  window.scrollTo({top,left,behavior:'instant'});","  window.scrollTo({top,left,behavior:'instant'});guide.refresh();");
 replaceOnce("  busy,apply,wait:()=>{waiting=true},","  busy,apply,wait:()=>{waiting=true},guide:msg=>guide.init(msg.dismissed,msg.start),");
 replaceOnce("Intelligence access</button></section>",'Intelligence access</button></section><section class="v6-settings-group"><h3>Help</h3><button type="button" id="bc-guide-settings">Explore Basecamp</button></section>');
 replaceOnce("    if(type==='focus'&&n===1)return ui.focus();","    if(type==='focus'&&n===1)return ui.focus();\n    if(type==='guide-init'&&n===3&&Array.isArray(msg.dismissed)&&typeof msg.start==='boolean')return ui.guide(msg);");
 replaceOnce('</head>',"<style id=\"bc-guide-style\">\n#bc-first-use{display:block;margin:0 0 12px;padding:14px;border:1px solid var(--border);border-radius:14px;background:var(--surface);color:var(--ink);box-shadow:0 2px 10px var(--shadow)}\n#bc-first-use[hidden]{display:none!important}\n#bc-first-use h3{font-size:17px;line-height:1.3;margin:0 0 5px;color:var(--ink)}\n#bc-first-use p{font-size:13px;line-height:1.45;margin:0 0 8px;color:var(--muted)}\n.bc-guide-actions{display:flex;flex-wrap:wrap;gap:5px;align-items:center}\n.bc-guide-actions button{min-height:44px;font-size:13px;padding:6px 9px}\n#bc-first-use .bc-guide-actions button:last-child{border-color:transparent;background:transparent;color:var(--muted);margin-left:auto}\n#bc-guide-dialog{box-sizing:border-box;color:var(--ink);background:var(--surface);width:min(540px,calc(100% - 20px));max-width:100%;max-height:calc(100% - 20px);overflow:auto;overscroll-behavior:contain;border:1px solid var(--border);border-radius:18px;padding:16px;box-shadow:0 12px 44px #0004}\n#bc-guide-dialog::backdrop{background:#111e2d80}\n#bc-guide-dialog .bc-guide-top,#bc-guide-dialog .bc-guide-nav,#bc-guide-dialog .bc-guide-footer{display:flex;align-items:center;justify-content:space-between;gap:10px}\n#bc-guide-dialog .bc-guide-top h2{font-size:20px;line-height:1.2;margin:0}\n#bc-guide-dialog button,#bc-guide-dialog select{min-height:44px}\n#bc-guide-dialog .bc-guide-nav{margin:12px 0 16px}\n#bc-guide-dialog select{flex:1;min-width:0;background:var(--surface);color:var(--ink);border:1px solid var(--border);border-radius:10px;padding:8px;font-size:15px}\n#bc-guide-dialog .bc-guide-step{font-size:13px;color:var(--muted);white-space:nowrap}\n#bc-guide-dialog h3{font-size:21px;line-height:1.2;margin:0 0 7px}\n#bc-guide-dialog p{font-size:14px;line-height:1.5;margin:0 0 8px;color:var(--muted)}\n#bc-guide-dialog .bc-guide-items{border-top:1px solid var(--border);margin-top:14px}\n#bc-guide-dialog .bc-guide-items section{border-bottom:1px solid var(--border);padding:12px 0 5px;margin:0;background:transparent;box-shadow:none}\n#bc-guide-dialog h4{font-size:16px;line-height:1.3;margin:0 0 4px}\n#bc-guide-dialog .bc-guide-link{padding:6px 2px;min-height:44px;border:0;color:var(--accent-text);background:transparent;text-align:left;text-decoration:underline;text-underline-offset:3px}\n#bc-guide-dialog .bc-guide-footer{position:sticky;bottom:-16px;background:var(--surface);padding:10px 0 5px;margin-top:8px;border-top:1px solid var(--border)}\n@media(max-width:700px){#bc-guide-dialog{inset:auto 0 0;margin:0;width:100%;max-height:94%;border-radius:18px 18px 0 0;padding:16px 14px 14px}#bc-guide-dialog .bc-guide-footer{bottom:-14px}}\n</style></head>");
 return editor;
}
function releaseBriefingEditor(editor){
 const replace=(from,to)=>{if(editor.split(from).length!==2)throw Error('Unexpected briefing layout: '+from.slice(0,60));editor=editor.replace(from,()=>to)};
 replace("upcomingTraining:'Upcoming training'};","upcomingTraining:'Upcoming training',briefing:'Intelligence'};");
 replace("const a76HomeDefaultOrder=['training'","const a76HomeDefaultOrder=['briefing','training'");
 replace(" for(const key of homeCardKeys)if(!order.includes(key))order.push(key);"," if(!order.includes('briefing'))order.unshift('briefing');\n for(const key of homeCardKeys)if(!order.includes(key))order.push(key);");
 replace("function renderHomeDashboard(){","const bcBriefing=("+installBriefing.toString()+")("+buildBriefing.toString()+","+normalizeNoticePreferences.toString()+","+withNoticePreferences.toString()+","+noticeAction.toString()+","+resolveNoticeAction.toString()+");\nfunction renderHomeDashboard(){");
 replace(" renderHomeLayout(root,htmlParts,shortcuts);"," htmlParts.push(bcBriefing.markup());\n renderHomeLayout(root,htmlParts,shortcuts);");
 replace("const glyphs={training:","const glyphs={briefing:'sun',training:");
 replace("function b533HomeSummary(key,d=overviewDay(state,localDate())){","function b533HomeSummary(key,d=overviewDay(state,localDate())){\n if(key==='briefing')return bcBriefing.summary();");
 replace('<button type="button" id="app-settings-toggle"','<button type="button" id="bc-notification-bell" aria-label="Notifications" title="Notifications" aria-haspopup="dialog" aria-controls="bc-inbox-dialog"><svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg><span id="bc-notification-count" aria-hidden="true" hidden></span></button><button type="button" id="app-settings-toggle"');
 replace("Intelligence access</button></section>",'Chat &amp; daily briefing access</button><button type="button" id="bc-native-access">Calendar &amp; record permissions</button><button type="button" id="bc-automations-settings">Personal automations</button><button type="button" id="bc-daily-intelligence-settings">Daily Intelligence</button></section><section class="v6-settings-group"><h3>Connections</h3><button type="button" id="bc-assistant-settings">Connected assistants</button></section><section class="v6-settings-group"><h3>Notifications</h3><button type="button" id="bc-notices-settings">Notification preferences</button></section>');
 replace("function connectEditor(send){","function connectEditor(send){\n bcBriefing.connect(send);\n document.getElementById('bc-assistant-settings').onclick=()=>{if(document.getElementById('v6-settings-dialog').open)toggleAppSettings();send({type:'assistant-settings-open'})};\n document.getElementById('bc-native-access').onclick=()=>{if(document.getElementById('v6-settings-dialog').open)toggleAppSettings();send({type:'native-access-open'})};\n document.getElementById('bc-automations-settings').onclick=()=>{if(document.getElementById('v6-settings-dialog').open)toggleAppSettings();send({type:'automations-open'})};");
 replace("  busy,apply,wait:()=>{waiting=true},","  busy,apply,wait:()=>{waiting=true},notices:msg=>bcBriefing.apply(msg),snoozes:msg=>bcBriefing.applySnooze(msg),aiBriefing:msg=>bcBriefing.applyAI(msg),automationHome:msg=>bcBriefing.applyAutomation(msg),");
 replace("    if(type==='focus'&&n===1)return ui.focus();","    if(type==='focus'&&n===1)return ui.focus();\n    if(type==='notices-init'&&n===3&&typeof msg.date==='string'&&Array.isArray(msg.ids))return ui.notices(msg);\n    if(type==='notices-snoozes'&&n===3&&typeof msg.date==='string'&&Array.isArray(msg.entries)&&msg.entries.length<=100)return ui.snoozes(msg);\n    if(type==='ai-briefing-state'&&n===5&&typeof msg.date==='string'&&['morning','midday','evening'].includes(msg.phase)&&['access','available','loading','ready','error','offline'].includes(msg.status)&&typeof msg.text==='string'&&msg.text.length<=600)return ui.aiBriefing(msg);\n    if(type==='automation-home-state'&&n===4&&Number.isFinite(msg.checkedAt)&&typeof msg.dismissed==='boolean'&&(msg.summary===null||typeof msg.summary==='object'&&Array.isArray(msg.summary.enabled)&&msg.summary.enabled.length<=3&&Array.isArray(msg.summary.ready)&&msg.summary.ready.length<=3))return ui.automationHome(msg);");
 replace("</head>",'<style id="bc-briefing-style">'+
 '.bc-long-review{border-top:1px solid var(--border);margin-top:4px}.bc-review-body{display:grid;gap:8px;padding:2px 0 6px}.bc-review-period{display:grid;gap:2px;color:var(--muted);font-size:12px}.bc-review-period small{font-size:11px}.bc-review-context{font-size:13px;line-height:1.4;margin:0;color:var(--ink)}.bc-review-row{border-top:1px solid var(--border);padding:8px 0 0;min-width:0}.bc-review-heading{display:flex;flex-wrap:wrap;justify-content:space-between;gap:3px 8px;align-items:baseline}.bc-review-heading strong{font-size:14px;color:var(--ink)}.bc-review-heading span{font-size:12px;color:var(--muted)}.bc-review-bars{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;margin:6px 0 5px}.bc-review-bar{display:grid;gap:3px;font-size:12px;color:var(--ink);text-align:center}.bc-review-bar i{height:5px;border-radius:5px;background:linear-gradient(to right,var(--accent,#405266) var(--bar),var(--border) var(--bar));display:block}.bc-review-row p{font-size:12px;line-height:1.4;margin:4px 0 0;color:var(--muted);overflow-wrap:anywhere}.bc-review-row button,.bc-review-milestone button{min-height:44px;font-size:12px;white-space:nowrap}.bc-review-milestone{display:flex;align-items:center;justify-content:space-between;gap:8px;color:var(--ink);font-size:13px}.bc-automation-actions{display:flex;flex-direction:column;align-items:flex-end;flex:none;gap:3px}.bc-automation-actions .home-link{white-space:nowrap}'+
 '.hub-header .hub-header-actions #alpha-intelligence{width:auto;min-width:44px;height:44px;min-height:44px;display:inline-flex;align-items:center;justify-content:center;gap:6px;margin-right:3px;padding:0 10px;border:1px solid #ffffff40;border-radius:11px;background:#ffffff12;color:#fff;font-size:13px;font-weight:680;white-space:nowrap;box-shadow:none;flex-shrink:0}.hub-header .hub-header-actions #alpha-intelligence span{display:inline;line-height:1.1}.hub-header .hub-header-actions #alpha-intelligence svg{width:20px;height:20px;flex:none}.hub-header .hub-header-actions #alpha-intelligence:hover,.hub-header .hub-header-actions #alpha-intelligence:focus-visible{background:#ffffff26}@media(max-width:360px){.hub-header .hub-header-actions #alpha-intelligence{padding:0 6px;gap:4px;margin-right:0;font-size:12px}.hub-header .hub-header-actions #alpha-intelligence svg{width:17px;height:17px}.hub-header .hub-brand h1{font-size:18px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.hub-header{padding-inline:8px!important;gap:5px!important}.hub-header .hub-brand{flex:1 1 auto;min-width:0;overflow:hidden}.hub-header .hub-header-actions{flex:none;gap:2px!important}.hub-header .hub-header-actions #alpha-intelligence{padding:0 4px;margin:0}.hub-header .hub-header-actions #app-settings-toggle{flex:none;width:44px;min-width:44px}}'+
 '.hub-header-actions #bc-notification-bell{position:relative;display:grid;place-items:center;flex:none;width:44px;height:44px;min-height:44px;padding:0;border:0;background:transparent;color:#fff;border-radius:10px;box-shadow:none}.hub-header-actions #bc-notification-bell:hover,.hub-header-actions #bc-notification-bell:focus-visible{background:#ffffff19}#bc-notification-bell svg{width:23px;height:23px}#bc-notification-count{position:absolute;top:1px;right:0;min-width:17px;height:17px;border-radius:10px;background:#b53d49;color:#fff;border:1.5px solid var(--hero,#243447);font-size:10px;line-height:14px;font-weight:750;padding:0 3px;box-sizing:border-box;pointer-events:none}#bc-notification-count[hidden]{display:none!important}#bc-inbox-list .bc-notice-row.is-preview .bc-notice-open{border-left-color:transparent}#bc-inbox-list .bc-notice-row.is-preview .bc-notice-open small{color:var(--muted)}#bc-inbox-filter{min-width:44px;border:0;background:transparent;color:var(--accent-text);font-size:12px;font-weight:700;padding:4px 6px;white-space:nowrap}#bc-inbox-filter[aria-pressed=true]{background:var(--subtle-surface,var(--surface));border-radius:8px}.bc-inbox-tools{flex-wrap:wrap}.bc-inbox-tools #bc-inbox-status{flex:1;min-width:70px}'+
 '.bc-brief-card .home-card-head{gap:6px}.bc-brief-card .home-card-head h3{flex:1;min-width:0}.bc-inbox-link{display:inline-flex;gap:5px;align-items:center;min-height:44px;white-space:nowrap}.bc-inbox-count{display:inline-flex;min-width:20px;height:20px;align-items:center;justify-content:center;background:var(--accent,#405266);color:white;border-radius:12px;padding:0 5px;font-size:11px;font-weight:700}.bc-brief-headline{font-size:16px;font-weight:700;line-height:1.38;margin:10px 0 4px} .bc-brief-detail{font-size:14px;font-weight:650;line-height:1.35;margin:3px 0 5px;overflow-wrap:anywhere}.bc-brief-next,.bc-brief-progress{font-size:12px;line-height:1.35;color:var(--muted);margin:3px 0;overflow-wrap:anywhere}.bc-brief-progress{color:var(--positive-text,var(--muted))}.bc-brief-summary{font-size:13px;color:var(--muted);margin:0 0 3px;line-height:1.4}.bc-personal-insights{border-top:1px solid var(--border);padding-top:7px;margin-top:7px}.bc-insight-row{display:flex;align-items:center;gap:8px;min-width:0;padding:2px 0}.bc-insight-row>div{flex:1;min-width:0}.bc-insight-row strong{font-size:13px;color:var(--ink);font-weight:700}.bc-insight-row p{font-size:13px;color:var(--ink);line-height:1.4;margin:3px 0;overflow-wrap:anywhere}.bc-insight-row small{display:block;color:var(--muted);font-size:11px;line-height:1.3}.bc-insight-row button{min-height:44px;white-space:nowrap;font-size:12px}.bc-insight-more{margin-top:4px}.bc-insight-more>summary{font-size:12px;min-height:44px;display:flex;align-items:center;gap:5px;cursor:pointer;color:var(--accent-text);font-weight:600}.bc-insight-more>summary:after{content:"›";margin-left:auto}.bc-insight-more[open]>summary:after{transform:rotate(90deg)}.bc-insight-more .bc-insight-row{border-top:1px solid var(--border);padding:5px 0}.bc-evening{display:grid;gap:9px;margin:8px 0 0}.bc-evening strong{font-size:13px;font-weight:700;color:var(--ink)}.bc-evening p{font-size:13px;line-height:1.4;color:var(--muted);margin:3px 0;overflow-wrap:anywhere}.bc-evening small{display:block;font-size:12px;line-height:1.35;color:var(--muted);overflow-wrap:anywhere}.bc-evening-next{border-top:1px solid var(--border);padding-top:8px}.bc-evening-links{display:flex;flex-wrap:wrap;gap:0 12px}.bc-evening-links button{min-height:44px;font-size:12px;padding:3px 0}.bc-next-step{display:flex;align-items:center;gap:8px;justify-content:space-between;border-top:1px solid var(--border);padding-top:3px;margin:7px 0 2px}.bc-next-step>span{font-size:12px;line-height:1.4;color:var(--muted);flex:1;min-width:0;overflow-wrap:anywhere}.bc-next-step>button{font-size:12px;padding:3px 0;min-height:44px;max-width:44%;text-align:right}.bc-ai-refresh{min-height:44px;font-size:12px;padding:3px 0}.bc-brief-controls{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0 6px}.bc-brief-action,.bc-ai-request{min-height:44px;text-align:left;padding:4px 0}.bc-ai-request{margin-left:auto}.bc-ai-text{order:-1;flex:1 1 100%;border-top:1px solid var(--border);padding-top:8px;margin-top:5px}.bc-ai-text strong{font-size:12px;color:var(--muted)}.bc-ai-text p{font-size:14px;line-height:1.45;margin:3px 0 2px;overflow-wrap:anywhere}.bc-brief-card.b533-customizing [data-bc-brief-body]{pointer-events:none}'+
 '#bc-inbox-dialog{position:fixed;inset:auto 0 0;margin:0 auto;width:min(100%,540px);max-width:100%;max-height:85dvh;box-sizing:border-box;border:1px solid var(--border);border-radius:18px 18px 0 0;background:var(--surface);color:var(--ink);padding:8px 12px max(12px,env(safe-area-inset-bottom));overflow:auto;overscroll-behavior:contain}#bc-inbox-dialog::backdrop{background:#14203388}.bc-inbox-head,.bc-inbox-tools{display:flex;align-items:center;justify-content:space-between;gap:4px}.bc-inbox-head{position:sticky;top:0;z-index:2;background:var(--surface);border-bottom:1px solid var(--border);padding:0 0 3px}.bc-inbox-head h2{font-size:19px;line-height:1.2;flex:1;min-width:0;margin:0;overflow-wrap:anywhere}#bc-inbox-dialog button{min-height:44px}.bc-inbox-head button,#bc-inbox-all{flex:none;font-size:12px;font-weight:700;line-height:1.2;padding:4px 7px;min-width:44px;white-space:nowrap}#bc-inbox-pref-toggle,#bc-inbox-all{border:0;background:transparent;color:var(--accent-text)}#bc-inbox-done{border-radius:9px}.bc-inbox-tools{min-height:36px;font-size:12px;color:var(--muted);padding:0 0 1px}#bc-inbox-all{margin-left:auto}.bc-notice-row{display:flex;align-items:center;gap:5px;padding:2px 0;border-bottom:1px solid var(--border)}.bc-notice-open{flex:1;min-width:0;text-align:left;background:transparent;border:0;color:inherit;padding:4px 5px;display:flex;flex-direction:column;align-items:flex-start;justify-content:center;gap:2px;overflow-wrap:anywhere;border-left:3px solid transparent;border-radius:0;line-height:1.2}.bc-notice-open strong{font-size:14px;line-height:1.25}.bc-notice-open small{display:block;font-size:12px;line-height:1.2;color:var(--muted)}.bc-notice-row.is-read .bc-notice-open{opacity:.74}.bc-notice-row:not(.is-read) .bc-notice-open{border-left-color:var(--accent,#405266)}.bc-notice-action{flex:none;min-width:74px;padding:4px 8px;font-size:12px;line-height:1.2;text-align:center;font-weight:700;border:1px solid var(--accent-border,var(--border));border-radius:9px;background:var(--subtle-surface,var(--surface));color:var(--accent-text,var(--ink));max-width:43%;white-space:normal} .bc-notice-group{color:var(--muted);font-size:12px;font-weight:750;margin:9px 0 2px;padding:0 5px}.bc-notice-later{flex:none;min-width:44px;max-width:28%;padding:4px 4px;font-size:11px;line-height:1.2;font-weight:650;background:transparent;border:0;color:var(--accent-text);white-space:normal;overflow-wrap:anywhere;text-align:center}.bc-notice-row.is-snoozed .bc-notice-open{border-left-color:transparent;opacity:.78}#v6-settings-dialog .v6-settings-group{padding:7px 12px;margin-bottom:9px}#v6-settings-dialog .v6-settings-group>h3{margin:5px 0 2px;font-size:12px;line-height:1.3}#v6-settings-dialog .v6-settings-group>button{min-height:44px;padding-top:7px;padding-bottom:7px;font-size:14px}#v6-settings-dialog .v6-settings-group>button:last-child{border-bottom:0}.bc-notice-row.is-habit{gap:3px}.bc-notice-row.is-habit .bc-notice-action{min-width:44px;padding:4px 7px}.bc-notice-row.is-habit .bc-notice-later{min-width:44px;max-width:none;padding:4px 5px;font-size:11px}.bc-notice-row.is-habit .bc-notice-open{min-width:0}.bc-notice-row.is-habit .bc-notice-snooze{padding:4px 3px}.bc-notice-row.is-habit .bc-notice-open small{font-size:11px}@media(max-width:340px){.bc-notice-row.is-habit{gap:2px}.bc-notice-row.is-habit .bc-notice-later{padding:4px 2px}.bc-notice-row.is-habit .bc-notice-open strong{font-size:13px}}.bc-inbox-empty{padding:8px 2px;color:var(--muted);margin:8px 0;font-size:14px;line-height:1.4}'+
 '@media(max-width:700px){html body #planner-content #home .b538-launchpad .home-action-grid{grid-template-rows:66px;grid-auto-rows:66px;max-height:73px}html body #planner-content #home .b538-launchpad .home-action{block-size:66px;min-block-size:66px;max-block-size:66px;padding:4px 3px;gap:4px}html body #planner-content #home .b538-launchpad .home-action-icon{width:28px;height:28px;flex-basis:28px;border-radius:9px}html body #planner-content #home .b538-launchpad .home-action-icon svg{width:17px;height:17px}}'+
 '#bc-inbox-dialog [hidden]{display:none!important}#bc-inbox-prefs{display:grid;gap:12px;margin-top:12px}#bc-inbox-prefs fieldset{display:grid;gap:2px;min-width:0;border:1px solid var(--border);border-radius:12px;padding:4px 12px 8px;margin:0}#bc-inbox-prefs legend{font-weight:700;font-size:14px;padding:0 5px}.bc-pref-switch,.bc-pref-time{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:44px;font-size:14px;font-weight:600;margin:0;color:var(--ink)}.bc-pref-switch input[type=checkbox]{flex:none;width:22px;height:22px;accent-color:var(--accent,#405266);margin:0}.bc-pref-sub{padding-left:12px;font-size:13px;color:var(--muted)}.bc-pref-switch:has(input:disabled){opacity:.55}.bc-pref-time input[type=time]{max-width:54%;min-width:105px;min-height:44px;box-sizing:border-box;padding:4px 5px;font-size:16px;color:var(--ink);border:1px solid var(--border);border-radius:9px;background:var(--surface)}.bc-pref-times{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.bc-pref-times .bc-pref-time{display:grid;gap:4px;justify-content:stretch}.bc-pref-times input[type=time]{max-width:100%;width:100%}.bc-pref-help{font-size:12px;line-height:1.4;color:var(--muted);margin:4px 0 8px}#bc-inbox-prefs [role=status]:empty{display:none}.bc-pref-save{width:100%;min-height:44px;background:var(--hero,#243447);color:#fff;border-radius:10px;font-weight:700}'+
 "/* 6.1.15: independently scrolling notification body and compact, actionable briefing. */@media(max-width:360px){html body #bc-mobile-scroll{overflow-x:hidden}html body #bc-mobile-scroll>.hub-header{display:grid;grid-template-columns:minmax(0,1fr) max-content;align-items:center;box-sizing:border-box;width:100%;max-width:100%;padding-inline:8px!important;gap:4px!important}html body #bc-mobile-scroll>.hub-header .hub-brand{min-width:0;max-width:100%;overflow:hidden}html body #bc-mobile-scroll>.hub-header .hub-brand>div{min-width:0;max-width:100%}html body #bc-mobile-scroll>.hub-header .hub-header-actions{display:flex;min-width:0;gap:2px!important;justify-content:flex-end;max-width:100%}html body #bc-mobile-scroll>.hub-header #alpha-intelligence{max-width:128px;padding-inline:4px;gap:4px}}#bc-inbox-dialog{padding:0;overflow:hidden;max-height:85dvh;max-height:min(85dvh,calc(100dvh - env(safe-area-inset-top)));overscroll-behavior:contain}#bc-inbox-dialog[open]{display:flex;flex-direction:column}#bc-inbox-dialog .bc-inbox-head{position:relative;top:auto;flex:none;padding:8px 12px;border-bottom:1px solid var(--border);isolation:isolate;gap:6px}#bc-inbox-dialog #bc-inbox-main,#bc-inbox-dialog #bc-inbox-prefs{flex:1 1 auto;min-height:0;overflow:auto;overscroll-behavior:contain;padding:0 12px max(14px,env(safe-area-inset-bottom));margin:0;-webkit-overflow-scrolling:touch}#bc-inbox-dialog #bc-inbox-prefs{padding-top:12px}#bc-inbox-dialog #bc-inbox-done{background:var(--subtle-surface,var(--surface));border:1px solid var(--accent-border,var(--border));color:var(--accent-text)}#bc-inbox-dialog #bc-inbox-pref-toggle{padding:4px 8px}#bc-inbox-dialog .bc-inbox-tools{padding:3px 0;gap:6px;border-bottom:1px solid var(--border)}#bc-inbox-list .bc-notice-group{margin:11px 0 3px;padding:0 2px;font-size:12px;line-height:1.35}#bc-inbox-list .bc-notice-row{gap:4px;padding:5px 0;min-width:0;align-items:center}#bc-inbox-list .bc-notice-open{position:relative;border-left:0!important;padding:5px 5px 5px 12px;border-radius:7px;gap:3px;line-height:1.2}#bc-inbox-list .bc-notice-open:before{content:\"\";position:absolute;left:2px;top:10px;width:5px;height:5px;border-radius:50%;background:transparent}#bc-inbox-list .bc-notice-row:not(.is-read):not(.is-preview):not(.is-snoozed) .bc-notice-open:before{background:var(--accent,#405266)}#bc-inbox-list .bc-notice-open strong{font-size:14px;font-weight:650;line-height:1.25}#bc-inbox-list .bc-notice-open small{font-size:11px;font-weight:500;line-height:1.3}#bc-inbox-list .bc-notice-action{min-width:44px;max-width:42%;padding:4px 8px;min-height:44px;border-radius:9px;font-size:12px}#bc-inbox-list .bc-notice-later{font-size:11px;padding:4px 4px;min-width:44px;max-width:28%}#bc-inbox-list .bc-notice-row.is-read .bc-notice-open,#bc-inbox-list .bc-notice-row.is-snoozed .bc-notice-open{opacity:.85}@media(max-width:360px){#bc-inbox-list .bc-notice-row.is-habit{flex-wrap:wrap;justify-content:flex-end}#bc-inbox-list .bc-notice-row.is-habit .bc-notice-open{flex:1 1 100%}}.bc-brief-card .bc-focus-block{margin:0;padding:0 0 5px}.bc-brief-card .bc-brief-headline{font-size:14px;line-height:1.3;font-weight:600;margin:3px 0 5px;color:var(--muted)}.bc-brief-card .bc-brief-detail{font-size:16px;line-height:1.3;font-weight:750;margin:0;overflow-wrap:anywhere}.bc-brief-card .bc-focus-meta{color:var(--muted);font-size:12px;font-weight:600;margin:3px 0 0;line-height:1.25}.bc-brief-card .bc-focus-meta:empty{display:none}.bc-brief-card .bc-focus-actions{display:flex;align-items:center;flex-wrap:wrap;gap:4px 12px;margin:4px 0 0}.bc-brief-card .bc-focus-actions button{min-height:44px;font-size:12px;line-height:1.2}.bc-brief-card .bc-focus-actions .bc-focus-primary{border:1px solid var(--border);border-radius:9px;padding:5px 12px;background:var(--subtle-surface,var(--surface));color:var(--accent-text)}.bc-brief-card .bc-focus-view{margin-left:auto;white-space:nowrap}.bc-brief-card .bc-brief-up-next{display:flex;align-items:center;justify-content:space-between;gap:10px;border-top:1px solid var(--border);padding:8px 0 4px}.bc-brief-card .bc-brief-up-next>div{min-width:0}.bc-brief-card .bc-brief-up-next strong,.bc-brief-card .bc-brief-progress-block>strong{font-size:12px;line-height:1.25;font-weight:700;color:var(--muted)}.bc-brief-card .bc-brief-up-next button{min-height:44px;font-size:12px;white-space:nowrap}.bc-brief-card .bc-brief-next{font-size:13px;margin:3px 0}.bc-brief-card .bc-brief-progress-block{border-top:1px solid var(--border);padding:8px 0 3px}.bc-brief-card .bc-progress-items{display:flex;flex-wrap:wrap;gap:4px 6px;margin-top:5px}.bc-brief-card .bc-progress-items span{padding:4px 7px;border:1px solid var(--border);border-radius:7px;font-size:12px;line-height:1.25;color:var(--positive-text,var(--ink));overflow-wrap:anywhere;max-width:100%}.bc-brief-card .bc-brief-controls{border-top:1px solid var(--border);margin-top:5px;padding-top:2px;justify-content:flex-start}.bc-brief-card .bc-ai-request{margin-left:0}.bc-brief-card .bc-ai-text{border-top:0;padding-top:4px;margin:0}.bc-brief-card .bc-personal-insights{padding-top:8px;margin-top:3px}.bc-brief-card .bc-insight-row p{font-size:12px}"+
 '</style></head>');
 return editor;
}
function releaseWorkoutImportEditor(editor){
 const once=(from,to)=>{if(editor.split(from).length!==2)throw Error('Unexpected workout import layout');editor=editor.replace(from,()=>to)};
 once("<button type=\"button\" class=\"option-swap\" onclick=\"a643OpenWorkoutSwap()\">Choose workout from library</button>","<button type=\"button\" class=\"option-swap\" onclick=\"a643OpenWorkoutSwap()\">Choose workout from library</button><button type=\"button\" onclick=\"bcOpenWorkoutImport()\">Paste workout JSON</button>");
 once("<button type=\"button\" class=\"primary\" onclick=\"a643OpenWorkoutSwap()\">Choose from Library</button>","<button type=\"button\" class=\"primary\" onclick=\"a643OpenWorkoutSwap()\">Choose from Library</button><button type=\"button\" onclick=\"bcOpenWorkoutImport()\">Paste workout JSON</button>");
 once('<dialog id="a643-workout-swap"',"<dialog id=\"bc-workout-import\" aria-labelledby=\"bc-workout-import-title\"><div class=\"todo-editor-head\"><h3 id=\"bc-workout-import-title\">Paste workout JSON</h3><button type=\"button\" aria-label=\"Close\" onclick=\"this.closest('dialog').close()\">×</button></div><p id=\"bc-workout-import-date\" class=\"muted\"></p><label for=\"bc-workout-import-text\">Workout JSON</label><textarea id=\"bc-workout-import-text\" rows=\"8\" maxlength=\"100000\" placeholder=\"Paste the complete workout JSON from GPT\" autocapitalize=\"off\" spellcheck=\"false\"></textarea><p id=\"bc-workout-import-status\" role=\"alert\"></p><div class=\"todo-editor-actions\"><button type=\"button\" onclick=\"this.closest('dialog').close()\">Cancel</button><button type=\"button\" class=\"primary\" onclick=\"bcImportWorkout()\">Import workout</button></div></dialog><dialog id=\"a643-workout-swap\"");
 once('</head>',"<style id=\"bc-workout-import-style\">#planner-content #bc-workout-import{box-sizing:border-box;width:min(100% - 24px,510px);max-width:100%;max-height:88dvh;margin:auto;padding:16px;overflow:auto;overscroll-behavior:contain;border:1px solid var(--border);border-radius:18px;background:var(--surface);color:var(--ink)}#bc-workout-import::backdrop{background:#101a2b88}#bc-workout-import h3{font-size:20px;margin:0}#bc-workout-import label{display:block;font-weight:600;margin:12px 0 6px}#bc-workout-import textarea{box-sizing:border-box;width:100%;min-height:120px;max-height:40dvh;resize:vertical;font-size:16px;background:var(--surface);color:var(--ink);border:1px solid var(--border);border-radius:10px;padding:10px}#bc-workout-import button{min-height:44px}#bc-workout-import-status{color:var(--danger);font-size:13px;margin:8px 0}#bc-workout-import-status:empty{display:none}#bc-workout-import .todo-editor-actions{margin-top:12px}@media(max-width:600px){#planner-content #bc-workout-import{position:fixed;inset:auto 0 0;margin:0;width:100%;max-height:calc(100dvh - max(12px,env(safe-area-inset-top)));border-radius:20px 20px 0 0;padding-bottom:max(18px,env(safe-area-inset-bottom))}}</style></head>");
 once('function isLoadTrackable(ex){',"function bcWorkoutImportPlan(text,selectedDate){\n let clean=String(text||'').trim();if(!clean||clean.length>100000)throw Error('Paste a workout JSON object (up to 100 KB).');\n const fence=clean.match(/^```(?:json)?\\s*([\\s\\S]*?)\\s*```$/i);if(fence)clean=fence[1];\n let data;try{data=JSON.parse(clean)}catch{throw Error('Invalid JSON. Copy the complete workout JSON and try again.')}\n if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Expected a workout JSON object.');\n const date=data.date===undefined||data.date===null||data.date===''?selectedDate:data.date;\n if(!mealValidDate(date))throw Error('Workout date must be a valid YYYY-MM-DD date.');\n for(const k of ['title','notes','planNotes'])if(data[k]!=null&&typeof data[k]!=='string')throw Error('Invalid '+k+'.');\n const existing=a643RecordForDate(date),reason=a643ReplaceReason(existing,date);if(reason)throw Error(reason);\n if(state.workoutRemovedDates?.[date])throw Error('Automatic import is paused for this date. Use Allow automatic import on that day before importing.');\n if(a610RestFor(state,date))throw Error('Rest is planned for this date. Edit the training plan before importing.');\n const exercises=a643BuildPlan(data.exercises,'manual');\n return {date,existing,plan:{title:(data.title||'Custom workout').trim().slice(0,120)||'Custom workout',exercises,notes:(data.notes||'').slice(0,2000),planNotes:(data.planNotes||'').slice(0,2000),source:'manual'}};\n}\nfunction bcOpenWorkoutImport(){\n const dlg=document.getElementById('bc-workout-import'),text=document.getElementById('bc-workout-import-text'); \n document.getElementById('bc-workout-import-date').textContent='Selected date: '+formatWorkoutDate(workoutDate)+'. An explicit date in the JSON takes priority.';\n document.getElementById('bc-workout-import-status').textContent='';if(!dlg.open)dlg.showModal();text.focus();\n}\nfunction bcImportWorkout(){\n const status=document.getElementById('bc-workout-import-status'),text=document.getElementById('bc-workout-import-text');\n try{\n  const {date,existing,plan}=bcWorkoutImportPlan(text.value,workoutDate);\n  if(!confirm('Import \"'+plan.title+'\" ('+plan.exercises.length+' exercises) for '+formatWorkoutDate(date)+'?'+(existing?'\\nThis replaces the unstarted plan and keeps its session notes.':'')))return;\n  a643CommitWorkout(date,plan);\n  text.value='';status.textContent='';document.getElementById('bc-workout-import').close();a643ShowWorkout(date);\n }catch(e){status.textContent=e.message||'Unable to import workout.'}\n}\nfunction isLoadTrackable(ex){");
 return editor;
}
function releaseWorkoutPreviewEditor(editor){
 const once=(from,to)=>{if(editor.split(from).length!==2)throw Error('Unexpected Train preview layout');editor=editor.replace(from,()=>to)};
 once("<button type=\"button\" id=\"b533-gym-toggle\" aria-pressed=\"false\" onclick=\"b533ToggleGym()\">Gym focus</button>","<button type=\"button\" id=\"bc-train-preview-toggle\" onclick=\"bcTrainBackToPreview()\" hidden>Preview</button>");
 once("<div id=\"b533-workout-summary\" class=\"b533-summary\" hidden></div>","<div id=\"bc-train-preview\" hidden></div><div id=\"b533-workout-summary\" class=\"b533-summary\" hidden></div>");
 once("function b5313ToggleEditing(){if(!getWorkoutLog()||isNonWorkoutDay(getWorkoutLog()))return;if(document.getElementById('b533-gym-toggle').getAttribute('aria-pressed')==='true')b533ToggleGym();b5313EditExercises=!b5313EditExercises;b5313EditRefresh()}","function b5313ToggleEditing(){if(!getWorkoutLog()||isNonWorkoutDay(getWorkoutLog()))return;b5313EditExercises=!b5313EditExercises;b5313EditRefresh();bcTrainRefresh(getWorkoutLog())}");
 once("const panel=document.getElementById('workouts'),on=panel.dataset.b533Focus!==undefined?panel.dataset.b533Focus==='1':b533GymEnabled();root.innerHTML=","root.innerHTML=");
 once("+(on?'<button class=\"b5313-exit\" type=\"button\" onclick=\"b533ToggleGym()\">Exit focus</button>':'')","");
 once("function a643ShowWorkout(date){closeSetLog();","function a643ShowWorkout(date){bcTrainResetDate(date);closeSetLog();");
 once("delete log.status;delete log.finishedAt;renderedWorkoutDate=null;save(true);renderWorkouts();","delete log.status;delete log.finishedAt;bcTrainActiveDates.add(workoutDate);bcTrainStartedDates.add(workoutDate);renderedWorkoutDate=null;save(true);renderWorkouts();");
 once("document.getElementById('workout-count').textContent=(finished?'Finished · ':homeWorkoutStats(log).status==='progress'?'In progress · ':'Planned · ')+done+' / '+total+' sets';","const trainStats=homeWorkoutStats(log),preview=document.getElementById('workouts').classList.contains('bc-train-preview');document.getElementById('workout-count').textContent=preview&&trainStats.status==='planned'?trainStats.count+' '+(trainStats.count===1?'exercise':'exercises')+' · '+total+' sets planned':(finished?'Finished · ':trainStats.status==='progress'||bcTrainActiveDates.has(workoutDate)?'In progress · ':'Planned · ')+done+' / '+total+' sets';");
 once("stats.status==='progress'?'Continue workout':'Start workout';","stats.status==='progress'?'Continue workout':'View workout';");
 once("<button class=\"home-start\" type=\"button\" onclick=\"homeOpenWorkout()\">","<button class=\"home-start\" type=\"button\" onclick=\"homeOpenWorkout();if(homeWorkoutStats(getWorkoutLog()).status===&quot;progress&quot;)bcTrainStart()\">");
 once("document.getElementById('a644-history-dialog').close();homeOpenWorkout(date)}","document.getElementById('a644-history-dialog').close();homeOpenWorkout(date);if(homeWorkoutStats(getWorkoutLog()).status==='progress')bcTrainStart()}");
 once("</head>","<style id=\"bc-train-preview-style\">\n#planner-content #workouts #bc-train-preview{display:grid;gap:12px;margin:8px 0 12px}\n#planner-content #workouts #bc-train-preview[hidden],#planner-content #workouts #bc-train-preview-toggle[hidden]{display:none!important}\n#planner-content #workouts #bc-train-preview .bc-train-start{display:flex;align-items:center;justify-content:space-between;width:100%;min-height:48px;font-size:16px;font-weight:750;margin:1px 0 4px;padding:11px 14px;border-radius:12px}\n#planner-content #workouts #bc-train-preview .a644-session-details{gap:9px}\n#planner-content #workouts #bc-train-preview .a644-review-section>summary{font-size:14px;min-height:44px;padding:9px 11px}\n#planner-content #workouts #bc-train-preview .a644-review-section>summary small{white-space:normal;text-align:right;font-size:11px}\n#planner-content #workouts #bc-train-preview .bc-train-preview-row{padding:10px 12px;min-width:0}\n#planner-content #workouts #bc-train-preview .a644-review-ex-head strong{font-size:14px;line-height:1.35;overflow-wrap:anywhere}\n#planner-content #workouts #bc-train-preview .a644-review-target{display:block;font-size:12px;color:var(--muted);line-height:1.45;margin-top:3px;overflow-wrap:anywhere}\n#planner-content #workouts.bc-train-preview :is(#workout-exercises,#b53-workout-focus,#b53131-timer-panel,.b53131-timer,.workout-progress-track,.workout-bottom-actions),#planner-content #workouts.bc-train-edit-only :is(#b53-workout-focus,#b53131-timer-panel,.b53131-timer,.workout-progress-track,.workout-bottom-actions,.set-check,.b5313-actuals){display:none!important}\n#planner-content #workouts.bc-train-edit-only .b5313-set-card{display:none!important}\n#planner-content #workouts.bc-train-preview #workout-log-toggle{display:none!important}\n#planner-content #workouts .b533-train-tools #a97-workout-options-toggle{margin-left:auto}\n</style></head>");
 const start=editor.indexOf('function b533GymEnabled(){'),end=editor.indexOf('// Alpha 6.4.4: use the same actuals/targets breakdown',start);
 if(start<0||end<=start)throw Error('Unexpected gym focus code');
 editor=editor.slice(0,start)+"const bcTrainActiveDates=new Set(),bcTrainStartedDates=new Set();\nfunction bcTrainMode(log,st,date,today,active,editing){\n if(!log||['empty','rest','activity','finished'].includes(st.status))return 'native';\n if(date<=today&&active)return 'active';\n return editing?'edit':'preview';\n}\nfunction bcTrainExercisePreview(log,ex,member){\n const count=Math.max(0,Math.min(100,Number(ex.sets)||0)),single=a6422Mode(ex)==='single'&&count===1,records=a644RecordsFor(log,ex),done=records.filter(r=>r.done).length;\n const title=(member?member+' · ':'')+(flSwapName(ex.name)||workoutExerciseDisplayName(ex));\n const reps=(ex.block==='Mobility'||(/\\bmobility\\b/i.test(ex.name)&&workoutSection(ex)==='Warmup'))?cleanMobilityReps(ex.reps):String(ex.reps||'');\n const prescription=(single?'':count+' '+(count===1?'set':'sets')+(reps?' × ':''))+reps;\n return '<article class=\"a644-review-exercise bc-train-preview-row\"><div class=\"a644-review-ex-head\"><strong>'+esc(title)+'</strong>'+((done||ex.skipped)?'<span class=\"'+(done===count?'is-checked':'')+'\">'+esc(ex.skipped?'Skipped':single?'✓ Complete':done+'/'+count+' checked')+'</span>':'')+'</div>'+(prescription?'<small class=\"a644-review-target\">'+esc(prescription)+'</small>':'')+'</article>';\n}\nfunction bcTrainPreviewMarkup(log,st,date,today,wasStarted){\n const exercises=log.exercises||[],units=a6427Units(exercises,workoutSection),future=date>today;\n if(!exercises.length)return '<p class=\"muted\">No exercises yet.</p><button type=\"button\" class=\"primary\" onclick=\"toggleEmptyWorkoutSections()\">Add exercises</button>';\n const start=future?'':'<button type=\"button\" class=\"primary bc-train-start\" onclick=\"bcTrainStart()\">'+(wasStarted||st.status==='progress'?'Resume workout':'Start workout')+' <span aria-hidden=\"true\">→</span></button>';\n const sections=WORKOUT_BLOCKS.map(block=>{\n  const group=units.filter(u=>u.block===block);if(!group.length)return '';\n  const rows=group.flatMap(u=>u.indices.map(i=>exercises[i])),stats=b5313ClusterStats(log,rows);\n  const body=group.map(u=>{const members=u.indices.map(i=>exercises[i]);return u.label?'<details class=\"a644-review-unit\" open><summary>'+esc(u.label)+'<small>'+members.length+' exercises</small></summary>'+members.map((e,i)=>bcTrainExercisePreview(log,e,u.letter?u.letter+(i+1):String(i+1))).join('')+'</details>':members.map(e=>bcTrainExercisePreview(log,e,'')).join('')}).join('');\n  return '<details class=\"a644-review-section\" open><summary>'+esc(WORKOUT_SECTION_LABELS[block]||block)+'<small>'+rows.length+' '+(rows.length===1?'exercise':'exercises')+' · '+stats.total+' sets</small></summary>'+body+'</details>';\n }).join('');\n return start+'<div class=\"a644-session-details\"><h3>Workout preview</h3>'+sections+'</div>';\n}\nfunction bcTrainStart(){\n const log=getWorkoutLog(),st=homeWorkoutStats(log);\n if(bcTrainMode(log,st,workoutDate,localDate(),true,false)!=='active'||!log.exercises?.length)return;\n bcTrainActiveDates.add(workoutDate);bcTrainStartedDates.add(workoutDate);\n document.getElementById('workout-more-options').open=false;\n renderWorkouts();\n requestAnimationFrame(()=>document.querySelector('#workouts .b53-focus:not([hidden])')?.scrollIntoView({block:'nearest',behavior:'auto'}));\n}\nfunction bcTrainBackToPreview(){\n if(workoutTimer.running){alert('Stop the timer before returning to the workout preview.');return}\n closeSetLog();closeExerciseEditor();bcTrainActiveDates.delete(workoutDate);\n b5313EditExercises=false;editingWorkout=false;showEmptyWorkoutSections=false;addingExerciseIn=null;workoutLogReview=false;\n document.getElementById('b53131-timer-panel').open=false;document.getElementById('workout-more-options').open=false;\n renderWorkouts();requestAnimationFrame(()=>document.querySelector('#workouts .workout-session-head')?.scrollIntoView({block:'start',behavior:'auto'}));\n}\nfunction bcTrainRefresh(log,st=homeWorkoutStats(log)){\n const panel=document.getElementById('workouts'),root=document.getElementById('bc-train-preview'),back=document.getElementById('bc-train-preview-toggle');if(!panel||!root||!back)return;\n if(!log||['empty','rest','activity','finished'].includes(st.status)){bcTrainActiveDates.delete(workoutDate);bcTrainStartedDates.delete(workoutDate)}\n const mode=bcTrainMode(log,st,workoutDate,localDate(),bcTrainActiveDates.has(workoutDate)||workoutTimer.running,b5313EditExercises||showEmptyWorkoutSections||!!addingExerciseIn||workoutLogReview);\n panel.classList.toggle('bc-train-preview',mode==='preview');panel.classList.toggle('bc-train-edit-only',mode==='edit');\n root.hidden=mode!=='preview';back.hidden=mode!=='active'&&mode!=='edit';\n if(root.hidden)root.innerHTML='';else root.innerHTML=bcTrainPreviewMarkup(log,st,workoutDate,localDate(),bcTrainStartedDates.has(workoutDate));\n}\nfunction bcTrainResetDate(date){bcTrainActiveDates.delete(date);bcTrainStartedDates.delete(date)}\nfunction b533RefreshGym(log){\n const panel=document.getElementById('workouts'),summary=document.getElementById('b533-workout-summary');if(!panel||!summary)return;\n const st=homeWorkoutStats(log),next=b5313NextSet(log);\n panel.classList.remove('b533-gym-focus');panel.querySelectorAll('.b533-focus-group,.b533-focus-cluster,.b533-focus-exercise,.b5313-current').forEach(el=>el.classList.remove('b533-focus-group','b533-focus-cluster','b533-focus-exercise','b5313-current'));\n if(next){const btn=[...panel.querySelectorAll('[data-set-exercise]')].find(b=>b.dataset.setExercise===next.ex.id&&Number(b.dataset.setIndex)===next.index);(btn?.closest('.b5313-set-card')||btn)?.classList.add('b5313-current')}\n const focus=panel.querySelector('#b53-workout-focus>div');\n if(focus){focus.querySelector('.b533-focus-next')?.remove();if(next?.label)focus.insertAdjacentHTML('beforeend','<div class=\"b533-focus-next\">Alternate exercises by round.</div>')}\n summary.hidden=st.status!=='finished';summary.innerHTML=summary.hidden?'':bcFinishedWorkoutMarkup(log,st);\n bcTrainRefresh(log,st);\n}\n"+editor.slice(end);
 return editor;
}
function releaseAuditEditor(editor){
 const once=(from,to)=>{if(editor.split(from).length!==2)throw Error('Unexpected first-use layout: '+from.slice(0,65));editor=editor.replace(from,()=>to)};
 once("function renderWorkouts(){","function bcCreateFirstWorkout(){showTab('fitness-library');flMode='workouts';flRender();flOpen()}\nfunction renderWorkouts(){");
 once("<p>No workout planned for this date.</p><button type=\"button\" class=\"primary\" onclick=\"a643OpenWorkoutSwap()\">Choose from Library</button><button type=\"button\" onclick=\"bcOpenWorkoutImport()\">Paste workout JSON</button>'","<p>No workout planned for this date.</p><div class=\"bc-first-actions\">'+(flRead().length?'<button type=\"button\" class=\"primary\" onclick=\"a643OpenWorkoutSwap()\">Choose from Library</button>':'<button type=\"button\" class=\"primary\" onclick=\"bcCreateFirstWorkout()\">Create workout template</button>')+'<button type=\"button\" onclick=\"document.getElementById(&quot;alpha-intelligence&quot;).click()\">Ask Intelligence</button><button type=\"button\" onclick=\"bcOpenWorkoutImport()\">Paste workout JSON</button></div>'");
 once("'Choose a saved meal or create one.')+'</small></div>'","'Choose a saved meal or create one.')+'</small>'+(entries.length?'':'<div class=\"bc-first-actions\"><button type=\"button\" class=\"primary\" onclick=\"a71OpenAdd(selectedMealDate)\">Add meal</button></div>')+'</div>'");
 once("||'<p class=\"muted\">No saved meals'+(q?' match your search.':'. Add a favorite, or save one while planning.')+'</p>';","||'<p class=\"muted\">No saved meals'+(q||mealLibraryFilter?' match your search.':'. Add a favorite, or save one while planning.')+'</p>'+(!q&&!mealLibraryFilter&&!Object.keys(state.mealLibrary||{}).length?'<div class=\"bc-first-actions\"><button type=\"button\" class=\"primary\" onclick=\"openLibraryMeal()\">Create saved meal</button></div>':'');");
 once("'No items yet. Add a task to get started.')+'</div>';return}","'No items yet. Add a task to get started.')+(!activeFilters&&view!=='completed'&&!items.length&&!scoped&&!datedListOccurrences(state,today,'all').length?'<div class=\"bc-first-actions\"><button type=\"button\" class=\"primary\" onclick=\"a96OpenTaskNew()\">Add to-do</button></div>':'')+'</div>';return}");
 once("'No habits scheduled for this day.')+'</div>';","'No habits scheduled for this day.')+(!allHabitDefinitions(state,scope).length?'<div class=\"bc-first-actions\"><button type=\"button\" class=\"primary\" onclick=\"a96OpenTaskNew()\">Create habit</button></div>':'')+'</div>';");
 once("groceries:()=>openListGroceries(),tasks:","groceries:()=>activeSectionGroup(document.querySelector('.tab-panel:not([hidden])')?.id)==='meals'?openNutritionGroceries():openListGroceries(),tasks:");
 once('id="bc-guide-settings">Explore Basecamp</button>','id="bc-guide-settings">Explore Basecamp</button><button type="button" id="bc-release-notes">What’s new</button><button type="button" id="bc-demo-settings">Try demo mode</button>');
 once('const guide=(', 'document.getElementById("bc-demo-settings").onclick=()=>{if(document.getElementById("v6-settings-dialog").open)toggleAppSettings();send({type:"demo-open"})};\n document.getElementById("bc-release-notes").onclick=()=>{if(document.getElementById("v6-settings-dialog").open)toggleAppSettings();send({type:"release-notes-open"})};\n const guide=(');
 once('</head>', '<style id="bc-first-actions-style">.bc-first-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px;justify-content:center;align-items:center}.bc-first-actions button{min-height:44px;white-space:normal}.bc-first-actions button.primary{font-weight:650}</style></head>');
 return editor;
}
function releaseHomeGridEditor(editor){
 const once=(from,to)=>{if(editor.split(from).length!==2)throw Error('Unexpected Home grid layout: '+from.slice(0,65));editor=editor.replace(from,()=>to)};
 once('function normalizeHomeLayout(raw){',homeGalleryMeta.toString()+'\n'+filterHomeGallery.toString()+'\n'+homeHoldMoved.toString()+'\n'+widgetPreferenceSpec.toString()+'\n'+normalizeWidgetPreferences.toString()+'\n'+mergeWidgetPreferenceDraft.toString()+'\n'+lifeWidgetData.toString()+'\n'+widgetOccurrenceCanComplete.toString()+'\n'+wellnessWidgetData.toString()+'\n'+moduleWidgetData.toString()+'\n'+widgetMealCanLog.toString()+'\n'+dashboardWidgetData.toString()+'\n'+gridSizesFor.toString()+'\n'+gridFootprint.toString()+'\n'+placeGridTiles.toString()+'\n'+normalizeGrid.toString()+'\nfunction normalizeHomeLayout(raw){');
 once('return {order,hidden:[...new Set([','return {widgetPrefs:normalizeWidgetPreferences(raw?.widgetPrefs,homeCardKeys,homeActionCatalog,b5312Schema),grid:normalizeGrid(raw?.grid,homeCardKeys,homeActionCatalog),order,hidden:[...new Set([');
 once('function a95HomeIncludesHabits(view){','function a95HomeIncludesHabits(view,layout=homeLayout){');
 once("(homeLayout.todoHabits==='show'||(homeLayout.todoHabits==='auto'&&homeLayout.hidden.includes('habits')))","(layout.todoHabits==='show'||(layout.todoHabits==='auto'&&layout.hidden.includes('habits')))");
 once('function homeTodoGroups(planner,today,view){','function homeTodoGroups(planner,today,view,layout=homeLayout){');
 once("o.item.type!=='habit'||a95HomeIncludesHabits(view)),groups", "o.item.type!=='habit'||a95HomeIncludesHabits(view,layout)),groups");
 once('function toggleHomeLayoutEditor(){','function toggleHomeLayoutEditor(){bcHomeGrid.open()}\nfunction bcLegacyHomeEditor(){');
 once(" if(!sectionGroup[id])id='home';"," if(!sectionGroup[id])id='home';\n if(id!=='home'&&document.getElementById('bc-widget-detail')?.open)bcHomeGrid.closeDetail(false);");
 once("function renderHomeLayout(root,parts,shortcuts=''){","const bcHomeGrid=("+installHomeGrid.toString()+")("+normalizeGrid.toString()+","+reconcileGrid.toString()+","+applyGridLayout.toString()+","+moveGridTile.toString()+","+gridDropTarget.toString()+","+gridEdgeScroll.toString()+","+gridSizesFor.toString()+","+placeGridTiles.toString()+");\nfunction renderHomeLayout(root,parts,shortcuts=''){");
 once(" b5311RenderCustomize();\n}\n\nconst healthDisplayMetrics", " bcHomeGrid.apply(root);b5311RenderCustomize();\n}\n\nconst healthDisplayMetrics");
 once('id="bc-release-notes">What’s new</button>','id="bc-release-notes">What’s new</button><button type="button" id="bc-home-walkthrough">Home walkthrough</button>');
 once('const guide=(', 'document.getElementById("bc-home-walkthrough").onclick=()=>{if(document.getElementById("v6-settings-dialog").open)toggleAppSettings();showTab("home");bcHomeGrid.open(true)};\n const guide=(');
 once('  busy,apply,wait:()=>{waiting=true},','  homeGridTour:()=>{if(!editing()){showTab("home");bcHomeGrid.open(true)}},busy,apply,wait:()=>{waiting=true},');
 once("    if(type==='focus'&&n===1)return ui.focus();","    if(type==='focus'&&n===1)return ui.focus();\n    if(type==='home-grid-tour'&&n===1)return ui.homeGridTour();");
 once('</head>','<style id="bc-home-grid-css">'+HOME_GRID_CSS.replaceAll('#planner-content #home',':is(#planner-content #home,.bc-widget-surface)')+'</style></head>');
 return editor;
}
async function releaseEditor(text){
 const {editor}=JSON.parse(text);
 if(typeof editor!=='string')throw Error();
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(editor));
 if([...new Uint8Array(digest)].map(n=>n.toString(16).padStart(2,'0')).join('')!==document.body.dataset.editorHash)throw Error();
 const captured=installCapture(addQuickActions(addWorkoutEditing(preserveWorkoutOrder(addVisualPolish(addSurfaceContrast(releaseHomeGridEditor(releaseAuditEditor(releaseWorkoutPreviewEditor(releaseWorkoutImportEditor(releaseBriefingEditor(releaseNutritionGroceriesEditor(releaseListHeadersEditor(releaseSettingsEditor(mobileScrollEditor(releaseGuidedEditor(editor)),document.body.dataset.release))))))))))))));
 // A draft comes from a deliberate action in the authenticated chat.
 // Reuse Quick Add's preview and confirmation inside the isolated planner.
 const listener="if(type==='quick-reply'&&n===4)return ui.quickReply(msg);";
 const api="quickReply:msg=>capture.reply(msg),";
 if(!captured.includes(listener)||!captured.includes(api))throw Error('Missing Quick Add bridge');
 const integrated=captured.replace('Use the ⋯ menu in Intelligence','Tap Tools in Intelligence').replace(api,"chatQuick:text=>capture.open({kind:'home',initial:text}),\n  "+api)
  .replace(listener,"if(type==='chat-quick'&&n===2&&typeof msg.text==='string'&&msg.text.length<=800)return ui.chatQuick(msg.text);\n    "+listener);
 const reviewed=polishPlanner(polishLife(polishNutrition(polishFitness(integrated))));
 const dailyLog=linkMealHabits(installMealSlots(installHydration(reviewed)));
 return integrateDrinkTotals(exerciseNames(organize(adaptMeals(adaptFitness(dailyLog)))));
}
function status(message='',error=false){
 byId('status').textContent=message;
 byId('status').classList.toggle('error',error);
}
function start(app,auth,authSdk,{getFirestore,doc,getDocFromServer,onSnapshot,runTransaction,serverTimestamp}){
 const {onAuthStateChanged,signInWithPopup,signInWithRedirect,GoogleAuthProvider,signOut}=authSdk;
 let user=null,active=null,busy=false,away=false,authPending=production;
 const eligible=supportedUser;
 const emailAuth=production?mountEmailAuth(byId('email-auth'),auth,authSdk,{status,onBusy:value=>{busy=value;display()},onVerified:account}):null;
 const review=byId('changes');
 const storage=()=>production?window.localStorage:window.sessionStorage;
 const recoveryKey=uid=>(production?'basecamp.pending.v6:basecamp-app-beta:':'basecamp.alpha.draft.11.2:')+encodeURIComponent(uid);
 function readDraft(uid){try{return storage().getItem(recoveryKey(uid))}catch{return null}}
 function legacyPending(uid){
  if(!production)return false;
  try{return !!storage().getItem('fitness-hub-pending-v1:'+uid)}catch{return true}
 }
 function forget(uid){try{storage().removeItem(recoveryKey(uid))}catch{}}
 function discardOwned(r){
  if(!r.uncertain&&(!production||r.journal===readDraft(r.uid)))forget(r.uid);
 }
 function remember(r){
  let text=draftText(r.uid,r.base,r.desired);
  // A second tap can undo an edit while the first commit is awaiting its
  // acknowledgement. Keep the reversal recoverable if the first write lands.
  if(production&&r.inFlight&&r.inFlight!==r.desired){
   const after=draftText(r.uid,r.inFlight,r.desired);
   if(after)text=JSON.stringify({pending:1,before:text,after});
  }
  r.noStorage=false;
  if(production&&readDraft(r.uid)!==r.journal){
   r.noStorage=true;r.hold=true;r.warning='A second tab has a recovery draft. Review this tab before continuing.';return;
  }
  if(!text){forget(r.uid);r.journal=null;return}
  try{
   storage().setItem(recoveryKey(r.uid),text);
   if(readDraft(r.uid)!==text)throw Error();
   r.journal=text;
  }catch{if(!production)forget(r.uid);r.noStorage=true}
 }
 function restore(text,uid,cloud){
  if(production&&text){
   const saved=JSON.parse(text);
   if(saved?.pending===1&&typeof saved.after==='string'&&typeof saved.before==='string'){
    const after=recoverDraft(saved.after,uid,cloud);
    if(!after.conflict)return after;
    if(saved.before)return recoverDraft(saved.before,uid,cloud);
    return after;
   }
  }
  return recoverDraft(text,uid,cloud);
 }
 function dirty(r){return r.invalid||!equal(r.base,r.desired)}
 function canLeave(){
  if(active?.saving)return false;
  if(active?.uncertain)return true;
  return !active?.ready||!dirty(active)||confirm(production?'Discard your unsaved edits on this device?':'Discard unsaved Alpha edits in this tab? Your live planner will stay unchanged.');
 }
 function problem(error){
  const code=String(error?.code||'').replace(/^firestore\//,'');
  switch(code){
   case 'conflict':return 'The same records changed elsewhere. Your draft is still here. Keep a copy before reloading, then reapply the conflicting edits.';
   case 'missing':return 'The cloud planner is missing. Alpha cannot overwrite or recreate it.';
   case 'planner-size':return 'This planner is too large to save safely. Reduce the changes or keep a copy.';
   case 'planner-invalid':return 'This edit has an unsupported format. Undo the last change or reload your planner.';
   case 'permission-denied':case 'unauthenticated':return 'Save was refused. Check your account. You can keep a copy of your edits.';
   case 'stale':return 'Your edits changed. Review them again before saving.';
   default:return 'Couldn’t confirm the save. Your draft is still here. Check your connection and try again.';
  }
 }
 const details=byId('activity-dialog');
 const releaseNotes=production?mountReleaseNotes(document,{build:'6.3.7',onClose:()=>{if(active?.ready&&current(active))active.port?.postMessage({type:'focus'})},onTour:()=>{if(active?.ready&&current(active))active.port?.postMessage({type:'home-grid-tour'})}}):null;
 async function canUpdate(){
  const r=active;
  const settled=()=>r?.ready&&current(r)&&!r.saving&&!r.broken&&!r.incoming&&!dirty(r)&&!r.offline&&!!r.remote&&!review.open&&!byId('chat-sheet').open&&!releaseNotes?.open;
  if(!settled()||r.guard)return 'Finish syncing your planner before leaving.';
  const ready=await new Promise(resolve=>{
   const id=r.guardId=(r.guardId||0)+1;
   const timeout=setTimeout(()=>r.guard?.(false),1800);
   r.guard=ok=>{clearTimeout(timeout);r.guard=null;resolve(ok)};
   try{r.port.postMessage({type:'guard',id})}catch{r.guard(false)}
  });
  if(!ready||!settled())return 'Finish editing or stop your workout timer first.';
  return true;
 }
 async function announceRelease(r){
  if(!r.releasePending||!current(r)||document.hidden||document.querySelector('dialog[open]'))return;
  const note=await canUpdate();if(note!==true||!current(r)||document.hidden||document.querySelector('dialog[open]'))return;
  // Reserve the acknowledgement before opening: an unavailable local store must not cause repeated popups.
  if(acknowledgeRelease(localStorage,r.uid,r.releasePending)){const build=r.releasePending;r.releasePending=null;releaseNotes.show(build)}
 }
 if(production){
  installUpdates({win:window,doc:document,build:'6.3.7',canUpdate});
  byId('beta-tools').onclick=async event=>{
   event.preventDefault();
   const note=await canUpdate();
   if(!details.open)return;
   if(note===true)window.location.assign('./beta.html');
   else byId('account-note').textContent=note;
  };
  byId('demo-tools').onclick=async event=>{event.preventDefault();const note=await canUpdate();if(!details.open)return;if(note===true)window.location.assign('./demo.html');else byId('account-note').textContent=note};
  byId('sync-train').onclick=()=>{const r=active;if(!r?.ready||!current(r))return;details.close();r.port.postMessage({type:'navigate',destination:'train'})};
  byId('sync-recheck').onclick=async()=>{const r=active;if(!r?.ready||!current(r)||r.rechecking)return;r.rechecking=true;byId('sync-recheck').disabled=true;byId('sync-recheck-status').textContent='Checking saved planner…';try{const ok=await readAfterConfirmation(r);if(current(r))byId('sync-recheck-status').textContent=ok?'Cloud read confirmed. Review any pending changes if needed.':'Could not confirm the cloud read. Your saved local view was kept.'}finally{if(current(r)){r.rechecking=false;byId('sync-recheck').disabled=false;toolbar(r)}}};
  byId('preferences-tools').onclick=async event=>{
   event.preventDefault();
   const note=await canUpdate();
   if(!details.open)return;
   if(note===true)window.location.assign('./setup.html');
   else byId('account-note').textContent=note;
  };
  byId('manage-session').onclick=async()=>{
   const note=await canUpdate();
   if(!details.open)return;
   if(note!==true){byId('account-note').textContent=note;return}
   details.close();clear('Planner closed.');
  };
  byId('planner-backup').onclick=()=>{
   const r=active;
   if(!r?.ready||!current(r)||!details.open||!r.remote)return;
   download({format:'basecamp-6.0.0',data:r.remote},'basecamp-saved-');
  };
 }
 function renderDetails(r){
  const data=r.remote;
  const stamp=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))?Date.parse(value):0;
  const pretty=time=>new Date(time).toLocaleString(undefined,{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'});
  const day=value=>new Date(value+'T12:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric'});
  const validDate=key=>/^\d{4}-\d{2}-\d{2}$/.test(key)&&stamp(key);
  const records=Object.entries(data?.workoutImportReceipts||{}).filter(([key,item])=>validDate(key)&&stamp(item?.appliedAt)).sort((a,b)=>stamp(b[1].appliedAt)-stamp(a[1].appliedAt));
  const health=stamp(data?.healthSnapshot?.exportedAt);
  byId('activity-live').textContent=!data?'No verified cloud copy available.':r.offline?'Connection interrupted. Showing the last saved data.':r.incoming||!equal(r.base,data)?'Cloud updates are waiting to display.':dirty(r)?r.hold?'Connected. Review your pending edits.':'Connected. Your changes are waiting to sync.':'Connected to your saved planner.';
  byId('activity-workout').textContent=records.length?pretty(stamp(records[0][1].appliedAt))+' · For '+day(records[0][0]):'No import receipt available';
  byId('activity-health').textContent=health?pretty(health):'No dated export available';
  if(production){const delivery=syncDeliveryStatus(data,today());byId('activity-today').textContent=delivery.workout;byId('activity-cloud').textContent=r.lastCloudRead?pretty(r.lastCloudRead):'Not confirmed yet';byId('sync-recheck').disabled=!!(r.rechecking||r.saving)}
  const overlap=Object.keys(data?.trainingRestDays||{}).filter(key=>validDate(key)&&data.workoutLogs?.[key]?.importSource==='chatgpt'&&!data.workoutRemovedDates?.[key]).sort().at(-1);
  const dates=unprotectedRestDates(data,today());
  const rest=byId('protect-rest');
  rest.hidden=!dates.length;
  rest.disabled=!!(dirty(r)||r.saving||r.incoming||r.offline);
  rest.textContent='Protect '+dates.length+' planned rest day'+(dates.length===1?'':'s');
  byId('rest-note').hidden=!dates.length;
  byId('rest-note').textContent=dates.length?'Older rest days still allow automatic workouts. Protect these dates to pause delivery for '+dates.map(day).join(', ')+'.':'';
  byId('activity-warning').hidden=!overlap;
  byId('activity-warning').textContent=overlap?'An automatic workout arrived on a planned rest day ('+day(overlap)+'). Check that date in Fitness.':'';
 }
 byId('protect-rest').onclick=async()=>{
  const r=active;
  if(!r?.ready||r.broken||!current(r)||!details.open||r.saving||dirty(r)||r.incoming||r.offline||!r.remote)return;
  r.saving=true;toolbar(r);
  try{
   const result=await protectRestDates({db:r.db,ref:r.ref,runTransaction,serverTimestamp,current:()=>current(r),base:r.remote,today:today()});
   if(!current(r))return;
   byId('rest-feedback').textContent=result.protectedDates.length?'Automatic delivery paused for saved rest days.':'Schedule already changed. Check your latest plan.';
   await readAfterConfirmation(r);
  }catch{if(current(r))byId('rest-feedback').textContent='Couldn’t verify rest days. Check your connection and try again.'}
  finally{if(current(r)){r.saving=false;toolbar(r);refresh(r)}}
 };
 byId('sync-details').onclick=()=>{
  if(!active?.ready||!current(active)||details.open)return;
  if(production){byId('signed-account').textContent=user.email||'Signed in';byId('account-note').textContent=''}
  byId('rest-feedback').textContent='';
  renderDetails(active);details.showModal();
 };
 byId('activity-done').onclick=()=>details.close();
 function toolbar(r){
  if(details.open)renderDetails(r);
  const state=byId('sync-state'),changed=dirty(r),different=!equal(r.remote,r.base);
  state.textContent=r.saving?'Saving…':r.broken?'Editor stopped · Reload':r.invalid?r.warning:!r.remote?'Check cloud connection':
   r.noStorage?'Unsaved · Keep tab open':changed?(r.warning?'Check draft':different?'Unsaved · Cloud updated':'Unsaved changes'):
   different?(r.incoming?'Updating…':'Updates available'):r.offline?'Offline':r.saved?'Saved to Basecamp':'Alpha 11.4 · My data';
  const needsRest=unprotectedRestDates(r.remote,today()).length>0;
  if(!changed&&!r.saving&&!r.broken&&needsRest&&!r.offline)state.textContent='Review rest days';
  if(production){
   const theme=r.desired?.preferences?.theme;
   setShellTheme(document,theme||'slate');
   if(r.ready&&r.remote){try{cacheShellTheme(localStorage,r.remote.preferences?.theme||'slate')}catch{}}
   if(r.ready&&!changed&&!different&&!r.offline&&!r.broken&&r.remote&&!needsRest&&!r.saving)state.textContent='Synced';
   if(changed&&!r.invalid&&!r.broken&&!r.saving&&!r.noStorage)state.textContent=r.hold?'Review changes':r.offline?'Offline · Pending':'Saving…';
   const attention=!!(needsRest||r.offline||r.invalid||r.broken||r.noStorage||!r.remote||r.hold&&changed);
   document.body.toggleAttribute('data-attention',attention);
   const visual=attention?'attention':r.saving||changed||different?'busy':'connected';
   if(!r.broken&&visual!==(r.icon||'connected')){
    r.icon=visual;
    try{r.port.postMessage({type:'status',state:visual})}catch{}
   }
  }
  state.toggleAttribute('data-warning',!!(r.invalid||r.broken||r.noStorage||r.warning||r.offline));
  byId('review').hidden=!changed||r.broken||r.invalid||production&&!r.hold&&!r.noStorage&&!r.offline;
  for(const id of ['refresh','close','review','save','back-edit','backup'])byId(id).disabled=!!r.saving;
  byId('review').disabled=!!r.saving||!!r.incoming;
  byId('save').disabled=!!(r.saving||r.offline);
  if(review.open){const message=byId('problem'),offline=offlineDraft(r);if(r.offline&&!r.warning)message.textContent=offline;else if(message.textContent.startsWith('Offline.'))message.textContent=r.warning||'';}
  chat.annotate(r);
  schedule(r);
  byId('save').textContent=r.saving?'Saving…':'Save to Basecamp';
 }
 // Autosave only new edits in production. Recovery, rejected edits and
 // conflicts always wait for an explicit review. Never write on boot.
 function schedule(r){
  if(!production||!r.ready||r.invalid||r.broken||r.saving||r.hold||r.incoming||r.offline||r.warning||!r.remote||!dirty(r)||review.open||r.queued)return;
  r.queued=setTimeout(()=>{
   r.queued=null;
   if(!current(r)||r.invalid||r.broken||r.saving||r.hold||r.incoming||r.offline||r.warning||!r.remote||!dirty(r)||review.open)return;
   save(r,false);
  },450);
 }
 const nativeTransport=async(r,path,data)=>{
  if(!current(r)||!user||user.uid!==r.uid)throw Error('owner_sign_in_required');
  const actor=user,token=await actor.getIdToken();
  if(!current(r)||user!==actor)throw Error('owner_sign_in_required');
  const response=await fetch('https://us-central1-basecamp-app-beta.cloudfunctions.net/basecampNativeIntelligence/'+path,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(data),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(100000)});
  const result=await response.json().catch(()=>null);
  if(!current(r)||user!==actor)throw Error('owner_sign_in_required');
  if(!response.ok||!result)throw Error(typeof result?.error==='string'?result.error:'temporarily_unavailable');
  return result;
 };
 const quickAI=quickAIHost(current,nativeTransport);
 const assistantTransport=async(r,path,data)=>{
  if(!current(r)||!user||user.uid!==r.uid)throw Error('Account changed. Close and reopen Settings.');
  const actor=user;
  if(path==='verify'){
   if(!actor.providerData.some(p=>p.providerId==='google.com'))throw Error('Sign in again with your verified Basecamp account, then reopen Connected assistants.');
   const provider=new GoogleAuthProvider();provider.setCustomParameters({prompt:'select_account'});
   try{await authSdk.reauthenticateWithPopup(actor,provider)}catch{throw Error('Verification did not finish. Open Basecamp in Safari and try again. Your connection permissions were not changed.')}
   if(!current(r)||auth.currentUser!==actor)throw Error('Account changed. Close and reopen Settings.');
   return {verified:true};
  }
  const token=await actor.getIdToken(true);
  if(!current(r)||user!==actor)throw Error('Account changed. Close and reopen Settings.');
  const response=await fetch('https://us-central1-basecamp-app-beta.cloudfunctions.net/basecampAssistantLink/link/'+path,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(data),credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});
  const result=await response.json().catch(()=>null);
  if(!current(r)||user!==actor)throw Error('Account changed. Close and reopen Settings.');
  if(!response.ok||!result){const error=Error(response.status===401?'Verify your Basecamp account to manage connections.':response.status===409?'This connection changed. Refresh and try again.':result?.error==='write_reauthorization_required'?'This action was not authorized by the connected assistant. Reconnect with the requested scope.':'Connection management is temporarily unavailable.');error.httpStatus=response.status;throw error}
  return result;
 };
 const chat=createAlphaSheet({win:window,doc:document,origin:location.origin,current,dirty,nativeTransport,assistantTransport,
  onSaved:readAfterConfirmation,onReturn:refresh,onAutomationSnapshot:(r,summary)=>homeAutomation.accept(r,summary)});
 let briefingCalls;
 const dailyAI=createHomeAI({
  current,access:uid=>window.BasecampAccess?.read(uid),storage:{getItem:k=>localStorage.getItem(k),setItem:(k,v)=>localStorage.setItem(k,v),removeItem:k=>localStorage.removeItem(k)},
  post:(r,msg)=>r.port.postMessage(msg),openAccess:async r=>{if(current(r))await window.BasecampAccess?.edit(r.uid);if(current(r))dailyAI.sync(r)},
  loadCalls:()=>briefingCalls??=(import('https://www.gstatic.com/firebasejs/11.10.0/firebase-functions.js').then(({getFunctions,httpsCallable})=>{
   const f=getFunctions(app,'us-central1');
   return {preview:httpsCallable(f,'basecampIntelligenceContextGroup',{timeout:35000}),context:httpsCallable(f,'basecampIntelligenceContextual',{timeout:65000})};
  }).catch(e=>{briefingCalls=null;throw e}))
 });
 let automationCalls;
 const homeAutomation=createHomeAutomation({
  current,storage:{getItem:k=>localStorage.getItem(k),setItem:(k,v)=>localStorage.setItem(k,v),removeItem:k=>localStorage.removeItem(k)},
  post:(r,msg)=>r.port.postMessage(msg),
  loadCall:()=>automationCalls??=(import('https://www.gstatic.com/firebasejs/11.10.0/firebase-functions.js').then(({getFunctions,httpsCallable})=>httpsCallable(getFunctions(app,'us-central1'),'basecampIntelligenceAutomations',{timeout:35000})).catch(e=>{automationCalls=null;throw e}))
 });
 if(production){
  const refreshAutomationHome=()=>{if(!document.hidden&&active?.ready&&!review.open)void homeAutomation.sync(active)};
  window.addEventListener('focus',refreshAutomationHome);
  document.addEventListener('visibilitychange',refreshAutomationHome);
  setInterval(refreshAutomationHome,60000);
  window.addEventListener('basecamp-access-change',()=>{if(active?.ready)dailyAI.invalidate(active)});
  window.addEventListener('focus',()=>{if(active?.ready)dailyAI.sync(active)});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&active?.ready)dailyAI.sync(active)});
  setInterval(()=>{if(!document.hidden&&active?.ready)dailyAI.sync(active)},60000);
 }
 // Until the editor acknowledges a new view, its original baseline remains
 // authoritative. A late reply must never replace more recent input.
 function refresh(r){
  if(!current(r)||!r.ready||r.broken||r.invalid||r.saving||r.incoming||review.open||!r.remote||r.offline)return;
  clearTimeout(r.retry);
  if(equal(r.remote,r.base))return;
  let data=r.remote;
  if(dirty(r)){
   try{
    data=mergePlanner(r.remote,r.base,r.desired);
    validateEdit(r.remote,data);
   }catch(error){
    r.warning=problem(error);r.hold=true;toolbar(r);return;
   }
  }
  const id=++r.sequence;
  r.incoming={id,revision:r.revision,base:r.remote,data};
  toolbar(r);
  try{r.port.postMessage({type:'refresh',revision:r.revision,id,data})}
  catch{fail(r)}
 }
 function refreshReply(r,msg){
  const pending=r.incoming;
  if(!pending||pending.id!==msg.id)return;
  r.incoming=null;
  if(msg.type==='applied'){
   if(pending.revision!==r.revision)return fail(r);
   r.base=pending.base;
   r.desired=r.initial=r.opened=pending.data;
   r.warning='';r.saved=false;r.attempts=0;
   remember(r);
   toolbar(r);
   refresh(r);
  }else{
   toolbar(r);
   // Editors, swipes and timers may temporarily block a redraw. The frame
   // sends 'idle' when available. A capped backoff also covers timer expiry.
   const delay=Math.min(15000,750*2**Math.min(5,r.attempts++));
   r.retry=setTimeout(()=>{if(current(r)&&!document.hidden)refresh(r)},delay);
  }
 }
 function offlineDraft(r){return r.noStorage?'Offline. Your edits are only in this tab. Keep it open or download a backup.':'Offline. Your draft is kept on this device. Reconnect to save.'}
 function markOffline(r){r.offline=true;toolbar(r);if(production)dailyAI.sync(r)}
 function receiveCloud(r,snap){
  if(!current(r)||snap.metadata?.hasPendingWrites)return;
  const wasOffline=r.offline;
  r.offline=!!snap.metadata?.fromCache||window.navigator?.onLine===false;
  if(!r.offline){
   r.cloudVersion++;
   try{r.remote=readPlanner(snap);r.lastCloudRead=Date.now()}
   catch{r.remote=null}
  }
  toolbar(r);refresh(r);
  if(production&&r.ready&&wasOffline!==r.offline){dailyAI.sync(r);if(!r.offline&&!document.hidden&&!review.open)void homeAutomation.sync(r)}
 }
 async function readAfterConfirmation(r){
  if(!current(r)||!r.ready)return false;
  const version=r.cloudVersion,ticket=++r.readTicket;
  try{
   const snapshot=await getDocFromServer(r.ref);
   if(!current(r)||ticket!==r.readTicket)return false;
   if(version===r.cloudVersion)receiveCloud(r,snapshot);
   if(r.remote&&!r.offline&&r.watchFailed)watch(r);
   if(production&&r.remote&&!r.offline&&!document.hidden&&!review.open){dailyAI.sync(r);void homeAutomation.sync(r)}
   return !!r.remote&&!r.offline;
  }catch{
   if(current(r)&&version===r.cloudVersion&&ticket===r.readTicket){markOffline(r)}
   return false;
  }
 }
 function watch(r){
  if(!onSnapshot)return;
  r.stop?.();r.watchFailed=false;
  r.stop=onSnapshot(r.ref,{includeMetadataChanges:true},snap=>receiveCloud(r,snap),()=>{
   if(current(r)){r.watchFailed=true;markOffline(r)}
  });
 }
 review.addEventListener('close',()=>{if(active?.ready)refresh(active)});
 window.addEventListener('offline',()=>{const r=active;if(r?.ready&&current(r)){markOffline(r)}});
 window.addEventListener('online',()=>{if(active?.ready)readAfterConfirmation(active)});
 document.addEventListener?.('visibilitychange',()=>{
  if(document.hidden||!active?.ready)return;
  if(active.offline||active.watchFailed)readAfterConfirmation(active);else refresh(active);
 });
 byId('forget').onclick=()=>{
  if(active||!user||!confirm('Discard this tab’s unsaved draft?'))return;
  forget(user.uid);display();status();
 };
 byId('review').onclick=()=>{
  const r=active;
  if(!r?.ready||r.invalid||r.broken||r.saving||r.incoming||!current(r)||!dirty(r)||review.open)return;
  r.reviewed=r.desired;
  byId('review-account').textContent=user.email||'Signed-in account';
  byId('review-info').textContent=equal(r.remote,r.base)?'These updates will appear in your live planner on all devices.':
   'Your planner changed elsewhere. Independent edits will be combined. Conflicting changes will stop the save.';
  if(Object.keys(r.desired.trainingRestDays||{}).some(d=>!r.base.trainingRestDays?.[d])){
   byId('review-info').textContent+=' Automatic delivery will pause on new rest days.';
  }
  const list=byId('change-list');list.replaceChildren();
  for(const [title,detail] of describeChanges(r.base,r.desired)){
   const li=document.createElement('li'),note=document.createElement('span');
   li.textContent=title;note.textContent=detail;li.appendChild(note);list.appendChild(li);
  }
  byId('problem').textContent=r.warning||(r.offline?offlineDraft(r):r.noStorage?'Draft recovery is unavailable. Keep this tab open until you save.':'');
  review.showModal();
 };
 byId('backup').onclick=()=>{
  const r=active;
  if(!r?.reviewed||!review.open||r.saving||!current(r))return;
  download({format:production?'basecamp-6.0.0-draft':'basecamp-alpha-11.4-draft',data:r.reviewed},'basecamp-draft-');
 };
 function download(value,prefix){
  const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download=prefix+today()+'.json';
  document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
 }
 review.addEventListener('cancel',e=>{if(active?.saving)e.preventDefault()});
 byId('back-edit').onclick=()=>{if(!active?.saving)review.close()};
 byId('save').onclick=()=>save(active,true);
 async function save(r,manual){
  if(!r?.ready||!current(r)||r.invalid||r.broken||r.saving||r.incoming||r.offline||!dirty(r))return;
  if(manual&&(!review.open||r.reviewed!==r.desired))return;
  if(legacyPending(r.uid)){
   r.hold=true;r.warning='Finish syncing in Classic before saving.';byId('problem').textContent=r.warning;toolbar(r);return;
  }
  const desired=r.desired,cloudVersion=r.cloudVersion;
  r.inFlight=desired;r.saving=true;toolbar(r);byId('problem').textContent='';
  try{
   const result=await syncPlanner({db:r.db,ref:r.ref,runTransaction,serverTimestamp,
    base:r.base,desired,current:()=>current(r)&&!r.broken&&(!manual||r.reviewed===desired)});
   if(!current(r))return;
   // A listener may have observed a later commit during this save. Verify
   // again before rendering if the transaction and listener disagree.
   r.inFlight=null;r.base=desired;r.saved=true;r.warning='';r.reviewed=null;r.hold=false;
   if(!equal(r.desired,desired)){
    try{r.desired=proposedPlanner(r.opened,r.initial,r.desired,r.base)}
    catch{r.invalid=true;r.warning='Check this edit before leaving.'}
   }
   if(r.cloudVersion!==cloudVersion&&!equal(r.remote,result.planner)){
    r.remote=result.planner;readAfterConfirmation(r);
   }else r.remote=result.planner;
   remember(r);if(review.open)review.close();
  }catch(err){
   if(!current(r))return;
   if(production&&r.inFlight!==r.desired&&r.journal&&!r.noStorage){
    // A timeout after tx.update can obscure a successful commit. Keep both
    // comparison points until a fresh server read resolves the outcome.
    r.uncertain=true;r.hold=true;r.inFlight=null;fail(r);return;
   }
   r.inFlight=null;r.hold=true;r.warning=problem(err);if(production)remember(r);
   byId('problem').textContent=r.warning;byId('problem').scrollIntoView({block:'nearest'});
   if(!r.reviewed)review.close();
  }finally{
   if(current(r)){r.saving=false;toolbar(r);refresh(r)}
  }
 };

 function display(){
  const viewing=!!active?.ready,launching=production&&(authPending||!!active&&!active.ready);
  document.body.classList.toggle('viewing',viewing);
  if(production)document.body.toggleAttribute('data-launching',launching);
  for(const id of ['brand','back','landing'])byId(id).hidden=viewing||(launching&&id!=='brand');
  for(const id of ['preview','toolbar'])byId(id).hidden=!viewing;
  byId('login').hidden=!!user;
  byId('login').disabled=busy;
  emailAuth?.render(user,busy);
  byId('logout').hidden=!user;
  byId('logout').disabled=busy;
  byId('account').hidden=!user;
  byId('account').textContent=user?.email||'';
  byId('load').hidden=!eligible(user)||!!active;
  byId('load').disabled=busy;
  byId('cancel').hidden=!active;
  const restore=!!(eligible(user)&&readDraft(user.uid));
  byId('recovery').hidden=!restore||!!active;
  byId('load').textContent=restore?'Resume unsaved changes':'Open Basecamp';
  if(production){byId('first-visit').hidden=viewing||!!active;byId('bc-access-open').hidden=true;}
  if(viewing)toolbar(active);
 }
 function clear(message='',error=false,preserveShell=false){
  const old=active;
  active=null;
  if(production&&!preserveShell){setShellTheme(document,null);try{cacheShellTheme(localStorage,null)}catch{}}
  if(old){
   quickAI.clear();chat.reset();releaseNotes?.close();clearTimeout(old.retry);clearTimeout(old.queued);clearTimeout(old.announcementTimer);old.stop?.();
   old.guard?.(false);
   if(details.open)details.close();
   if(production)byId('signed-account').textContent='';
   for(const id of ['rest-feedback','rest-note','activity-workout','activity-health','activity-live','activity-warning','review-account','problem'])byId(id).textContent='';
   if(production){for(const id of ['activity-today','activity-cloud','sync-recheck-status'])byId(id).textContent='';byId('sync-recheck').disabled=false}
   byId('change-list').replaceChildren();
   if(review.open)review.close();
   clearTimeout(old.timer);
   old.abort.abort();
   old.port?.close();
   old.frame?.remove();
   old.copy=null;
  }
  status(message,error);
  display();
 }
 function account(next){
  if(away)return;
  authPending=false;
  if(production&&active&&active.uid!==next?.uid){dailyAI.forget(active);homeAutomation.forget(active)}
  if(!production&&user&&user.uid!==next?.uid)forget(user.uid);
  const preserveShell=production&&eligible(next)&&!user&&!active;
  user=next;
  window.BasecampAccess?.bind(eligible(user)?user.uid:null);
  clear(user&&!eligible(user)?(user.emailVerified===false?'Verify your email address before opening Basecamp.':'Sign in with an invited Google or email account.'):'',!!user&&!eligible(user),preserveShell);
  if(production&&eligible(user))load();
 }
 function current(request){
  if(away||active!==request)return false;
  if(auth.currentUser!==user||request.uid!==user?.uid||!eligible(user)){account(auth.currentUser);return false}
  return true;
 }
 function fail(request,message){
  if(!current(request))return;
  if(request.ready){
   chat.reset();clearTimeout(request.retry);request.broken=true;request.frame.inert=true;request.reviewed=null;
   if(review.open&&!request.saving)review.close();
   toolbar(request);return;
  }
  clear(message||'Couldn’t open this copy. Reload the planner or resume your draft.',true);
 }
 // Accept a single port from this specific opaque-origin frame. No other
 // window, message or subsequent navigation gets the planner.
 window.addEventListener('message',e=>{
  chat.message(e);
  const request=active;
  if(!request?.copy||!request.frame?.contentWindow||request.port||e.data!=='basecamp:preview-port'||e.source!==request.frame.contentWindow||
     e.origin!=='null'||e.ports?.length!==1||!current(request))return;
  const port=request.port=e.ports[0];
  port.onmessageerror=()=>fail(request);
  port.onmessage=event=>{
   if(!current(request))return;
   const msg=event.data;
   if(request.ready&&!request.broken&&msg&&typeof msg==='object'){
    if(production&&(msg.type==='quick-refine'||msg.type==='quick-cancel')){quickAI.handle(request,msg);return}
    if(production&&msg.type==='release-notes-open'&&Object.keys(msg).length===1){
     if(!document.querySelector('dialog[open]')&&releaseNotes.show()&&request.releasePending){acknowledgeRelease(localStorage,request.uid,request.releasePending);request.releasePending=null}return;
    }
    if(production&&msg.type==='demo-open'&&Object.keys(msg).length===1){
     canUpdate().then(note=>{if(!current(request))return;if(note===true)window.location.assign('./demo.html');else{byId('sync-details').onclick();byId('account-note').textContent=note}});return;
    }
    if(msg.type==='personalize'&&Object.keys(msg).length===1){
     canUpdate().then(note=>{
      if(!current(request))return;
      if(note===true)window.location.assign('./setup.html');
      else{byId('sync-details').onclick();byId('account-note').textContent=note}
     });return;
    }
    if(production&&msg.type==='ai-briefing-request'&&Object.keys(msg).length===1){if(!review.open)void dailyAI.request(request);return;}
    if(production&&msg.type==='ai-briefing-refresh'&&Object.keys(msg).length===1){if(!review.open)void dailyAI.refresh(request);return;}
    if(production&&msg.type==='notices-read'&&Object.keys(msg).length===3&&typeof msg.date==='string'&&Array.isArray(msg.ids)&&msg.ids.length<=200){
     try{const next=saveNotices(localStorage,request.uid,msg);request.port.postMessage({type:'notices-init',...next})}catch{}return;
    }
    if(production&&msg.type==='notices-snooze'&&Object.keys(msg).length===4&&msg.date===today()&&typeof msg.id==='string'&&[0,60].includes(msg.minutes)){
     try{const next=setNoticeSnooze(localStorage,request.uid,msg.date,msg.id,msg.minutes);request.port.postMessage({type:'notices-snoozes',...next})}catch{}return;
    }
    if(msg.type==='guide-dismiss'&&Object.keys(msg).length===2&&GUIDE_IDS.includes(msg.chapter)){
     try{dismissGuide(localStorage,request.uid,msg.chapter)}catch{}return;
    }
    if(msg.type==='sync'&&Object.keys(msg).length===1){
     byId('sync-details').onclick();return;
    }
    if(msg.type==='can-leave'){
     if(request.guard&&msg.id===request.guardId)request.guard(msg.ok===true);
     return;
    }
    if(production&&msg.type==='automation-tip-dismiss'&&Object.keys(msg).length===1){homeAutomation.dismiss(request);return}
    if(msg.type==='assistant-settings-open'&&Object.keys(msg).length===1){
      if(production&&!review.open)chat.open(request,{type:'intelligence',section:'home',destination:'home'},'connections');
      return;
    }
    if(msg.type==='native-access-open'&&Object.keys(msg).length===1){
      if(production&&!review.open)chat.open(request,{type:'intelligence',section:'home',destination:'home'},'permissions');
      return;
    }
    if(msg.type==='automations-open'&&Object.keys(msg).length===1){
      if(production&&!review.open)chat.open(request,{type:'intelligence',section:'home',destination:'home'},'automations');
      return;
    }
    if(msg.type==='intelligence'){
     if(!review.open)chat.open(request,msg);
     return;
    }
    if(msg.type==='access'){
     if(!review.open&&Object.keys(msg).length===1){
      Promise.resolve(window.BasecampAccess?.edit?.(request.uid)).then(()=>{
       if(current(request))request.port.postMessage({type:'focus'});
      });
     }
     return;
    }
    if(msg.type==='idle'){refresh(request);return}
    if(msg.type==='applied'||msg.type==='deferred'){refreshReply(request,msg);return}
   }
   if(msg?.type==='edit'&&request.ready&&!request.broken){
    clearTimeout(request.queued);request.queued=null;request.revision++;
    request.reviewed=null;
    if(review.open&&!request.saving)review.close();
    try{
     request.desired=proposedPlanner(request.opened,request.initial,msg.data,request.base);
     request.invalid=false;request.saved=false;request.warning='';
     remember(request);
    }catch(e){request.invalid=true;request.warning=problem(e)}
    toolbar(request);refresh(request);return;
   }
   if(request.ready||msg?.type!=='ready'||!equal(msg.data,request.opened))return fail(request);
   clearTimeout(request.timer);
   request.initial=msg.data;
   request.ready=true;
   if(request.resume)remember(request);
   display();watch(request);
   if(production){
    const url=new URL(location.href),start=url.searchParams.get('bc-guide')==='1';
    const route=readLaunchRoute(url);
    if(route)request.port.postMessage({type:'navigate',destination:route});
    let dismissed=[];try{dismissed=readGuideState(localStorage,request.uid)}catch{}
    request.port.postMessage({type:'guide-init',dismissed,start});
    request.port.postMessage({type:'notices-init',...readNotices(localStorage,request.uid)});
    request.port.postMessage({type:'notices-snoozes',...readSnoozes(localStorage,request.uid)});
    const updateEntry=releaseUpdateEntry(url,'6.3.7');
    const returning=updateEntry||dismissed.length>0||readNotices(localStorage,request.uid).ids.length>0;
    request.releasePending=registerRelease(localStorage,request.uid,'6.3.7',{returning,onboarding:start||!!route});
    if(request.releasePending)request.announcementTimer=setTimeout(()=>void announceRelease(request),500);
    dailyAI.sync(request);
    void homeAutomation.sync(request);
    if(start||url.searchParams.has('bc-open')||updateEntry){url.searchParams.delete('bc-guide');url.searchParams.delete('bc-open');if(updateEntry){url.searchParams.delete('hub_refresh');url.searchParams.delete('build')}try{history.replaceState(history.state,'',url.href)}catch{}}
   }
   request.frame.focus();
  };
  try{port.postMessage(request.copy);request.copy=null}catch{fail(request)}
 });
 async function load(){
  if((busy&&!production)||away||!eligible(user)||auth.currentUser!==user||active)return;
  if(legacyPending(user.uid)){
   status('Open Classic to finish syncing pending changes on this device. Then return here to load your planner.',true);return;
  }
  const request=active={uid:user.uid,abort:new AbortController(),revision:0,sequence:0,cloudVersion:0,readTicket:0,attempts:0};
  request.timer=setTimeout(()=>fail(request,'The planner took too long. Check your connection and try again.'),30000);
  display();
  status(production?'Opening your Basecamp…':'Preparing the preview…');
  try{
   request.db=getFirestore(app);request.ref=doc(request.db,'users',request.uid,'planner','main');
   const htmlJob=production?(preparedEditor||fetchEditor(request.abort.signal)).then(html=>html||fetchEditor(request.abort.signal,'no-store')):(async()=>{const response=await fetch('./alpha.html?build=11.4',{cache:'no-store',credentials:'omit',redirect:'error',signal:request.abort.signal});if(!response.ok)throw Error();return extractSnapshot(await response.text())})();
   const [html,snapshot]=await Promise.all([htmlJob,getDocFromServer(request.ref)]);
   if(!current(request))return;
   const frame=request.frame=document.createElement('iframe');
   frame.title=production?'Basecamp planner':'Basecamp Alpha planner';
   frame.referrerPolicy='no-referrer';
   frame.setAttribute('sandbox',FRAME_PERMISSIONS);
   frame.srcdoc=production?html:sandboxPage(html,location.origin);
   status('Loading your account…');
   if(!snapshot.exists())return fail(request,production?'This account hasn’t finished setup. Tap Set up your invited account below.':'No saved planner was found for this account. Check which account you used in Basecamp.');
   const cloud=readPlanner(snapshot),draft=readDraft(request.uid);request.lastCloudRead=Date.now();
   const {base,desired,conflict}=restore(draft,request.uid,cloud);
   request.journal=draft;request.hold=!!draft&&!equal(base,desired);
   request.base=base;request.desired=desired;request.remote=cloud;
   request.copy=request.opened=desired;
   request.resume=!!draft;request.warning=conflict?problem({code:'conflict'}):'';
   byId('preview').appendChild(frame);
  }catch(error){
   if(production&&String(error?.code||'').endsWith('permission-denied'))return fail(request,'This account is not ready or access is unavailable. Check your invitation from Set up your invited account below.');
   fail(request,readDraft(request.uid)?'Couldn’t load the saved planner with this draft. Check your connection and try again.':request.frame?'Couldn’t open your Basecamp. Check your connection and account, then try again.':'Couldn’t verify this build. Reload the app and try again.');
  }
 }
 byId('load').onclick=load;
 byId('refresh').onclick=()=>{
  if(!active?.ready||!canLeave())return;
  discardOwned(active);clear();return load();
 };
 byId('cancel').onclick=byId('close').onclick=()=>{
  if(!canLeave())return;
  if(active?.ready)discardOwned(active);
  clear('Planner closed.');
  byId('load').focus();
 };
 byId('login').onclick=async()=>{
  if(busy||user||away)return;
  busy=true;display();status('Waiting for Google…');
  try{
   const provider=new GoogleAuthProvider();
   provider.setCustomParameters({prompt:'select_account'});
   try{await signInWithPopup(auth,provider)}
   catch(error){
    if(!production||error?.code!=='auth/popup-blocked')throw error;
    await signInWithRedirect(auth,provider);
   }
  }catch{status('Sign-in didn’t finish. Allow pop-ups in this browser and try again.',true)}
  finally{busy=false;display()}
 };
 byId('logout').onclick=async()=>{
  if(busy||!user||away||!canLeave())return;
  busy=true;
  if(active?.ready)discardOwned(active);
  if(production&&active){dailyAI.forget(active);homeAutomation.forget(active)}
  clear('Signing out…');
  window.BasecampAccess?.bind(null);
  try{await signOut(auth)}
  catch{account(auth.currentUser);status('Sign-out didn’t finish. Please try again.',true)}
  finally{busy=false;display()}
 };
 window.addEventListener('beforeunload',e=>{
  if(active?.ready&&!active.uncertain&&(dirty(active)||active.saving)){e.preventDefault();e.returnValue=''}
 });
 window.addEventListener('pagehide',()=>{
  away=true;user=null;
  window.BasecampAccess?.bind(null);
  clear('',false,true); // Preserve the nonpersonal launch palette on ordinary navigation/reload.
 });
 window.addEventListener('pageshow',e=>{
  if(e.persisted){away=false;account(auth.currentUser)}
 });
 onAuthStateChanged(auth,account,()=>{account(null);status('Can’t verify sign-in. Reload this page and try again.',true)});
}
let preparedEditor=null;
async function fetchEditor(signal,cache='default'){
 const response=await fetch('./planner-6.1.15.json',{cache,credentials:'omit',redirect:'error',signal});if(!response.ok)throw Error();return releaseEditor(await response.text());
}
async function initialize(){
 // Only the public, hash-verified app code is prepared before auth resolves.
 if(production)preparedEditor=fetchEditor().catch(()=>null);
 try{
  const [{initializeApp},authSdk,dbSdk]=await Promise.all([
   import('https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js'),
   import('https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js'),
   import('https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js')
  ]);
  const app=production?initializeApp(CONFIG):initializeApp(CONFIG,'basecamp-planner-preview-11');
  const auth=production?authSdk.getAuth(app):authSdk.initializeAuth(app,{persistence:authSdk.browserSessionPersistence,popupRedirectResolver:authSdk.browserPopupRedirectResolver});
  if(production)try{await authSdk.getRedirectResult(auth)}catch{status('Sign-in didn’t finish. Try again.',true)}
  start(app,auth,authSdk,dbSdk);
 }catch{if(production)document.body.removeAttribute('data-launching');status('Sign-in is unavailable. Check your connection and reload this page.',true)}
}
export {releaseEditor};
if(document.body.dataset.demo!=='true')initialize();

