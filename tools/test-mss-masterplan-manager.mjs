import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const cli = fileURLToPath(new URL('./mss-masterplan-manager.mjs', import.meta.url));
const a = 'MSS-0001', b = 'MSS-0002', c = 'MSS-0003';
const mission = (id, overrides = {}) => ({
  id, domaine: 'Qualité', description: 'Contrôle TypeScript, “essai”',
  etat: 'propose', priorite: 'P1', fichiers: ['src/result.ts'],
  dependances: [], agent_responsable: 'QA PILOT', preuves: [],
  ...overrides,
});
const initial = {
  missions: [mission(a, { priorite: 'P0' }), mission(b, { dependances: [a], fichiers: ['other.ts'] }), mission(c)],
  exigences_historiques: [{ id: 'MSS-HIST-001', description: 'Texte\nà "préserver"', note: 'Archivé', preuve_test_historique: '=2+2' }],
};
function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'mss-masterplan-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const db = join(dir, 'registre.json'), source = join(dir, 'masterplan.json');
  writeFileSync(source, JSON.stringify(initial));
  const args = (action, input) => [cli, db, action, ...(input === undefined ? [] : [
    typeof input === 'string' ? input : JSON.stringify(input),
  ])];
  function run(action, input, failure) {
    const r = spawnSync(process.execPath, args(action, input), { encoding: 'utf8' });
    if (failure) {
      assert.equal(r.status, 1, r.stderr);
      assert.match(r.stderr, failure);
    } else assert.equal(r.status, 0, r.stderr);
    return r.stdout;
  }
  return { db, source, args, run, snapshot: () => JSON.parse(readFileSync(db, 'utf8')) };
}

test('Import, attribution, réservations, preuves, reprise et exports', t => {
  const { source, run, snapshot } = fixture(t);
  run('init', source);
  assert.deepEqual(snapshot().masterplan, initial);
  run('init', source, /existe déjà/);
  assert.equal(JSON.parse(run('next')).id, a);
  run('assign', { id: b, agent: 'Codex' }, /indisponible/);
  run('assign', { id: a, agent: 'Codex' });
  run('reserve', { id: a, fichiers: ['src/result.ts'] });
  assert.equal(JSON.parse(run('next')), null);
  run('assign', { id: c, agent: 'QA' });
  run('reserve', { id: c, fichiers: ['SRC'] }, /Conflit/);
  run('reserve', { id: c, fichiers: ['SRC\\Result.ts'] }, /Conflit/);
  run('reserve', { id: c, fichiers: ['../src/result.ts'] }, /Chemin relatif/);
  run('reserve', { id: c, fichiers: ['src/result.ts.bak'] });
  run('release', { id: c });
  run('checkpoint', { id: a, note: 'Reprendre la qualification' });
  assert.deepEqual(snapshot().reprises[a][0].fichiers, ['src/result.ts']);
  run('update', { id: a, changes: { etat: 'valide' } }, /preuve/);
  run('evidence', { id: a, commande: 'npm run typecheck', reference: 'preuves/avant.log', code_sortie: 1 });
  run('update', { id: a, changes: { etat: 'valide' } }, /preuve/);
  run('evidence', { id: a, commande: 'npm run typecheck', reference: 'preuves/apres.log', code_sortie: 0 });
  run('update', { id: a, changes: { etat: 'valide' } });
  assert.equal(JSON.parse(run('next')).id, b);
  assert.equal(snapshot().reservations[a], undefined);
  assert.deepEqual(JSON.parse(run('export-json')), snapshot());
  assert.deepEqual(snapshot().masterplan.exigences_historiques, initial.exigences_historiques);
  const csv = run('export-csv');
  assert.match(csv, /"mission","MSS-0001"/);
  assert.match(csv, /"exigence_historique","MSS-HIST-001"/);
  assert.match(csv, /Texte\\nà/);
  assert.match(csv, /Reprendre la qualification/);
  assert.match(csv, /"'=2\+2"/);
  assert.equal(snapshot().masterplan.exigences_historiques[0].preuve_test_historique, '=2+2');
  assert.ok(JSON.parse(run('qa', a)).missions.includes('types'));
});

test('Les refus de mise à jour laissent la dernière version persistée intacte', t => {
  const { source, run, snapshot } = fixture(t);
  run('init', source);
  const before = snapshot();
  run('update', { id: a, changes: { dependances: [b] } }, /Cycle/);
  run('update', { id: a, changes: { dependances: ['MSS-9999'] } }, /inconnue/);
  run('update', { id: a, changes: { priorite: 'P5' } }, /Priorité/);
  run('update', { id: a, changes: { id: 'MSS-9999' } }, /Champs/);
  run('add', { mission: mission(a) }, /dupliqué/);
  assert.deepEqual(snapshot(), before);
  run('add', { mission: mission('MSS-0100', { dependances: [a] }) });
  assert.equal(snapshot().masterplan.missions.at(-1).id, 'MSS-0100');
});

test('Deux processus ne peuvent attribuer la même mission', async t => {
  const { source, args, run, snapshot } = fixture(t);
  run('init', source);
  const results = await Promise.all(['Codex A', 'Codex B'].map(agent => new Promise((ok, reject) => {
    const processHandle = spawn(process.execPath, args('assign', { id: a, agent }), { stdio: 'ignore' });
    processHandle.on('error', reject).on('exit', ok);
  })));
  assert.deepEqual(results.sort(), [0, 1]);
  assert.equal(snapshot().historique.filter(event => event.action === 'assign').length, 1);
});

test('Import complet et fidèle des 62 missions et 99 exigences', { skip: !process.env.MSS_TEST_MASTERPLAN }, t => {
  const { run, snapshot } = fixture(t);
  const source = process.env.MSS_TEST_MASTERPLAN;
  const original = JSON.parse(readFileSync(source, 'utf8'));
  run('init', source);
  assert.equal(original.missions.length, 62);
  assert.equal(original.exigences_historiques.length, 99);
  assert.deepEqual(snapshot().masterplan, original);
  assert.equal(run('export-csv').split('\r\n"mission",').length - 1, 62);
  assert.equal(run('export-csv').split('\r\n"exigence_historique",').length - 1, 99);
});
