// Extra controls are mounted inside the existing drink sheet. Only the
// current serving's snapshot is submitted, never a reference to live data.
export function drinkEditorMarkup(F){
 return '<div id="bc-drink-options" hidden>'+
  '<div id="bc-drink-style" role="group" aria-label="Soda type"><button type="button" data-style="regular">Regular</button><button type="button" data-style="diet">Diet</button><button type="button" data-style="zero">Zero sugar</button></div>'+
  '<div class="bc-drink-pick"><select aria-label="Drink variety" id="bc-drink-product"></select></div></div>';
}
export function drinkFactsMarkup(F){
 return '<div id="bc-drink-facts" hidden>'+
  '<button type="button" id="bc-drink-preview" aria-expanded="false" aria-controls="bc-drink-fields">'+
  '<span aria-live="polite"><span id="bc-drink-source"></span><strong id="bc-drink-values"></strong></span><span id="bc-drink-edit">Edit</span></button>'+
  '<div id="bc-drink-fields" hidden>'+
  '<label class="bc-drink-check"><input type="checkbox" id="bc-drink-volume">Track volume only</label>'+
  '<small id="bc-drink-explain"></small>'+
  '<div id="bc-drink-macros">'+F.keys.map((k,i)=>'<label>'+F.labels[i]+'<input id="bc-drink-'+k+'" type="text" inputmode="decimal" maxlength="8" autocomplete="off" placeholder="—"></label>').join('')+'</div>'+
  '<div class="bc-drink-label-tools"><small id="bc-drink-caption"></small><button type="button" id="bc-drink-reset-label">Reset</button></div>'+
  '</div></div>';
}
export function mountDrinkFacts({F,products,by,amount,kinds,showName,highlight,volume,setAmount}){
 const kind=by('kind'),name=by('name'),picker=by('product'),style=by('style'),off=by('volume'),fields=by('fields');
 const inputs=F.keys.map(by);
 let variant='regular',basis=null,override=null,auto=false,invalid='',touched=new Set();
 const selected=()=>F.byId(picker.value);
 const water=()=>kind.value==='water'||kind.value==='sparkling';
 const label=()=>selected()?.name||name.value.trim()||kinds[kind.value];
 const current=()=>override||basis;
 const toggles=[...style.querySelectorAll('button')];
 const group=()=>products.filter(p=>p.type===kind.value);
 function renderOptions(id){
  const list=group(),soda=kind.value==='soda';
  by('options').hidden=!list.length;
  style.hidden=!soda;
  for(const b of toggles)b.setAttribute('aria-pressed',String(b.dataset.style===variant));
  const choices=list.filter(p=>!soda||p.variant===variant);
  picker.replaceChildren();
  for(const p of choices)picker.add(new Option(p.name,p.id));
  picker.add(new Option('Custom drink',''));
  picker.value=choices.some(p=>p.id===id)?id:'';
  if(!soda&&!['juice'].includes(kind.value)&&!selected()&&list.length){
   picker.lastChild.textContent='Choose variety or type a name';
  }
  showName(!selected()&&(!water()||!!name.value));
 }
 function expand(open){
  fields.hidden=!open;
  by('preview').setAttribute('aria-expanded',String(open));
  by('edit').textContent=open?'Done':current()||off.checked?'Edit':'Add';
 }
 function refresh(fromEdit=false){
  const ml=volume(),valid=F.validVolume(ml),f=current();
  by('facts').hidden=water()&&!f;
  by('macros').hidden=off.checked;
  by('caption').parentNode.hidden=off.checked;
  const data=valid?F.scale(f,ml):null;
  const hint=by('source'),metrics=by('values');
  if(off.checked){
   hint.textContent='Volume only';metrics.textContent='';
  }else if(!valid){
   hint.textContent=f?'Enter an amount for nutrition':'Add nutrition';metrics.textContent='';
  }else if(invalid){
   hint.textContent='Check nutrition';metrics.textContent=invalid;
  }else if(!f){
   hint.textContent='Add nutrition';metrics.textContent='';
  }else{
   hint.textContent=f.estimated?(f.edited?'Adjusted estimate':'Estimated nutrition'):'Label values';
   metrics.textContent=F.text(data);
  }
  if(!fromEdit&&!invalid)inputs.forEach((el,i)=>{el.value=data?.[F.keys[i]]??''});

  for(const el of inputs)el.disabled=!valid||off.checked;
  by('reset-label').hidden=!override&&!invalid;
  by('explain').textContent=off.checked?'Use this if a meal already includes your drink.':!valid?'Choose a drink size to enter nutrition.':'Values for '+amount(ml)+'. Changing the size scales these values.';
  by('caption').textContent='Sugar is part of total carbs.';
  by('edit').textContent=!fields.hidden?'Done':f||off.checked?'Edit':'Add';
 }
 function clearInvalid(){
  if(invalid&&by('error').textContent===invalid)by('error').textContent='';
  invalid='';
 }
 function reset(){
  override=null;touched.clear();clearInvalid();
 }
 function select(id,fillSize=true){
  reset();name.value='';off.checked=false;
  renderOptions(id);
  basis=F.estimate(selected());
  expand(false);
  if(fillSize&&basis&&(auto||!by('amount').value)){
   auto=true;setAmount(basis?.ml||0);
  }else highlight();
 }
 function changeType(){
  variant='regular';
  const generic=group().find(p=>p.id===kind.value);
  select(generic?.id);
 }
 kind.onchange=changeType;
 picker.onchange=()=>select(picker.value);
 for(const b of toggles)b.onclick=()=>{
  if(variant===b.dataset.style)return;
  variant=b.dataset.style;
  const family=selected()?.family;
  const options=group().filter(p=>p.variant===variant);
  const p=options.find(p=>family&&p.family===family)||options.find(p=>p.family==='soda')||options[0];
  select(p?.id);
 };
 name.oninput=()=>{
  showName(true);
  const p=F.find(name.value,kind.value);
  if(basis?.preset!==p?.id){basis=F.estimate(p);reset();off.checked=false}
  highlight();
 };
 by('preview').onclick=()=>{
  expand(fields.hidden);
  if(!fields.hidden)fields.scrollIntoView({block:'nearest'});
 };
 off.onchange=()=>{clearInvalid();refresh()};
 by('reset-label').onclick=()=>{reset();refresh()};
 function edit(i){
  const ml=volume();
  touched.add(F.keys[i]);
  const candidate={ml,edited:true};
  if(basis?.preset)candidate.preset=basis.preset;
  clearInvalid();
  for(let n=0;n<inputs.length;n++){
   const raw=inputs[n].value.trim().replace(',','.'),key=F.keys[n];
   if(raw==='')continue;
   if(!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw)||Number(raw)>(key==='calories'?20000:2000)){
    invalid='Enter a valid '+F.labels[n].split(' ')[0].toLowerCase()+' value.';break;
   }
   candidate[key]=Number(raw);
   if(basis?.estimated&&!touched.has(key)&&Number(raw)!==0)candidate.estimated=true;
  }
  if(candidate.sugar>candidate.carbs)invalid='Total sugars cannot exceed total carbs.';
  if(!invalid){
   override=F.copy(candidate);
   if(!override&&basis)invalid='Enter a value or select volume only.';
  }
  refresh(true);
 }
 inputs.forEach((el,i)=>el.oninput=()=>edit(i));
 function restore(r,draft){
  const f=F.copy(r.facts);
  const p=F.byId(f?.preset)||F.find(r.name,r.type);
  variant=draft?.variant||p?.variant||'regular';
  auto=!!draft?.auto;
  const useId=draft?draft.product:p&&p.name===r.name?p.id:'';
  name.value=useId||r.name===kinds[r.type]?'':r.name;
  renderOptions(useId);
  reset();
  basis=f&&!f.edited?f:F.estimate(p);
  if(f?.edited){override=f;if(!f.estimated)touched=new Set(F.keys)}
  // Legacy entries retain their volume-only status on edit and repeat.
  off.checked=draft?draft.off:!!(f?.exclude||(!f&&p));
  expand(!!draft?.open);
  refresh();
 }
 function facts(){
  if(!off.checked&&invalid)throw Error(invalid);
  if(water()&&!current())return null;
  const f=F.copy(current());
  if(f){if(off.checked)f.exclude=true;else delete f.exclude}
  return f;
 }
 function draft(){
  return {variant,product:picker.value,auto,off:off.checked,open:!fields.hidden,facts:F.copy(current())};
 }
 return {refresh,restore,facts,draft,label,manual(){auto=false}};
}
