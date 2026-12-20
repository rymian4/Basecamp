// The planner's existing settings remain its source of truth. Styling applies
// only to the isolated Alpha iframe; all existing controls and IDs are retained.
export function polishSettings(html){
 const css=`<style id="bc-alpha-settings-polish">
#v6-settings-dialog{border:1px solid var(--border);border-radius:20px 20px 0 0;background:var(--surface);color:var(--ink);max-height:88dvh;overflow:auto;overscroll-behavior:contain}
#v6-settings-dialog .v6-settings-groups{display:grid;gap:16px;padding:4px 0 12px}
#v6-settings-dialog .v6-settings-group{display:block;border:1px solid var(--border);border-radius:12px;background:var(--surface);padding:0;overflow:hidden;box-shadow:0 2px 5px #14203312}
#v6-settings-dialog .v6-settings-group>h3{margin:0;padding:12px 14px;font-size:12px;font-weight:800;letter-spacing:.04em;text-transform:uppercase;color:var(--accent-text);background:color-mix(in srgb,var(--accent) 13%,var(--surface));border-bottom:1px solid var(--border)}
#v6-settings-dialog .v6-settings-group>button,#v6-settings-dialog .v6-settings-group>details>summary{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;text-align:left;min-height:50px;padding:12px 14px;box-sizing:border-box;border:0;border-radius:0;background:transparent;color:var(--ink);font-weight:650;font-size:15px;line-height:1.35;white-space:normal}
#v6-settings-dialog .v6-settings-group>button+button,#v6-settings-dialog .v6-settings-group>button+details,#v6-settings-dialog .v6-settings-group>details+details,#v6-settings-dialog .v6-settings-group>details+button{border-top:1px solid var(--border)}
#v6-settings-dialog .v6-settings-group>button::after,#v6-settings-dialog .v6-settings-group>details>summary::after{content:'›';font-size:23px;color:var(--muted);font-weight:500;margin-left:auto}
#v6-settings-dialog .v6-settings-group>details[open]>summary::after{transform:rotate(90deg)}
#v6-settings-dialog .v6-settings-group>details>summary{list-style:none}
#v6-settings-dialog .v6-settings-group>details>summary::-webkit-details-marker{display:none}
#v6-settings-dialog .theme-menu{position:static;width:auto;max-width:none;margin:0;padding:12px 14px;border:0;box-shadow:none;border-top:1px solid var(--border);border-radius:0}
#v6-settings-dialog .theme-menu>h3{display:none}
#v6-settings-dialog .theme-menu>p{margin:0 0 12px}
#v6-settings-dialog .theme-grid{gap:8px}
#v6-settings-dialog .theme-option{min-height:48px}
#v6-settings-dialog #a6413-measurement-settings>div,#v6-settings-dialog #a6413-measurement-settings>p{margin:10px 14px}
#v6-settings-dialog #a6413-measurement-settings label{font-size:13px;font-weight:650}
#v6-settings-dialog #a6413-measurement-settings select{min-height:44px;width:100%;font-size:14px}
#v6-settings-dialog .a6411-pref-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:12px}
#v6-settings-dialog .hub-update-controls{padding:12px 14px}
#v6-settings-dialog .hub-update-controls .app-build{margin:0}
#v6-nav-dialog .v6-nav-row{min-height:48px;border:1px solid var(--border);border-radius:10px;margin:6px 0;padding:8px}
#v6-settings-dialog button:focus-visible,#v6-settings-dialog summary:focus-visible{outline:2px solid var(--accent);outline-offset:-3px}
</style>`;
 return html.replace('<h3>Personalization</h3>','<h3>Preferences</h3>')
 .replace('<summary>Measurement Preferences</summary>','<summary>Measurement units</summary>')
 .replace('<h3>Intelligence</h3>','<h3>Intelligence &amp; assistants</h3>')
 .replace('>Intelligence access</button>','>Built-in Intelligence data access</button>')
 .replace('</head>',css+'</head>');
}
