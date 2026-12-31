/** P4: regression for decisiveContent being outside Inner's lexical scope.
 * Run: node tools/test-x01-end-overlay-p4.mjs
 * Source contract runs without dependencies. With project dependencies, also
 * SSR the actual overlay with React (only external/local visual widgets stubbed).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { resolve, dirname } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const file = resolve(root, "src/components/EndOfLegOverlay.tsx");
const source = readFileSync(file, "utf8");

// The outer and inner signatures are separate scopes. Assert all three links
// explicitly; checking only the final JSX was the hole in the previous test.
const outer = source.match(/export default function EndOfLegOverlay\(\{([\s\S]*?)\}: Props\)/)?.[1];
const innerCall = source.match(/<Inner\s+([\s\S]*?)\/>/)?.[1];
const inner = source.match(/function Inner\(\{([\s\S]*?)\}: \{([\s\S]*?)\}\)\s*\{/);
assert.ok(outer && innerCall && inner, "Overlay wrapper and Inner must exist");
assert.match(outer, /\bdecisiveContent\s*,/, "Outer must bind the optional content");
assert.match(innerCall, /\bdecisiveContent=\{decisiveContent\}/, "Outer must pass decisiveContent to Inner");
assert.match(inner[1], /\bdecisiveContent\s*,/, "Inner must bind decisiveContent locally");
assert.match(inner[2], /\bdecisiveContent\?\s*:\s*React\.ReactNode/, "Inner must allow legacy callers without the slot");
assert.match(source.slice(inner.index), /\{decisiveContent\}/, "Inner must still render the slot");
console.log("OK: optional decisive content forwarded, bound in Inner, and rendered");

const require = createRequire(import.meta.url);
let ts, React, renderToStaticMarkup;
try {
  ts = require("typescript");
  React = require("react");
  ({ renderToStaticMarkup } = require("react-dom/server"));
} catch (error) {
  if (error?.code !== "MODULE_NOT_FOUND") throw error;
  console.log("SKIP actual React SSR: project dependencies not installed");
}
if (ts && React && renderToStaticMarkup) {
  const visual = ({children}) => React.createElement("div", null, children);
  const dependency = id => {
    if (id === "react") return React;
    if (id === "recharts") return new Proxy({}, {get: () => visual});
    if (id === "./ProfileAvatar") return {__esModule:true,default:visual};
    if (id === "./MssDartHit") return {mssHitStyle:()=>({})};
    if (id === "../assets/teamAvatars") return {getTeamAvatarUrl:()=>""};
    if (id === "../lib/historyIdentityDedupe") return {uniqueHistoryParticipants:(_record,rows)=>rows};
    throw new Error("Unmapped overlay dependency: "+id);
  };
  const compiled = ts.transpileModule(source, {fileName:file, compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2022,esModuleInterop:true},reportDiagnostics:true});
  assert.equal(compiled.diagnostics?.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0);
  const module = {exports:{}};
  new Function("require","module","exports",compiled.outputText)(dependency,module,module.exports);
  const Overlay=module.exports.default;
  const props={open:true,result:{legNo:1,winnerId:"A",order:["A","B"],finishedAt:1700000000000,remaining:{A:0,B:32},darts:{A:15,B:12},visits:{A:5,B:4},avg3:{A:100.2,B:117.25}},playersById:{A:{id:"A",name:"Test A"},B:{id:"B",name:"Test B"}},onClose:()=>{}};
  const marker="P4_DECISIVE_CONTENT";
  const slot=React.createElement("span",null,marker);
  for(const embedded of [true,false]){
    for(const summaryScope of ["match","leg"]){
      const render=decisiveContent=>renderToStaticMarkup(React.createElement(Overlay,{...props,embedded,summaryScope,decisiveContent}));
      assert.ok(render(slot).includes(marker), "Optional content must appear in both forms");
      assert.ok(!render(undefined).includes(marker), "Legacy callers must render without optional content");
    }
  }
  assert.equal(renderToStaticMarkup(React.createElement(Overlay,{...props,open:false,decisiveContent:slot})),"");
  console.log("OK: actual React SSR, embedded and modal, match/leg, with and without optional content");
}
