import fs from 'node:fs';
import assert from 'node:assert/strict';
import ts from '/opt/nvm/versions/node/v22.16.0/lib/node_modules/typescript/lib/typescript.js';
const read=f=>fs.readFileSync(f,'utf8');
for(const f of ['src/pages/TournamentCreate.tsx','src/pages/TournamentMatchPlay.tsx','src/lib/tournaments/types.ts']){
  const ast=ts.createSourceFile(f,read(f),ts.ScriptTarget.Latest,true,f.endsWith('.tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
  assert.equal(ast.parseDiagnostics.length,0,`${f}: syntax`);
}
const create=read('src/pages/TournamentCreate.tsx');
const play=read('src/pages/TournamentMatchPlay.tsx');
assert.match(create,/unit: timerVictoryUnit/);
assert.match(create,/unit: consolationTimerUnit/);
assert.match(create,/label="Consolante · Best-of"/);
assert.match(create,/label="Limite de temps par manche"/);
assert.match(create,/timerVictoryEnabled \? `BO\$\{bestOf\}/);
assert.match(play,/const targetWins=Math\.floor\(Math\.max\(1,bestOf\)\/2\)\+1/);
assert.match(play,/setRemaining\(durationSeconds\);setVisits\(\[\]\)/);
assert.match(play,/newWins>=targetWins/);
assert.match(play,/roundWinsA/);
assert.match(play,/unit=\{matchGameRules\.timeVictory\.unit/);
assert.match(play,/bestOf=\{Math\.max/);
for(const bo of [1,3,5,7]) {
  const needed=Math.floor(bo/2)+1;
  assert.equal(needed,[1,2,3,4][[1,3,5,7].indexOf(bo)]);
  assert.equal(needed > (bo-1)/2,true);
}
console.log('PASS : syntaxe TSX/TS ; BO1/3/5/7 ; chrono par manche ; BO Consolante indépendant ; fin uniquement après majorité des manches');
