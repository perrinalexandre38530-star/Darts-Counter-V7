import type {BridgeTournamentReport} from "./historyTournament";
import type { ManualLegInput } from "../tournaments/manualMatchEntry";
export const MATCH_PROVIDERS = ["dartcounter", "dartsmind", "dartconnect", "nakka", "autodarts", "scolia", "mydarttraining", "dartson", "compteur_flechettes", "dartz", "darts_scorer_180", "darts_scoreboard", "darts_scoreboard_gilman", "russ_bray", "darts_atlas", "countdarts", "smartdart", "score_darts", "dart_eye", "dartist", "easy_darts_scorer", "darteer", "darts_scorekeeper_2026", "my_darts_180", "darts_scorer_501", "dartz_x01", "mobile_darts_scorer", "bougnat_darts", "darts_assistant", "scorenow_darts", "darts_scorer_tournament", "darts_scorer_501_ios", "180_darts", "other"] as const;
export type MatchProvider = typeof MATCH_PROVIDERS[number];
export const PROVIDER_LABELS: Record<MatchProvider,string> = {"dartcounter": "DartCounter", "dartsmind": "Dartsmind", "dartconnect": "DartConnect", "nakka": "Nakka n01", "autodarts": "Autodarts", "scolia": "Scolia", "mydarttraining": "My Dart Training", "dartson": "DartsOn", "compteur_flechettes": "Compteur de fléchettes", "dartz": "Dartz", "darts_scorer_180": "Darts Scorer 180", "darts_scoreboard": "Darts Scoreboard (Haaz)", "darts_scoreboard_gilman": "Darts Scoreboard (Andrew Gilman)", "russ_bray": "Russ Bray Darts Scorer Pro", "darts_atlas": "Darts Atlas", "countdarts": "CountDarts", "smartdart": "SmartDart", "score_darts": "Score Darts", "dart_eye": "Dart Eye", "dartist": "Dartist", "easy_darts_scorer": "Easy Darts Scorer", "darteer": "Darteer", "darts_scorekeeper_2026": "DARTS Scorekeeper 2026", "my_darts_180": "My Darts 180", "darts_scorer_501": "Darts Scorer 501 Cricket", "dartz_x01": "Dartz X01", "mobile_darts_scorer": "Mobile Darts Scorer (Lets Play Dartz)", "bougnat_darts": "Bougnat Darts / Scorez", "darts_assistant": "Fléchettes Compteur de Scores (GameLikeApps)", "scorenow_darts": "Fléchettes Compteur de Scores (ScoreNow)", "darts_scorer_tournament": "Darts Scorer & Tournament", "darts_scorer_501_ios": "Darts Scorer : Fléchettes 501", "180_darts": "180 Darts : Score & Compteur", "other": "Autre"};
export type ExternalAccount = { provider: MatchProvider; externalUserId: string; displayName?: string };
export type MatchConnectSource = {provider: MatchProvider; externalMatchId: string; importedAt: number; method: "user-json" | "account-archive" | "guest-submission" | "bridge-archive"; bridgeReport?:BridgeTournamentReport; guestReference?: boolean; aliases?: {provider:MatchProvider;externalMatchId:string}[]; aliasScore?: [number,number]; verified: false};
export type ExpectedPlayer = {name: string; accounts?: ExternalAccount[]};
export type MatchConnectDraft = {source: MatchConnectSource; scoreA: string; scoreB: string; legs: ManualLegInput[]; visitsA: string; visitsB: string; fastestA: string; fastestB: string};
function obj(v: unknown): Record<string,unknown> {if(!v || typeof v!=="object" || Array.isArray(v)) throw new Error("Objet JSON attendu.");return v as Record<string,unknown>;}
function str(v: unknown,label:string) {if(typeof v!=="string"||!v.trim()||v.length>200)throw new Error(label+" manquant ou invalide.");return v.trim();}
function integer(v:unknown,max:number,label:string,min=0) {if(typeof v!=="number"||!Number.isSafeInteger(v)||v<min||v>max)throw new Error(label+" invalide.");return v;}
function optionalInt(v:unknown,max:number,label:string,min=0){return v==null?"":String(integer(v,max,label,min));}
function visits(v:unknown){if(v==null)return "";if(!Array.isArray(v)||v.length>10000)throw new Error("Liste de volées invalide.");return v.map(n=>integer(n,180,"Volée")).join(" / ");}
const nameKey=(v:string)=>v.trim().normalize("NFC").toLocaleLowerCase("fr").replace(/\s+/g," ");
export function readExternalAccounts(raw:unknown):ExternalAccount[]{
 if(!Array.isArray(raw))return [];
 const result:ExternalAccount[]=[];
 for(const row of raw){if(!row||!MATCH_PROVIDERS.includes(row.provider)||typeof row.externalUserId!=="string"||!row.externalUserId.trim()||row.externalUserId.length>200||result.some(x=>x.provider===row.provider))continue;
 result.push({provider:row.provider,externalUserId:row.externalUserId.trim(),...(typeof row.displayName==="string"&&row.displayName.trim()?{displayName:row.displayName.trim().slice(0,200)}:{})});}
 return result;
}
/** Portable user-supplied MSS envelope, not a native provider API response. */
export function parseMatchConnectJSON(raw:string,expected:{a:ExpectedPlayer;b:ExpectedPlayer}):MatchConnectDraft {
 if(raw.length>25 * 1024 * 1024)throw new Error("Fichier trop volumineux (25 Mio maximum).");
 const data=obj(JSON.parse(raw));
 if(data.schema!=="mss.match.v1"||data.sport!=="darts"||data.mode!=="x01"||data.status!=="finished"||data.scoreUnit!=="legs")throw new Error("Format MSS MATCH CONNECT v1, X01 terminé en legs, attendu.");
 if(!MATCH_PROVIDERS.includes(data.provider as MatchProvider))throw new Error("Source inconnue.");
 const provider=data.provider as MatchProvider,externalMatchId=str(data.externalMatchId,"Identifiant du match externe");
 if(!Array.isArray(data.players)||data.players.length!==2)throw new Error("Deux joueurs attendus.");
 const players=data.players.map(p=>{const row=obj(p);return {name:str(row.name,"Nom"),externalUserId:row.externalUserId==null?undefined:str(row.externalUserId,"Identifiant joueur"),score:integer(row.score,99,"Score"),fastestLeg:row.fastestLeg,visits:row.visits};});
 const find=(p:ExpectedPlayer)=>{
  const account=readExternalAccounts(p.accounts).find(x=>x.provider===provider);
  if(account && players.some(row=>row.externalUserId!==undefined))return players.findIndex(row=>row.externalUserId===account.externalUserId);
  return players.findIndex(row=>nameKey(row.name)===nameKey(p.name));
 };
 if(players[0]!.externalUserId && players[0]!.externalUserId===players[1]!.externalUserId)throw new Error("Identifiants externes identiques.");
 const ai=find(expected.a),bi=find(expected.b);
 if(ai<0||bi<0||ai===bi)throw new Error("Les deux adversaires ne correspondent pas aux noms ou identifiants MSS. Vérifie les comptes associés.");
 const pa=players[ai]!,pb=players[bi]!;
 if(pa.score===pb.score)throw new Error("Le match doit avoir un vainqueur.");
 const legs:ManualLegInput[]=[];
 if(data.legs!=null){if(!Array.isArray(data.legs)||data.legs.length>pa.score+pb.score)throw new Error("Nombre de legs incohérent.");
 for(const entry of data.legs){const row=obj(entry);if(!Array.isArray(row.players)||row.players.length!==2)throw new Error("Deux entrées de joueur par leg attendues, dans l’ordre du tableau players.");
 const la=obj(row.players[ai]),lb=obj(row.players[bi]),w=row.winnerIndex;if(w!=null&&w!==0&&w!==1)throw new Error("Vainqueur de leg invalide.");
 const leg:ManualLegInput={winner:w===ai?"a":w===bi?"b":"",visitsA:visits(la.visits),visitsB:visits(lb.visits),dartsA:optionalInt(la.darts,500,"Fléchettes A",1),dartsB:optionalInt(lb.darts,500,"Fléchettes B",1)};
 if(!leg.winner&&!leg.visitsA&&!leg.visitsB&&!leg.dartsA&&!leg.dartsB)throw new Error("Leg vide.");legs.push(leg);}}
 if(legs.filter(l=>l.winner==="a").length>pa.score||legs.filter(l=>l.winner==="b").length>pb.score)throw new Error("Vainqueurs des legs incompatibles avec le résultat.");
 const va=visits(pa.visits),vb=visits(pb.visits);if(legs.length&&(va||vb))throw new Error("Volées globales et par leg simultanées : risque de double comptage.");
 return {source:{provider,externalMatchId,importedAt:Date.now(),method:"user-json",verified:false},scoreA:String(pa.score),scoreB:String(pb.score),legs,visitsA:va,visitsB:vb,fastestA:optionalInt(pa.fastestLeg,500,"Meilleure descente A",1),fastestB:optionalInt(pb.fastestLeg,500,"Meilleure descente B",1)};
}
/** Server-side contract for future approved provider integrations. Not an active connector. */
export interface AuthorizedMatchConnector {provider:MatchProvider;listFinishedMatches(account:ExternalAccount,since:string,signal?:AbortSignal):Promise<unknown[]>;normalizeMatch(payload:unknown):unknown;}
export function matchSourceRefs(source:MatchConnectSource|undefined):{provider:MatchProvider;externalMatchId:string}[]{
 if(!source)return [];
 return [...(source.guestReference?[]:[{provider:source.provider,externalMatchId:source.externalMatchId}]),...(Array.isArray(source.aliases)?source.aliases:[])];
}
export function sameExternalSource(a:MatchConnectSource|undefined,b:MatchConnectSource|undefined){
 if(!a||!b)return false;
 if(a.guestReference&&b.guestReference&&a.provider===b.provider&&a.externalMatchId===b.externalMatchId)return true;
 return matchSourceRefs(a).some(x=>matchSourceRefs(b).some(y=>x.provider===y.provider&&x.externalMatchId===y.externalMatchId));
}
export function externalMatchAlreadyUsed(matches:readonly any[],targetId:string,source:MatchConnectSource){return matches.some(row=>String(row.id)!==targetId&&sameExternalSource(row?.resultData?.meta?.matchConnect,source));}
