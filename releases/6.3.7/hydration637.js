import {bcDrinkParser,matchDrinkPreset} from './drinks-parser637.js';
import {drinkPresets} from './drink-presets637.js';
import {makeDrinkFacts} from './drink-facts637.js';
import {drinkEditorMarkup,drinkFactsMarkup,mountDrinkFacts} from './drink-editor637.js';

// Installed in the same isolated document as the meal log and the Home quick actions.
export function installHydration(editor){
 function once(target,next){
  if(editor.split(target).length!==2)throw Error('Drink tracker integration changed at '+target);
  editor=editor.replace(target,()=>next);
 }
 function createDrinks(){
  const products=drinkPresets(),F=makeDrinkFacts(products,matchDrinkPreset);
  function nutritionByDate(planner=state,only){
   const days=new Map();
   for(const [key,entry] of Object.entries(planner?.preferences?.drinksById||{})){
    if(!entry?.facts||(only&&entry.date!==only)||!/^[a-zA-Z0-9_-]{1,64}$/.test(key)||!valid(entry))continue;
    const row=F.read(entry);
    if(!row)continue;
    if(!days.has(entry.date))days.set(entry.date,[]);
    days.get(entry.date).push(row);
   }
   return days;
  }
  function nutrition(date,planner=state){
   return nutritionByDate(planner,date).get(date)||[];
  }
  function nutrients(list,short=false){
   const rows=list.filter(r=>r.type!=='water'&&r.type!=='sparkling');
   const counted=rows.map(F.read).filter(Boolean),known=counted.filter(r=>Number.isFinite(r.sugar));
   if(!known.length)return '';
   const sugar=mealNumber(known.reduce((n,r)=>n+r.sugar,0));
   const estimated=known.some(r=>r.macroSource==='estimated');
   const total=(estimated?'≈ ':'')+sugar+' g'+(known.length<rows.length?' known':'');
   return short?'Drink sugar · '+total:'Sugar from drinks · '+total;
  }
  function detail(row){
   const facts=F.read(row);
   if(!facts)return row.type==='water'||row.type==='sparkling'?'':'Volume only';
   return (facts.macroSource==='estimated'?'≈ ':'')+F.text(facts);
  }
  const kinds={water:'Water',sparkling:'Sparkling water',soda:'Soda',coffee:'Coffee',tea:'Tea',sports:'Sports drink',juice:'Juice',milk:'Milk',alcohol:'Alcohol',other:'Other'};
  const ounce=29.5735295625;
  const unit=()=>a6414Systems().volume==='metric'?'ml':'oz';
  const label=u=>u==='oz'?'fl oz':'mL';
  const qty=(ml,u)=>u==='oz'?+(ml/ounce).toFixed(1):ml;
  const mlOf=(text,u)=>Math.round(Number(String(text).trim().replace(',','.'))*(u==='oz'?ounce:1));
  function amount(ml,u=unit()){return (ml&&qty(ml,u)===0?'<0.1':qty(ml,u))+' '+label(u)}
  const prefs=()=>state.preferences||{};
  const store=()=>prefs().drinksById||{};
  const validDay=date=>mealValidDate(date)&&date<=localDate();
  const valid=r=>r&&Object.hasOwn(kinds,r.type)&&typeof r.name==='string'&&r.name.trim()&&r.name.length<=64&&Number.isInteger(r.ml)&&r.ml>0&&r.ml<=10000&&validDay(r.date);
  function entries(){
   return Object.entries(store()).filter(([id,r])=>/^[a-zA-Z0-9_-]{1,64}$/.test(id)&&valid(r))
    .map(([id,v])=>({...v,id})).sort((a,b)=>b.at-a.at);
  }
  function goal(){const ml=prefs().fluidGoalMl;return Number.isInteger(ml)&&ml>0&&ml<=30000?ml:0}
  function total(day,list=entries()){
   let all=0,water=0;
   for(const item of list)if(item.date===day){all+=item.ml;if(item.type==='water')water+=item.ml}
   return {all,water,other:all-water};
  }
  function meter(all){
   const target=goal();
   return target?'<div class="bc-water-track" aria-hidden="true"><i style="width:'+Math.min(100,100*all/target)+'%"></i></div>':'';
  }
  function summary(day,small=false){
   if(!validDay(day))return '';
   const rows=entries().filter(r=>r.date===day),sugar=small?'':nutrients(rows,true);
   const sums=total(day,rows),target=goal(),number=amount(sums.all)+(target?' of '+amount(target):'');
   return '<div class="bc-fluids'+(small?' compact':'')+'"><div class="bc-fluids-row">'+homeGlyph('drop')+'<div><strong>Fluids</strong> <b>'+esc(number)+'</b>'+
    (!small&&sums.other?'<small>'+esc(amount(sums.water))+' plain water · '+esc(amount(sums.other))+' other</small>':'')+(sugar?'<small class="bc-drink-sugar">'+esc(sugar)+'</small>':'')+'</div><button type="button" class="home-link" aria-haspopup="dialog" data-date="'+day+'" onclick="bcDrinks.open(this.dataset.date)">+ Drink</button></div>'+meter(sums.all)+'</div>';
  }
  function write(entry,id){
   if(!valid(entry))throw Error('Check the name, amount and date of the drink.');
   state.preferences??={};
   const data=state.preferences.drinksById??={};
   const facts=F.copy(entry.facts);
   if(entry.facts&&!facts)throw Error('Check your drink nutrition.');
   data[id||demoUUID()]={date:entry.date,name:entry.name,type:entry.type,ml:entry.ml,at:entry.at||Date.now(),...(facts?{facts}:{})};
  }
  function quick(text,ctx){
   if(ctx.kind!=='drink'&&ctx.kind!=='home')return null;
   const today=localDate(),list=bcDrinkParser(text,ctx.date||today,today,unit(),ctx.kind==='home');
   if(!list&&ctx.kind==='drink')throw Error('Include a drink and size, like “12 oz soda”.');
   return list?.map(item=>{
    const p=F.find(item.name,item.type),facts=F.estimate(p);
    const row={...item,...(facts?{facts}:{})};
    return {label:'Log '+row.name,group:'Drinks',detail:[amount(row.ml),mealDateText(row.date),detail(row)].filter(Boolean).join(' · '),apply(){write(row)}};
   });
  }
  const by=id=>document.getElementById('bc-drink-'+id);
  let panel=null,day='',activeId='',snapshot='',units='',initialMl=0;
  function open(date){
   if(!panel){
    panel=document.createElement('dialog');panel.id='bc-drinks';panel.setAttribute('aria-labelledby','bc-drink-title');
    document.body.appendChild(panel);
    panel.addEventListener('close',()=>{if(!panel.open){panel.replaceChildren();activeId='';snapshot=''}});
   }
   day=validDay(date)?date:localDate();units=unit();
   draw();
   if(!panel.open){panel.showModal();by('title').focus({preventScroll:true})}
  }
  function commit(){save(true);window.renderPlanner();draw()}
  function draw(id='',draft=null){
   activeId=id;
   const all=entries(),list=all.filter(r=>r.date===day),item=list.find(r=>r.id===id),sums=total(day,all);
   const dateNow=localDate(),target=goal(),sugar=nutrients(list);
   if(id&&!item){draw();return}
   snapshot=item?JSON.stringify(store()[id]):'';
   const options=Object.entries(kinds).map(([key,name])=>'<option value="'+key+'">'+name+'</option>').join('');
   const recent=[],unique=new Set();
   for(const r of all){
    const key=r.type+'/'+r.ml+'/'+r.name.toLowerCase();
    if(unique.has(key))continue;
    unique.add(key);recent.push(r);
    if(recent.length===4)break;
   }
   const shortDate=v=>(v===dateNow?'Today · ':'')+mealDateText(v,{month:'short',day:'numeric',...(v.slice(0,4)===dateNow.slice(0,4)?{}:{year:'numeric'})});
   panel.innerHTML='<header><h2 tabindex="-1" autofocus id="bc-drink-title">'+(item?'Edit drink':'Drinks')+'</h2>'+
    '<label class="bc-drink-date"><span>'+esc(shortDate(day))+'</span><input type="date" id="bc-drink-day" min="1900-01-01" max="'+dateNow+'" aria-label="Drink date" value="'+day+'"></label>'+
    '<button type="button" id="bc-drink-close">'+(item?'Cancel':'Done')+'</button></header>'+
    '<div class="bc-drink-scroll">'+
    (!item?'<div class="bc-drink-stats"><span>Total fluids<b>'+esc(amount(sums.all))+'</b></span><span>Plain water<b>'+esc(amount(sums.water))+'</b></span><span>Other drinks<b>'+esc(amount(sums.other))+'</b></span></div>'+meter(sums.all):'')+
    (!item&&sugar?'<small class="bc-drink-sugar">'+esc(sugar)+'</small>':'')+
    (!item?'<div class="bc-drink-tools"><button type="button" id="bc-drink-quick">'+homeGlyph('spark')+'Describe a drink</button><button type="button" aria-expanded="false" aria-controls="bc-drink-custom" id="bc-drink-expand">+ Name</button></div>':'')+
    '<form id="bc-drink-form"><div class="bc-drink-pair"><div><label for="bc-drink-kind">Drink</label><div class="bc-drink-pick"><select id="bc-drink-kind">'+options+'</select></div></div>'+
    '<div><label for="bc-drink-amount">Amount</label><div class="bc-drink-size"><input id="bc-drink-amount" type="text" inputmode="decimal" required autocomplete="off" placeholder="0"><div class="bc-drink-pick"><select aria-label="Volume unit" id="bc-drink-unit"><option value="oz">fl oz</option><option value="ml">mL</option></select></div></div></div></div>'+
    drinkEditorMarkup(F)+'<div id="bc-drink-custom" hidden><input id="bc-drink-name" aria-label="Drink name (optional)" maxlength="64" placeholder="Drink name (optional)" autocomplete="off"></div>'+
    '<div id="bc-drink-sizes" role="group"></div>'+drinkFactsMarkup(F)+'<div role="status" id="bc-drink-error"></div><div class="bc-drink-buttons">'+
    '<button type="submit" id="bc-drink-log">'+(item?'Save changes':'Log drink')+'</button></div></form>'+
    (!item&&recent.length?'<h3>Recent drinks</h3><div class="bc-drink-recent">'+recent.map((r,i)=>'<button type="button" data-recent="'+i+'">'+esc(r.name)+' · '+esc(amount(r.ml))+'</button>').join('')+'</div>':'')+
    (!item&&list.length?'<h3>Drink log <small>· '+list.length+'</small></h3>'+list.map(r=>'<div class="bc-drink-entry"><button type="button" data-edit="'+r.id+'" aria-label="Edit '+esc(r.name)+', '+esc(amount(r.ml))+'"><span>'+esc(r.name)+(detail(r)?'<small>'+esc(detail(r))+'</small>':'')+'</span><b>'+esc(amount(r.ml))+'</b></button><button type="button" data-delete="'+r.id+'" aria-label="Remove '+esc(r.name)+'">Remove</button></div>').join(''):'')+
    (item?'':'<details><summary>Daily fluid goal<span>'+(target?esc(amount(target)):'Set goal')+'</span></summary><form id="bc-drink-goal-form"><label>All drinks combined ('+label(unit())+')<input id="bc-drink-goal" inputmode="decimal" value="'+(target?qty(target,unit()):'')+'" placeholder="No goal"></label><div class="bc-drink-buttons"><button type="submit">Save goal</button>'+(target?'<button type="button" id="bc-drink-reset">Clear goal</button>':'')+'</div><small role="status" id="bc-drink-goal-error"></small></form></details>'+
    '<details><summary>Last seven days</summary>'+Array.from({length:7},(_,i)=>{
     const date=mealShift(day,-i),t=total(date,all);
     return '<button class="bc-drink-past" data-past="'+date+'" type="button"><span>'+esc(mealDateText(date))+'</span><span>'+esc(amount(t.all))+'<small>'+esc(amount(t.water))+' water</small></span></button>';
    }).join('')+'</details>')+'</div>';
   by('close').onclick=()=>item?draw():panel.close();
   function changeDay(date){
    const draft={name:name.value,type:kind.value,raw:field.value,ml:initialMl,visible:!by('custom').hidden,...editor.draft()};
    day=date;draw('',draft);
   }
   by('day').onchange=e=>{
    const value=e.target.value;
    if(!validDay(value)){e.target.value=day;return}
    by('day').previousElementSibling.textContent=shortDate(value);
    if(activeId)return;
    changeDay(value);
   };
   if(by('quick'))by('quick').onclick=()=>{panel.close();window.bcDrinkQuick(day)};

   const field=by('amount'),kind=by('kind'),name=by('name'),unitField=by('unit');
   unitField.value=units;
   function setAmount(ml){
    initialMl=ml;field.value=ml?(qty(ml,units)||+(ml/ounce).toFixed(2)):'';
    highlight();
   }
   function showName(show){
    by('custom').hidden=!show;
    const toggle=by('expand');
    if(toggle){
     toggle.hidden=!['water','sparkling'].includes(kind.value)||!!name.value.trim();
     toggle.textContent=show?'Hide name':'+ Name';
     toggle.setAttribute('aria-expanded',String(show));
    }
   }
   if(by('expand'))by('expand').onclick=()=>{
    showName(by('custom').hidden);
    if(!by('custom').hidden)name.focus();
   };
   const volume=()=>initialMl||mlOf(field.value,units);
   const editor=mountDrinkFacts({F,products,by,amount:ml=>amount(ml,units),kinds,showName,highlight,volume,setAmount});
   function highlight(){
    const raw=field.value.trim(),ml=initialMl||mlOf(raw,units);
    by('log').disabled=!raw;
    if(!item)by('log').textContent='Log '+(editor.label()!==kinds[kind.value]?editor.label():kind.value==='other'?'drink':kinds[kind.value].toLowerCase())+(ml>0&&ml<=10000?' · '+amount(ml,units):'');
    by('error').textContent='';editor.refresh();

    for(const button of by('sizes').children)button.setAttribute('aria-pressed',String(button.dataset.size===field.value));
   }
   function sizes(){
    by('sizes').innerHTML=(units==='oz'?[8,12,16,20,24]:[200,250,330,500,750]).map(n=>'<button type="button" data-size="'+n+'">'+n+'</button>').join('');
    by('sizes').setAttribute('aria-label','Amounts in '+label(units));
    for(const b of by('sizes').children)b.onclick=()=>{editor.manual();initialMl=0;field.value=b.dataset.size;highlight()};
    highlight();
   }
   field.oninput=()=>{editor.manual();initialMl=0;highlight()};
   unitField.onchange=()=>{
    const old=initialMl||mlOf(field.value,units);
    units=unitField.value;sizes();setAmount(old>0&&Number.isFinite(old)?old:0);
   };
   function fill(r){
    kind.value=r.type;initialMl=r.ml;editor.restore(r);setAmount(r.ml);
   }
   sizes();
   if(item)fill(item);
   else if(draft){
    kind.value=draft.type;field.value=draft.raw;initialMl=draft.ml;
    editor.restore(draft,draft);showName(draft.visible);highlight();
   }else showName(false);
   by('form').onsubmit=e=>{
    e.preventDefault();
    const ml=initialMl||mlOf(field.value,units),date=by('day').value;
    if(!/^(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(field.value.trim())||!Number.isInteger(ml)||ml<1||ml>10000){by('error').textContent='Enter a volume from 1 to 10,000 mL ('+amount(10000,'oz')+' maximum).';return}
    if(!validDay(date)){by('error').textContent='Choose today or a past date.';return}
    if(activeId&&JSON.stringify(store()[activeId])!==snapshot){by('error').textContent='This drink changed. Cancel and reopen it to edit.';return}
    try{
     write({type:kind.value,name:editor.label(),ml,date,at:item?.at,facts:editor.facts()},activeId);
    }catch(error){by('error').textContent=error.message;return}
    day=date;commit();
   };
   for(const button of panel.querySelectorAll('[data-recent]'))button.onclick=()=>{fill(recent[button.dataset.recent]);by('log').scrollIntoView({block:'nearest'})};
   for(const b of panel.querySelectorAll('[data-edit]'))b.onclick=()=>draw(b.dataset.edit);
   for(const b of panel.querySelectorAll('[data-delete]')){
    const key=b.dataset.delete,old=JSON.stringify(store()[key]);
    b.onclick=()=>{
     if(!b.hasAttribute('data-confirm')){b.setAttribute('data-confirm','');b.textContent='Confirm';return}
     if(JSON.stringify(store()[key])!==old){draw();return}
     delete state.preferences.drinksById[key];commit();
    };
   }
   for(const b of panel.querySelectorAll('[data-past]'))b.onclick=()=>changeDay(b.dataset.past);
   function setGoal(ml){state.preferences??={};state.preferences.fluidGoalMl=ml;save(true);window.renderPlanner();changeDay(day)}
   if(item)return;
   by('goal-form').onsubmit=e=>{
    e.preventDefault();
    const raw=by('goal').value.trim(),ml=target&&raw===String(qty(target,unit()))?target:mlOf(raw,unit());
    if(!/^(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(raw)||!Number.isInteger(ml)||ml<1||ml>30000){by('goal-error').textContent='Enter a positive daily amount up to '+amount(30000)+'.';return}
    setGoal(ml);
   };
   if(by('reset'))by('reset').onclick=()=>setGoal(0);
  }
  return {open,summary,quick,total,nutrition,nutritionByDate};
 }
 const helpers=[bcDrinkParser,matchDrinkPreset,drinkPresets,makeDrinkFacts,drinkEditorMarkup,drinkFactsMarkup,mountDrinkFacts].map(fn=>fn.toString()).join('\n');
 once("const clauses=ctx.kind==='home'?value.split(", "const clauses=ctx.kind==='home'?value.replace(/\\bDr\\.\\s+(?=Pepper\\b)/gi,'Dr ').replace(/\\bO\\.\\s*J\\.(?=\\s+(?:and|today|yesterday|then|also|with|at|\\d))/gi,'OJ').split(");
 once('function renderMenu(){',helpers+'\nconst bcDrinks=('+createDrinks.toString()+')();\nfunction renderMenu(){');
 once('const paths={spark:', 'const paths={drop:\'<path d="M12 2C9 7 5 10 5 14a7 7 0 1 0 14 0c0-4-4-7-7-12ZM8.5 14a3.5 3.5 0 0 0 3.5 3.5"/>\',spark:');
 // Share the nutrition surface when totals are shown. Fluids also work with
 // totals hidden or on dates without meal entries.
 once("+plan+'</section>';\n}\nlet b5315MealFilter", "+plan+bcDrinks.summary(selectedMealDate)+'</section>';\n}\nlet b5315MealFilter");
 once("+'<div class=\"b5315-meal-toolbar\"><strong>'", "+(!entries.length||v6ModulePref('nutrition').hidden.includes('totals')?bcDrinks.summary(selectedMealDate):'')+'<div class=\"b5315-meal-toolbar\"><strong>'");
 once("+check+'<div class=\"a81-head\"><h3>Health metrics", "+check+bcDrinks.summary(today)+'<div class=\"a81-head\"><h3>Health metrics");
 once("const homeActionCatalog={","const homeActionCatalog={\n 'add-drink':{label:'Add drink',icon:'drop',run:()=>bcDrinks.open(localDate())},");
 once("'a:quick-add':['Overview'", "'a:add-drink':['Nutrition','Log water, soda or another drink'],\n  'a:quick-add':['Overview'");
 once("+a71UndoMarkup(today)+'<div class=\"a71-home-plan\">'", "+a71UndoMarkup(today)+bcDrinks.summary(today,true)+'<div class=\"a71-home-plan\">'");
 once("if(ctx.kind!=='home')return groups[ctx.kind]?.parse(text,ctx);","const beverages=ctx.kind==='home'?bcDrinks.quick(text,ctx):null;if(beverages)return beverages;\n  if(ctx.kind!=='home')return groups[ctx.kind]?.parse(text,ctx);");
 once("if(!text)throw Error('Type a quick update first.');","if(!text)throw Error('Type a quick update first.');\n  if(ctx.kind==='drink')return bcDrinks.quick(text,ctx);");
 once("const names={home:'Quick Add',life:","const names={home:'Quick Add',drink:'Log drinks',life:");
 once("home:['I had two eggs for breakfast,", "drink:['16 oz water','12 oz Diet Coke','8 oz orange juice','12 oz Coke Zero and 8 oz water'],\n  home:['I had two eggs for breakfast,");
 once('ctx=context;\n  const ideas=',"ctx=context;ai.hidden=ctx.kind==='drink';\n  const ideas=");
 once('const capture=bcCaptureUI(send);',"const capture=bcCaptureUI(send);\n window.bcDrinkQuick=date=>capture.open({kind:'drink',date});");
 once('a6411RenderPrefs();renderWorkouts();renderWorkoutHistory();','a6411RenderPrefs();renderWorkouts();renderWorkoutHistory();renderMenu();');
 once('Volume, temperature and length preferences are saved for future features.','Volume units apply to your drink log and fluid goal.');
 const styles=`
.bc-fluids{margin:10px 0 12px;padding:4px 11px;border:1px solid var(--border);border-radius:14px;background:var(--surface);font-size:14px;color:var(--ink)}
.bc-fluids.compact,#planner-content #dayeditor .b5315-summary .bc-fluids{margin:10px 0 -5px;padding:5px 0 0;border:none;border-top:1px solid var(--border);border-radius:0;background:none}
.bc-fluids.compact{margin:5px 0 0;font-size:13px}
.bc-fluids-row,.bc-drink-entry,.bc-drink-buttons,#bc-drinks header,.bc-drink-tools{display:flex;align-items:center;gap:8px}
.bc-fluids-row>div{min-width:0;flex:1}
.bc-fluids-row>svg{color:var(--accent-text);flex:none}
.bc-fluids-row b{font-weight:550;color:var(--muted);margin-left:4px;font-variant-numeric:tabular-nums}
#planner-content .bc-fluids-row div small,#bc-drinks small{display:block;font-size:12px;line-height:1.4;font-weight:450;color:var(--muted);margin-top:2px}
#planner-content .bc-fluids-row button{flex:none;min-height:44px;font-weight:650;padding:4px;font-size:14px}
.bc-water-track{height:4px;border-radius:4px;background:var(--subtle-surface);overflow:hidden;margin:4px 0 6px}
.bc-water-track i{display:block;height:100%;background:var(--accent);border-radius:inherit}
#bc-drinks{width:min(100%,480px);max-width:100%;max-height:93vh;max-height:93dvh;margin:auto auto 0;inset:auto 0 0;box-sizing:border-box;padding:0;border:0;background:var(--surface);color:var(--ink);border-radius:22px 22px 0 0;overflow:hidden}
#bc-drinks[open]{display:flex;flex-direction:column}
#bc-drinks::backdrop{background:rgba(14,24,33,.4)}
#bc-drinks *{box-sizing:border-box;min-width:0;scroll-margin-block:12px}
#bc-drinks [hidden],#bc-capture #bc-cap-ai[hidden]{display:none!important}
#bc-drinks header{position:static;flex:none;padding:9px 16px 6px;gap:10px;justify-content:space-between;background:var(--surface);border:none}
#bc-drinks h2,#bc-drinks h3{color:var(--ink);margin:0;font-size:19px;line-height:1.25;letter-spacing:-.025em}
#bc-drinks #bc-drink-title:focus{outline:none}
#bc-drinks h3{font-size:14px;margin:15px 0 7px}
#bc-drinks h3 small{display:inline;font-size:14px}
#bc-drinks .bc-drink-scroll{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:0 16px calc(12px + env(safe-area-inset-bottom));font-size:14px}
#bc-drinks button,#bc-drinks input,#bc-drinks select{font:inherit;min-height:44px;min-width:0;height:auto;max-width:100%;padding:7px 9px;border-radius:11px;border:1px solid var(--border);background:var(--surface);color:var(--ink);margin:0;box-shadow:none}
#bc-drinks button{font-size:14px;font-weight:600;color:var(--accent-text);border:0;cursor:pointer;line-height:1.35;overflow-wrap:anywhere;min-width:44px}
#bc-drinks button:active{background:var(--accent-soft)}
#bc-drinks input,#bc-drinks select{width:100%;height:46px;font-size:16px;font-weight:450;line-height:normal;-webkit-appearance:none;appearance:none}
#bc-drinks select{padding-right:24px;white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
#bc-drinks #bc-drink-close{margin-left:auto;font-size:15px;padding:6px 1px;flex:none}
#bc-drinks .bc-drink-date,#bc-drinks .bc-drink-pick{position:relative}
#bc-drinks .bc-drink-date{display:flex;align-items:center;min-height:44px;padding:4px 16px 4px 0;color:var(--muted);font-weight:500;font-size:13px;cursor:pointer}
#bc-drinks .bc-drink-date:focus-within{outline:2px solid var(--accent);outline-offset:-2px;border-radius:6px}
#bc-drinks .bc-drink-date input[type=date]{position:absolute;inset:0;width:100%;height:100%;opacity:0;padding:0;cursor:pointer}
#bc-drinks .bc-drink-date input::-webkit-calendar-picker-indicator{position:absolute;inset:0;width:100%;height:100%;padding:0;margin:0;cursor:pointer}
#bc-drinks .bc-drink-pick::after,#bc-drinks .bc-drink-date::after,#bc-drinks summary::after{content:"";width:6px;height:6px;border-bottom:1.7px solid var(--muted);border-right:1.7px solid var(--muted);pointer-events:none;transform:rotate(45deg);position:absolute;top:calc(50% - 5px);right:11px}
#bc-drinks .bc-drink-date::after{right:2px}
#bc-drinks .bc-drink-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));align-items:start;font-size:12px;color:var(--muted);margin:0 0 4px;padding:12px 0;background:var(--subtle-surface);border-radius:14px}
#bc-drinks .bc-drink-stats span{text-align:center;line-height:1.4;padding:0 3px}
#bc-drinks .bc-drink-stats span+span{border-left:1px solid var(--border)}
#bc-drinks .bc-drink-stats b{display:block;font-size:clamp(14px,4vw,17px);font-variant-numeric:tabular-nums;color:var(--ink);line-height:1.5;letter-spacing:-.02em}
#bc-drinks .bc-drink-stats span:first-child b{color:var(--accent-text)}
#bc-drinks .bc-drink-tools{justify-content:space-between;margin-bottom:4px}
#bc-drinks .bc-drink-tools button{display:flex;gap:6px;align-items:center;padding:4px 1px}
#bc-drinks #bc-drink-expand{font-size:13px;font-weight:550;color:var(--muted)}
#bc-drinks form{display:grid;grid-template-columns:minmax(0,1fr);gap:10px;margin:0 0 8px}
#bc-drinks label{font-size:13px;font-weight:600;color:var(--ink);display:block}
#bc-drinks .bc-drink-pair{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.05fr);gap:10px;align-items:end}
#bc-drinks .bc-drink-pair>div{display:grid;grid-template-rows:auto 46px;gap:5px}
#bc-drinks .bc-drink-size{display:grid;grid-template-columns:minmax(0,1fr) 68px;align-items:center;border:1px solid var(--border);border-radius:11px}
#bc-drinks .bc-drink-size input,#bc-drinks .bc-drink-size select{height:44px;border:0;background:transparent}
#bc-drinks .bc-drink-size input{padding-right:3px}
#bc-drinks .bc-drink-size select{font-size:16px;color:var(--muted);padding-left:7px}
#bc-drinks .bc-drink-size .bc-drink-pick:before{content:"";position:absolute;left:0;top:10px;bottom:10px;width:1px;background:var(--border);pointer-events:none}
#bc-drinks .bc-drink-size .bc-drink-pick:after{right:9px}
#bc-drink-sizes{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px}
#bc-drinks #bc-drink-sizes button,#bc-drinks .bc-drink-recent button{background:var(--subtle-surface);padding:5px 6px}
#bc-drinks #bc-drink-sizes button[aria-pressed=true]{box-shadow:inset 0 0 0 1.5px var(--accent);background:var(--accent-soft)}
#bc-drinks #bc-drink-log{background:var(--accent);color:var(--on-accent,#fff);flex:1;min-height:46px;font-size:15px}
#bc-drinks #bc-drink-log:disabled{opacity:.6}
#bc-drinks [role=status]:empty{display:none}
#bc-drinks .bc-drink-note{text-align:center;margin-bottom:12px}
#bc-drinks .bc-drink-recent{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
#bc-drinks .bc-drink-recent button{max-width:100%;font-size:13px;padding:6px 7px}
#bc-drinks .bc-drink-recent button:last-child:nth-child(odd){grid-column:1/-1}
#bc-drinks .bc-drink-entry,#bc-drinks details{border-top:1px solid var(--border)}
#bc-drinks .bc-drink-entry [data-edit],#bc-drinks .bc-drink-past{display:flex;flex:auto;align-items:center;justify-content:space-between;gap:8px;text-align:left;padding-left:0}
#bc-drinks .bc-drink-entry b{white-space:nowrap;color:var(--ink);font-size:13px}
#bc-drinks .bc-drink-entry [data-delete]{color:var(--muted);font-size:13px;flex:none}
#bc-drinks .bc-drink-entry [data-confirm]{color:var(--ink);background:var(--subtle-surface)}
#bc-drinks .bc-drink-past{width:100%}
#bc-drinks .bc-drink-past span+span{text-align:right}
#bc-drinks summary{position:relative;display:flex;align-items:center;justify-content:space-between;gap:5px;list-style:none;cursor:pointer;min-height:48px;font-weight:600;line-height:1.4;padding:9px 24px 9px 0}
#bc-drinks summary::after{transform:rotate(-45deg);top:calc(50% - 4px);right:6px}
#bc-drinks details[open] summary::after{transform:rotate(45deg)}
#bc-drinks summary::-webkit-details-marker{display:none}
#bc-drinks summary span{font-size:13px;font-weight:500;color:var(--accent-text)}
#bc-drinks #bc-drink-goal{margin-top:5px}
@media(max-height:480px){
 #bc-drinks header{padding-block:2px}
 #bc-drinks:has(#bc-drink-form:focus-within) :is(.bc-drink-stats,.bc-water-track,.bc-drink-note){display:none}
 #bc-drinks .bc-drink-tools{margin:0}
 #bc-drinks #bc-drink-form{gap:7px}
}
@media(max-width:360px){#bc-drinks .bc-drink-scroll{padding-inline:12px}#bc-drinks header{padding-inline:12px;gap:7px}#bc-drinks h2{font-size:17px}.bc-fluids{padding:4px 8px}.bc-fluids-row{gap:5px}#planner-content .bc-fluids-row div small{font-size:11px}}
#bc-drinks #bc-drink-options{display:grid;gap:8px}
#bc-drink-style{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:3px;background:var(--subtle-surface);border-radius:12px;padding:3px}
#bc-drinks #bc-drink-style button{background:transparent;color:var(--muted);border:1px solid transparent;border-radius:10px;font-size:14px;min-height:42px;padding:6px 2px}
#bc-drinks #bc-drink-style button[aria-pressed=true]{background:var(--surface);color:var(--accent-text);border-color:var(--border);box-shadow:0 1px 3px #1b314512}
#bc-drinks #bc-drink-facts{border:1px solid var(--border);border-radius:13px;overflow:hidden;background:var(--surface)}
#bc-drinks #bc-drink-preview{display:flex;text-align:left;justify-content:space-between;align-items:center;width:100%;padding:9px 11px;gap:7px;background:var(--subtle-surface);border-radius:0;line-height:1.4}
#bc-drinks #bc-drink-preview>span:first-child{color:var(--muted);font-weight:550;font-size:12px}
#bc-drinks #bc-drink-preview strong:not(:empty){display:block;color:var(--ink);margin-top:2px;font-size:14px;line-height:1.35;letter-spacing:-.01em;font-variant-numeric:tabular-nums}
#bc-drinks #bc-drink-preview strong:empty{display:none}
#bc-drinks #bc-drink-edit{flex:none;font-size:13px}
#bc-drinks #bc-drink-fields{padding:2px 10px 9px}
#bc-drinks .bc-drink-check{display:flex;align-items:center;gap:8px;min-height:44px;cursor:pointer;font-size:14px}
#bc-drinks #bc-drink-volume{appearance:auto;-webkit-appearance:checkbox;accent-color:var(--accent);width:19px;height:19px;min-height:0;flex:none;padding:0;margin:0}
#bc-drink-macros{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:8px;margin:10px 0 5px}
#bc-drinks #bc-drink-macros label{grid-column:span 2;font-size:13px;line-height:1.45}
#bc-drink-macros label:nth-last-child(-n+2){grid-column:span 3!important}
#bc-drinks #bc-drink-macros input{display:block;padding-inline:8px;margin-top:3px;height:44px}
#bc-drinks .bc-drink-label-tools{display:flex;align-items:center;justify-content:space-between;gap:5px}
#bc-drinks #bc-drink-reset-label{padding:3px 4px;min-height:44px;font-size:13px}
#bc-drink-error:not(:empty){font-weight:600;font-size:13px;color:var(--ink)}
#bc-drinks .bc-drink-sugar{margin:6px 0 2px;font-size:13px;text-align:center}
#bc-drinks .bc-drink-entry [data-edit] span{overflow-wrap:anywhere}
#bc-drinks .bc-drink-entry [data-edit] small{font-size:12px}
#bc-drinks #bc-drink-preview:focus-visible{outline-offset:-3px}
@media(max-width:360px){#bc-drinks #bc-drink-preview strong:not(:empty){font-size:13px}#bc-drinks #bc-drink-style button{font-size:13px}#bc-drinks #bc-drink-macros label{font-size:12px}}
@media(max-height:480px){#bc-drinks:has(#bc-drink-form:focus-within) .bc-drink-sugar{display:none}}

`;
 once('</head>','<style>'+styles+'</style></head>');
 return editor;
}
