#!/usr/bin/env node
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { planQa } from './mss-qa-chief-v11.mjs';

const schema = 'mss.masterplan.registry.v1';
const priorities = ['P0', 'P1', 'P2', 'P3'];
const readyStates = new Set(['propose', 'confirme', 'risque_etaye', 'a_qualifier', 'en_cours']);
const states = new Set([...readyStates, 'bloque', 'valide']);
const read = path => JSON.parse(readFileSync(path, 'utf8'));
const json = value => JSON.stringify(value, null, 2) + '\n';

function requireThat(condition, message) {
  if (!condition) throw new Error(message);
}

function text(value, label) {
  requireThat(typeof value === 'string' && value.trim(), label + ' requis');
  return value.trim();
}

function validatePlan(plan) {
  requireThat(Array.isArray(plan?.missions) && Array.isArray(plan.exigences_historiques), 'MASTERPLAN consolidé requis');
  const ids = new Set();
  for (const entry of [...plan.missions, ...plan.exigences_historiques]) {
    requireThat(typeof entry?.id === 'string' && /^MSS-[A-Z0-9-]+$/.test(entry.id) && !ids.has(entry.id), 'Identifiant invalide ou dupliqué');
    ids.add(entry.id);
  }
  const graph = new Map(plan.missions.map(entry => [entry.id, entry]));
  const visiting = new Set();
  const visited = new Set();
  function visit(id) {
    requireThat(graph.has(id), 'Dépendance inconnue : ' + id);
    requireThat(!visiting.has(id), 'Cycle de dépendances : ' + id);
    if (visited.has(id)) return;
    visiting.add(id);
    const item = graph.get(id);
    requireThat(priorities.includes(item.priorite) && states.has(item.etat), 'Priorité ou état invalide : ' + id);
    text(item.description, 'Description');
    text(item.agent_responsable, 'Responsable');
    requireThat(Array.isArray(item.fichiers) && item.fichiers.every(file => typeof file === 'string'), 'Liste de fichiers invalide : ' + id);
    requireThat(Array.isArray(item.dependances) && new Set(item.dependances).size === item.dependances.length, 'Dépendances invalides : ' + id);
    for (const dependency of item.dependances) visit(dependency);
    visiting.delete(id);
    visited.add(id);
  }
  for (const id of graph.keys()) visit(id);
  return graph;
}

function readRegistry(file) {
  const registry = read(file);
  requireThat(registry.schema === schema, 'Schéma de registre inconnu');
  return registry;
}

function transact(file, operation) {
  const lock = file + '.lock';
  try {
    mkdirSync(lock, { mode: 0o700 });
  } catch (error) {
    if (error.code === 'EEXIST') throw new Error('Registre verrouillé : ' + lock);
    throw error;
  }
  try {
    writeFileSync(join(lock, 'owner.json'), json({ pid: process.pid }), { flag: 'wx', mode: 0o600 });
    const next = operation(existsSync(file) ? readRegistry(file) : null);
    const pending = join(lock, basename(file) + '.pending');
    const descriptor = openSync(pending, 'wx', 0o600);
    try {
      writeFileSync(descriptor, json(next));
      fsyncSync(descriptor);
    } finally {
      closeSync(descriptor);
    }
    renameSync(pending, file);
    return next;
  } finally {
    rmSync(lock, { recursive: true, force: true });
  }
}

function pathKey(value) {
  const path = text(value, 'Chemin').replaceAll('\\', '/').normalize('NFC');
  requireThat(path.split('/').every(part =>
    part.length && part !== '.' && part !== '..' && !/[<>:"|?*\p{Cc}]/u.test(part) && !/[. ]$/.test(part)
  ), 'Chemin relatif de fichier invalide : ' + path);
  return path.toLowerCase();
}

function overlap(left, right) {
  return left === right || left.startsWith(right + '/') || right.startsWith(left + '/');
}

function dependenciesReady(mission, graph) {
  return mission.dependances.every(id => graph.get(id).etat === 'valide');
}

function declaredKeys(mission) {
  return mission.fichiers.flatMap(file => {
    try { return [pathKey(file)]; } catch { return []; }
  });
}

function nextMission(registry, graph) {
  const reserved = Object.values(registry.reservations).flat().map(pathKey);
  return [...graph.values()].filter(item =>
    readyStates.has(item.etat) && !registry.attributions[item.id] && dependenciesReady(item, graph) &&
    !declaredKeys(item).some(key => reserved.some(path => overlap(key, path)))
  ).sort((a, b) => priorities.indexOf(a.priorite) - priorities.indexOf(b.priorite) ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))[0] ?? null;
}

