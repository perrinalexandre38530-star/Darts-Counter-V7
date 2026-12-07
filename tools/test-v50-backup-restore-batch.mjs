// Exercise the real compiled History V4 functions against an in-memory IndexedDB
// transaction double. No production DB, browser or NAS is accessed by this test.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const ts = require('typescript');
const source = fs.readFileSync(new URL('../src/lib/historyV4.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
const stores = new Map();
const records = (name) => { if (!stores.has(name)) stores.set(name, new Map()); return stores.get(name); };
let backfills = 0, transactions = 0, failWrite = false;
const db = { transaction(names, mode) {
  transactions++;
  const staged = new Map();
  const tx = { error: null, aborted: false, abort() { this.aborted = true; }, objectStore(name) {
    if (!staged.has(name)) staged.set(name, new Map(records(name)));
    const data = staged.get(name);
    return {
      getAll() { const req = {}; queueMicrotask(() => { req.result = [...data.values()]; req.onsuccess?.(); }); return req; },
      put(row) { if (failWrite && name === 'match_payloads_v4') throw new Error('test failure'); data.set(row.id, structuredClone(row)); },
      delete(id) { data.delete(id); },
    };
  } };
  setImmediate(() => {
    if (tx.aborted) { tx.onabort?.(); return; }
    if (mode === 'readwrite') for (const [name, data] of staged) stores.set(name, data);
    tx.oncomplete?.();
  });
  return tx;
}};
const sandbox = { exports: {}, require(name) {
  if (name === './canonicalAccountScope') return { getCanonicalAccountScopeId: () => 'test' };
  if (name === 'lz-string') return { decompressFromUTF16() { throw new Error('unexpected decompression'); } };
  if (name === './x01CanonicalIndexStoreV2') return { scheduleCanonicalX01IndexRebuildV2() {} };
  throw new Error(name);
}, console: { ...console, error() {} }, __db: db, __backfill: () => { backfills++; return { migrated: 0, active: 0 }; } };
vm.runInNewContext(js + '\nensureHistoryV4Backfill = async () => __backfill(); openHistoryV4Db = async () => __db;', sandbox);
const { importHistoryV4Snapshot, exportHistoryV4Snapshot, listCanonicalHistoryV4 } = sandbox.exports;
records('match_index_v4').set('absent', { id: 'absent', kind: 'match', deleted: false, updatedAt: 1, revision: 3 });
records('match_index_v4').set('match-0', { id: 'match-0', kind: 'match', deleted: true, revision: 5 });
records('match_tombstones_v4').set('match-0', { id: 'match-0', deletedAt: 3 });
const rows = Object.fromEntries(Array.from({ length: 165 }, (_, i) => [`match-${i}`, { id: `match-${i}`, matchId: `match-${i}`, status: 'finished', updatedAt: i + 100, payloadCompressed: `compressed-detail-${i}` }]));
const result = await importHistoryV4Snapshot({ schemaVersion: 4, rows, tombstones: { excluded: { id: 'excluded', deletedAt: 10 } } }, { replace: true });
assert.equal(result.imported, 165);
assert.equal(backfills, 1);
assert.equal(transactions, 1);
assert.equal(records('match_tombstones_v4').has('match-0'), false);
assert.equal(records('match_tombstones_v4').has('absent'), true);
assert.equal(records('match_index_v4').get('match-0').revision, 6);
assert.equal(records('match_payloads_v4').size, 165);
const active = await listCanonicalHistoryV4({ includeCompressed: true });
assert.equal(active.length, 165);
assert.equal(active.find(row => row.id === 'match-164').payloadCompressed, rows['match-164'].payloadCompressed);
assert.equal(active.find(row => row.id === 'match-164').payload, undefined);
const exported = await exportHistoryV4Snapshot();
assert.equal(exported.rows['match-164'].payloadCompressed, rows['match-164'].payloadCompressed);
const before = records('match_payloads_v4').size;
failWrite = true;
await assert.rejects(importHistoryV4Snapshot({ schemaVersion: 4, rows: { fail: { id: 'fail', payloadCompressed: 'x' } } }, { replace: true }));
assert.equal(records('match_payloads_v4').size, before);
assert.equal(records('match_tombstones_v4').has('match-0'), false);
console.log('PASS: 165 parties, 1 transaction canonique, réactivation, tombstones, export compressé, échec transaction simulé.');
