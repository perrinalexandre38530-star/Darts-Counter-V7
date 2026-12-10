import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { qualifyInStaging } from './mss-dev-regression-v16.mjs';

const root = mkdtempSync(join(tmpdir(), 'mss-v16-test-'));
try {
  mkdirSync(join(root, 'tools'));
  mkdirSync(join(root, 'src', 'tools'), { recursive: true });
  const marker = join(root, 'executed.txt');
  const source = 'export const value = 1;\n';
  const test = `import {writeFileSync} from "node:fs"; writeFileSync(${JSON.stringify(marker)}, "fixture");\n`;
  writeFileSync(join(root, 'src', 'example.mjs'), source);
  writeFileSync(join(root, 'tools', 'test-mss-dev-agent-v15.mjs'), test);
  writeFileSync(join(root, 'src', 'tools', 'test-auth-spine.mjs'), test);
  const sha = content => createHash('sha256').update(content).digest('hex');
  const propose = (path, old, content) => ({
    schema: 'mss.dev.proposal.v1',
    missionId: 'dev-1234567890abcdef',
    files: [{ path, baseSha256: sha(old), contentBase64: Buffer.from(content).toString('base64') }],
  });
  const result = qualifyInStaging(root, propose('src/example.mjs', source, test), {
    tests: ['qa-agent'],
    requireTypecheck: false,
  });
  assert.equal(result.report.decision, 'BLOQUE');
  assert.match(result.report.reason, /aucun exécuteur isolé/);
  assert.deepEqual(result.report.changed, ['src/example.mjs']);
  assert.ok(result.report.tests.every(entry => entry.status === 'NON_EXECUTE'));
  assert.equal(result.zip, null);
  assert.ok(!existsSync(marker), 'Ni le programme proposé ni le test ne doivent être lancés');
  assert.equal(readFileSync(join(root, 'src', 'example.mjs'), 'utf8'), source);

  for (const path of ['tools/test-mss-dev-agent-v15.mjs', 'src/tools/test-auth-spine.mjs', 'src/TOOLS/test-auth-spine.mjs']) {
    const blocked = qualifyInStaging(root, propose(path, test, 'process.exitCode = 0;\n'));
    assert.equal(blocked.report.qualification, 'BLOQUE');
    assert.deepEqual(blocked.report.changed, []);
    assert.equal(blocked.zip, null);
  }
  assert.equal(readFileSync(join(root, 'tools', 'test-mss-dev-agent-v15.mjs'), 'utf8'), test);
  assert.throws(() => qualifyInStaging(root, propose('src/../tool.mjs', test, source)), /Chemin de projet interdit/);
  assert.throws(() => qualifyInStaging(root, propose('src/tools./test-auth-spine.mjs', test, source)), /Chemin de projet interdit/);
  assert.throws(() => qualifyInStaging(root, propose('tsconfig.app.json', '', '{}')), /Chemin de projet interdit/);
  console.log('V16 : proposition et tests désactivés, chemins de validation et contournements refusés.');
} finally {
  rmSync(root, { recursive: true, force: true });
}
