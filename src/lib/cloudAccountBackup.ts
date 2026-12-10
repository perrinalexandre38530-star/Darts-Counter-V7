import { HISTORY_INCIDENT_LOCAL_ONLY } from "./historyIncidentMode";
import { getCachedLocalProfilesForSafety, getStorageUser } from "./storage";
import { buildCanonicalBackupArtifact } from "./backup/backupEngineV1";
import { uploadCloudVaultSnapshotJson } from "./cloudStorageApi";
import { loadStoragePrefs } from "./storagePlans";
import { canAttemptDirectR2FromStoredSession, getDirectR2Usage, isDirectR2PremiumWriteAllowed } from "./directR2BackupApi";
import { isRuntimeHidden, shouldDeferHeavyRuntimeWork } from "./runtimePerformance";
import { loadTeams as loadStoredTeams } from "./petanqueTeamsStore";
import { captureStoreUserMedia } from "./userMediaFallback";

const RESTORE_GUARD_KEY = "dc_cloud_restore_in_progress_v2";
const MIN_INTERVAL_MS = 15_000;
const DEFAULT_DEBOUNCE_MS = 4_000;

let timer: number | null = null;
let inFlight: Promise<void> | null = null;
let queuedReason = "";
let queuedAfterFlight = false;
let lastSuccessAt = 0;
let deferredRuntimeListenersInstalled = false;

function signedInUserId(): string {
  try {
    const direct = String(getStorageUser() || "").trim();
    if (direct) return direct;
  } catch {}
  try {
    const raw = localStorage.getItem("dc_online_auth_supabase_v1") || "";
    if (!raw) return "";
    const parsed = JSON.parse(raw);
    return String(parsed?.userId || parsed?.user?.id || parsed?.session?.user?.id || "").trim();
  } catch {
    return "";
  }
}

function cloudR2Selected(): boolean {
  try {
    return loadStoragePrefs().selectedDestination === "cloud_r2";
  } catch {
    return false;
  }
}

function restoreInProgress(): boolean {
  try { return sessionStorage.getItem(RESTORE_GUARD_KEY) === "1"; } catch { return false; }
}

function snapshotStatsSummary(snapshot: any): { statsBlocks: number; statsMatches: number } {
  const seen = new WeakSet<object>();
  let statsBlocks = 0;
  let statsMatches = 0;
  const walk = (node: any, path = "") => {
    if (!node || typeof node !== "object") return;
    if (seen.has(node)) return;
    seen.add(node);
    if (Array.isArray(node)) {
      for (const item of node.slice(0, 500)) walk(item, path);
      return;
    }
    for (const [key, value] of Object.entries<any>(node)) {
      const low = String(key || "").toLowerCase();
      const nextPath = path ? `${path}.${key}` : key;
      if (low.includes("stats") && value && typeof value === "object") statsBlocks += 1;
      if (low === "dc_stats_index_v2" || low.includes("stats_index")) {
        const explicit = Number(value?.totals?.matches || value?.statsMatches || 0) || 0;
        const ids = Array.isArray(value?.matchIds)
          ? value.matchIds.length
          : value?.matchIdsByMode && typeof value.matchIdsByMode === "object"
            ? Object.values<any>(value.matchIdsByMode).reduce((sum, rows) => sum + (Array.isArray(rows) ? rows.length : 0), 0)
            : 0;
        statsMatches = Math.max(statsMatches, explicit, ids);
        if (statsMatches > 0) statsBlocks = Math.max(statsBlocks, 1);
      }
      walk(value, nextPath);
    }
  };
  try { walk(snapshot); } catch {}
  return { statsBlocks, statsMatches };
}

