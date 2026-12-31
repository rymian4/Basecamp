// Presentation only. Keep every source id, date, favorite and edit action intact.
function collections(){
 const norm=s=>String(s??'').trim().toLowerCase().replace(/[’‘]/g,"'").replace(/\s+/g,' ');
 function mealKey(r,type){
  const notes=norm(r.notes).replace(/\bremaining (?=\d)/g,'');
  // A brand may already be in the preparation notes. Only drop a leading
  // product code when the notes confirm it and all nutrition fields match.
  const name=norm(r.name).replace(/^([a-z]+\d+)\s+(?=\S+\s+\S+)/,(full,code)=>notes.split(/\W+/).includes(code)?'':full);
  return JSON.stringify([name,norm(type),r.calories,r.protein,r.carbs,r.fat,notes,r.recipe,r.servings,r.portion,r.quantity,r.unit,r.macroSource]);
 }
 function unique(rows){
  const seen=new Set();
  return rows.filter(x=>{
   if(!['saved','recent'].includes(x.source))return true;
   const key=mealKey(x.rec,x.type);
   if(seen.has(key))return false;
   seen.add(key);return true;
  });
 }
 const title=s=>String(s||'').trim().replace(/^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\s+(?:[–—-]\s*)?(?=\S)/i,'');
 const key=s=>norm(s).replace(/[-–—]+/g,' ').replace(/\s+/g,' ');
 function group(rows,identify){
  const groups=new Map();
  for(const row of rows){
   const k=identify(row);
   if(!groups.has(k))groups.set(k,[]);
   groups.get(k).push(row);
  }
  return [...groups.values()];
 }
 function fold(root,meals,chooser=false){
  for(const host of meals?root.querySelectorAll('.meal-library-group'):[root]){
   const cards=Array.from(host.querySelectorAll(meals?'.meal-library-row':chooser?'.a643-workout-choice':'.fl-card'));
   const sets=group(cards,card=>key(card.querySelector(meals?'[data-library-edit] strong':chooser?'strong':'h3')?.textContent||cards.indexOf(card)));
   for(const [first,...others] of sets){
    if(!others.length)continue;
    const box=document.createElement('details');
    box.className='bc-versions';
    box.innerHTML='<summary>'+others.length+' more saved '+(others.length===1?'version':'versions')+'</summary>';
    first.after(box);box.append(...others);
   }
   if(meals&&cards.length&&host.querySelector('h3 small'))host.querySelector('h3 small').textContent=sets.length;
  }
 }
 const byName={meal:true,workout:true};
 function grouped(root,kind,rows){
  const meal=kind==='meal';
  let bar=document.getElementById('bc-view-'+kind);
  if(!bar){
   bar=document.createElement('div');bar.id='bc-view-'+kind;bar.className='bc-views';
   bar.innerHTML='<button type="button">By '+kind+'</button><button type="button">By date</button>';
   root.before(bar);
   Array.from(bar.children).forEach((b,i)=>b.onclick=()=>{
    byName[kind]=i===0;
    if(meal)renderMealHistory();else a644ResetHistory();
   });
  }
  Array.from(bar.children).forEach((b,i)=>b.setAttribute('aria-pressed',String(byName[kind]===(i===0))));
  if(!byName[kind]||!rows.length)return false;
  const list=meal?rows.flatMap(({date,matches})=>matches.map(m=>({
    date,name:m.name,id:mealKey(m,''),detail:[m.mealType,m.status==='eaten'?'Logged':m.status==='skipped'?'Skipped':'Planned',mealMacroText(m)].filter(Boolean).join(' · ')
  }))):rows.map(r=>{
   const name=title(r.log.title||r.log.activity||r.log.day||a644Status(r));
   return {date:r.date,name,original:r.log.title,id:JSON.stringify([key(name),['rest','activity'].includes(r.status)?r.status:'training']),detail:[a644Status(r),r.total?r.done+'/'+r.total+' checked':'',].filter(Boolean).join(' · ')};
  });
  const sets=group(list,r=>r.id);
  if(!meal){
   document.getElementById('history-count').textContent=rows.length+' '+(rows.length===1?'record':'records');
   document.getElementById('a644-history-more').hidden=true;
  }
  const dateLabel=d=>mealDateText(d,{month:'short',day:'numeric',year:'numeric'});
  const line=r=>'<button type="button" data-bc-date="'+esc(r.date)+'"><strong>'+esc(dateLabel(r.date))+'</strong><small>'+esc([r.original,r.detail].filter(Boolean).join(' · '))+'</small></button>';
  root.innerHTML='<div class="bc-collections">'+sets.map(items=>{
   const r=items[0],label='<span><strong>'+esc(r.name)+'</strong><small>'+esc(dateLabel(r.date)+' · '+r.detail)+'</small></span>';
   return items.length===1?'<button type="button" data-bc-date="'+esc(r.date)+'">'+label+'<b aria-hidden="true">›</b></button>':
    '<details><summary>'+label+'<b>'+items.length+' entries</b></summary>'+items.map(line).join('')+'</details>';
  }).join('')+'</div>';
  root.querySelectorAll('[data-bc-date]').forEach(b=>b.onclick=()=>meal?selectMealDate(b.dataset.bcDate):a644OpenHistory(b.dataset.bcDate));
  return true;
 }
 return {mealKey,unique,fold,grouped};
}

