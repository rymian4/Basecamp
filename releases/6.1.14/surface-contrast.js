// Display-only palette and elevation. The immutable, hash-verified editor,
// native record data, layout, theme selection and status colors are unchanged.
export const SURFACE_CONTRAST_CSS = String.raw`
:root {
 --page:#e9edf3;
 --subtle-surface:#f1f4f8;
 --muted:#536478;
 --border:#cfd8e3;
 --border-soft:#dfe5ed;
 --input-border:#b6c4d4;
 --shadow:rgba(28,46,67,.095);
 --bc-card-elevation:0 1px 2px rgba(28,46,67,.065),0 4px 12px rgba(28,46,67,.085);
 --bc-small-elevation:0 1px 3px rgba(28,46,67,.09);
}
:root[data-theme="ocean"] {--page:#e6edf7;--subtle-surface:#f0f5fb;--border:#cbd7e6}
:root[data-theme="indigo"] {--page:#eeebf5;--subtle-surface:#f4f2fa;--border:#d6d0e4}
:root[data-theme="clay"] {--page:#f1eae5;--subtle-surface:#f8f2ee;--border:#ddd2ca}
:root[data-theme="forest"] {--page:#e7eee7;--subtle-surface:#eff5ef;--border:#cbd8ce}
:root[data-theme="midnight"] {
 --page:#0e1623;--surface:#202d40;--subtle-surface:#29394e;
 --muted:#becbdd;--border:#43546b;--border-soft:#34455c;
 --input-border:#687d97;--input-bg:#18263a;--shadow:rgba(0,0,0,.32);
 --bc-card-elevation:0 1px 2px rgba(0,0,0,.20),0 4px 12px rgba(0,0,0,.30);
 --bc-small-elevation:0 1px 3px rgba(0,0,0,.24);
}
/* Elevate the grid cell, not its clipped widget content. Keep the existing
   widget tone, drag handles, tap targets and all compact/full geometry. */
#planner-content #home #home-dashboard.bc-command-grid>.bc-grid-item {
 border-radius:15px;
 box-shadow:var(--bc-card-elevation);
}
#planner-content #home #home-dashboard.bc-command-grid>.bc-grid-item[data-bc-size=action] {border-radius:13px}
#planner-content #home #home-dashboard.bc-command-grid>.bc-grid-item>:is(.home-card,.bc-grid-shortcut,.bc-grid-compact,.bc-intel-widget,.bc-module-widget) {box-shadow:none}
:is(#planner-content #home,.bc-widget-surface) .b539-tone-light {--border:#cfd8e3;--muted:#536478;--subtle-surface:#f1f4f8}
:is(#planner-content #home,.bc-widget-surface) .b539-tone-dark {--border:#ffffff40}
/* Leave section containers and flat navigation alone. Add elevation to
   discrete groups and content cards, not every row, input or button. */
#planner-content :is(#workouts,#menu,#prep,#groceries,#lists,#todos,#custom-list,#meal-plan,#meal-templates,#progress,#fitness-library) :is(.workout-group,.grocery-group,.b5315-summary,.b53162-summary,.lists-smart-card,.lists-my-card,.todo-group,.a75-panel,.a81-panel,.a84-review-list,.a761-summary-list,.a761-insight-list,.a72-template-card,.a610-card) {
 box-shadow:var(--bc-card-elevation);
}
#planner-content :is(#menu,#prep,#workouts,#progress,#lists) :is(.b5315-meal-item,.b53162-item,.b5317-metric,.a83-measure-tile,.a91-life-metric,.a81-target) {
 border-color:var(--border);
 box-shadow:var(--bc-small-elevation);
}
#planner-content #progress .a761-insight-body>.a67-panel {box-shadow:none}
#planner-content #home #bc-widget-detail .home-card {box-shadow:none}
/* A clearly separate bottom navigation surface, without changing sticky
   header/rubber-band behavior or keyboard avoidance. */
@media(max-width:700px), (pointer:coarse) and (max-height:500px) {
 html body>.app-bottom-nav {border-top-color:var(--border);box-shadow:0 -2px 10px var(--shadow)}
}
@media print {
 #planner-content #home #home-dashboard.bc-command-grid>.bc-grid-item,
 #planner-content :is(#workouts,#menu,#prep,#groceries,#lists,#todos,#custom-list,#meal-plan,#meal-templates,#progress,#fitness-library) :is(.workout-group,.grocery-group,.b5315-summary,.b53162-summary,.lists-smart-card,.lists-my-card,.todo-group,.a75-panel,.a81-panel,.a84-review-list,.a761-summary-list,.a761-insight-list,.a72-template-card,.a610-card),
 #planner-content :is(#menu,#prep,#workouts,#progress,#lists) :is(.b5315-meal-item,.b53162-item,.b5317-metric,.a83-measure-tile,.a91-life-metric,.a81-target) {box-shadow:none}
}
`;

export function addSurfaceContrast(editor) {
 if(typeof editor!=='string'||editor.split('</head>').length!==2||editor.includes('id="bc-surface-contrast"'))throw Error('Unexpected planner layout');
 return editor.replace('</head>','<style id="bc-surface-contrast">'+SURFACE_CONTRAST_CSS+'</style></head>');
}
