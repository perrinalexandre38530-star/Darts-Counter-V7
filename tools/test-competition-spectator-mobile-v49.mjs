// P26: contrôle de non-régression sans dépendances externes.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const view = readFileSync(new URL('../src/pages/TournamentView.tsx', import.meta.url), 'utf8');
const detail = readFileSync(new URL('../src/components/tournament/MatchDetailCard.tsx', import.meta.url), 'utf8');
const stats = readFileSync(new URL('../src/components/tournament/TournamentAdvancedStats.tsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/styles/competition-experience-v1.css', import.meta.url), 'utf8');
const required = [
  [view, 'data-mss-spectator={publicSpectator ? "true" : "false"}', 'portée spectateur'],
  [view, 'mss-spectator-mobile-nav', 'navigation mobile spectateur'],
  [view, 'aria-selected={tab === key}', 'onglet actif accessible'],
  [view, 'mss-spectator-standings-mobile', 'classements mobiles'],
  [view, 'mobileSpectator={publicSpectator}', 'câblage des tableaux spectateurs'],
  [view, 'mss-spectator-standing-metrics', 'indicateurs F/PPR mobiles'],
  [detail, 'mss-comp-detail-hero-row', 'entête de fiche match responsive'],
  [detail, 'mss-comp-detail-stats-grid', 'statistiques du match responsive'],
  [stats, 'mss-stats-bar-row', 'barres statistiques responsive'],
  [stats, 'mss-stats-radar-layout', 'radars responsive'],
  [css, '(orientation:portrait) and (max-width:720px)', 'portrait téléphone'],
  [css, '(orientation:landscape) and (max-height:600px) and (max-width:1024px)', 'paysage téléphone'],
  [css, '.mss-spectator-mobile-nav', 'navigation tactile'],
  [css, '.mss-spectator-standings-desktop{display:none!important;}', 'table large masquée en mobile'],
];
for (const [source, snippet, label] of required) {
  assert.ok(source.includes(snippet), `Manquant : ${label}`);
}
assert.ok((view.match(/mobileSpectator=\{publicSpectator\}/g) || []).length >= 3, 'Toutes les tables de classement doivent recevoir la vue spectateur');
assert.ok(css.includes('.mss-competition-refresh .mss-spectator-mobile-nav { display:none; }'), 'Navigation spécifique cachée en desktop');
console.log(`P26 OK — ${required.length + 2} vérifications de structure et responsive spectateur.`);
