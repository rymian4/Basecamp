export function bcCaptureUI(send){
 const by=id=>document.getElementById(id);
 const dialog=document.createElement('dialog');
 dialog.id='bc-capture';dialog.setAttribute('aria-labelledby','bc-cap-title');
 dialog.innerHTML=`<div class="qa-heading"><div><div class="qa-kicker">✦ &nbsp; BASECAMP</div><h3 id="bc-cap-title">Quick Add</h3></div><button type="button" id="bc-cap-close" aria-label="Close quick entry">×</button></div>
 <textarea id="bc-cap-input" rows="2" maxlength="1200" aria-label="Describe your update" autocapitalize="sentences" enterkeyhint="enter"></textarea>
 <div class="qa-tools"><small id="bc-cap-hint">Type or dictate with your keyboard</small><button type="button" id="bc-cap-ai">✦ Refine with AI</button></div>
 <div id="bc-cap-results"><div id="bc-cap-examples"></div><div id="bc-cap-message" role="status"></div><div id="bc-cap-rows"></div></div>
 <div class="qa-footer"><button type="button" class="qa-back">Cancel</button><button type="button" class="primary" id="bc-cap-save" disabled>Save</button></div>`;
 document.body.appendChild(dialog);
 const input=by('bc-cap-input'),examples=by('bc-cap-examples'),note=by('bc-cap-message'),list=by('bc-cap-rows'),saveBtn=by('bc-cap-save'),ai=by('bc-cap-ai'),hint=by('bc-cap-hint');
 const names={home:'Quick Add',life:'Add to Life',task:'To-do',habit:'Habit',grocery:'Groceries',list:'List items',meal:'Meal',mealPlan:'Meal plan',prep:'Meal prep',training:'Training plan',exercise:'Exercise',health:'Daily check-in',body:'Measurements'};
 const prompts={
  home:['I had two eggs for breakfast, call the tailor Friday, and need to pick up dog food tomorrow','Call the tailor Friday at 2pm, high priority','I only have 25 minutes for the gym today','Traveling Thursday through Sunday'],
  health:['Slept 7 hours, feeling good, a little sore, weighed 171.4 lb'],body:['Weight 170 lb, waist 32 inches'],
  training:['I only have 25 minutes for the gym today','Move tomorrow’s workout to Saturday and make tomorrow a rest day'],
  exercise:['50 pounds for 12, 10 and 8 reps','Add another set','Replace this with a dumbbell alternative','Increase the weight by 5 pounds next time'],
  meal:['Egg bites for breakfast Monday through Thursday','I had yogurt for lunch'],mealPlan:['Egg bites for breakfast Monday through Thursday'],prep:['I prepped egg bites','Build groceries for my meals'],
  task:['Call the tailor Friday at 2pm, high priority','Move all overdue tasks to tomorrow'],habit:['Stretch for 10 minutes every weekday morning'],
  grocery:['A dozen eggs, two pounds of turkey sausage, spinach and Greek yogurt','I just finished grocery shopping'],list:['Dress shoes, cufflinks and a shirt'],life:['Remind me to call the tailor Friday','Add milk to my grocery list']
 };
 const edits={task:['Push this to next Monday','Make this recurring every other Friday'],habit:['Mark done today','Resume this habit'],meal:['I only ate half of this','Add a banana and a protein shake','Repeat this for lunch tomorrow'],grocery:['Mark purchased','Change quantity to 2'],list:['Mark done']};
 let ctx=null,rows=[],inputTimer=0,ticket=0,request=0,original='',reviewed='',dateAtReview='',previousAI='';
 const api=bcDates();
 function open(context,placeholder){
  if(dialog.open||!context)return;
  ctx=context;
  const ideas=(ctx.id&&edits[ctx.kind])||prompts[ctx.kind]||[];
  by('bc-cap-title').textContent=ctx.kind==='home'?names.home:(ctx.id?'Edit ':'')+(names[ctx.kind]||'Quick Add');
  input.placeholder=ctx.id?ideas[0]||placeholder:ctx.kind==='habit'?ideas[0]:placeholder||ideas[0]||'What changed?';
  input.value=ctx.initial||'';
  examples.replaceChildren();
  for(const idea of ideas){
   const b=document.createElement('button');b.type='button';b.textContent=idea;
   b.onclick=()=>{input.value=idea;preview();input.focus()};
   examples.appendChild(b);
  }
  hint.textContent=ctx.date&&mealValidDate(ctx.date)?mealDateText(ctx.date):'Type or dictate with your keyboard';
  preview();dialog.showModal();input.focus({preventScroll:true});
 }
 function launcher(el,make,example,compact){
  if(!el)return null;
  if(el.id==='a610-today-meta'){
   const head=document.querySelector('#workouts .workout-session-head .date-actions');
   if(head){el=head;compact=true}
  }
  const b=document.createElement('button');b.type='button';b.className='bc-qa-launch no-print'+(compact?' bc-qa-icon':'');
  b.setAttribute('aria-label','Quick entry'+(example?' · '+example:''));b.title=example||'Quick entry';
  b.innerHTML='<span aria-hidden="true">✦</span>'+(compact?'':' Quick entry');
  b.onclick=e=>{e.preventDefault();e.stopPropagation();open(make(),example)};
  if(compact)el.appendChild(b);else el.before(b);
  return b;
 }
 api.attach=(el,make,example)=>launcher(el,make,example,false);
 api.button=(el,make)=>launcher(el,make,'',true);
 api.life=bcLife(api);api.meals=bcMeals(api);api.fitness=bcFitness(api);api.wellness=bcWellness(api);
 const {plan}=bcCapturePlan(api);
 function selection(){
  const count=rows.filter(r=>r.check.checked).length;
  saveBtn.disabled=!count||!!request;
  saveBtn.textContent=!count?'Save':count===rows.length&&count>1?'Confirm all ('+count+')':count===1?'Save change':'Save '+count+' changes';
 }
 function reset(){
  clearTimeout(inputTimer);rows=[];reviewed='';list.replaceChildren();note.textContent='';
  saveBtn.disabled=true;saveBtn.textContent='Save';ai.disabled=!input.value.trim()||!!request;
  examples.hidden=!!input.value.trim();by('bc-cap-results').scrollTop=0;
 }
 function preview(){
  reset();
  if(!ctx||!input.value.trim())return;
  if(ctx.dirty){note.textContent='Save or cancel your manual edits first.';ai.disabled=true;return}
  try{
   dateAtReview=api.date();
   const changes=plan(input.value,ctx);
   original=JSON.stringify(state);
   reviewed=input.value;
   let group='';
   for(const change of changes){
    if(change.group&&change.group!==group){
     const h=document.createElement('h4');h.textContent=group=change.group;list.appendChild(h);
    }
    const row=document.createElement('label'),check=document.createElement('input'),txt=document.createElement('span'),name=document.createElement('strong');
    check.type='checkbox';check.checked=change.selected!==false;check.onchange=selection;
    name.textContent=change.label;txt.appendChild(name);
    if(change.detail){const detail=document.createElement('small');detail.textContent=change.detail;txt.appendChild(detail)}
    row.append(check,txt);list.appendChild(row);rows.push({check,change});
   }
   selection();
   note.textContent=changes.warning||(changes.length>1?'Choose what to save.':'');
  }catch(e){note.textContent=e instanceof TypeError||e instanceof ReferenceError?'Couldn’t prepare this update. Try a different phrase.':e.message}
 }
 function cancel(){
  clearTimeout(inputTimer);
  if(request)send({type:'quick-cancel',id:request});
  request=0;ctx=null;rows=[];input.value='';original=reviewed=previousAI='';input.disabled=false;ai.textContent='✦ Refine with AI';
  list.replaceChildren();
 }
 dialog.onclose=cancel;
 by('bc-cap-close').onclick=dialog.querySelector('.qa-back').onclick=()=>dialog.close();
 input.oninput=()=>{reset();inputTimer=setTimeout(preview,210)};
 input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&(e.ctrlKey||e.metaKey)){e.preventDefault();preview();input.blur()}};
 saveBtn.onclick=()=>{
  if(!ctx||saveBtn.disabled||!rows.length||request)return;
  if(reviewed!==input.value||original!==JSON.stringify(state)||dateAtReview!==api.date()){
   preview();note.textContent='Your plan changed. Review the updated details.';return;
  }
  const selected=rows.filter(r=>r.check.checked).map(r=>r.change);
  if(!selected.length)return;
  saveBtn.disabled=true;
  try{
   for(const action of selected)action.apply();
   save(true);
  }catch(e){
   state=JSON.parse(original);
   preview();note.textContent='Nothing saved. '+(e instanceof TypeError||e instanceof ReferenceError?'Check the selected changes.':e.message);return;
  }
  const done=ctx.close;dialog.close();done?.();
  for(const action of selected)action.after?.();
  window.renderPlanner();
 };
 ai.onclick=()=>{
  if(!ctx||request||!input.value.trim())return;
  if(previousAI){input.value=previousAI;previousAI='';ai.textContent='✦ Refine with AI';preview();return}
  request=++ticket;reset();input.disabled=true;ai.disabled=true;
  note.textContent='Waiting for Intelligence…';
  send({type:'quick-refine',id:request,text:input.value.trim(),kind:ctx.kind});
 };
 function reply(msg){
  if(!ctx||!dialog.open||!request||request!==msg.id)return;
  request=0;input.disabled=false;
  if(typeof msg.text==='string'&&msg.text&&msg.text.length<=1200){
   previousAI=input.value;input.value=msg.text;ai.textContent='Undo rewrite';
  }
  preview();
  if(msg.error)note.textContent=msg.error;
  else if(previousAI&&rows.length)note.textContent='AI suggestion · Check names, quantities and dates. '+note.textContent;
 }
 window.bcQuickHome=()=>open({kind:'home'});
 by('bc-advanced-meal').onclick=()=>{
  if(!a71AddContext||a71AddContext.replaceSlot)return;
  const sheet=by('a71-add-dialog');
  open({kind:'meal',date:a71AddContext.date,preset:a71AddContext.preset,initial:sheet.querySelector('.bc-quick input').value,close(){a71AddContext=null;sheet.close()}});
 };
 for(const section of [api.life,api.fitness,api.meals,api.wellness])section.mount();
 return {reply,open};
}
