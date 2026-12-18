import {emptyDemoPlanner} from '../releases/6.1.10/demo-store.js';
import {profileStorage} from './connections.mjs';
export function createAlphaSession(storage,profile){
 const device=profileStorage(storage,profile),key='planner';
 function read(){
  const raw=device.getItem(key);if(raw===null)return null;
  const v=JSON.parse(raw);if(!v||typeof v!=='object'||Array.isArray(v)||!v.menu||!Array.isArray(v.groceries))throw Error('Invalid Alpha test planner');
  return v
 }
 function save(data){device.setItem(key,JSON.stringify(data));return data}
 function start(){
  const data=emptyDemoPlanner();
  // These are intentionally fictional grocery-list examples, not retailer products.
  data.groceries=(profile==='sample-a'?['Eggs','Bananas','Oats']:['Milk','Apples']).map((name,i)=>({id:profile+'-sample-'+i,name,qty:'1',category:'Other',checked:false}));
  return save(data)
 }
 return {device,read,save,start,reset:()=>device.reset()};
}
