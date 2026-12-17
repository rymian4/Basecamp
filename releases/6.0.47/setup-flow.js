import {OPTIONS,emptyProfile,normalizeProfile,setupStepIds,scopedProfile,preferenceItems,planSetupChanges,memoryKey,deviceMemoryValue,GENDERS,normalizePrivateProfile,recommendStarterLayout,starterLayoutDefault,STARTER_CARD_LABELS,STARTER_ACTION_LABELS,STARTER_NAV_LABELS,STARTER_LAYOUT_KEYS} from '../../setup-schema.mjs?build=6.0.47';
import {SHELL_THEMES,safeTheme,setShellTheme,applySetupTheme,cacheShellTheme,setupLaunchOptions} from './guide.js';
export function mountSetup({auth,db,doc,getDocFromServer,runTransaction,FieldPath,serverTimestamp,onAuthStateChanged,session=null,deviceStorage}){
const demo=!!session;
const $=id=>document.getElementById(id),el=(tag,text='',cls='')=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;};
const definitions=[
 {id:'basics',name:'Make it yours',description:'Choose the areas you care about. You can skip questions and change these choices later.',fields:[['focus','What do you want to focus on?','multi','We’ll ask only about the areas you choose. The other tabs stay available. Leave all unchecked to explore every area.'],['units','Measurement system','single','Your choice sets weight, distance, volume and temperature units.']]},
 {id:'fitness',name:'Fitness',description:'Tell Basecamp what your training looks like, or leave this blank if you don’t train.',fields:[['location','Where do you train?','single'],['style','Training styles you enjoy','multi'],['equipment','Equipment you use','multi'],['duration','Typical workout length','single'],['sessions','Weekly workout goal','single','If selected, updates the weekly workouts goal.'],['fitnessNote','Training preferences','note','For example: start with mobility, prefer circuit training, or swap certain exercises. No injuries or medical details.']]},
 {id:'nutrition',name:'Nutrition',description:'Configure a meal routine that fits your life. No calorie targets or restrictive plans are required.',fields:[['approach','Eating preference','single'],['meals','Typical meal routine','single'],['planning','What would help?','multi'],['nutritionNote','Food and cooking preferences','note','For example: simple dinners, leftovers for lunch, dislike mushrooms. Do not enter medical or allergy details here.']]},
 {id:'life',name:'Life & routines',description:'Choose how you want to organize your days.',fields:[['life','Organization priorities','multi'],['starters','Add any starter habits','multi','Each selected habit repeats daily starting today. Existing habits are not replaced.'],['routineNote','Routine preferences','note','For example: plan my day in the morning; prefer short, simple checklists.']]},
 {id:'health',name:'Health & Wellness',description:'Choose what you would like to track. You can change this later.',fields:[['wellness','Wellness tracking interests','multi']]},
 {id:'review',name:'Review & finish',description:'Check your choices, then start using Basecamp.',fields:[]}
];
const steps=()=>setupStepIds(profile).map(id=>definitions.find(step=>step.id===id));
let user=null,uid='',epoch=0,baseline=null,profile=emptyProfile(),step=0,busy=false,memoryBefore=null,memoryAvailable=false,replaceMemory=false,quickBefore=null,quickAvailable=false,quickChoice=false,layoutChoice=null,themeChoice=null;
function show(which){for(const id of ['loading','wizard','saved'])$(id).hidden=id!==which;}
function status(t='',error=false){$('status').textContent=t;$('status').classList.toggle('error',error);}
function localDay(){const d=new Date();return [d.getFullYear(),d.getMonth()+1,d.getDate()].map((x,i)=>String(x).padStart(i?2:4,'0')).join('-');}
function plannerRef(id){return doc(db,'users',id,'planner','main');}
function dataValue(snapshot){const data=snapshot.data()?.data;if(!snapshot.exists()||!data||typeof data!=='object'||Array.isArray(data))throw Error('No private planner found. Complete invitation setup first.');return data;}
function current(id,ticket){return auth.currentUser?.uid===id&&uid===id&&epoch===ticket;}
function updateField(key,val){profile[key]=val;status();}
function addField(root,[key,label,kind,help]){
 const wrap=el(kind==='multi'?'fieldset':'div','','field');
 if(kind==='multi'){
  wrap.append(el('legend',label));const options=el('div','','choices');
  for(const [value,title] of OPTIONS[key]){const l=el('label','','choice'),i=el('input');i.type='checkbox';i.checked=profile[key].includes(value);i.onchange=()=>{updateField(key,i.checked?[...profile[key],value]:profile[key].filter(x=>x!==value));};l.append(i,document.createTextNode(title));options.append(l);}
  wrap.append(options);
 }else{
  const l=el('label',label);l.htmlFor='field-'+key;const input=el(kind==='note'?'textarea':'select');input.id='field-'+key;
  if(kind==='note'){input.maxLength=180;input.rows=3;input.value=profile[key];input.placeholder='Optional';}
  else for(const [value,title] of OPTIONS[key]){const o=el('option',title);o.value=value;input.append(o);}
  input.value=profile[key];input.oninput=()=>updateField(key,input.value);wrap.append(l,input);
 }
 if(help)wrap.append(el('small',help));root.append(wrap);
}
function chosenTheme(){return themeChoice??safeTheme(baseline?.preferences?.theme);}
function showTheme(){const theme=chosenTheme();setShellTheme(document,theme);document.documentElement.style.setProperty('--accent',SHELL_THEMES[theme]);}
function themeFields(root){
 const box=el('fieldset','','field setup-theme');box.append(el('legend','Choose your theme'));
 const options=el('div','','setup-theme-grid');
 const samples={slate:['#f4f6f8','#ffffff'],ocean:['#f3f6fc','#ffffff'],indigo:['#f6f5fb','#ffffff'],clay:['#faf7f4','#ffffff'],forest:['#f4f6f1','#ffffff'],midnight:['#101b2c','#1a2536']};
 for(const [key,color] of Object.entries(SHELL_THEMES)){
  const b=el('button','','setup-theme-choice');b.type='button';b.dataset.themeChoice=key;b.setAttribute('aria-pressed',String(key===chosenTheme()));
  const swatch=el('span','','setup-theme-preview');swatch.style.setProperty('--sample-hero',color);swatch.style.setProperty('--sample-page',samples[key][0]);swatch.style.setProperty('--sample-card',samples[key][1]);swatch.setAttribute('aria-hidden','true');
  swatch.append(el('span','','setup-theme-preview-header'),el('span','','setup-theme-preview-card'));
  b.append(swatch,el('span',key[0].toUpperCase()+key.slice(1)));
  b.onclick=()=>{themeChoice=key;showTheme();for(const choice of options.querySelectorAll('button'))choice.setAttribute('aria-pressed',String(choice.dataset.themeChoice===key));status();};
  options.append(b);
 }
 box.append(options,el('small','You can always change your theme in Settings → Appearance.'));root.append(box);
}
function privateFields(root){
 const box=el('details','','private-profile');box.append(el('summary','About you · Optional'));
 box.append(el('p','A private account profile. Skip any question. These details sync to your own planner and are not added to Intelligence memory or your measurement history. You can separately grant Profile & setup access in Intelligence; requested profile details may then be sent to OpenAI.'));
 const metric=profile.units==='metric',p=profile.personal;
 const number=(label,id,value,min,max,step,change,container=box)=>{
  const wrap=el('div','','field'),l=el('label',label),i=el('input');l.htmlFor=id;i.id=id;i.type='number';i.inputMode=step==='1'?'numeric':'decimal';i.min=String(min);i.max=String(max);i.step=step;i.placeholder='Optional';
  i.value=value==null?'':String(value);i.oninput=()=>{change(i.value===''?null:i.valueAsNumber);status();};wrap.append(l,i);container.append(wrap);return i;
 };
 number('Age (years)','personal-age',p.ageYears,18,120,'1',v=>p.ageYears=v);
 if(metric)number('Height (cm)','personal-height',p.heightCm,80,250,'any',v=>p.heightCm=v);
 else{
  const inches=p.heightCm==null?null:Math.round(p.heightCm/2.54*10)/10;
  const group=el('div','','grid two private-height'),title=el('p','Height','field-label');box.append(title,group);
  let ft,inch;
  const change=()=>{const a=ft.value===''?null:ft.valueAsNumber,b=inch.value===''?null:inch.valueAsNumber;p.heightCm=a===null&&b===null?null:((a??0)*12+(b??0))*2.54;};
  ft=number('Feet','personal-height-ft',inches===null?null:Math.floor(inches/12),0,8,'1',change,group);
  inch=number('Inches','personal-height-in',inches===null?null:Math.round((inches%12)*10)/10,0,11.9,'any',change,group);
 }
 number(metric?'Current weight (kg)':'Current weight (lb)','personal-weight',p.weightKg===null?null:Math.round((metric?p.weightKg:p.weightKg/0.45359237)*10)/10,metric?20:44,metric?400:882,'any',v=>p.weightKg=v===null?null:metric?v:v*0.45359237);
 const gender=el('div','','field'),label=el('label','Gender'),select=el('select');label.htmlFor=select.id='personal-gender';for(const [value,title] of GENDERS){const o=el('option',title);o.value=value;select.append(o);}select.value=p.gender;select.onchange=()=>{p.gender=select.value;status();};gender.append(label,select);box.append(gender);
 const note=el('small','You can change or clear these details anytime in Settings → Profile & interests. No date of birth is needed.');
 box.append(note);
 const clear=el('button','Clear personal details','secondary');clear.type='button';clear.onclick=()=>{profile.personal=normalizePrivateProfile();const open=box.open;const parent=box.parentNode;box.remove();if(parent){privateFields(parent);parent.lastElementChild.open=open;}status('Personal details will be cleared when you save.');};box.append(clear);
 root.append(box);
 const units=root.querySelector('#field-units');if(units){units.oninput=()=>{const open=box.open;updateField('units',units.value);box.remove();privateFields(root);root.lastElementChild.open=open;};}
}
function list(root,items){const n=el('ul','','reviewlist');for(const t of items)n.append(el('li',t));root.append(n);}
const quickKey=id=>'basecamp.intelligence.quick-save.v1:'+id;
function readDevice(){try{memoryBefore=deviceStorage().getItem(memoryKey(uid));memoryAvailable=true;quickBefore=deviceStorage().getItem(quickKey(uid));quickAvailable=true;}catch{memoryAvailable=false;memoryBefore=null;quickAvailable=false;quickBefore=null;}}
function check(root,id,label){const l=el('label','','consent'),i=el('input');i.type='checkbox';i.id=id;l.append(i,el('span',label));root.append(l);return i;}
function summary(root){
 const p=scopedProfile(profile),plan=planSetupChanges(baseline,p,localDay());root.append(el('h2','Your app setup'));
 const changes=['Save your selected preferences to your private planner.'];
 if(Object.values(p.personal).some(v=>v!==null&&v!==''))changes.push('Save your optional private profile (sharing with Intelligence requires separate access).');
 else if(baseline.preferences?.basecampPrivateProfile)changes.push('Clear your optional private profile.');
 
 changes.push('Appearance: '+chosenTheme()[0].toUpperCase()+chosenTheme().slice(1)+'.');
 if(p.units)changes.push('Set measurement units to '+(p.units==='us'?'US Customary':'Metric')+'.');
 if(p.sessions)changes.push('Set the weekly workout goal to '+p.sessions+'.');
 if(plan.added.length)changes.push('Add daily habits: '+plan.added.join(', ')+'.');
 list(root,changes);
 root.append(el('h2','Your starting dashboard'));
 const box=el('div','','layout-preview');
 try{
  const recommendation=recommendStarterLayout(baseline,p),fresh=starterLayoutDefault(baseline);
  if(layoutChoice===null)layoutChoice=fresh;
  box.append(el('p',fresh?'Start with cards and shortcuts for your chosen areas. You can customize everything later.':'Your current layout is kept unless you choose to replace its card visibility, order, shortcuts and navigation.'));
  const option=check(box,'applyLayout','Use this recommended layout');option.checked=layoutChoice;option.onchange=()=>{layoutChoice=option.checked;};
  function group(label,values){
   const g=el('div','','layout-preview-group');g.append(el('h3',label));const chips=el('div','','layout-chips');
   for(const value of values)chips.append(el('span',value,'layout-chip'));
   g.append(chips);box.append(g);
  }
  group('Home cards',recommendation.visible.map(id=>id==='pinned'&&recommendation.layout.pinnedLists.includes('groceries')?'Pinned lists (Groceries)':STARTER_CARD_LABELS[id]));
  group('Quick actions',recommendation.actions.map(id=>STARTER_ACTION_LABELS[id]));
  group('Navigation order',recommendation.navigation.map(id=>STARTER_NAV_LABELS[id]));
  if(recommendation.healthMetrics.length){
   const names={steps:'Steps',exerciseMinutes:'Exercise',distanceMiles:'Distance',sleepMinutes:'Sleep',restingHR:'Resting heart rate',hrv:'HRV'};
   group('H&W starting metrics',recommendation.healthMetrics.map(id=>names[id]));
  }
  box.append(el('small','All tabs remain available. Existing logs, lists, workouts, meals and goals are not removed; pinned lists and card styling are preserved.'));
 }catch(e){layoutChoice=false;box.append(el('p','Your current dashboard will be kept. '+(e.message||'The layout recommendation could not be loaded.')));}
 root.append(box);
 readDevice();replaceMemory=false;quickChoice=quickBefore==='true';
 if(memoryAvailable||quickAvailable)root.append(el('h2','Intelligence settings'));
 if(memoryAvailable&&plan.items.length){
  const ai=el('div','','notice');ai.append(el('p','Optional: let Intelligence use your routine preferences. Personal profile details and activity records are not included.'));
  const details=el('details');details.append(el('summary','View preferences to share'));list(details,plan.items.map(i=>i.text));ai.append(details);
  const exists=memoryBefore!==null;
  const i=check(ai,'applyMemory',exists?'Replace my existing Intelligence preferences with these choices on this device.':'Use these preferences with Intelligence on this device.');
  i.onchange=()=>{replaceMemory=i.checked;};root.append(ai);
  if(exists)ai.append(el('p','Your existing preferences will stay as they are unless you select this option.'));
 }
 if(quickAvailable){
  const box=el('div','','action-consent');const toggle=check(box,'quickSaveActions','Auto-save clear, simple requests');
  toggle.checked=quickChoice;toggle.onchange=()=>{quickChoice=toggle.checked;};
  box.append(el('p','One-item tasks and lists, habit check-ins, existing meals and individual workout sets can save when you send an exact request. Generated plans, replacements, batches and AI-interpreted requests still need review. You can change this on this device in Intelligence.'));
  root.append(box);
 }
 root.append(el('p','You can change setup later in Settings → Profile & interests. After saving, the optional walkthrough covers personal automations, Intelligence access, notifications, and appearance and navigation.'));
}
function render(){
 const sequence=steps(),s=sequence[step];$('heading').textContent=s.name;$('description').textContent=s.description;$('stepLabel').textContent='Setup · '+(step+1)+' of '+steps().length;
 $('track').replaceChildren(...sequence.map((x,i)=>el('span','',i<=step?'current':'')));
 $('fields').replaceChildren();$('back').disabled=busy||step===0;$('next').disabled=busy;$('next').textContent=step===steps().length-1?'Save my setup':'Continue';
 if(step===steps().length-1){try{summary($('fields'));}catch(e){$('fields').append(el('p',e.message,'error'));$('next').disabled=true;}}
 else {for(const field of s.fields)addField($('fields'),field);if(s.id==='basics'){themeFields($('fields'));privateFields($('fields'));}}
 $('skip').hidden=busy;show('wizard');
}
function validate(){profile=normalizeProfile(profile);preferenceItems(profile);}
function equal(a,b){return JSON.stringify(a??null)===JSON.stringify(b??null);}
function preventStale(next,p,applyLayout,selectedTheme){
 if(!equal(next.preferences?.basecampPrivateProfile,baseline.preferences?.basecampPrivateProfile)
 ||!equal(next.preferences?.basecampSetup,baseline.preferences?.basecampSetup)
 ||selectedTheme!=null&&!equal(next.preferences?.theme,baseline.preferences?.theme)
 ||p.units&&!equal(next.preferences?.measurements,baseline.preferences?.measurements)
 ||p.sessions&&!equal(next.goals?.weeklyWorkouts,baseline.goals?.weeklyWorkouts)
 ||applyLayout&&Object.values(STARTER_LAYOUT_KEYS).some(k=>!equal(next.alphaStorage?.[k],baseline.alphaStorage?.[k])))throw Error('Your setup or settings changed on another device. Reload before saving.');
}
async function save(){
 if(busy||!uid||!baseline)return;
 let p;try{validate();p=scopedProfile(profile);}catch(e){status(e.message,true);return;}
 const id=uid,ticket=epoch,apply=replaceMemory&&memoryAvailable,priorMemory=memoryBefore,priorQuick=quickBefore,saveQuick=quickAvailable&&(quickChoice!==(quickBefore==='true')),chosenQuick=quickChoice,applyLayout=layoutChoice===true,selectedTheme=themeChoice,today=localDay();busy=true;$('next').disabled=$('back').disabled=true;$('skip').hidden=true;status('Saving private setup…');
 try{
  const plan=demo?(()=>{const data=session.read();if(!data||!current(id,ticket))throw Error('Start a fresh demo before saving.');preventStale(data,p,applyLayout,selectedTheme);const result=applySetupTheme(planSetupChanges(data,p,today,{applyLayout}),selectedTheme);session.save({...data,...result.updates});return result})():await runTransaction(db,async tx=>{
   if(!current(id,ticket))throw Error('Account changed. No setup was intentionally saved.');
   const ref=plannerRef(id),snap=await tx.get(ref),data=dataValue(snap);preventStale(data,p,applyLayout,selectedTheme);
   const result=applySetupTheme(planSetupChanges(data,p,today,{applyLayout}),selectedTheme),fields=[];
   for(const [key,value] of Object.entries(result.updates))fields.push(new FieldPath('data',key),value);
   if(!current(id,ticket))throw Error('Account changed.');
   tx.update(ref,...fields,'updatedAt',serverTimestamp());return result;
  });
  if(!current(id,ticket))return;
  let memoryMessage='';
  if(apply&&plan.items.length){try{
   const key=memoryKey(id);if(deviceStorage().getItem(key)!==priorMemory)throw Error('Memory changed');
   const raw=deviceMemoryValue(plan.items);deviceStorage().setItem(key,raw);if(deviceStorage().getItem(key)!==raw)throw Error('Storage error');
   memoryMessage=' Your reviewed preferences are now enabled for Intelligence on this device.';
  }catch{memoryMessage=' Your account setup was saved, but device memory could not be updated. Open Intelligence to manage it.';}}
  if(saveQuick){try{
   const key=quickKey(id);if(deviceStorage().getItem(key)!==priorQuick)throw Error('Action setting changed');
   if(chosenQuick)deviceStorage().setItem(key,'true');else deviceStorage().removeItem(key);
   if((deviceStorage().getItem(key)==='true')!==chosenQuick)throw Error('Storage error');
   memoryMessage+=chosenQuick?' Auto-save is enabled for clear actions on this device.':' Auto-save is off on this device.';
  }catch{memoryMessage+=' Your auto-save setting could not be changed. Manage it in Intelligence.';}}
  $('result').textContent='Your preferences are saved.'+(plan.layoutApplied?' Your Home, shortcuts and navigation are personalized.':' Your current layout was kept.')+(plan.added.length?' Added '+plan.added.length+' starter habit'+(plan.added.length===1?'':'s')+'.':'')+memoryMessage;
  baseline={...baseline,...plan.updates};themeChoice=null;showTheme();
  if(!demo){try{cacheShellTheme(deviceStorage(),baseline.preferences?.theme||'slate')}catch{}}
  const launch=$('setup-start');launch.replaceChildren(el('h2','Choose your first step'));
  for(const option of setupLaunchOptions(p.focus)){
   const link=el('a','','setup-start-link');link.href=(demo?'./demo-app.html':'./')+'?bc-open='+option.route;
   const copy=el('span');copy.append(el('strong',option.label),el('small',option.detail));link.append(copy,el('span','›','setup-start-arrow'));launch.append(link);
  }
  show('saved');
 }catch(e){if(current(id,ticket)){status(e?.code==='permission-denied'?'Setup access was denied. Use your verified invited account and complete the welcome step.':e?.message||'Could not save. Try again.',true);}}
 finally{if(current(id,ticket)){busy=false;$('next').disabled=$('back').disabled=false;$('skip').hidden=false;}}
}
$('back').onclick=()=>{if(!busy&&step>0){step--;status();render();window.scrollTo(0,0);}};
$('next').onclick=()=>{if(busy)return;if(step===steps().length-1){save();return;}try{validate();step++;status();render();window.scrollTo(0,0);}catch(e){status(e.message,true);}};
$('editAgain').onclick=()=>{step=0;layoutChoice=null;status();render();window.scrollTo(0,0);};
const accountChanged=async u=>{
 const ticket=++epoch;user=u;uid=u?.uid||'';busy=false;baseline=null;profile=emptyProfile();step=0;replaceMemory=false;layoutChoice=null;themeChoice=null;showTheme();show('loading');$('returnWelcome').hidden=true;
 if(!u||u.emailVerified!==true){$('loadingText').textContent='Sign in with your verified invited account from the welcome page first.';$('returnWelcome').hidden=false;return;}
 $('loadingText').textContent='Loading your own planner…';const id=u.uid;
 try{const data=demo?session.read():dataValue(await getDocFromServer(plannerRef(id)));if(!data||!current(id,ticket))return;baseline=data;showTheme();const saved=baseline.preferences?.basecampSetup;if(saved?.version===1)profile=normalizeProfile(saved.choices);const privateSaved=baseline.preferences?.basecampPrivateProfile;if(privateSaved?.version===1)profile.personal=normalizePrivateProfile(privateSaved);$('account').textContent=demo?'Demo account · Local only':'Signed in as '+(u.email||'your account');status();render();}
 catch(e){if(current(id,ticket)){$('loadingText').textContent='Your private planner could not be opened. Verify the account invitation from welcome.';$('returnWelcome').hidden=false;}}
};
if(demo){void accountChanged(auth.currentUser)}else onAuthStateChanged(auth,accountChanged,()=>{$('loadingText').textContent='Could not verify your account.';$('returnWelcome').hidden=false;});

}