function apply(registry, command, input) {
  const graph = validatePlan(registry.masterplan);
  requireThat(input && typeof input === 'object' && !Array.isArray(input), 'Objet JSON requis');
  if (command === 'add') {
    const mission = input.mission;
    requireThat(mission?.etat === 'propose', 'Une nouvelle mission doit être proposée');
    registry.masterplan.missions.push(mission);
    validatePlan(registry.masterplan);
    registry.historique.push({ id: mission.id, action: command, date: new Date().toISOString(), mission });
    return registry;
  }
  const mission = graph.get(input.id);
  requireThat(mission, 'Mission inconnue');
  const id = mission.id;
  const event = { id, action: command, date: new Date().toISOString() };
  switch (command) {
    case 'update': {
      const allowed = ['etat', 'priorite', 'dependances', 'agent_responsable', 'prochaine_action'];
      const changes = input.changes;
      requireThat(changes && Object.keys(changes).length && Object.keys(changes).every(key => allowed.includes(key)), 'Champs de mise à jour invalides');
      if (Object.hasOwn(changes, 'agent_responsable')) text(changes.agent_responsable, 'Responsable');
      if (Object.hasOwn(changes, 'prochaine_action')) text(changes.prochaine_action, 'Prochaine action');
      event.avant = Object.fromEntries(Object.keys(changes).map(key => [key, mission[key]]));
      Object.assign(mission, changes);
      event.apres = changes;
      validatePlan(registry.masterplan);
      if (mission.etat === 'valide' && (changes.etat === 'valide' || Object.hasOwn(changes, 'dependances'))) {
        requireThat(dependenciesReady(mission, graph), 'Les dépendances doivent être validées');
        requireThat(registry.preuves[id]?.some(proof => proof.code_sortie === 0), 'Une preuve de test réussie est requise');
      }
      if (changes.etat === 'valide' || changes.etat === 'bloque') {
        event.attribution_liberee = registry.attributions[id];
        event.fichiers_liberes = registry.reservations[id];
        delete registry.attributions[id];
        delete registry.reservations[id];
      }
      break;
    }
    case 'assign':
      requireThat(readyStates.has(mission.etat) && dependenciesReady(mission, graph), 'Mission indisponible');
      requireThat(!registry.attributions[id], 'Mission déjà attribuée');
      event.agent = text(input.agent, 'Agent');
      registry.attributions[id] = event.agent;
      break;
    case 'reserve': {
      requireThat(registry.attributions[id], 'Une attribution est requise');
      requireThat(Array.isArray(input.fichiers) && input.fichiers.length, 'Fichiers requis');
      const existing = Object.entries(registry.reservations).filter(([owner]) => owner !== id);
      for (const file of input.fichiers) {
        const key = pathKey(file);
        for (const [owner, paths] of existing) {
          requireThat(!paths.some(path => overlap(key, pathKey(path))), 'Conflit de réservation avec ' + owner + ' : ' + file);
        }
      }
      const paths = new Map((registry.reservations[id] ?? []).map(path => [pathKey(path), path]));
      for (const file of input.fichiers) paths.set(pathKey(file), file);
      registry.reservations[id] = [...paths.values()];
      event.fichiers = registry.reservations[id];
      break;
    }
    case 'release':
      requireThat(registry.attributions[id], 'Mission sans attribution active');
      event.agent = registry.attributions[id];
      event.fichiers = registry.reservations[id] ?? [];
      delete registry.attributions[id];
      delete registry.reservations[id];
      break;
    case 'checkpoint':
      event.note = text(input.note, 'Point de reprise');
      event.agent = registry.attributions[id] ?? mission.agent_responsable;
      event.fichiers = [...(registry.reservations[id] ?? [])];
      (registry.reprises[id] ??= []).push(event);
      break;
    case 'evidence': {
      requireThat(Number.isInteger(input.code_sortie) && input.code_sortie >= 0 && input.code_sortie <= 255, 'Code de sortie invalide');
      event.preuve = {
        commande: text(input.commande, 'Commande'),
        reference: text(input.reference, 'Référence'),
        code_sortie: input.code_sortie,
      };
      (registry.preuves[id] ??= []).push({ ...event.preuve, date: event.date });
      break;
    }
    default:
      throw new Error('Action inconnue : ' + command);
  }
  registry.historique.push(event);
  return registry;
}

