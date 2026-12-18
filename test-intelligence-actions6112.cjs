'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const html=fs.readFileSync('intelligence-6.1.12.html','utf8');
const autoReducer=fs.readFileSync('releases/6.1.12/automation-home.js','utf8').replaceAll('export ','');
const code='const reduceAutomationSnapshot=(()=>{'+autoReducer+';return reduceAutomationSnapshot;})();\n'+html.split('<script type="module">')[1].split('</script>')[0].replace(/^import .*;$/gm,'');
const focusCode=code.split('// DAILY_FOCUS_START')[1].split('let focusSnapshot=null,')[0];
const focusBuild=new Function(focusCode+';return buildFocus;')();
const focusDay='2026-12-16',focusRows={
 fitness:[{label:'Saved workout',value:'Upper body · finished'},{label:'Sets',value:'8/8 checked'}],
 nutrition:[{label:'Meals',value:'1 logged / 3 saved'},{label:'Logged nutrition · recorded values only',value:'1200 kcal'}],
 activity:[{label:'Steps',value:'5120 steps'},{label:'Exercise',value:'No reading for this date'}],
 life:[{label:'Late task <img src=x>',value:'Task · 2026-12-15 · pending'},{label:'Tomorrow',value:'Task · 2026-12-17 · pending'},{label:'Stretch',value:'Habit · 2026-12-16 · pending'}],
 goals:[{label:'Daily steps',value:'8000 steps'},{label:'Body weight',value:'150 lb'}]};
const focusFixture=(scopes,date=focusDay)=>scopes.map(scope=>({scope,context:{date,rows:focusRows[scope],limitations:[]}}));
const focusItems=focusBuild(focusFixture(Object.keys(focusRows)),focusDay);
assert.equal(focusItems.length,5);assert.equal(focusItems[0].heading,'Workout finished');assert.ok(focusItems[1].detail.includes('2 saved but not logged'));assert.ok(!JSON.stringify(focusItems).includes('1200 kcal'));assert.ok(focusItems[2].detail.includes('5120 steps'));assert.ok(focusItems[3].detail.includes('1 visible pending task'));assert.ok(focusItems[3].detail.includes('Late task <img src=x>'));assert.ok(!JSON.stringify(focusItems).includes('150 lb'));assert.ok(!focusItems[3].question.includes('Late task'));assert.deepEqual(focusBuild(focusFixture(['fitness'],'2026-12-15'),focusDay),[]);
const upcomingBuild=new Function(focusCode+';return buildUpcoming;')();
const upcomingStart='2026-12-17',upcomingEnd='2026-12-23';
const upcomingFixture=(scope,rows)=>({scope,context:{date:upcomingStart,endDate:upcomingEnd,rows}});
const upcomingItems=upcomingBuild([
 upcomingFixture('nutrition',[{label:'2026-12-18',value:'Meals: 0 logged / 2 saved | Dinner: Example'},{label:'2026-12-19',value:'Meals: 0 logged / 0 saved'},{label:'2026-12-24',value:'Meals: 0 logged / 9 saved'}]),
 upcomingFixture('life',[{label:'Done task',value:'Task · 2026-12-18 · done'},{label:'Future task',value:'Task · 2026-12-18 · pending'},{label:'Overdue',value:'Task · 2026-12-15 · pending'},{label:'Habit',value:'Habit · 2026-12-18 · pending'}]),
 upcomingFixture('fitness',[{label:'2026-12-20',value:'Legs · planned · 0/8 checked'},{label:'2026-12-21',value:'Rest · rest'},{label:'2026-12-22',value:'Old training · finished · 8/8 checked'}]),
 upcomingFixture('activity',[{label:'2026-12-18',value:'8000 steps'}])
],upcomingStart,upcomingEnd);
assert.deepEqual(upcomingItems.map(i=>i.scope),['life','fitness','nutrition']);
assert.ok(upcomingItems[0].detail.includes('Future task'));assert.ok(!upcomingItems[0].detail.includes('Done task'));assert.ok(!upcomingItems[0].detail.includes('Overdue'));assert.ok(!upcomingItems[0].detail.includes('Habit'));
assert.ok(upcomingItems[1].detail.includes('Rest'));assert.ok(!upcomingItems[1].detail.includes('Old training'));
assert.ok(upcomingItems[2].detail.includes('2 saved meals'));assert.ok(!upcomingItems[2].detail.includes('9 saved'));assert.ok(!upcomingItems[2].detail.includes('Dinner'));
assert.deepEqual(upcomingBuild([upcomingFixture('life',[{label:'Future task',value:'Task · 2026-12-18 · pending'}])],upcomingStart,'2026-12-24'),[]);
const missing=focusBuild([{scope:'activity',context:{date:focusDay,rows:[{label:'Steps',value:'No reading for this date'}]}}],focusDay);assert.ok(missing[0].detail.includes('do not mean inactivity'));
const router=code.split('// ROUTER_START')[1].split('// ROUTER_END')[0];
const coachPlan=new Function(router+';'+focusCode+';return coachingPlan;')();
const fullCoach=coachPlan({enabled:true,scopes:['profile','fitness','nutrition','activity','life','goals','performance_goals','meal_library','lists','training_library']},'2027-01-03');
assert.deepEqual(fullCoach.scopes,['fitness','nutrition','activity','life','goals','performance_goals','profile']);
assert.equal(fullCoach.date,'2026-12-28');assert.equal(fullCoach.endDate,'2027-01-03');assert.ok(fullCoach.question.includes('saved setup preferences'));assert.ok(fullCoach.question.includes('No changes yet'));
assert.deepEqual(coachPlan({enabled:true,scopes:['goals','profile','performance_goals']},focusDay).scopes,['goals']);
assert.equal(coachPlan({enabled:true,scopes:['profile','meal_library']},focusDay),null);assert.equal(coachPlan({enabled:false,scopes:['fitness']},focusDay),null);
const nutritionCoach=coachPlan({enabled:true,scopes:['nutrition','profile','performance_goals']},focusDay);
assert.deepEqual(nutritionCoach.scopes,['nutrition','profile']);assert.ok(!nutritionCoach.question.includes('fitness'));assert.ok(!nutritionCoach.question.includes('workout draft'));assert.ok(!nutritionCoach.question.includes('to-do or list item'));
const {buildLookup}=require('./intelligence-alpha/catalog-context.cjs');
const privatePlanner={preferences:{basecampSetup:{version:1,choices:{location:'gym',focus:['fitness','nutrition'],approach:'vegetarian',fitnessNote:'PRIVATE NOTE',duration:'45'}},basecampPrivateProfile:{version:1,ageYears:30,heightCm:175,weightKg:78,gender:'man'}}};
const lookupCoach=buildLookup(privatePlanner,'profile',nutritionCoach.date,nutritionCoach.endDate,nutritionCoach.question);
assert.ok(lookupCoach.rows.some(r=>r.value.includes('vegetarian')));
assert.ok(!lookupCoach.rows.some(r=>['Age','Height','Profile weight','Self-reported gender','Training location','Typical session (minutes)'].includes(r.label)));
assert.ok(!JSON.stringify(lookupCoach).includes('PRIVATE NOTE'));

const plan=new Function(router+';return planContext;')();
const chatRoute=new Function(router+';return conversationRoute;')();
const handoffGate=new Function(router+';return explicitHandoff;')();
for(const q of ["Okay, let's make that change","Let's do it",'Yes, do that','Go with the second option','Add that to my groceries'])assert.equal(handoffGate(q),true,q);
for(const q of ['Sounds good','Yes','Should I swap that?','I like that'])assert.equal(handoffGate(q),false,q);
const today='2026-12-15',opts={today};
assert.equal(chatRoute('Should I swap barbell bench for dumbbells?',opts).kind,'general');
assert.equal(chatRoute('Explain progressive overload',opts).kind,'general');
assert.equal(chatRoute('What is the capital of France?',opts).kind,'general');
assert.equal(chatRoute('What is a healthy breakfast?',opts).kind,'general');
assert.equal(chatRoute('What is my workout today?',opts).kind,'context');
assert.equal(chatRoute('What meals are planned today?',opts).kind,'context');
assert.equal(chatRoute('How many steps today?',opts).kind,'context');
assert.equal(chatRoute('Should I swap that for something else?',{...opts,lane:'context',lastScopes:['nutrition']}).kind,'context');
assert.equal(chatRoute('What is the capital of France?',{...opts,lane:'context',lastScopes:['nutrition']}).kind,'general');
assert.equal(chatRoute('What about dumbbells?',{...opts,lane:'general',lastScopes:['nutrition']}).kind,'general');
assert.equal(chatRoute('Compare two breakfast options',{...opts,force:true}).kind,'context');

assert.equal(chatRoute('Why is the sky blue?',{...opts,lane:'context',lastScopes:['fitness']}).kind,'general');
assert.equal(chatRoute('Can you explain progressive overload?',{...opts,lane:'context',lastScopes:['fitness']}).kind,'general');
assert.equal(chatRoute('Tell me more',{...opts,lane:'context',lastScopes:['fitness']}).kind,'context');
assert.deepEqual(chatRoute('More detail',{...opts,lane:'context',lastScopes:['fitness']}).plan.scopes,['fitness']);
assert.equal(chatRoute('Why?',{...opts,lane:'context',lastScopes:['fitness']}).kind,'context');

const actionRoute=new Function(router+code.split('// ACTION_ROUTER_START')[1].split('// ACTION_ROUTER_END')[0]+';return actionCommand;')();
assert.deepEqual(actionRoute('Add a to-do to call dentist tomorrow',today),{command:{type:'add_task',title:'call dentist',date:'2026-12-16'}});
assert.deepEqual(actionRoute('Please add call dentist to my to-do list today',today),{command:{type:'add_task',title:'call dentist',date:today}});
assert.deepEqual(actionRoute('Can you add eggs to my grocery list?',today),{command:{type:'add_grocery',name:'eggs'}});
for(const q of ["Okay, let's put eggs on my grocery list","Go ahead and add eggs in my groceries","Could you put eggs into my shopping list, please?"])assert.deepEqual(actionRoute(q,today),{command:{type:'add_grocery',name:'eggs'}},q);
assert.deepEqual(actionRoute('Check call dentist off my to-do list',today),{command:{type:'complete_task',title:'call dentist',today}});
assert.ok(actionRoute("Let's put eggs and milk on my grocery list",today).error);
assert.equal(actionRoute("Should I add eggs to my grocery list?",today),null);
assert.deepEqual(actionRoute('Mark call dentist as done',today),{command:{type:'complete_task',title:'call dentist',today}});
assert.ok(actionRoute('Add eggs and milk to my grocery list',today).error);
assert.deepEqual(actionRoute('Build a grocery list for today through Friday',today),{command:{type:'plan_groceries',start:today,end:'2026-12-18',today,exclude:[]}});
assert.deepEqual(actionRoute('Add groceries for my planned meals tomorrow',today).command,{type:'plan_groceries',start:'2026-12-16',end:'2026-12-16',today,exclude:[]});
assert.equal(actionRoute('Create a grocery list for the next 7 days',today).command.end,'2026-12-21');
assert.equal(actionRoute('Generate a grocery list through Friday',today).command.start,today);
assert.equal(actionRoute('Create a grocery list for next week',today).command.start,'2026-12-21');
assert.ok(actionRoute('Create a grocery list for yesterday',today).error);
assert.ok(actionRoute('Generate a grocery list for next 20 days',today).error);
assert.equal(actionRoute('Show my grocery list',today),null);

assert.ok(actionRoute('Remind me to call dentist every Monday',today).error);
assert.equal(actionRoute('Delete my workouts',today).interpret,true);
assert.equal(actionRoute('Can you add up my calories?',today),null);
assert.equal(actionRoute('How many steps today?',today),null);
const comboRoute=new Function(router+code.split('// ACTION_ROUTER_START')[1].split('// ACTION_ROUTER_END')[0]+';return combinedActionCommand;')();
assert.deepEqual(comboRoute('Add eggs, milk, and bananas to my grocery list',today).command,{type:'batch_actions',commands:['eggs','milk','bananas'].map(name=>({type:'add_grocery',name}))});
assert.deepEqual(comboRoute('Add eggs to my groceries and log my lunch',today).command,{type:'batch_actions',commands:[{type:'add_grocery',name:'eggs'},{type:'log_meal',target:'Lunch',date:today,today}]});
assert.equal(comboRoute('Add eggs to my groceries; complete my habit Stretch',today).command.commands.length,2);
assert.equal(comboRoute('Add eggs and milk to my grocery list',today).interpret,true);
assert.equal(comboRoute('Should I add eggs and milk to my grocery list?',today),null);
assert.equal(comboRoute('I had rice and beans for lunch',today),null);
assert.equal(comboRoute('Add rice and beans for lunch and log it',today),null);
assert.ok(comboRoute('Add eggs to my groceries and remove lunch',today).error);
assert.equal(comboRoute('Add eggs to my groceries and delete my workouts',today).requireBatch,true);
assert.deepEqual(actionRoute('Complete my morning habits',today),{command:{type:'complete_habit_category',category:'morning',today}});
assert.deepEqual(actionRoute('Mark all my Morning habits as done today',today),{command:{type:'complete_habit_category',category:'Morning',today}});
assert.deepEqual(actionRoute('Complete my habit Drink water today',today),{command:{type:'complete_habit',title:'Drink water',today}});
assert.deepEqual(actionRoute('Mark habit Drink water as not done today',today),{command:{type:'miss_habit',title:'Drink water',today}});
assert.deepEqual(actionRoute('Mark Stretch habit as done',today),{command:{type:'complete_habit',title:'Stretch',today}});
assert.deepEqual(actionRoute('Mark Stretch as not done',today),{command:{type:'miss_habit',title:'Stretch',today}});
assert.deepEqual(actionRoute('Add screws to my hardware list',today),{command:{type:'add_custom_item',name:'screws',list:'hardware'}});
assert.deepEqual(actionRoute('Add screws to my custom Shopping list',today),{command:{type:'add_custom_item',name:'screws',list:'Shopping'}});
assert.deepEqual(actionRoute('Check off screws in my hardware list',today),{command:{type:'complete_custom_item',name:'screws',list:'hardware'}});
assert.deepEqual(actionRoute('Mark screws in my Hardware list as done',today),{command:{type:'complete_custom_item',name:'screws',list:'Hardware'}});
assert.ok(actionRoute('Mark morning habits as not done',today).error);
assert.ok(actionRoute('Add tape and screws to my hardware list',today).error);
assert.deepEqual(actionRoute('Log my lunch',today),{command:{type:'log_meal',target:'Lunch',date:today,today}});
assert.deepEqual(actionRoute('I ate my lunch',today),{command:{type:'log_meal',target:'Lunch',date:today,today}});
assert.deepEqual(actionRoute("Log yesterday's dinner",today),{command:{type:'log_meal',target:'Dinner',date:'2026-12-14',today}});
assert.deepEqual(actionRoute('Mark lunch as eaten today',today),{command:{type:'log_meal',target:'Lunch',date:today,today}});
assert.deepEqual(actionRoute('Log my lunch as eaten today',today),{command:{type:'log_meal',target:'Lunch',date:today,today}});
assert.deepEqual(actionRoute('Unlog my lunch',today),{command:{type:'unlog_meal',target:'Lunch',date:today,today}});
assert.deepEqual(actionRoute('Mark lunch as planned',today),{command:{type:'unlog_meal',target:'Lunch',date:today,today}});
assert.deepEqual(actionRoute('I skipped my afternoon snack',today),{command:{type:'remove_planned_meal',target:'Afternoon snack',date:today,today}});
assert.deepEqual(actionRoute('Remove my afternoon snack',today),{command:{type:'remove_planned_meal',target:'Afternoon snack',date:today,today}});
assert.deepEqual(actionRoute("Swap tonight's dinner for Chicken and rice",today),{command:{type:'swap_planned_meal',target:'Dinner',replacement:'Chicken and rice',date:today,today}});
assert.deepEqual(actionRoute('Replace dinner with saved meal Chicken and rice tomorrow',today),{command:{type:'swap_planned_meal',target:'Dinner',replacement:'Chicken and rice',date:'2026-12-16',today}});
assert.deepEqual(actionRoute('Plan Simple soup for breakfast tomorrow',today),{command:{type:'schedule_library_meal',replacement:'Simple soup',mealType:'Breakfast',date:'2026-12-16',today}});
assert.deepEqual(actionRoute('Add saved meal Simple soup to my lunch',today),{command:{type:'schedule_library_meal',replacement:'Simple soup',mealType:'Lunch',date:today,today}});
assert.deepEqual(actionRoute('Log meal Chicken wrap',today),{command:{type:'log_meal',target:'Chicken wrap',date:today,today}});
assert.ok(actionRoute('Log tomorrow’s lunch',today).error);
assert.ok(actionRoute("Swap today's dinner for Soup tomorrow",today).error);
assert.ok(actionRoute('Plan Soup for snack',today).error);
assert.ok(actionRoute('Log meal Chicken wrap and remove my dinner',today).error);
assert.equal(actionRoute('What meals are planned today?',today),null);
const newMeal=actionRoute("For dinner I had a carne asada burrito",today);
assert.deepEqual(newMeal,{command:{type:'log_described_meal',name:'carne asada burrito',mealType:'Dinner',date:today,today,nutrition:null,saveToLibrary:false,keepPlanned:false}});
const exactSnack=actionRoute('i had an afternoon snack of a wendys spicy chicken sandwhich and medium fries',today);
assert.deepEqual(exactSnack,{command:{type:'log_described_meal',name:'wendys spicy chicken sandwhich and medium fries',mealType:'Afternoon snack',date:today,today,nutrition:null,saveToLibrary:false,keepPlanned:false}});
assert.equal(actionRoute('Add burrito to lunch and log it',today).command.mealType,'Lunch');
assert.equal(actionRoute('I just had a burrito',today).interpret,true);
assert.deepEqual(actionRoute('Log set 2 of Bench press at 135 lb for 10 reps',today),{command:{type:'log_workout_set',exercise:'Bench press',setNumber:2,date:today,today,actuals:{weight:{value:135,unit:'lb'},reps:10}}});
assert.deepEqual(actionRoute('Log next set of Cable row',today),{command:{type:'log_workout_set',exercise:'Cable row',setNumber:null,date:today,today,actuals:null}});
assert.deepEqual(actionRoute('Unlog set 2 of Bench press yesterday',today),{command:{type:'unlog_workout_set',exercise:'Bench press',setNumber:2,date:'2026-12-14',today}});
assert.equal(actionRoute('Complete exercise Mobility session',today).command.type,'complete_exercise');
assert.equal(actionRoute('Mark exercise Mobility session as done',today).command.exercise,'Mobility session');
assert.equal(actionRoute('Unlog exercise Mobility session',today).command.type,'unlog_exercise');
assert.equal(actionRoute('Log bench press set 2 with 135 pounds',today).interpret,true);
assert.ok(actionRoute('Log set 1 of Bench press tomorrow',today).error);
assert.deepEqual(actionRoute('Swap exercise Bench press with Incline dumbbell press',today),{command:{type:'swap_exercise',exercise:'Bench press',replacement:'Incline dumbbell press',date:today,today}});
assert.equal(actionRoute('Replace exercise Bench press with Push-ups tomorrow',today).command.date,'2026-12-16');
assert.deepEqual(actionRoute('Skip exercise Bench press',today),{command:{type:'skip_exercise',exercise:'Bench press',date:today,today}});
assert.equal(actionRoute('Restore exercise Bench press',today).command.type,'restore_exercise');
assert.equal(actionRoute('Mark exercise Bench press as skipped',today).command.type,'skip_exercise');
assert.deepEqual(actionRoute('I finished my workout',today),{command:{type:'finish_workout',date:today,today}});
assert.deepEqual(actionRoute("Reopen yesterday's workout",today),{command:{type:'reopen_workout',date:'2026-12-14',today}});
assert.ok(actionRoute('Finish workout tomorrow',today).error);
assert.deepEqual(actionRoute('Add exercise Lateral raises to main workout',today).exerciseDraft,{exercise:'Lateral raises',section:'Lift',completionMode:null,sets:null,target:null,rest:null,trackingType:null,date:today});
assert.deepEqual(actionRoute('Add 3 sets of Lateral raises for 12 reps to main workout',today).exerciseDraft,{exercise:'Lateral raises',section:'Lift',completionMode:'sets',sets:3,target:'12 reps',rest:null,trackingType:null,date:today});
assert.deepEqual(actionRoute('Change exercise Bench press to 4 sets of 10 reps',today).command,{type:'edit_exercise_prescription',exercise:'Bench press',changes:{sets:4,target:'10 reps'},date:today,today});
assert.equal(actionRoute('Change exercise Bench press rest to 60 seconds',today).command.changes.rest,'60 seconds');
assert.deepEqual(actionRoute("Generate tomorrow's 45-minute push workout",today),{planRequest:{date:'2026-12-16',mode:'create'}});
assert.deepEqual(actionRoute("Replace today's workout with a 30-minute full body workout",today),{planRequest:{date:today,mode:'replace'}});
assert.ok(actionRoute('Plan a workout yesterday',today).error);
assert.equal(actionRoute('What is my workout today?',today),null);
assert.deepEqual(actionRoute('Generate a meal plan for tomorrow',today),{mealPlanRequest:{date:'2026-12-16',mealTypes:['Breakfast','Lunch','Afternoon snack','Dinner']}});
assert.deepEqual(actionRoute('Generate a meal plan for tomorrow using my meal library',today),{mealPlanRequest:{date:'2026-12-16',mealTypes:['Breakfast','Lunch','Afternoon snack','Dinner']}});
assert.deepEqual(actionRoute('Plan meals tomorrow based on what I ate this week',today),{mealPlanRequest:{date:'2026-12-16',mealTypes:['Breakfast','Lunch','Afternoon snack','Dinner']}});
assert.deepEqual(actionRoute("Replace tomorrow's dinner with something from my meal library",today),{mealPlanRequest:{date:'2026-12-16',mealTypes:['Dinner'],mode:'replace'}});
assert.deepEqual(actionRoute('Suggest a replacement dinner for tomorrow',today),{mealPlanRequest:{date:'2026-12-16',mealTypes:['Dinner'],mode:'replace'}});
assert.equal(actionRoute('Plan saved meal Simple soup for breakfast tomorrow',today).command.type,'schedule_library_meal');
assert.deepEqual(actionRoute('Generate a quick dinner for Friday',today),{mealPlanRequest:{date:'2026-12-18',mealTypes:['Dinner']}});
assert.equal(actionRoute('Plan Breakfast burrito for dinner tomorrow',today).command.type,'schedule_library_meal');
assert.deepEqual(actionRoute('Plan my meals for next week',today).mealPlanRequest,{date:'2026-12-21',end:'2026-12-27',mealTypes:['Breakfast','Lunch','Afternoon snack','Dinner']});
assert.deepEqual(actionRoute('Plan dinners today through Friday',today).mealPlanRequest,{date:today,end:'2026-12-18',mealTypes:['Dinner']});
assert.deepEqual(actionRoute('Plan lunches tomorrow through Friday',today).mealPlanRequest,{date:'2026-12-16',end:'2026-12-18',mealTypes:['Lunch']});
assert.ok(actionRoute('Plan meals for 10 days',today).error);
assert.equal(actionRoute('Plan meals tomorrow based on what I ate this week',today).mealPlanRequest.end,undefined);
assert.ok(actionRoute('Plan my meals yesterday',today).error);

