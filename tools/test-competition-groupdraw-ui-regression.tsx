import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// Structural UI regression: the deployment build separately compiles the complete React app.
// The project regression runner reads source without bundling react-dom/server.
const path = resolve(process.cwd(), "src/components/tournament/TournamentGroupDrawEditor.tsx");
const styles = resolve(process.cwd(), "src/components/tournament/TournamentGroupDrawEditor.css");
const source = readFileSync(path, "utf8");
const css = readFileSync(styles, "utf8");

assert.match(source, /currentPots\.map\(\(pot, index\) =>/, "One visual pot card per configured chapeau");
assert.match(source, /<article key=\{pot\.id\} className="mss-pot-card"/, "Use individual chapeau cards");
assert.match(source, /<Medal player=\{player\}/, "Show player medallions");
assert.match(source, /avatarDataUrl \|\| player\.avatarUrl \|\| player\.avatar/, "Reuse original profile avatars");
assert.equal((source.match(/<select/g) || []).length, 2, "Only group count controls use selects");
assert.match(source, /aria-label=\{"Remplacer " \+ player\.name\}/, "Replace is direct on each existing player");
assert.match(source, /onClick=\{\(\) => removePlayer\(id\)\}/, "Remove is direct on each existing player");
assert.match(source, /openPicker\(\{ type: "add", potIndex: index \}\)/, "A single add action per chapeau");
assert.match(source, /disabled=\{full \|\| availablePlayers\.length === 0\}/, "Cannot overfill a chapeau");
assert.match(source, /createPortal\(/, "Candidate picker must float outside the scrolling wizard");
assert.match(source, /Joueurs disponibles/, "List of free players");
assert.match(source, /Joueurs sélectionnés — autres chapeaux/, "List of assigned players from the other chapeaux");
assert.match(source, /players\.filter\(player => !assignmentsByPlayer\.has\(player\.id\)\)/, "Assigned players disappear from the available list");
assert.match(source, /replacePotPlayer\(currentPots, picker\.playerId, candidateId\)/, "One tap performs replacement or swap");
assert.match(source, /addPotPlayer\(currentPots, candidateId, picker\.potIndex, capacityFor\(picker\.potIndex\)\)/, "Add obeys pot capacity");
assert.match(source, /groupCountMode === "manual"/, "Group count can be set manually");
assert.ok(!source.includes("chooseDestination("), "No multi-step destination selection");
assert.ok(!source.includes("movingPlayerId"), "No old multi-step move wizard");
assert.ok(!source.includes("changePotCount("), "Pot count follows group count");
assert.match(css, /\.mss-pot-simple-member/, "Readable inline card actions");
assert.match(css, /\.mss-pot-picker-option/, "Large click targets in the one-step candidate picker");
console.log("✅ Competition UI simplified: one-click add, remove, replace or swap; no intermediate destination wizard.");
