import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../',import.meta.url));
const tmp = mkdtempSync(join(tmpdir(),'mss-sync-p2-'));
try {
  execFileSync(process.platform==='win32'?'tsc.cmd':'tsc',['--strict','--target','es2022','--module','commonjs','--outDir',tmp,'src/lib/tournaments/competitionSyncMerge.ts','src/lib/tournaments/competitionSyncDelta.ts'],{cwd:root,stdio:'inherit',shell:process.platform==='win32'});
  writeFileSync(join(tmp,'package.json'),'{"type":"commonjs"}');
  const require=createRequire(import.meta.url);
  const { buildCompetitionDelta: delta, applyCompetitionDelta: apply, competitionRetryDelay: delay }=require(join(tmp,'competitionSyncDelta.js'));
  const { competitionDigest: digest, normalizeCompetitionDocument: normalize, mergeCompetitionDocuments: merge }=require(join(tmp,'competitionSyncMerge.js'));
  const tournament={id:'A',ownerOnlineUserId:'uid',updatedAt:10,name:'test',cover:'x'.repeat(2000)};
  const base=normalize({tournament,matches:Array.from({length:100},(_,i)=>({id:`m${i}`,orderIndex:i,updatedAt:10,scoreA:0,visits:Array(30).fill({score:60})}))});
  const target=structuredClone(base); target.matches[7].scoreA=3; target.matches[7].updatedAt=20;
  const d=delta(base,target); assert.ok(d); assert.equal(d.matches.length,1); assert.equal(d.tournament,undefined);
  assert.equal(await digest(apply(base,d)),await digest(target));
  const fullBytes=Buffer.byteLength(JSON.stringify(target)),deltaBytes=Buffer.byteLength(JSON.stringify(d));
  assert.ok(deltaBytes<fullBytes/10);
  const edited=structuredClone(target);edited.tournament.name='new';edited.tournament.updatedAt=21;
  const dm=delta(target,edited);assert.ok(dm);assert.equal(dm.matches.length,0);assert.equal(await digest(apply(target,dm)),await digest(edited));
  const removed=structuredClone(target);removed.matchDeleted.m7=50;removed.matches=removed.matches.filter(m=>m.id!=='m7');
  const dd=delta(target,removed);assert.ok(dd);assert.deepEqual(dd.matchDeleted,{m7:50});assert.equal(await digest(apply(target,dd)),await digest(removed));
  assert.equal(delta(removed,target),null); // never remove an existing tombstone using a delta
  const absent=structuredClone(target);absent.matches.pop();assert.equal(delta(target,absent),null); // absence is not a deletion
  assert.equal(delta(target,{tournament:null,matches:[],deletedAt:60}),null);
  const phone=structuredClone(base);phone.matches[5].scoreA=7;phone.matches[5].updatedAt=30;
  const merged=merge(phone,target); const both=delta(target,merged);assert.ok(both);assert.equal(await digest(apply(target,both)),await digest(merged));assert.equal(merged.matches[5].scoreA,7);assert.equal(merged.matches[7].scoreA,3);
  assert.equal(delay('429',1),120000);assert.equal(delay('quota',20),900000);assert.equal(delay('REVISION_CONFLICT',5),1000);assert.equal(delay('network',20),300000);
  console.log(`PASS P2: differential update, metadata, tombstones, independent edits, backoff. Sample: ${fullBytes} -> ${deltaBytes} bytes (${(100*(1-deltaBytes/fullBytes)).toFixed(1)}% reduction in request body)`);
} finally {rmSync(tmp,{recursive:true,force:true});}
