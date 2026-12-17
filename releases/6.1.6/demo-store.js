// Demo storage never reads or writes the production authentication or planner keys.
export const DEMO_UID='basecamp-demo-v1';
const prefix='basecamp.sandbox.demo.v1:';
export function demoStorage(storage){
 return {getItem:key=>storage.getItem(prefix+key),setItem:(key,value)=>storage.setItem(prefix+key,String(value)),removeItem:key=>storage.removeItem(prefix+key),reset(){
  const keys=[];for(let i=0;i<storage.length;i++){const k=storage.key(i);if(k?.startsWith(prefix))keys.push(k)}
  for(const k of keys)storage.removeItem(k);
 }};
}
// Deliberately matches the server's emptyPlanner() for a newly enrolled beta user.
export function emptyDemoPlanner(){
 return {menu:{},groceries:[],prep:[],progress:[],workoutTemplates:{},workoutLogs:{},workoutRemovedDates:{},trainingRestDays:{},mealEntries:{},mealLibrary:{},todoItems:{},todoCompletions:{},customLists:{},customListEntries:{},goals:{},dailyCheckins:{},bodyMeasurements:{},alphaStorage:{}};
}
export function demoSession(storage){
 const device=demoStorage(storage),key='planner';
 function read(){try{const v=JSON.parse(device.getItem(key)||'null');return v&&typeof v==='object'&&!Array.isArray(v)&&v.menu&&Array.isArray(v.groceries)?v:null}catch{return null}}
 function save(data){const raw=JSON.stringify(data);device.setItem(key,raw);if(device.getItem(key)!==raw)throw Error('Demo storage is unavailable.');return data}
 return {device,read,save,reset:()=>device.reset(),start:()=>{device.reset();return save(emptyDemoPlanner())}};
}
