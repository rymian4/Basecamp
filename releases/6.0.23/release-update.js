// Keep the version label readable by existing Home Screen installations.
// Accept production releases only. An Alpha version never triggers a switch.
function version(text){
 const value=/^(?:App build\s+)?(\d+(?:\.\d+){2,})$/i.exec(text?.trim())?.[1];
 return value&&value.split('.').every(n=>Number.isSafeInteger(Number(n)))?value:null;
}
function newer(next,current){
 const a=next.split('.').map(Number),b=current.split('.').map(Number);
 for(let i=0;i<Math.max(a.length,b.length);i++){
  const delta=(a[i]||0)-(b[i]||0);
  if(delta)return delta>0;
 }
 return false;
}

export function installUpdates({win,doc,build,canUpdate}){
 const current=version(build),el=id=>doc.getElementById('update-'+id);
 const check=el('check'),install=el('install'),status=el('status'),badge=el('dot');
 if(!current||!check||!install||!status||!badge)return;
 let available=null,busy=false,lastCheck=-Infinity,interrupted=false;
 const feedback=el('feedback');
 const message=(text,announce=false)=>{
  if(status.textContent!==text)status.textContent=text;
  if(feedback&&announce){feedback.textContent=text;feedback.hidden=!text;}
 };
 const setAvailable=()=>{
  badge.hidden=install.hidden=!available;
  badge.textContent=available?'Update app ↑':'Update app';
  badge.title=available?'Install Basecamp '+available:'';
  if(!available&&feedback){feedback.hidden=true;feedback.textContent='';}
 };
 const url=()=>{
  const next=new URL('./index.html',win.location.href);
  next.searchParams.set('hub_refresh',String(win.Date.now()));
  return next;
 };
 async function readBuild(){
  const controller=new AbortController();
  const timeout=win.setTimeout(()=>controller.abort(),12000);
  try{
   const response=await win.fetch(url().href,{cache:'no-store',credentials:'omit',redirect:'error',
    referrerPolicy:'no-referrer',signal:controller.signal});
   if(!response.ok||response.redirected)return null;
   const page=new win.DOMParser().parseFromString(await response.text(),'text/html');
   return version(page.querySelector('.app-build')?.textContent);
  }finally{win.clearTimeout(timeout)}
 }
 async function run(action='poll'){
  if(busy||doc.hidden||(action==='install'&&!available))return;
  const now=win.Date.now();
  if(action==='poll'&&now>=lastCheck&&now-lastCheck<60000)return;
  busy=true;interrupted=false;lastCheck=now;
  check.disabled=install.disabled=badge.disabled=true;
  if(action==='check'||action==='install')message('Checking for updates…',action==='install');
  try{
   // Recheck on tap in case the release was rolled back, replaced or went offline.
   const target=available,latest=await readBuild();
   if(!latest)throw Error();
   available=newer(latest,current)?latest:null;
   setAvailable();
   if(!available){
    message(newer(current,latest)?'This version is newer than the published app.':'Basecamp is up to date.');
    return;
   }
   message('Version '+available+' is available.',action==='install');
   if(action!=='install'||latest!==target||interrupted||doc.hidden)return;
   let ready;
   try{ready=await canUpdate()}catch{}
   if(interrupted||doc.hidden)return;
   if(ready!==true){
    message(typeof ready==='string'&&ready.trim()?ready:'Finish syncing before updating.',true);
    return;
   }
   const next=url();
   next.searchParams.set('build',latest);
   win.location.replace(next.href);
  }catch{
   message('Couldn’t check for updates. Check your connection and try again.',action==='install');
  }finally{busy=false;check.disabled=install.disabled=badge.disabled=false}
 }
 check.onclick=()=>run('check');
 install.onclick=badge.onclick=()=>run('install');
 const cancel=()=>{interrupted=true};
 install.closest?.('dialog')?.addEventListener('close',cancel);
 doc.addEventListener('visibilitychange',()=>doc.hidden?cancel():run());
 win.addEventListener('pagehide',cancel);
 win.addEventListener('pageshow',e=>run(e?.persisted?'resume':'poll'));
 win.addEventListener('online',()=>run('resume'));
 win.setInterval(()=>run(),60000);
 run();
}
