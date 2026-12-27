import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
const root = fileURLToPath(new URL('../', import.meta.url));
const read = p => readFileSync(join(root,p),'utf8').replace(/\r\n/g,'\n');
const app = read('tsconfig.app.json');
const line = '    "allowSyntheticDefaultImports": true,\n';
if (app.split(line).length !== 2) throw Error('Configuration B15A inattendue');
const old = app.replace(line,'');
const hash = entries => createHash('sha256').update(JSON.stringify(entries)).digest('hex');
const updates = [];
for (const scope of ['app','tools']) {
 const path = `tools/typecheck-baseline/${scope}.json`;
 const baseline = JSON.parse(read(path));
 const entries = content => scope === 'app' ? [['tsconfig.app.json',content]] : [['tsconfig.tools.json',read('tsconfig.tools.json')],['tsconfig.app.json',content]];
 const before = hash(entries(old)), after = hash(entries(app));
 if (baseline.schema !== 4 || baseline.scope !== scope || baseline.compiler !== '5.9.3' || !baseline.counts || Array.isArray(baseline.counts) || typeof baseline.counts !== 'object' || Object.entries(baseline.counts).some(([k,v])=>! /^[a-f0-9]{64}$/.test(k)||!Number.isSafeInteger(v)||v<1)) throw Error(`Baseline invalide: ${scope}`);
 if (baseline.configuration !== before && baseline.configuration !== after) throw Error(`Configuration historique inattendue: ${scope}`);
 updates.push([path,{...baseline,configuration:after}]);
}
for (const [path,data] of updates) {writeFileSync(join(root,path),JSON.stringify(data,null,2)+'\n'); console.log(`${path}: empreinte migrée, diagnostics historiques inchangés`);}
