'use strict';
const readline=require('node:readline/promises');
const {createCatalog,CatalogError}=require('./catalog.cjs');
async function main(){
 const reader=readline.createInterface({input:process.stdin,output:process.stdout});
 try{
  const catalog=createCatalog({clientId:process.env.KROGER_CLIENT_ID,clientSecret:process.env.KROGER_CLIENT_SECRET});
  // Credentials are local to this process, never printed or written to disk.
  delete process.env.KROGER_CLIENT_ID;delete process.env.KROGER_CLIENT_SECRET;
  console.log('Basecamp Alpha 12.3.0 — Kroger read-only catalog probe');
  const zip=(await reader.question('Store ZIP code: ')).trim();
  const stores=await catalog.locations(zip);
  if(!stores.length){console.log('No stores returned for this ZIP code.');return;}
  console.table(stores.map((s,i)=>({choice:i+1,store:s.name,chain:s.chain,address:s.address})));
  const selected=(await reader.question('Choose a store number: ')).trim();
  if(!/^\d{1,2}$/.test(selected)||!stores[Number(selected)-1])throw new CatalogError('Choose a store from the returned list.');
  const store=stores[Number(selected)-1],term=(await reader.question('Product to search for: ')).trim();
  const products=await catalog.products(store.locationId,term);
  console.log('Store: '+store.name+' • '+store.address);
  if(!products.length){console.log('No matching products returned.');return;}
  const dollars=x=>x===null?'Not returned':'$'+x.toFixed(2);
  const rows=products.flatMap(p=>(p.items.length?p.items:[{size:'',regular:null,promo:null,pickup:null,stock:null}]).map(i=>({product:p.name,size:i.size||'Not returned',regular:dollars(i.regular),promo:dollars(i.promo),pickup:i.pickup===null?'Not returned':i.pickup?'Yes':'No',stock:i.stock||'Not returned',aisle:p.aisle||'Not returned'})));
  console.table(rows);
  console.log('Catalog read succeeded. Store-dependent prices and availability are snapshots; missing values are unknown. No cart, customer account or Basecamp data changed.');
 }finally{reader.close();}
}
main().catch(e=>{console.error(e instanceof CatalogError?e.message:'Unable to complete the read-only catalog test.');process.exitCode=1;});
