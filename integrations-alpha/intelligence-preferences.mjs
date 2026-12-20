// Device-only choices. Never persist a session ID, account token, prompt,
// record, result, prior-read hint, or a live permission grant.
const modules=['life','fitness','nutrition','wellness','profile','goals','fitnessLibrary','nutritionLibrary','customLists','habits','checkins','groceries','calendar'];
const writable=modules.filter(x=>x!=='wellness'),analyzable=['life','fitness','nutrition','wellness'];
const fields=['version','read','write','analysis','workflows'];
const validList=(value,allowed)=>Array.isArray(value)&&value.length<=allowed.length&&new Set(value).size===value.length&&value.every(k=>allowed.includes(k));
export function validateChoices(value){
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!fields.includes(k)&&!['contextPlanning','conversation'].includes(k))||fields.some(k=>!Object.hasOwn(value,k))||value.version!==1||typeof value.workflows!=='boolean'||!validList(value.read,modules)||!validList(value.write,writable)||!validList(value.analysis,analyzable)||[...value.write,...value.analysis].some(k=>!value.read.includes(k))||Object.hasOwn(value,'conversation')&&typeof value.conversation!=='boolean'||Object.hasOwn(value,'contextPlanning')&&(typeof value.contextPlanning!=='boolean'||value.contextPlanning&&!['fitness','nutrition'].some(k=>value.write.includes(k)&&value.analysis.includes(k))))return null;
 return {version:1,read:[...value.read],write:[...value.write],analysis:[...value.analysis],workflows:value.workflows,...(Object.hasOwn(value,'conversation')?{conversation:value.conversation}:{}),...(Object.hasOwn(value,'contextPlanning')?{contextPlanning:value.contextPlanning}:{})}
}
export async function choiceKey(uid,cryptoImpl=globalThis.crypto){
 if(typeof uid!=='string'||uid.length<1||uid.length>128||!cryptoImpl?.subtle)return null;
 try{
  const digest=await cryptoImpl.subtle.digest('SHA-256',new TextEncoder().encode('Basecamp Intelligence preferences v1:'+uid));
  return 'basecamp.intelligence.choices.v1.'+Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
 }catch{return null}
}
export function loadChoices(storage,key){
 if(!key)return null;
 try{const raw=storage.getItem(key);return typeof raw==='string'&&raw.length<=3000?validateChoices(JSON.parse(raw)):null}catch{return null}
}
export function saveChoices(storage,key,value){
 if(!key)return false;
 const choices=validateChoices(value);if(!choices)return false;
 try{storage.setItem(key,JSON.stringify(choices));return true}catch{return false}
}
export function forgetChoices(storage,key){
 if(!key)return false;
 try{storage.removeItem(key);return true}catch{return false}
}

// Presets are only UI selections. The unchanged server validates literal
// category arrays and consent for every new session.
export function presetChoices(preset){
 const common={version:1,workflows:false,contextPlanning:false,conversation:false};
 if(preset==='full')return {...common,read:[...modules],write:[...writable],analysis:[...analyzable],workflows:true,contextPlanning:true,conversation:true};
 if(preset==='read')return {...common,read:[...modules],write:[],analysis:[]};
 if(preset==='clear')return {...common,read:[],write:[],analysis:[]};
 return null;
}
export function selectedPreset(value){
 const choice=validateChoices(value);if(!choice)return null;
 for(const key of ['full','read','clear']){
  const p=presetChoices(key);
  if(['read','write','analysis'].every(k=>choice[k].length===p[k].length&&p[k].every(x=>choice[k].includes(x)))&&['workflows','contextPlanning','conversation'].every(k=>(choice[k]===true)===p[k]))return key;
 }
 return null;
}
