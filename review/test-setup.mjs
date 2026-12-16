import {test} from 'node:test';
import assert from 'node:assert/strict';
import {emptyProfile,normalizeProfile,setupStepIds,scopedProfile,preferenceItems,planSetupChanges,memoryKey,deviceMemoryValue,normalizePrivateProfile} from '../setup-schema.mjs';
test('blank profile does not change existing goals, habits or navigation',()=>{
 const initial={preferences:{theme:'dark'},goals:{weeklyWorkouts:4},todoItems:{a:{title:'My habit'}},alphaStorage:{'basecamp-v6-nav-order':'["home","health"]'}};
 const result=planSetupChanges(initial,emptyProfile(),'2026-12-16');
 assert.deepEqual(Object.keys(result.updates),['preferences']);assert.equal(result.updates.preferences.theme,'dark');assert.deepEqual(result.items,[]);
 assert.equal(initial.preferences.basecampSetup,undefined);
});
test('units, chosen goal, tab priorities and starter habits apply to native model',()=>{
 const initial={preferences:{theme:'dark'},goals:{steps:5000},todoItems:{prior:{title:'Prior task',type:'task'}},alphaStorage:{'basecamp-home-layout-v1':'{}'}};
 const result=planSetupChanges(initial,{focus:['fitness','life'],units:'metric',sessions:'3',starters:['plan','walk']},'2026-12-16');
 assert.deepEqual(result.updates.preferences.measurements.systems,{mass:'metric',length:'metric',volume:'metric',temperature:'metric'});
 assert.equal(result.updates.goals.steps,5000);assert.equal(result.updates.goals.weeklyWorkouts,3);
 assert.equal(result.updates.todoItems.prior.title,'Prior task');assert.equal(result.updates.todoItems['basecamp-setup-plan'].frequency,'days');
 assert.equal(result.updates.todoItems['basecamp-setup-walk'].date,'2026-12-16');
 assert.deepEqual(JSON.parse(result.updates.alphaStorage['basecamp-v6-nav-order']),['home','workouts','lists','meals','health']);
 assert.equal(result.updates.alphaStorage['basecamp-home-layout-v1'],'{}');
});
test('repeat setup preserves existing habits and never duplicates matching titles',()=>{
 const first=planSetupChanges({todoItems:{existing:{type:'habit',title:'TAKE A WALK'}}},{starters:['plan','walk']},'2026-12-16');
 assert.equal(first.added.length,1);
 const second=planSetupChanges({todoItems:first.updates.todoItems},{starters:['plan','walk']},'2026-12-17');
 assert.deepEqual(second.added,[]);assert.ok(!Object.hasOwn(second.updates,'todoItems'));
});
test('invalid values and unsafe free text are rejected before saving',()=>{
 for(const p of [{units:'xyz'},{focus:['fitness','fitness']},{sessions:'10'},{fitnessNote:'diagnosed injury'},{nutritionNote:'400 calories a day'},{routineNote:'email private@example.com'},{fitnessNote:'sk-proj-1234567890abcdefghijkl'},{routineNote:'123-45-6789'}])assert.throws(()=>normalizeProfile(p));
});
test('AI items are bounded, category-scoped and compatible with local preference shape',()=>{
 const items=preferenceItems({focus:['fitness','nutrition','life','health'],units:'us',location:'gym',style:['strength','cardio'],equipment:['dumbbells','machines'],sessions:'4',duration:'45',fitnessNote:'Warm up first',meals:'quick',approach:'omnivore',planning:['groceries','weekly'],nutritionNote:'Simple dinners',life:['tasks','habits'],wellness:['sleep','energy'],routineNote:'Review my day'});
 assert.ok(items.length<=12);assert.ok(items.every(i=>i.text.length<=240));assert.ok(items.some(i=>i.category==='nutrition'&&i.text.includes('Simple dinners')));
 assert.deepEqual(JSON.parse(deviceMemoryValue(items)),{version:1,enabled:true,items});
 assert.notEqual(memoryKey('one'),memoryKey('two'));assert.throws(()=>deviceMemoryValue([]));
});
test('malformed existing native maps fail closed',()=>{assert.throws(()=>planSetupChanges({preferences:[]},{units:'metric'},'2026-12-16'));assert.throws(()=>planSetupChanges({todoItems:'invalid'},{starters:['plan']},'2026-12-16'));});

