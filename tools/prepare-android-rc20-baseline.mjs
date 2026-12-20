// Only reduce the previously verified APP baseline; never accept new diagnostics.
import { checkProject } from './typecheck.mjs';
import { resolve } from 'node:path';
const cwd=process.cwd();
const params={name:'app',cwd,config:'tsconfig.app.json',includes:p=>/^src\//.test(p),baselineFile:resolve(cwd,'tools/typecheck-baseline/app.json')};
const report=checkProject(params);
if(report.newDiagnostics.length){for(const d of report.newDiagnostics) console.error(d.line);throw Error('New APP diagnostics: baseline left unchanged.');}
if(report.resolved===183 && report.diagnostics.length===10288){checkProject(params,'baseline');console.log('APP baseline: 183 previously resolved diagnostics removed.');}
else if(report.resolved!==0){throw Error(`Unexpected baseline reduction (${report.resolved}); review before updating.`);}
else console.log('APP baseline already aligned.');
