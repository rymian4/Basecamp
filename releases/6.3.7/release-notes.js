// Only noteworthy releases enter this catalogue. Routine builds do not add a popup.
// No planner data or AI access is involved. Announcements are device/account scoped.
export const RELEASE_NOTES=Object.freeze([
 {build:"6.3.7",title:"Drink nutrition",date:"2026-12-31",announce:false,tour:null,changes:[
  {heading:"Pick a drink",text:"In + Drink, choose a soda, juice or another variety to see calories, sugar and carbs for your serving. For soda, switch between Regular, Diet and Zero sugar."},
  {heading:"Log it once",text:"Drink nutrition now counts in your daily totals. Edit the estimate to match the label or select Track volume only if a meal already includes the drink. Earlier drink logs stay as they were."}
 ]},
 {build:"6.3.3",title:"Quicker meals and drinks",date:"2026-12-31",announce:false,tour:null,changes:[
  {heading:"Daily log",text:"Tap Lunch, Dinner or another open slot to describe a meal, search your library or enter it manually. Meals you’ve added stay above the shortcuts."},
  {heading:"Fluids",text:"Select a drink and tap a size. Change the date in the header, add a name if needed or tap Describe a drink."},
  {heading:"Suggestions as you go",text:"Review a change to upcoming targets beside Log set. Meal suggestions also appear in Today’s meals on Home."}
 ]},
 {build:"6.3.2",title:"Faster daily logging",date:"2026-12-31",announce:false,tour:null,changes:[
  {heading:"Track drinks",text:"Tap + Drink in Nutrition, Home or Health. Plain water and other drinks have separate totals. Set your own daily goal or leave it blank."},
  {heading:"Log meals once",text:"Pick a breakfast, lunch, dinner or snack slot in Daily log. Use More options to customize your slots or link a meal to an existing habit. Logging that meal checks off the scheduled habit."},
  {heading:"Adapt your meal plan",text:"Skip a planned meal and restore it later. After a log or skip, you can plan a snack or review a portion change when your saved goals and recipe details support it."},
  {heading:"Adjust as you train",text:"When you fall short on a set, review an adjustment for the matching sets ahead. Keep your plan, apply the new targets or undo a change."},
  {heading:"Make the next set easier",text:"Tap Log set during training. Use target fills in an exact target for you to review. Tap a grip to move an exercise, or drag it as usual."},
  {heading:"Quick entry in more places",text:"Tap the sparkle on tasks, habits, lists, check-ins or measurements. Add meal can match your plans and library. Type a grocery list to review it one item at a time."},
  {heading:"Find settings",text:"Search Settings for units, privacy, updates or another preference. Quick Add also shows how many changes you selected."}
 ]},
 {build:"6.3.1",title:"One Intelligence chat",date:"2026-12-31",announce:false,tour:null,changes:[
  {heading:"Pick up where you left off",text:"Open Intelligence from any tab. Your conversation and unsent message stay with you when you close the panel and reopen it in the same session."},
  {heading:"Tools in chat",text:"Tap Tools for Quick Add, Calendar & records, or data access. Quick Add carries over what you typed so you can review it before saving."}
 ]},
 {build:"6.3.0",title:"Quick Add across Basecamp",date:"2026-12-31",announce:true,tour:null,changes:[
  {heading:"One entry, several updates",text:"Tap the sparkle beside your Home greeting. Type or dictate what happened, then choose the changes to save. You can also pin Quick Add in Customize Home."},
  {heading:"Edit in place",text:"Use Quick entry inside your workout, meals, lists and check-ins. Try “50 pounds for 12, 10 and 8 reps” in Log actuals."},
  {heading:"Plan ahead",text:"Try “Traveling Thursday through Sunday” or plan saved meals across several days. Review each move and optional grocery item."},
  {heading:"You control sharing",text:"Quick Add works locally. Refine with AI sends only the entry you approve for rewriting. Your saved records stay out of that request."}]},
 {build:"6.2.6",title:"Quick entry",date:"2026-12-31",announce:false,tour:null,changes:[{heading:"Train",text:"Use the section + to plan or log sets in your own words."},{heading:"Meals",text:"Type what you ate or plan to eat in Add meal, then tap the preview."}]},
 {build:"6.2.5",title:"Edit as you train",date:"2026-12-24",announce:false,tour:null,changes:[{heading:"Move sections",text:"Drag the section handle or tap it for move up/down controls. All exercises and recorded sets move together."},{heading:"Edit right where you are",text:"Tap the pencil beside an exercise to adjust its prescription. Add exercises from the section header without switching modes."}]},
 {build:"6.2.4",title:"Flexible workout order",date:"2026-12-24",announce:false,tour:null,changes:[{heading:"Follow your workout",text:"Imported and saved workouts retain their provided exercise sequence in previews, active training and history. Repeated sections stay separate."}]},
 {build:"6.2.3",title:"Simpler assistant permissions",date:"2026-12-21",announce:false,tour:null,changes:[{heading:"Access presets",text:"Choose full available access or read only, see missing OAuth scopes together, and review before granting permissions."}]},
 {build:"6.2.2",title:"Connected assistants in Settings",date:"2026-12-21",announce:false,tour:null,changes:[{heading:"Manage ChatGPT and Claude",text:"Open Settings > Connections > Connected assistants without leaving the planner. Recent verified sign-in is still required to view or manage assistant permissions."}]},
 {build:"6.2.1",title:"More room to chat",date:"2026-12-20",announce:false,tour:null,changes:[{heading:"A cleaner Settings header",text:"Edge-to-edge header with a simple Done button and keyboard focus on the heading."},{heading:"Compact quick reads",text:"Quick reads start collapsed, with all approved shortcuts available in a bounded list. Selecting a shortcut closes the list."}]},
 {build:"6.2.0",title:"Intelligence, built in",date:"2026-12-20",announce:true,tour:null,changes:[{heading:"A simpler Intelligence experience",text:"For the verified owner after the private service update, the upgraded chat opens using your Basecamp sign-in. Save your permission choices for your account or use them for one session. Review exact changes before saving."},{heading:"Classic remains available",text:"Switch to Classic chat at any time. Invited beta accounts and the existing daily briefing and personal automations retain their current access."}]},
 {build:"6.1.15",title:"Finishing touches",date:"2026-12-18",announce:false,tour:null,changes:[{heading:"Consistent navigation and visual states",text:"Health & Wellness uses the same top-tab order as the other modules. Stronger selected filters, consistent page actions, clearer skipped and overdue colors, and more focused large Home task and habit widgets."}]},
 {build:"6.1.14",title:"Distinct section headings",date:"2026-12-18",announce:false,tour:null,changes:[{heading:"Clearer section headers",text:"Stronger theme-specific section colors distinguish workout previews, exercise groups, grocery and task sections, meal categories and other grouped cards from the page. Home goals has a defined white or theme surface."}]},
 {build:"6.1.13",title:"Clearer visual hierarchy",date:"2026-12-18",announce:false,tour:null,changes:[{heading:"Visual polish across Basecamp",text:"More distinct shortcuts, subtle section colors, clearer progress and overdue states, softer borders and a more coherent treatment of cards and settings."},{heading:"More useful To-dos widgets",text:"The large task and habit summaries show the featured item only once, followed by other pending items."}]},
 {build:"6.1.12",title:"More defined cards",date:"2026-12-18",announce:false,tour:null,changes:[{heading:"Better visual separation",text:"A slightly deeper page color, defined card edges and subtle elevation across Home and the core modules. All six themes retain their own identity."}]},
 {build:'6.1.11',title:'Intelligence date accuracy',date:'2026-12-18',announce:false,tour:null,changes:[{heading:'Local dates',text:'Resolve relative dates using the device’s local day.'},{heading:'Workout recommendations',text:'Use recent training context for tomorrow’s workout recommendations.'}]},
 {build:'6.1.10',title:'Home finishing touches',date:'2026-12-17',announce:false,tour:'home-grid',changes:[
  {heading:'A dependable command center',text:'Consistent widget previews, clearer long task names, and additional layout and preference checks across mobile sizes.'}
 ]},
 {build:'6.1.9',title:'A cleaner Home experience',date:'2026-12-17',announce:false,tour:'home-grid',changes:[
  {heading:'Details without losing your place',text:'Tap a compact widget to see its full card in a bottom sheet. Close it to return to the same Home layout.'},
  {heading:'Clear task check-offs',text:'To-do and habit widgets open their named task rows rather than offering a generic completion button beside a potentially truncated title.'}
 ]},
 {build:'6.1.8',title:'A more personal Home',date:'2026-12-17',announce:false,tour:'home-grid',changes:[
  {heading:'Find your widgets',text:'Search the gallery by module or type and preview live information in available sizes before adding a tile.'},
  {heading:'Edit straight from Home',text:'Hold a shortcut or widget to open its layout editor. Your changes only apply when you save.'}
 ]},
 {build:'6.1.0',title:'Your Home, your way',date:'2026-12-17',announce:true,tour:'home-grid',changes:[
  {heading:'A personal command center',text:'Arrange individual shortcuts alongside widgets and full-width cards in one Home grid.'},
  {heading:'Make it fit your day',text:'Choose square, wide or full-width widgets, drag tiles to reorder, and open compact widgets to use their full controls.'},
  {heading:'Get started',text:'Your existing shortcuts and cards carry over. Tap Customize Home to add, resize or move tiles and save your layout.'}
 ]},
 {build:'6.0.52',title:'6.0 improvements',date:'2026-12-17',announce:true,changes:[
  {heading:'Your day, at a glance',text:'Complete or reschedule a priority to-do right from Home. See upcoming tasks and habits alongside your progress.'},
  {heading:'Cleaner reminders',text:'Upcoming reminders appear before flexible items for today. The notification header stays in place while you scroll.'},
  {heading:'More dependable sync & Intelligence',text:'When you lose your connection, pending edits stay recoverable and automatic AI notes wait until you reconnect.'},
  {heading:'Stay up to date',text:'Find important release summaries in Settings under Help. Routine updates will not interrupt you.'}
 ]}
]);
const validBuild=b=>typeof b==='string'&&/^\d+\.\d+\.\d+$/.test(b)&&b.split('.').every(n=>Number.isSafeInteger(Number(n)));
export function compareBuild(a,b){
 if(!validBuild(a)||!validBuild(b))return null;
 const x=a.split('.').map(Number),y=b.split('.').map(Number);
 for(let i=0;i<3;i++){if(x[i]!==y[i])return x[i]>y[i]?1:-1}return 0;
}
const key=uid=>'basecamp.release-notes.v1:'+encodeURIComponent(uid);
const blank=()=>({version:1,lastBuild:null,pending:null,seen:[]});
function state(storage,uid){
 try{
  const raw=JSON.parse(storage.getItem(key(uid))||'null');if(raw?.version!==1)return blank();
  return {version:1,lastBuild:validBuild(raw.lastBuild)?raw.lastBuild:null,pending:validBuild(raw.pending)?raw.pending:null,
   seen:Array.isArray(raw.seen)?[...new Set(raw.seen.filter(validBuild))].slice(-40):[]};
 }catch{return blank()}
}
function persist(storage,uid,value){
 try{const raw=JSON.stringify(value);storage.setItem(key(uid),raw);return storage.getItem(key(uid))===raw}catch{return false}
}
const catalogue=(notes,build)=>notes.filter(n=>validBuild(n?.build)&&compareBuild(n.build,build)<=0).sort((a,b)=>compareBuild(b.build,a.build));
export function registerRelease(storage,uid,build,{returning=false,onboarding=false,notes=RELEASE_NOTES}={}){
 if(typeof uid!=='string'||!uid||!validBuild(build))return null;
 const old=state(storage,uid),available=catalogue(notes,build),eligible=available.filter(n=>n.announce===true&&!old.seen.includes(n.build));
 // Never regress the last observed version on rollback; never show a note for a future build.
 const newer=!old.lastBuild||compareBuild(build,old.lastBuild)>0;
 const pending=onboarding?eligible.find(n=>n.build===old.pending)?.build||null:eligible.find(n=>n.build===old.pending||newer&&(old.lastBuild?compareBuild(n.build,old.lastBuild)>0:returning))?.build||null;
 const next={...old,lastBuild:newer?build:old.lastBuild,pending};
 return persist(storage,uid,next)&&!onboarding?pending:null;
}
export function acknowledgeRelease(storage,uid,build){
 if(typeof uid!=='string'||!uid||!validBuild(build))return false;
 const old=state(storage,uid);
 return persist(storage,uid,{...old,pending:old.pending===build?null:old.pending,seen:[...new Set([...old.seen,build])].slice(-40)});
}
export function releaseUpdateEntry(url,build){
 return url?.searchParams?.get('build')===build&&/^\d+$/.test(url.searchParams.get('hub_refresh')||'');
}
export function mountReleaseNotes(doc,{build,notes=RELEASE_NOTES,onClose=()=>{},onTour=()=>{}}){
 const available=catalogue(notes,build),create=(tag,cls,text)=>{const node=doc.createElement(tag);if(cls)node.className=cls;if(text)node.textContent=text;return node};
 const style=create('style');style.textContent=`
 #bc-release-notes-dialog{box-sizing:border-box;width:min(100% - 24px,520px);max-height:min(80dvh,640px);border:1px solid #dce3eb;border-radius:20px;padding:0;background:#fff;color:#1b2938;overflow:hidden;box-shadow:0 16px 48px #10203535}
 #bc-release-notes-dialog[open]{display:flex;flex-direction:column}
 #bc-release-notes-dialog::backdrop{background:#10203588}
 #bc-release-notes-dialog .bc-rn-head{flex:none;padding:16px 18px 12px;background:#fff;color:#1b2938;position:relative;border-bottom:1px solid #e4e9ef}
 #bc-release-notes-dialog h2{font-size:20px;line-height:1.25;margin:0}
 #bc-release-notes-dialog .bc-rn-body{min-height:0;overflow:auto;overscroll-behavior:contain;padding:4px 18px 12px}
 #bc-release-notes-dialog article{padding:12px 0;border-bottom:1px solid #e4e9ef}
 #bc-release-notes-dialog article:last-child{border-bottom:0}
 #bc-release-notes-dialog h3{font-size:16px;margin:0 0 2px;line-height:1.3}
 #bc-release-notes-dialog .bc-rn-version{font-size:12px;color:#667487;margin:0 0 12px}
 #bc-release-notes-dialog h4{font-size:14px;margin:0 0 3px;font-weight:700}
 #bc-release-notes-dialog .bc-rn-entry{margin:0 0 12px}
 #bc-release-notes-dialog .bc-rn-entry p{font-size:13px;line-height:1.45;color:#46576a;margin:0}
 #bc-release-notes-dialog .bc-rn-foot{flex:none;border-top:1px solid #e4e9ef;padding:10px 18px;display:flex;justify-content:flex-end;gap:8px}
 #bc-release-notes-dialog button[hidden]{display:none!important}
 #bc-release-notes-dialog .bc-rn-tour{margin-right:auto}
 #bc-release-notes-dialog button{min-height:44px;border:0;border-radius:10px;background:var(--bc-header,#243447);color:#fff;padding:8px 20px;font-weight:650}
 @media(max-width:520px){#bc-release-notes-dialog{position:fixed;inset:auto 0 0;margin:0;width:100%;max-width:100%;border-radius:20px 20px 0 0;max-height:85dvh}#bc-release-notes-dialog .bc-rn-foot{padding-bottom:max(12px,env(safe-area-inset-bottom))}}
 `;doc.head.append(style);
 const dialog=create('dialog');dialog.id='bc-release-notes-dialog';dialog.setAttribute('aria-labelledby','bc-release-notes-title');
 const head=create('header','bc-rn-head'),title=create('h2','','What’s new');title.id='bc-release-notes-title';head.append(title);
 const content=create('div','bc-rn-body'),footer=create('footer','bc-rn-foot'),done=create('button','','Done'),tour=create('button','bc-rn-tour','Show me how');done.type=tour.type='button';done.autofocus=true;tour.hidden=true;footer.append(tour,done);
 dialog.append(head,content,footer);doc.body.append(dialog);
 let launching=false;done.onclick=()=>dialog.close();tour.onclick=()=>{launching=true;dialog.close();onTour()};dialog.addEventListener('close',()=>{if(!launching)onClose();launching=false});
 function show(only=null){
  if(dialog.open)return false;
  const chosen=only?available.filter(n=>n.build===only):available;if(!chosen.length&&only)return false;
  tour.hidden=!chosen.some(n=>n.tour==='home-grid');content.replaceChildren();for(const n of chosen){
   const article=create('article');article.append(create('h3','',n.title),create('p','bc-rn-version','Version '+n.build+' · '+n.date));
   for(const change of n.changes){const section=create('section','bc-rn-entry');section.append(create('h4','',change.heading),create('p','',change.text));article.append(section)}
   content.append(article);
  }
  if(!chosen.length)content.append(create('p','','No major updates have been announced yet.'));
  try{dialog.showModal();content.scrollTop=0;return true}catch{return false}
 }
 return {show,close:()=>{if(dialog.open)dialog.close()},get open(){return dialog.open}};
}