const wendys=actionRoute("I had a Wendy's spicy chicken sandwich and medium fries",today);
assert.equal(wendys.described.name,"Wendy's spicy chicken sandwich and medium fries");assert.equal(wendys.described.mealType,'');
assert.equal(actionRoute('I ate a burrito for lunch yesterday',today).command.date,'2026-12-14');
assert.deepEqual(actionRoute('Unlog it',today,{title:'carne asada burrito',date:today}),{command:{type:'unlog_meal',target:'carne asada burrito',date:today,today}});
assert.deepEqual(actionRoute('Undo that meal log',today,{title:'carne asada burrito',date:today}),{command:{type:'unlog_meal',target:'carne asada burrito',date:today,today}});
assert.ok(actionRoute('Unlog it',today).error);
assert.deepEqual(actionRoute('Unlog carne asada burrito',today),{command:{type:'unlog_meal',target:'carne asada burrito',date:today,today}});


const order=['fitness','nutrition','activity','life','goals'];
 for(const [q,scope] of [['What are my saved meals?','meal_library'],['Find chicken in my meal library','meal_library'],['Show me my exercise library','training_library'],['What is on my grocery list?','lists'],['Show my packing list','lists'],['What is my bench press goal?','performance_goals'],['How tall am I?','profile'],['What are my nutrition preferences?','profile']]){assert.equal(chatRoute(q,opts).kind,'context',q);assert.deepEqual(plan(q,opts).scopes,[scope],q);}
