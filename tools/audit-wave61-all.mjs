import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
const commands = JSON.parse(fs.readFileSync('package.json','utf8')).scripts['test:wave61'].split(/\s+&&\s+/);
let failures = 0;
for (const command of commands) {
  console.log(`\n=== ${command} ===`);
  const result = spawnSync(command, { shell: true, stdio: 'inherit' });
  if (result.status !== 0) failures++;
  console.log(result.status === 0 ? 'PASS' : `FAIL (${result.status})`);
}
console.log(`\nWave61: ${commands.length-failures}/${commands.length} passed; ${failures} failed`);
process.exitCode = failures ? 1 : 0;
