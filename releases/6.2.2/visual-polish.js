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
#v6-settings-dialog #cloud-panel .v6-settings-heading {margin:0 -16px 12px;padding:8px 16px;min-height:60px;background:var(--surface);border-bottom:1px solid var(--border);gap:12px}
#v6-settings-dialog #cloud-panel .v6-settings-heading h2 {font-size:20px;line-height:1.2;margin:0}
#v6-settings-dialog #cloud-panel .v6-settings-heading button {min-height:44px;padding:6px 14px;font-size:14px;box-shadow:none}
#v6-settings-dialog #cloud-panel .v6-settings-heading button:focus-visible {outline:2px solid var(--accent-text);outline-offset:2px}
#v6-settings-title:focus {outline:none}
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
/* Section fills are intentionally separate from the page, white card body,
   and the much lighter accent-soft used for chips/selected tabs. Use explicit
   palettes so a deeper page theme cannot swallow a section heading. */
:root {
 --bc-section-fill:#ccd7e4;--bc-section-ink:#34475c;--bc-section-meta:#364b60;--bc-section-border:#a0b0c3;
 --bc-section-done:#c7ddce;--bc-section-done-ink:#20533b;--bc-section-done-border:#a1b9a8;
 --bc-section-overdue:#ebd0d3;--bc-section-overdue-ink:#852e36;--bc-section-overdue-border:#cba2a6;
}
:root[data-theme="ocean"] {--bc-section-fill:#c5d7eb;--bc-section-ink:#1d4f84;--bc-section-meta:#304d6e;--bc-section-border:#9eb5cd}
:root[data-theme="indigo"] {--bc-section-fill:#d5cae8;--bc-section-ink:#59468f;--bc-section-meta:#4d4066;--bc-section-border:#b1a1cc}
:root[data-theme="clay"] {--bc-section-fill:#e5cec2;--bc-section-ink:#803b2a;--bc-section-meta:#6b4639;--bc-section-border:#c5a899}
:root[data-theme="forest"] {--bc-section-fill:#c1d7c8;--bc-section-ink:#235743;--bc-section-meta:#344f40;--bc-section-border:#9ebaa6}
:root[data-theme="midnight"] {
 --bc-section-fill:#3a506e;--bc-section-ink:#e8f0ff;--bc-section-meta:#d3dfef;--bc-section-border:#607a99;
 --bc-section-done:#315847;--bc-section-done-ink:#d1f0de;--bc-section-done-border:#5a8e74;
 --bc-section-overdue:#633d49;--bc-section-overdue-ink:#ffdee2;--bc-section-overdue-border:#a16d78;
}
/* The preview and history use a644-review-section, not workout-group.
   Match these actual rendered section headers as well as the native groups. */
:root .a644-review-section>summary,
#planner-content #workouts #bc-train-preview .a644-review-section>summary,
#planner-content #workouts .workout-group:not([data-complete=true])>summary:not(.is-drop-group),
#planner-content #workouts .bc-session-section>h3,
#planner-content #groceries .grocery-group>summary,
#planner-content #todos .todo-group:not([data-agenda-kind=overdue])>h3,
#planner-content #custom-list .custom-list-items .home-list-title,
#planner-content #meal-library-view .meal-library-group h3,
#planner-content :is(#lists,#custom-list,#todos,#progress) .home-card:not(.home-hero)>.home-card-head {
 background:var(--bc-section-fill);color:var(--bc-section-ink);
 box-shadow:inset 0 -1px 0 var(--bc-section-border);
}
:root .a644-review-section>summary small,
#planner-content #workouts #bc-train-preview .a644-review-section>summary small,
#planner-content #workouts .workout-group:not([data-complete=true])>summary small,
#planner-content #workouts .bc-session-section>h3 small,
#planner-content #groceries .grocery-group>summary small,
#planner-content #todos .todo-group:not([data-agenda-kind=overdue])>h3 small {
 color:var(--bc-section-meta);
}
:root .a644-review-section,
#planner-content #workouts .workout-group,
#planner-content #groceries .grocery-group {
 border-color:var(--bc-section-border);
}
/* Nested groups remain subordinate to their top-level headers. */
:root .a644-review-unit>summary,
#planner-content #workouts .superset-cluster:not([data-complete=true])>summary.superset-cluster-heading {
 background:var(--bc-section-fill);
 background:color-mix(in srgb,var(--bc-section-fill) 60%,var(--surface));
 color:var(--bc-section-ink);
 box-shadow:inset 0 -1px 0 var(--border);
}
:root .a644-review-unit>summary small {color:var(--bc-section-meta)}
/* True completion and overdue states keep their distinct semantic treatment. */
#planner-content #workouts .workout-group[data-complete=true]>summary:not(.is-drop-group),
#planner-content #workouts .superset-cluster[data-complete=true]>summary.superset-cluster-heading {
 background:var(--bc-section-done);color:var(--bc-section-done-ink);
 box-shadow:inset 0 -1px 0 var(--bc-section-done-border);
}
#planner-content #workouts .workout-group[data-complete=true]>summary small {color:var(--bc-section-done-ink)}
#planner-content #workouts .workout-group>summary .group-chevron {border-color:currentColor}
#planner-content #todos .todo-group[data-agenda-kind=overdue]>h3 {
 background:var(--bc-section-overdue);color:var(--bc-section-overdue-ink);border-color:var(--bc-section-overdue-border);
}
#planner-content #todos .todo-group[data-agenda-kind=overdue]>h3 small {color:var(--bc-section-overdue-ink)}
/* Header action should read as a button, not a tinted patch of the canvas. */
#planner-content #home .home-intro .v6-home-head-actions .v6-goals-link {
 background:var(--surface);border-color:var(--bc-section-border);
 box-shadow:var(--bc-small-elevation);color:var(--accent-text);
}

