/** Run from the repository root with Node 22+ after verifying Alpha 11.4.
 * The entry point is generated separately so the versioned assets can be
 * deployed and checked before the switch. Never overwrite Classic here.
 */
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {extractSnapshot,sandboxPage} from '../alpha-sandbox.js';
const read=f=>readFileSync(f,'utf8'),write=(f,s)=>writeFileSync(f,s);
const version='6.0.0',folder='releases/'+version,origin='https://rymian4.github.io';
const source=await extractSnapshot(read('alpha.html'));
const markup=source.match(/<button type="button" id="app-sync-indicator".*?<\/button>/)[0]
 .replace('app-sync-indicator','release-sync').replace('data-state="attention"','data-state="connected"')
 .replace('Cloud sync: connecting','Synced · View sync details')
 .replace('aria-controls="cloud-panel" onclick="openAppSyncDetails()"','aria-haspopup="dialog"');
const editor=sandboxPage(source,origin)
 .replace('<button type="button" id="alpha-intelligence"',markup+'<button type="button" id="alpha-intelligence"')
 .replace(/App build 6\.0\.0-alpha\.11\.4/g,'App build '+version)
 .replace('<title>Basecamp 11 Alpha</title>','<title>Basecamp</title>')
 .replace('content="Basecamp Alpha"','content="Basecamp"')
 .replaceAll('in this preview','in your planner')
 .replace('after you save to Basecamp?','when this change syncs?')
 .replace('</head>',`<style>
 .hub-header .hub-header-actions #release-sync{display:grid!important;place-items:center;flex:none;border:0;background:none;width:44px;height:44px;padding:0}
 #release-sync .sync-symbol{display:none}
 #release-sync[data-state=connected]{color:#86e4bb}
 #release-sync[data-state=busy]{color:#deebff}
 #release-sync[data-state=attention]{color:#ffd998}
 #release-sync[data-state=connected] .sync-symbol-check,#release-sync[data-state=busy] .sync-symbol-busy,#release-sync[data-state=attention] .sync-symbol-attention{display:block}
 @media(max-width:380px){.hub-header .hub-header-actions{gap:0}.hub-header .hub-brand{min-width:0}}
 </style></head>`);
if(!editor.includes('id="release-sync"')||editor.includes('onclick="openAppSyncDetails()"')||/\bseedDemo\b|\bfetch\(|\.localStorage|\.sessionStorage/.test(editor))throw Error('Unsafe release bundle');
const hash=createHash('sha256').update(editor).digest('hex');
mkdirSync(folder,{recursive:true});
for(const file of ['alpha-connected.js','alpha-sheet.js','alpha-merge.js','alpha-sync.js','alpha-sandbox.js','alpha-codec.js','intelligence-access.css','intelligence-access.js','release-update.js']){
 write(folder+'/'+file,read(file).replaceAll('.js?build=11.4', '.js'));
}
const freeze=text=>text.replaceAll('./intelligence-access.js?build=11.1','./'+folder+'/intelligence-access.js')
 .replaceAll('./intelligence-access.css?build=11.1','./'+folder+'/intelligence-access.css');
write('planner-'+version+'.json',JSON.stringify({editor})+'\n');
write('intelligence-'+version+'.html',freeze(read('intelligence-actions.html')));
const page=freeze(read('alpha-connected.html')).replace('<title>My data · Basecamp Alpha 11.4</title>',`<title>Basecamp</title>
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Basecamp">
<link rel="manifest" href="./manifest.webmanifest?v=6">
<link rel="apple-touch-icon" sizes="180x180" href="./icons/basecamp-mountain-180.png">
<link rel="icon" type="image/png" sizes="192x192" href="./icons/basecamp-mountain-192.png">`)
 .replace('<body>',`<body data-release="${version}" data-editor-hash="${hash}">`)
 .replace('<strong id="brand">Basecamp · Alpha 11.4</strong>','<strong id="brand">Basecamp</strong>')
 .replace('<a href="./alpha.html?build=11.4" id="back">Sample preview</a>','<a href="./classic.html" id="back">Classic</a>')
 .replace('role="status">Alpha 11.4</span>','role="status">Synced</span><span id="update-dot" hidden>Update available</span>')
 .replace(/<h1>Open your planner<\/h1>[\s\S]*?<p id="account"/,`<div class="brand-art"><img src="./icons/basecamp-mountain-192.png" alt="" width="44" height="44"></div>
  <h1>Open your planner</h1>
  <p>Sign in with your Basecamp Google account to pick up where you left off.</p>
  <p id="explanation">Changes sync automatically. You choose what Intelligence can access.</p>
  <p id="account"`)
 .replace('This preview needs JavaScript.', 'Basecamp needs JavaScript.')
 .replace('This tab has an unsaved draft','This device has an unsaved draft')
 .replace('Sync details</h2>', 'Sync details</h2>\n <p id="signed-account"></p>')
 .replace('<footer><button type="button" id="activity-done"',`<div id="release-tools">
  <p class="app-build">App build ${version}</p>
  <p id="update-status" role="status"></p>
  <button id="update-check" type="button">Check for updates</button>
  <button id="update-install" class="primary" type="button" hidden>Update now</button>
  <button id="planner-backup" type="button">Download saved planner</button>
  <a id="classic-tools" href="./classic.html">Classic tools &amp; imports</a>
  <button id="manage-session" type="button">Close planner &amp; manage account</button>
  <p id="account-note" role="status"></p>
 </div>
 <footer><button type="button" id="activity-done"`)
 .replace('</style>',`
   body.viewing>header{flex:none;padding-block:env(safe-area-inset-top) 0}
   body.viewing:not([data-attention]) #toolbar:not(:has(#update-dot:not([hidden]))){display:none}
   body.viewing #toolbar{padding-block:2px}
   body.viewing #update-dot{font-size:12px;color:#92f2cc}
   .brand-art{margin-bottom:12px}.brand-art img{display:block;border-radius:12px}
   #landing [id=account]:not([hidden]){font-size:14px}
   #landing section:has(#account:not([hidden]))>h1+p{display:none}
   #login{width:100%;min-height:46px}
   #activity-dialog{overflow-y:auto}
   #release-tools{margin-top:14px;border-top:1px solid #dfe5eb;padding-top:6px}
   #release-tools button,#classic-tools{display:flex;background:none;border:none;align-items:center;width:100%;min-height:44px;text-align:left;color:#253d5c;font-size:14px;line-height:1.3;font-weight:600;padding:6px 0;text-decoration:none}
   #release-tools button.primary{background:#243447;padding:8px 10px;color:white;justify-content:center}
   #activity-dialog footer{position:sticky;bottom:0;background:white}
   #release-tools p:empty{display:none}
   #activity-dialog .app-build{font-weight:650}
   #signed-account{overflow-wrap:anywhere}
   #update-install:disabled{opacity:.6}
   @media(max-width:700px){#toolbar button{padding-inline:6px}}
 </style>`)
 .replace('src="./alpha-connected.js?build=11.4"','src="./'+folder+'/alpha-connected.js"');
if(page.includes('Alpha 11')||!page.includes('class="app-build"')||!page.includes(hash))throw Error('Release template mismatch');
write('release-entry.html',page);
console.log('Built',version,hash);
