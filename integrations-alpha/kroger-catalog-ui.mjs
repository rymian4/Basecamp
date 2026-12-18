// Surface only fixed, sanitized backend messages for provider troubleshooting.
// Never expose arbitrary Firebase/provider response text, credentials or tokens.
const PRIVATE_MESSAGE='Sign in with the verified Basecamp owner account.';
const SAFE_PROVIDER_ERRORS=new Set([
 'Kroger application credentials are missing or invalid.',
 'Kroger rejected the API authorization. Check app credentials, environment, and registered APIs.',
 'Kroger API limit reached. Try again later.',
 'Kroger is temporarily unavailable.',
 'Kroger response exceeded the test limit.',
 'Kroger returned an unreadable response.',
 'Kroger returned invalid or incomplete JSON.',
 'Kroger request failed or timed out. No account or cart was changed.',
 'Kroger returned an invalid application token.',
 'Unexpected Kroger store response.',
 'Unexpected Kroger product response.'
]);
export function catalogErrorMessage(e){
 if(e?.code==='functions/unavailable'&&typeof e.message==='string'&&(SAFE_PROVIDER_ERRORS.has(e.message)||/^Kroger rejected the request \([1-5][0-9]{2}\)\.$/.test(e.message)))return e.message;
 return ({'functions/permission-denied':PRIVATE_MESSAGE,'functions/unauthenticated':PRIVATE_MESSAGE,'functions/resource-exhausted':'Catalog test limit reached. Try again later.','functions/invalid-argument':'Check the store or product search and try again.','functions/unavailable':'Kroger catalog is currently unavailable. Try again or check backend configuration.'})[e?.code]||'Unable to complete the catalog test. Try again.';
}
export function mountCatalog({doc,auth,call}){
 const $=id=>doc.getElementById('catalog-'+id),node=(tag,text,cls)=>{const el=doc.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el};
 let epoch=0,request=0,user=null,allowed=false,busy=false,stores=[],selected=null;
 const status=message=>{$('status').textContent=message};
 // Never render provider raw messages, credentials, URLs or HTML.
 const failMessage=catalogErrorMessage;
 function clearProducts(){ $('products').replaceChildren();$('read-at').textContent='';$('results').hidden=true; }
 function clearStores(){stores=[];selected=null;$('store').replaceChildren();$('store-address').textContent='';$('store-choice').hidden=true;$('search-card').hidden=true;clearProducts();}
 function controls(){const enabled=allowed&&!busy;$('find').disabled=!enabled;$('zip').disabled=!enabled;$('store').disabled=!enabled;$('search').disabled=!enabled||!selected;$('term').disabled=!enabled||!selected;}
 function invalidate(){epoch++;request++;allowed=false;busy=false;clearStores();$('zip').value='';$('term').value='';$('email').value='';$('password').value='';$('account').textContent='';$('tools').hidden=true;$('owner').hidden=true;$('auth').hidden=false;$('google').disabled=false;$('login').disabled=false;controls();}
 function storeChanged(){clearProducts();selected=stores.find(s=>s.locationId===$('store').value)||null;$('store-address').textContent=selected?.address||'';$('search-card').hidden=!selected;controls();}
 function renderStores(rows){
  clearStores();stores=rows.filter(s=>typeof s?.locationId==='string'&&/^\d{1,32}$/.test(s.locationId)&&typeof s.name==='string').slice(0,20);
  if(!stores.length){status('No stores returned for that ZIP. Try a nearby ZIP code.');return;}
  const option=node('option','Choose a store');option.value='';$('store').append(option);
  for(const s of stores){const opt=node('option',s.name+(s.address?' · '+s.address:''));opt.value=s.locationId;$('store').append(opt);}
  $('store-choice').hidden=false;status('Choose one of the stores returned by Kroger.');
 }
 const money=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0?'$'+x.toFixed(2):null;
 function renderProducts(payload){
  clearProducts();const rows=payload.products;
  if(!rows.length){status('No matching products returned for this store.');return;}
  for(const p of rows.slice(0,20)){
   if(typeof p?.name!=='string')continue;
   const card=node('article',undefined,'catalog-product');card.append(node('h3',p.name),node('p',[p.brand,p.aisle].filter(Boolean).join(' · ')||'Aisle not returned','catalog-meta'));
   for(const v of (Array.isArray(p.items)&&p.items.length?p.items:[{}]).slice(0,4)){
    const regular=money(v.regular),promo=money(v.promo),row=node('div',undefined,'catalog-variant');
    const size=node('div',v.size||'Size not returned');
    const amount=node('div',promo||regular||'Price not returned','catalog-price'+(promo?' catalog-promo':''));
    if(promo&&regular)amount.append(node('small','Regular '+regular));
    else if(promo)amount.append(node('small','Promotional price'));
    const detail=node('div',[v.pickup===true?'Pickup reported':v.pickup===false?'Pickup not offered':'Pickup not returned',v.stock?'Stock: '+v.stock.replaceAll('_',' ').toLowerCase():'Stock not returned'].join(' · '),'catalog-detail');
    row.append(size,amount,detail);card.append(row);
   }
   $('products').append(card);
  }
  $('read-at').textContent=(selected?.name||'Selected store')+' · '+new Date(payload.readAt).toLocaleString();
  $('results').hidden=false;status(rows.length+' matching products returned.');
 }
 async function perform(data,onResult){
  if(!allowed||busy)return;
  const version=epoch,ticket=++request;busy=true;controls();
  status(data.op==='locations'?'Finding stores…':'Searching this store…');
  try{const result=await call(data);if(version!==epoch||ticket!==request||!allowed)return;
   if(result?.mode!=='owner-only-read')throw Error('unexpected response');
   onResult(result);
  }catch(e){if(version===epoch&&ticket===request)status(failMessage(e));}
  finally{if(version===epoch&&ticket===request){busy=false;controls();}}
 }
 $('store-form').addEventListener('submit',e=>{e.preventDefault();if(!allowed||busy)return;clearStores();$('term').value='';void perform({op:'locations',consent:true,zip:$('zip').value.trim()},r=>{if(!Array.isArray(r.stores))throw Error('invalid stores');renderStores(r.stores);});});
 $('store').addEventListener('change',storeChanged);
 $('product-form').addEventListener('submit',e=>{e.preventDefault();if(!allowed||busy||!selected)return;clearProducts();const target=selected.locationId;void perform({op:'products',consent:true,locationId:target,term:$('term').value.trim()},r=>{if(!Array.isArray(r.products)||r.locationId!==target||selected?.locationId!==target||!Number.isFinite(Date.parse(r.readAt)))throw Error('invalid result');renderProducts(r);});});
 $('clear').onclick=()=>{clearProducts();status('Product results cleared.');};
 async function login(fn){$('google').disabled=true;$('login').disabled=true;status('Signing in…');try{await fn();}catch{ $('google').disabled=false;$('login').disabled=false;status('Basecamp sign-in failed. Try again.');}finally{$('password').value='';}}
 $('google').onclick=()=>void login(auth.google);
 $('email-form').addEventListener('submit',e=>{e.preventDefault();const eMail=$('email').value,password=$('password').value;void login(()=>auth.email(eMail,password));});
 $('signout').onclick=async()=>{invalidate();user=null;status('Signing out…');try{await auth.signout();status('Signed out.');}catch{status('Sign-out failed. Close this page and try again.');}};
 auth.observe(async next=>{
  invalidate();user=next;
  if(!next){status('Sign in to open the catalog test.');return;}
  const version=epoch;$('auth').hidden=true;$('owner').hidden=false;$('account').textContent='Verifying owner access…';status('Verifying private access…');
  try{const r=await call({op:'availability'});if(version!==epoch)return;
   if(r?.available!==true||r.mode!=='owner-only-read')throw Error('unavailable');
   allowed=true;$('account').textContent='Verified Basecamp owner';$('tools').hidden=false;status('Enter a ZIP code to find a store.');controls();
  }catch(e){if(version===epoch){$('account').textContent='Access not available';status(failMessage(e));}}
 });
 return {leave(){invalidate();user=null;status('Session cleared. Sign in again.');void auth.signout().catch(()=>{});}};
}
