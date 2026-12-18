// The visual system layers onto the 6.1.12 contrast pass. No changes to the
// verified planner payload, record actions, user preferences or navigation.
export const VISUAL_POLISH_CSS=String.raw`
:root {
 --border:#d8e0e9;
 --border-soft:#e5eaf0;
 --bc-card-elevation:0 1px 2px rgba(28,46,67,.055),0 3px 10px rgba(28,46,67,.075);
 --bc-small-elevation:0 1px 3px rgba(28,46,67,.07);
 --bc-overdue-text:#9d373e;
 --bc-attention-text:#805219;
 --bc-success-text:#21664c;
 --bc-action-color:var(--accent);
 --bc-progress-lift:0%;
}
:root[data-theme="ocean"] {--border:#d3ddeb}
:root[data-theme="indigo"] {--border:#ddd8e9}
:root[data-theme="clay"] {--border:#e3d9d2}
:root[data-theme="forest"] {--border:#d3dfd4}
:root[data-theme="midnight"] {--border:#485970;--border-soft:#38495e;--bc-overdue-text:#f2aeb2;--bc-attention-text:#efd096;--bc-success-text:#a0d9bb;--bc-progress-lift:35%}
:is(#planner-content #home,.bc-widget-surface) .b539-tone-light {--border:#d8e0e9;--border-soft:#e5eaf0;--bc-overdue-text:#9d373e;--bc-attention-text:#805219;--bc-success-text:#21664c;--bc-progress-lift:0%}
:is(#planner-content #home,.bc-widget-surface) .b539-tone-dark {--border:#ffffff35;--border-soft:#ffffff24;--bc-overdue-text:#f2aeb2;--bc-attention-text:#efd096;--bc-success-text:#a0d9bb;--bc-progress-lift:35%}

/* Home and its actual-size widget previews share this visual language. */
:is(#planner-content #home,.bc-widget-surface) .bc-grid-shortcut[data-widget-family=tasks] {--bc-action-color:#23588e}
:is(#planner-content #home,.bc-widget-surface) .bc-grid-shortcut[data-widget-family=fitness] {--bc-action-color:#28664c}
:is(#planner-content #home,.bc-widget-surface) .bc-grid-shortcut[data-widget-family=nutrition] {--bc-action-color:#986326}
:is(#planner-content #home,.bc-widget-surface) .bc-grid-shortcut[data-widget-family=life] {--bc-action-color:#23766f}
:is(#planner-content #home,.bc-widget-surface) .bc-grid-shortcut[data-widget-tone=theme] {
 background:var(--subtle-surface);
 background:color-mix(in srgb,var(--surface) 92%,var(--bc-action-color));
 border-color:color-mix(in srgb,var(--border) 80%,var(--bc-action-color));
}
:is(#planner-content #home,.bc-widget-surface) .bc-grid-shortcut b {font-weight:720}
:is(#planner-content #home,.bc-widget-surface) :is(.bc-dash-head,.bc-module-head,.bc-grid-widget-title) {font-weight:720;letter-spacing:-.012em;line-height:1.2}
:is(#planner-content #home,.bc-widget-surface) [data-bc-size=square] :is(.bc-dash-symbol,.bc-module-icon),
:is(#planner-content #home,.bc-widget-surface) [data-bc-size=large] :is(.bc-dash-symbol,.bc-module-icon) {width:22px;height:22px;border-radius:6px}
:is(#planner-content #home,.bc-widget-surface) :is(.bc-dash-symbol,.bc-module-icon) svg {width:15px;height:15px}
:is(#planner-content #home,.bc-widget-surface) [data-bc-size=square] .bc-dashboard-widget {gap:5px}
:is(#planner-content #home,.bc-widget-surface) [data-bc-size=square] .bc-dash-stats {align-content:space-evenly;gap:4px}
:is(#planner-content #home,.bc-widget-surface) [data-bc-size=square] .bc-dash-stat {
 background:var(--subtle-surface);background:color-mix(in srgb,var(--surface) 94%,var(--metric-color));border-radius:7px;padding:4px 5px;
}
:is(#planner-content #home,.bc-widget-surface) [data-bc-size=square] .bc-dash-stat-label {font-weight:630}
:is(#planner-content #home,.bc-widget-surface) .bc-dash-bar {background:color-mix(in srgb,var(--metric-color) 17%,var(--surface))}
:is(#planner-content #home,.bc-widget-surface) .bc-module-bar {background:color-mix(in srgb,var(--module-color) 17%,var(--surface))}
:is(#planner-content #home,.bc-widget-surface) .bc-dash-bar i {background:color-mix(in srgb,var(--metric-color),var(--ink) var(--bc-progress-lift))}
:is(#planner-content #home,.bc-widget-surface) .bc-module-bar i {background:color-mix(in srgb,var(--module-color),var(--ink) var(--bc-progress-lift))}

:is(#planner-content #home,.bc-widget-surface) .bc-module-side {border-left-color:var(--border-soft)}
:is(#planner-content #home,.bc-widget-surface) .bc-life-row {border-bottom-color:var(--border-soft)}
:is(#planner-content #home,.bc-widget-surface) .bc-life-row[data-due-status="overdue"] small,
:is(#planner-content #home,.bc-widget-surface) .bc-life-next[data-due-status="overdue"] small,
:is(#planner-content #home,.bc-widget-surface) .bc-module-note [data-due-status="overdue"] {color:var(--bc-overdue-text);font-weight:700}
:is(#planner-content #home,.bc-widget-surface) [data-module-size=large] .bc-life-side {gap:4px;justify-content:center}
:is(#planner-content #home,.bc-widget-surface) [data-module-size=large] .bc-life-row {align-items:start;gap:5px;padding:4px 0}
:is(#planner-content #home,.bc-widget-surface) [data-module-size=large] .bc-life-row strong {white-space:normal;overflow-wrap:anywhere;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2}
#planner-content #home .home-intro .v6-home-head-actions .home-link {border-radius:10px;border-color:var(--border);font-weight:680}
#planner-content #home .home-intro .v6-home-head-actions .v6-goals-link {background:color-mix(in srgb,var(--surface) 88%,var(--accent));color:var(--accent-text)}
#planner-content #home .home-intro .v6-home-head-actions .v6-home-customize {width:44px;min-height:44px}

/* Consistent, flat header controls (not another row of elevated cards).
   The established one-scroll-surface mobile header and safe areas stay intact. */
.hub-header .hub-header-actions :is(#alpha-intelligence,#app-settings-toggle,#bc-notification-bell) {border-radius:10px}
.hub-header .hub-header-actions #alpha-intelligence {background:#ffffff12;border-color:#ffffff38}
.hub-header .hub-header-actions :is(#app-settings-toggle,#bc-notification-bell) {background:transparent}

/* Consistent section typography and secondary controls across modules.
   Don't blanket-style every button, label or active tab. */
#planner-content :is(#home,#workouts,#history,#menu,#groceries,#prep,#lists,#todos,#custom-list,#progress,#training-plan,#fitness-library,#meal-plan) :is(.bc-page-head,.a71-log-head,.fl-head,.progress-heading) h2 {font-weight:740;letter-spacing:-.028em}
#planner-content :is(#workouts,#menu,#prep,#todos,#custom-list) .bc-date-nav>.bc-date-step {border-color:var(--border);background:var(--surface);color:var(--accent-text)}
#planner-content :is(#workouts,#menu,#prep,#todos,#custom-list) .bc-date-nav>.a97-date-today {background:var(--accent-soft);border-color:var(--accent-border)}
#planner-content :is(.home-card-head,.a75-panel-head,.a67-heading,.a651-section-title,.p52-head)>h3 {font-weight:720;letter-spacing:-.012em}
#planner-content :is(#fitness-library,#training-plan,#meal-plan,#menu,#prep,#workouts,#progress,#lists,#todos,#custom-list,#groceries) :is(.a610-card,.a72-template-card,.a81-panel,.a75-panel,.a84-review-list,.a761-summary-list,.a761-insight-list,.b5315-summary,.b53162-summary,.grocery-group,.workout-group,.todo-group) {border-color:var(--border)}

/* Fitness: the existing section marker supplies the tint, not a new status.
   Only genuinely checked sets receive the completed treatment. */
#planner-content #workouts .workout-group>summary {
 background:var(--subtle-surface);background:color-mix(in srgb,var(--surface) 93%,var(--train-section-color,var(--accent)));
 color:var(--ink);border-bottom-color:var(--border-soft);
}
#planner-content #workouts .workout-group>summary small {color:var(--muted);font-weight:600}
#planner-content #workouts .set-check[data-set-exercise].completed,#planner-content #workouts .b5313-set-card .set-check.completed {
 background:color-mix(in srgb,var(--surface) 88%,var(--bc-success-text));border-color:var(--bc-success-text);color:var(--bc-success-text)
}
#planner-content #workouts .set-check[data-set-exercise].completed .set-status {color:var(--bc-success-text)}
#planner-content #workouts .b5313-set-card {border-color:var(--border);background:var(--surface)}
#planner-content #workouts .b5313-set-card .b5313-actuals {border-top-color:var(--border-soft)}
/* Life: highlight the overdue state, not the entire task. */
#planner-content #todos .todo-group[data-agenda-kind=overdue]>h3 {
 background:color-mix(in srgb,var(--surface) 91%,var(--bc-overdue-text));border-color:color-mix(in srgb,var(--border) 75%,var(--bc-overdue-text));color:var(--bc-overdue-text)
}
#planner-content #todos .todo-group[data-agenda-kind=overdue]>h3 small,
#planner-content :is(#todos,#custom-list) .todo-row.todo-overdue .todo-due {color:var(--bc-overdue-text);font-weight:700}
#planner-content #todos .habit-compact-stats,
#planner-content #lists .a91-life-metric {background:color-mix(in srgb,var(--surface) 94%,var(--b533-teal));border-color:var(--border)}
#planner-content :is(#lists,#todos,#custom-list,#groceries) :is(.todo-row,.grocery-item,.my-list-row) {border-bottom-color:var(--border-soft)}
/* Nutrition: different macro tints and a green log control make real
   recorded versus planned states distinct while keeping every meal visible. */
#planner-content #menu .b5315-metric {background:color-mix(in srgb,var(--surface) 94%,var(--macro-color));border-color:var(--border-soft)}
#planner-content #menu .b5315-meal-item[data-eaten=true] {border-color:color-mix(in srgb,var(--border) 76%,var(--bc-success-text))}
#planner-content #menu .b5315-meal-item .meal-log-button[aria-pressed=true] {
 background:color-mix(in srgb,var(--surface) 87%,var(--bc-success-text));border-color:var(--bc-success-text);color:var(--bc-success-text)
}
#planner-content #groceries .grocery-group>summary {background:color-mix(in srgb,var(--surface) 94%,var(--b533-teal));color:var(--ink)}
/* Health and Wellness: neutral blue-violet metric tiles, not invented health
   severity colors. Charts/readings retain their original semantic styles. */
#planner-content #progress :is(.a75-stat-grid>div,.a82-recovery-data>div,.a83-measure-tile,.a66-stat,.a67-stat) {background:color-mix(in srgb,var(--surface) 95%,var(--b533-blue));border-color:var(--border)}
#planner-content #progress .a81-target {border-color:var(--border)}
#planner-content #progress :is(.a81-reading,.a761-summary-row,.a75-reading,.a75-average-row) {border-bottom-color:var(--border-soft)}
/* Settings and notifications: readable grouping, not a shadow on every row. */
#v6-settings-dialog,#v6-settings-dialog #cloud-panel {background:var(--page)}
#v6-settings-dialog .v6-settings-heading {background:var(--surface);border-bottom-color:var(--border)}
#v6-settings-dialog #cloud-panel .v6-settings-group {background:var(--surface);border-color:var(--border);box-shadow:var(--bc-small-elevation)}
#v6-settings-dialog #cloud-panel .v6-settings-group>h3 {font-weight:700;letter-spacing:.035em}
#v6-settings-dialog #cloud-panel .v6-settings-group>button,#v6-settings-dialog #cloud-panel .v6-settings-group>details>summary {border-bottom-color:var(--border-soft)}
#bc-inbox-dialog .bc-notice-group[data-attention=true] {color:var(--bc-attention-text)}
#bc-inbox-dialog .bc-notice-row[data-attention=true] .bc-notice-open small {color:var(--bc-attention-text);font-weight:650}
#bc-inbox-dialog .bc-notice-row {border-bottom-color:var(--border-soft)}
#bc-inbox-dialog .bc-notice-action {border-radius:9px;font-weight:680}
@media(max-width:380px) {
 #planner-content #home .home-intro .v6-home-head-actions .v6-home-customize {width:40px;min-height:40px}
}
@media(max-width:340px) {
 :is(#planner-content #home,.bc-widget-surface) [data-bc-size=square] .bc-dash-stat {padding:3px 4px}
 :is(#planner-content #home,.bc-widget-surface) [data-bc-size=large] :is(.bc-dash-symbol,.bc-module-icon),
 :is(#planner-content #home,.bc-widget-surface) [data-bc-size=square] :is(.bc-dash-symbol,.bc-module-icon) {width:19px;height:19px}
}
@media print {#v6-settings-dialog #cloud-panel .v6-settings-group {box-shadow:none}}
`;
export function addVisualPolish(editor) {
 if(typeof editor!=='string'||editor.split('</head>').length!==2||editor.includes('id="bc-visual-polish"'))throw Error('Unexpected planner layout');
 return editor.replace('</head>','<style id="bc-visual-polish">'+VISUAL_POLISH_CSS+'</style></head>');
}
