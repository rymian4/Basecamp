// Verify the real host resize listeners without a live account or keyboard.
const test=require('node:test');
const assert=require('node:assert/strict');

function surface(values={}){
 const events=new Map(),css={},attrs={};
 return {...values,css,attrs,style:{setProperty:(k,v)=>{css[k]=v}},
  toggleAttribute:(name,on)=>{attrs[name]=on},
  addEventListener:(name,listener)=>events.set(name,listener),
  emit:name=>events.get(name)()};
}
async function fixture(){
 const {createAlphaSheet}=await import('../alpha-sheet.js');
 const v=surface({height:844,offsetTop:0,scale:1});
 const win=surface({innerWidth:390,innerHeight:844,visualViewport:v});
 const body=surface(),sheet=surface({open:false});
 const api=createAlphaSheet({win,doc:{body,getElementById:id=>id==='chat-sheet'?sheet:surface()},
  origin:'https://example.test',current:()=>false,dirty:()=>false,onSaved(){},onReturn(){}});
 return {v,win,body,sheet,api};
}
test('planner viewport follows keyboard and top offset while chat is closed',async()=>{
 const {v,win,body,sheet}=await fixture();
 v.height=431;v.emit('resize');
 assert.equal(body.attrs['data-soft-keyboard'],true);
 assert.equal(body.css['--visible-height'],'431px');
 v.offsetTop=92;v.emit('scroll');
 assert.equal(body.css['--visible-top'],'92px');
 assert.deepEqual(sheet.css,{});
 v.offsetTop=0;v.height=844;win.emit('pageshow');
 assert.equal(body.attrs['data-soft-keyboard'],false);
});
test('soft keyboard with panned viewport stays aligned, pinch zoom does not reflow the sheet',async()=>{
 const {v,body,sheet}=await fixture();
 sheet.open=true;v.emit('resize');
 assert.equal(body.attrs['data-soft-keyboard'],false);
 assert.equal(body.css['--chat-space'],'51px');
 assert.equal(sheet.css['--height'],'793px');
 Object.assign(v,{scale:2,height:410,offsetTop:64});v.emit('resize');v.emit('scroll');
 assert.equal(body.attrs['data-soft-keyboard'],false);
 assert.equal(sheet.css['--height'],'793px');
 Object.assign(v,{scale:1,height:453,offsetTop:380});v.emit('resize');
 assert.equal(body.attrs['data-soft-keyboard'],true);
 assert.equal(sheet.css['--height'],'453px');
 assert.equal(sheet.css['--bottom'],'11px');
});
