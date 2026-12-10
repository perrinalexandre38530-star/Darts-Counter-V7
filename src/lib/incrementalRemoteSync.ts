import { HISTORY_INCIDENT_LOCAL_ONLY } from "./historyIncidentMode";
import { apiGet, apiPost } from './apiClient';
import { downloadCloudObject, listCloudObjects, uploadCloudObject } from './cloudStorageApi';
import { loadStoragePrefs } from './storagePlans';
import { initOfflineFirstRuntime, shouldAttemptRemoteWork } from './offlineFirstRuntime';
import {
  captureIncrementalJournalScope,
  incrementalTransportSubjects,
  isIncrementalJournalScopeCurrent,
  listIncrementalChanges,
  markIncrementalProviderSynced,
  listUnsyncedIncrementalChanges,
  type IncrementalChange,
  type IncrementalJournalScope,
} from './incrementalBackupJournal';

const R2_OBJECT_TYPE = 'incremental_journal_v1';
const R2_OBJECT_KEY = 'backups/incremental_v1/latest.json';
const REMOTE_DEBOUNCE_MS = 1400;

let started = false;
let timer: number | null = null;
let inFlight: Promise<IncrementalSyncResult> | null = null;
let rerun = false;

type RequestGuard = { assertRequestCurrent: (headers?: Headers) => void };
const personalCloudIncrementalSupport = new Map<string, boolean>();

