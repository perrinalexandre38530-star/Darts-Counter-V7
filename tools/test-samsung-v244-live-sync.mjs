import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
let ts;
try { ts = require('typescript'); }
catch { /* CI container fallback; user's normal project has TypeScript locally. */
  ts = require('/opt/nvm/versions/node/v22.16.0/lib/node_modules/typescript'); }

const read = f => fs.readFileSync(f, 'utf8');
const files = [
  'src/lib/viewer/viewerUiActionBridge.ts',
  'src/lib/viewer/viewerRealtime.ts',
  'src/lib/viewer/viewerPublisher.ts',
  'src/lib/viewer/useViewerInteractiveBridge.ts',
  'src/tv/samsung/SamsungTvSharedAppHost.tsx',
  'src/tv/samsung/SamsungTvApp.tsx',
];
for (const f of files) {
  const errors = ts.transpileModule(read(f), {
    fileName: f,
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020 },
    reportDiagnostics: true,
  }).diagnostics?.filter(d => d.category === ts.DiagnosticCategory.Error) || [];
  assert.equal(errors.length, 0, `TS parse error in ${f}: ${errors.map(e => ts.flattenDiagnosticMessageText(e.messageText, ' ')).join(', ')}`);
}
const phone = read('src/lib/viewer/useViewerInteractiveBridge.ts');
const tv = read('src/tv/samsung/SamsungTvApp.tsx');
const host = read('src/tv/samsung/SamsungTvSharedAppHost.tsx');
const realtime = read('src/lib/viewer/viewerRealtime.ts');
const css = read('src/tv/samsung/samsung-tv-sync-v244.css');
assert.match(phone, /tv_remote_action/);
assert.match(phone, /applyViewerUiAction/);
assert.match(host, /installViewerTvGameplayRelay/);
assert.match(host, /ViewerLiveScoreHud/);
assert.match(tv, /snapshotOrderRef/);
assert.match(tv, /tv_mirror_action/);
assert.match(tv, /tv_action_result/);
assert.match(realtime, /"tv_remote_action", "tv_mirror_action"/);
assert.ok(host.indexOf('<AppRoot />') < host.indexOf('data-mss-tv-styles="last"'));
assert.ok(css.includes('object-fit: contain'));
assert.doesNotMatch(css.replace(/\/\*[\s\S]*?\*\//g, ''), /transform:\s*scale\(/);
let braces = 0;
for (const c of css.replace(/\/\*[\s\S]*?\*\//g, '')) {
  if (c === '{') braces++;
  if (c === '}') braces--;
  assert.ok(braces >= 0, 'CSS closing brace without opener');
}
assert.equal(braces, 0, 'CSS unbalanced braces');

// Exercise the real compiled publisher with simulated realtime and HTTP. Three
// fast scores MUST result in the latest persisted score (old V242 dropped it).
function loadCommonJS(file, mockRequire, context = {}) {
  const js = ts.transpileModule(read(file), {
    fileName:file, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const module = { exports: {} };
  const sandbox = { module, exports: module.exports, require: mockRequire,
    setTimeout, clearTimeout, Date, console, ...context };
  vm.runInNewContext(js, sandbox, { filename: file });
  return module.exports;
}
const posted = [], live = [];
const currentSession = { sessionId: 'SIMULATED-SESSION' };
const publisher = loadCommonJS('src/lib/viewer/viewerPublisher.ts', (name) => {
  if (name.endsWith('viewerClient')) return { publishViewerSnapshot: async (_id, payload) => {
    posted.push(payload); await new Promise(resolve => setTimeout(resolve, 80)); return { ok: true };
  } };
  if (name.endsWith('viewerSession')) return { getActiveViewerSession: () => currentSession };
  if (name.endsWith('viewerSettings')) return { getViewerAutoPublish: () => true };
  if (name.endsWith('viewerRealtime')) return { sendViewerHostSnapshot: payload => { live.push(payload); return true; } };
  if (name.endsWith('buildViewerSnapshot')) return { castSnapshotToViewerSnapshot: s => s };
  throw Error(`Unmocked import: ${name}`);
});
const snap = score => ({ v:1, updatedAt:Date.now(), game:'x01', screen:'game', phase:'playing',
  players:[{ id:'p1', name:'P1', score }] });
for (const score of [501, 441, 381, 321]) await publisher.publishActiveViewerSnapshot(snap(score), 'test-fast-scores');
await new Promise(resolve => setTimeout(resolve, 650));
assert.equal(live.length, 4, 'Realtime must transmit all four distinct scores');
assert.ok(posted.length >= 1, 'HTTP fallback must send a snapshot');
assert.equal(posted.at(-1).players[0].score, 321, 'HTTP must persist the LAST score, not a stale one');
assert.ok(live.every((s,i) => i === 0 || s.rev > live[i-1].rev), 'Revisions must increase');
assert.ok(live.every((s,i) => i === 0 || s.updatedAt > live[i-1].updatedAt), 'Timestamps must increase');
// Duplicate snapshots should not cause extra network transmissions.
const previous = live.length;
await publisher.publishActiveViewerSnapshot(snap(321), 'duplicate');
assert.equal(live.length, previous);

// UI action guard rejects old, wrong-route or forged values without touching DOM.
const bridge = loadCommonJS('src/lib/viewer/viewerUiActionBridge.ts', () => { throw Error('unexpected import'); });
assert.equal(bridge.applyViewerUiAction({ id:'1',at:Date.now()-40000,tab:'x01_play_v3',kind:'click',control:{tag:'button',occurrence:0} }, 'x01_play_v3'), false);
assert.equal(bridge.applyViewerUiAction({ id:'2',at:Date.now(),tab:'killer_play',kind:'click',control:{tag:'button',occurrence:0} }, 'x01_play_v3'), false);
console.log('PASS V244 — six fichiers TS/TSX; CSS et médias; télécommande/acks; scores coalescés; dernière volée persistée; ordre des revisions; commandes périmées rejetées.');
console.log('NOTE — test logique sans vrai écran Tizen ; npm/build complet requis en environnement projet avec dépendances.');
