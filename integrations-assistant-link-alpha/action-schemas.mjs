import * as z from 'zod/v4';
const title=z.string().min(1).max(120),date=z.string().length(10),quantity=z.string().max(80),num=z.number().nonnegative(),setNumber=z.number().int().min(1).max(100);
const block=z.enum(['Warmup','Activation','MobilityWork','Cardio','Skill','Power','Lift','Accessories','Core','Conditioning','Cooldown','Stretching','Recovery']),trackingType=z.enum(['completion','reps','weight_reps','duration','weight_duration','distance','distance_duration']),completionMode=z.enum(['sets','single']),sets=z.number().int().min(1).max(20),target=z.string().min(1).max(80),rest=z.string().max(80);
const exercise=z.strictObject({name:title,block,sets,reps:target,rest,trackingType,completionMode,superset:z.string().max(30)});
const actuals=z.strictObject({reps:num.int().optional(),weight:z.strictObject({value:num,unit:z.enum(['lb','kg','oz','g'])}).optional(),durationSeconds:num.int().optional(),distance:z.strictObject({value:num,unit:z.enum(['mi','km','m','yd','ft'])}).optional()}).nullable();
const mealType=z.enum(['Pre-workout','Post-workout','Breakfast','Morning snack','Lunch','Afternoon snack','Dinner','Dessert','Evening snack','Protein shake','Drink','Other']);
const recipe=z.strictObject({servings:z.number().int().min(1).max(8),portion:z.literal(1),ingredients:z.array(z.strictObject({name:z.string().max(100),quantity:z.number().positive().max(10000),unit:z.string().max(20),category:z.enum(['Produce','Meat & seafood','Dairy & eggs','Bread & grains','Canned & frozen','Pantry & condiments','Beverages','Other'])})).min(1).max(12),instructions:z.string().min(1).max(900)});
const macros=z.strictObject({calories:num.max(20000).optional(),protein:num.max(2000).optional(),carbs:num.max(2000).optional(),fat:num.max(2000).optional()}).nullable();
export const lifeOptions=[z.strictObject({type:z.literal('add_task'),title,date}),z.strictObject({type:z.literal('complete_task'),title,date:date.optional()}),z.strictObject({type:z.literal('complete_habit'),title,date:date.optional()}),z.strictObject({type:z.literal('rename_task'),title,date,newTitle:title}),z.strictObject({type:z.literal('reschedule_task'),title,date,newDate:date}),z.strictObject({type:z.literal('set_task_priority'),title,date,priority:z.enum(['normal','high'])}),z.strictObject({type:z.literal('reopen_task'),title,date})];
export const groceryOptions=[z.strictObject({type:z.literal('add_grocery'),name:title,quantity:quantity.optional()}),z.strictObject({type:z.literal('check_grocery'),name:title}),z.strictObject({type:z.literal('uncheck_grocery'),name:title}),z.strictObject({type:z.literal('set_grocery_quantity'),name:title,quantity})];
export const fitnessOptions=[
 z.strictObject({type:z.literal('plan_workout'),date,mode:z.enum(['create','replace']),title,exercises:z.array(exercise).min(1).max(20)}),
 z.strictObject({type:z.literal('log_workout_set'),date,exercise:title,setNumber,actuals}),
 z.strictObject({type:z.literal('unlog_workout_set'),date,exercise:title,setNumber}),
 ...['complete_exercise','skip_exercise','restore_exercise'].map(t=>z.strictObject({type:z.literal(t),date,exercise:title})),
 ...['finish_workout','reopen_workout'].map(t=>z.strictObject({type:z.literal(t),date})),
 z.strictObject({type:z.literal('add_exercise'),date,exercise:title,section:block,completionMode,sets,target,rest,trackingType}),
 z.strictObject({type:z.literal('swap_exercise'),date,exercise:title,replacement:title}),
 z.strictObject({type:z.literal('edit_exercise_prescription'),date,exercise:title,changes:z.strictObject({completionMode:completionMode.optional(),sets:sets.optional(),target:target.optional(),rest:rest.optional(),trackingType:trackingType.optional()})})
];
export const nutritionOptions=[
 z.strictObject({type:z.literal('plan_meals'),date,meals:z.array(z.strictObject({mealType:z.enum(['Breakfast','Morning snack','Lunch','Afternoon snack','Dinner','Evening snack']),name:title,recipe})).min(1).max(6)}),
 ...['log_meal','unlog_meal'].map(t=>z.strictObject({type:z.literal(t),date,target:title})),
 z.strictObject({type:z.literal('log_new_meal'),date,name:title,mealType,nutrition:macros})
];

import {PROFILE,MULTI,GOALS} from './setup-actions.mjs';
export const profileOptions=z.union(Object.entries(PROFILE).map(([preference,values])=>z.strictObject({type:z.literal('set_profile_preference'),preference:z.literal(preference),value:MULTI.includes(preference)?z.array(z.enum(values)).max(values.length):z.enum(values)})));
export const goalOptions=z.union(Object.entries(GOALS).map(([goal,[unit,min,max]])=>z.strictObject({type:z.literal('set_goal'),goal:z.literal(goal),value:z.number().min(min).max(max)})));