export function incrementalRequestGuard(scope: IncrementalJournalScope): RequestGuard {
  return {
    assertRequestCurrent(headers) {
      const subjects = incrementalTransportSubjects(scope);
      if (!subjects.length) throw new Error('Compte de synchronisation inactif');
      if (!headers) return;
      const token = (headers.get('Authorization') || '').match(/^Bearer (\S+)$/i)?.[1];
      let subject: string | null = null;
      try {
        const payload = token?.split('.')[1];
        if (payload) {
          const bytes = Uint8Array.from(atob(payload.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
          subject = JSON.parse(new TextDecoder().decode(bytes))?.sub ?? null;
        }
      } catch {}
      // The server still validates the signature. This guard checks that a refreshed or fallback bearer addresses the captured account.
      if (!subject || !subjects.includes(subject)) throw new Error('Session incompatible avec le compte de synchronisation');
    },
  };
}

function nasIncrementalKnownSupported(scope: IncrementalJournalScope, forceProbe = false): boolean {
  if (forceProbe) return true;
  // Un ancien build stockait simplement "1" et bloquait ensuite le probe à vie.
  // WAVE post-test : ce marqueur legacy est considéré comme périmé. Les nouveaux
  // 404 mémorisent un timestamp et sont retestés après 6 h (ou immédiatement
  // depuis le bouton Sauvegarder qui passe forceProbe=true).
  try {
    const raw = String(localStorage.getItem(nasCapabilityKey(scope)) || '').trim();
    if (!raw || raw === '1') return true;
    const failedAt = Number(raw || 0);
    return !Number.isFinite(failedAt) || failedAt <= 0 || (Date.now() - failedAt) >= 6 * 60 * 60 * 1000;
  } catch {
    return true;
  }
}


function nasCapabilityKey(scope: IncrementalJournalScope): string {
  return `dc_incremental_nas_unsupported_v1:${scope.ownerUserId}`;
}

async function personalCloudSupportsIncremental(
  provider: 'google_drive' | 'onedrive' | 'dropbox',
  scope: IncrementalJournalScope,
  guard: RequestGuard,
): Promise<boolean> {
  const key = `${scope.transportGeneration}:${provider}`;
  if (personalCloudIncrementalSupport.get(key) === true) return true;
  if (!shouldAttemptRemoteWork()) return false;
  const status = await apiGet(`/account/personal-cloud/${provider}/status`, guard).catch(() => null);
  if (!incrementalTransportSubjects(scope).length) return false;
  const supported = status?.capabilities?.incremental === true || status?.incrementalSupported === true;
  if (supported) personalCloudIncrementalSupport.set(key, true);
  return supported;
}

function selectedProvider(): string {
  try { return String(loadStoragePrefs().selectedDestination || 'app_local'); } catch { return 'app_local'; }
}

function isRemoteProvider(provider: string): boolean {
  return ['founder_nas', 'cloud_r2', 'google_drive', 'onedrive', 'dropbox'].includes(provider);
}

async function uploadBundle(
  provider: string,
  changes: IncrementalChange[],
  scope: IncrementalJournalScope,
  guard: RequestGuard,
  opts: { forceProbe?: boolean },
): Promise<boolean> {
  if (!changes.length) return true;
  // OFFLINE-FIRST: never spend time probing NAS/Drive/R2 while Android/browser
  // explicitly reports no connectivity. The local IndexedDB journal is the queue
  // and remains untouched until an online event schedules a new flush.
  if (!shouldAttemptRemoteWork()) return false;
  guard.assertRequestCurrent();
  const bundle = {
    version: 1,
    kind: 'multisports_incremental_bundle',
    ownerUserId: scope.ownerUserId,
    provider,
    updatedAt: new Date().toISOString(),
    changes,
  };

  if (provider === 'founder_nas') {
    // Un NAS ancien répond 404 sur cette route. Ne plus générer une erreur réseau
    // visible à chaque chargement : le mode incrémental NAS n'est activé que
    // lorsqu'une version compatible l'a explicitement validé une première fois.
    if (!nasIncrementalKnownSupported(scope, !!opts.forceProbe)) return false;
    try {
      const response = await apiPost('/account/incremental-changes', { changes }, { timeoutMs: 15_000, ...guard });
      guard.assertRequestCurrent();
      if (response?.ok === false) return false;
      try {
        localStorage.removeItem(nasCapabilityKey(scope));
      } catch {}
      return true;
    } catch (error: any) {
      const msg = String(error?.message || error || '');
      const status = Number(error?.status || error?.statusCode || 0);
      if (status === 404 || /404|not found|cannot post \/account\/incremental-changes/i.test(msg)) {
        try { localStorage.setItem(nasCapabilityKey(scope), String(Date.now())); } catch {}
        return false;
      }
      throw error;
    }
  }

  if (provider === 'cloud_r2') {
    const response = await uploadCloudObject({
      objectType: R2_OBJECT_TYPE,
      sport: 'system',
      title: 'Journal incrémental MULTISPORTS',
      objectKey: R2_OBJECT_KEY,
      mimeType: 'application/json',
      content: JSON.stringify(bundle),
      gzip: true,
      metadata: { backupKind: 'incremental_journal', updatedAt: bundle.updatedAt },
    }, guard);
    return response.ok === true;
  }

  if (provider === 'google_drive' || provider === 'onedrive' || provider === 'dropbox') {
    if (!(await personalCloudSupportsIncremental(provider, scope, guard))) return false;
    const response = await apiPost(`/account/personal-cloud/${provider}/incremental`, { changes }, { timeoutMs: 30_000, manual: true, ...guard });
    return response?.ok === true;
  }
  return false;
}

export type IncrementalSyncResult = {
  provider: string;
  attempted: number;
  synced: number;
  supported: boolean;
  error?: string | null;
};


export async function flushIncrementalRemoteSyncForProvider(
  provider: string,
  opts: { forceProbe?: boolean } = {},
): Promise<IncrementalSyncResult> {
  const scope = captureIncrementalJournalScope();
  const normalized = String(provider || '').trim();
  const result: IncrementalSyncResult = { provider: normalized, attempted: 0, synced: 0, supported: true };
  if (HISTORY_INCIDENT_LOCAL_ONLY) return { ...result, supported: false, error: "Synchronisation suspendue : protection des données locales." };
  if (!isRemoteProvider(normalized) || !incrementalTransportSubjects(scope).length) return result;
  const guard = incrementalRequestGuard(scope);
  try {
    const changes = await listUnsyncedIncrementalChanges(normalized, scope);
    result.attempted = changes.length;
    if (!changes.length || !shouldAttemptRemoteWork() || !isIncrementalJournalScopeCurrent(scope)) return result;
    const uploaded = await uploadBundle(normalized, changes, scope, guard, opts);
    result.supported = uploaded;
    if (uploaded && await markIncrementalProviderSynced(normalized, changes, scope)) result.synced = changes.length;
  } catch (error: any) {
    result.error = error?.message || String(error);
  }
  return result;
}

export async function flushIncrementalRemoteSync(): Promise<IncrementalSyncResult> {
  if (inFlight) {
    rerun = true;
    await inFlight;
    return { provider: selectedProvider(), attempted: 0, synced: 0, supported: true };
  }
  const provider = selectedProvider();
  const scope = captureIncrementalJournalScope();
  inFlight = flushIncrementalRemoteSyncForProvider(provider).then((result) => {
    if (result.error && isIncrementalJournalScopeCurrent(scope)) {
      try {
        localStorage.setItem('dc_incremental_remote_last_error_v1', JSON.stringify({
          at: new Date().toISOString(), provider, message: result.error,
        }));
      } catch {}
    }
    return result;
  }).finally(() => {
    inFlight = null;
    if (rerun) {
      rerun = false;
      scheduleIncrementalRemoteSync();
    }
  });
  return inFlight;
}

export function scheduleIncrementalRemoteSync(): void {
  if (HISTORY_INCIDENT_LOCAL_ONLY) return;
  if (typeof window === 'undefined' || !shouldAttemptRemoteWork()) return;
  if (timer != null) window.clearTimeout(timer);
  timer = window.setTimeout(() => {
    timer = null;
    void flushIncrementalRemoteSync();
  }, REMOTE_DEBOUNCE_MS);
}

export function initIncrementalRemoteSync(): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  initOfflineFirstRuntime();
  // OFFLINE-FIRST W8: compatibility shim only. Wave 6 introduced the single
  // global orchestrator; installing another online/visibility listener here
  // would recreate parallel sync loops. Ask the orchestrator for one pass.
  if (shouldAttemptRemoteWork()) {
    try {
      window.dispatchEvent(new CustomEvent('msc:sync-request', {
        detail: { reason: 'legacy-incremental-init', delayMs: 1200 },
      }));
    } catch {}
  }
}

export async function fetchRemoteIncrementalChanges(provider = selectedProvider()): Promise<IncrementalChange[]> {
  const scope = captureIncrementalJournalScope();
  if (!shouldAttemptRemoteWork() || !incrementalTransportSubjects(scope).length) return [];
  const guard = incrementalRequestGuard(scope);
  let changes: unknown;
  if (provider === 'founder_nas') {
    if (!nasIncrementalKnownSupported(scope)) return [];
    const res = await apiGet('/account/incremental-changes?limit=200', { timeoutMs: 15_000, ...guard }).catch((error: any) => {
      const msg = String(error?.message || error || '');
      const status = Number(error?.status || error?.statusCode || 0);
      if (status === 404 || /404|not found|cannot get \/account\/incremental-changes/i.test(msg)) {
        try { localStorage.setItem(nasCapabilityKey(scope), String(Date.now())); } catch {}
      }
      return null;
    });
    changes = res?.changes;
  } else if (provider === 'cloud_r2') {
    const rows = await listCloudObjects({ objectType: R2_OBJECT_TYPE, sport: 'system', limit: 5 }, guard).catch(() => []);
    if (!isIncrementalJournalScopeCurrent(scope)) return [];
    const latest = [...rows].sort((a, b) => Date.parse(String(b.updated_at)) - Date.parse(String(a.updated_at)))[0];
    if (!latest?.id) return [];
    const downloaded = await downloadCloudObject(String(latest.id), guard).catch(() => null);
    const content = downloaded?.content ?? (downloaded?.text ? JSON.parse(downloaded.text) : null);
    if (content?.ownerUserId === scope.ownerUserId) changes = content.changes;
  } else if (provider === 'google_drive' || provider === 'onedrive' || provider === 'dropbox') {
    if (!(await personalCloudSupportsIncremental(provider, scope, guard))) return [];
    const res = await apiGet(`/account/personal-cloud/${provider}/incremental`, { timeoutMs: 30_000, manual: true, ...guard }).catch(() => null);
    changes = res?.changes;
  }
  return incrementalTransportSubjects(scope).length && Array.isArray(changes) ? changes : [];
}

export async function exportIncrementalRemoteBundle(): Promise<{ version: 1; changes: IncrementalChange[] }> {
  return { version: 1, changes: await listIncrementalChanges() };
}
