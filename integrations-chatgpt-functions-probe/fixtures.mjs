// This deliberately cannot be connected to a user account or live records.
// The date, labels, counts, and identifiers are invented and immutable.
export const MODE = 'synthetic-demo';
export const SAMPLE_DATE = '2030-01-15';
const tasks=Object.freeze([
 Object.freeze({id:'sample-task-1',title:'Return library book',state:'open'}),
 Object.freeze({id:'sample-task-2',title:'Water plants',state:'completed'}),
 Object.freeze({id:'sample-task-3',title:'Pack gym bag',state:'open'})
]);
const training=Object.freeze({title:'Sample mobility and strength session',plannedExercises:4,checkedExercises:2});
const nutrition=Object.freeze({plannedMeals:3,loggedMeals:1});
const envelope=()=>({mode:MODE,sampleDate:SAMPLE_DATE,notice:'Fictional demonstration only. Not the current date or any person’s Basecamp data.',accountLinked:false,writesEnabled:false});
export function connection(){return {...envelope(),integration:'Basecamp ChatGPT Alpha',version:'12.4.0',transport:'Streamable HTTP',permissions:['synthetic:read']}}
export function overview(section){
 const data=envelope();
 if(section==='all'||section==='life')data.life={openTasks:tasks.filter(x=>x.state==='open').length,completedTasks:tasks.filter(x=>x.state==='completed').length};
 if(section==='all'||section==='fitness')data.fitness={...training};
 if(section==='all'||section==='nutrition')data.nutrition={...nutrition};
 if(!['all','life','fitness','nutrition'].includes(section))throw new TypeError('Unsupported section');
 return data;
}
export function listTasks(state){
 if(!['all','open','completed'].includes(state))throw new TypeError('Unsupported filter');
 return {...envelope(),tasks:tasks.filter(t=>state==='all'||t.state===state).map(t=>({...t}))};
}
