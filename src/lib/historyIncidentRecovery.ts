import { prepareIncidentHistoryRows, type HistoryDumpV1 } from "./historyCloud";
import { decodeStoredHistoryPayload, encodeStoredHistoryPayload } from "./historyPayloadCodec";
import { isNonPlayedCompetitionHistory } from "./tournaments/competitionHistoryPolicy";
import { getCanonicalAccountScopeId } from "./canonicalAccountScope";

const idOf = (row: any) => String(row?.id || row?.matchId || "").trim();
const finished = (row: any) => ["finished", "done", "ended", "complete", "completed", "match_end"].includes(String(row?.status || row?.summary?.status || "").toLowerCase()) || row?.summary?.finished === true || !!row?.winnerId || !!row?.finishedAt;
const ts = (v: any) => Number(v) || Date.parse(String(v || "")) || 0;

/** A recovery plan is limited to exact IDs from the selected, validated archive.
 * It never creates a match from a Stats index or a summary. */
function makeRecoveryPlan(dump: HistoryDumpV1) {
  const missing = new Set(prepareIncidentHistoryRows(dump, { fullDetailOnly: true }).unreadableHistoryIds);
  const originals = new Map<string, [string, any]>();
  const aliasOwners = new Map<string, Set<string>>();
  for (const [key, row] of Object.entries(dump.rows || {})) {
    const id = idOf(row) || key;
    if (missing.has(id)) originals.set(id, [key, row]);
    for (const alias of new Set([id, String(row?.matchId || id)])) {
      const owners = aliasOwners.get(alias) || new Set<string>();
      owners.add(id); aliasOwners.set(alias, owners);
    }
  }
  const candidates = new Map<string, any>();
  const targetFor = (alias: string) => {
    const owners = aliasOwners.get(alias);
    if (!owners || owners.size !== 1) return "";
    const id = [...owners][0];
    if (!id) return "";
    return originals.has(id) ? id : "";
  };
  function offer(copy: any): boolean {
    const copyId = String(copy?.matchId || copy?.id || "").trim();
    const id = targetFor(copyId);
    const original = originals.get(id)?.[1];
    if (!original || copy?.deleted || isNonPlayedCompetitionHistory(copy)) return false;
    const header = copy.header && typeof copy.header === "object" ? copy.header : copy;
    if (finished(original) && !finished({ ...header, ...copy })) return false;
    // A legacy storage ID and the match ID may differ. Only accept aliases
    // explicitly present in this archive row, never player/account IDs.
    const exactIds = new Set([id, String(original.matchId || id)]);
    if (!exactIds.has(copyId)) return false;
    if (copy.header?.matchId && !exactIds.has(String(copy.header.matchId))) return false;
    if (copy.header?.id && !exactIds.has(String(copy.header.id))) return false;
    if (!copy.header && !exactIds.has(idOf(copy))) return false;
    const revision = ts(copy.updatedAt || header.updatedAt);
    const prev = candidates.get(id);
    if (prev && ts(prev.updatedAt) >= revision) return false;
    // Never graft old scores onto a newer archived header. Recover the actual revision only
    // when it is at least as recent as the selected original (or the original has no date).
    if (ts(original.updatedAt) && (!revision || revision < ts(original.updatedAt))) return false;
    const payload = decodeStoredHistoryPayload(copy?.payloadCompressed);
    if (!payload || payload.historyArchiveDetail || copy.historyArchiveDetail || header.historyArchiveDetail || isNonPlayedCompetitionHistory({ ...copy, id, payload })) return false;
    const next = { ...original, ...header, id, matchId: String(original.matchId || id),
      status: copy.status || header.status || original.status,
      updatedAt: copy.updatedAt || header.updatedAt || original.updatedAt,
      players: copy.players?.length ? copy.players : header.players || original.players,
      summary: copy.summary || header.summary || original.summary,
      game: copy.game || header.game || original.game,
      winnerId: copy.winnerId ?? header.winnerId ?? original.winnerId,
      payloadCompressed: encodeStoredHistoryPayload(payload) };
    delete next.payload;
    delete next.historyArchiveDetail;
    candidates.set(id, next);
    return true;
  }
  return {
    offer,
    targetFor,
    remaining: () => new Set([...originals.keys()].filter(id => !candidates.has(id))),
    result: () => {
      const rows = { ...dump.rows };
      for (const [id, row] of candidates) rows[originals.get(id)![0]] = row;
      return { dump: { ...dump, rows }, recoveredIds: [...candidates.keys()] };
    },
  };
}

export function recoverIncidentHistoryDump(dump: HistoryDumpV1, copies: any[]) {
  const plan = makeRecoveryPlan(dump);
  for (const copy of copies) plan.offer(copy);
  return plan.result();
}

/** Manual restore only. Read local revision vault; for an explicitly selected
 * NAS archive, consult authenticated per-match GET endpoints. Never publish. */
export async function recoverIncidentHistoryCopies(dump: HistoryDumpV1, options?: { nas?: boolean; progress?: (done: number, total: number) => void }) {
  const owner = getCanonicalAccountScopeId();
  const checkOwner = () => { if (getCanonicalAccountScopeId() !== owner) throw new Error("Compte modifié pendant la recherche des parties."); };
  const plan = makeRecoveryPlan(dump);
  if (!plan.remaining().size) return plan.result();
  const v4 = await import("./historyV4");
  const active = await v4.listCanonicalHistoryV4({includeCompressed: true, includeDeleted: false});
  checkOwner();
  for (const row of active) plan.offer(row);
  const history = await import("./history");
  const aliasCopies = await history.listVerifiedAliasHistoryRecoveryCopies();
  checkOwner();
  for (const row of aliasCopies) plan.offer(row);
  const vault = await import("./matchAutoBackup");
  const local = await vault.listLocalMatchBackups();
  checkOwner();
  for (const copy of local) plan.offer(copy);
  const restorable = prepareIncidentHistoryRows(plan.result().dump).rows;
  const remaining = new Set([...plan.remaining()].filter(id => !restorable[id]));
  if (options?.nas && owner && remaining.size) {
    let listed: any[] = [];
    try { listed = await vault.listNasMatchBackups(); } catch (error) { console.warn("[history] NAS individual recovery inventory unavailable", error); }
    checkOwner();
    const groups = new Map<string, any[]>();
    for (const item of listed) {
      const id = plan.targetFor(String(item?.matchId || ""));
      if (!remaining.has(id)) continue;
      const group = groups.get(id) || [];
      group.push(item); groups.set(id, group);
    }
    let done = 0;
    const entries = [...groups.entries()];
    // Bounded parallelism: no bulk download of all NAS archives.
    for (let i = 0; i < entries.length; i += 2) {
      await Promise.all(entries.slice(i,i+2).map(async ([id, group]) => {
        for (const item of group.sort((a,b) => ts(b.updatedAt)-ts(a.updatedAt)).slice(0,3)) {
          checkOwner();
          try {
            const full = await vault.pullNasMatchBackup(item.id);
            checkOwner();
            if (full && plan.targetFor(String(full.matchId || "")) === id && plan.offer(full)) return;
          } catch (error) { checkOwner(); console.warn("[history] NAS individual revision unavailable", id, error); }
        }
      }));
      checkOwner();
      done += Math.min(2, entries.length-i); options.progress?.(done,entries.length);
    }
  }
  checkOwner();
  return plan.result();
}
