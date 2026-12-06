import type { ManualLegInput } from "../tournaments/manualMatchEntry";

export const MATCH_PROVIDERS = [
  "dartcounter", "dartsmind", "dartconnect", "nakka", "autodarts", "scolia", "mydarttraining", "other",
] as const;
export type MatchProvider = typeof MATCH_PROVIDERS[number];
export type ExternalAccount = { provider: MatchProvider; externalUserId: string; displayName?: string };
export type MatchConnectSource = { provider: MatchProvider; externalMatchId: string; importedAt: number; method: "user-json"; verified: false };
export type MatchConnectDraft = {
  source: MatchConnectSource;
  scoreA: string; scoreB: string; legs: ManualLegInput[];
  visitsA: string; visitsB: string; fastestA: string; fastestB: string;
};
type Player = { name: string; score: number; fastestLeg?: number; visits?: number[] };
function obj(v: unknown): Record<string, unknown> {
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error("Objet JSON attendu.");
  return v as Record<string, unknown>;
}
function str(v: unknown, label: string) {
  if (typeof v !== "string" || !v.trim() || v.length > 200) throw new Error(label + " manquant ou invalide.");
  return v.trim();
}
function integer(v: unknown, max: number, label: string, min=0) {
  if (typeof v !== "number" || !Number.isSafeInteger(v) || v < min || v > max) throw new Error(label + " invalide.");
  return v;
}
function optionalInt(v: unknown, max: number, label: string, min=0) {
  return v == null ? "" : String(integer(v,max,label,min));
}
function visits(v: unknown) {
  if (v == null) return "";
  if (!Array.isArray(v) || v.length > 10000) throw new Error("Liste de volées invalide.");
  return v.map(n => integer(n,180,"Volée")).join(" / ");
}
const nameKey = (v: string) => v.trim().normalize("NFC").toLocaleLowerCase("fr").replace(/\s+/g," ");

/** Portable MSS v1 envelope; no undocumented provider endpoint is called. */
export function parseMatchConnectJSON(raw: string, expected: { aName: string; bName: string }): MatchConnectDraft {
  if (raw.length > 1_000_000) throw new Error("Fichier trop volumineux (1 Mo maximum).");
  const data = obj(JSON.parse(raw));
  if (data.schema !== "mss.match.v1" || data.sport !== "darts" || data.mode !== "x01" || data.status !== "finished" || data.scoreUnit !== "legs") throw new Error("Format MSS MATCH CONNECT v1, X01 terminé en legs, attendu.");
  if (!MATCH_PROVIDERS.includes(data.provider as MatchProvider)) throw new Error("Source inconnue.");
  const externalMatchId = str(data.externalMatchId,"Identifiant du match externe");
  if (!Array.isArray(data.players) || data.players.length !== 2) throw new Error("Deux joueurs attendus.");
  const players = data.players.map(p => {
    const row = obj(p);
    return { name: str(row.name,"Nom"), score: integer(row.score,99,"Score"), fastestLeg: row.fastestLeg, visits: row.visits };
  });
  const a = nameKey(expected.aName), b = nameKey(expected.bName);
  if (!a || !b || a === b) throw new Error("Les noms MSS doivent être distincts.");
  const ai = players.findIndex(p=>nameKey(p.name)===a), bi = players.findIndex(p=>nameKey(p.name)===b);
  if (ai < 0 || bi < 0 || ai === bi) throw new Error("Les deux noms du fichier doivent correspondre aux adversaires MSS. Vérifie les identités avant import.");
  const pa=players[ai], pb=players[bi];
  if(pa.score===pb.score) throw new Error("Le match doit avoir un vainqueur.");
  const legRows: ManualLegInput[] = [];
  if(data.legs != null) {
    if(!Array.isArray(data.legs) || data.legs.length > pa.score+pb.score) throw new Error("Nombre de legs incohérent.");
    for(const entry of data.legs) {
      const row=obj(entry);
      if(!Array.isArray(row.players)||row.players.length!==2) throw new Error("Deux entrées de joueur par leg, dans le même ordre que players, sont nécessaires.");
      const la=obj(row.players[ai]), lb=obj(row.players[bi]);
      const w=row.winnerIndex;
      if(w!=null&&w!==0&&w!==1) throw new Error("Vainqueur de leg invalide.");
      const winner=w===ai?"a":w===bi?"b":"";
      legRows.push({winner,visitsA:visits(la.visits),visitsB:visits(lb.visits),dartsA:optionalInt(la.darts,500,"Fléchettes A",1),dartsB:optionalInt(lb.darts,500,"Fléchettes B",1)});
    }
  }
  if(legRows.filter(l=>l.winner==="a").length>pa.score||legRows.filter(l=>l.winner==="b").length>pb.score) throw new Error("Vainqueurs des legs incompatibles avec le résultat.");
  const va=visits(pa.visits), vb=visits(pb.visits);
  if(legRows.length&&(va||vb)) throw new Error("Volées globales et par leg simultanées : risque de double comptage.");
  return {source:{provider:data.provider as MatchProvider,externalMatchId,importedAt:Date.now(),method:"user-json",verified:false},
    scoreA:String(pa.score),scoreB:String(pb.score),legs:legRows,visitsA:va,visitsB:vb,
    fastestA:optionalInt(pa.fastestLeg,500,"Meilleure descente A",1),fastestB:optionalInt(pb.fastestLeg,500,"Meilleure descente B",1)};
}

/** Contract for future provider-authorized server connectors. No credentials in browser. */
export interface AuthorizedMatchConnector {
  provider: MatchProvider;
  listFinishedMatches(account: ExternalAccount, since: string, signal?: AbortSignal): Promise<unknown[]>;
  normalizeMatch(payload: unknown): unknown;
}