function csv(registry) {
  const fields = ['type', 'id', 'domaine', 'sous_domaine', 'description', 'priorite', 'etat',
    'responsable', 'fichiers', 'dependances', 'preuves_ou_source', 'prochaine_action',
    'attribution', 'reservations', 'preuves_tests', 'reprises', 'enregistrement_json'];
  const quote = value => {
    const cell = String(value ?? '');
    const safeCell = /^[\s]*[=+@-]/.test(cell) ? "'" + cell : cell;
    return '"' + safeCell.replaceAll('"', '""') + '"';
  };
  const lines = [fields.map(quote).join(',')];
  for (const item of registry.masterplan.missions) {
    lines.push(['mission', item.id, item.domaine, item.sous_domaine, item.description, item.priorite, item.etat,
      item.agent_responsable, JSON.stringify(item.fichiers), JSON.stringify(item.dependances),
      JSON.stringify(item.preuves), item.prochaine_action, registry.attributions[item.id],
      JSON.stringify(registry.reservations[item.id] ?? []), JSON.stringify(registry.preuves[item.id] ?? []),
      JSON.stringify(registry.reprises[item.id] ?? []), JSON.stringify(item)].map(quote).join(','));
  }
  for (const item of registry.masterplan.exigences_historiques) {
    lines.push(['exigence_historique', item.id, item.domaine, '', item.description, item.priorite_historique,
      item.etat_historique, item.agent_responsable_propose, '', '', item.preuve_test_historique,
      '', '', '', '', '', JSON.stringify(item)].map(quote).join(','));
  }
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

function main([path, command, argument, ...extra]) {
  requireThat(path && command && !extra.length, 'Usage : node tools/mss-masterplan-manager.mjs <registre> <action> [argument]');
  const file = resolve(path);
  if (command === 'init') {
    const plan = read(text(argument, 'MASTERPLAN'));
    validatePlan(plan);
    transact(file, previous => {
      requireThat(!previous, 'Le registre existe déjà');
      return { schema, masterplan: plan, attributions: {}, reservations: {}, preuves: {}, reprises: {},
        historique: [{ action: 'init', date: new Date().toISOString(), missions: plan.missions.length,
          exigences_historiques: plan.exigences_historiques.length }] };
    });
    return;
  }
  if (['next', 'qa', 'export-json', 'export-csv'].includes(command)) {
    const registry = readRegistry(file);
    const graph = validatePlan(registry.masterplan);
    if (command === 'export-json') return process.stdout.write(json(registry));
    if (command === 'export-csv') return process.stdout.write(csv(registry));
    if (command === 'next') return process.stdout.write(json(nextMission(registry, graph)));
    const mission = graph.get(argument);
    requireThat(mission, 'Mission inconnue');
    return process.stdout.write(json(planQa({ description: mission.description, changedFiles: mission.fichiers })));
  }
  const input = JSON.parse(text(argument, 'Argument JSON'));
  transact(file, old => {
    requireThat(old, 'Initialiser le registre');
    return apply(old, command, input);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
