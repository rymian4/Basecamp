// Device geometry only. No user/account/storage/network access.
const by=id=>document.getElementById(id);
const round=v=>Number.isFinite(v)?Math.round(v*10)/10:null;
function report(){
 const p=by('display-inset-probe'),s=getComputedStyle(p),frame=by('preview').querySelector('iframe'),rect=frame?.getBoundingClientRect();
 const v=window.visualViewport;
 return JSON.stringify({build:document.body.dataset.release,standalone:navigator.standalone===true||matchMedia('(display-mode:standalone)').matches,
 screen:[screen.width,screen.height],layout:[innerWidth,innerHeight],visual:v?[round(v.width),round(v.height),round(v.offsetTop),round(v.scale)]:null,
 safeArea:[s.paddingTop,s.paddingBottom],frame:rect?[round(rect.top),round(rect.bottom),round(rect.height)]:null,
 topEdge:round(by('bc-top-edge').getBoundingClientRect().height),bottomEdge:round(by('bc-bottom-edge').getBoundingClientRect().height)},null,2);
}
const details=by('display-troubleshooting'),out=by('display-report'),status=by('display-copy-status');
details.addEventListener('toggle',()=>{if(details.open){out.textContent=report();status.textContent=''}});
by('display-copy').addEventListener('click',async()=>{
 const text=report();out.textContent=text;
 try{await navigator.clipboard.writeText(text);status.textContent='Copied display details.'}catch{status.textContent='Select and copy the display details above.'}
});
