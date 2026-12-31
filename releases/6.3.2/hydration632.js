import {bcDrinkParser} from './drinks-parser.js';

// Installed in the same isolated document as the meal log and the Home quick actions.
export function installHydration(editor){
 function once(target,next){
  if(editor.split(target).length!==2)throw Error('Drink tracker integration changed at '+target);
  editor=editor.replace(target,()=>next);
 }
 function createDrinks(){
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
   const sums=total(day),target=goal(),number=amount(sums.all)+(target?' of '+amount(target):'');
   return '<div class="bc-fluids'+(small?' compact':'')+'"><div class="bc-fluids-row">'+homeGlyph('drop')+'<div><strong>Fluids</strong> <b>'+esc(number)+'</b>'+
    (!small&&!sums.all?'<small>Water, soda, coffee and more</small>':!small?'<small>'+esc(amount(sums.water))+' plain water · '+esc(amount(sums.other))+' other</small>':'')+'</div><button type="button" class="home-link" aria-haspopup="dialog" data-date="'+day+'" onclick="bcDrinks.open(this.dataset.date)">+ Drink</button></div>'+meter(sums.all)+'</div>';
  }
  function write(entry,id){
   if(!valid(entry))throw Error('Check the name, amount and date of the drink.');
   state.preferences??={};
   const data=state.preferences.drinksById??={};
   data[id||demoUUID()]={date:entry.date,name:entry.name,type:entry.type,ml:entry.ml,at:entry.at||Date.now()};
  }
  function quick(text,ctx){
   if(ctx.kind!=='drink'&&ctx.kind!=='home')return null;
   const today=localDate(),list=bcDrinkParser(text,ctx.date||today,today,unit(),ctx.kind==='home');
   if(!list&&ctx.kind==='drink')throw Error('Include a drink and size, like “12 oz soda”.');
   return list?.map(item=>({label:'Log '+item.name,group:'Drinks',detail:amount(item.ml)+' · '+mealDateText(item.date),apply(){write(item)}}));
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
   if(!panel.open){panel.showModal();by('close').focus({preventScroll:true})}
  }
  function commit(){save(true);window.renderPlanner();draw()}
  function draw(id=''){
   activeId=id;
   const all=entries(),list=all.filter(r=>r.date===day),item=list.find(r=>r.id===id),sums=total(day,all);
   const dateNow=localDate(),target=goal();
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
   const dateLabel=day===dateNow?'Today':mealDateText(day);
   panel.innerHTML='<header><h2 id="bc-drink-title">'+(item?'Edit drink':'Drinks')+'</h2><button type="button" id="bc-drink-close">Done</button></header>'+
    '<div class="bc-drink-scroll"><div class="bc-drink-date"><strong>'+esc(dateLabel)+'</strong><input type="date" id="bc-drink-day" min="1900-01-01" max="'+dateNow+'" aria-label="Drink date" value="'+day+'"></div>'+
    '<div class="bc-drink-stats"><span>All fluids<b>'+esc(amount(sums.all))+'</b></span><span>Plain water<b>'+esc(amount(sums.water))+'</b></span><span>Other drinks<b>'+esc(amount(sums.other))+'</b></span></div>'+meter(sums.all)+
    (!item?'<button type="button" id="bc-drink-quick">Describe a drink <span aria-hidden="true">›</span></button>':'')+
    '<form id="bc-drink-form"><div class="bc-drink-pair"><label>Drink<select id="bc-drink-kind">'+options+'</select></label><label>Name <small>(optional)</small><input id="bc-drink-name" maxlength="64" placeholder="Water" autocomplete="off"></label></div>'+
    '<div class="bc-drink-pair size"><label>Amount<input id="bc-drink-amount" type="text" inputmode="decimal" required autocomplete="off"></label><label>Unit<select id="bc-drink-unit"><option value="oz">US fl oz</option><option value="ml">mL</option></select></label></div>'+
    '<div id="bc-drink-sizes"></div><div role="status" id="bc-drink-error"></div><div class="bc-drink-buttons">'+(item?'<button type="button" id="bc-drink-cancel">Cancel</button>':'')+
    '<button type="submit" id="bc-drink-log">'+(item?'Save changes':'Log drink')+'</button></div></form>'+
    '<small>Tracks volume only. Log nutrition separately if you want to include calories or macros.</small>'+
    (!item&&recent.length?'<h3>Recent drinks</h3><div class="bc-drink-recent">'+recent.map((r,i)=>'<button type="button" data-recent="'+i+'">'+esc(r.name)+' · '+esc(amount(r.ml))+'</button>').join('')+'</div>':'')+
    '<h3>'+esc(dateLabel)+(list.length?' · '+list.length:'')+'</h3>'+
    (list.length?list.map(r=>'<div class="bc-drink-entry"><button type="button" data-edit="'+r.id+'"><span>'+esc(r.name)+(r.name!==kinds[r.type]?'<small>'+esc(kinds[r.type])+'</small>':'')+'</span><b>'+esc(amount(r.ml))+'</b></button><button type="button" data-delete="'+r.id+'" aria-label="Remove '+esc(r.name)+'">Remove</button></div>').join(''):'<small>No drinks logged yet.</small>')+
    '<details><summary>Daily fluid goal'+(target?' · '+esc(amount(target)):' · Optional')+'</summary><form id="bc-drink-goal-form"><label>All drinks combined ('+label(unit())+')<input id="bc-drink-goal" inputmode="decimal" value="'+(target?qty(target,unit()):'')+'" placeholder="No goal"></label><div class="bc-drink-buttons"><button type="submit">Save goal</button>'+(target?'<button type="button" id="bc-drink-reset">Clear goal</button>':'')+'</div><small role="status" id="bc-drink-goal-error"></small></form></details>'+
    '<details><summary>Last seven days</summary>'+Array.from({length:7},(_,i)=>{
     const date=mealShift(day,-i),t=total(date,all);
     return '<button class="bc-drink-past" data-past="'+date+'" type="button"><span>'+esc(mealDateText(date))+'</span><span>'+esc(amount(t.all))+'<small>'+esc(amount(t.water))+' water</small></span></button>';
    }).join('')+'</details></div>';
   by('close').onclick=()=>panel.close();
   by('day').onchange=e=>{
    const value=e.target.value;
    if(!validDay(value)){e.target.value=day;return}
    if(activeId)return;
    day=value;draw();
   };
   if(by('quick'))by('quick').onclick=()=>{panel.close();window.bcDrinkQuick(day)};
   if(by('cancel'))by('cancel').onclick=()=>draw();
   const field=by('amount'),kind=by('kind'),name=by('name'),unitField=by('unit');
   unitField.value=units;
   function setAmount(ml){
    initialMl=ml;field.value=ml?(qty(ml,units)||+(ml/ounce).toFixed(2)):'';
    highlight();
   }
   function highlight(){
    for(const button of by('sizes').children)button.setAttribute('aria-pressed',String(button.dataset.size===field.value));
   }
   function sizes(){
    by('sizes').innerHTML=(units==='oz'?[8,12,16,20,24]:[200,250,330,500,750]).map(n=>'<button type="button" data-size="'+n+'">'+n+'</button>').join('');
    field.placeholder=units==='oz'?'16':'500';
    for(const b of by('sizes').children)b.onclick=()=>{initialMl=0;field.value=b.dataset.size;highlight()};
    highlight();
   }
   field.oninput=()=>{initialMl=0;highlight()};
   unitField.onchange=()=>{
    const old=initialMl||mlOf(field.value,units);
    units=unitField.value;sizes();setAmount(old>0&&Number.isFinite(old)?old:0);
   };
   kind.onchange=()=>{name.placeholder=kinds[kind.value]};
   function fill(r){kind.value=r.type;kind.onchange();name.value=r.name===kinds[r.type]?'':r.name;setAmount(r.ml)}
   sizes();if(item)fill(item);
   by('form').onsubmit=e=>{
    e.preventDefault();
    const ml=initialMl||mlOf(field.value,units),date=by('day').value;
    if(!/^(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(field.value.trim())||!Number.isInteger(ml)||ml<1||ml>10000){by('error').textContent='Enter a volume from 1 to 10,000 mL ('+amount(10000,'oz')+' maximum).';return}
    if(!validDay(date)){by('error').textContent='Choose today or a past date.';return}
    if(activeId&&JSON.stringify(store()[activeId])!==snapshot){by('error').textContent='This drink changed. Cancel and reopen it to edit.';return}
    write({type:kind.value,name:name.value.trim()||kinds[kind.value],ml,date,at:item?.at},activeId);
    day=date;commit();
   };
   for(const button of panel.querySelectorAll('[data-recent]'))button.onclick=()=>{fill(recent[button.dataset.recent]);by('log').focus()};
   for(const b of panel.querySelectorAll('[data-edit]'))b.onclick=()=>draw(b.dataset.edit);
   for(const b of panel.querySelectorAll('[data-delete]')){
    const key=b.dataset.delete,old=JSON.stringify(store()[key]);
    b.onclick=()=>{
     if(!b.hasAttribute('data-confirm')){b.setAttribute('data-confirm','');b.textContent='Confirm';return}
     if(JSON.stringify(store()[key])!==old){draw();return}
     delete state.preferences.drinksById[key];commit();
    };
   }
   for(const b of panel.querySelectorAll('[data-past]'))b.onclick=()=>{day=b.dataset.past;draw()};
   function setGoal(ml){state.preferences??={};state.preferences.fluidGoalMl=ml;commit()}
   by('goal-form').onsubmit=e=>{
    e.preventDefault();
    const raw=by('goal').value.trim(),ml=target&&raw===String(qty(target,unit()))?target:mlOf(raw,unit());
    if(!/^(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(raw)||!Number.isInteger(ml)||ml<1||ml>30000){by('goal-error').textContent='Enter a positive daily amount up to '+amount(30000)+'.';return}
    setGoal(ml);
   };
   if(by('reset'))by('reset').onclick=()=>setGoal(0);
  }
  return {open,summary,quick,total};
 }
 once('function renderMenu(){',bcDrinkParser.toString()+'\nconst bcDrinks=('+createDrinks.toString()+')();\nfunction renderMenu(){');
 once('const paths={spark:', 'const paths={drop:\'<path d="M12 2C9 7 5 10 5 14a7 7 0 1 0 14 0c0-4-4-7-7-12ZM8.5 14a3.5 3.5 0 0 0 3.5 3.5"/>\',spark:');
 once("+'<div class=\"b5315-meal-toolbar\"><strong>'", "+bcDrinks.summary(selectedMealDate)+'<div class=\"b5315-meal-toolbar\"><strong>'");
 once("+check+'<div class=\"a81-head\"><h3>Health metrics", "+check+bcDrinks.summary(today)+'<div class=\"a81-head\"><h3>Health metrics");
 once("const homeActionCatalog={","const homeActionCatalog={\n 'add-drink':{label:'Add drink',icon:'drop',run:()=>bcDrinks.open(localDate())},");
 once("'a:quick-add':['Overview'", "'a:add-drink':['Nutrition','Log water, soda or another drink'],\n  'a:quick-add':['Overview'");
 once("+a71UndoMarkup(today)+'<div class=\"a71-home-plan\">'", "+a71UndoMarkup(today)+bcDrinks.summary(today,true)+'<div class=\"a71-home-plan\">'");
 once("if(ctx.kind!=='home')return groups[ctx.kind]?.parse(text,ctx);","const beverages=ctx.kind==='home'?bcDrinks.quick(text,ctx):null;if(beverages)return beverages;\n  if(ctx.kind!=='home')return groups[ctx.kind]?.parse(text,ctx);");
 once("if(!text)throw Error('Type a quick update first.');","if(!text)throw Error('Type a quick update first.');\n  if(ctx.kind==='drink')return bcDrinks.quick(text,ctx);");
 once("const names={home:'Quick Add',life:","const names={home:'Quick Add',drink:'Log drinks',life:");
 once("home:['I had two eggs for breakfast,", "drink:['16 oz water','12 oz Diet Coke','500 ml of sparkling water','8 oz coffee and 12 oz water'],\n  home:['I had two eggs for breakfast,");
 once('ctx=context;\n  const ideas=',"ctx=context;ai.hidden=ctx.kind==='drink';\n  const ideas=");
 once('const capture=bcCaptureUI(send);',"const capture=bcCaptureUI(send);\n window.bcDrinkQuick=date=>capture.open({kind:'drink',date});");
 once('a6411RenderPrefs();renderWorkouts();renderWorkoutHistory();','a6411RenderPrefs();renderWorkouts();renderWorkoutHistory();renderMenu();');
 once('Volume, temperature and length preferences are saved for future features.','Volume units apply to your drink log and fluid goal.');
 const styles=`
.bc-fluids{margin:10px 0 14px;padding:8px 12px;border:1px solid var(--border);border-radius:14px;background:var(--surface);font-size:13px;color:var(--ink)}
.bc-fluids.compact{margin:6px 0 2px;padding:3px 0;border:0;border-top:1px solid var(--border);border-radius:0;background:none}
.bc-fluids-row,.bc-drink-entry,.bc-drink-buttons,#bc-drinks header,.bc-drink-date{display:flex;align-items:center;gap:8px}
.bc-fluids-row>div{min-width:0;flex:auto}
.bc-fluids-row>svg{color:var(--accent-text);flex:none}
.bc-fluids-row b{font-weight:600;color:var(--accent-text);margin-left:3px}
.bc-fluids-row small,#bc-drinks small{display:block;font-size:12px;line-height:1.4;font-weight:450;color:var(--muted);margin-top:2px}
#planner-content .bc-fluids-row button{flex:none;min-height:44px;font-weight:650;padding:4px;font-size:14px}
.bc-water-track{height:5px;border-radius:5px;background:var(--subtle-surface);overflow:hidden;margin:7px 0 2px}
.bc-water-track i{display:block;height:100%;background:var(--accent);border-radius:inherit}
#bc-drinks{width:min(100%,480px);max-width:100%;max-height:min(94vh,94dvh);margin:auto auto 0;inset:auto 0 0;box-sizing:border-box;padding:0;border:0;background:var(--surface);color:var(--ink);border-radius:22px 22px 0 0;overflow:hidden}
#bc-drinks[open]{display:flex;flex-direction:column}
#bc-drinks::backdrop{background:rgba(14,24,33,.38)}
#bc-drinks *{box-sizing:border-box}
#bc-drinks header{position:static;border-bottom:1px solid var(--border);padding:5px 16px;justify-content:space-between;background:var(--surface)}
#bc-drinks h2,#bc-drinks h3{color:var(--ink);margin:0;font-size:18px;line-height:1.3;letter-spacing:-.02em}
#bc-drinks h3{font-size:15px;margin:17px 0 5px}
#bc-drinks .bc-drink-scroll{min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:8px 16px calc(24px + env(safe-area-inset-bottom));font-size:14px}
#bc-drinks button,#bc-drinks input,#bc-drinks select{font:inherit;min-height:44px;min-width:0;height:auto;max-width:100%;padding:7px 9px;border-radius:11px;border:1px solid var(--border);background:var(--surface);color:var(--ink);margin:0;box-shadow:none}
#bc-drinks button{font-size:14px;font-weight:600;color:var(--accent-text);border:0;cursor:pointer;line-height:1.35;overflow-wrap:anywhere}
#bc-drinks button:active{background:var(--accent-soft)}
#bc-drinks input,#bc-drinks select{width:100%;font-size:16px;font-weight:450}
#bc-drinks .bc-drink-date{justify-content:space-between}
#bc-drinks input[type=date]{width:156px;appearance:none;text-align:center}
#bc-drinks .bc-drink-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));font-size:12px;color:var(--muted);margin:12px 0 8px;gap:5px}
#bc-drinks .bc-drink-stats b{display:block;font-size:16px;color:var(--ink);line-height:1.6;letter-spacing:-.02em}
#bc-drinks .bc-drink-stats span:first-child b{color:var(--accent-text)}
#bc-drinks #bc-drink-quick{display:flex;justify-content:space-between;align-items:center;background:var(--subtle-surface);width:100%;padding:6px 12px;margin:10px 0}
#bc-drinks #bc-drink-quick span{font-size:21px}
#bc-drinks form{display:grid;gap:9px;margin:10px 0}
#bc-drinks label{font-size:13px;font-weight:600;color:var(--ink);display:block;min-width:0}
#bc-drinks label small{display:inline}
#bc-drinks label input,#bc-drinks label select{display:block;margin-top:4px}
#bc-drinks .bc-drink-pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
#bc-drinks .bc-drink-pair.size{grid-template-columns:minmax(0,1fr) 104px}
#bc-drink-sizes{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:5px}
#bc-drinks #bc-drink-sizes button,#bc-drinks .bc-drink-recent button{background:var(--subtle-surface);padding:5px 7px}
#bc-drinks #bc-drink-sizes button[aria-pressed=true]{box-shadow:inset 0 0 0 1.5px var(--accent);background:var(--accent-soft)}
#bc-drinks #bc-drink-log{background:var(--accent);color:var(--on-accent,#fff);flex:1;min-height:46px}
#bc-drinks [role=status]:empty{display:none}
#bc-drinks .bc-drink-recent{display:flex;gap:6px;overflow-x:auto}
#bc-drinks .bc-drink-recent button{flex:none;max-width:85%;font-size:13px}
#bc-drinks .bc-drink-entry,#bc-drinks details{border-top:1px solid var(--border)}
#bc-drinks .bc-drink-entry [data-edit],#bc-drinks .bc-drink-past{display:flex;flex:auto;align-items:center;justify-content:space-between;gap:8px;text-align:left;padding-left:0}
#bc-drinks .bc-drink-entry b{white-space:nowrap;color:var(--ink);font-size:13px}
#bc-drinks .bc-drink-entry [data-delete]{color:var(--muted);font-size:13px;flex:none}
#bc-drinks .bc-drink-entry [data-confirm]{color:var(--ink);background:var(--subtle-surface)}
#bc-drinks .bc-drink-past{width:100%}
#bc-drinks .bc-drink-past span+span{text-align:right}
#bc-drinks details:first-of-type{margin-top:12px}
#bc-drinks summary{font-weight:600;line-height:1.4;cursor:pointer;padding:13px 0}
#bc-capture #bc-cap-ai[hidden]{display:none}
@media(max-width:360px){#bc-drinks .bc-drink-scroll{padding-inline:12px}.bc-fluids{padding:6px 8px}.bc-fluids-row{gap:5px}.bc-fluids-row small{font-size:11px}}
`;
 once('</head>','<style>'+styles+'</style></head>');
 return editor;
}
