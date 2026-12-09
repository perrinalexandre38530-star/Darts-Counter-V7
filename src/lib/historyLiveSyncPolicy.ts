// P8 bis: a live checkpoint is a whole game snapshot, never a finished match.
export const LIVE_HISTORY_DOCUMENT = "history_resume_p8b";
export const LIVE_HISTORY_EVENT = "mss:history-live-checkpoint";
export const LIVE_MAX_BYTES = 640 * 1024;
export function stableLiveJSON(value: any): string {
  const clean = (v: any): any => {
    if (typeof v === "string") {
      if (/^\s*data:image\//i.test(v)) return null;
      return v.replace(/\u0000|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g,"\uFFFD");
    }
    if (Array.isArray(v)) return v.map(clean);
    if (v && typeof v === "object") return Object.fromEntries(Object.keys(v).sort().filter(k => v[k] !== undefined && !["__proto__", "constructor", "prototype"].includes(k) && !/(^|_)(password|passwd|secret|access_token|refresh_token|authorization|pkce|code_verifier)($|_)/i.test(k)).map(k => [k, clean(v[k])]));
    return v;
  };
  return JSON.stringify(clean(value));
}
export function liveRecord(row: any, critical?: any): any | null {
  if (!row || row.status !== "in_progress" || row.deleted || row.winnerId || row.finishedAt || row.summary?.finished || row.summary?.result?.finished || row.resume?.state?.finished || row.conflictOf) return null;
  const id = String(row.id || ""), kind = String(row.kind || "");
  if (!id || id.length > 180 || !["x01", "killer", "killer_progressive", "gros_6"].includes(kind)) return null;
  const resume = row.resume;
  if (!resume || typeof resume !== "object") return null;
  const record: any = { ...row, id, matchId: id, resume: { ...resume } };
  for (const k of ["payload", "payloadCompressed", "canonicalHistory", "schemaVersion", "__mssLiveImportedAt", "decoded", "compact", "compactBytes"]) delete record[k];
  if (kind === "x01") {
    const useCritical = critical?.matchId === id && Number(critical.updatedAt) >= Number(row.updatedAt) && Number(critical.updatedAt) > Number(row.__mssLiveImportedAt || 0) && Array.isArray(critical.darts) && critical.config;
    const darts = useCritical ? critical.darts : resume.livePayload?.darts;
    const config = useCritical ? critical.config : resume.config || resume.livePayload?.config;
    // Never use the bounded resume.darts tail as a complete log.
    if (!Array.isArray(darts) || !config || (!useCritical && Number(resume.totalDarts || 0) > darts.length)) return null;
    record.updatedAt = useCritical ? Number(critical.updatedAt) : Number(row.updatedAt);
    record.resume = { ...resume, config, darts, totalDarts: darts.length, livePayload: { ...resume.livePayload, config, darts } };
    record.summary = { ...record.summary, darts: darts.length };
  } else if (!resume.config || !resume.state || typeof resume.state !== "object") return null;
  if (!Number.isFinite(Number(record.updatedAt)) || Number(record.updatedAt) <= 0) return null;
  return JSON.parse(stableLiveJSON(record));
}
export function liveDecision(local: string|null, remote: string|null, ack: string|null, localDigest: string, remoteDigest: string): "none"|"push"|"pull"|"conflict" {
  if (local === remote) return "none";
  if (local === null) return "pull";
  if (remote === null) return ack ? "conflict" : "push";
  if (ack && localDigest === ack) return "pull";
  if (ack && remoteDigest === ack) return "push";
  return "conflict";
}