export function snapshotSummary(snapshot: any) {
  const store = (() => {
    const idb = snapshot?.idb && typeof snapshot.idb === "object" ? snapshot.idb : {};
    const rows = Object.entries<any>(idb);
    const found = rows.find(([k, v]) => /(^|[:/])store(?::[^:/]+)?$/.test(String(k)) && v && typeof v === "object");
    return found?.[1] || snapshot?.store || snapshot?.data || {};
  })();
  const portable = snapshot?.portableAccountData || {};
  const statsSummary = snapshotStatsSummary(snapshot);
  const historyRows = snapshot?.history?.rows && typeof snapshot.history.rows === "object"
    ? Object.keys(snapshot.history.rows).length
    : 0;
  return {
    profiles: Array.isArray(portable?.profiles) ? portable.profiles.length : (Array.isArray(store?.profiles) ? store.profiles.length : 0),
    bots: Array.isArray(portable?.bots) ? portable.bots.length : (Array.isArray(store?.bots) ? store.bots.length : 0),
    dartSets: Array.isArray(portable?.dartSets) ? portable.dartSets.length : (Array.isArray(store?.dartSets) ? store.dartSets.length : 0),
    teams: Array.isArray(portable?.teams) ? portable.teams.length : (Array.isArray(store?.teams) ? store.teams.length : 0),
    galleryItems: Number(portable?.counts?.galleryItems || 0) || 0,
    tournaments: Number(portable?.counts?.tournaments || snapshot?.tournaments?.counts?.tournaments || 0) || 0,
    matches: historyRows,
    statsBlocks: statsSummary.statsBlocks,
    statsMatches: statsSummary.statsMatches,
  };
}

/**
 * Prépare le snapshot destiné spécifiquement à R2.
 * Les images sont déjà stockées comme objets /media/* dédiés : on ne les remet
 * pas une seconde fois en base64 dans le gros JSON. Cela évite les 413 et
 * accélère fortement l'upload du snapshot principal.
 */
export function prepareSnapshotForDirectR2(snapshot: any): {
  snapshot: any;
  audit: {
    embeddedMediaRemoved: number;
    embeddedMediaVaultV2Removed: number;
    embeddedAvatarFallbacksRemoved: number;
    galleryLocalStorageRemoved: number;
    transientLocalStorageRemoved: number;
    duplicateCompetitionsRemoved: number;
  };
} {
  if (!snapshot || typeof snapshot !== "object") {
    return {
      snapshot,
      audit: {
        embeddedMediaRemoved: 0,
        embeddedMediaVaultV2Removed: 0,
        embeddedAvatarFallbacksRemoved: 0,
        galleryLocalStorageRemoved: 0,
        transientLocalStorageRemoved: 0,
        duplicateCompetitionsRemoved: 0,
      },
    };
  }

  const next: any = { ...snapshot };
  const embeddedMediaRemoved = Object.keys(snapshot?.userMediaFallbacks?.media || snapshot?.user_media_fallbacks?.media || {}).length;
  const embeddedMediaVaultV2Removed = Object.keys(snapshot?.mediaVaultV2?.assets || snapshot?.media_vault_v2?.assets || {}).length;
  const embeddedAvatarFallbacksRemoved = Object.keys(snapshot?.avatarFallbacks?.profiles || snapshot?.avatar_fallbacks?.profiles || {}).length;

  delete next.userMediaFallbacks;
  delete next.user_media_fallbacks;
  delete next.mediaVaultV2;
  delete next.media_vault_v2;
  delete next.avatarFallbacks;
  delete next.avatar_fallbacks;

  let galleryLocalStorageRemoved = 0;
  let transientLocalStorageRemoved = 0;
  if (snapshot?.localStorage && typeof snapshot.localStorage === "object") {
    const localStorageCopy: Record<string, any> = { ...snapshot.localStorage };
    for (const key of Object.keys(localStorageCopy)) {
      if (key.startsWith("dc_avatar_gallery_v1:") || key === "msc_avatar_ia_gallery_v1") {
        delete localStorageCopy[key];
        galleryLocalStorageRemoved += 1;
        continue;
      }
      // Caches/diagnostics/états de session : inutiles pour reconstruire le compte
      // et très coûteux dans un snapshot R2 répété.
      if (
        key === "dc_avatar_cache_v1" ||
        key.startsWith("dc_avatar_cache_v1:") ||
        key.startsWith("dc_diag_") ||
        key.startsWith("dc_crash_") ||
        key.startsWith("dc_online_resume_") ||
        key.startsWith("dc_bot_avatar_v1:") ||
        key.startsWith("dc_profiles_safety_cache_v1:") ||
        key === "dc-profiles-cache-v1" ||
        key.startsWith("dc_boot_diag_")
      ) {
        delete localStorageCopy[key];
        transientLocalStorageRemoved += 1;
      }
    }
    next.localStorage = localStorageCopy;
  }

  // `competitions` est un alias de compatibilité de `tournaments` dans exportAll().
  // R2 n'a pas besoin de stocker deux fois les mêmes 2 tournois + leurs matchs.
  let duplicateCompetitionsRemoved = 0;
  if (next.tournaments && next.competitions) {
    try {
      if (JSON.stringify(next.tournaments) === JSON.stringify(next.competitions)) {
        delete next.competitions;
        duplicateCompetitionsRemoved = 1;
      }
    } catch {}
  }

  next.r2MediaStrategy = {
    _v: 2,
    mode: "dedicated-r2-media-objects",
    embeddedMediaRemoved,
    embeddedMediaVaultV2Removed,
    embeddedAvatarFallbacksRemoved,
    galleryLocalStorageRemoved,
    transientLocalStorageRemoved,
    duplicateCompetitionsRemoved,
    portableAccountDataVersion: Number(snapshot?.portableAccountData?._v || 0),
    preparedAt: new Date().toISOString(),
  };

  return {
    snapshot: next,
    audit: {
      embeddedMediaRemoved,
      embeddedMediaVaultV2Removed,
      embeddedAvatarFallbacksRemoved,
      galleryLocalStorageRemoved,
      transientLocalStorageRemoved,
      duplicateCompetitionsRemoved,
    },
  };
}

