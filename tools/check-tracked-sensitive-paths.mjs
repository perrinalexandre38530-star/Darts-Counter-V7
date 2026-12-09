#!/usr/bin/env node
import { spawnSync } from 'node:child_process';

const gitOptions = { maxBuffer: 32 * 1024 * 1024, timeout: 15_000, windowsHide: true };

function readGit(args) {
  const result = spawnSync('git', args, gitOptions);
  if (result.error || result.status !== 0) {
    throw new Error('impossible de lire les métadonnées Git');
  }
  return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(result.stdout);
}

function isSensitivePath(file) {
  const name = file.slice(file.lastIndexOf('/') + 1).toLowerCase();
  if (/^(?:\.env|key\.properties)(?:\.|$)/.test(name)) {
    return !/\.(?:example|sample|template|dist)$/.test(name);
  }
  return /\.(?:jks|keystore|p12|pfx|pkcs12|pem|ppk|key|kdbx)$/.test(name)
    || /^id_(?:dsa|rsa|ecdsa|ed25519|xmss)(?:_sk)?$/.test(name);
}

function trackedPaths() {
  if (readGit(['rev-parse', '--is-inside-work-tree']).trim() !== 'true') {
    throw new Error('exécuter le contrôle dans une copie de travail Git');
  }

  // Resolve the root before reading the index, independent of pathspec settings.
  const root = readGit(['rev-parse', '--show-cdup']).trim() || '.';
  const listing = readGit(['-C', root, 'ls-files', '--cached', '--full-name', '-z']);
  if (!listing) return [];

  const paths = listing.split('\0');
  if (paths.pop() !== '' || paths.some((file) => !file)) {
    throw new Error('liste des chemins suivis invalide');
  }
  return paths;
}

try {
  const violations = [...new Set(trackedPaths().filter(isSensitivePath))].sort();
  if (violations.length) {
    console.error(`Chemins sensibles suivis par Git (${violations.length}) :`);
    for (const file of violations) console.error(`- ${JSON.stringify(file)}`);
    process.exitCode = 1;
  } else {
    console.log('Aucun chemin sensible suivi par Git selon la règle de nommage.');
  }
} catch (error) {
  console.error(`Contrôle de l’index Git impossible : ${error.message}`);
  process.exitCode = 2;
}
