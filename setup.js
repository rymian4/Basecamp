import {initializeApp} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import {getAuth,onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import {getFirestore,doc,getDocFromServer,runTransaction,FieldPath,serverTimestamp} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';
import {OPTIONS,emptyProfile,normalizeProfile,setupStepIds,scopedProfile,preferenceItems,planSetupChanges,memoryKey,deviceMemoryValue} from './setup-schema.mjs?build=6.0.1p2';
const app=initializeApp({apiKey:"AIzaSyCe4b5NCWGqz6br51aLN2ahKDsAfOkJOc0",authDomain:"basecamp-app-beta.firebaseapp.com",projectId:"basecamp-app-beta",storageBucket:"basecamp-app-beta.firebasestorage.app",messagingSenderId:"252782198398",appId:"1:252782198398:web:06c21a1adad0fc5e00222f"}),auth=getAuth(app),db=getFirestore(app);
const $=id=>document.getElementById(id),el=(tag,text='',cls='')=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;};
const definitions=[
 {id:'basics',name:'Make it yours',description:'Choose the areas you care about. You can skip questions and change these choices later.',fields:[['focus','What do you want to focus on?','multi','We’ll ask only about the areas you choose. The other tabs stay available. Leave all unchecked to explore every area.'],['units','Measurement system','single','Your choice sets weight, distance, volume and temperature units.']]},
 {id:'fitness',name:'Fitness',description:'Tell Basecamp what your training looks like, or leave this blank if you don’t train.',fields:[['location','Where do you train?','single'],['style','Training styles you enjoy','multi'],['equipment','Equipment you use','multi'],['duration','Typical workout length','single'],['sessions','Weekly workout goal','single','If selected, updates the weekly workouts goal.'],['fitnessNote','Training preferences','note','For example: start with mobility, prefer circuit training, or swap certain exercises. No injuries or medical details.']]},
 {id:'nutrition',name:'Nutrition',description:'Configure a meal routine that fits your life. No calorie targets or restrictive plans are required.',fields:[['approach','Eating preference','single'],['meals','Typical meal routine','single'],['planning','What would help?','multi'],['nutritionNote','Food and cooking preferences','note','For example: simple dinners, leftovers for lunch, dislike mushrooms. Do not enter medical or allergy details here.']]},
 {id:'life',name:'Life & routines',description:'Choose how you want to organize your days.',fields:[['life','Organization priorities','multi'],['starters','Add any starter habits','multi','Each selected habit repeats daily starting today. Existing habits are not replaced.'],['routineNote','Routine preferences','note','For example: plan my day in the morning; prefer short, simple checklists.']]},
 {id:'health',name:'Health & Wellness',description:'Choose what you would like to track. You can change this later.',fields:[['wellness','Wellness tracking interests','multi']]},
 {id:'review',name:'Review & finish',description:'Confirm your setup changes and decide whether to use these preferences with Intelligence on this device.',fields:[]}
];
const steps=()=>setupStepIds(profile).map(id=>definitions.find(step=>step.id===id));
let user=null,uid='',epoch=0,baseline=null,profile=emptyProfile(),step=0,busy=false,memoryBefore=null,memoryAvailable=false,replaceMemory=false;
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
function list(root,items){const n=el('ul','','reviewlist');for(const t of items)n.append(el('li',t));root.append(n);}
function readDevice(){try{memoryBefore=localStorage.getItem(memoryKey(uid));memoryAvailable=true;}catch{memoryAvailable=false;memoryBefore=null;}}
function check(root,id,label){const l=el('label','','consent'),i=el('input');i.type='checkbox';i.id=id;l.append(i,el('span',label));root.append(l);return i;}
function summary(root){
 const p=scopedProfile(profile),plan=planSetupChanges(baseline,p,localDay());root.append(el('h2','Your app setup'));
 const changes=['Save your selected preferences to your private planner.'];
 if(p.focus.length)changes.push('Prioritize selected navigation tabs.');
 if(p.units)changes.push('Set measurement units to '+(p.units==='us'?'US Customary':'Metric')+'.');
 if(p.sessions)changes.push('Set the weekly workout goal to '+p.sessions+'.');
 if(plan.added.length)changes.push('Add daily habits: '+plan.added.join(', ')+'.');
 list(root,changes);
 root.append(el('h2','Intelligence preferences'));
 if(plan.items.length)list(root,plan.items.map(i=>i.category[0].toUpperCase()+i.category.slice(1)+': '+i.text));
 else root.append(el('p','No Intelligence preferences selected.'));
 root.append(el('p','Your saved setup syncs with your account. Sharing with Intelligence is optional and still requires the app’s existing sharing controls. This setup does not grant access to your activity, health, or kitchen records.'));
 readDevice();replaceMemory=false;
 if(memoryAvailable&&plan.items.length){const exists=memoryBefore!==null;const i=check(root,'applyMemory',exists?'Replace existing saved Intelligence preferences on this device with the reviewed preferences above.':'Use the reviewed preferences with Intelligence on this device when relevant.');i.onchange=()=>{replaceMemory=i.checked;};if(exists)root.append(el('p','Your current device memory stays unchanged unless you explicitly choose to replace it. You can also edit it manually in Intelligence.'));}
 else if(!memoryAvailable)root.append(el('p','Device storage is unavailable. Your account setup will still save, but Intelligence memory cannot be set here.'));
 root.append(el('p','You can revisit this page on another device to apply your saved setup preferences to that device. External integrations and automated programs are not enabled by this setup.','notice'));
}
function render(){
 const sequence=steps(),s=sequence[step];$('heading').textContent=s.name;$('description').textContent=s.description;$('stepLabel').textContent='Setup · '+(step+1)+' of '+steps().length;
 $('track').replaceChildren(...sequence.map((x,i)=>el('span','',i<=step?'current':'')));
 $('fields').replaceChildren();$('back').disabled=busy||step===0;$('next').disabled=busy;$('next').textContent=step===steps().length-1?'Save my setup':'Continue';
 if(step===steps().length-1){try{summary($('fields'));}catch(e){$('fields').append(el('p',e.message,'error'));$('next').disabled=true;}}
 else for(const field of s.fields)addField($('fields'),field);
 $('skip').hidden=busy;show('wizard');
}
function validate(){profile=normalizeProfile(profile);preferenceItems(profile);}
function equal(a,b){return JSON.stringify(a??null)===JSON.stringify(b??null);}
function preventStale(next,p){
 if(!equal(next.preferences?.basecampSetup,baseline.preferences?.basecampSetup)
 ||p.units&&!equal(next.preferences?.measurements,baseline.preferences?.measurements)
 ||p.sessions&&!equal(next.goals?.weeklyWorkouts,baseline.goals?.weeklyWorkouts)
 ||p.focus.length&&!equal(next.alphaStorage?.['basecamp-v6-nav-order'],baseline.alphaStorage?.['basecamp-v6-nav-order']))throw Error('Your setup or settings changed on another device. Reload before saving.');
}
async function save(){
 if(busy||!uid||!baseline)return;
 let p;try{validate();p=scopedProfile(profile);}catch(e){status(e.message,true);return;}
 const id=uid,ticket=epoch,apply=replaceMemory&&memoryAvailable,priorMemory=memoryBefore,today=localDay();busy=true;$('next').disabled=$('back').disabled=true;$('skip').hidden=true;status('Saving private setup…');
 try{
  const plan=await runTransaction(db,async tx=>{
   if(!current(id,ticket))throw Error('Account changed. No setup was intentionally saved.');
   const ref=plannerRef(id),snap=await tx.get(ref),data=dataValue(snap);preventStale(data,p);
   const result=planSetupChanges(data,p,today),fields=[];
   for(const [key,value] of Object.entries(result.updates))fields.push(new FieldPath('data',key),value);
   if(!current(id,ticket))throw Error('Account changed.');
   tx.update(ref,...fields,'updatedAt',serverTimestamp());return result;
  });
  if(!current(id,ticket))return;
  let memoryMessage=' Intelligence memory was not changed.';
  if(apply&&plan.items.length){try{
   const key=memoryKey(id);if(localStorage.getItem(key)!==priorMemory)throw Error('Memory changed');
   const raw=deviceMemoryValue(plan.items);localStorage.setItem(key,raw);if(localStorage.getItem(key)!==raw)throw Error('Storage error');
   memoryMessage=' Your reviewed preferences are now enabled for Intelligence on this device.';
  }catch{memoryMessage=' Your account setup was saved, but device memory could not be updated. Open Intelligence to manage it.';}}
  $('result').textContent='Your private setup was saved.'+(plan.added.length?' Added '+plan.added.length+' starter habit'+(plan.added.length===1?'':'s')+'.':'')+memoryMessage;
  baseline={...baseline,...plan.updates};show('saved');
 }catch(e){if(current(id,ticket)){status(e?.code==='permission-denied'?'Setup access was denied. Use your invited Google account and complete the welcome step.':e?.message||'Could not save. Try again.',true);}}
 finally{if(current(id,ticket)){busy=false;$('next').disabled=$('back').disabled=false;$('skip').hidden=false;}}
}
$('back').onclick=()=>{if(!busy&&step>0){step--;status();render();window.scrollTo(0,0);}};
$('next').onclick=()=>{if(busy)return;if(step===steps().length-1){save();return;}try{validate();step++;status();render();window.scrollTo(0,0);}catch(e){status(e.message,true);}};
$('editAgain').onclick=()=>{step=0;status();render();window.scrollTo(0,0);};
onAuthStateChanged(auth,async u=>{
 const ticket=++epoch;user=u;uid=u?.uid||'';busy=false;baseline=null;profile=emptyProfile();step=0;replaceMemory=false;show('loading');$('returnWelcome').hidden=true;
 if(!u){$('loadingText').textContent='Sign in with your invited Google account from the welcome page first.';$('returnWelcome').hidden=false;return;}
 $('loadingText').textContent='Loading your own planner…';const id=u.uid;
 try{const snap=await getDocFromServer(plannerRef(id));if(!current(id,ticket))return;baseline=dataValue(snap);const saved=baseline.preferences?.basecampSetup;if(saved?.version===1)profile=normalizeProfile(saved.choices);$('account').textContent='Signed in as '+(u.email||'your Google account');status();render();}
 catch(e){if(current(id,ticket)){$('loadingText').textContent='Your private planner could not be opened. Verify the account invitation from welcome.';$('returnWelcome').hidden=false;}}
},()=>{$('loadingText').textContent='Could not verify your account.';$('returnWelcome').hidden=false;});