async function flushQueuedCloudR2AccountBackup(reason: string, allowForeground = false): Promise<void> {
  if (HISTORY_INCIDENT_LOCAL_ONLY) return;
  if (typeof window === "undefined") return;
  if (restoreInProgress()) return;

  // P0 FLUIDITÉ MOBILE : exportCloudSnapshot() parcourt le compte complet
  // (historique, profils, organisations, médias...). Un timer R2 ne doit jamais
  // lancer ce travail pendant Home/Games/Stats/navigation sur téléphone.
  if (!allowForeground && shouldDeferHeavyRuntimeWork()) {
    queuedReason = String(reason || queuedReason || "account-data-change");
    installDeferredRuntimeListeners();
    return;
  }
  if (!signedInUserId()) return;
  if (!cloudR2Selected()) return;
  // Un userId local ne suffit pas : sans JWT frais, aucune tentative R2.
  // Cela évite les boucles 401 quand une session Supabase a expiré.
  if (!canAttemptDirectR2FromStoredSession()) return;

  // Ne construit même pas le gros snapshot si R2 est verrouillé. Avant ce
  // garde, chaque événement dirty pouvait sérialiser plusieurs Mo puis finir
  // en premium_required / 413, ce qui donnait une impression de lenteur.
  const r2Usage = await getDirectR2Usage().catch(() => null);
  if (!isDirectR2PremiumWriteAllowed(r2Usage)) return;

  if (inFlight) {
    queuedAfterFlight = true;
    queuedReason = reason || queuedReason;
    return inFlight;
  }

  const elapsed = Date.now() - lastSuccessAt;
  if (lastSuccessAt > 0 && elapsed < MIN_INTERVAL_MS) {
    queueCloudR2AccountBackup(reason, Math.max(DEFAULT_DEBOUNCE_MS, MIN_INTERVAL_MS - elapsed));
    return;
  }

  inFlight = (async () => {
    try {
      // Les logos/couvertures de teams sont des objets R2 dédiés. Ils doivent
      // être réellement uploadés AVANT le snapshot principal : sinon un nouvel
      // appareil pouvait restaurer la team avant que son média existe dans R2.
      // On limite ce préflight aux teams pour ne pas rebloquer tout le backup.
      const storedTeams = loadStoredTeams();
      if (storedTeams.length) {
        await captureStoreUserMedia({ teams: storedTeams }, { mirrorR2: true });
      }

      const built = await buildCanonicalBackupArtifact();
      const fullSnapshot = built.snapshot;
      const summary = snapshotSummary(fullSnapshot);
      const portableVersion = Number(fullSnapshot?.portableAccountData?._v || 0);
      if (portableVersion < 2) throw new Error("Snapshot R2 incomplet : portableAccountData v2 absent.");

      // GARDE-FOU ANTI-DESTRUCTION R2 : un changement d'origine locale
      // (ex: localhost:5173 -> 5174) ou un rehydrate partiel peut produire un
      // store temporaire avec 0/1 profil alors que le cache sûr en connaît 58.
      // Une sauvegarde automatique ne doit jamais transformer cet état transitoire
      // en nouveau snapshot de référence.
      const safeProfiles = getCachedLocalProfilesForSafety()?.profiles || [];
      const safeProfileCount = Array.isArray(safeProfiles) ? safeProfiles.length : 0;
      if (summary.profiles <= 0 || (safeProfileCount > 0 && summary.profiles < safeProfileCount)) {
        throw new Error(
          `Sauvegarde R2 automatique bloquée : profils locaux incomplets (${summary.profiles}/${safeProfileCount || "?"}).`
        );
      }

      const snapshotJson = built.artifactJson;
      await uploadCloudVaultSnapshotJson({
        snapshotJson,
        title: `Sauvegarde compte automatique — ${new Date().toLocaleString("fr-FR")}`,
        sourceDestination: "cloud_r2",
        metadata: {
          summary,
          source: reason || "account-data-change",
          engine: "canonical-backup-artifact-v1",
          portableAccountDataVersion: portableVersion,
          artifactId: built.artifact.artifactId,
          payloadSha256: built.artifact.payloadSha256,
          payloadBytes: built.artifact.payloadBytes,
          packedBytes: built.artifact.packedBytes,
          snapshotBytes: new Blob([snapshotJson]).size,
          exportedAt: built.artifact.createdAt,
        },
      });
      lastSuccessAt = Date.now();
      try {
        sessionStorage.setItem("dc_cloud_account_backup_last_success_v2", JSON.stringify({
          at: new Date().toISOString(),
          reason,
          summary,
          portableAccountDataVersion: portableVersion,
          artifactId: built.artifact.artifactId,
          payloadSha256: built.artifact.payloadSha256,
          snapshotBytes: new Blob([snapshotJson]).size,
        }));
      } catch {}
    } catch (error: any) {
      try {
        sessionStorage.setItem("dc_cloud_account_backup_last_error_v2", JSON.stringify({
          at: new Date().toISOString(),
          reason,
          message: error?.message || String(error || "Sauvegarde R2 impossible"),
        }));
      } catch {}
      console.warn("[cloudAccountBackup] skipped", reason, error);
    } finally {
      inFlight = null;
      if (queuedAfterFlight) {
        queuedAfterFlight = false;
        const nextReason = queuedReason || "account-data-change-after-flight";
        queuedReason = "";
        queueCloudR2AccountBackup(nextReason, DEFAULT_DEBOUNCE_MS);
      }
    }
  })();

  return inFlight;
}

