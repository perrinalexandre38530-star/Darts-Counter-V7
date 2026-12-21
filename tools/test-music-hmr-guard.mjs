import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
const ts = createRequire(import.meta.url)('typescript');
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const compile = (p) => {
  const result = ts.transpileModule(read(p), { fileName: p, reportDiagnostics: true, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, esModuleInterop: true } });
  assert.equal(result.diagnostics.filter(d => d.category === ts.DiagnosticCategory.Error).length, 0, p);
  return result.outputText;
};
const exports = {};
runInNewContext(compile('tools/music-hmr-guard.ts'), { exports });
const plugin = exports.musicHmrGuard();
assert.equal(plugin.apply, 'serve');
assert.equal(plugin.enforce, 'post');
assert.match(read('vite.config.ts'), /plugins:\s*\[react\(\), musicConfigDevProxy\(\), bandcampDevRelay\(\), musicHmrGuard\(\)\]/);
const guarded = [
  'src/components/NavigationBackgroundMusic.tsx',
  'src/components/GlobalTopNav.tsx',
  'src/hooks/useWebMusicRecognition.ts',
  'src/hooks/useUniversalMusicConnect.ts',
  'src/hooks/useNativeMusicConnect.ts',
  'src/hooks/useDesktopMusicConnect.ts',
  'src/hooks/useBrowserMusicConnect.ts',
  'src/hooks/useYoutubeHeaderDock.ts',
];
let count = 0;
function test(root, file, shouldReload, modules = [{ id: 'one' }, { id: 'two' }]) {
  const events = [], invalidations = [];
  const server = { config: { root }, moduleGraph: { invalidateModule(...args) { invalidations.push(args); events.push('invalidate'); } }, ws: { send(msg) { assert.equal(msg.type, 'full-reload'); events.push('reload'); } } };
  const result = plugin.handleHotUpdate({ file, modules, timestamp: 1234, server });
  if (shouldReload) {
    assert.ok(Array.isArray(result)); assert.equal(result.length, 0);
    assert.deepEqual(events, [...modules.map(() => 'invalidate'), 'reload']);
    assert.equal(invalidations.length, modules.length);
    invalidations.forEach(([mod, seen, time, hmr], i) => { assert.equal(mod, modules[i]); assert.equal(seen, invalidations[0][1]); assert.equal(time, 1234); assert.equal(hmr, true); });
  } else {
    assert.equal(result, undefined); assert.equal(events.length, 0);
  }
  count++;
}
for (const p of guarded) {
  test('/work/mss', '/work/mss/' + p, true);
  test('C:\\work\\mss', ('C:/work/mss/' + p).replaceAll('/', '\\'), true);
  test('/work/mss/', '/work/mss/' + p, true);
  test('/work/mss', '/work/mss-other/' + p, false);
}
for (const p of ['src/pages/X01Play.tsx', 'src/App.tsx', 'src/styles/global-top-nav.css', 'src/lib/webMusicRecognition.ts', 'functions/api/music/recognize.ts', 'src/hooks/useWebMusicRecognition.ts.bak', 'node_modules/other/src/hooks/useWebMusicRecognition.ts']) test('/work/mss', '/work/mss/' + p, false);
test('/work/mss', '/work/mss/src/hooks/useWebMusicRecognition.ts', false, []);
// Re-render the real hook chain with varying environment flags. The simulated
// dispatcher requires exactly the same hook-kind sequence on every render.
let slots = [], cursor = 0;
function slot(kind, value) { const i = cursor++; if (slots[i]) assert.equal(slots[i].kind, kind, 'hook slot ' + i); else slots[i] = { kind, value }; return slots[i]; }
const React = {
  useState: v => [slot('state', v).value, () => {}],
  useRef: v => slot('ref', { current: v }).value,
  useCallback: f => { slot('callback'); return f; },
  useEffect: () => { slot('effect'); },
};
const navigator = { mediaDevices: {} };
const web = {};
runInNewContext(compile('src/hooks/useWebMusicRecognition.ts'), { exports: web, require: id => id === 'react' ? React : { CLIP_MS: 10000, RECOGNITION_INTERVAL: 60000 }, navigator, MediaRecorder: class {} });
for (const [active, supported] of [[true, true], [false, true], [false, false], [true, false], [true, true]]) {
  navigator.mediaDevices.getDisplayMedia = supported ? () => {} : undefined;
  cursor = 0;
  const state = web.useWebMusicRecognition(active);
  assert.equal(state.supported, supported);
  assert.equal(cursor, slots.length);
}
console.log(`Music HMR guard: ${count} simulated update cases; stable web hook sequence across 5 renders. No real Vite browser session tested.`);
