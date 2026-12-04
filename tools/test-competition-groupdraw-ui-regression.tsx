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
assert.ok(!source.includes("<select"), "Repeated player selects must not return");
assert.match(source, /createPortal\(/, "Floating dialog must escape the guided column's clipping");
assert.match(source, /Joueurs sélectionnés/, "Selection tab with assigned players must exist");
assert.match(source, /disabled=\{assigned\}/, "Already attributed participants must be greyed and unavailable");
assert.match(source, /currentPots\[assignedIndex\]\?\.name/, "Assigned participant must show their chapeau");
assert.match(source, /onClick=\{\(\) => transferPlayer/, "Organizer can move participants between chapeaux");
assert.match(css, /\.mss-pot-grid/, "Responsive card grid must be styled");
assert.match(css, /\.mss-pot-modal-backdrop/, "Accessible floating modal must be styled");
console.log("✅ Competition UI contract passed — chapeau cards, medallions, no per-player selects, one modal.");