assert.deepEqual(plan('How am I doing today?',opts).scopes,order);
assert.deepEqual(plan('How many steps today?',opts).scopes,['activity']);
assert.deepEqual(plan('How do meals and workouts look yesterday?',opts),{scopes:['fitness','nutrition'],date:'2026-12-14',unsupported:false});
assert.deepEqual(plan('How many more until I hit my goal?',{today,lastScopes:['activity'],lastDate:'2026-12-14'}),{scopes:['activity'],date:'2026-12-14',unsupported:false});
assert.deepEqual(plan('What is the capital of France?',opts).scopes,[]);
assert.deepEqual(plan('Compare my workouts yesterday and today',opts),{scopes:['fitness'],date:'2026-12-14',endDate:'2026-12-15',unsupported:false});
assert.deepEqual(plan('What did I do last week?',opts),{scopes:order,date:'2026-12-07',endDate:'2026-12-13',unsupported:false});
assert.deepEqual(plan('What is my workout for tomorrow?',opts),{scopes:['fitness'],date:'2026-12-16',unsupported:false});
assert.deepEqual(plan('What about tomorrow?',{...opts,lastScopes:['fitness'],lastDate:'2026-12-15'}),{scopes:['fitness'],date:'2026-12-16',unsupported:false});
assert.deepEqual(plan('Compare my meals today and tomorrow',opts),{scopes:['nutrition'],date:today,endDate:'2026-12-16',unsupported:false});
assert.deepEqual(plan('What is my workout for 2026-12-17?',opts),{scopes:['fitness'],date:'2026-12-17',endDate:'2026-12-17',unsupported:false});
assert.deepEqual(plan('What are my meals for the rest of the week?',opts),{scopes:['nutrition'],date:today,endDate:'2026-12-20',unsupported:false});
assert.deepEqual(plan('What is my workout progress last month?',opts),{scopes:['fitness'],date:'2026-11-01',endDate:'2026-11-30',unsupported:false});
assert.deepEqual(plan('What do I need to accomplish before the weekend?',opts),{scopes:['life'],date:today,endDate:'2026-12-18',unsupported:false});
assert.deepEqual(plan('Am I on track with my goals?',opts),{scopes:['fitness','activity','life','goals'],date:'2026-12-14',endDate:today,unsupported:false});
assert.equal(plan('Show my workouts for the last 90 days',opts).unsupported,true);
assert.equal(chatRoute('What do I need to accomplish before the weekend?',opts).kind,'context');
assert.equal(chatRoute('What are some good workouts for beginners?',opts).kind,'general');
const contextOpts={...opts,lane:'context',lastScopes:['fitness'],lastDate:today};
assert.deepEqual(chatRoute('Tomorrow?',contextOpts),{kind:'context',plan:{scopes:['fitness'],date:'2026-12-16',unsupported:false}});
assert.deepEqual(chatRoute('Friday?',contextOpts),{kind:'context',plan:{scopes:['fitness'],date:'2026-12-18',endDate:'2026-12-18',unsupported:false}});
assert.deepEqual(chatRoute('How about last Friday?',contextOpts),{kind:'context',plan:{scopes:['fitness'],date:'2026-12-11',unsupported:false}});
assert.deepEqual(chatRoute('Compare with yesterday',contextOpts),{kind:'context',plan:{scopes:['fitness'],date:'2026-12-14',endDate:today,unsupported:false}});
assert.equal(chatRoute('How many meals last week?',opts).kind,'context');
assert.equal(chatRoute('What is it like to start a business?',contextOpts).kind,'general');
assert.equal(chatRoute('Tomorrow?',opts).kind,'general');
assert.equal(chatRoute('Can you explain it?',contextOpts).kind,'context');
assert.equal(chatRoute('Was that good?',contextOpts).kind,'context');
assert.equal(chatRoute('How often?',contextOpts).kind,'context');
assert.equal(chatRoute('What did I do last Monday?',opts).plan.date,'2026-12-07');
class El{
 constructor(id='',tag='div'){this.id=id;this.tag=tag;this.children=[];this.dataset={};this.hidden=false;this.disabled=false;this.value='';this._text='';this.handlers={};this.validity={valid:true};this.attributes={};this.className='';this.parent=null;this.style={};this._scrollTop=0;this.clientHeight=0;this.scrollHeight=0;this.offsetHeight=0;this.scrolls=[];}
 addEventListener(n,f){this.handlers[n]=f;}append(...nodes){for(const n of nodes){n.parent=this;this.children.push(n);}this.reflow();}
 reflow(){if(!this.geometry)return;let h=0;for(const n of this.children){n.absoluteTop=h;n.offsetHeight=n.textContent.length>1000?760:48;h+=n.offsetHeight;}this.scrollHeight=h;this.scrollTop=this.scrollTop;}
 get scrollTop(){return this._scrollTop;}set scrollTop(v){this._scrollTop=this.geometry?Math.min(Math.max(0,v),Math.max(0,this.scrollHeight-this.clientHeight)):v;}
 getBoundingClientRect(){return {top:this.parent?.geometry?(this.absoluteTop||0)-this.parent.scrollTop:0};}
 scrollIntoView(options){this.scrolls.push(options);}
 remove(){if(this.parent){this.parent.children=this.parent.children.filter(n=>n!==this);this.parent.reflow();}}
 replaceChildren(...nodes){this.children=[];this._text='';this.append(...nodes);}
 setAttribute(k,v){this.attributes[k]=v;}removeAttribute(k){delete this.attributes[k];delete this[k];}
 querySelectorAll(s){return s==='.turn'?this.children.filter(n=>n.className.split(' ').includes('turn')):[];}
 set textContent(v){this._text=String(v);this.children=[];}get textContent(){return this._text+this.children.map(x=>x.textContent).join('');}
}
(async()=>{
 const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
 const els=Object.fromEntries(ids.map(id=>[id,new El(id)]));
 const searchScopes=['meal_library','training_library','lists','performance_goals','profile'];
 const choices=[...order,...searchScopes].map(s=>Object.assign(new El(s,'input'),{value:s,checked:false}));
 const starters=['How am I doing today?','What is my workout today?'].map(s=>{const b=new El('','button');b.textContent=s;return b;});
 const doc={getElementById:id=>{assert.ok(els[id],'Missing '+id);return els[id];},createElement:tag=>new El('',tag),createTextNode:s=>{const e=new El('','#text');e.textContent=s;return e;},querySelectorAll:s=>s==='#scope-choice input'?choices:s==='[data-starter]'?starters:[]};
 let focusFixtureOn=false,focusGate=null,coachHandoffResult=null,coachHandoffGate=null;let listener,requests=[],stale=false,actionFailure='',actionStale=false,estimateFailure=false,planPreviewExists=false,planContextStale=false,mealPlanFilled=false,mealContextStale=false;
 const autoName='basecampIntelligenceAutomations';let autoMockGate=null;
 const baseAuto={timeZone:'America/Denver',workout:{enabled:false,days:[1,2,3,4,5],hour:6,message:'',history:false},meals:{enabled:false,days:[0],hour:17,message:'',weekly:true,mealTypes:['Dinner'],history:false},focus:{enabled:false,hour:7,scopes:[]}};
 let autoMockState={mode:'automations-v1',revision:0,config:baseAuto,runs:{}};
 const previewName='basecampIntelligenceContextGroup',modelName='basecampIntelligenceContextual',chatName='basecampIntelligenceChat',handoffName='basecampIntelligenceHandoff',actionPreview='basecampIntelligenceActionPreview',actionConfirm='basecampIntelligenceActionConfirm',estimateName='basecampIntelligenceMealEstimate',intentName='basecampIntelligenceInterpretIntent',planName='basecampIntelligenceWorkoutPlan',planContextName='basecampIntelligenceWorkoutPlanContext',mealPlanName='basecampIntelligenceMealPlan',mealContextName='basecampIntelligenceMealPlanContext';
 const continueName='basecampIntelligenceContinueChat',refineName='basecampIntelligenceRefinePlan';let refineFails=false,chatFails=false,chatAnswer=null,chatGate=null,expandedContext=false;
 const mock=(f,n,options)=>{assert.ok([autoName,previewName,modelName,chatName,handoffName,actionPreview,actionConfirm,estimateName,intentName,planName,planContextName,mealPlanName,mealContextName,continueName,refineName].includes(n),'Wrong callable name: '+n);assert.equal(options.timeout,[mealPlanName,refineName].includes(n)?125000:n===handoffName?50000:[planName,chatName,modelName,continueName].includes(n)?65000:35000);return async payload=>{
  requests.push({name:n,payload:structuredClone(payload)});
  if(payload.preferences){
   assert.ok([chatName,modelName,continueName,planName,mealPlanName,refineName].includes(n),'Preferences attached to non-answer endpoint');
   const {preferences,...rest}=payload;assert.equal(preferences.consent,'preferences-v1');assert.ok(preferences.items.length>0);payload=rest;
  }
  if(n===autoName){
   if(autoMockGate)await autoMockGate;
   if(payload.op==='save'){assert.equal(payload.consent,'automation-v1');assert.equal(payload.revision,autoMockState.revision);autoMockState={...autoMockState,revision:autoMockState.revision+1,config:structuredClone(payload.config),runs:{}};}
   if(payload.op==='dismiss'){delete autoMockState.runs[payload.kind];}
   return {data:structuredClone(autoMockState)};
  }
  if(n===continueName){assert.deepEqual(Object.keys(payload).sort(),['consent','localToday','messages','receipt']);assert.equal(payload.consent,'receipt-chat-v1');return {data:{mode:'live-receipt-chat',text:'We can compare the confirmed option and another one.'}};}
  if(n===refineName){
   assert.deepEqual(Object.keys(payload).sort(),['consent','draft','message','originalRequest']);assert.equal(payload.consent,'refine-plan-v1');
   if(refineFails){refineFails=false;throw {code:'functions/unavailable'};}
   const c=structuredClone(payload.draft);
   if(c.type==='plan_workout')c.exercises[0].name='Easy stationary bike';
   else if(c.type==='plan_weekly_meals')c.days[0].meals[0].name='Revised meal';
   else c.meals[0].name='Revised meal';
   return {data:{mode:'refined-plan-draft',result:{kind:'plan',command:c}}};
  }
  if(n===handoffName){
   assert.deepEqual(Object.keys(payload).sort(),['anchorDate','consent','lane','messages',...(payload.lane==='continuation'?['receipt']:[]),'today']);assert.equal(payload.consent,'conversation-handoff-v1');assert.ok(payload.messages.length>=3);
   const final=payload.messages.at(-1).text;
   if(payload.messages[0].text.startsWith('Coach me on my last 7 days')&&coachHandoffResult){assert.equal(payload.messages.length,3);assert.equal(payload.anchorDate,payload.today);if(coachHandoffGate)await coachHandoffGate;return {data:{mode:'conversation-handoff',result:coachHandoffResult}};}
   if(final==='Add those habits')return {data:{mode:'conversation-handoff',result:{kind:'action',command:{type:'batch_actions',commands:['Stretch','Read'].map(title=>({type:'add_habit',title,date:payload.today,today:payload.today,frequency:'days',interval:1,days:[],time:'',category:'Uncategorized'}))}}}};
   if(final==='Apply the change you just suggested.')return {data:{mode:'conversation-handoff',result:{kind:'action',command:{type:'add_grocery',name:'apples'}}}};
   if(final==='Go with that option')return {data:{mode:'conversation-handoff',result:{kind:'clarify',reason:'replacement'}}};
   if(final==="Let's plan that")return {data:{mode:'conversation-handoff',result:{kind:'workout_plan_request',date:payload.today,mode:'create',request:'Generate a 45-minute push workout with dumbbells'}}};
   if(final==='Use that recipe')return {data:{mode:'conversation-handoff',result:{kind:'conversation'}}};
   return {data:{mode:'conversation-handoff',result:{kind:'action',command:{type:'swap_exercise',exercise:'Bench press',replacement:'Dumbbell bench press',date:payload.today,today:payload.today}}}};
  }
  if(n===chatName){if(chatGate)await chatGate;if(chatFails){chatFails=false;throw {code:'functions/unavailable'};}assert.deepEqual(Object.keys(payload).sort(),['consent','localToday','messages']);assert.equal(payload.consent,'general-chat-v1');return {data:{mode:'live-general-chat',text:chatAnswer??'**General advice** <img src=x>\n- A useful comparison'}};}

  if(n===mealContextName){
   assert.deepEqual(Object.keys(payload).sort(),['date',...(payload.end?['end']:[]),'mealTypes',...(payload.mode?['mode']:[]),'review','scopes','today']);assert.equal(payload.review,true);
   return {data:{mode:'meal-context-review',digest:'b'.repeat(64),context:{schema:'basecamp-meal-context-v1',date:payload.date,today:payload.today,mealTypes:payload.mealTypes,...(payload.end?{end:payload.end}:{}),...(payload.mode?{mode:payload.mode}:{}),groups:payload.scopes.map(scope=>({category:{library:'Saved meals',history:'Recent logged meals',schedule:payload.end?'Meals on selected dates':'Meals on selected date'}[scope],rows:[{label:'Saved meal <img src=x>',value:'Greek yogurt · Ingredients: berries'},...(scope==='library'?[{label:'Greek yogurt',value:'Ingredients: berries',reuse:true}]:[])],limitations:['No nutrition totals']}))}}};
  }
  if(n===mealPlanName){
   if(payload.consent==='daily-meal-context-v1'){
    assert.deepEqual(Object.keys(payload).sort(),['consent','date','digest',...(payload.end?['end']:[]),'mealTypes','message',...(payload.mode?['mode']:[]),'scopes','today']);assert.equal(payload.digest,'b'.repeat(64));
    if(mealContextStale){mealContextStale=false;throw {code:'functions/failed-precondition',message:'Your meal context changed after review. Review the updated records before generating.'};}
   }else{assert.deepEqual(Object.keys(payload).sort(),['consent','date',...(payload.end?['end']:[]),'mealTypes','message',...(payload.mode?['mode']:[]),'today']);assert.equal(payload.consent,'daily-meal-plan-v1');}
   const meals=payload.mealTypes.map(mealType=>payload.mode==='replace'&&payload.scopes?.includes('library')?{mealType,savedMeal:'Greek yogurt'}:({mealType,name:'Generated '+mealType,recipe:{servings:2,portion:1,ingredients:[{name:'Rice <img src=x>',quantity:1,unit:'cup',category:'Bread & grains'}],instructions:'Cook and serve.'}}));
   if(payload.end){
    const days=Array.from({length:(Date.parse(payload.end)-Date.parse(payload.date))/86400000+1},(_,i)=>({date:new Date(Date.parse(payload.date)+86400000*i).toISOString().slice(0,10),meals:payload.mealTypes.map(mealType=>payload.scopes?.includes('library')?{mealType,savedMeal:'Greek yogurt'}:{mealType,name:'Weekly '+mealType,recipe:{servings:2,portion:1,ingredients:[{name:'Rice',quantity:1,unit:'cup',category:'Bread & grains'}],instructions:'Cook and serve.'}})}));
    return {data:{mode:'meal-plan-draft',result:{kind:'plan',command:{type:'plan_weekly_meals',date:payload.date,end:payload.end,today:payload.today,mode:payload.mode||'fill',days}}}};
   }
   return {data:{mode:'meal-plan-draft',result:{kind:'plan',command:{type:payload.mode==='replace'?'replace_planned_meals':'plan_meals',today:payload.today,date:payload.date,meals}}}};
  }
  if(n===planContextName){
   assert.deepEqual(Object.keys(payload).sort(),['date','mode','review','scopes','today']);assert.equal(payload.review,true);
   return {data:{mode:'workout-context-review',digest:'a'.repeat(64),context:{schema:'basecamp-workout-context-v1',date:payload.date,today:payload.today,mode:payload.mode,groups:payload.scopes.map(s=>({category:s==='history'?'Recent training':'Saved training schedule',rows:[{label:'Bench press',value:'135 lb · 10 reps <img src=x>'}],limitations:['No notes']}))}}};
  }
  if(n===planName){
   if(payload.consent==='workout-plan-context-v1'){assert.deepEqual(Object.keys(payload).sort(),['consent','date','digest','message','mode','scopes','today']);assert.equal(payload.digest,'a'.repeat(64));if(planContextStale){planContextStale=false;throw {code:'functions/failed-precondition',message:'Your workout context changed after review. Review the updated records before generating.'};}}
   else{assert.deepEqual(Object.keys(payload).sort(),['consent','date','message','mode','today']);assert.equal(payload.consent,'workout-plan-v1');}
   const exercises=[{name:'Easy treadmill walk',block:'Warmup',sets:1,reps:'5 min',rest:'—',trackingType:'duration',completionMode:'single',superset:''},{name:'Bench press',block:'Lift',sets:3,reps:'10 reps',rest:'60 sec',trackingType:'weight_reps',completionMode:'sets',superset:'Superset A'},{name:'Cable row',block:'Lift',sets:3,reps:'10 reps',rest:'60 sec',trackingType:'weight_reps',completionMode:'sets',superset:'Superset A'}];
   return {data:{mode:'workout-draft',result:{kind:'plan',command:{type:'plan_workout',date:payload.date,today:payload.today,mode:payload.mode,title:'Generated workout',exercises}}}};
  }
  if(n===intentName){
   assert.deepEqual(Object.keys(payload).sort(),['consent','message','today']);assert.equal(payload.consent,'intent-route-v1');
   const habit=(title,category='Morning')=>({type:'add_habit',title,date:payload.today,today:payload.today,frequency:'days',interval:1,days:[],time:'',category});
   if(payload.message==='Create a daily habit to stretch')return {data:{mode:'intent-route',result:{kind:'action',command:habit('Stretch')}}};
   if(payload.message==='Create a routine with Stretch and Read')return {data:{mode:'intent-route',result:{kind:'action',command:{type:'batch_actions',commands:[habit('Stretch'),habit('Read','Night')]}}}};
   if(payload.message==='Put incline walking in my workout')return {data:{mode:'intent-route',result:{kind:'exercise_draft',draft:{exercise:'Incline walking',section:null,completionMode:null,sets:null,target:null,rest:null,trackingType:null,date:payload.today}}}};
   if(payload.message==='Delete my workouts')return {data:{mode:'intent-route',result:{kind:'unsupported',domain:'fitness'}}};
   if(payload.message==='Please record my dinner: burrito')return {data:{mode:'intent-route',result:{kind:'described_meal',command:{type:'log_described_meal',name:'burrito',mealType:'Dinner',date:payload.today,today:payload.today,nutrition:null,saveToLibrary:false,keepPlanned:false}}}};
   if(payload.message==='Put eggs on my grocery list')return {data:{mode:'intent-route',result:{kind:'action',command:{type:'add_grocery',name:'eggs'}}}};
   if(payload.message==='Add eggs and milk to my grocery list')return {data:{mode:'intent-route',result:{kind:'action',command:{type:'batch_actions',commands:[{type:'add_grocery',name:'eggs'},{type:'add_grocery',name:'milk'}]}}}};
   if(payload.message==='Add eggs to my groceries and delete my workouts')return {data:{mode:'intent-route',result:{kind:'action',command:{type:'add_grocery',name:'eggs'}}}}; // partial model proposal must never proceed
   throw Error('Unexpected intent request');
  }
  if(n===estimateName){if(estimateFailure){estimateFailure=false;throw {code:'functions/unavailable'};}return {data:{mode:'meal-estimate',nutrition:{source:'estimated',calories:850,protein:30,carbs:80,fat:40}}};}
  if(n===actionPreview){
   const wf=payload.command.type==='meal_workflow',ww=payload.command.type==='workout_workflow',c=wf||ww?payload.command.plan:payload.command,batch=c.type==='complete_habit_category',summary={type:c.type,title:batch?'Morning habits':c.title||c.name,list:c.list||(c.type==='add_grocery'?'Groceries':c.type.includes('habit')?'Habits':'To-Dos'),detail:c.date||'Other · unchecked'};
   if(c.type==='add_habit'){summary.detail='Every day · no notification';summary.rows=[{label:'Starts',value:c.date},{label:'Repeat',value:'Every day'}];}
   if(c.type==='batch_actions'){
    summary.title=c.commands.length+' changes';summary.list='Basecamp';summary.detail='All or none';summary.actions=c.commands.map(x=>({type:x.type,title:x.name||x.title||x.target||x.exercise,list:x.type==='add_grocery'?'Groceries':x.type==='log_meal'?'Nutrition':x.type.includes('habit')?'Habits':'To-Dos',detail:'Confirmed target <img src=x>',...(x.type==='log_meal'?{rows:[{label:'Meal',value:x.target}]}:{})}));
   }
   if(c.type==='plan_groceries'||wf){
    const c=wf?{start:payload.command.plan.date,end:payload.command.plan.end||payload.command.plan.date,exclude:payload.command.exclude}:payload.command;
    summary.title='Groceries from planned meals';summary.list='Groceries';summary.detail=c.start+' – '+c.end;
    summary.coverage={recipes:2,prepared:1,eaten:1};summary.missingMeals=[{name:'Meal <img src=x>',date:c.start,reason:'No usable structured recipe'}];
    summary.groceryRows=[{name:'Rice',category:'Bread & grains',qty:'400 g',kind:c.exclude.includes('rice')?'skip':'add',sources:2,mixed:false,existing:[],matchCount:0},{name:'Beans',category:'Produce',qty:'2 cups',kind:c.exclude.includes('beans')?'skip':'add',sources:1,mixed:false,existing:[],matchCount:0},{name:'Eggs',category:'Dairy & eggs',qty:'2 pieces',kind:'keep',sources:1,mixed:false,existing:[{qty:'6 pieces',checked:true}],matchCount:1}];
   }
   if(batch)summary.items=[{title:'Stretch',detail:'07:00'},{title:'Drink water <img src=x>',detail:''}];
   if(['log_meal','unlog_meal','remove_planned_meal','swap_planned_meal','schedule_library_meal'].includes(c.type)){
    summary.title=c.replacement||'Saved '+c.target;summary.list='Nutrition';summary.detail=c.date+' · '+(c.target||c.mealType);
    summary.rows=[{label:'Recorded nutrition',value:'430 kcal · 35 g protein <img src=x>'}];
    if(c.type==='swap_planned_meal')summary.rows.unshift({label:'Replace',value:'Old dinner'});
   }

   if(['log_workout_set','unlog_workout_set','complete_exercise','unlog_exercise'].includes(c.type)){summary.title=c.exercise;summary.list='Train';summary.detail=c.date+' · Set '+(c.setNumber??1);summary.rows=[{label:'Set',value:String(c.setNumber??1)},{label:'Actuals',value:c.actuals?.weight?.value?c.actuals.weight.value+' '+c.actuals.weight.unit+' · '+c.actuals.reps+' reps':'No new actuals'}];}
   if(['skip_exercise','restore_exercise','swap_exercise','finish_workout','reopen_workout'].includes(c.type)){summary.title=c.replacement||c.exercise||'Upper body';summary.list='Train';summary.detail=c.date+' · '+c.type;summary.rows=[{label:'Change',value:c.type==='swap_exercise'?'Replace '+c.exercise:c.type==='finish_workout'?'Unchecked sets stay unchecked':'Existing values kept'}];}
   if(['add_exercise','edit_exercise_prescription'].includes(c.type)){summary.title=c.exercise;summary.list='Train';summary.detail=c.date+' · '+c.type;summary.rows=[{label:'Prescription',value:c.type==='add_exercise'?c.sets+' sets · '+c.target:(c.changes.sets||3)+' sets · '+(c.changes.target||'original target')}];}
   if(c.type==='plan_weekly_meals'){
    summary.title='Weekly meal plan';summary.list='Nutrition';summary.detail=c.date+' – '+c.end;
    summary.rows=[{label:'Existing meals',value:'Protected meals kept.'}];
    summary.days=c.days.map((d,i)=>({date:d.date,meals:d.meals.map(m=>i===0?{mealType:m.mealType,kind:'keep',name:'Existing meal',recipe:null,detail:'Existing meal kept'}:{mealType:m.mealType,kind:c.mode==='replace'?'replace':'add',name:m.savedMeal||m.name,source:m.savedMeal?'library':'generated',recipe:m.recipe||{servings:2,portion:1,ingredients:[{name:'Berries',quantity:2,unit:'cup',category:'Produce'}],instructions:'Mix.'},previous:'Original meal',detail:'Reviewed proposed meal',...(m.savedMeal?{nutrition:[{label:'Recorded nutrition',value:'400 kcal'}],notes:'Saved notes <img src=x>'}:{})})}));
   }
   if(['plan_meals','replace_planned_meals'].includes(c.type)){
    if(mealPlanFilled){mealPlanFilled=false;throw {code:'functions/already-exists',message:'All selected meal types already have meals. Choose a different date or edit them in Nutrition.'};}
    summary.title='Meal plan';summary.list='Nutrition';summary.detail=c.date+' · New meals';summary.rows=[{label:'Existing meals',value:'All existing meals stay unchanged.'}];
    summary.meals=c.meals.map((m,i)=>m.savedMeal?{mealType:m.mealType,kind:c.type==='replace_planned_meals'?'replace':'add',name:m.savedMeal,source:'library',previous:'Original dinner',recipe:{servings:2,portion:1,ingredients:[{name:'Berries',quantity:1,unit:'cup',category:'Produce'}],instructions:'Mix and serve.'},detail:'Replace unlogged planned meal',nutrition:[{label:'Recorded nutrition',value:'430 kcal · 25 g protein'}],notes:'Saved notes <img src=x>'}:({...m,kind:i===0&&c.meals.length>1?'keep':c.type==='replace_planned_meals'?'replace':'add',previous:'Original dinner',name:i===0&&c.meals.length>1?'Existing breakfast':m.name,recipe:i===0&&c.meals.length>1?null:m.recipe,detail:i===0&&c.meals.length>1?'Existing meal kept':'Add as planned'}));
   }
   if(c.type==='plan_workout'){
    if(planPreviewExists&&c.mode==='create'){planPreviewExists=false;throw {code:'functions/already-exists',message:'A workout is already saved on that date. Choose Replace unstarted workout to review a replacement.'};}
    summary.title=c.title;summary.list='Train';summary.detail=c.date+' · '+(c.mode==='replace'?'Replace workout':'New workout');summary.replacement=c.mode==='replace';summary.rows=[{label:'Change',value:summary.replacement?'Replace unstarted workout: Original workout':'Create new workout'}];
    summary.exercises=c.exercises.map(e=>({title:e.name,section:e.block==='Warmup'?'Warm-up & mobility':'Main workout',group:e.superset,detail:e.sets+' sets · '+e.reps+' · '+e.rest}));
   }
   if(c.type==='log_described_meal'){summary.title=c.name;summary.list='Nutrition';summary.detail=c.date+' · '+c.mealType+' · add and log as eaten';summary.rows=[{label:'Recorded nutrition',value:c.nutrition?.source==='estimated'?'850 kcal · AI estimate':c.nutrition?.source==='user-provided'?'User-provided values':'Not recorded'}];const name=c.name.toLowerCase();if(['chicken rice bowl from chipotle','rice with chicken','chicken and rice','spicy chicken sandwich and medium fry from chik fil a','homemade turkey pasta','homemade vegetable stew'].includes(name)){summary.mealResolution={kind:name==='chicken and rice'?'saved':'new',matches:name==='rice with chicken'?[{kind:'saved',name:'Chicken and rice',nutrition:'620 kcal · 45 g protein'}]:[],needsDetails:name==='chicken rice bowl from chipotle',canEstimate:name!=='chicken and rice'&&!c.nutrition};if(name.includes('spicy chicken sandwich'))summary.mealResolution.reference={reference:{catalog:'chick-fil-a',url:'https://www.chick-fil-a.com/nutrition-allergens',items:['spicy chicken sandwich','medium fries']},nutrition:{source:'estimated',calories:870,protein:33,carbs:89,fat:42}};}}
   if(ww){summary.type='workout_workflow';summary.list='Basecamp';summary.actions=payload.command.actions.map(x=>({type:x.type,title:x.title||x.name||x.target,list:x.type.includes('habit')?'Habits':x.type==='add_grocery'?'Groceries':'To-Dos',detail:x.type==='add_task'?x.date+' — no notification':'Exact reviewed target'}));}
   if(wf){summary.type='meal_workflow';summary.title='Meal plan and groceries';summary.list='Basecamp';summary.task=payload.command.task?{title:payload.command.task.title,date:payload.command.task.date}:null;if(summary.task)summary.rows.push({label:'To-do',value:summary.task.title+' — '+summary.task.date+' (no notification)'});}
   return {data:{mode:'action-review-only',reviewId:'12345678-1234-4234-9234-123456789abc',summary,expiresAt:1234567890}};
  }
  if(n===actionConfirm){if(actionFailure){const code=actionFailure;actionFailure='';throw {code,message:code.endsWith('failed-precondition')?'The target changed after review. Ask again before confirming.':'Unavailable'};}return {data:{mode:'action-committed',replayed:false}};}
  if(n===previewName&&focusFixtureOn&&payload.endDate){if(focusGate)await focusGate;return {data:{mode:'context-review-only',date:payload.date,endDate:payload.endDate,contexts:payload.scopes.map(scope=>({scope,digest:'a'.repeat(64),context:{date:payload.date,endDate:payload.endDate,category:scope,limitations:[],rows:scope==='life'?[{label:'Upcoming task <img src=x>',value:'Task · '+payload.date+' · pending'}]:scope==='fitness'?[{label:payload.date,value:'Upper body · planned · 0/8 checked'}]:[]} }))}};}
   if(n===previewName&&focusFixtureOn&&!payload.endDate){if(focusGate)await focusGate;return {data:{mode:'context-review-only',date:payload.date,contexts:focusFixture(payload.scopes,payload.date).map(v=>({...v,digest:'a'.repeat(64),context:{...v.context,category:v.scope}}))}};}
  if(n===previewName)return {data:{mode:'context-review-only',date:payload.date,...(payload.endDate?{endDate:payload.endDate}:{}),contexts:payload.scopes.map(scope=>({scope,digest:(order.includes(scope)?String(order.indexOf(scope)+1):'a').repeat(64),context:{category:scope,date:payload.date,...(payload.endDate?{endDate:payload.endDate}:{}),rows:[{label:'Sample',value:'5120 <img src=x>'}],limitations:['Partial day.']}}))}};
  if(stale){stale=false;throw {code:'functions/failed-precondition',message:'Your Basecamp records changed after review. Review the updated data before sending.'};}
  return {data:{mode:'live-contextual',text:chatAnswer??'**Sample reply** <img src=x>',...(expandedContext?{historyVersion:'expanded-v1'}:{})}};
 }};
 const deviceStorage=new Map(),storageWrites=[];let storageFailure=false;
 const localStore={getItem:k=>deviceStorage.get(k)??null,setItem:(k,v)=>{if(storageFailure)throw Error('Quota');storageWrites.push(['set',k]);deviceStorage.set(k,v);},removeItem:k=>{if(storageFailure)throw Error('Quota');storageWrites.push(['remove',k]);deviceStorage.delete(k);}};
 const copied=[];let clipboardFails=false;const nav={clipboard:{writeText:async text=>{if(clipboardFails)throw Error('Denied');copied.push(text);}}};
 let returnBack=0;const windowMock={location:{search:'?from=fitness',href:'https://example.test/Basecamp/intelligence-6.1.12.html?from=fitness'},history:{length:2,back:()=>{returnBack++;}},addEventListener:()=>{}};doc.referrer='https://example.test/Basecamp/alpha.html?section=fitness';
 const names=['window','navigator','localStorage','document','initializeApp','getAuth','GoogleAuthProvider','signInWithPopup','signInWithRedirect','getRedirectResult','onAuthStateChanged','signOut','setPersistence','browserSessionPersistence','getFunctions','httpsCallable'];
 const args=[windowMock,nav,localStore,doc,()=>({}),()=>({}),class{},async()=>listener({uid:'test'}),async()=>{},async()=>null,(_a,cb)=>{listener=cb;cb(null)},async()=>listener(null),async()=>{}, {},()=>({}),mock];
 await new (Object.getPrototypeOf(async function(){}).constructor)(...names,code)(...args);
 const click=async id=>{await els[id].handlers.click();};
 const ask=async q=>{els.question.value=q;els.question.handlers.input();els.composer.handlers.submit({preventDefault(){}});await new Promise(r=>setImmediate(r));};
 const reviews=()=>requests.filter(r=>r.name===previewName);
 const models=()=>requests.filter(r=>r.name===modelName);
 assert.equal(els.question.disabled,true);assert.equal(els['intro-heading'].textContent,'How can I help with your training?');assert.equal(els['return-alpha'].textContent,'Back to Fitness');assert.equal(els['return-alpha'].href,'./alpha.html?build=11.1&section=fitness');assert.equal(starters[0].textContent,'What is my workout today?');assert.equal(requests.length,0);
 let preventedReturn=false;els['return-alpha'].handlers.click({button:0,preventDefault:()=>{preventedReturn=true;}});assert.equal(returnBack,1);assert.equal(preventedReturn,true);
 doc.referrer='https://outside.test/alpha.html?section=fitness';els['return-alpha'].handlers.click({button:0,preventDefault:()=>{throw Error('Unexpected history navigation');}});assert.equal(returnBack,1);
 await ask('How am I doing today?');assert.equal(requests.length,0);
 await click('sign-in');await ask('How am I doing today?');
 assert.equal(reviews().length,1);assert.equal(models().length,0);assert.deepEqual(reviews()[0].payload.scopes,order);assert.deepEqual(Object.keys(reviews()[0].payload).sort(),['date','review','scopes']);
 assert.ok(els['context-list'].textContent.includes('<img src=x>'));assert.equal(els.approve.disabled,false);
 await click('approve');assert.equal(models().length,1);assert.deepEqual(Object.keys(models()[0].payload).sort(),['consent','date','digests','localToday','messages','scopes']);assert.equal(models()[0].payload.localToday,new Function(router+';return localDay(new Date());')());
 assert.equal(models()[0].payload.messages.length,1);assert.equal(models()[0].payload.consent,'context-chat-v1');assert.equal(els['approved-bar'].hidden,false);assert.ok(els.log.textContent.includes('<img src=x>'));
 await ask('How many steps today?');assert.equal(reviews().length,1);assert.deepEqual(models().at(-1).payload.scopes,['activity']);assert.equal(models().at(-1).payload.messages.length,3);
 await ask('How many more until I hit my goal?');assert.equal(reviews().length,1);assert.deepEqual(models().at(-1).payload.scopes,['activity']);
 // A legacy backend never receives an expanded request; a successful capability
 // response enables the longer window. Long replies remain bounded, whole pairs
 // roll off, and the user's newest turn always remains last.
 for(let i=0;i<5;i++)await ask('How many steps today?');
 assert.equal(models().at(-1).payload.messages.length,9);
 expandedContext=true;
 await ask('How many steps today?');
 for(let i=0;i<8;i++)await ask('How many steps today?');
 assert.equal(models().at(-1).payload.messages.length,15);
 chatAnswer='x'.repeat(6500);
 for(let i=0;i<5;i++)await ask('How many steps today?');
 let expanded=models().at(-1).payload.messages;
 assert.ok(expanded.some(m=>m.role==='assistant'&&m.text.length===6500));
 assert.ok(expanded.reduce((n,m)=>n+m.text.length,0)<=24000);
 assert.equal(expanded.at(-1).role,'user');
 chatAnswer=null;
 expandedContext=false;
 await ask('How many steps today?');
 await ask('How many steps today?');
 assert.ok(models().at(-1).payload.messages.length<=9);
 assert.ok(models().at(-1).payload.messages.every(m=>m.role!=='assistant'||m.text.length<=4000));

 await click('clear');assert.equal(els['approved-rows'].children.length,0);assert.equal(els.log.children.length,0);
 await ask('How many steps today?');await click('approve');const m=models().length,r=reviews().length;
 await ask('What meals are planned today?');assert.equal(models().length,m);assert.equal(reviews().length,r+1);assert.deepEqual(reviews().at(-1).payload.scopes,['nutrition']);
 await click('approve');assert.equal(models().at(-1).payload.messages.length,1);assert.deepEqual(models().at(-1).payload.scopes,['nutrition']);
 await ask('What meals were planned yesterday?');assert.equal(els['review-flow'].hidden,false);const when=reviews().at(-1).payload.date;assert.notEqual(when,reviews().at(-2).payload.date);
 choices[0].checked=true;choices[0].handlers.change();assert.equal(els.approve.disabled,true);assert.equal(els['context-list'].children.length,0);await click('refresh-review');assert.deepEqual(reviews().at(-1).payload.scopes,['fitness','nutrition']);await click('cancel-review');assert.equal(els['approved-bar'].hidden,false);
 await click('view-context');assert.equal(els['context-view'].hidden,false);
 stale=true;await ask('How many meals are planned today?');assert.equal(els['review-flow'].hidden,false);assert.equal(els['approved-rows'].children.length,0);assert.equal(els['context-view'].hidden,true);
 await click('approve');assert.equal(models().at(-1).payload.messages.length,1);
 const oldCount=models().length;await ask('my email is test@example.invalid');assert.equal(models().length,oldCount);
 const ap=()=>requests.filter(r=>r.name===actionPreview),ac=()=>requests.filter(r=>r.name===actionConfirm);
 const modelBefore=models().length,reviewBefore=reviews().length;
 await ask('Can you add eggs to my grocery list?');assert.equal(ap().length,1);assert.equal(ac().length,0);assert.equal(models().length,modelBefore);assert.equal(reviews().length,reviewBefore);
 assert.equal(els['action-panel'].hidden,false);assert.equal(els['action-confirm'].disabled,false);assert.equal(els.question.disabled,true);assert.ok(els['action-title'].textContent.includes('eggs'));
 await click('action-cancel');assert.equal(ac().length,0);assert.equal(els['action-panel'].hidden,true);
 await ask('Add a to-do to call dentist tomorrow');assert.equal(ac().length,0);await click('action-confirm');assert.equal(ac().length,1);
 assert.deepEqual(Object.keys(ac()[0].payload).sort(),['command','confirm','reviewId']);assert.equal(ac()[0].payload.confirm,true);assert.equal(ac()[0].payload.command.type,'add_task');
 assert.equal(els['action-panel'].hidden,true);assert.equal(els['approved-bar'].hidden,true);assert.ok(els.log.textContent.includes('Added to To-Dos'));assert.equal(els['status-label'].textContent,'Action saved to Basecamp');
 await ask('Mark call dentist as done');actionFailure='functions/unavailable';await click('action-confirm');assert.equal(els['action-panel'].hidden,false);assert.ok(els['action-feedback'].textContent.includes('Retry'));
 const first=ac().at(-1).payload;await click('action-confirm');assert.deepEqual(ac().at(-1).payload,first);assert.equal(els['action-panel'].hidden,true);
 await ask('Add milk to my grocery list');actionFailure='functions/failed-precondition';await click('action-confirm');assert.equal(els['action-panel'].hidden,true);assert.ok(els.feedback.textContent.includes('changed after review'));
 const intents=()=>requests.filter(r=>r.name===intentName);
 const before=ap().length,confirmed=ac().length;
 await ask('Delete my workouts');assert.equal(ap().length,before);assert.equal(intents().length,0);assert.equal(els['intent-panel'].hidden,false);await click('intent-allow');
 assert.equal(intents().length,1);assert.ok(els.feedback.textContent.includes('exercise additions'));assert.equal(ap().length,before);assert.equal(ac().length,confirmed);assert.equal(models().length,modelBefore);
 await ask('Please record my dinner: burrito');assert.equal(intents().length,2);assert.equal(els['intent-panel'].hidden,true);assert.equal(ap().at(-1).payload.command.mealType,'Dinner');assert.equal(ac().length,confirmed);await click('action-cancel');
 await ask('Put eggs on my grocery list');assert.equal(intents().length,2);assert.equal(ap().at(-1).payload.command.type,'add_grocery');assert.equal(ac().length,confirmed);await click('action-cancel');
 await ask('i had an afternoon snack of a wendys spicy chicken sandwhich and medium fries');assert.equal(intents().length,2);assert.equal(ap().at(-1).payload.command.mealType,'Afternoon snack');assert.equal(ap().at(-1).payload.command.name,'wendys spicy chicken sandwhich and medium fries');assert.equal(ac().length,confirmed);await click('action-cancel');
 await ask('How many steps today?');assert.equal(reviews().length,reviewBefore+1);
 await click('cancel-review');
 const beforeBatch=ac().length;await ask('Complete my morning habits');
 assert.equal(ac().length,beforeBatch);assert.equal(els['action-targets'].hidden,false);
 assert.equal(els['action-targets'].children.length,2);assert.ok(els['action-targets'].textContent.includes('Stretch'));assert.ok(els['action-targets'].textContent.includes('<img src=x>'));assert.equal(els['action-confirm'].textContent,'Confirm 2 habits');
 await click('action-cancel');assert.equal(ac().length,beforeBatch);assert.equal(els['action-targets'].children.length,0);assert.equal(els['action-targets'].hidden,true);
 await ask('Complete my morning habits');await click('action-confirm');assert.equal(ac().at(-1).payload.command.type,'complete_habit_category');assert.ok(els.log.textContent.includes('Completed 2 Morning habits'));
 await ask('Mark habit Stretch as not done');await click('action-confirm');assert.equal(ac().at(-1).payload.command.type,'miss_habit');assert.ok(els.log.textContent.includes('Habit marked not done'));
 await ask('Complete habit Stretch');await click('action-confirm');assert.equal(ac().at(-1).payload.command.type,'complete_habit');
 await ask('Add screws to my hardware list');await click('action-confirm');assert.equal(ac().at(-1).payload.command.type,'add_custom_item');assert.ok(els.log.textContent.includes('Added to hardware'));
 await ask('Mark screws as done in my hardware list');await click('action-confirm');assert.equal(ac().at(-1).payload.command.type,'complete_custom_item');assert.ok(els.log.textContent.includes('Completed in hardware'));
 assert.equal(models().length,modelBefore);
 const beforeMeal=ac().length;
 await ask('Log my lunch');assert.equal(ac().length,beforeMeal);assert.equal(els['action-details'].hidden,false);assert.ok(els['action-details'].textContent.includes('430 kcal'));assert.ok(els['action-details'].textContent.includes('<img src=x>'));
 await click('action-cancel');assert.equal(ac().length,beforeMeal);assert.equal(els['action-details'].children.length,0);assert.equal(els['action-details'].hidden,true);
 await ask('Log my lunch');await click('action-confirm');assert.equal(ac().at(-1).payload.command.type,'log_meal');assert.ok(els.log.textContent.includes('Logged as eaten'));
 await ask('Unlog my lunch');await click('action-confirm');assert.equal(ac().at(-1).payload.command.type,'unlog_meal');assert.ok(els.log.textContent.includes('Marked planned'));
 await ask('I skipped my afternoon snack');await click('action-confirm');assert.equal(ac().at(-1).payload.command.type,'remove_planned_meal');assert.ok(els.log.textContent.includes('Removed from meal plan'));
 await ask("Swap tonight's dinner with Chicken and rice");assert.ok(els['action-details'].textContent.includes('Old dinner'));assert.equal(els['action-details'].children.length,2);actionFailure='functions/failed-precondition';await click('action-confirm');assert.equal(els['action-details'].hidden,true);assert.equal(els['action-details'].children.length,0);assert.ok(els.feedback.textContent.includes('changed after review'));
 await ask("Swap tonight's dinner with Chicken and rice");await click('action-confirm');assert.equal(ac().at(-1).payload.command.type,'swap_planned_meal');assert.ok(els.log.textContent.includes('Swapped planned meal'));
 await ask('Plan Simple soup for breakfast tomorrow');await click('action-confirm');assert.equal(ac().at(-1).payload.command.type,'schedule_library_meal');assert.ok(els.log.textContent.includes('Planned Breakfast'));
 assert.equal(models().length,modelBefore);
 const preDescribed=ap().length,confirmedBefore=ac().length;
 await ask("I had a Wendy's spicy chicken sandwich and medium fries");
 assert.equal(els['describe-panel'].hidden,false);assert.equal(els['describe-type'].value,'');assert.equal(els['describe-review'].disabled,true);assert.equal(ap().length,preDescribed);assert.equal(ac().length,confirmedBefore);
 els['describe-type'].value='Dinner';els['describe-type'].handlers.change();assert.equal(els['describe-review'].disabled,false);
 await click('describe-review');assert.equal(els['describe-panel'].hidden,true);assert.equal(els['action-panel'].hidden,false);assert.equal(ap().at(-1).payload.command.name,"Wendy's spicy chicken sandwich and medium fries");assert.equal(ap().at(-1).payload.command.nutrition,null);assert.equal(els['describe-tools'].hidden,false);
 estimateFailure=true;await click('describe-estimate');assert.equal(ac().length,confirmedBefore);assert.ok(els['action-feedback'].textContent.includes('still log'));
 await click('describe-estimate');const estimates=requests.filter(x=>x.name===estimateName);assert.deepEqual(estimates.at(-1).payload,{description:"Wendy's spicy chicken sandwich and medium fries",consent:'meal-estimate-v2'});
 assert.equal(ap().at(-1).payload.command.nutrition.source,'estimated');assert.ok(els['action-details'].textContent.includes('AI estimate'));assert.equal(ac().length,confirmedBefore);
 await click('action-confirm');assert.equal(ac().at(-1).payload.command.type,'log_described_meal');assert.ok(els.log.textContent.includes("Logged as eaten: Wendy's"));
 await ask('Unlog it');assert.equal(ap().at(-1).payload.command.type,'unlog_meal');assert.equal(ap().at(-1).payload.command.target,"Wendy's spicy chicken sandwich and medium fries");await click('action-confirm');assert.ok(els.log.textContent.includes('Marked planned'));
 const preDirect=ap().length;await ask('For dinner I had a carne asada burrito');assert.equal(els['describe-panel'].hidden,true);assert.equal(ap().length,preDirect+1);assert.equal(ap().at(-1).payload.command.mealType,'Dinner');await click('describe-edit');assert.equal(els['describe-panel'].hidden,false);els['describe-save-library'].checked=true;els['describe-calories'].value='650';els['describe-calories'].handlers.input();await click('describe-review');assert.equal(ap().at(-1).payload.command.saveToLibrary,true);assert.equal(ap().at(-1).payload.command.nutrition.source,'user-provided');assert.equal(ap().at(-1).payload.command.nutrition.calories,650);await click('action-cancel');
 const estimateCount=()=>requests.filter(x=>x.name===estimateName).length;
 const ec0=estimateCount(),saveCount=ac().length;
 await ask('For dinner I had spicy chicken sandwich and medium fry from chik fil a');assert.equal(ap().at(-1).payload.command.nutrition.calories,870);assert.equal(estimateCount(),ec0);assert.ok(els['describe-menu-detail'].textContent.includes('Published US menu reference'));await click('action-cancel');
 await ask('For dinner I had rice with chicken');assert.equal(els['describe-matches'].hidden,false);assert.equal(estimateCount(),ec0);await els['describe-matches'].children[1].handlers.click();assert.equal(ap().at(-1).payload.command.name,'Chicken and rice');assert.equal(ap().at(-1).payload.command.nutrition,null);await click('action-cancel');
 await ask('For dinner I had chicken rice bowl from Chipotle');assert.equal(els['describe-estimate'].disabled,false);assert.ok(els['describe-menu-detail'].textContent.includes('typical portions'));assert.equal(els['chat-window'].hidden,true);assert.equal(els['composer-area'].hidden,true);assert.equal(els.workspace.dataset.focusedReview,'true');await click('action-cancel');assert.equal(els['chat-window'].hidden,false);
 await ask('For dinner I had chicken rice bowl from Chipotle');assert.equal(estimateCount(),ec0);await click('describe-auto-estimate');assert.equal(estimateCount(),ec0+1);assert.equal(ap().at(-1).payload.command.nutrition.source,'estimated');assert.equal(ap().at(-1).payload.menuReferenceVersion,2);assert.ok(els['describe-menu-detail'].textContent.includes('Approximate'));assert.equal(els['describe-library-choice'].hidden,false);els['describe-library-review'].checked=true;await els['describe-library-review'].handlers.change();assert.equal(ap().at(-1).payload.command.saveToLibrary,true);assert.equal(estimateCount(),ec0+1);await click('action-cancel');
 estimateFailure=true;await ask('For dinner I had homemade vegetable stew');assert.equal(estimateCount(),ec0+2);assert.ok(els['action-feedback'].textContent.includes('still log'));assert.equal(ac().length,saveCount);await click('describe-auto-estimate');await click('action-cancel');
 assert.equal(models().length,modelBefore);
 const workoutBefore=ac().length;
 await ask('Log set 2 of Bench press at 135 lb for 10 reps');assert.equal(ac().length,workoutBefore);assert.equal(els['action-panel'].hidden,false);assert.ok(els['action-details'].textContent.includes('135 lb'));assert.ok(els['action-kind'].textContent.includes('Train'));await click('action-confirm');assert.equal(ac().at(-1).payload.command.type,'log_workout_set');assert.ok(els.log.textContent.includes('Checked: Bench press'));
 await ask('Unlog it');assert.equal(ap().at(-1).payload.command.exercise,'Bench press');assert.equal(ap().at(-1).payload.command.setNumber,2);assert.equal(ac().at(-1).payload.command.type,'log_workout_set');await click('action-confirm');assert.equal(ac().at(-1).payload.command.type,'unlog_workout_set');assert.ok(els.log.textContent.includes('Unchecked: Bench press'));
 await ask('Complete exercise Mobility session');await click('action-cancel');assert.equal(ac().length,workoutBefore+2);
 const modsBefore=ac().length;
 await ask('Swap exercise Bench press with Incline dumbbell press');assert.equal(ac().length,modsBefore);assert.ok(els['action-details'].textContent.includes('Replace Bench press'));await click('action-confirm');assert.equal(ac().at(-1).payload.command.type,'swap_exercise');assert.ok(els.log.textContent.includes('Swapped Bench press for Incline dumbbell press'));
 await ask('Skip exercise Incline dumbbell press');await click('action-confirm');assert.equal(ac().at(-1).payload.command.type,'skip_exercise');
 await ask('Restore exercise Incline dumbbell press');await click('action-confirm');assert.equal(ac().at(-1).payload.command.type,'restore_exercise');
 await ask('Finish workout');assert.equal(ac().length,modsBefore+3);assert.ok(els['action-details'].textContent.includes('Unchecked sets stay unchecked'));await click('action-cancel');assert.equal(ac().length,modsBefore+3);
 await ask('Finish workout');await click('action-confirm');assert.equal(ac().at(-1).payload.command.type,'finish_workout');assert.ok(els.log.textContent.includes('Workout finished'));
 await ask('Reopen workout');await click('action-confirm');assert.equal(ac().at(-1).payload.command.type,'reopen_workout');assert.ok(els.log.textContent.includes('Workout reopened'));
 const addBefore=ac().length,previewBefore=ap().length;
 await ask('Add 3 sets of Lateral raises for 12 reps to main workout');assert.equal(els['exercise-panel'].hidden,false);assert.equal(els['exercise-name'].value,'Lateral raises');assert.equal(els['exercise-section'].value,'Lift');assert.equal(els['exercise-sets'].value,'3');assert.equal(els['exercise-target'].value,'12 reps');assert.equal(els['exercise-tracking'].value,'');assert.equal(els['exercise-review'].disabled,true);assert.equal(ap().length,previewBefore);
 els['exercise-tracking'].value='weight_reps';els['exercise-tracking'].handlers.change();assert.equal(els['exercise-review'].disabled,false);
 await click('exercise-review');assert.equal(els['exercise-panel'].hidden,true);assert.equal(els['action-panel'].hidden,false);assert.equal(ac().length,addBefore);assert.equal(ap().at(-1).payload.command.type,'add_exercise');assert.equal(ap().at(-1).payload.command.sets,3);assert.equal(els['exercise-tools'].hidden,false);
 await click('exercise-edit');assert.equal(els['exercise-panel'].hidden,false);assert.equal(els['exercise-tracking'].value,'weight_reps');els['exercise-rest'].value='60 sec';els['exercise-rest'].handlers.input();await click('exercise-review');assert.equal(ap().at(-1).payload.command.rest,'60 sec');await click('action-confirm');assert.equal(ac().at(-1).payload.command.type,'add_exercise');assert.ok(els.log.textContent.includes('Added exercise: Lateral raises'));
 await ask('Change exercise Lateral raises to 4 sets of 10 reps');assert.equal(ac().length,addBefore+1);assert.ok(els['action-details'].textContent.includes('4 sets'));await click('action-confirm');assert.equal(ac().at(-1).payload.command.type,'edit_exercise_prescription');assert.ok(els.log.textContent.includes('Updated prescription'));
 await ask('Add exercise Crunches');assert.equal(els['exercise-panel'].hidden,false);assert.equal(els['exercise-review'].disabled,true);await click('exercise-cancel');assert.equal(els['exercise-panel'].hidden,true);
 await ask('Add exercise Mobility');els['exercise-section'].value='Warmup';els['exercise-mode'].value='single';els['exercise-mode'].handlers.change();assert.equal(els['exercise-sets-label'].hidden,true);els['exercise-tracking'].value='completion';els['exercise-tracking'].handlers.change();assert.equal(els['exercise-target'].value,'Complete');await click('exercise-review');assert.equal(ap().at(-1).payload.command.sets,1);await click('action-cancel');
 const aiDraftBefore=ap().length;await ask('Put incline walking in my workout');assert.equal(intents().length,3);assert.equal(els['exercise-panel'].hidden,false);assert.equal(els['exercise-name'].value,'Incline walking');assert.equal(els['exercise-section'].value,'');assert.equal(ap().length,aiDraftBefore);await click('exercise-cancel');
 const plans=()=>requests.filter(r=>r.name===planName),plannedBefore=ac().length,planReviewBefore=ap().length;
 await ask("Generate tomorrow's 45-minute push workout");assert.equal(els['plan-panel'].hidden,false);assert.equal(els['plan-mode'].value,'create');assert.equal(plans().length,0);assert.equal(ap().length,planReviewBefore);
 await click('plan-go');assert.equal(plans().length,1);assert.equal(els['plan-panel'].hidden,true);assert.equal(els['action-panel'].hidden,false);assert.equal(ac().length,plannedBefore);assert.ok(els['action-plan-exercises'].textContent.includes('Superset A'));assert.ok(els['action-plan-exercises'].textContent.includes('Cable row'));assert.equal(els['action-confirm'].textContent,'Save workout');
 await click('plan-edit');assert.equal(els['plan-panel'].hidden,false);assert.equal(els['plan-go'].textContent,'Review workout');els['plan-title'].value='My upper body';els['plan-title'].handlers.input();await click('plan-go');assert.equal(plans().length,1);assert.equal(ap().at(-1).payload.command.title,'My upper body');await click('action-confirm');assert.equal(ac().at(-1).payload.command.type,'plan_workout');assert.ok(els.log.textContent.includes('Planned workout: My upper body'));
 planPreviewExists=true;await ask('Plan a full body workout today');await click('plan-go');assert.equal(plans().length,2);assert.equal(els['plan-panel'].hidden,false);assert.ok(els.feedback.textContent.includes('already saved'));els['plan-mode'].value='replace';els['plan-mode'].handlers.change();await click('plan-go');assert.equal(plans().length,2);assert.equal(els['action-confirm'].textContent,'Confirm replacement');assert.ok(els['action-details'].textContent.includes('Original workout'));assert.equal(ac().length,plannedBefore+1);await click('action-confirm');assert.ok(els.log.textContent.includes('Replaced workout: Generated workout'));
 const planContexts=()=>requests.filter(r=>r.name===planContextName);
 await ask('Generate tomorrow’s workout based on my training');assert.equal(els['plan-panel'].hidden,false);assert.equal(els['plan-history'].checked,false);
 els['plan-history'].checked=true;els['plan-history'].handlers.change();assert.equal(els['plan-go'].textContent,'Review workout context');await click('plan-go');
 assert.equal(planContexts().length,1);assert.equal(plans().length,2);assert.equal(els['plan-go'].textContent,'Approve & generate');assert.ok(els['plan-context-list'].textContent.includes('135 lb'));assert.ok(els['plan-context-list'].textContent.includes('<img src=x>'));
 els['plan-schedule'].checked=true;els['plan-schedule'].handlers.change();assert.equal(els['plan-context-list'].hidden,true);assert.equal(els['plan-go'].textContent,'Review workout context');await click('plan-go');assert.equal(planContexts().length,2);assert.deepEqual(planContexts().at(-1).payload.scopes,['history','schedule']);
 planContextStale=true;await click('plan-go');assert.equal(plans().length,3);assert.equal(els['plan-context-list'].hidden,true);assert.equal(els['plan-go'].textContent,'Review workout context');assert.ok(els['plan-context-feedback'].textContent.includes('changed'));
 await click('plan-go');assert.equal(planContexts().length,3);await click('plan-go');assert.equal(plans().length,4);assert.equal(els['action-panel'].hidden,false);assert.equal(els['plan-context-list'].textContent,'');assert.equal(ac().length,plannedBefore+2);await click('action-cancel');
 const mealPlans=()=>requests.filter(r=>r.name===mealPlanName);
 const mealSavesBefore=ac().length;
 await ask('Generate a meal plan for tomorrow');assert.equal(els['mealplan-panel'].hidden,false);assert.equal(mealPlans().length,0);
 assert.equal(els['mealplan-type-0'].checked,true);assert.equal(els['mealplan-type-1'].checked,false);els['mealplan-type-3'].checked=false;els['mealplan-type-3'].handlers.change();
 await click('mealplan-go');assert.equal(mealPlans().length,1);assert.deepEqual(mealPlans().at(-1).payload.mealTypes,['Breakfast','Lunch','Dinner']);assert.equal(els['mealplan-panel'].hidden,true);assert.equal(els['action-panel'].hidden,false);assert.equal(els['action-confirm'].textContent,'Save meal plan');assert.equal(ac().length,mealSavesBefore);assert.ok(els['mealplan-review'].textContent.includes('Existing breakfast'));assert.ok(els['mealplan-review'].textContent.includes('Rice <img src=x>'));assert.ok(els['mealplan-review'].textContent.includes('Cook and serve.'));
 await click('mealplan-edit');assert.equal(els['mealplan-go'].textContent,'Review meals');assert.equal(els['mealplan-types'].hidden,true);await click('mealplan-go');assert.equal(mealPlans().length,1);await click('action-confirm');assert.equal(ac().at(-1).payload.command.type,'plan_meals');assert.ok(els.log.textContent.includes('Meal plan saved: 2 planned meal(s)'));
 mealPlanFilled=true;await ask('Generate a dinner for tomorrow');await click('mealplan-go');assert.equal(mealPlans().length,2);assert.equal(els['mealplan-panel'].hidden,false);assert.ok(els.feedback.textContent.includes('already have meals'));assert.equal(els['mealplan-go'].textContent,'Review meals');
 await click('mealplan-go');assert.equal(mealPlans().length,2);assert.equal(els['action-panel'].hidden,false);await click('action-cancel');
 const mealContexts=()=>requests.filter(r=>r.name===mealContextName);
 await ask('Generate meals tomorrow using my meal library');assert.equal(els['mealplan-panel'].hidden,false);assert.equal(els['mealplan-library'].checked,true);assert.equal(els['mealplan-history'].checked,false);assert.equal(els['mealplan-go'].textContent,'Review meal context');assert.equal(mealContexts().length,0);
 await click('mealplan-go');assert.equal(mealContexts().length,1);assert.equal(mealPlans().length,2);assert.equal(els['mealplan-go'].textContent,'Approve & generate');assert.ok(els['mealplan-context-list'].textContent.includes('Greek yogurt'));assert.ok(els['mealplan-context-list'].textContent.includes('<img src=x>'));
 els['mealplan-history'].checked=true;els['mealplan-history'].handlers.change();assert.equal(els['mealplan-context-list'].hidden,true);assert.equal(els['mealplan-go'].textContent,'Review meal context');await click('mealplan-go');assert.equal(mealContexts().length,2);assert.deepEqual(mealContexts().at(-1).payload.scopes,['library','history']);
 els['mealplan-type-3'].checked=false;els['mealplan-type-3'].handlers.change();assert.equal(els['mealplan-context-list'].hidden,true);await click('mealplan-go');assert.equal(mealContexts().length,3);assert.deepEqual(mealContexts().at(-1).payload.mealTypes,['Breakfast','Lunch','Dinner']);
 mealContextStale=true;await click('mealplan-go');assert.equal(mealPlans().length,3);assert.equal(els['mealplan-context-list'].hidden,true);assert.equal(els['mealplan-go'].textContent,'Review meal context');assert.ok(els['mealplan-context-feedback'].textContent.includes('changed'));
 await click('mealplan-go');assert.equal(mealContexts().length,4);await click('mealplan-go');assert.equal(mealPlans().length,4);assert.equal(els['action-panel'].hidden,false);assert.equal(els['mealplan-context-list'].textContent,'');assert.equal(ac().length,mealSavesBefore+1);await click('action-cancel');
 // A saved copy resolves only after reviewed contextual generation; replacement is explicit.
 await ask("Replace tomorrow's dinner with something from my meal library");
 assert.equal(els['mealplan-mode'].value,'replace');assert.equal(els['mealplan-library'].checked,true);assert.equal(els['mealplan-schedule'].checked,true);
 await click('mealplan-go');assert.deepEqual(mealContexts().at(-1).payload.scopes,['library','schedule']);assert.equal(mealContexts().at(-1).payload.mode,'replace');assert.equal(mealPlans().length,4);
 await click('mealplan-go');assert.equal(mealPlans().length,5);assert.deepEqual(ap().at(-1).payload.command.meals,[{mealType:'Dinner',savedMeal:'Greek yogurt'}]);assert.equal(ap().at(-1).payload.command.type,'replace_planned_meals');
 assert.ok(els['mealplan-review'].textContent.includes('Original dinner'));assert.ok(els['mealplan-review'].textContent.includes('430 kcal · 25 g protein'));assert.ok(els['mealplan-review'].textContent.includes('Saved notes <img src=x>'));assert.equal(ac().length,mealSavesBefore+1);
 await click('mealplan-edit');assert.equal(els['mealplan-mode'].value,'replace');els['mealplan-mode'].value='fill';els['mealplan-mode'].handlers.change();await click('mealplan-go');assert.equal(mealPlans().length,5);assert.equal(ap().at(-1).payload.command.type,'plan_meals');
 await click('mealplan-edit');els['mealplan-mode'].value='replace';els['mealplan-mode'].handlers.change();await click('mealplan-go');assert.equal(mealPlans().length,5);assert.equal(ac().length,mealSavesBefore+1);await click('action-confirm');assert.equal(ac().at(-1).payload.command.type,'replace_planned_meals');assert.ok(els.log.textContent.includes('Meal replacements saved: 1 planned meal(s)'));
 const groceryConfirmBefore=ac().length,groceryRequestsBefore=requests.length;
 await ask('Generate a grocery list for the next 7 days');assert.equal(els['grocery-review'].hidden,false);assert.equal(els['grocery-dates'].hidden,false);assert.equal(ac().length,groceryConfirmBefore);assert.equal(els['action-confirm'].textContent,'Add 2 items');assert.ok(els['grocery-review'].textContent.includes('400 g'));assert.ok(els['grocery-review'].textContent.includes('Purchased 6 pieces'));assert.ok(els['grocery-review'].textContent.includes('Meal <img src=x>'));
 const rowCheckboxes=()=>els['grocery-review'].children.filter(e=>e.className==='grocery-check').map(e=>e.children[0]);
 const rice=rowCheckboxes()[0];rice.checked=false;rice.handlers.change();assert.equal(els['action-confirm'].disabled,true);assert.equal(els['grocery-tools'].hidden,false);
 await click('action-confirm');assert.equal(ac().length,groceryConfirmBefore);await click('grocery-rereview');assert.deepEqual(ap().at(-1).payload.command.exclude,['rice']);assert.equal(els['action-confirm'].textContent,'Add 1 item');
 els['grocery-end'].value=els['grocery-start'].value;els['grocery-end'].handlers.change();assert.equal(els['action-confirm'].disabled,true);await click('grocery-rereview');assert.deepEqual(ap().at(-1).payload.command.exclude,[]);assert.equal(ap().at(-1).payload.command.start,ap().at(-1).payload.command.end);
 await click('action-confirm');assert.equal(ac().length,groceryConfirmBefore+1);assert.equal(ac().at(-1).payload.command.type,'plan_groceries');assert.ok(els.log.textContent.includes('Added 2 ingredients to Groceries'));assert.ok(requests.slice(groceryRequestsBefore).every(r=>[actionPreview,actionConfirm].includes(r.name)));assert.equal(els['grocery-review'].hidden,true);
 await ask('Build a grocery list');for(const input of rowCheckboxes()){input.checked=false;input.handlers.change();}await click('grocery-rereview');assert.equal(els['action-confirm'].disabled,true);assert.ok(els['grocery-review'].textContent.includes('No new groceries selected'));await click('action-confirm');assert.equal(ac().length,groceryConfirmBefore+1);await click('action-cancel');
 // The week uses one generation and an explicit range-bound context review.
 const weeklyBefore=mealPlans().length,weeklySaves=ac().length;
 await ask('Plan dinners for the next 3 days using my meal library');
 assert.equal(els['mealplan-end-label'].hidden,false);assert.equal(els['mealplan-library'].checked,true);assert.equal(els['mealplan-type-4'].checked,true);
 els['mealplan-schedule'].checked=true;els['mealplan-schedule'].handlers.change();
 await click('mealplan-go');assert.ok(mealContexts().at(-1).payload.end);assert.equal(mealPlans().length,weeklyBefore);
 await click('mealplan-go');assert.equal(mealPlans().length,weeklyBefore+1);assert.equal(ap().at(-1).payload.command.type,'plan_weekly_meals');assert.equal(ap().at(-1).payload.command.days.length,3);
 assert.equal(els['mealplan-review'].children.length,3);assert.ok(els['mealplan-review'].textContent.includes('Existing meal'));assert.ok(els['mealplan-review'].textContent.includes('Greek yogurt'));assert.ok(els['mealplan-review'].textContent.includes('Saved notes <img src=x>'));assert.equal(ac().length,weeklySaves);
 await click('mealplan-edit');assert.equal(els['mealplan-mode'].value,'fill');assert.equal(els['mealplan-date'].disabled,true);assert.equal(els['mealplan-end'].disabled,true);els['mealplan-mode'].value='replace';els['mealplan-mode'].handlers.change();await click('mealplan-go');
 assert.equal(mealPlans().length,weeklyBefore+1);assert.equal(els['action-confirm'].textContent,'Confirm replacements');assert.equal(ap().at(-1).payload.command.mode,'replace');assert.equal(ac().length,weeklySaves);
 await click('action-confirm');assert.equal(ac().length,weeklySaves+1);assert.ok(els.log.textContent.includes('Weekly meal plan saved: 2 meal changes'));
 // Clearing/reopening must not silently approve or persist meal context.
 await ask('Generate a meal plan for tomorrow');assert.equal(els['mealplan-library'].checked,false);assert.equal(els['mealplan-history'].checked,false);assert.equal(els['mealplan-go'].textContent,'Generate meals');await click('mealplan-cancel');
 // General advice is a separate explicitly consented conversation, even with reviewed records available.
 await ask('How many steps today?');await click('approve');
 const general=()=>requests.filter(r=>r.name===chatName);
 const beforeChat=general().length,contextBefore=models().length,reviewChatBefore=reviews().length,actionChatBefore=ap().length;
 await ask('Should I swap barbell bench for dumbbells?');assert.equal(els['chat-consent'].hidden,false);assert.equal(general().length,beforeChat);assert.equal(reviews().length,reviewChatBefore);assert.equal(ap().length,actionChatBefore);
 await click('chat-enable');assert.equal(general().length,beforeChat+1);assert.equal(general().at(-1).payload.messages.length,1);assert.ok(els.log.textContent.includes('General advice'));
 await ask('What about incline dumbbells?');assert.equal(general().length,beforeChat+2);assert.equal(general().at(-1).payload.messages.length,3);assert.equal(general().at(-1).payload.messages[0].text,'Should I swap barbell bench for dumbbells?');assert.equal(models().length,contextBefore);assert.equal(reviews().length,reviewChatBefore);
 await ask('What is the capital of France?');assert.equal(general().length,beforeChat+3);assert.equal(reviews().length,reviewChatBefore);
 // Explicitly requesting reviewed records preserves the record lane and does not send general turns.
 await ask('How many steps today?');assert.equal(models().length,contextBefore);assert.equal(reviews().length,reviewChatBefore+1);assert.equal(els['discussion-include'].checked,false);await click('approve');assert.equal(models().length,contextBefore+1);assert.equal(models().at(-1).payload.messages.length,1);assert.ok(!JSON.stringify(models().at(-1).payload.messages).includes('dumbbells'));
 await ask('How many more until I hit my goal?');assert.equal(models().length,contextBefore+2);
 await ask('Compare two breakfast options');assert.equal(general().length,beforeChat+4);assert.ok(!JSON.stringify(general().at(-1).payload.messages).includes('How many steps'));
 els.question.value='Compare two breakfast options';els.question.handlers.input();await click('use-my-data');assert.equal(els['review-flow'].hidden,false);assert.equal(reviews().length,reviewChatBefore+2);await click('cancel-review');
 await ask('Create a packing list for a trip');assert.equal(general().length,beforeChat+5);assert.equal(els['intent-panel'].hidden,true);
 await click('clear');await ask('Tell me a joke');assert.equal(els['chat-consent'].hidden,false);assert.equal(general().length,beforeChat+5);await click('chat-cancel');
 await click('clear');await ask('Delete my workouts');assert.equal(els['intent-panel'].hidden,false);assert.equal(intents().length,3);await click('intent-cancel');
 // Conversational handoffs resolve the active lane only, with no commit before review.
 await click('clear');const handoffs=()=>requests.filter(r=>r.name===handoffName),h0=handoffs().length,ap0=ap().length,ac0=ac().length;
 await ask('Should I swap Bench press for Dumbbell bench press?');await click('chat-enable');
 await ask('Sounds good');assert.equal(handoffs().length,h0);assert.equal(ap().length,ap0);
 await ask("Okay, let's make that change");assert.equal(handoffs().length,h0+1);assert.equal(handoffs().at(-1).payload.lane,'general');assert.equal(handoffs().at(-1).payload.anchorDate,null);
 assert.equal(ap().at(-1).payload.command.type,'swap_exercise');assert.equal(ap().at(-1).payload.command.exercise,'Bench press');assert.ok(els['action-details'].textContent.includes('Replace Bench press'));assert.equal(ac().length,ac0);
 await click('action-cancel');await ask('Go with that option');assert.equal(handoffs().length,h0+2);assert.equal(els['action-panel'].hidden,true);assert.ok(els.log.textContent.includes('Which replacement'));assert.equal(ac().length,ac0);
 await ask('What would a 45-minute push workout with dumbbells look like?');
 await ask("Let's plan that");assert.equal(handoffs().length,h0+3);assert.equal(els['plan-panel'].hidden,false);assert.equal(els['plan-question'].textContent,'Generate a 45-minute push workout with dumbbells');assert.equal(ac().length,ac0);await click('plan-cancel');
 await ask('What recipe would be good for lunch?');const chatBeforeHandoff=general().length;await ask('Use that recipe');assert.equal(handoffs().length,h0+4);assert.equal(general().length,chatBeforeHandoff+1);
 await ask('What is my workout today?');await click('approve');
 await ask('Should I swap Bench press for Dumbbell bench press in my workout?');
 const priorGeneralCount=general().length;await ask("Let's make that change");assert.equal(handoffs().length,h0+5);assert.equal(handoffs().at(-1).payload.lane,'context');assert.ok(handoffs().at(-1).payload.anchorDate);assert.ok(!JSON.stringify(handoffs().at(-1).payload.messages).includes('45-minute push workout'));assert.equal(general().length,priorGeneralCount);assert.equal(ac().length,ac0);await click('action-confirm');assert.equal(ac().length,ac0+1);
 await click('clear');await ask('Tell me a joke');await click('chat-enable');await ask("Let's do it");assert.equal(handoffs().length,h0+5);assert.equal(els['action-panel'].hidden,true);
 // Revise repeatedly before saving; provider failure keeps original review.
 await click('clear');const refineRequests=()=>requests.filter(r=>r.name===refineName),continuations=()=>requests.filter(r=>r.name===continueName),saveBefore=ac().length;
 await ask('Generate a workout for tomorrow');await click('plan-go');assert.equal(els['refine-tools'].hidden,false);
 const originalReview=ap().at(-1).payload.command;
 els['refine-message'].value='Use a stationary bike instead';els['refine-message'].handlers.input();refineFails=true;await click('refine-submit');
 assert.equal(els['action-panel'].hidden,false);assert.deepEqual(ap().at(-1).payload.command,originalReview);assert.equal(ac().length,saveBefore);
 await click('refine-submit');assert.equal(refineRequests().length,2);assert.equal(ap().at(-1).payload.command.exercises[0].name,'Easy stationary bike');assert.ok(els['action-plan-exercises'].textContent.includes('Easy stationary bike'));assert.equal(ac().length,saveBefore);
 await click('action-confirm');assert.equal(ac().length,saveBefore+1);
 await ask('Why is that better?');assert.equal(els['continue-consent'].hidden,false);assert.ok(els['continue-receipt'].textContent.includes('Easy stationary bike'));assert.equal(continuations().length,0);
 await click('continue-enable');assert.equal(continuations().length,1);assert.equal(continuations().at(-1).payload.messages.length,1);assert.ok(continuations().at(-1).payload.receipt.includes('Easy stationary bike'));
 await ask('What about that alternative?');assert.equal(continuations().length,2);assert.equal(continuations().at(-1).payload.messages.length,3);
 await ask("Let's make that change");assert.equal(handoffs().at(-1).payload.lane,'continuation');assert.ok(handoffs().at(-1).payload.receipt.includes('Easy stationary bike'));assert.equal(ac().length,saveBefore+1);await click('action-cancel');
 await ask('What is my workout today?');assert.equal(els['review-flow'].hidden,false);await click('cancel-review');
 await ask('What is the capital of France?');assert.equal(els['chat-consent'].hidden,false);await click('chat-enable');assert.equal(general().at(-1).payload.messages.length,1);
 await click('clear');await ask('Generate a dinner for tomorrow');await click('mealplan-go');assert.equal(els['refine-tools'].hidden,false);
 els['refine-message'].value='Make dinner different';els['refine-message'].handlers.input();await click('refine-submit');assert.ok(els['mealplan-review'].textContent.includes('Revised meal'));assert.equal(ac().length,saveBefore+1);await click('action-confirm');
 const mealDate=ac().at(-1).payload.command.date;await ask('Build a grocery list for that meal plan');assert.deepEqual(ap().at(-1).payload.command,{type:'plan_groceries',start:mealDate,end:mealDate,today:ac().at(-1).payload.command.today,exclude:[]});assert.equal(ac().length,saveBefore+2);await click('action-cancel');
 await click('clear');await ask('Log my lunch');assert.equal(els['action-details'].children.length,1);
 await click('sign-out');assert.equal(els['action-panel'].hidden,true);assert.equal(els['action-targets'].children.length,0);assert.equal(els['action-targets'].hidden,true);assert.equal(els['action-details'].children.length,0);assert.equal(els['action-details'].hidden,true);assert.equal(els['action-title'].textContent,'');assert.equal(els.question.disabled,true);assert.equal(els['approved-rows'].children.length,0);assert.equal(els.log.children.length,0);
 // Conversation manager: separate topics, no device storage until explicitly enabled,
 // no old data approval or intent consent when returning to a thread.
 const key='basecamp.intelligence.chats.v1:test';
 const rows=()=>els['thread-list'].children;
 const rowFor=title=>{const row=rows().find(r=>r.children[0].children[0].textContent===title);assert.ok(row,'Missing conversation '+title);return row;};
 const selectThread=async title=>{await rowFor(title).children[0].handlers.click();};
 assert.deepEqual(storageWrites,[['set','basecamp.intelligence.auto-estimate.v1:test'],['remove','basecamp.intelligence.auto-estimate.v1:test']]);assert.equal(deviceStorage.has('basecamp.intelligence.auto-estimate.v1:test'),false);await click('sign-in');
 assert.equal(els['thread-title'].textContent,'New chat');
 await ask('Explain progressive overload');await click('chat-enable');
 assert.equal(els['thread-title'].textContent,'Explain progressive overload');assert.equal(deviceStorage.has(key),false);
 await click('thread-new');assert.equal(els.log.children.length,0);assert.equal(els['thread-title'].textContent,'New chat');
 await ask('What is the capital of France?');assert.equal(els['chat-consent'].hidden,false);await click('chat-enable');
 assert.equal(general().at(-1).payload.messages.length,1);
 await click('thread-toggle');assert.equal(els['thread-panel'].hidden,false);assert.equal(els.question.disabled,true);assert.equal(els.log.hidden,true);
 assert.equal(rows().length,2);await selectThread('Explain progressive overload');assert.equal(els['thread-panel'].hidden,true);assert.ok(els.log.textContent.includes('Explain progressive overload'));assert.ok(!els.log.textContent.includes('capital of France'));
 const archivedGeneral=general().length;await ask('What about increasing reps?');assert.equal(general().length,archivedGeneral);assert.equal(els['chat-consent'].hidden,false);assert.ok(els['chat-consent-history-text'].textContent.includes('Explain progressive overload'));await click('chat-enable');
 assert.equal(general().at(-1).payload.messages.length,3);assert.ok(!JSON.stringify(general().at(-1).payload).includes('capital of France'));
 // A planner read and a confirmed action can be displayed in a session thread,
 // but are excluded from device history and cannot carry old reviews into a reopened conversation.
 await ask('What is my workout today?');assert.equal(els['thread-new'].disabled,true);await click('approve');assert.equal(els['approved-bar'].hidden,false);
 await ask('Add eggs to my grocery list');await click('action-confirm');assert.ok(els.log.textContent.includes('Added to Groceries'));
 await click('thread-toggle');assert.equal(els['thread-storage-state'].textContent,'Session history');await click('thread-storage-toggle');assert.equal(els['thread-storage-state'].textContent,'Device history on');
 let saved=JSON.parse(deviceStorage.get(key));assert.equal(saved.version,1);assert.equal(saved.threads.length,2);assert.ok(saved.threads.every(t=>Object.keys(t).sort().join('|')==='id|messages|updated'));
 let raw=deviceStorage.get(key);for(const excluded of ['What is my workout today','Added to Groceries','Sample reply','Add eggs','reviewId','digest','consent','action-committed'])assert.ok(!raw.includes(excluded),excluded);
 await selectThread('What is the capital of France?');assert.equal(els['approved-bar'].hidden,true);await click('thread-toggle');await selectThread('Explain progressive overload');
 assert.equal(els['thread-restored-note'].hidden,false);assert.ok(els.log.textContent.includes('Added to Groceries'));assert.equal(els['approved-bar'].hidden,true);assert.equal(els['action-panel'].hidden,true);
 const restoredWrites=ac().length,restoredModels=models().length,restoredReads=reviews().length;await ask('What did you save?');assert.ok(els.log.textContent.includes('Last confirmed change'));assert.equal(ac().length,restoredWrites);assert.equal(models().length,restoredModels);assert.equal(reviews().length,restoredReads);
 await ask('Also add milk');assert.equal(ap().at(-1).payload.command.type,'add_grocery');assert.equal(ap().at(-1).payload.command.name,'milk');assert.equal(ac().length,restoredWrites);await click('action-cancel');
 const previousReviews=reviews().length,previousModels=models().length;await ask('What is my workout today?');assert.equal(reviews().length,previousReviews+1);assert.equal(models().length,previousModels);await click('cancel-review');
 // Sign-out clears the session, device opt-in reloads only general text for the same UID.
 await click('sign-out');assert.equal(els['thread-bar'].hidden,true);assert.equal(els.log.children.length,0);assert.equal(els['thread-list'].children.length,0);assert.ok(deviceStorage.has(key));
 listener({uid:'another-user'});await click('thread-toggle');assert.equal(rows().length,1);assert.equal(els['thread-storage-state'].textContent,'Session history');assert.ok(!els['thread-list'].textContent.includes('progressive overload'));
 listener(null);await click('sign-in');await click('thread-toggle');assert.equal(els['thread-storage-state'].textContent,'Device history on');assert.ok(rowFor('Explain progressive overload'));assert.ok(rowFor('What is the capital of France?'));
 await selectThread('Explain progressive overload');assert.ok(els.log.textContent.includes('increasing reps'));assert.ok(!els.log.textContent.includes('Added to Groceries'));assert.ok(!els.log.textContent.includes('What is my workout today'));
 await ask('How often?');assert.equal(els['chat-consent'].hidden,false);await click('chat-enable');assert.equal(general().at(-1).payload.messages.length,5);assert.ok(!JSON.stringify(general().at(-1).payload).includes('Groceries'));
 saved=JSON.parse(deviceStorage.get(key));assert.ok(saved.threads.some(t=>t.messages.some(m=>m.text==='How often?')));
 // Delete is explicit and account scoped. A failed storage write leaves the chat intact.
 await click('thread-toggle');await rowFor('What is the capital of France?').children[1].handlers.click();assert.equal(els['thread-delete-panel'].hidden,false);
 await click('thread-delete-cancel');assert.ok(rowFor('What is the capital of France?'));
 await rowFor('What is the capital of France?').children[1].handlers.click();storageFailure=true;await click('thread-delete-confirm');assert.ok(rowFor('What is the capital of France?'));assert.ok(els['thread-feedback'].textContent.includes('Could not update'));
 storageFailure=false;await rowFor('What is the capital of France?').children[1].handlers.click();await click('thread-delete-confirm');assert.ok(!rows().some(r=>r.children[0].children[0].textContent==='What is the capital of France?'));assert.equal(JSON.parse(deviceStorage.get(key)).threads.length,1);
 await click('thread-storage-toggle');assert.equal(deviceStorage.has(key),false);assert.ok(rowFor('Explain progressive overload'));assert.equal(els['thread-storage-state'].textContent,'Session history');
 await click('thread-toggle');await click('clear');assert.equal(els.log.children.length,0);
 // Invalid archives are not rendered or sent, and can be deleted without touching other storage.
 deviceStorage.set(key,JSON.stringify({version:1,threads:[{id:'bad',updated:1,messages:[{role:'system',text:'malicious'}]}]}));deviceStorage.set('unrelated-key','keep');
 listener(null);await click('sign-in');await click('thread-toggle');assert.equal(rows().length,1);assert.equal(els['thread-storage-state'].textContent,'Unreadable device history');await click('thread-storage-toggle');assert.equal(deviceStorage.has(key),false);assert.equal(deviceStorage.get('unrelated-key'),'keep');
 // A stale tab must never overwrite a changed/removed archive from another tab.
 await click('thread-storage-toggle');assert.ok(deviceStorage.has(key));deviceStorage.delete(key);await click('thread-toggle');await ask('Tell me a joke');await click('chat-enable');assert.equal(deviceStorage.has(key),false);await click('thread-toggle');assert.equal(els['thread-storage-state'].textContent,'Device history unavailable');assert.equal(els['thread-storage-toggle'].disabled,true);
 await click('sign-out');
 // Loaded archive cap is explicit, with no automatic eviction of saved chats.
 const capArchive={version:1,threads:Array.from({length:12},(_,i)=>({id:'cap-'+i,updated:Date.now()-i,messages:[{role:'user',text:'Topic '+i},{role:'assistant',text:'Response '+i}]}))};
 deviceStorage.set(key,JSON.stringify(capArchive));await click('sign-in');assert.equal(els['thread-title'].textContent,'Topic 0');await click('thread-new');assert.equal(rows().length,12);assert.ok(els['thread-feedback'].textContent.includes('Up to 12'));assert.equal(deviceStorage.get(key),JSON.stringify(capArchive));
 await rowFor('Topic 11').children[1].handlers.click();await click('thread-delete-confirm');assert.equal(JSON.parse(deviceStorage.get(key)).threads.length,11);await click('thread-new');assert.equal(els['thread-title'].textContent,'New chat');assert.equal(els.log.children.length,0);
 await click('thread-toggle');await click('thread-storage-toggle');assert.equal(deviceStorage.has(key),false);await click('sign-out');
 // Preferences: explicitly remember, review and save; attachment is separate opt-in.
 const memoryKey='basecamp.intelligence.memory.v1:test';await click('sign-in');
 const beforeMemory=requests.length;await ask('Remember that I prefer dumbbell workouts');assert.equal(requests.length,beforeMemory);assert.equal(els['memory-panel'].hidden,false);assert.ok(els['memory-fitness'].value.includes('prefer dumbbell workouts'));assert.equal(deviceStorage.has(memoryKey),false);
 await click('memory-cancel');assert.equal(deviceStorage.has(memoryKey),false);
 await ask('Remember that I prefer dumbbell workouts');els['memory-general'].value='Keep answers concise';els['memory-nutrition'].value='Quick dinners';els['memory-life'].value='Plan chores for weekends';await click('memory-save');
 assert.equal(els['memory-panel'].hidden,true);let profile=JSON.parse(deviceStorage.get(memoryKey));assert.equal(profile.enabled,false);assert.equal(profile.items.length,4);
 await ask('Should I use dumbbells?');await click('chat-enable');assert.equal(general().at(-1).payload.preferences,undefined);
 await click('memory-toggle');els['memory-enabled'].checked=true;els['memory-enabled'].handlers.change();await click('memory-save');assert.equal(els['memory-toggle'].textContent,'Memory on');
 await ask('Should I use dumbbells?');assert.equal(els['chat-consent'].hidden,false);assert.ok(els['chat-memory-text'].textContent.includes('prefer dumbbell workouts'));assert.ok(!els['chat-memory-text'].textContent.includes('Quick dinners'));await click('chat-enable');
 assert.deepEqual(general().at(-1).payload.preferences.items.map(m=>m.category),['general','fitness']);
 await ask('What is the capital of France?');assert.deepEqual(general().at(-1).payload.preferences.items.map(m=>m.category),['general']);
 await ask('What about dinner ideas?');assert.deepEqual(general().at(-1).payload.preferences.items.map(m=>m.category),['general','nutrition']);
 await ask('Tell me more');assert.deepEqual(general().at(-1).payload.preferences.items.map(m=>m.category),['general','nutrition']);await ask('Can you explain it?');assert.deepEqual(general().at(-1).payload.preferences.items.map(m=>m.category),['general','nutrition']);
 await ask('Explain a solar eclipse');await ask('Tell me more');assert.deepEqual(general().at(-1).payload.preferences.items.map(m=>m.category),['general']);
 await ask('What is my workout today?');assert.equal(els['context-memory-preview'].hidden,false);await click('approve');assert.deepEqual(models().at(-1).payload.preferences.items.map(m=>m.category),['general','fitness']);
 await ask('Generate a workout for tomorrow');assert.ok(els['plan-memory-text'].textContent.includes('dumbbell'));await click('plan-go');assert.deepEqual(requests.filter(r=>r.name===planName).at(-1).payload.preferences.items.map(m=>m.category),['fitness']);
 els['refine-message'].value='Add a longer warmup';els['refine-message'].handlers.input();await click('refine-submit');assert.deepEqual(refineRequests().at(-1).payload.preferences.items.map(m=>m.category),['fitness']);await click('action-cancel');
 await ask('Generate a dinner for tomorrow');assert.ok(els['mealplan-memory-text'].textContent.includes('Quick dinners'));await click('mealplan-go');assert.deepEqual(mealPlans().at(-1).payload.preferences.items.map(m=>m.category),['nutrition']);await click('action-confirm');
 assert.equal(ac().at(-1).payload.preferences,undefined);await ask('Why is that better?');await click('continue-enable');assert.deepEqual(continuations().at(-1).payload.preferences.items.map(m=>m.category),['general','nutrition']);
 await ask('Add milk to my grocery list');assert.equal(ap().at(-1).payload.preferences,undefined);await click('action-cancel');
 await ask('Forget Quick dinners');assert.equal(els['memory-nutrition'].value,'');assert.ok(JSON.parse(deviceStorage.get(memoryKey)).items.some(m=>m.text==='Quick dinners'));await click('memory-save');assert.ok(!JSON.parse(deviceStorage.get(memoryKey)).items.some(m=>m.text==='Quick dinners'));
 await click('memory-toggle');els['memory-fitness'].value='Eat 500 calories per day';await click('memory-save');assert.equal(els['memory-panel'].hidden,false);assert.ok(els['memory-feedback'].textContent.includes('restrictive diet'));assert.ok(JSON.parse(deviceStorage.get(memoryKey)).items.some(m=>m.category==='fitness'));await click('memory-cancel');
 await click('sign-out');assert.equal(els['memory-fitness'].value,'');assert.equal(els['memory-panel'].hidden,true);listener({uid:'another-user'});await click('memory-toggle');assert.equal(els['memory-fitness'].value,'');await click('memory-cancel');
 listener(null);await click('sign-in');assert.equal(els['memory-toggle'].textContent,'Memory on');await ask('Should I do supersets?');await click('chat-enable');assert.ok(general().at(-1).payload.preferences.items.some(m=>m.category==='fitness'));
 await click('memory-toggle');els['memory-enabled'].checked=false;await click('memory-save');await ask('Should I use dumbbells?');await click('chat-enable');assert.equal(general().at(-1).payload.preferences,undefined);
 await click('memory-toggle');els['memory-enabled'].checked=true;await click('memory-save');deviceStorage.delete(memoryKey);await ask('Should I do supersets?');await click('chat-enable');assert.equal(general().at(-1).payload.preferences,undefined);assert.equal(deviceStorage.has(memoryKey),false);
 listener(null);await click('sign-in');await ask('Remember that I prefer supersets');await click('memory-save');assert.ok(deviceStorage.has(memoryKey));
 await ask('Forget all preferences');assert.equal(els['memory-fitness'].value,'');await click('memory-save');assert.equal(deviceStorage.has(memoryKey),false);
 await click('sign-out');
 // Optional suggestions recognize explicit personal preferences only after successful replies.
 await click('sign-in');await ask('I prefer dumbbell workouts.');await click('chat-enable');assert.equal(els['memory-suggestion'].hidden,true);assert.equal(deviceStorage.has(memoryKey),false);
 await click('memory-toggle');assert.equal(els['memory-suggestions-enabled'].checked,false);els['memory-suggestions-enabled'].checked=true;els['memory-enabled'].checked=true;await click('memory-save');
 let suggestedProfile=JSON.parse(deviceStorage.get(memoryKey));assert.equal(suggestedProfile.version,2);assert.equal(suggestedProfile.suggestions,true);assert.equal(suggestedProfile.enabled,true);assert.equal(suggestedProfile.items.length,0);
 const beforeSuggestionWrites=storageWrites.length;await ask('I generally prefer workouts with supersets.');await click('chat-enable');
 assert.equal(els['memory-suggestion'].hidden,false);assert.equal(els['suggestion-text'].textContent,'I generally prefer workouts with supersets');assert.ok(els['suggestion-category'].textContent.includes('Fitness'));assert.equal(els.question.disabled,false);assert.equal(storageWrites.length,beforeSuggestionWrites);assert.equal(JSON.parse(deviceStorage.get(memoryKey)).items.length,0);assert.equal(general().at(-1).payload.preferences,undefined);
 const beforeRememberCalls=requests.length;const previousGeneral=general().length;await click('suggestion-remember');assert.equal(requests.length,beforeRememberCalls);assert.equal(els['memory-suggestion'].hidden,true);assert.ok(els['memory-suggestion-note'].textContent.includes('remembered'));assert.equal(JSON.parse(deviceStorage.get(memoryKey)).items[0].category,'fitness');
 await ask('Should I use dumbbells?');assert.equal(general().length,previousGeneral+1);assert.equal(els['chat-consent'].hidden,true);assert.ok(general().at(-1).payload.preferences.items[0].text.includes('supersets'));
 await ask('I really prefer workouts with supersets.');assert.equal(els['memory-suggestion'].hidden,true);
 // A second suggestion can be edited in the existing preference editor.
 await ask('I like quick dinners.');assert.equal(els['memory-suggestion'].hidden,false);assert.ok(els['suggestion-category'].textContent.includes('Nutrition'));await click('suggestion-edit');assert.equal(els['memory-panel'].hidden,false);assert.equal(els['memory-nutrition'].value,'I like quick dinners');assert.equal(JSON.parse(deviceStorage.get(memoryKey)).items.length,1);
 els['memory-nutrition'].value='Prefer simple dinners with leftovers';await click('memory-save');assert.equal(els['memory-panel'].hidden,true);assert.equal(els['memory-suggestion'].hidden,true);assert.ok(JSON.parse(deviceStorage.get(memoryKey)).items.some(m=>m.text==='Prefer simple dinners with leftovers'));
 // Dismissed or ignored suggestions do not recur in this signed-in session.
 await ask('I prefer to schedule chores on Saturdays.');await click('chat-enable');assert.equal(els['memory-suggestion'].hidden,false);assert.ok(els['suggestion-category'].textContent.includes('Life'));const beforeDismiss=storageWrites.length;await click('suggestion-dismiss');assert.equal(els['memory-suggestion'].hidden,true);assert.equal(storageWrites.length,beforeDismiss);
 await ask('I prefer to schedule chores on Saturdays.');assert.equal(els['memory-suggestion'].hidden,true);
 await ask('I prefer cable rows.');assert.equal(els['memory-suggestion'].hidden,false);await ask('What is the capital of France?');assert.equal(els['memory-suggestion'].hidden,true);await ask('I prefer cable rows.');assert.equal(els['memory-suggestion'].hidden,true);
 // No one-off, referential, clinical, quotation or ordinary question suggestions.
 for(const question of ['I prefer an easy workout today.','I prefer that plan.','I prefer to avoid exercise because of hip pain.','I like this recommendation.','I prefer dinner on December 16.','She said "I prefer long workouts. I like morning runs. I prefer cardio."','Do I prefer dumbbells?','I prefer taking my medication at night.']){
  await ask(question);if(!els['chat-consent'].hidden)await click('chat-enable');if(!els['review-flow'].hidden)await click('approve');assert.equal(els['memory-suggestion'].hidden,true,question);
 }
 // No proposal after failed provider reply; retry on the same message is allowed.
 chatFails=true;await ask('I prefer kettlebell circuits.');assert.equal(els['memory-suggestion'].hidden,true);await ask('I prefer kettlebell circuits.');assert.equal(els['memory-suggestion'].hidden,false);
 storageFailure=true;await click('suggestion-remember');assert.equal(els['memory-suggestion'].hidden,false);assert.ok(els['memory-suggestion-note'].textContent.includes('Could not save'));storageFailure=false;await click('suggestion-remember');assert.ok(JSON.parse(deviceStorage.get(memoryKey)).items.some(m=>m.text==='I prefer kettlebell circuits'));
 // Context lane: saving a user-written preference neither repeats the provider nor overrides current record approval.
 await ask('What is my workout today? I usually prefer short workouts.');await click('approve');assert.equal(els['memory-suggestion'].hidden,false);assert.equal(els['approved-bar'].hidden,false);const oldApprovals=reviews().length,oldContextCalls=models().length;await click('suggestion-remember');assert.equal(els['approved-bar'].hidden,false);assert.equal(models().length,oldContextCalls);
 await ask('What is my workout today?');assert.equal(reviews().length,oldApprovals);assert.equal(models().length,oldContextCalls+1);assert.ok(models().at(-1).payload.preferences.items.some(m=>m.text==='I usually prefer short workouts'));
 // Confirmed action lane: suggestion uses only the new user's statement, not the confirmed receipt or response.
 await ask('Generate a dinner for tomorrow');await click('mealplan-go');await click('action-confirm');
 await ask('Why is that better? I prefer simple lunches.');await click('continue-enable');
 assert.equal(els['memory-suggestion'].hidden,false);assert.equal(els['suggestion-text'].textContent,'I prefer simple lunches');await click('suggestion-remember');assert.ok(JSON.parse(deviceStorage.get(memoryKey)).items.some(m=>m.text==='I prefer simple lunches'));
 // Account isolation, stale edits, and cap protection.
 await click('sign-out');assert.equal(els['suggestion-text'].textContent,'');listener({uid:'another-user'});await click('memory-toggle');assert.equal(els['memory-suggestions-enabled'].checked,false);await click('memory-cancel');listener(null);await click('sign-in');await click('memory-toggle');assert.equal(els['memory-suggestions-enabled'].checked,true);await click('memory-cancel');
 await ask('I prefer barbell curls.');await click('chat-enable');assert.equal(els['memory-suggestion'].hidden,false);await click('suggestion-remember');
 // Fitness now has four items. Fifth suggestion cannot overwrite one.
 await ask('I prefer barbell bench press.');assert.equal(els['memory-suggestion'].hidden,false);assert.equal(els['suggestion-remember'].disabled,true);await click('suggestion-remember');assert.equal(JSON.parse(deviceStorage.get(memoryKey)).items.filter(m=>m.category==='fitness').length,4);await click('suggestion-dismiss');
 await ask('I like easy lunches.');assert.equal(els['memory-suggestion'].hidden,false);deviceStorage.delete(memoryKey);await click('suggestion-remember');assert.equal(deviceStorage.has(memoryKey),false);assert.equal(els['memory-suggestion'].hidden,true);assert.ok(els['memory-suggestion-note'].textContent.includes('changed elsewhere'));
 // Legacy profile migration, suggestions can be disabled without deleting memories.
 listener(null);deviceStorage.set(memoryKey,JSON.stringify({version:1,enabled:true,items:[{category:'fitness',text:'Prefer supersets'}]}));await click('sign-in');await click('memory-toggle');assert.equal(els['memory-suggestions-enabled'].checked,false);assert.equal(els['memory-fitness'].value,'Prefer supersets');els['memory-suggestions-enabled'].checked=true;await click('memory-save');assert.equal(JSON.parse(deviceStorage.get(memoryKey)).version,2);
 await click('memory-toggle');els['memory-suggestions-enabled'].checked=false;await click('memory-save');assert.equal(JSON.parse(deviceStorage.get(memoryKey)).version,1);assert.equal(JSON.parse(deviceStorage.get(memoryKey)).items.length,1);await ask('I prefer rowing.');await click('chat-enable');assert.equal(els['memory-suggestion'].hidden,true);
 await click('memory-toggle');await click('memory-clear');await click('memory-save');assert.equal(deviceStorage.has(memoryKey),false);
 // Preferences expressed while refining a plan are offered only after its review closes.
 await click('memory-toggle');els['memory-suggestions-enabled'].checked=true;els['memory-enabled'].checked=true;await click('memory-save');
 await ask('Generate a workout for tomorrow');await click('plan-go');
 els['refine-message'].value='I prefer jump rope. Include it in the warmup.';els['refine-message'].handlers.input();await click('refine-submit');
 assert.equal(els['action-panel'].hidden,false);assert.equal(els['memory-suggestion'].hidden,true);await click('action-cancel');
 assert.equal(els['memory-suggestion'].hidden,false);assert.equal(els['suggestion-text'].textContent,'I prefer jump rope');await click('suggestion-remember');
 await ask('I prefer jump rope. I like easy bike workouts.');if(!els['chat-consent'].hidden)await click('chat-enable');assert.equal(els['memory-suggestion'].hidden,false);assert.equal(els['suggestion-text'].textContent,'I like easy bike workouts');await click('suggestion-dismiss');await click('sign-out');
 // Latest-reply tools: local copy/reuse, read-only same-lane refinement, no auto actions.
 await click('sign-in');assert.equal(els['reply-tools'].hidden,true);
 await ask('Explain progressive overload');assert.equal(els['reply-tools'].hidden,true);await click('chat-enable');
 assert.equal(els['reply-tools'].hidden,false);assert.equal(els['reply-refine'].hidden,false);assert.equal(els['reply-options'].hidden,true);
 const beforeTools=requests.length,beforeCopyWrites=storageWrites.length;
 await click('reply-copy');assert.ok(copied.at(-1).trim());assert.equal(requests.length,beforeTools);assert.equal(storageWrites.length,beforeCopyWrites);assert.ok(els['reply-note'].textContent.includes('Copied'));
 clipboardFails=true;await click('reply-copy');assert.ok(els['reply-note'].textContent.includes('Could not copy'));clipboardFails=false;
 await click('reply-reuse');assert.equal(els.question.value,'Explain progressive overload');assert.equal(requests.length,beforeTools);assert.equal(els['reply-refine'].disabled,true);
 els.question.value='My unsent draft';els.question.handlers.input();await click('reply-reuse');await click('reply-refine');assert.equal(els.question.value,'My unsent draft');assert.equal(els['reply-options'].hidden,true);
 els.question.value='';els.question.handlers.input();await click('reply-refine');assert.equal(els['reply-options'].hidden,false);await click('reply-shorter');
 assert.equal(requests.length,beforeTools+1);assert.equal(requests.at(-1).name,chatName);assert.ok(requests.at(-1).payload.messages.at(-1).text.includes('shorter'));assert.equal(requests.at(-1).payload.messages.length,3);assert.equal(els['reply-options'].hidden,true);
 await click('reply-detail');assert.equal(requests.length,beforeTools+1); // Closed menu cannot dispatch a stale click.
 // A restored conversation is copyable but cannot automatically resend old permissions.
 await click('thread-new');assert.equal(els['reply-tools'].hidden,true);await click('thread-toggle');await selectThread('Explain progressive overload');
 assert.equal(els['reply-tools'].hidden,false);assert.equal(els['reply-refine'].hidden,true);await click('reply-copy');assert.equal(requests.length,beforeTools+1);
 await click('reply-refine');await click('reply-shorter');assert.equal(requests.length,beforeTools+1);
 await click('clear');await ask('How am I doing today?');await click('approve');await ask('How many steps today?');
 const priorScope=models().at(-1).payload,replyContextBefore=requests.length;
 await click('reply-refine');await click('reply-detail');assert.equal(requests.length,replyContextBefore+1);assert.equal(requests.at(-1).name,modelName);assert.deepEqual(requests.at(-1).payload.scopes,priorScope.scopes);assert.deepEqual(requests.at(-1).payload.digests,priorScope.digests);assert.equal(requests.at(-1).payload.date,priorScope.date);assert.equal(requests.at(-1).payload.messages.at(-1).role,'user');
 // Changed records must trigger the existing fresh context review, not a general-chat fallback.
 stale=true;await click('reply-refine');await click('reply-alternative');assert.equal(els['review-flow'].hidden,false);assert.equal(els['reply-tools'].hidden,true);assert.equal(requests.at(-1).name,previewName);await click('cancel-review');
 await click('clear');await ask('Generate a dinner for tomorrow');await click('mealplan-go');await click('action-confirm');assert.equal(els['reply-tools'].hidden,false);assert.equal(els['reply-refine'].hidden,true);
 await ask('Why is that better?');await click('continue-enable');assert.equal(els['reply-refine'].hidden,false);
 const recentReceipt=continuations().at(-1).payload.receipt,continuationBefore=requests.length;
 await click('reply-refine');await click('reply-alternative');assert.equal(requests.length,continuationBefore+1);assert.equal(requests.at(-1).name,continueName);assert.equal(requests.at(-1).payload.receipt,recentReceipt);assert.ok(requests.at(-1).payload.messages.at(-1).text.includes('alternatives'));assert.equal(els['action-panel'].hidden,true);
 await click('memory-toggle');assert.equal(els['reply-tools'].hidden,true);await click('memory-cancel');assert.equal(els['reply-tools'].hidden,false);
 await click('sign-out');assert.equal(els['reply-tools'].hidden,true);assert.equal(els['reply-note'].textContent,'');
 // A deliberate general-to-reviewed bridge includes only the last two exact messages.
 await click('sign-in');await ask('What is the capital of France?');await click('chat-enable');
 await ask('Should I swap barbell bench for dumbbells?');const bridgePair=general().at(-1).payload.messages.at(-1);
 const bridgeAnswer=copied.length;await click('reply-copy');assert.equal(copied.length,bridgeAnswer+1);
 const bridgeModelCount=models().length;
 await ask('Which option fits my workout today?');assert.equal(models().length,bridgeModelCount);assert.equal(els['discussion-bridge'].hidden,false);assert.equal(els['discussion-include'].checked,false);
 assert.equal(els['discussion-text'].textContent,'You: '+bridgePair.text+'\n\nIntelligence: '+copied.at(-1));assert.ok(!els['discussion-text'].textContent.includes('capital of France'));
 const priorBridgePreview=requests.length;els['discussion-include'].checked=true;els['discussion-include'].handlers.change();assert.equal(els['discussion-preview'].open,true);assert.equal(requests.length,priorBridgePreview);
 await click('cancel-review');assert.equal(els['discussion-text'].textContent,'');assert.equal(els['discussion-include'].checked,false);
 await ask('Which option fits my workout today?');assert.equal(els['discussion-include'].checked,false);
 els['discussion-include'].checked=true;els['discussion-include'].handlers.change();await click('approve');
 assert.equal(models().length,bridgeModelCount+1);
 const bridgeRequest=models().at(-1).payload;
 assert.deepEqual(bridgeRequest.messages,[bridgePair,{role:'assistant',text:copied.at(-1)},{role:'user',text:'Which option fits my workout today?'}]);assert.deepEqual(bridgeRequest.scopes,['fitness']);
 require('./intelligence-alpha/conversation-provider.cjs').validateMessages(bridgeRequest.messages);
 assert.equal(els['discussion-text'].textContent,'');assert.equal(els['discussion-bridge'].hidden,true);
 await ask('What about incline dumbbells?');assert.equal(models().at(-1).payload.messages.length,5);assert.deepEqual(models().at(-1).payload.messages.slice(0,2),bridgeRequest.messages.slice(0,2));assert.equal(els['discussion-bridge'].hidden,true);
 // General-only explicitly leaves records behind even for a normally contextual question.
 els.question.value='What is my workout today?';els.question.handlers.input();assert.equal(els['general-only'].hidden,false);
 const bridgeGeneralBefore=requests.length;await click('general-only');assert.equal(requests.length,bridgeGeneralBefore+1);assert.equal(requests.at(-1).name,chatName);assert.ok(!JSON.stringify(requests.at(-1).payload).includes('Which option fits my workout today?'));assert.ok(!JSON.stringify(requests.at(-1).payload).includes('Sample reply'));assert.equal(els['approved-bar'].hidden,true);assert.equal(els['approved-rows'].children.length,0);
 // Same date and category needs a fresh review after leaving reviewed chat.
 await ask('What is my workout today?');assert.equal(els['review-flow'].hidden,false);assert.equal(els['discussion-include'].checked,false);await click('approve');assert.equal(models().at(-1).payload.messages.length,1);
 await ask('Why is the sky blue?');assert.equal(requests.at(-1).name,chatName);assert.equal(els['approved-bar'].hidden,true);
 // Even from general lane, user can send an app-looking request as a read-only question.
 els.question.value='Add eggs to my grocery list';els.question.handlers.input();assert.equal(els['general-only'].hidden,false);const beforeGeneralOnly=requests.length;await click('general-only');assert.equal(requests.length,beforeGeneralOnly+1);assert.equal(requests.at(-1).name,chatName);assert.equal(els['action-panel'].hidden,true);
 // Oversized, sensitive, archived or non-live exchanges cannot be included.
 chatAnswer='x'.repeat(4001);await ask('Explain a workout technique');chatAnswer=null;await ask('What is my workout today?');assert.equal(els['discussion-bridge'].hidden,true);await click('cancel-review');
 chatAnswer='Contact someone@example.invalid for details';await click('clear');await ask('Explain a workout technique');await click('chat-enable');chatAnswer=null;await ask('What is my workout today?');assert.equal(els['discussion-bridge'].hidden,true);await click('cancel-review');
 await click('clear');await ask('Should I use dumbbells?');await click('chat-enable');await click('thread-new');await click('thread-toggle');await selectThread('Should I use dumbbells?');await ask('What is my workout today?');assert.equal(els['discussion-bridge'].hidden,true);await click('cancel-review');await click('sign-out');
 assert.equal(els['discussion-bridge'].hidden,true);assert.equal(els['discussion-text'].textContent,'');
 // Chat viewport, safe rendering, scroll-to-start and preserving the reader's position.
 await click('sign-in');assert.equal(els.workspace.dataset.layout,'chat');assert.equal(els['chat-window'].hidden,false);
 els.log.geometry=true;els.log.clientHeight=300;els.log.reflow();
 const longTableAnswer='## Workout comparison\n| **Option** | Sets | Notes |\n| --- | ---: | --- |\n| Dumbbells | 3 | <img src=x onerror=alert(1)> |\n| Barbell | 4 | More stability |\n\n'+('A longer explanation of this recommendation.\n').repeat(35)+'\n```\n| code | sample |\n| --- | --- |\n| 1 | 2 |\n```';
 chatAnswer=longTableAnswer;await ask('Compare two lifting techniques');await click('chat-enable');chatAnswer=null;
 assert.equal(els.workspace.dataset.layout,'chat');const longReply=els.log.children.at(-1);
 assert.equal(longReply.children[0].tag,'h3');const tableWrap=longReply.children.find(n=>n.className==='reply-table');
 assert.ok(tableWrap);assert.equal(tableWrap.children[0].tag,'table');assert.equal(tableWrap.children[0].children[0].children[0].children[1].className,'cell-right');
 assert.ok(tableWrap.textContent.includes('<img src=x onerror=alert(1)>'));assert.equal(tableWrap.children[0].children[1].children.length,2);
 assert.equal(longReply.children.filter(n=>n.className==='reply-table').length,1);assert.ok(longReply.children.at(-1).textContent.includes('| code | sample |'));assert.equal(longReply.children.at(-1).tag,'pre');
 assert.ok(els.log.scrollTop<els.log.scrollHeight-els.log.clientHeight);assert.ok(Math.abs(longReply.getBoundingClientRect().top-12)<=1);assert.equal(els['jump-latest'].hidden,false);
 await click('jump-latest');assert.equal(els.log.scrollTop,els.log.scrollHeight-els.log.clientHeight);assert.equal(els['jump-latest'].hidden,true);
 let resolveChat;chatGate=new Promise(r=>{resolveChat=r;});chatAnswer=longTableAnswer;
 await ask('Can you explain more?');assert.equal(els.question.disabled,true);
 els.log.scrollTop=0;els.log.handlers.scroll();assert.equal(els['jump-latest'].hidden,false);
 resolveChat();await new Promise(r=>setImmediate(r));chatGate=null;chatAnswer=null;
 assert.equal(els.question.disabled,false);assert.equal(els.log.scrollTop,0);assert.equal(els['jump-latest'].hidden,false);await click('jump-latest');assert.equal(els.log.scrollTop,els.log.scrollHeight-els.log.clientHeight);
 // Review, chat list, memory and consent must not be trapped in the fixed-height shell.
 await ask('What is my workout today?');assert.equal(els.workspace.dataset.layout,'review');assert.ok(els['review-flow'].scrolls.length>0);assert.equal(els['jump-latest'].hidden,true);await click('cancel-review');assert.equal(els.workspace.dataset.layout,'chat');
 await click('memory-toggle');assert.equal(els.workspace.dataset.layout,'review');assert.equal(els['chat-window'].hidden,true);await click('memory-cancel');assert.equal(els.workspace.dataset.layout,'chat');assert.equal(els['chat-window'].hidden,false);
 await click('thread-toggle');assert.equal(els.workspace.dataset.layout,'review');assert.equal(els['chat-window'].hidden,true);await click('thread-toggle');assert.equal(els.workspace.dataset.layout,'chat');
 await ask('Generate a dinner for tomorrow');assert.equal(els.workspace.dataset.layout,'review');await click('mealplan-go');assert.equal(els.workspace.dataset.layout,'review');assert.ok(els['action-panel'].scrolls.length>0);await click('action-cancel');assert.equal(els.workspace.dataset.layout,'chat');
 await click('clear');assert.equal(els['jump-latest'].hidden,true);await click('sign-out');assert.equal(els.workspace.dataset.layout,'welcome');
 // An actual click on a section-specific starter follows the existing review gate.
 await click('sign-in');const entryRequests=requests.length;assert.equal(starters[0].disabled,false);
 await starters[0].handlers.click();assert.equal(requests.length,entryRequests+1);assert.equal(requests.at(-1).name,previewName);assert.deepEqual(requests.at(-1).payload.scopes,['fitness']);assert.equal(els['review-flow'].hidden,false);await click('cancel-review');await click('sign-out');
 // Direct planner navigation comes only from verified scopes or a confirmed action type.
 await click('sign-in');assert.equal(els['planner-links'].hidden,true);await ask('How am I doing today?');assert.equal(els['planner-links'].hidden,true);await click('approve');
 assert.equal(els['planner-links'].hidden,false);assert.equal(els['planner-multiple'].hidden,false);assert.equal(els['planner-single'].hidden,true);
 const plannerTargets=els['planner-destinations'].children;
 assert.deepEqual(plannerTargets.map(a=>a.href),['train','nutrition','health','life','goals'].map(key=>'./index.html?bc-open='+key+'&build=6.1.12'));
 assert.ok(plannerTargets.every(a=>a.target==='_blank'&&a.rel==='noopener noreferrer'));
 await ask('How many steps today?');assert.equal(els['planner-single'].hidden,false);assert.equal(els['planner-single'].href,'./index.html?bc-open=health&build=6.1.12');
 await ask('Why is the sky blue?');if(!els['chat-consent'].hidden)await click('chat-enable');assert.equal(els['planner-links'].hidden,true);
 await click('clear');await ask('Add eggs to my grocery list');assert.equal(els['planner-links'].hidden,true);await click('action-confirm');
 assert.equal(els['planner-single'].href,'./index.html?bc-open=groceries&build=6.1.12');assert.equal(els['planner-single'].textContent,'Open Groceries in Basecamp');
 await ask('Why is that better?');await click('continue-enable');assert.equal(els['planner-single'].href,'./index.html?bc-open=groceries&build=6.1.12');
 await click('clear');await ask('Generate a workout for tomorrow');await click('plan-go');assert.equal(els['planner-links'].hidden,true);
 await click('action-confirm');assert.equal(els['planner-single'].href,'./index.html?bc-open=train&build=6.1.12');
 await click('clear');await ask('Log my lunch');actionFailure='functions/unavailable';await click('action-confirm');assert.equal(els['planner-links'].hidden,true);await click('action-cancel');
 await ask('Log my lunch');await click('action-confirm');assert.equal(els['planner-single'].href,'./index.html?bc-open=nutrition&build=6.1.12');assert.ok(!els['planner-single'].href.includes('Lunch'));
 await click('thread-new');assert.equal(els['planner-links'].hidden,true);await click('thread-toggle');await selectThread('Log my lunch');assert.equal(els['planner-links'].hidden,true); // restored receipts are historical
 // A model response is not a native review or a save receipt.
 await click('clear');chatAnswer='Consider adding apples to your grocery list. Please review the card below to save the change.';const phantomBefore=ac().length;
 await ask('Explain meal preparation');await click('chat-enable');assert.equal(els['action-panel'].hidden,true);assert.ok(els.feedback.textContent.includes('No action review was created'));assert.equal(ac().length,phantomBefore);assert.equal(els['recover-review'].hidden,false);await click('recover-review');assert.equal(els['action-card'].hidden,false);assert.equal(ap().at(-1).payload.command.name,'apples');assert.equal(ac().length,phantomBefore);await click('action-cancel');
 await click('clear');await ask('What meals are planned today?');await click('approve');assert.equal(els['action-panel'].hidden,true);assert.ok(els.feedback.textContent.includes('No action review was created'));assert.equal(ac().length,phantomBefore);chatAnswer=null;
 // Quick save is opt-in, account-scoped, and still sends the validated preview and confirm pair.
 await click('clear');assert.equal(els['quick-save'].textContent,'Auto-save actions: Off');await click('quick-save');
 assert.equal(els['quick-save'].textContent,'Auto-save actions: On');
 const quickBefore=ac().length;await ask("Okay, let's put apples on my grocery list");
 assert.equal(ac().length,quickBefore+1);assert.deepEqual(ac().at(-1).payload.command,ap().at(-1).payload.command);assert.match(ac().at(-1).payload.reviewId,/^[0-9a-f-]{36}$/);
 assert.equal(ac().at(-1).payload.confirm,true);assert.equal(els['action-panel'].hidden,true);assert.ok(els.log.textContent.includes('Added to Groceries'));
 await ask('Swap exercise Bench press with Incline dumbbell press');
 assert.equal(ac().length,quickBefore+1);assert.equal(els['action-card'].hidden,false);assert.ok(els['action-card'].scrolls.length>0);
 await click('action-cancel');
 actionFailure='functions/unavailable';await ask('Add oranges to my grocery list');assert.equal(els['action-panel'].hidden,false);assert.ok(els['action-feedback'].textContent.includes('Retry'));
 const quickRetry=ac().at(-1).payload;await click('action-confirm');assert.deepEqual(ac().at(-1).payload,quickRetry);
 await click('quick-save');assert.equal(els['quick-save'].textContent,'Auto-save actions: Off');
 const beforeManual=ac().length;await ask('Add bananas to my grocery list');assert.equal(ac().length,beforeManual);await click('action-cancel');
 await click('quick-save');listener({uid:'other-account'});assert.equal(els['quick-save'].textContent,'Auto-save actions: Off');listener({uid:'test'});assert.equal(els['quick-save'].textContent,'Auto-save actions: On');
 // Every batch uses one actual review and one atomic confirm even when quick-save is on.
 await click('clear');const combinedBefore=ac().length,combinedPreview=ap().length;
 await ask('Add eggs, milk, and bananas to my grocery list');assert.equal(ap().length,combinedPreview+1);assert.equal(ac().length,combinedBefore);
 assert.equal(els['action-confirm'].textContent,'Confirm 3 changes');assert.ok(els['action-details'].textContent.includes('bananas'));assert.ok(els['action-details'].textContent.includes('<img src=x>'));
 await click('action-cancel');assert.equal(ac().length,combinedBefore);
 await ask('Add eggs to my groceries and log my lunch');assert.equal(els['action-confirm'].textContent,'Confirm 2 changes');assert.equal(ac().length,combinedBefore);
 actionFailure='functions/unavailable';await click('action-confirm');assert.equal(els['action-panel'].hidden,false);const attempted=ac().at(-1).payload;
 await click('action-confirm');assert.deepEqual(ac().at(-1).payload,attempted);assert.ok(els.log.textContent.includes('Saved 2 changes together'));assert.ok(els.log.textContent.includes('Lunch'));
 assert.equal(els['planner-links'].hidden,false);
 await ask('Add eggs and milk to my grocery list');if(!els['intent-panel'].hidden)await click('intent-allow');assert.equal(ap().at(-1).payload.command.type,'batch_actions');assert.equal(els['action-confirm'].textContent,'Confirm 2 changes');await click('action-cancel');
 const noPartial=ap().length;await ask('Add eggs to my groceries and delete my workouts');if(!els['intent-panel'].hidden)await click('intent-allow');assert.equal(ap().length,noPartial);assert.ok(els.feedback.textContent.includes('Nothing was saved'));
 await click('sign-out');assert.equal(els['planner-links'].hidden,true);assert.equal(els['planner-single'].href,undefined);
 // Daily focus must not call providers on sign-in or without a saved grant.
 const focusStart=requests.length;let focusAccess={enabled:true,scopes:['life','fitness']},focusUid='test';
 windowMock.BasecampAccess={read:uid=>uid===focusUid?focusAccess:null,bind:()=>{}};
 listener({uid:'test'});focusFixtureOn=true;assert.equal(requests.length,focusStart);
 assert.equal(els['focus-launch'].hidden,false);await click('focus-launch');assert.equal(els.workspace.dataset.briefing,'true');
 assert.equal(requests.length,focusStart+1);assert.equal(requests.at(-1).name,previewName);assert.deepEqual(requests.at(-1).payload.scopes,['fitness','life']);assert.equal(els['focus-items'].children.length,2);assert.ok(!els['focus-items'].textContent.includes('8000 steps'));
 const upcomingStart=requests.length;await click('focus-upcoming');assert.equal(requests.length,upcomingStart+1);assert.deepEqual(requests.at(-1).payload.scopes,['fitness','life']);assert.equal(requests.at(-1).name,previewName);assert.ok(requests.at(-1).payload.endDate>requests.at(-1).payload.date);assert.equal(els['upcoming-items'].children.length,2);assert.ok(els['upcoming-items'].children[0].children[1].textContent.includes('Upcoming task <img src=x>'));assert.equal(els['upcoming-items'].children[0].children[1].children.length,0);
 assert.equal(els['coaching-options'].hidden,false);assert.ok(els['coaching-scope'].textContent.includes('Fitness'));assert.ok(!els['coaching-scope'].textContent.includes('Nutrition'));
 const privateTitle=els['focus-items'].children[0].children[1];assert.ok(privateTitle.textContent.includes('<img src=x>'));assert.equal(privateTitle.children.length,0);
 const discussLife=els['focus-items'].children[0].children[2];await discussLife.handlers.click();assert.deepEqual(requests.at(-1).payload.scopes,['life']);assert.equal(requests.at(-1).name,modelName);assert.ok(!JSON.stringify(requests.at(-1).payload).includes('Late task'));
 // Explicit coaching does a fresh read and one model call, not an action or estimate.
 const coachBefore=requests.length,coachWrites=ac().length,coachPreviews=ap().length;
 chatAnswer='Your next action: create a to-do called Pack gym bag tomorrow.';await click('coaching-start');assert.equal(requests.length,coachBefore+2);assert.equal(requests.at(-2).name,previewName);assert.equal(requests.at(-1).name,modelName);
 const coached=requests.at(-1).payload;assert.deepEqual(coached.scopes,['fitness','life']);assert.equal((Date.parse(coached.endDate)-Date.parse(coached.date))/86400000,6);assert.equal(coached.messages.length,1);assert.ok(coached.messages[0].text.includes('Coach me on my last 7 days'));assert.equal(ac().length,coachWrites);assert.equal(ap().length,coachPreviews);assert.equal(els['review-flow'].hidden,true);
 assert.equal(els['coach-action-row'].hidden,false);assert.equal(els['coach-action'].disabled,false);
 const coachedDate=coached.endDate,tomorrow=new Date(Date.parse(coachedDate+'T00:00:00Z')+86400000).toISOString().slice(0,10);
 coachHandoffResult={kind:'action',command:{type:'add_task',title:'Pack gym bag',date:tomorrow}};
 const preCoachAction=requests.length;await click('coach-action');
 assert.equal(requests.length,preCoachAction+2);assert.equal(requests.at(-2).name,handoffName);assert.equal(requests.at(-2).payload.anchorDate,coachedDate);assert.equal(requests.at(-2).payload.messages.length,3);
 assert.equal(requests.at(-2).payload.messages.at(-1).text,'Apply the recommended change.');const {authorizeHandoff,parseHandoff}=require('./intelligence-alpha/handoff-provider.cjs');const handoffPayload=requests.at(-2).payload,handoffEmail='fixture@example.invalid',handoffAuth={uid:'test',token:{email:handoffEmail,email_verified:true,firebase:{sign_in_provider:'google.com'}}};const validated=authorizeHandoff(handoffAuth,handoffPayload,handoffEmail,Date.parse(coachedDate+'T18:00:00Z'));assert.deepEqual(parseHandoff(JSON.stringify(coachHandoffResult),validated,Date.parse(coachedDate+'T18:00:00Z')),coachHandoffResult);assert.ok(!JSON.stringify(requests.at(-2).payload).includes('Late task'));
 assert.equal(requests.at(-1).name,actionPreview);assert.equal(ap().at(-1).payload.command.title,'Pack gym bag');assert.equal(ac().length,coachWrites);assert.equal(els['action-card'].hidden,false);
 await click('action-cancel');
 focusAccess={enabled:true,scopes:['fitness','profile','performance_goals','nutrition','lists']};chatAnswer='A useful next step is to plan a 30-minute workout tomorrow.';await ask('Coach me');
 const personalCoach=requests.at(-1).payload;assert.equal(requests.at(-1).name,modelName);assert.deepEqual(personalCoach.scopes,['fitness','nutrition','performance_goals','profile']);assert.equal(personalCoach.lookup,personalCoach.messages[0].text);assert.ok(personalCoach.lookup.includes('saved setup preferences'));assert.equal(personalCoach.messages.length,1);assert.equal(ac().length,coachWrites);
 // Natural language handoff follows the recommendation into the normal workout draft.
 coachHandoffResult={kind:'workout_plan_request',date:tomorrow,mode:'create',request:'Plan a 30-minute workout tomorrow'};await ask("Let's do it");assert.equal(requests.at(-1).name,handoffName);assert.equal(els['plan-panel'].hidden,false);assert.equal(ac().length,coachWrites);await click('plan-cancel');
 // Unsupported/historical edit cannot reach native preview.
 await ask('Coach me');coachHandoffResult={kind:'action',command:{type:'swap_exercise',exercise:'Bench press',replacement:'Bike',date:coached.date}};const oldPreviews=ap().length;await click('coach-action');assert.equal(ap().length,oldPreviews);assert.equal(ac().length,coachWrites);assert.ok(els.log.textContent.includes('Nothing was saved'));
 // A different domain may not be inferred by the resolver.
 await ask('Coach me');coachHandoffResult={kind:'action',command:{type:'add_task',title:'Pack gym bag',date:tomorrow}};await click('coach-action');assert.equal(ap().length,oldPreviews);assert.equal(ac().length,coachWrites);
 // A date-less replacement for tomorrow needs a named date in the reply.
 chatAnswer='Swap Bench press for Bike.';await ask('Coach me');coachHandoffResult={kind:'action',command:{type:'swap_exercise',exercise:'Bench press',replacement:'Bike',date:tomorrow}};await click('coach-action');assert.equal(ap().length,oldPreviews);
 // Access revocation during the handoff discards the resolved result.
 chatAnswer='Plan a workout tomorrow.';await ask('Coach me');coachHandoffResult={kind:'workout_plan_request',date:tomorrow,mode:'create',request:'Plan a workout tomorrow'};let releaseCoachHandoff;coachHandoffGate=new Promise(r=>releaseCoachHandoff=r);const pendingHandoff=click('coach-action');await Promise.resolve();focusAccess={enabled:true,scopes:['nutrition']};releaseCoachHandoff();await pendingHandoff;coachHandoffGate=null;assert.equal(els['plan-panel'].hidden,true);assert.equal(ap().length,oldPreviews);assert.ok(els.feedback.textContent.includes('Nothing was saved'));
 focusAccess={enabled:true,scopes:['fitness','profile','performance_goals','nutrition','lists']};coachHandoffResult=null;chatAnswer=null;
 // Revocation between preview and provider must stop the model call.
 let releaseCoach;focusGate=new Promise(resolve=>releaseCoach=resolve);const coachModels=models().length,coachInFlight=click('coaching-start');await Promise.resolve();focusAccess={enabled:true,scopes:['fitness']};releaseCoach();await coachInFlight;focusGate=null;assert.equal(models().length,coachModels);assert.equal(ac().length,coachWrites);
 focusAccess={enabled:true,scopes:['life','fitness']};await click('clear');await click('focus-load');const oldDiscuss=els['focus-items'].children[1].children[2];focusAccess={enabled:true,scopes:['life']};const revokedBefore=requests.length;await oldDiscuss.handlers.click();assert.equal(requests.length,revokedBefore);assert.equal(els['focus-items'].children.length,0);
 // A future-range response cannot survive access revocation.
 let releaseUpcoming;focusGate=new Promise(resolve=>releaseUpcoming=resolve);const upcomingInFlight=click('focus-upcoming');await Promise.resolve();focusAccess={enabled:true,scopes:[]};releaseUpcoming();await upcomingInFlight;focusGate=null;assert.equal(els['upcoming-items'].children.length,0);focusAccess={enabled:true,scopes:['life']};
 // Account changes discard an in-flight response and cannot reveal the prior account's records.
 let releaseFocus;focusGate=new Promise(resolve=>releaseFocus=resolve);const inFlight=click('focus-load');await Promise.resolve();listener({uid:'other-focus-account'});releaseFocus();await inFlight;focusGate=null;assert.equal(els['focus-items'].children.length,0);assert.equal(els['focus-load'].disabled,true);assert.equal(els['upcoming-items'].children.length,0);assert.equal(els['focus-launch'].hidden,true);assert.equal(els['coaching-options'].hidden,true);const noAccess=requests.length;await click('focus-load');await click('focus-upcoming');await click('coaching-start');await ask('Weekly check-in');assert.equal(requests.length,noAccess);await click('sign-out');assert.equal(els['focus-card'].hidden,true);
 // Automation management is explicitly fetched, never automatically accessed at sign-in.
 listener({uid:'test'});const autoBefore=requests.length;assert.equal(els['automation-card'].hidden,false);
 await click('automation-open');assert.equal(requests.length,autoBefore+1);assert.deepEqual(requests.at(-1).payload,{op:'get'});
 assert.equal(els['auto-workout-enabled'].checked,false);assert.equal(els['auto-meals-enabled'].checked,false);assert.equal(els['auto-focus-enabled'].checked,false);
 els['auto-workout-enabled'].checked=true;els['auto-workout-message'].value='45-minute strength session';els['auto-workout-history'].checked=true;
 await click('auto-save');assert.equal(requests.at(-1).name,autoName);assert.equal(requests.at(-1).payload.config.workout.enabled,true);assert.equal(requests.at(-1).payload.config.workout.history,true);assert.equal(requests.at(-1).payload.config.meals.enabled,false);
 assert.equal(els['auto-status'].textContent.includes('Schedules saved'),true);
 await click('automation-open');assert.equal(els['auto-workout-message'].value,'');
 let releaseAuto;autoMockGate=new Promise(r=>releaseAuto=r);const autoLate=click('automation-open');await Promise.resolve();listener({uid:'other-auto-account'});releaseAuto();await autoLate;autoMockGate=null;
 assert.equal(els['auto-workout-message'].value,'');assert.equal(els['automation-body'].hidden,true);
 listener({uid:'test'});const realNow=new Date(),draftDay=[realNow.getFullYear(),String(realNow.getMonth()+1).padStart(2,'0'),String(realNow.getDate()).padStart(2,'0')].join('-');
 autoMockState.runs.workout={key:draftDay,status:'ready',command:{type:'plan_workout',date:draftDay,today:draftDay,mode:'create',title:'Scheduled strength',exercises:[{name:'Bike',block:'Warmup',sets:1,reps:'5 min',rest:'-',trackingType:'duration',completionMode:'single',superset:''}]}};
 await click('automation-open');const reviewBtn=els['auto-results'].children[0].children.find(el=>el.textContent==='Review draft');assert.ok(reviewBtn);const autoConfirmBefore=ac().length;await reviewBtn.handlers.click();assert.equal(requests.at(-1).name,actionPreview);assert.equal(ac().length,autoConfirmBefore);assert.equal(els['action-confirm'].textContent,'Save workout');await click('action-cancel');
 await click('automation-open');await click('auto-pause');assert.equal(requests.at(-1).payload.config.workout.enabled,false);
 await click('sign-out');assert.equal(els['automation-card'].hidden,true);assert.equal(els['auto-results'].children.length,0);
 // The chat-first layout puts tools behind an explicit menu, with no new provider request.
 listener({uid:'test'});
 assert.equal(els['tools-panel'].hidden,true);const toolsCount=requests.length;
 await click('tools-toggle');assert.equal(els['tools-panel'].hidden,false);assert.equal(els['chat-window'].hidden,true);assert.equal(els['composer-area'].hidden,true);assert.equal(requests.length,toolsCount);
 await click('tools-close');assert.equal(els['tools-panel'].hidden,true);assert.equal(els['composer-area'].hidden,false);
 await click('clear');assert.equal(els['quick-save'].textContent,'Auto-save actions: On');await ask('Add eggs to my grocery list');
 const followBefore=ac().length;await ask('Add milk too');assert.deepEqual(ap().at(-1).payload.command,{type:'add_grocery',name:'milk'});assert.equal(ac().length,followBefore+1);assert.equal(els['action-panel'].hidden,true);
 const receiptBefore=requests.length;await ask('What did you just save?');assert.equal(requests.length,receiptBefore);assert.ok(els.log.textContent.includes('Last confirmed change:'));
 await click('quick-save');await ask('Add butter too');assert.equal(ac().length,followBefore+1);await click('action-confirm');
 await click('clear');const noAnchor=ap().length;await ask('Add milk too');assert.equal(ap().length,noAnchor);assert.ok(els.feedback.textContent.includes('Which list'));
 await click('clear');const chainBefore=ac().length;await ask('Plan dinners for the next 3 days and add the ingredients to my grocery list');
 assert.equal(els['mealplan-panel'].hidden,false);await click('mealplan-go');assert.equal(ap().at(-1).payload.command.type,'meal_workflow');assert.equal(ac().length,chainBefore);
 assert.equal(els['grocery-review'].hidden,false);assert.equal(els['mealplan-review'].hidden,false);assert.equal(els['action-confirm'].textContent,'Save all changes');
 await click('action-confirm');assert.equal(ac().length,chainBefore+1);assert.equal(els['action-panel'].hidden,true);
 await click('clear');await ask('Plan my dinners for next week, add the ingredients to my grocery list, and remind me to meal prep Sunday');
 assert.equal(els['mealplan-panel'].hidden,false);await click('mealplan-go');const combinedWorkflow=ap().at(-1).payload.command;assert.equal(combinedWorkflow.type,'meal_workflow');assert.equal(combinedWorkflow.task.title,'Meal prep');assert.equal(new Date(combinedWorkflow.task.date+'T00:00:00Z').getUTCDay(),0);assert.ok(els['action-details'].textContent.includes('no notification'));
 assert.equal(els['refine-tools'].hidden,false);els['refine-message'].value='Make the dinners simpler';els['refine-message'].handlers.input();await click('refine-submit');
 assert.equal(refineRequests().at(-1).payload.draft.type,'plan_weekly_meals');assert.equal(refineRequests().at(-1).payload.originalRequest,'Plan my dinners for next week');assert.equal(ap().at(-1).payload.command.type,'meal_workflow');assert.deepEqual(ap().at(-1).payload.command.task,combinedWorkflow.task);assert.equal(ac().length,chainBefore+1);
 await click('action-cancel');assert.equal(ac().length,chainBefore+1);
 // New workout generation shares only the workout clause, then presents one review.
 await click('clear');const trainingBefore=ac().length,question='Plan a workout for tomorrow, add a to-do to pack my gym bag today, and complete my habit Drink water';
 await ask(question);assert.equal(els['plan-panel'].hidden,false);assert.equal(els['plan-mode'].disabled,true);
 await click('plan-go');assert.equal(requests.filter(r=>r.name===planName).at(-1).payload.message,'Plan a workout for tomorrow');
 const training=ap().at(-1).payload.command;assert.equal(training.type,'workout_workflow');assert.deepEqual(training.actions.map(a=>a.type),['add_task','complete_habit']);
 assert.equal(els['action-plan-exercises'].hidden,false);assert.ok(els['action-details'].textContent.includes('pack my gym bag'));assert.ok(els['action-details'].textContent.includes('Drink water'));assert.equal(els['action-confirm'].textContent,'Save all changes');
 assert.equal(ac().length,trainingBefore);assert.equal(els['refine-tools'].hidden,false);
 els['refine-message'].value='Use a stationary bike instead';els['refine-message'].handlers.input();await click('refine-submit');assert.equal(refineRequests().at(-1).payload.draft.type,'plan_workout');assert.equal(refineRequests().at(-1).payload.originalRequest,'Plan a workout for tomorrow');
 assert.deepEqual(ap().at(-1).payload.command.actions,training.actions);assert.equal(ap().at(-1).payload.command.plan.exercises[0].name,'Easy stationary bike');assert.equal(ac().length,trainingBefore);
 await click('action-confirm');assert.equal(ac().length,trainingBefore+1);assert.equal(ac().at(-1).payload.command.type,'workout_workflow');assert.ok(els.log.textContent.includes('Saved together'));
 await ask('Swap exercise Easy stationary bike with Treadmill in that workout');assert.equal(ap().at(-1).payload.command.type,'swap_exercise');assert.equal(ap().at(-1).payload.command.date,training.plan.date);assert.equal(ac().length,trainingBefore+1);await click('action-cancel');
 await click('clear');await ask('Finish my workout and mark my habit Stretch as not done and add a to-do to stretch tomorrow');assert.equal(ap().at(-1).payload.command.type,'batch_actions');assert.deepEqual(ap().at(-1).payload.command.commands.map(c=>c.type),['finish_workout','miss_habit','add_task']);await click('action-cancel');assert.equal(ac().length,trainingBefore+1);
 await click('clear');const noPartialWorkout=ap().length;await ask('Plan a workout for tomorrow and delete all my to-dos');assert.equal(els['plan-panel'].hidden,true);assert.equal(ap().length,noPartialWorkout);
 await click('clear');await ask('Plan a workout for tomorrow and remind me to pack my gym bag today');assert.equal(els['plan-panel'].hidden,false);await click('plan-go');actionFailure='functions/failed-precondition';await click('action-confirm');assert.equal(els['action-panel'].hidden,true);assert.ok(els.feedback.textContent.includes('changed'));
 // First use requests only the needed category, one-time consent never persists, and
 // remembered scope changes dates without another prompt or visible review.
 let pref=null,choice='cancel',asks=[];
 windowMock.BasecampAccess={bind:()=>{},read:uid=>uid==='test'?pref:null,request:async(uid,scopes)=>{assert.equal(uid,'test');asks.push([...scopes]);if(choice==='always')pref={enabled:true,scopes:[...new Set([...(pref?.scopes||[]),...scopes])]};return choice;}};
 await click('clear');const declined=reviews().length;await ask('What is my workout today?');assert.deepEqual(asks.at(-1),['fitness']);assert.equal(reviews().length,declined);assert.equal(els['review-flow'].hidden,true);
 choice='once';const onceBefore=models().length;await ask('What is my workout today?');assert.equal(models().length,onceBefore+1);assert.equal(pref,null);assert.equal(els['review-flow'].hidden,true);
 const onceAgain=asks.length;choice='always';await ask('What is my workout today?');assert.equal(asks.length,onceAgain+1);assert.deepEqual(pref.scopes,['fitness']);assert.equal(els['review-flow'].hidden,true);assert.equal(models().at(-1).payload.messages.length,1);
 const savedPrompts=asks.length,priorReads=reviews().length,priorAnswers=models().length;const preceding=models().at(-1).payload.messages.at(-1).text;await ask('Tomorrow?');assert.equal(asks.length,savedPrompts);assert.equal(reviews().length,priorReads+1);assert.equal(models().length,priorAnswers+1);assert.equal(els['review-flow'].hidden,true);
 const tomorrowDate=new Date();tomorrowDate.setDate(tomorrowDate.getDate()+1);const nextDay=[tomorrowDate.getFullYear(),String(tomorrowDate.getMonth()+1).padStart(2,'0'),String(tomorrowDate.getDate()).padStart(2,'0')].join('-');assert.equal(models().at(-1).payload.date,nextDay);assert.equal(models().at(-1).payload.messages[0].text,preceding);assert.equal(models().at(-1).payload.messages.at(-1).text,'Tomorrow?');
 const staleBefore=models().length;stale=true;await ask('What exercises are in that workout?');assert.equal(asks.length,savedPrompts);assert.equal(models().length,staleBefore+2);assert.equal(els['review-flow'].hidden,true);assert.ok(models().at(-1).payload.messages.length>=3);
 choice='cancel';const otherBefore=models().length;await ask('What meals were planned today?');assert.deepEqual(asks.at(-1),['nutrition']);assert.equal(models().length,otherBefore);assert.equal(els['review-flow'].hidden,true);
 const rangeBefore=reviews().length,rangeAnswers=models().length,rangePrompts=asks.length;await ask('What was my workout last week?');assert.equal(reviews().length,rangeBefore+1);assert.equal(models().length,rangeAnswers+1);assert.equal(asks.length,rangePrompts);assert.equal(els['review-flow'].hidden,true);const range=reviews().at(-1).payload;assert.ok(range.endDate>range.date);assert.equal(models().at(-1).payload.endDate,range.endDate);assert.equal(models().at(-1).payload.date,range.date);await ask('Tell me more about that workout');assert.equal(models().at(-1).payload.endDate,range.endDate);assert.equal(reviews().length,rangeBefore+1);const unsupportedBefore=reviews().length;await ask('Show my workout history for the last 90 days');assert.equal(reviews().length,unsupportedBefore);assert.ok(els.feedback.textContent.includes('31 days'));
 // Catalog queries require their own grant, use a fresh query-specific preview and preserve remembered access.
 focusFixtureOn=false;await click('clear');pref={enabled:true,scopes:['nutrition']};choice='cancel';const noCatalog=models().length;await ask('Show my saved meals');assert.deepEqual(asks.at(-1),['meal_library']);assert.equal(models().length,noCatalog);
 choice='always';await ask('Show my saved meals');assert.equal(models().length,noCatalog+1);assert.deepEqual(models().at(-1).payload.scopes,['meal_library']);assert.equal(models().at(-1).payload.lookup,'Show my saved meals');const catalogReads=reviews().length,catalogPrompts=asks.length;
 await ask('Find chicken in my meal library');assert.equal(reviews().length,catalogReads+1);assert.equal(asks.length,catalogPrompts);assert.equal(models().at(-1).payload.lookup,'Find chicken in my meal library');assert.equal(els['review-flow'].hidden,true);
 choice='once';await ask('What is my age?');assert.deepEqual(asks.at(-1),['profile']);assert.equal(models().at(-1).payload.messages.length,1);assert.equal(pref.scopes.includes('profile'),false);
 await click('clear');choice='always';await ask('What is on my grocery list?');assert.deepEqual(models().at(-1).payload.scopes,['lists']);assert.equal(models().at(-1).payload.lookup,'What is on my grocery list?');
 // An explicitly allowed receipt can continue without another prompt. A
 // revoked setting, different account, or unrelated scope cannot reuse it.
 pref=null;await click('clear');await ask('Log my lunch');await click('action-confirm');
 const manualReceipt=continuations().length;await ask('Why is that better?');assert.equal(els['continue-consent'].hidden,false);assert.equal(continuations().length,manualReceipt);await click('continue-cancel');
 pref={enabled:true,scopes:['fitness','nutrition']};
 await ask('Why is that better?');assert.equal(continuations().length,manualReceipt+1);assert.equal(els['continue-consent'].hidden,true);assert.equal(continuations().at(-1).payload.messages.length,1);
 pref={enabled:true,scopes:['fitness']};await ask('What about that alternative?');assert.equal(continuations().length,manualReceipt+1);assert.equal(els['continue-consent'].hidden,false);await click('continue-cancel');
 await click('clear');pref={enabled:true,scopes:['fitness','nutrition']};await ask('What is my workout today?');await ask('What meals are planned for tomorrow?');assert.deepEqual(models().at(-1).payload.scopes,['nutrition']);assert.equal(models().at(-1).payload.messages.length,1);
 // Same-session context resumes with a new read; remembered access can carry
 // only the previous bounded same-scope pair. A revoked scope cannot reuse it.
 await click('clear');pref={enabled:true,scopes:['fitness']};await ask('What is my workout today?');
 const resumeDate=models().at(-1).payload.date,readsBeforeResume=reviews().length;
 await click('thread-new');await click('thread-toggle');await selectThread('What is my workout today?');
 assert.equal(els['approved-bar'].hidden,true);await ask('What about tomorrow?');assert.equal(reviews().length,readsBeforeResume+1);assert.equal(models().at(-1).payload.scopes[0],'fitness');assert.ok(models().at(-1).payload.date>resumeDate);assert.equal(models().at(-1).payload.messages.length,3);
 await click('thread-new');pref={enabled:true,scopes:[]};choice='cancel';await click('thread-toggle');await selectThread('What is my workout today?');
 const noResumeRead=reviews().length,noResumeModel=models().length;await ask('What about tomorrow?');assert.equal(reviews().length,noResumeRead);assert.equal(models().length,noResumeModel);assert.deepEqual(asks.at(-1),['fitness']);
 await click('clear');pref={enabled:true,scopes:['life']};
 const habitPreviews=ap().length,habitWrites=ac().length;
 await ask('Create a daily habit to stretch');
 assert.equal(ap().length,habitPreviews+1);assert.equal(ac().length,habitWrites);
 assert.equal(ap().at(-1).payload.command.type,'add_habit');assert.doesNotThrow(()=>require('./intelligence-alpha/action-provider.cjs').validateCommand(ap().at(-1).payload.command,Date.parse(ap().at(-1).payload.command.today+'T18:00:00Z')));
 assert.equal(els['action-confirm'].textContent,'Create habit');
 await click('action-confirm');assert.equal(ac().length,habitWrites+1);
 await ask('Create a routine with Stretch and Read');
 assert.equal(ap().at(-1).payload.command.type,'batch_actions');assert.equal(ac().length,habitWrites+1);
 assert.equal(els['action-confirm'].textContent,'Create 2 habits');
 await click('action-confirm');assert.equal(ac().length,habitWrites+2);
 await click('clear');chatAnswer='Stretch every day and Read every day.';await ask('Suggest a daily routine');const beforeRoutine=ap().length;
 await ask('Add those habits');assert.equal(ap().length,beforeRoutine+1);assert.equal(ap().at(-1).payload.command.type,'batch_actions');assert.equal(ac().length,habitWrites+2);await click('action-cancel');chatAnswer=null;
 console.log('PASS: per-user scheduled settings, pause, stale account response rejection; daily focus scope, account isolation, no implicit AI calls, read-only summary, and stale access checks; action and conversation regressions; separate threads, controlled scoped preferences, optional suggestions, direct remember, edit, dismiss, deduplication, migration, limits, stale-tab safety and same-lane reply controls, explicit discussion bridging and fresh review after lane changes, chat viewport, safe tables, scroll anchoring, section-aware entry, and scoped planner links.');
})().catch(e=>{console.error(e);process.exit(1)});




