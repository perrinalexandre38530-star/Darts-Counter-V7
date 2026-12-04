import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// Structural UI regression: the deployment build separately compiles the complete React app.
// This test runs in the project's ESM esbuild regression runner without bundling react-dom/server.
const path = resolve(process.cwd(), "src/components/tournament/TournamentGroupDrawEditor.tsx");
const styles = resolve(process.cwd(), "src/components/tournament/TournamentGroupDrawEditor.css");
const source = readFileSync(path, "utf8");
const css = readFileSync(styles, "utf8");
assert.match(source, /currentPots\.map\(\(pot, index\) => \(/, "Each pot must have its own card");
assert.match(source, /<article key=\{pot\.id\} className="mss-pot-card"/, "Pot cards replace the old select layout");
assert.match(source, /aria-label=\{`Modifier \$\{pot\.name\}`\}/, "One edit button per chapeau");
assert.match(source, /<Medal player=\{player\}/, "The real participant medallion is displayed in each pot");
assert.match(source, /avatarDataUrl \|\| player\.avatarUrl \|\| player\.avatar/, "Reuse existing user and bot avatar fields");
assert.equal((source.match(/<select/g) || []).length, 2, "Only the auto/manual group configuration may have selects; never one per player");
assert.match(source, /createPortal\(/, "Floating dialog must escape the guided column's clipping");
assert.match(source, /Joueurs sélectionnés/, "Selection tab with assigned players must exist");
assert.match(source, /Joueurs disponibles/, "Unselected tab must contain only available players");
assert.match(source, /modalTab === "selected" \? !isAssigned : isAssigned/, "Selected players must disappear from the available tab");
assert.match(source, /groupCountMode === "manual"/, "Organizer must be able to set the number of groups");
assert.match(source, /capacityFor\(destination\)/, "A chapeau must reject additions once full");
assert.ok(!source.includes("changePotCount("), "Pot count must be controlled by group count, not separate plus/minus controls");
assert.ok(!source.includes("disabled={assigned}"), "Assigned players stay editable in both tabs");
assert.match(source, /beginMove\(player\.id\)/, "A selected player can initiate a move");
assert.match(source, /moveTarget\.playerIds\.filter/, "Full destination exposes individual occupants to exchange");
assert.match(source, /commitMove\(id\)/, "Clicking an occupant commits the exchange");
assert.match(source, /targetIsFull/, "Full destination must require an exchange instead of overflowing");
assert.match(source, /currentPots\[assignedIndex\]\?\.name/, "Assigned participant must show their chapeau");
assert.match(source, /onClick=\{\(\) => beginMove/, "Organizer can move participants between chapeaux");
assert.match(css, /\.mss-pot-grid/, "Responsive card grid must be styled");
assert.match(css, /\.mss-pot-modal-backdrop/, "Accessible floating modal must be styled");
console.log("✅ Competition UI contract passed — chapeau cards, medallions, no per-player selects, one modal.");
