import { supabase, isSupabaseRestCircuitOpen } from '../supabaseClient';
import { getAccountScopeId } from '../accountScope';
import { shouldAttemptRemoteWork } from '../offlineFirstRuntime';
import { applyCompetitionSyncDocument, readCompetitionSyncSnapshot, COMPETITION_SYNC_DIRTY_EVENT } from './storeLocal';
import { competitionDigest, mergeCompetitionDocuments, normalizeCompetitionDocument, stableCompetitionJson, type CompetitionDocument } from './competitionSyncMerge';

import { buildCompetitionDelta, competitionRetryDelay } from './competitionSyncDelta';

const TABLE = 'mss_competition_sync_v1';
export const COMPETITION_SYNC_STATUS_EVENT = 'msc:competition-sync-status';
export const COMPETITION_SYNC_FORCE_EVENT = 'msc:competition-sync-force';
export type CompetitionSyncStatus = { state: 'idle'|'syncing'|'synced'|'offline'|'limited'|'error'; message: string; userId?: string; unclaimed?: number; at?: number };
let status: CompetitionSyncStatus = { state:'idle', message:'En attente du compte connecté' };
export const getCompetitionSyncStatus = () => status.userId && status.userId !== getAccountScopeId() ? { state:'idle', message:'En attente du compte connecté' } as CompetitionSyncStatus : status;
function report(next: CompetitionSyncStatus) {
  status = next;
  window.dispatchEvent(new CustomEvent(COMPETITION_SYNC_STATUS_EVENT, { detail: next }));
}
type ManifestRow = { competition_id: string; revision: number; digest: string };
export function startCompetitionAccountSync(userId: string, getProfiles: () => any[]): () => void {
  let stopped = false, running = false, pending = false, timer: number | undefined, channel: any;
  let unclaimed = 0, cooldown = 0, failures = 0;
  let realtimeReady = false, deltaMigrationMissing = false;
  // Scoped to this authenticated session; never persisted or shared with another account.
  const baseCache = new Map<string,{ revision: number; digest: string; document: CompetitionDocument }>();
  const active = () => !stopped && getAccountScopeId() === userId;
  const online = () => shouldAttemptRemoteWork() && navigator.onLine !== false;
  const update = (state: CompetitionSyncStatus['state'], message: string) => {
    if (active()) report({state, message, userId, unclaimed, at: Date.now()});
  };
  const schedule = (delay = 650) => {
    if (!active()) return;
    if (running) { pending = true; return; }
    if (timer !== undefined) window.clearTimeout(timer);
    timer = window.setTimeout(() => { timer = undefined; void run(); }, Math.max(delay, cooldown - Date.now()));
  };
  const ensureChannel = () => {
    if (!active() || channel || !online()) return;
    channel = supabase.channel(`competition-sync:${userId}:${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event:'*', schema:'public', table: TABLE, filter:`owner_user_id=eq.${userId}` }, () => schedule(350))
      .subscribe((state: string) => { realtimeReady = state === 'SUBSCRIBED'; if (realtimeReady) schedule(350); });
  };
  async function run() {
    if (!active() || running) return;
    if (Date.now() < cooldown) { schedule(cooldown-Date.now()); return; }
    if (!online()) { update('offline','Hors connexion — données conservées sur cet appareil'); return; }
    if (isSupabaseRestCircuitOpen()) { update('error','Service cloud temporairement indisponible'); cooldown = Date.now()+60000; schedule(60000); return; }
    // Do not export a partially restored database.
    if (sessionStorage.getItem('dc_cloud_restore_in_progress_v2') === '1') { schedule(3000); return; }
    running = true; pending = false;
    update('syncing','Synchronisation des compétitions…');
    try {
      const session = await supabase.auth.getSession();
      if (!active()) return;
      if (session.error || session.data.session?.user.id !== userId) throw new Error('Session authentifiée non disponible');
      ensureChannel();
      const profileIds = new Set((getProfiles() || []).map(p => String(p?.id || '')).filter(Boolean));
      const local = await readCompetitionSyncSnapshot(userId, profileIds);
      unclaimed = local.unclaimed;
      // A bounded manifest: payloads are fetched only on content differences.
      const result = await supabase.from(TABLE).select('competition_id,revision,digest').eq('owner_user_id',userId).order('competition_id').limit(251);
      if (result.error) throw result.error;
      if (!active()) return;
      const remote = new Map<string,ManifestRow>((result.data || []).map((r:any) => [String(r.competition_id),r]));
      if (remote.size > 250) throw new Error('MSS_SYNC_QUOTA_LIMIT');
      for (const id of baseCache.keys()) if (!remote.has(id)) baseCache.delete(id);
      let limited = 0, blocked = 0, quotaReached = false;
      for (const id of new Set([...local.documents.keys(), ...remote.keys()])) {
        if (!active()) return;
        if (local.blocked.has(id)) { if (remote.has(id)) blocked++; continue; }
        const localDoc = local.documents.get(id);
        const row = remote.get(id);
        const localHash = localDoc ? await competitionDigest(localDoc) : '';
        if (localDoc && row?.digest === localHash) {
          baseCache.set(id,{revision:Number(row.revision),digest:localHash,document:normalizeCompetitionDocument(localDoc)});
          if (local.needsClaim.has(id) && !(await applyCompetitionSyncDocument(userId,id,normalizeCompetitionDocument(localDoc),local.generation))) { pending=true; break; }
          continue;
        }
        let serverDoc: CompetitionDocument | undefined;
        let revision = 0;
        let remoteHash = '';
        if (row) {
          const cached = baseCache.get(id);
          if (cached && cached.revision === Number(row.revision) && cached.digest === row.digest) {
            revision = cached.revision; remoteHash = cached.digest; serverDoc = cached.document;
          } else {
            const res = await supabase.from(TABLE).select('revision,digest,payload').eq('owner_user_id',userId).eq('competition_id',id).single();
            if (res.error) throw res.error;
            revision = Number(res.data.revision);
            remoteHash = String(res.data.digest);
            serverDoc = normalizeCompetitionDocument(res.data.payload as CompetitionDocument);
            if (await competitionDigest(serverDoc) !== remoteHash || (!serverDoc.deletedAt && (serverDoc.tournament?.id !== id || serverDoc.tournament?.ownerOnlineUserId !== userId))) throw new Error('Document distant invalide');
            if (!active()) return;
            baseCache.set(id,{revision,digest:remoteHash,document:serverDoc});
          }
        }
        if (!active()) return;
        if (!localDoc && !serverDoc) continue;
        const merged = localDoc && serverDoc ? mergeCompetitionDocuments(localDoc,serverDoc) : normalizeCompetitionDocument((localDoc || serverDoc)!);
        const digest = await competitionDigest(merged);
        if (digest !== remoteHash) {
          // After a quota rejection, defer other growing writes; downloads and
          // shrinking writes (including deletions) may still proceed.
          if (quotaReached && (!serverDoc || new TextEncoder().encode(stableCompetitionJson(merged)).length >= new TextEncoder().encode(stableCompetitionJson(serverDoc)).length)) { limited++; continue; }
          if (new TextEncoder().encode(stableCompetitionJson(merged)).length > 1048576) { limited++; continue; }
          if (!active()) return;
          const delta = serverDoc && buildCompetitionDelta(serverDoc,merged);
          const args = {p_owner:userId,p_id:id,p_expected_revision:revision,p_digest:digest};
          // If P2 SQL is not installed yet, an explicit missing-function response
          // safely falls back to P1. Never retry a failed/ambiguous write as full.
          let write = delta ? await supabase.rpc('mss_competition_sync_delta_v2', {...args,p_delta:delta})
            : await supabase.rpc('mss_competition_sync_write_v1', {...args,p_payload:merged});
          if (delta && !write.error) deltaMigrationMissing = false;
          if (delta && /^(PGRST202|42883)$/.test(String(write.error?.code || ''))) {
            deltaMigrationMissing = true;
            if (!active()) return;
            write = await supabase.rpc('mss_competition_sync_write_v1', {...args,p_payload:merged});
          }
          if (write.error) {
            const msg = String(write.error.message || '');
            if (/MSS_SYNC_(DOCUMENT|QUOTA)_LIMIT/.test(msg)) { if (/MSS_SYNC_QUOTA_LIMIT/.test(msg)) quotaReached = true; limited++; continue; }
            if (/MSS_SYNC_(REVISION_CONFLICT|DELETED)/.test(msg)) { pending = true; continue; }
            throw write.error;
          }
          if (Number(write.data) <= 0 || !Number.isFinite(Number(write.data))) throw new Error("Écriture cloud non confirmée");
          baseCache.set(id,{revision:Number(write.data),digest,document:merged});
        }
        if (!active()) return;
        if (!localDoc || localHash !== digest || !row) {
          // Preserve the local version when a server value wins; no silently lost scores.
          const changed = await applyCompetitionSyncDocument(userId,id,merged,local.generation,localDoc && localHash!==digest ? localDoc : undefined);
          if (!changed) { pending = true; break; }
        }
      }
      failures = 0;
      cooldown = limited ? Date.now()+300000 : pending ? Date.now()+1000 : 0;
      if (limited) update('limited',`${limited} compétition(s) en attente : plafond de stockage atteint. Données locales conservées.`);
      else if (pending) update('syncing','Modifications concurrentes — nouvelle passe nécessaire');
      else if (blocked || unclaimed) update('limited',`${unclaimed} compétition(s) ancienne(s) à rattacher au compte${blocked ? ` · ${blocked} collision(s) locale(s)` : ''}`);
      else update('synced',deltaMigrationMissing ? 'Compétitions privées à jour (P1 — migration SQL P2 à installer pour les transferts différentiels)' : 'Compétitions privées à jour');
    } catch (error:any) {
      if (!active()) return;
      const msg = String(error?.message || error || 'Erreur réseau');
      failures++;
      cooldown = Date.now() + competitionRetryDelay(`${msg} ${error?.code || ''} ${error?.status || ''}`,failures);
      update('error', /does not exist|schema cache|PGRST205|PGRST202|42P01/i.test(msg + " " + String(error?.code || "")) ? 'Migration SQL de synchronisation à installer' : `Synchronisation en attente : ${msg}`);
      pending = true;
    } finally { running = false; if (pending && active()) schedule(650); }
  }
  const onDirty = () => schedule();
  const onOnline = () => { ensureChannel(); schedule(350); };
  const onOffline = () => update('offline','Hors connexion — données conservées sur cet appareil');
  const onFocus = () => { if (document.visibilityState === 'visible') schedule(350); };
  const onForce = () => schedule(0); // Manual requests do not bypass rate-limit cooldown.
  window.addEventListener(COMPETITION_SYNC_DIRTY_EVENT,onDirty);
  window.addEventListener(COMPETITION_SYNC_FORCE_EVENT,onForce);
  window.addEventListener('online',onOnline);
  window.addEventListener('offline',onOffline);
  window.addEventListener('focus',onFocus);
  document.addEventListener('visibilitychange',onFocus);
  let lastHeartbeat = Date.now();
  const heartbeat = window.setInterval(() => {
    if (document.visibilityState !== 'visible') return;
    ensureChannel();
    const interval = realtimeReady ? 240000 : 90000;
    if (Date.now()-lastHeartbeat >= interval) { lastHeartbeat=Date.now(); schedule(0); }
  },30000);
  schedule(900);
  return () => {
    stopped = true;
    baseCache.clear();
    if (timer !== undefined) window.clearTimeout(timer);
    window.clearInterval(heartbeat);
    window.removeEventListener(COMPETITION_SYNC_DIRTY_EVENT,onDirty);
    window.removeEventListener(COMPETITION_SYNC_FORCE_EVENT,onForce);
    window.removeEventListener('online',onOnline);
    window.removeEventListener('offline',onOffline);
    window.removeEventListener('focus',onFocus);
    document.removeEventListener('visibilitychange',onFocus);
    if (channel) void supabase.removeChannel(channel);
    if (status.userId === userId) report({state:'idle',message:'En attente du compte connecté'});
  };
}
