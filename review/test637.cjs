const fs=require('fs'),read=p=>fs.readFileSync(p,'utf8'),crypto=require('crypto'),vm=require('vm'),assert=require('node:assert/strict');
const local=fs.existsSync('app637.js');
const dir=local?'':'releases/6.3.0/';
const path=local?'':'releases/6.2.5/';
async function assemble(){
 const raw=local?JSON.stringify({editor:read('editor')}):read('planner-6.1.15.json'),hash=crypto.createHash('sha256').update(JSON.parse(raw).editor).digest('hex');
 const source=read(local?'app637.js':'releases/6.3.7/alpha-connected.js'),code=source.slice(source.indexOf('function mobileScrollEditor('),source.indexOf('function status(message='));
 const helpers=['briefing.js','guide.js','home-grid.js','surface-contrast.js','visual-polish.js','workout-order.js','workout-editing.js'].map(p=>path+p).concat([local?'quick-actions.js':'releases/6.2.6/quick-actions.js'],['capture-core','meal-actions','life-actions','fitness-actions','capture-ui','capture-install'].map(p=>dir+p+'.js'));
 for(const module of ['fitness632','nutrition632','life632','planner632','meal-slots633','meal-links632','active-fitness633','active-meals633'])helpers.push((local?'':module.endsWith('633')?'releases/6.3.3/':'releases/6.3.2/')+module+'.js');
 helpers.push((local?'':'releases/6.3.4/')+'collections.js',(local?'':'releases/6.3.6/')+'exercise-names.js');
 for(const module of ['drinks-parser637','drink-presets637','drink-facts637','drink-editor637','hydration637','drink-totals637'])helpers.push((local?'':'releases/6.3.7/')+module+'.js');
 const libs=helpers.map(p=>read(p).replace(/^import .*;$/gm,'').replaceAll('export ','')).join('\n');
 const transform=new Function('document','crypto',libs+'\n'+code+';return releaseEditor;')({body:{dataset:{editorHash:hash,release:'6.3.7'}}},crypto.webcrypto);
 const html=await transform(raw);
 const empty=new Function(read(path+'demo-store.js').replaceAll('export ','')+';return emptyDemoPlanner()')();
 const chunks=[...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi)];
 for(const m of chunks)new vm.Script(m[2]);
 assert.ok(chunks.length>=4);
 assert.ok(html.includes('const capture=bcCaptureUI(send)'));
 assert.ok(html.includes('bc-advanced-meal'));
 assert.ok(html.includes("if(type==='quick-reply'"));
 assert.ok(html.includes("if(type==='chat-quick'"));
 assert.ok(html.includes("chatQuick:text=>capture.open({kind:'home',initial:text})"));
 assert.ok(!html.includes("Classic &amp; daily briefing access"));
 if(local)fs.writeFileSync('built637',html);
 return {html,empty};
}
module.exports=assemble;
if(require.main===module)assemble().then(()=>console.log('Planner composition, quick entry and private editor scripts passed.'));
