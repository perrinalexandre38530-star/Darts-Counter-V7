import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { projectX01MatchBoard } from "../src/lib/x01v3/x01MatchScoreboard.ts";

const players = [
  { id: "p1", name: "Rising 1" }, { id: "p2", name: "Rising 2" },
  { id: "p3", name: "Cool Hand" }, { id: "p4", name: "Elite 2" },
];
const teams = [
  { id: "t1", name: "BOT Rising IA", color: "#ff55aa", players: players.slice(0, 2) },
  { id: "t2", name: "BOT Élite IA", color: "#ffcf57", players: players.slice(2) },
];
const base = {
  isTeamsMode: true, players, teams, startScore: 501, playing: true, activePlayerId: "p3",
  scores: { p1: 261, p2: 261, p3: 378, p4: 378 },
  teamSetsWon: { t1: 0, t2: 1 }, teamLegsWon: { t1: 0, t2: 0 },
  // These must not be used for team counters.
  setsWon: { p1: 7, p3: 9 }, legsWon: { p2: 12 },
};
const before = JSON.stringify(base);
const result = projectX01MatchBoard(base);
assert.deepEqual(result.rows.map(({id, name, sets, legs, remaining}) => ({id, name, sets, legs, remaining})), [
  { id:"t1", name:"BOT Rising IA", sets:0, legs:0, remaining:261 },
  { id:"t2", name:"BOT Élite IA", sets:1, legs:0, remaining:378 },
]);
assert.equal(result.activeRowId,"t2");
assert.deepEqual(result.rows[1].members.map(p => p.id), ["p3","p4"]);
assert.equal(result.rows[0].color,"#ff55aa");
assert.equal(JSON.stringify(base),before);
assert.equal(projectX01MatchBoard({...base,activePlayerId:"p2"}).activeRowId,"t1");
assert.equal(projectX01MatchBoard({...base,activePlayerId:"p4"}).activeRowId,"t2");
assert.equal(projectX01MatchBoard({...base,playing:false}).activeRowId,null);
assert.equal(projectX01MatchBoard({...base,scores:{p1:0,p2:0,p3:378,p4:378}}).rows[0].remaining,0);
assert.equal(projectX01MatchBoard({...base,scores:{p2:67,p3:378,p4:378}}).rows[0].remaining,67);
assert.equal(projectX01MatchBoard({...base,scores:{p3:378,p4:378}}).rows[0].remaining,501);
assert.equal(projectX01MatchBoard({...base,teamLegsWon:{t1:2,t2:1}}).rows[0].legs,2);
assert.equal(projectX01MatchBoard({...base,teams:[...teams,{...teams[1],id:"t3"}]}).rows.length,0);
assert.equal(projectX01MatchBoard({...base,teams:[teams[0],{...teams[1],players:[]}]}).rows.length,0);
const duel = projectX01MatchBoard({...base, isTeamsMode:false, players:players.slice(0,2), activePlayerId:"p2"});
assert.equal(duel.rows.length,2);
assert.equal(duel.rows[0].sets,7);
assert.equal(duel.rows[1].legs,12);
assert.equal(duel.activeRowId,"p2");
assert.equal(projectX01MatchBoard({...base,isTeamsMode:false}).rows.length,0);
assert.equal(projectX01MatchBoard({...base,isTeamsMode:false,players:players.slice(0,1)}).rows.length,0);
// Screen wiring: shared portrait/landscape layout + dedicated quick landscape shell.
const page=readFileSync(new URL("../src/pages/X01PlayV3.tsx",import.meta.url),"utf8");
const layout=readFileSync(new URL("../src/components/gameplay/GameplayLayout.tsx",import.meta.url),"utf8");
assert.match(page,/const showDuelMatchBoard = matchBoard\.rows\.length === 2/);
assert.match(page,/matchScoreboard=\{matchBoardElement\}/);
assert.doesNotMatch(page,/x01ql-match-score/);
assert.doesNotMatch(page,/x01ql-active-scroll/);
assert.match(layout,/<X01FitContent className="x01-active-slot">/);
assert.match(page,/isQuickParty && \(showDuelMatchBoard \|\| isTeamsMode/);
assert.equal((layout.match(/className="msc-gameplay-match-board"/g)||[]).length,2);
// P3: ticker restored for every match with a scoreboard; metadata lives
// in the same fixed panel before the table, not in either header.
assert.match(page,/headerFullBleedImage=\{showDuelMatchBoard \|\| showFullX01TickerHeader \? tickerX01 : undefined\}/);
assert.match(page,/headerCenter=\{showDuelMatchBoard \? null :/);
assert.match(page,/className="x01-match-board-panel"[\s\S]*?<X01SingleLineMatchInfo>[\s\S]*?<\/X01SingleLineMatchInfo>[\s\S]*?<X01MatchScoreboard rows=\{matchBoard.rows\}/);
assert.match(page,/function X01SingleLineMatchInfo[\s\S]*?className="x01-match-info-strip"/);
assert.match(page,/forceLayout=\{isGameplayLandscape \? "tablet" : "phone"\}/);
assert.doesNotMatch(page,/matchBoardHeading/);
const styles=readFileSync(new URL("../src/components/X01MatchScoreboard.css",import.meta.url),"utf8");
assert.match(styles,/\.x01-duel-layout \.msc-gameplay-header > img\s*\{[\s\S]*?object-fit: contain !important/);
assert.match(readFileSync(new URL("../src/components/X01ResponsivePlay.css",import.meta.url),"utf8"),/grid-template-columns:minmax\(0,1fr\) minmax\(0,1fr\)/);

console.log("PASS X01 scoreboard: 4-player doubles, engine counters, active teammate, zero/undo/reset projection, 2-player duel, excluded multi, Arcade & Quick Party slot wiring, ticker and compact metadata strip.");
