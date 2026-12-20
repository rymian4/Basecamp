import {test} from 'node:test';
import assert from 'node:assert/strict';
import {planRoute,planSelection,planningSchema,planningCommand,checkTarget,planContext} from './native-planning.mjs';
const today='2026-12-19',spec={kind:'draft_plan',domain:'fitness',date:'2026-12-20',mode:'create',history:['fitness','wellness']};
const grant={contextPlanning:true,read:['fitness','nutrition','wellness'],analysis:['fitness','nutrition','wellness'],write:['fitness','nutrition']};
const mealSpec={kind:'draft_plan',domain:'nutrition',date:spec.date,mode:'fill',mealTypes:['Lunch'],history:['nutrition']};
const recipe={servings:1,portion:1,ingredients:[{name:'Rice',quantity:1,unit:'cup',category:'Bread & grains'}],instructions:'Cook rice.'};
const meal={mealType:'Lunch',name:'Rice bowl',recipe};
test('planning selections require exact consent, all read/analysis scopes, target write, valid dates and distinct categories',()=>{
 assert.deepEqual(planSelection(spec,grant,today,'Plan tomorrow'),{target:{category:'fitness',date:spec.date},history:[{category:'fitness',date:'2026-12-13',endDate:today},{category:'wellness',date:'2026-12-13',endDate:today}]});
 for(const g of [{...grant,contextPlanning:false},{...grant,write:['nutrition']},{...grant,read:['fitness']},{...grant,analysis:['fitness']}])assert.throws(()=>planSelection(spec,g,today,'Plan tomorrow'),e=>e.code==='native_planning_permission_required');
 for(const s of [{...spec,date:'2026-02-30'},{...spec,date:'2026-12-18'},{...spec,date:'2026-12-27'},{...spec,history:['fitness','fitness']},{...spec,records:{}},{...mealSpec,mealTypes:['Lunch','Lunch']}])assert.throws(()=>planSelection(s,grant,today,'Plan tomorrow'));
});
test('replacement is explicit, never a negative instruction, and meal replacement is exactly one slot',()=>{
 for(const message of ['Plan something','Do not replace my workout',"Don't change the workout",'Plan without replacing the workout'])assert.throws(()=>planSelection({...spec,mode:'replace'},grant,today,message),e=>e.code==='native_planning_replace_explicit');
 assert.doesNotThrow(()=>planSelection({...spec,mode:'replace'},grant,today,'Refine the planned workout'));
 assert.throws(()=>planSelection({...mealSpec,mode:'replace',mealTypes:['Lunch','Dinner']},grant,today,'Replace both meals'),e=>e.code==='native_planning_replace_explicit');
});
test('generated meal drafts cannot inject mode, dates, IDs, values or additional/missing slots',()=>{
 const good={kind:'draft',plan:{meals:[meal]}};
 assert.deepEqual(planningCommand(mealSpec,good),{type:'plan_meals',date:spec.date,meals:[meal]});
 assert.equal(planningCommand({...mealSpec,mode:'replace'},good).type,'replace_planned_meals');
 for(const x of [{...good,date:today},{...good,plan:{...good.plan,mode:'replace'}},{kind:'draft',plan:{meals:[{...meal,calories:300}]}},{kind:'draft',plan:{meals:[{...meal,id:'x'}]}},{kind:'draft',plan:{meals:[{...meal,mealType:'Dinner'}]}},{kind:'draft',plan:{meals:[meal,meal]}}])assert.throws(()=>planningCommand(mealSpec,x));
 assert.equal(planningSchema(mealSpec).safeParse({kind:'answer',text:'Need clarification'}).success,true);
});
test('existing and protected targets and truncated plans fail closed; planning context strips nutrition totals and is bounded',()=>{
 assert.doesNotThrow(()=>checkTarget(spec,{records:{status:'no_record'}}));
 for(const status of ['scheduled_rest','planned','finished','in_progress'])assert.throws(()=>checkTarget(spec,{records:{status}}));
 for(const status of ['finished','in_progress','no_record'])assert.throws(()=>checkTarget({...spec,mode:'replace'},{records:{status}}));
 const r={...mealSpec,mode:'replace'};
 for(const meals of [[],[{type:'Lunch',status:'logged'}],[{type:'Lunch',status:'planned'},{type:'Lunch',status:'planned'}]])assert.throws(()=>checkTarget(r,{records:{meals}}));
 assert.throws(()=>checkTarget(spec,{records:{status:'no_record',truncated:true}}));
 const target={category:'nutrition',records:{meals:[{name:'Rice bowl',type:'Lunch',status:'planned',calories:400,protein:20}],loggedTotals:{calories:{value:1000}},loggedCount:1}};
 const ctx=planContext(mealSpec,target,[target]);assert.equal(ctx.target.records.meals[0].name,'Rice bowl');assert.equal(ctx.target.records.loggedCount,1);assert.equal(ctx.history[0].records.meals[0].calories,undefined);assert.equal(ctx.target.records.loggedTotals,undefined);assert.equal(target.records.meals[0].calories,400);
 assert.throws(()=>planContext(spec,{category:'fitness',records:{title:'x'.repeat(48001)}},[]),e=>e.code==='native_context_too_large')
});
