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
assert.match(create, /Math\.abs\(idx - step\) > 2/, "Keep at most five guided steps visible");
assert.match(create, /TournamentGroupDrawEditor/, "Chapeau/group editor must stay connected");
assert.match(viewCss, /@media \(orientation:portrait\)/, "Portrait view layout is required");
assert.match(viewCss, /@media \(orientation:landscape\)/, "Landscape view layout is required");
assert.match(createCss, /mss-comp-guided-workspace-bar/, "Guided configuration must have compact toolbar");
assert.match(editorCss, /mss-pot-group-card/, "Pot/group cards must remain visible and editable");
console.log("COMPETITIONS P3 UI contract: OK");
