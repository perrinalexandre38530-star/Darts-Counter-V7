const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
function inspect(file, fn) {
  const code = fs.readFileSync(path.join(root,file),'utf8');
  const sf = ts.createSourceFile(file,code,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
  assert.equal(sf.parseDiagnostics.length,0,file);
  const out=ts.transpileModule(code,{fileName:file,reportDiagnostics:true,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext,jsx:ts.JsxEmit.ReactJSX}});
  assert.equal(out.diagnostics.length,0,file);
  const f=sf.statements.find(s=>ts.isFunctionDeclaration(s)&&s.name?.text===fn);
  assert.ok(f?.body,fn);
  function walk(n,predicate){if(predicate(n))return true;if(ts.isFunctionLike(n))return false;return !!ts.forEachChild(n,c=>walk(c,predicate)||undefined);}
  let returned=false, hooks=0;
  for(const s of f.body.statements){
    const hasHook=walk(s,n=>ts.isCallExpression(n)&&/^(?:React\.)?use[A-Z]\w*$/.test(n.expression.getText(sf)));
    if(hasHook){assert.ok(!returned,`${fn}: hook after possible return: ${s.getText(sf).slice(0,100)}`);hooks++;}
    if(walk(s,ts.isReturnStatement))returned=true;
  }
  assert.ok(hooks>0);return code;
}
const end=inspect('src/pages/X01End.tsx','X01End');
const awena=inspect('src/awena/components/AwenaOverlay.tsx','AwenaOverlayInner');
const css=fs.readFileSync(path.join(root,'src/components/X01ProVisual.css'),'utf8');
assert.ok(end.includes('id="mss-x01-end-awena-slot"'));
assert.ok(!end.includes('src="/awena/awena-avatar.webp"'));
assert.ok(end.includes('const headerTicker = resolveEndModeTicker(rec, "darts", lang);'));
assert.ok(end.includes('x01-end-header-date')&&end.includes('x01-end-header-players'));
assert.ok(awena.includes('createPortal(launcher, x01EndSlot)'));
assert.ok(awena.includes('x01EndSlot?.isConnected ? createPortal(launcher, x01EndSlot) : null'));
assert.ok(awena.includes('String(route) === "x01_end"'));
assert.ok(awena.includes('onClick={togglePanel}')&&awena.includes('awenaSpeechRecognition.requestPermission()'));
assert.ok(awena.includes('observer.disconnect()'));
assert.ok(css.includes('aspect-ratio:800 / 230')&&css.includes('width:100%; height:100%; object-fit:contain'));
console.log('PASS: TSX syntax, hook order, one real Awena launcher via portal, route-scoped slot, microphone retained, responsive ticker contract. Static checks only.');
