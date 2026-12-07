import { register } from 'node:module';
register('./kids-test-loader.mjs', import.meta.url);
import assert from 'node:assert/strict';
const { GAMES, available, beginGame, playThrow, finished, objective } = await import('../src/kids/games.ts');
const { recordGame, load, save } = await import('../src/kids/engine.ts');
assert.equal(available('discovery').length,5);assert.equal(available('precision').length,8);assert.throws(()=>beginGame('monsters','discovery'));
for(const g of GAMES){let s=beginGame(g.id,'precision');assert.ok(objective(s,true,true));assert.ok(objective(s,false,false));const j={id:'a',nickname:'Test',level:'precision',attempts:0,hits:0,sessions:0};assert.equal(recordGame(j,s),j);for(let i=0;i<g.goal;i++)s=playThrow(s,true);assert.ok(finished(s));assert.equal(s.attempts,g.goal);assert.equal(playThrow(s,true),s);const p=recordGame(j,s);assert.equal(p.games[g.id].wins,1);assert.equal(p.hits,g.goal);let miss=beginGame(g.id,'precision');for(let i=0;i<9;i++)miss=playThrow(miss,false);assert.ok(finished(miss));assert.equal(recordGame(p,miss).games[g.id].wins,1);let raw='';globalThis.localStorage={getItem:()=>raw,setItem:(_,v)=>raw=v};save([p]);assert.deepEqual(load(),[p]);}
console.log('MSS KIDS P3: OK');
