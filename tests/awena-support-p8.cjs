const assert = require('node:assert/strict');
const path = require('node:path');
const dir = process.argv[2];
const {answerAwenaLiveStats: answer} = require(path.resolve(dir,'AwenaLiveStatsP5P6.js'));
const {supportGuides} = require(path.resolve(dir,'AwenaSupportP8.js'));
let n=0; const check=(ok)=>{assert.ok(ok);n++};
for(const g of supportGuides){
 for(const name of g.names){const r=answer(name,{});check(r?.knowledgeTopic===`guide:${g.id}:summary`);check(r.text.includes('Veux-tu'));}
 const r=answer(g.names[0],{});const ctx={extra:{awenaKnowledgeTopic:r.knowledgeTopic}};
 for(const q of ['oui','explique davantage',r.actions[0].prompt,`${g.names[0]} détails`]){const d=answer(q,ctx);check(d?.knowledgeTopic===`guide:${g.id}:details`);check(d.text.includes(g.detail));check(d.actions.length===0);}
}
for(const q of ['ouvre les sauvegardes','lance cast tv','jouer au cricket','score actuel samsung tv','oui','MSS-REGLES-DETAIL:cricket']) check(!answer(q,{}));
console.log(`${n} assertions P8 OK`);
