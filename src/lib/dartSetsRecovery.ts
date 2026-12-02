// Récupération ciblée, déclenchée uniquement depuis Mes fléchettes.
// Ne restaure ni les profils, ni les parties, ni les paramètres du snapshot.
import { getStorageUser, getStorageUserAliases, recoverMissingLocalDartSets } from "./storage";
import { getAllDartSets, mergeDartSetsFromAccountSync } from "./dartSetsStore";
import { unpackJsonFromStorage } from "./imageStorageCodec";
import { isCanonicalBackupArtifact, validateCanonicalBackupArtifact } from "./backup/canonicalBackupArtifact";
import { listDirectR2Backups, downloadDirectR2Backup } from "./directR2BackupApi";
import { supabase } from "./supabaseClient";

const LEGACY_KEYS = ["dc_dart_sets_v1", "dc-dartsets-v1", "dc-dartSets-v1", "dc_lite_dartsets_v1", "dc-lite-dartsets-v1"];
const id = (value: any) => String(value ?? "").trim();
const rowsOf = (value: any): any[] => {
  if (Array.isArray(value)) return value;
  if (!value || typeof value !== "object") return [];
  const nested = value.items ?? value.dartSets ?? value.dartsets ?? value.sets;
  return Array.isArray(nested) ? nested : Object.values(value);
};

/** Only explicit DartSets partitions, never history, player avatars or media banks. */
export function extractBackupDartSets(snapshot: any, aliases: string[]): any[] {
  const allowed = new Set(aliases.filter(Boolean));
  const portable = snapshot?.portableAccountData || snapshot?.portable_account_data;
  const owners = [snapshot?.ownerUserId, snapshot?.backupManifest?.userId, portable?.userId].map(id).filter(Boolean);
  if (owners.some(owner => !allowed.has(owner))) throw new Error("Sauvegarde d’un autre compte.");
  const out: any[] = [];
  const add = (value: any) => {
    for (const row of rowsOf(value)) {
      if (!row || typeof row !== "object" || !id(row.id || row.dartSetId || row.setId) || !id(row.name || row.label || row.title)) continue;
      const uid = id(row.ownerUserId || row.userId || row.accountId);
      if (uid && !allowed.has(uid)) continue;
      out.push(row);
    }
  };
  add(portable?.dartSets ?? portable?.dartsets);
  add(snapshot?.store?.dartSets ?? snapshot?.store?.dartsets);
  add(snapshot?.data?.dartSets ?? snapshot?.data?.dartsets);
  add(snapshot?.dartSets ?? snapshot?.dartsets);
  for (const [key, value] of Object.entries<any>(snapshot?.idb || {})) {
    // The base mirror can be used if the backup itself is authenticated.
    if (key !== "store" && ![...allowed].some(uid => key === `store:${uid}`)) continue;
    add(value?.dartSets ?? value?.dartsets);
  }
  for (const block of [snapshot?.localStorage, portable?.criticalLocalStorage]) {
    if (!block || typeof block !== "object") continue;
    for (const key of LEGACY_KEYS) {
      const raw = block[key];
      add(typeof raw === "string" ? unpackJsonFromStorage(raw, null) : raw);
    }
  }
  return out;
}

async function recoverSnapshot(input: any, uid: string): Promise<number> {
  if (getStorageUser() !== uid) throw new Error("Le compte actif a changé.");
  const aliases = [...new Set([uid, ...getStorageUserAliases()])];
  let snapshot = typeof input === "string" ? JSON.parse(input) : input;
  if (isCanonicalBackupArtifact(snapshot)) {
    const owner = id(snapshot.ownerUserId);
    if (owner && !aliases.includes(owner)) throw new Error("Sauvegarde d’un autre compte.");
    const validated = await validateCanonicalBackupArtifact(snapshot, { expectedOwnerUserId: owner || uid });
    if (!validated.ok) throw new Error(validated.errors.join(" "));
    snapshot = validated.snapshot;
  }
  const rows = extractBackupDartSets(snapshot, aliases);
  if (getStorageUser() !== uid) throw new Error("Le compte actif a changé.");
  if (rows.length) mergeDartSetsFromAccountSync(rows);
  return getAllDartSets().length;
}

export async function recoverDartSetsFromAvailableBackups(onProgress: (message: string) => void): Promise<{ count: number; checked: number; failed: number; available: number }> {
  const before = getAllDartSets().length;
  if (before) return { count: before, checked: 0, failed: 0, available: 0 };
  const uid = getStorageUser();
  onProgress("Vérification du stockage local…");
  const local = await recoverMissingLocalDartSets();
  if (local) return { count: local, checked: 0, failed: 0, available: 0 };
  if (!uid || getStorageUser() !== uid) throw new Error("Connecte-toi au compte utilisé pour créer tes sets.");
  onProgress("Lecture de la collection du compte…");
  // Read the account document directly; do not trigger a force-push of all local data.
  try {
    const { data, error } = await supabase.from("account_sync_documents")
      .select("payload,deleted_at").eq("owner_user_id", uid)
      .eq("document_type", "dart_sets").eq("document_id", "default").maybeSingle();
    if (getStorageUser() !== uid) throw new Error("Le compte actif a changé.");
    if (!error && data && !data.deleted_at) {
      const rows = Array.isArray(data.payload) ? data.payload : data.payload?.items;
      if (Array.isArray(rows) && rows.length) mergeDartSetsFromAccountSync(rows);
    }
  } catch (error) { console.warn("[dartsets] account document read failed", error); }
  if (getStorageUser() !== uid) throw new Error("Le compte actif a changé.");
  if (getAllDartSets().length) return { count: getAllDartSets().length, checked: 0, failed: 0, available: 0 };
  onProgress("Recherche des sauvegardes Cloud R2…");
  const backups = await listDirectR2Backups(30, false);
  if (getStorageUser() !== uid) throw new Error("Le compte actif a changé.");
  const candidates = backups.filter(b => b.id && !b.is_deleted).sort((a, b) => {
    const has = (x: typeof a) => Number(x.metadata?.summary?.dartSets || 0) > 0 ? 1 : 0;
    return has(b) - has(a) || Date.parse(b.updated_at || b.created_at || "1970-01-01") - Date.parse(a.updated_at || a.created_at || "1970-01-01");
  });
  let checked = 0, failed = 0;
  // Bounded manual search. Prefer the latest backup known to contain DartSets.
  for (const backup of candidates.slice(0, 5)) {
    if (getStorageUser() !== uid) throw new Error("Le compte actif a changé.");
    onProgress(`Lecture de la sauvegarde ${checked + 1}/${Math.min(candidates.length, 5)}…`);
    checked++;
    try {
      const downloaded = await downloadDirectR2Backup(backup.id);
      const count = await recoverSnapshot(downloaded.content, uid);
      if (count) return { count, checked, failed, available: candidates.length };
    } catch { failed++; }
  }
  return { count: getAllDartSets().length, checked, failed, available: candidates.length };
}

/** User-selected JSON backup, no global import/reset. A different explicit owner is refused. */
export async function recoverDartSetsFromBackupFile(file: File): Promise<number> {
  const uid = getStorageUser();
  if (!uid) throw new Error("Connecte-toi au compte utilisé pour créer tes sets.");
  return recoverSnapshot(await file.text(), uid);
}