export function organize(editor){
 function replace(a,b){
  if(editor.split(a).length!==2)throw Error('Unexpected collection source '+a);
  editor=editor.replace(a,()=>b);
 }
 const hook='function renderMealLibrary(){';
 replace(hook,'const bcCollections=('+collections.toString()+')();\n'+hook);
 replace("key=norm(rec.name)+'|'+norm(type);if(seen.has(key))continue;seen.add(key);","key=bcCollections.mealKey(rec,type);if(seen.has(key)||!matches(rec,type))continue;seen.add(key);");
 replace('return [...saved,...extra,...recent];','return bcCollections.unique([...saved,...extra,...recent]);');
 replace("root.querySelectorAll('[data-library-edit]').forEach","bcCollections.fold(root,true);root.querySelectorAll('[data-library-edit]').forEach");
 replace("\n}\nfunction flOpen(id=null,current=false,duplicate=false){","\n bcCollections.fold(root,false);\n}\nfunction flOpen(id=null,current=false,duplicate=false){");
 replace("\n}\nfunction a643WorkoutStep(id){","\n bcCollections.fold(a643W('results'),false,true);\n}\nfunction a643WorkoutStep(id){");
 const meals="root.innerHTML=[...groups].map(([month,rows])=>'<section class=\"b53186-history-month";
 replace(meals,"if(bcCollections.grouped(root,'meal',[...groups.values()].flat()))return;"+meals);
 const workouts="shown=rows.slice(0,a644HistoryLimit);";
 replace(workouts,workouts+"if(bcCollections.grouped(root,'workout',rows))return;");
 replace('</head>',`<style>
.bc-views{display:flex;gap:4px;margin:10px 0}
.bc-views button,.bc-versions summary{font-size:13px;padding:9px 12px;cursor:pointer}
.bc-views button[aria-pressed=true]{background:var(--text,#243447);color:var(--bg,#fff)}
.bc-versions summary{color:var(--muted)}
.bc-collections{display:grid;gap:0;width:100%;min-width:0;grid-template-columns:minmax(0,1fr)}
.bc-collections>details,.bc-collections>button{border-bottom:1px solid var(--border)!important}
.bc-collections button,.bc-collections summary{box-sizing:border-box;display:flex;align-items:center;justify-content:space-between;gap:10px;text-align:left;width:100%;background:none;color:inherit;border:0;box-shadow:none;border-radius:0;padding:13px 4px;cursor:pointer;white-space:normal}
.bc-collections summary::-webkit-details-marker{display:none}
.bc-collections strong,.bc-collections small{display:block;overflow-wrap:anywhere}
.bc-collections strong{font-size:15px}
.bc-collections small{font-size:12px;color:var(--muted);font-weight:400;margin-top:4px;line-height:1.4}
.bc-collections b{font-size:12px;white-space:nowrap}
.bc-collections summary b:after{content:' ⌄'}
.bc-collections details[open] summary b:after{content:' ⌃'}
.bc-collections details button{display:block;padding:10px 16px;border-left:2px solid var(--border)}
</style></head>`);
 return editor;
}
