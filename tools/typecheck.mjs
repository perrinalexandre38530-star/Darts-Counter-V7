import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { isAbsolute, dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const rootScopes = ['app', 'vite', 'tools'];
const projects = {
  app: { config: 'tsconfig.app.json', includes: path => /^src\//.test(path) },
  vite: { config: 'tsconfig.node.json', includes: path => /^vite(?:\.samsung-tv)?\.config\.ts$/.test(path) },
  tools: { config: 'tsconfig.tools.json', inheritedConfigs: ['tsconfig.app.json'], includes: path => /^(?:src\/)?tools\//.test(path) },
  radar: {
    config: 'scoring-radar/tsconfig.json',
    workspace: 'scoring-radar',
    includes: path => /^scoring-radar\/src\//.test(path),
  },
};
const slash = path => path.split(sep).join('/');
const fingerprint = value => createHash('sha256').update(value).digest('hex');
const sortKeys = object => Object.fromEntries(Object.entries(object).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));

// Schema 4 was first captured in a Cloud worktree whose diagnostics sometimes
// referenced the original checkout. Keep exact historical fingerprints readable
// without accepting new errors or rewriting the baseline on Windows.
const cloudReferenceRoot = '/workspace/Darts-Counter-V7/';
const escapeRegex = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function rootPattern(path) {
  const normalized = path.replace(/\\/g, '/').replace(/\/+$/, '');
  if (!normalized) return null;
  const pattern = normalized.split('/').map(escapeRegex).join('[/\\\\]') + '[/\\\\]';
  return new RegExp(pattern, /^[a-z]:\//i.test(normalized) ? 'gi' : 'g');
}

export function diagnosticFingerprints({ cwd, realCwd = cwd, path, code, message, source, offset }) {
  // Mark only explicit known checkout prefixes, not arbitrary absolute paths.
  const marker = '\u0000MSS_CHECKOUT_ROOT\u0000';
  let marked = message;
  for (const rootPath of new Set([cwd, realCwd, cloudReferenceRoot])) {
    const pattern = rootPattern(rootPath);
    if (pattern) marked = marked.replace(pattern, marker);
  }
  const canonical = marked.replaceAll(marker, '');
  const historical = marked.replaceAll(marker, cloudReferenceRoot);
  const previous = message.replaceAll(slash(cwd).replace(/\/$/, '') + '/', '').replaceAll(cwd + sep, '');
  return [...new Set([canonical, previous, historical].map(text =>
    fingerprint(JSON.stringify([path, code, text, source.trim(), offset])),
  ))];
}

export function compareDiagnosticCounts(diagnostics, counts) {
  const remaining = { ...counts };
  const matched = new Set();
  const consume = (index, signature) => {
    if (!remaining[signature]) return false;
    remaining[signature] -= 1;
    matched.add(index);
    return true;
  };
  // Prefer exact canonical fingerprints across the entire report, then the
  // historical aliases. An inherited occurrence can only be consumed once.
  diagnostics.forEach(({ signature }, index) => consume(index, signature));
  diagnostics.forEach(({ aliases = [] }, index) => {
    if (!matched.has(index)) aliases.some(signature => consume(index, signature));
  });
  return {
    newDiagnostics: diagnostics.filter((_, index) => !matched.has(index)),
    inherited: matched.size,
    resolved: Object.values(remaining).reduce((sum, count) => sum + count, 0),
  };
}


function run(binary, args, cwd, extraEnv = {}) {
  const result = spawnSync(binary, args, {
    cwd,
    env: { ...process.env, ...extraEnv },
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    timeout: 12 * 60 * 1000,
    windowsHide: true,
  });
  if (result.error || result.status === null) {
    throw new Error(`Exécution interrompue: ${result.error?.message ?? result.signal}`);
  }
  return result;
}

export function collectDiagnostics({ cwd, config, includes, workspace = '' }) {
  const tsDir = join(cwd, workspace, 'node_modules', 'typescript');
  const version = JSON.parse(readFileSync(join(tsDir, 'package.json'), 'utf8')).version;
  const result = run(process.execPath, [
    '--max-old-space-size=4608', join(tsDir, 'lib', 'tsc.js'),
    '-p', config, '--noEmit', '--pretty', 'false', '--listFiles',
  ], cwd);
  if (result.stderr.trim() || ![0, 1, 2].includes(result.status)) {
    throw new Error(result.stderr.trim() || `TypeScript a quitté avec le code ${result.status}`);
  }

  const realCwd = realpathSync(cwd);
  const diagnostics = [];
  const files = new Set();
  const sourceLines = new Map();
  const output = result.stdout.split(/\r?\n/);
  for (let index = 0; index < output.length; index += 1) {
    const line = output[index];
    const diagnostic = /^(.+)\((\d+),(\d+)\): error TS(\d+): (.*)$/.exec(line);
    if (diagnostic) {
      const [, file, row, column, code, message] = diagnostic;
      const absoluteFile = resolve(cwd, file);
      const path = slash(relative(cwd, absoluteFile));
      if (!sourceLines.has(absoluteFile)) {
        sourceLines.set(absoluteFile, readFileSync(absoluteFile, 'utf8').split(/\r?\n/));
      }
      const source = sourceLines.get(absoluteFile)[Number(row) - 1] ?? '';
      const offset = Number(column) - (source.length - source.trimStart().length);
      const details = [message];
      while (index + 1 < output.length && /^ +\S/.test(output[index + 1])) {
        details.push(output[++index].trim());
      }
      const [signature, ...aliases] = diagnosticFingerprints({
        cwd, realCwd, path, code, message: details.join('\n'), source, offset,
      });
      diagnostics.push({ signature, aliases, line: [line, ...details.slice(1).map(detail => `  ${detail}`)].join('\n') });
    } else if (line.startsWith('error TS')) {
      // Invalid project options and missing configured types are structural errors.
      throw new Error(line);
    } else if (isAbsolute(line) && includes(slash(relative(cwd, line)))) {
      files.add(line);
    }
  }

  if (!files.size || ((result.status === 0) !== (diagnostics.length === 0))) {
    throw new Error(`Résultat TypeScript inexploitable (${files.size} fichiers du périmètre, code ${result.status})`);
  }
  return { version, files: files.size, diagnostics, raw: result.stdout };
}

export function checkProject({ name, cwd, config, includes, workspace, baselineFile, inheritedConfigs = [] }, mode = 'gate') {
  const configuration = fingerprint(JSON.stringify([config, ...inheritedConfigs].map(path =>
    [path, readFileSync(join(cwd, path), 'utf8').replace(/\r\n/g, '\n')],
  )));
  const report = collectDiagnostics({ cwd, config, includes, workspace });
  const counts = {};
  for (const { signature } of report.diagnostics) counts[signature] = (counts[signature] || 0) + 1;
  const current = { schema: 4, scope: name, compiler: report.version, configuration, counts: sortKeys(counts) };

  if (mode === 'baseline') {
    mkdirSync(dirname(baselineFile), { recursive: true });
    writeFileSync(baselineFile, JSON.stringify(current, null, 2) + '\n');
    return { ...report, newDiagnostics: [], inherited: report.diagnostics.length, resolved: 0 };
  }
  if (mode === 'strict') {
    return { ...report, newDiagnostics: report.diagnostics, inherited: 0, resolved: 0 };
  }

  const baseline = JSON.parse(readFileSync(baselineFile, 'utf8'));
  if (baseline.schema !== 4 || baseline.scope !== name || baseline.compiler !== report.version ||
      baseline.configuration !== configuration ||
      !baseline.counts || Array.isArray(baseline.counts) || typeof baseline.counts !== 'object' ||
      Object.entries(baseline.counts).some(([key, count]) => !/^[a-f0-9]{64}$/.test(key) || !Number.isSafeInteger(count) || count < 1)) {
    throw new Error(`Baseline incompatible pour ${name} (TypeScript ${report.version})`);
  }
  return { ...report, ...compareDiagnosticCounts(report.diagnostics, baseline.counts) };
}

function main(args) {
  const modes = new Map([['--strict', 'strict'], ['--write-baseline', 'baseline']]);
  const selectedModes = args.filter(arg => modes.has(arg));
  const names = args.filter(arg => !modes.has(arg));
  if (selectedModes.length > 1 || names.some(name => !Object.hasOwn(projects, name))) {
    throw new Error('Usage: node tools/typecheck.mjs [app|vite|tools|radar] [--strict|--write-baseline]');
  }
  const mode = modes.get(selectedModes[0]) ?? 'gate';
  let failed = false;

  for (const name of new Set(names.length ? names : rootScopes)) {
    try {
      if (name === 'radar') {
        const bin = join(root, 'scoring-radar', 'node_modules', 'wrangler', 'bin', 'wrangler.js');
        if (!existsSync(bin)) throw new Error('Dépendances Radar manquantes. Exécuter npm ci --prefix scoring-radar.');
        const types = run(process.execPath, [bin, 'types'], join(root, 'scoring-radar'), { WRANGLER_SEND_METRICS: 'false' });
        if (types.status !== 0) throw new Error(types.stderr.trim() || types.stdout.trim() || 'Génération Wrangler échouée');
      }
      const baselineFile = join(root, 'tools', 'typecheck-baseline', `${name}.json`);
      const result = checkProject({ ...projects[name], name, cwd: root, baselineFile }, mode);
      console.log(`[${name}] TS ${result.version}: ${result.files} fichiers, ${result.inherited} hérités, ${result.newDiagnostics.length} ${mode === 'strict' ? 'diagnostics' : 'nouveaux'}, ${result.resolved} résolus`);
      if (mode === 'strict') {
        const rendered = result.raw.split(/\r?\n/).filter(line => line && (!isAbsolute(line) || /\(\d+,\d+\): error TS/.test(line)));
        if (rendered.length) console.error(rendered.join('\n'));
      } else {
        for (const diagnostic of result.newDiagnostics) console.error(diagnostic.line);
      }
      if (mode === 'gate' && result.resolved) {
        console.error(`[${name}] Baseline à réduire: ${result.resolved} occurrence(s) résolue(s). Vérifier le diff avant mise à jour.`);
        failed = true;
      }
      if (result.newDiagnostics.length) failed = true;
    } catch (error) {
      console.error(`[${name}] ${error.message}`);
      failed = true;
    }
  }
  return failed ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try { process.exitCode = main(process.argv.slice(2)); }
  catch (error) { console.error(error.message); process.exitCode = 2; }
}
