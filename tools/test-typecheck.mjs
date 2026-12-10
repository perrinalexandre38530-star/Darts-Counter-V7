import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { diagnosticFingerprints, compareDiagnosticCounts } from './typecheck.mjs';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const packageRoot = fileURLToPath(new URL('../', import.meta.url));

test('official checker rejects a new TypeScript diagnostic and accepts the corrected fixture', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'mss-typecheck-'));
  t.after(() => rmSync(cwd, { force: true, recursive: true }));
  mkdirSync(join(cwd, 'src'));
  mkdirSync(join(cwd, 'tools'));
  copyFileSync(join(packageRoot, 'tools', 'typecheck.mjs'), join(cwd, 'tools', 'typecheck.mjs'));
  symlinkSync(join(packageRoot, 'node_modules'), join(cwd, 'node_modules'), 'junction');
  const config = join(cwd, 'tsconfig.app.json');
  writeFileSync(config, JSON.stringify({
    compilerOptions: { strict: true, noEmit: true, types: [] },
    include: ['src'],
  }));
  const file = join(cwd, 'src', 'fixture.ts');
  const inherited = 'const inherited: number = "legacy";\n';
  const run = (...args) => spawnSync(process.execPath, ['tools/typecheck.mjs', 'app', ...args], {
    cwd, encoding: 'utf8', timeout: 20_000,
  });
  const expectExit = (result, code) => assert.equal(result.status, code, result.stderr || result.stdout || result.error?.message);

  writeFileSync(file, inherited);
  expectExit(run('--write-baseline'), 0);
  const known = run();
  expectExit(known, 0);
  assert.match(known.stdout, /1 fichiers, 1 hérités, 0 nouveaux/);

  writeFileSync(file, inherited + 'const introduced: number = "nouvelle erreur";\n');
  const negative = run();
  expectExit(negative, 1);
  assert.match(negative.stdout, /1 hérités, 1 nouveaux/);
  assert.match(negative.stderr, /fixture\.ts\(2,7\): error TS2322/);

  writeFileSync(file, 'const different: number = "another error";\n');
  const replacement = run();
  expectExit(replacement, 1);
  assert.match(replacement.stdout, /0 hérités, 1 nouveaux, 1 résolus/);

  writeFileSync(file, inherited + 'const introduced: number = 3;\n');
  const corrected = run();
  expectExit(corrected, 0);
  assert.match(corrected.stdout, /1 hérités, 0 nouveaux/);

  const strict = run('--strict');
  expectExit(strict, 1);
  assert.match(strict.stderr, /fixture\.ts\(1,7\): error TS2322/);

  writeFileSync(file, 'const inherited: number = 1;\n');
  const resolved = run();
  expectExit(resolved, 1);
  assert.match(resolved.stderr, /Baseline à réduire/);
  expectExit(run('--write-baseline'), 0);
  expectExit(run(), 0);
  writeFileSync(file, inherited);
  const reintroduced = run();
  expectExit(reintroduced, 1);
  assert.match(reintroduced.stderr, /TS2322/);

  const chained = `type A = { x: { a: string } };
type B = { x: { a: number } };
declare const input: A;
const value: B = input;
`;
  writeFileSync(file, chained);
  expectExit(run('--write-baseline'), 0);
  expectExit(run(), 0);
  writeFileSync(file, chained.replace('a: string', 'a: boolean'));
  const detailChanged = run();
  expectExit(detailChanged, 1);
  assert.match(detailChanged.stderr, /boolean/);

  writeFileSync(config, JSON.stringify({
    compilerOptions: { strict: false, noEmit: true, types: [] },
    include: ['src'],
  }));
  const weakened = run();
  expectExit(weakened, 1);
  assert.match(weakened.stderr, /Baseline incompatible/);

  writeFileSync(config, '{"files":[]}');
  const empty = run();
  expectExit(empty, 1);
  assert.match(empty.stderr, /TS18002|inexploitable/);
});


test('schema 4 Cloud fingerprints match Windows checkout diagnostics without hiding new errors', () => {
  const linux = '/workspace/Darts-Counter-V7/';
  const windows = 'C:\\Users\\Example\\MSS\\';
  const modulePath = 'node_modules/@types/react/index';
  const sample = { path: 'src/fixture.tsx', code: '1259', source: 'import React from "react";', offset: 8 };
  const message = root => `Module '"${root}${modulePath}"' can only be default-imported`;
  const old = createHash('sha256').update(JSON.stringify([
    sample.path, sample.code, message(linux), sample.source, sample.offset,
  ])).digest('hex');
  const [signature, ...aliases] = diagnosticFingerprints({
    ...sample, cwd: windows, message: message('c:/users/example/mss/'),
  });
  const diagnostic = { signature, aliases };
  assert.ok(aliases.includes(old));
  assert.equal(signature, diagnosticFingerprints({ ...sample, cwd: linux, message: message(linux) })[0]);
  assert.equal(signature, diagnosticFingerprints({ ...sample, cwd: '/tmp/worktree/', message: message(linux) })[0]);
  assert.deepEqual(compareDiagnosticCounts([diagnostic], { [old]: 1 }), {
    newDiagnostics: [], inherited: 1, resolved: 0,
  });
  assert.equal(compareDiagnosticCounts([diagnostic, diagnostic], { [old]: 1 }).newDiagnostics.length, 1);
  assert.equal(compareDiagnosticCounts([], { [old]: 1 }).resolved, 1);
  for (const change of [
    { message: message('c:/users/example/other/') },
    { message: message('c:/users/example/mss/') + '\nnew detail' },
    { path: 'src/another.tsx' }, { code: '1192' },
    { source: 'import Other from "react";' }, { offset: 9 },
  ]) {
    const [signature, ...aliases] = diagnosticFingerprints({
      ...sample, cwd: windows, message: message('c:/users/example/mss/'), ...change,
    });
    assert.equal(compareDiagnosticCounts([{ signature, aliases }], { [old]: 1 }).newDiagnostics.length, 1);
  }
  // Canonical matches have priority over aliases, independent of input order.
  assert.deepEqual(compareDiagnosticCounts([{signature:'a',aliases:['b']},{signature:'b',aliases:[]}],{b:1}),{
    newDiagnostics:[{signature:'a',aliases:['b']}], inherited:1,resolved:0,
  });
});
