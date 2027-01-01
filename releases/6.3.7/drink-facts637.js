// Snapshots stay with each individual log. Corrections, amount changes and
// deletion can never leave behind a separate meal record or stale daily total.
export function makeDrinkFacts(products,match){
 const keys=['calories','sugar','carbs','protein','fat'];
 const labels=['Calories','Sugar (g)','Carbs (g)','Protein (g)','Fat (g)'];
 const validVolume=ml=>Number.isInteger(ml)&&ml>0&&ml<=10000;
 const byId=id=>products.find(p=>p.id===id);
 const find=(text,type)=>match(products,text,type);
 function copy(src){
  if(!src||!validVolume(src.ml))return null;
  const out={ml:src.ml};
  for(const key of keys){
   if(src[key]==null)continue;
   if(!Number.isFinite(src[key])||src[key]<0||src[key]>(key==='calories'?20000:2000))return null;
   out[key]=src[key];
  }
  if(!keys.some(k=>k in out)||out.sugar>out.carbs)return null;
  if(src.preset&&typeof src.preset==='string')out.preset=src.preset.slice(0,60);
  if(src.estimated)out.estimated=true;
  if(src.edited)out.edited=true;
  if(src.exclude)out.exclude=true;
  return out;
 }
 const estimate=p=>p?copy({...p,preset:p.id,estimated:true}):null;
 function scale(facts,ml){
  if(!validVolume(ml)||!facts)return null;
  // US package sizes are rounded to whole milliliters in the log. Preserve
  // the original ounce ratio when both sizes correspond to whole/half oz.
  const toOz=v=>{
   const oz=Math.round(v/29.5735295625*2)/2;
   return Math.round(oz*29.5735295625)===v?oz:0;
  };
  const a=toOz(ml),b=toOz(facts.ml),factor=a&&b?a/b:ml/facts.ml;
  const row={};
  for(const key of keys)if(Number.isFinite(facts[key])){
   const precision=key==='calories'?1:10;
   row[key]=Math.round(facts[key]*factor*precision)/precision;
  }
  return row;
 }
 function read(r){
  if(!r?.facts||r.facts.exclude||!validVolume(r.ml))return null;
  const f=copy(r.facts);
  if(!f)return null;
  return {...scale(f,r.ml),ml:r.ml,name:r.name,macroSource:f.estimated?'estimated':'user-provided'};
 }
 function text(data){
  if(!data)return '';
  return keys.map((key,i)=>!Number.isFinite(data[key])?'':key==='calories'?data[key]+' kcal':data[key]+' g '+key)
   .filter(Boolean).slice(0,3).join(' · ');
 }
 return {keys,labels,validVolume,byId,find,copy,estimate,scale,read,text};
}
