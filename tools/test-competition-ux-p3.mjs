// MSS COMPETITIONS P3 — user-facing navigation contract.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (file) => readFileSync(new URL("../" + file, import.meta.url), "utf8");
const view = read("src/pages/TournamentView.tsx");
const create = read("src/pages/TournamentCreate.tsx");
const viewCss = read("src/styles/competition-experience-v1.css");
const createCss = read("src/styles/competition-create-refresh-v1.css");
const editorCss = read("src/components/tournament/TournamentGroupDrawEditor.css");

assert.ok(!view.includes("PageAdBanner"), "Tournament view must not display an ad banner");
assert.match(view, /poolSubTab.*useState/, "Pools must have content sub-tabs");
assert.match(view, /setPoolRound\(round\)/, "A single active round must be selectable");
assert.match(view, /shownRound.*rounds\[0\]/, "Pools must default to one round");
assert.match(view, /standingsScope.*useState/, "General and group rankings must remain available");
assert.match(view, /mss-comp-dialog-overlay/, "Admin controls must use floating dialog");
assert.match(view, /quickMenuOpen && !publicSpectator && isCompetitionAdmin/, "Only admins may open the tools modal");
assert.match(create, /openInfo\("guided_help"\)/, "Help must be available as a floating icon");
assert.match(create, /mss-comp-guided-header-steps/, "Numbered stages must be inside the compact Type toolbar");
assert.match(create, /mss-comp-guided-step-number/, "Every stage needs a numbered control");
assert.match(create, /\{idx \+ 1\}<\/button>/, "Stage navigation must display its step number");
assert.match(create, /summaryGroups\.map/, "Left competition summary must populate from current settings");
assert.match(create, /guidedFurthestStep/, "Previously reached settings must remain in the live summary");
assert.doesNotMatch(create, /mss-comp-guided-mobile-steps/, "Portrait must share the same toolbar stage strip");
assert.match(createCss, /msc-competition-create-ticker-frame/, "Portrait ticker must have a centered frame");
assert.match(createCss, /mss-comp-summary-row/, "Competition summary rows must have readable responsive layout");
// P9: main stage must scroll independently while Continue/Create stays visible.
assert.match(create, /className="mss-comp-guided-step-scroll"[^>]+role="region"[^>]+tabIndex=\{0\}/,
  "Every guided step must expose a keyboard-focusable independent scrolling region");
assert.match(create, /<\/div>\s*<GuidedFooter final=\{currentGuidedKey === "recap"\} \/>/,
  "The fixed Continue/Create footer must follow, never live inside, the scroll region");
assert.match(createCss, /grid-template-rows:auto minmax\(0,1fr\) auto!important/,
  "Competition workspace must reserve separate grid tracks for toolbar, scroll and footer");
assert.match(createCss, /overflow-y:auto!important;overflow-x:hidden!important/,
  "Scrollable stage must permit vertical scrolling without horizontal overflow");
assert.match(createCss, /msc-competition-create-recap-step[^\n]*mss-comp-recap-layout/,
  "Recap must be inside the scrollable stage rather than clipped");

assert.match(create, /TournamentGroupDrawEditor/, "Chapeau/group editor must stay connected");
assert.match(create, /"pools_draw", "pools_scoring", "rules", "match_format", "recap"/,
  "Scoring and encounter format are two separate stages after pool draw");
assert.match(create, /mss-comp-scoring-layout/, "Group standings need a dedicated setup screen");
assert.match(create, /mss-comp-match-settings/, "Best-of, tours and bracket must be moved out of game rules");
assert.match(create, /standingsRules: \{ \.\.\.poolStandingsRules \}/,
  "Group ranking policy must be persisted in tournament stages");
assert.match(create, /poolStandingsRules: \{ \.\.\.poolStandingsRules \}/,
  "Group ranking policy must also be retained in tournament metadata");
assert.match(create, /setQualifiersPerGroup\(value\)/, "The organizer can select qualifying places per pool");
assert.match(createCss, /msc-competition-create-scoring-step/, "Scoring has responsive section styling");
assert.match(createCss, /msc-competition-create-match-step/, "Encounter format has responsive section styling");

assert.match(viewCss, /@media \(orientation:portrait\)/, "Portrait view layout is required");
assert.match(viewCss, /@media \(orientation:landscape\)/, "Landscape view layout is required");
assert.match(createCss, /mss-comp-guided-workspace-bar/, "Guided configuration must have compact toolbar");
assert.match(editorCss, /mss-pot-group-card/, "Pot/group cards must remain visible and editable");
console.log("COMPETITIONS P3 UI contract: OK");