function installDeferredRuntimeListeners(): void {
  if (deferredRuntimeListenersInstalled || typeof window === "undefined") return;
  deferredRuntimeListenersInstalled = true;

  const flushWhenHidden = () => {
    if (!queuedReason || !isRuntimeHidden() || inFlight) return;
    if (timer != null) {
      window.clearTimeout(timer);
      timer = null;
    }
    const nextReason = queuedReason || "account-data-change";
    queuedReason = "";
    // Repasser par la file donne quelques secondes à l'app pour rester réellement
    // cachée. Si elle revient visible avant le timer, flushQueued... redéférera.
    queueCloudR2AccountBackup(nextReason, DEFAULT_DEBOUNCE_MS);
  };

  try { document.addEventListener("visibilitychange", flushWhenHidden, { passive: true }); } catch {}
  try { window.addEventListener("pagehide", flushWhenHidden, { passive: true }); } catch {}
}

export function queueCloudR2AccountBackup(reason = "account-data-change", delayMs = DEFAULT_DEBOUNCE_MS): void {
  if (HISTORY_INCIDENT_LOCAL_ONLY) return;
  if (typeof window === "undefined") return;
  if (restoreInProgress()) return;
  const normalizedReason = String(reason || "account-data-change");
  // Les rotations de tokens/session sont techniques et ne sont pas des données utilisateur.
  if (/auth|refresh[_:-]?token|supabase-auth|dc-supabase-auth/i.test(normalizedReason)) return;
  queuedReason = normalizedReason;

  if (timer != null) {
    window.clearTimeout(timer);
    timer = null;
  }

  if (shouldDeferHeavyRuntimeWork()) {
    // On ne perd pas la demande : seule la DERNIERE raison est conservée. Dès
    // que l'app passe en arrière-plan, un unique snapshot compte complet part.
    installDeferredRuntimeListeners();
    return;
  }

  timer = window.setTimeout(() => {
    timer = null;
    const nextReason = queuedReason || "account-data-change";
    queuedReason = "";
    void flushQueuedCloudR2AccountBackup(nextReason);
  }, Math.max(500, Number(delayMs) || DEFAULT_DEBOUNCE_MS));
}

export async function flushCloudR2AccountBackupNow(reason = "manual-account-flush"): Promise<void> {
  if (timer != null && typeof window !== "undefined") {
    window.clearTimeout(timer);
    timer = null;
  }
  queuedReason = "";
  await flushQueuedCloudR2AccountBackup(reason, true);
}