test('nutrition-only onboarding skips unrelated steps and does not modify their native records',()=>{
 const profile={focus:['nutrition'],meals:'quick',nutritionNote:'Simple dinners',sessions:'6',fitnessNote:'Warm up first',life:['habits'],starters:['walk'],wellness:['sleep'],routineNote:'Review my day'};
 assert.deepEqual(setupStepIds(profile),['basics','nutrition','review']);
 const initial={goals:{weeklyWorkouts:3},todoItems:{existing:{title:'Existing habit'}},preferences:{theme:'dark'}};
 const result=planSetupChanges(initial,profile,'2026-12-16');
 assert.ok(!Object.hasOwn(result.updates,'goals'));assert.ok(!Object.hasOwn(result.updates,'todoItems'));
 assert.deepEqual(result.items.map(i=>i.category),['general','nutrition','nutrition']);
 assert.equal(result.profile.choices.sessions,'');assert.deepEqual(result.profile.choices.wellness,[]);
 assert.equal(initial.goals.weeklyWorkouts,3);
});
test('focus determines each independent module step, with all modules available if no selection',()=>{
 assert.deepEqual(setupStepIds({focus:['health']}),['basics','health','review']);
 assert.deepEqual(setupStepIds({focus:['life','fitness']}),['basics','fitness','life','review']);
 assert.deepEqual(setupStepIds({focus:[]}),['basics','fitness','nutrition','life','health','review']);
 assert.equal(scopedProfile({focus:['health'],routineNote:'Morning plan',wellness:['energy']}).routineNote,'');
});

test('private personal profile is opt-in, not in setup AI memory, and can be updated or cleared',()=>{
 const personal={ageYears:32,heightCm:175.26,weightKg:78.02,gender:'man'};
 const initial={preferences:{theme:'dark'},bodyMeasurements:{foo:{weight:80}}};
 const result=planSetupChanges(initial,{focus:['nutrition'],personal},'2026-12-16');
 assert.deepEqual(result.updates.preferences.basecampPrivateProfile,{version:1,...personal});
 assert.ok(!Object.hasOwn(result.profile.choices,'personal'));
 assert.ok(!Object.hasOwn(result.updates,'bodyMeasurements'));
 assert.deepEqual(result.items,preferenceItems({focus:['nutrition']}));
 const saved={...initial,...result.updates};
 assert.deepEqual(planSetupChanges(saved,{focus:['life']},'2026-12-16').updates.preferences.basecampPrivateProfile,{version:1,...personal});
 const cleared=planSetupChanges(saved,{focus:['life'],personal:{}},'2026-12-16');
 assert.deepEqual(cleared.updates.preferences.basecampPrivateProfile,{version:1,ageYears:null,heightCm:null,weightKg:null,gender:''});
 assert.equal(cleared.updates.preferences.theme,'dark');assert.ok(!Object.hasOwn(cleared.updates,'bodyMeasurements'));
 assert.equal(initial.preferences.basecampPrivateProfile,undefined);
});
test('private profile validates numeric input and is independent of selected modules',()=>{
 for(const personal of [{ageYears:17},{ageYears:121},{ageYears:33.5},{heightCm:Infinity},{heightCm:-1},{weightKg:0},{weightKg:'75'},{gender:'unexpected'}])assert.throws(()=>normalizePrivateProfile(personal));
 const p=scopedProfile({focus:['life'],personal:{ageYears:32,heightCm:175.26,weightKg:78.02,gender:'man'}});
 assert.equal(p.personal.ageYears,32);assert.deepEqual(setupStepIds(p),['basics','life','review']);
 assert.equal(preferenceItems({personal:p.personal}).length,0);
});
