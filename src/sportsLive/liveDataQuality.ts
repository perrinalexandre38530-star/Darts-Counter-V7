/** Shared transport/UI quality gate. Editorial content is never a match. */
export function cleanLiveText(value: unknown): string {
  let text = String(value ?? "");
  for (let i = 0; i < 2; i++) {
    text = text.replace(/&(?:amp|lt|gt|quot|apos|nbsp|#39|#160);/gi, entity =>
      ({amp:"&",lt:"<",gt:">",quot:'"',apos:"'",nbsp:" ","#39":"'","#160":" "} as Record<string,string>)[entity.slice(1,-1).toLowerCase()] ?? entity);
  }
  return text.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi," ")
    .replace(/<[^>]*>/g," ").replace(/\s+/g," ").trim();
}

export function isEditorialRecord(row: {id?: string | null; sourceUrl?: string | null}): boolean {
  return /^(?:intel-(?:event|result)-|pdc-result-)/i.test(String(row.id ?? "")) ||
    /^https?:\/\/(?:news\.google\.com|www\.bing\.com\/news)(?:[/:?]|$)/i.test(String(row.sourceUrl ?? ""));
}
export function knownScore(value: unknown): boolean {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}
export function hasCompleteResult(row: {winner?: {score?: unknown}; loser?: {score?: unknown}; sourceName?: string|null}): boolean {
  const a=row.winner?.score,b=row.loser?.score;
  if(!knownScore(a)||!knownScore(b))return false;
  // Old TT snapshots could assign the wrong winner when the API returned side "b".
  if(row.sourceName?.trim().toLowerCase()==="table tennis api")return Number.isInteger(a)&&Number.isInteger(b)&&Number(a)>Number(b);
  return true;
}
export function freshLive(row: {id?: string; sourceUrl?: string|null; liveAsOf?: string|null}, now = Date.now()): boolean {
  if (isEditorialRecord(row)) return false;
  const time = Date.parse(row.liveAsOf || "");
  return Number.isFinite(time) && time <= now + 60000 && now - time <= 10 * 60000;
}
export function cleanNews<T extends {title:string; summary?:string|null; kind:string; resultLabel?:string|null}>(row:T):T {
  return {...row, title:cleanLiveText(row.title), summary:cleanLiveText(row.summary) || null, kind:"news", resultLabel:null};
}
export function cleanEvent<T extends {title:string; subtitle?:string|null; resultLabel?:string|null}>(row:T):T {
  return {...row,title:cleanLiveText(row.title),subtitle:cleanLiveText(row.subtitle)||null,resultLabel:cleanLiveText(row.resultLabel)||null};
}
