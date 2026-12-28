import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
const scripts = JSON.parse(fs.readFileSync('package.json','utf8')).scripts;
function expand(name, stack = []) {
  if (stack.includes(name) || !scripts[name]) throw new Error(`Script invalide: ${name}`);
  return scripts[name].split(/\s+&&\s+/).flatMap(cmd => {
    const nested = cmd.match(/^npm run ([\w:-]+)$/);
    return nested ? expand(nested[1], [...stack,name]) : [cmd];
  });
}
const commands = expand('test:wave61');
const results = [];
for (const cmd of commands) {
  const r = spawnSync(cmd, {shell:true, encoding:'utf8', maxBuffer: 16*1024*1024});
  const ok = r.status === 0 && !r.error;
  results.push({cmd, ok, status:r.status, stdout:r.stdout, stderr:r.stderr, error:r.error?.message});
  console.log(`${ok?'OK':'ECHEC'} ${cmd}`);
  if (!ok) console.log(r.stderr || r.stdout || r.error?.message);
}
fs.writeFileSync('wave61-audit-report.json',JSON.stringify(results,null,2));
console.log(`${results.filter(r=>r.ok).length}/${results.length} controles OK. Rapport: wave61-audit-report.json`);
if (results.some(r=>!r.ok)) process.exitCode=1;
