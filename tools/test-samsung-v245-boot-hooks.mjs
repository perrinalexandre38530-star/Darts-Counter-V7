import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
let ts;
try { ts = require('typescript'); }
catch { ts = require('/opt/nvm/versions/node/v22.16.0/lib/node_modules/typescript'); }
const read = path => fs.readFileSync(path, 'utf8');
const app = read('src/App.tsx');
const host = read('src/lib/viewer/ViewerInteractiveBridgeHost.tsx');
const bridge = read('src/lib/viewer/useViewerInteractiveBridge.ts');

// Dynamic V244 installation must NOT splice its stateful hooks into App's
// very long hook list (old StackBlitz Fast Refresh preserved a shorter list).
assert.match(app.slice(0, 100), /@refresh reset/);
assert.ok(app.includes('import { ViewerInteractiveBridgeHost } from "./lib/viewer/ViewerInteractiveBridgeHost";'));
assert.doesNotMatch(app, /\buseViewerInteractiveBridge\s*\(/);
assert.match(app, /const viewerBridgeProps:\s*React\.ComponentProps<typeof ViewerInteractiveBridgeHost>\s*=\s*\{/);
assert.equal((app.match(/<ViewerInteractiveBridgeHost\s+\{\.\.\.viewerBridgeProps\}\s*\/>/g) || []).length, 2,
  'Viewer must mount on both splash and normal app tree');
assert.ok(app.indexOf('<ViewerInteractiveBridgeHost {...viewerBridgeProps} />') > app.indexOf('if (showSplash)'));
assert.ok(app.lastIndexOf('<ViewerInteractiveBridgeHost {...viewerBridgeProps} />') > app.indexOf('return (\n    <CrashCatcher>'));
assert.match(host, /export function ViewerInteractiveBridgeHost\(props:/);
assert.match(bridge, /tv_remote_action/);
assert.match(bridge, /applyViewerUiAction/);
// V10 regression: preserve the concurrent Baby-Foot winner-team stats correction.
assert.match(app, /const winnerTeamRaw = m\?\.winnerTeam/);
assert.match(app, /const winnerTeamIndex = winnerTeamRaw === "A"/);

for (const [file, text] of [
  ['src/App.tsx', app],
  ['src/lib/viewer/ViewerInteractiveBridgeHost.tsx', host],
  ['src/lib/viewer/useViewerInteractiveBridge.ts', bridge],
]) {
  const result = ts.transpileModule(text, { fileName: file, reportDiagnostics: true,
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext } });
  const errors = (result.diagnostics || []).filter(d => d.category === ts.DiagnosticCategory.Error);
  assert.equal(errors.length, 0, `${file} TS syntax: ${errors.map(d => ts.flattenDiagnosticMessageText(d.messageText, ' '))}`);
}

const sf = ts.createSourceFile('App.tsx', app, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let appFunction;
function find(n) {
  if (ts.isFunctionDeclaration(n) && n.name?.text === 'App') appFunction = n;
  ts.forEachChild(n, find);
}
find(sf);
assert.ok(appFunction, 'App component must exist');
assert.ok(appFunction.body.statements.some(s => ts.isVariableStatement(s) && s.declarationList.declarations.some(d => d.name.getText(sf) === 'viewerBridgeProps')));
const hostSf = ts.createSourceFile('ViewerInteractiveBridgeHost.tsx', host, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let hostFunction;
function findHost(n) {
  if (ts.isFunctionDeclaration(n) && n.name?.text === 'ViewerInteractiveBridgeHost') hostFunction = n;
  ts.forEachChild(n, findHost);
}
findHost(hostSf);
assert.ok(hostFunction, 'Viewer bridge must be a dedicated function component');
assert.ok(ts.isExpressionStatement(hostFunction.body.statements[0]), 'Hook must execute unconditionally before return');
assert.match(hostFunction.body.statements[0].getText(hostSf), /^useViewerInteractiveBridge\(props\);$/);
console.log('PASS V245: App hook list unaffected, Fast Refresh reset, dedicated viewer host, splash+normal mounts, V244 preserved, TSX syntax valid.');
console.log('NOTE: HMR behavior cannot be validated without a real StackBlitz browser; run full page reload after applying files.');
