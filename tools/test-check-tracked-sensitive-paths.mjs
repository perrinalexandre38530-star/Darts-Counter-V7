import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const checker = fileURLToPath(new URL('./check-tracked-sensitive-paths.mjs', import.meta.url));

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'mss-sensitive-paths-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const env = {
    PATH: process.env.PATH,
    ...(process.env.SystemRoot && { SystemRoot: process.env.SystemRoot }),
    HOME: dir,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: join(dir, 'missing-gitconfig'),
    GIT_TERMINAL_PROMPT: '0',
  };
  const run = (command, args, cwd = dir, overrides = {}) => spawnSync(command, args, {
    cwd, env: { ...env, ...overrides }, encoding: 'utf8', timeout: 15_000, windowsHide: true,
  });
  return {
    dir,
    git: (...args) => {
      const result = run('git', args);
      assert.equal(result.status, 0, result.stderr || result.error?.message);
    },
    put: (name, data = 'synthetic fixture\n') => {
      const path = join(dir, name);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, data);
    },
    check: (cwd, env) => run(process.execPath, [checker], cwd, env),
  };
}

test('allows an empty index, templates and untracked or ignored local files', (t) => {
  const repo = fixture(t);
  repo.git('init', '-q');
  assert.equal(repo.check().status, 0);

  repo.put('.gitignore', '.env\n*.jks\n');
  for (const name of [
    '.env', 'android/private.jks', 'untracked/key.properties', '.env.example', 'env.example',
    'test/.env.production.template', 'android/key.properties.sample', 'docs/id_ed25519.pub',
    'docs/certificate.crt', 'docs/a.jks.example',
  ]) repo.put(name);
  repo.git('add', '--', '.gitignore', '.env.example', 'env.example', 'test', 'docs', 'android/key.properties.sample');

  const result = repo.check();
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Aucun chemin sensible/);
});

test('finds staged paths across the whole repository and quotes path metadata', (t) => {
  const repo = fixture(t);
  repo.git('init', '-q');
  repo.put('.gitignore', '.env\n');
  const blocked = [
    '.env', 'Android Copy/key.properties', 'Android Copy/upload.JKS', 'legacy/.env.production.local',
    'signing/app.p12', 'signing/store.keystore', 'certs/private.key', 'ssh/id_ed25519',
  ];
  if (process.platform !== 'win32') blocked.push('folder\nwith newline/.env.production');
  for (const path of blocked) repo.put(path);
  repo.git('add', '-f', '--', ...blocked);

  // The check is against the index even after the working copy is removed.
  rmSync(join(repo.dir, '.env'));
  const result = repo.check(join(repo.dir, 'Android Copy'));
  assert.equal(result.status, 1, result.stdout || result.stderr);
  assert.deepEqual(result.stderr.trimEnd().split('\n').slice(1), blocked.sort().map((p) => `- ${JSON.stringify(p)}`));
  assert.doesNotMatch(result.stderr, /synthetic fixture/);
  const literalPathspecs = repo.check(join(repo.dir, 'Android Copy'), { GIT_LITERAL_PATHSPECS: '1' });
  assert.equal(literalPathspecs.status, 1);
  assert.equal(literalPathspecs.stderr, result.stderr);
});

test('fails closed outside a worktree and on an unreadable index', (t) => {
  const repo = fixture(t);
  const outside = repo.check();
  assert.equal(outside.status, 2);
  assert.match(outside.stderr, /Contrôle de l’index Git impossible/);

  repo.git('init', '-q');
  repo.put('.git/index', 'synthetic invalid index');
  const corrupt = repo.check();
  assert.equal(corrupt.status, 2);
  assert.match(corrupt.stderr, /Contrôle de l’index Git impossible/);
  assert.doesNotMatch(corrupt.stdout, /Aucun chemin sensible/);
});
