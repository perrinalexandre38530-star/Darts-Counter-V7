import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import TournamentGroupDrawEditor from "../src/components/tournament/TournamentGroupDrawEditor";
import type { TournamentPlayer } from "../src/lib/tournaments/types";

const players: TournamentPlayer[] = Array.from({ length: 16 }, (_, i) => ({
  id: `player-${i + 1}`,
  name: `Joueur numéro ${i + 1}`,
  rating: 100 - i * 5,
  avatarDataUrl: `/avatars/test-${i + 1}.png`,
}));
const markup = renderToStaticMarkup(React.createElement(TournamentGroupDrawEditor, {
  players,
  groupCount: 4,
  mode: "by_level",
  onModeChange: () => undefined,
  assignments: null,
  onAssignmentsChange: () => undefined,
  pots: null,
  onPotsChange: () => undefined,
}));
assert.equal((markup.match(/class="mss-pot-card"/g) || []).length, 4, "One visual pot card per configured group");
assert.equal((markup.match(/aria-label="Modifier Chapeau [1-4]"/g) || []).length, 4, "One edit action per pot, not per player");
assert.equal((markup.match(/class="mss-pot-member"/g) || []).length, 16, "Every participant appears in a card");
assert.ok(markup.includes("mss-pot-medal"), "Player portraits should be rendered");
assert.ok(markup.includes("test-1.png"), "Existing avatars should be reused");
assert.ok(!markup.includes("<select"), "Repeated native player dropdowns must not return");
assert.ok(markup.includes("Repartir de zéro"), "Organizer can restart assignment manually");
console.log("✅ Competition UI contract passed — four chapeau cards, 16 medallions, one Modify per card.");
