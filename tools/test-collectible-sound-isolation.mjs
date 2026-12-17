import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
const require = createRequire(import.meta.url);
let ts;
try { ts = require('typescript'); } catch { ts = require('/opt/nvm/versions/node/v22.16.0/lib/node_modules/typescript/lib/typescript.js'); }
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const compile = (content, fileName) => {
  const out = ts.transpileModule(content, { fileName, reportDiagnostics: true, compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } });
  assert.equal((out.diagnostics || []).filter(d => d.category === ts.DiagnosticCategory.Error).length, 0, fileName);
  return out.outputText;
};
const paths = ['src/lib/optionalCollectibleSoundError.ts','src/components/GlobalCollectibleUnlockNotifier.tsx','src/App.tsx','src/main.tsx','src/components/BootGuard.tsx','src/components/AsyncGuard.tsx'];
for (const p of paths) compile(read(p),p);
const exports = {};
runInNewContext(compile(read(paths[0]),paths[0]), { exports });
const match = exports.isOptionalCollectibleSoundLoadError;
const url = 'https://example.local-corp.webcontainer.io/src/lib/collectibleUnlockSound.ts';
const failure = new TypeError('error loading dynamically imported module: ' + url);
assert.equal(match(failure),true);
assert.equal(match(failure.message + '?t=123'),true);
assert.equal(match('Failed to fetch dynamically imported module: https://example.com/assets/collectibleUnlockSound-B9_AB.js'),true);
for (const bad of [null, 'unrelated error', 'ReferenceError: collectibleUnlockSound.ts', 'error loading dynamically imported module: https://example.com/src/App.tsx', failure.message + '.bak']) assert.equal(match(bad),false);
const source = read(paths[1]);
assert.doesNotMatch(source, /import\s*\{\s*playCollectibleUnlockSound\s*\}\s*from/);
const tree=ts.createSourceFile(paths[1],source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
let effect;
function visit(n) {
  if(ts.isCallExpression(n) && n.expression.getText(tree)==='React.useEffect' && n.arguments[0]?.getText(tree).includes('import("../lib/collectibleUnlockSound")')) effect=n.arguments[0].getText(tree);
  ts.forEachChild(n,visit);
}
visit(tree);assert.ok(effect);
const js=compile('export const effect = '+effect,'effect.ts');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
async function scenario({card={id:'legend_ultra_the_power',collection:'legends',rarity:'ultra'},visible=true,fail=false,cancel=false,throws=false}={}) {
  let imports=0, calls=[], warnings=0; const exports={};
  runInNewContext(js,{exports,card,visible,console:{warn(){warnings++;}},require(id){assert.equal(id,'../lib/collectibleUnlockSound');imports++;if(fail)throw failure;return {playCollectibleUnlockSound(...args){calls.push(args);if(throws)throw Error('audio');}};}});
  const cleanup=exports.effect();if(cancel)cleanup();await tick();return {imports,calls,warnings};
}
assert.deepEqual(await scenario(),{imports:1,calls:[['legends','legend_ultra_the_power']],warnings:0});
assert.deepEqual(await scenario({fail:true}),{imports:1,calls:[],warnings:1});
assert.deepEqual(await scenario({cancel:true}),{imports:1,calls:[],warnings:0});
assert.deepEqual(await scenario({visible:false}),{imports:0,calls:[],warnings:0});
assert.deepEqual(await scenario({card:null}),{imports:0,calls:[],warnings:0});
assert.deepEqual(await scenario({throws:true}),{imports:1,calls:[['legends','legend_ultra_the_power']],warnings:1});
const app=read(paths[2]);
const appTree=ts.createSourceFile(paths[2],app,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
let initializer;
function visitApp(n) {if(ts.isVariableDeclaration(n)&&n.name.getText(appTree)==='GlobalCollectibleUnlockNotifier')initializer=n.initializer.getText(appTree);ts.forEachChild(n,visitApp);}
visitApp(appTree);assert.ok(initializer);
const appJs=compile('export const notifier = '+initializer,'lazy.ts');
for (const failed of [false,true]) {
  const exports={}; const component=()=>42;
  runInNewContext(appJs,{exports,React:{lazy:f=>f},console:{warn(){}},require(){if(failed)throw failure;return {default:component};}});
  const result=await exports.notifier();assert.equal(result.default(),failed?null:42);
}
assert.equal((read(paths[3]).match(/isOptionalCollectibleSoundLoadError\((?:payload|message)\)/g)||[]).length,5);
assert.match(read(paths[4]),/if \(isOptionalCollectibleSoundLoadError\(e\?\.error \|\| e\?\.message\)\) return;/);
assert.match(read(paths[5]),/if \(isOptionalCollectibleSoundLoadError\(event\?\.reason\)\) return;/);
console.log('OK: 6 TS/TSX, targeted load-error classifier, optional sound success/failure/cleanup/hidden/no-card/play failure, lazy notifier success/fallback, boot and recovery guards. Simulated imports, not a live browser.');
