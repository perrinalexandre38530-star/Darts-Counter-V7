// Run: compile the two guide files with tsc --target es2020 --module commonjs --outDir /tmp/awena-p7, then node tests/awena-social-p7.cjs /tmp/awena-p7
const assert = require('node:assert/strict');
const path = require('node:path');
const dir = process.argv[2];
if (!dir) throw Error('Provide compiled CommonJS directory');
const {answerAwenaLiveStats: answer} = require(path.resolve(dir,'AwenaLiveStatsP5P6.js'));
const {socialGuides} = require(path.resolve(dir,'AwenaSocialP7.js'));
let count=0; const check=(condition)=>{assert.ok(condition);count++};
for(const g of socialGuides){
 for(const name of g.names){const r=answer(name,{});check(r?.knowledgeTopic===`guide:${g.id}:summary`);check(r.text.includes('Veux-tu'));}
 const r=answer(g.names[0],{});const ctx={extra:{awenaKnowledgeTopic:r.knowledgeTopic}};
 for(const q of ['oui','explique davantage',r.actions[0].prompt,`${g.names[0]} détails`]){const d=answer(q,ctx);check(d?.knowledgeTopic===`guide:${g.id}:details`);check(d.text.includes(g.detail));check(d.actions.length===0);}
}
for(const q of ['ouvre la messagerie','lance X01 online','jouer au cricket','score actuel X01 online','MSS-REGLES-DETAIL:cricket','oui']) check(!answer(q,{}));
check(answer('invitations salon online',{}).knowledgeTopic==='guide:shares:summary');
check(answer('comment jouer en ligne',{}).knowledgeTopic==='guide:online:summary');
check(answer('moyenne x01',{}).knowledgeTopic==='guide:avg:summary');
console.log(`${count} assertions OK`);
