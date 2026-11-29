// Run from the project root: node tests/awena-verified-rules-p2.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => {
 const result = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020},reportDiagnostics:true});
 assert.equal(result.diagnostics.length,0,filename);
 module._compile(result.outputText,filename);
};
const {verifiedRuleSummary:s, verifiedRuleDetails:d} = require('../src/awena/AwenaVerifiedRulesP2.ts');
const {CRICKET_RULE_VARIANT_BY_GAME: variants} = require('../src/lib/cricketVariantRules.ts');
for(const id of [...Object.keys(variants),'cricket_english','kilo_de_merde','ptit_hun']) {assert.ok(s(id),id);assert.ok(d(id).length>100,id);}
assert.match(d('cricket_tactics'),/trois impacts distincts/i);
assert.match(d('cricket_master'),/une marque/);
assert.match(d('cricket_wild_mouse'),/AFFECTATION EXCLUSIVE/);
assert.match(d('cricket_english'),/45 points/);
assert.match(d('kilo_de_merde'),/ex æquo/);
assert.equal(d('unknown'),undefined);
console.log('OK: 17 fiches, cas particuliers et fallback');