/* Final consistency pass: keep all existing touch areas and layout geometry.
   Do not conflate a resolved skipped exercise with a checked exercise. */
:root {
 --bc-section-skipped:#ecd9bb;--bc-section-skipped-ink:#734913;--bc-section-skipped-border:#cbb38e;
}
:root[data-theme="midnight"] {
 --bc-section-skipped:#654e2f;--bc-section-skipped-ink:#f8e5c3;--bc-section-skipped-border:#967755;
}
#planner-content #workouts .workout-group:has(.b53142-skipped)>summary:not(.is-drop-group),
#planner-content #workouts .superset-cluster:has(.b53142-skipped)>summary.superset-cluster-heading {
 background:var(--bc-section-skipped);color:var(--bc-section-skipped-ink);
 box-shadow:inset 0 -1px 0 var(--bc-section-skipped-border);
}
#planner-content #workouts .workout-group:has(.b53142-skipped)>summary small {color:var(--bc-section-skipped-ink)}
#planner-content #workouts .workout-group[data-complete=true]:has(.b53142-skipped)>summary>span:first-child::before {background:var(--bc-section-skipped-ink)}
#planner-content #workouts .b53142-skipped .b5313-exercise-count {color:var(--bc-attention-text)}
#planner-content #lists .a91-life-attention small,
#planner-content #lists .a91-life-shortcuts .a91-life-attention,
#planner-content :is(#lists,#todos,#custom-list) .todo-row.todo-overdue .todo-due {color:var(--bc-overdue-text);font-weight:700}
/* The existing highlighted tab stays underlined, with additional contrast
   and a quiet fill; use the actual navigation selection attributes only. */
#planner-content>.v6-subtabs>button.active,
#planner-content :is(.a651-view-nav,.a72-subtabs,.a73-tabs,#fitness-library .fl-switch)>button[aria-pressed="true"] {
 background:var(--bc-section-fill);color:var(--bc-section-ink);border-bottom-color:var(--accent);font-weight:750;
 border-radius:7px 7px 0 0;
}
#planner-content #menu .b53-week button[aria-current=date],
#planner-content .habit-tracker-week button[aria-pressed=true] {
 background:var(--bc-section-fill);color:var(--bc-section-ink);border-color:var(--accent);box-shadow:inset 0 0 0 1px var(--accent);
}
#planner-content #menu .b53-week button[data-meal-day-state=logged][aria-current=date] small {color:var(--bc-section-done-ink)}
#planner-content #menu .b53-week button[data-meal-day-state=partial][aria-current=date] small {color:var(--bc-section-skipped-ink)}
#planner-content #progress #a81-health-views:not([hidden]) {margin-bottom:10px}
#planner-content #progress .a76-progress-head {margin-bottom:8px}
#planner-content :is(.bc-page-head,.a71-log-head,.fl-head,.progress-heading) h2 {font-weight:740;letter-spacing:-.025em;line-height:1.18}
#planner-content :is(.bc-page-head,.a71-log-head,.a76-head-actions,.b533-train-tools,.a81-head) :is(button.primary,button.v6-module-button,button.home-link,#a97-workout-options-toggle,#bc-train-preview-toggle) {border-radius:10px;font-weight:700}
#planner-content :is(.bc-page-head,.a71-log-head,.a76-head-actions,.b533-train-tools,.a81-head) button.v6-module-button {border-color:var(--bc-section-border);background:var(--surface)}
/* Keep fixed Home cells. The featured task and secondary list follow the
   headings directly instead of floating in the center of the two columns. */
:is(#planner-content #home,.bc-widget-surface) :is([data-module-widget=todos],[data-module-widget=habits])[data-module-size=large] .bc-module-content {
 justify-content:flex-start;gap:5px;padding-top:4px;
}
:is(#planner-content #home,.bc-widget-surface) :is([data-module-widget=todos],[data-module-widget=habits])[data-module-size=large] .bc-life-side {
 justify-content:flex-start;gap:5px;padding-top:3px;
}
:is(#planner-content #home,.bc-widget-surface) :is([data-module-widget=todos],[data-module-widget=habits])[data-module-size=large] .bc-life-next {
 padding:5px 6px;border-radius:7px;background:color-mix(in srgb,var(--surface) 94%,var(--module-color));
}

`;
export function addVisualPolish(editor) {
 if(typeof editor!=='string'||editor.split('</head>').length!==2||editor.includes('id="bc-visual-polish"'))throw Error('Unexpected planner layout');
 const health=editor.match(/<nav id="a81-health-views"[^>]*>[\s\S]*?<\/nav>/g);
 const heading='<div class="progress-heading bc-page-head a76-progress-head">';
 if(!health||health.length!==1||editor.split(heading).length!==2)throw Error('Unexpected health navigation layout');
 // Move the existing nav node; preserve its exact markup, IDs, hidden flag,
 // handlers, and initial state. Other progress navs stay where they are.
 const arranged=editor.replace(health[0],'').replace(heading,health[0]+heading);
 return arranged.replace('</head>','<style id="bc-visual-polish">'+VISUAL_POLISH_CSS+'</style></head>');
}
