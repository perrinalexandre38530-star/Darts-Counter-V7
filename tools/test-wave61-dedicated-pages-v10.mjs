import fs from 'node:fs';
import path from 'node:path';

function assert(cond, msg) { if (!cond) throw new Error(msg); }
const catalog = fs.readFileSync('src/games/dartsWave61.ts', 'utf8');
const ids = [...catalog.matchAll(/\{ id: "([^"]+)"/g)].map((m) => m[1]);
const EXPECTED = 74;
assert(ids.length === EXPECTED, `Catalogue attendu: ${EXPECTED}, trouvé: ${ids.length}`);
assert(new Set(ids).size === EXPECTED, 'IDs Wave61 dupliqués');

const dir = 'src/pages/wave61/modes';
for (const id of ids) {
  const config = path.join(dir, `${id}Config.tsx`);
  const play = path.join(dir, `${id}Play.tsx`);
  assert(fs.existsSync(config), `Config dédiée absente: ${config}`);
  assert(fs.existsSync(play), `Play dédié absent: ${play}`);
  function readImplementation(entry, suffix) {
    const source = fs.readFileSync(entry, 'utf8');
    if (id !== 'mexicain') return source;
    const target = `../${id}${suffix}`;
    assert(source.includes(`export { WAVE61_MODE_ID } from "${target}"`), `${entry}: ID re-export absent`);
    assert(source.includes(`export { default } from "${target}"`), `${entry}: default re-export absent`);
    const implementation = fs.readFileSync(path.resolve(path.dirname(entry), `${target}.tsx`), 'utf8');
    assert(implementation.includes('export default function'), `${entry}: implementation default absent`);
    return implementation;
  }
  const c = readImplementation(config, 'Config');
  const p = readImplementation(play, 'Play');
  assert(new RegExp(`WAVE61_MODE_ID\\s*=\\s*"${id}"`).test(c), `Config ${id}: mode id absent`);
  assert(new RegExp(`WAVE61_MODE_ID\\s*=\\s*"${id}"`).test(p), `Play ${id}: mode id absent`);
  assert(c.includes('Wave61SharedConfig'), `Config ${id}: socle partagé absent`);
  assert(p.includes('Wave61SharedPlay'), `Play ${id}: socle partagé absent`);
}

const configRouter = fs.readFileSync('src/pages/Wave61Config.tsx', 'utf8');
const playRouter = fs.readFileSync('src/pages/Wave61Play.tsx', 'utf8');
assert(configRouter.includes('import.meta.glob("./wave61/modes/*Config.tsx")'), 'Dispatcher Config V10 absent');
assert(playRouter.includes('import.meta.glob("./wave61/modes/*Play.tsx")'), 'Dispatcher Play V10 absent');
assert(configRouter.includes('React.lazy'), 'Lazy loading Config V10 absent');
assert(playRouter.includes('React.lazy'), 'Lazy loading Play V10 absent');

console.log(`✅ Wave61 V10 — ${EXPECTED} fichiers Config dédiés + ${EXPECTED} fichiers Play dédiés`);
console.log('✅ Dispatchers lazy par gameId + moteur mutualisé conservé');
