/** Standalone, bounded self-assessment journal. No darts scoring or global history writes. */
export const STANCE_BLOCKS = [
  { title: "Appuis", image: 1, instruction: "Lance trois volées sur le simple 20. Retrouve ton pied avant derrière l’oche avant chaque volée. Observe si tes pieds restent stables." },
  { title: "Équilibre", image: 3, instruction: "Lance trois volées sur le simple 20. Garde un appui avant confortable, le pied arrière en soutien et les épaules relâchées." },
  { title: "Régularité", image: 7, instruction: "Lance trois volées sur le simple 20. Reprends tes repères à chaque retour à l’oche. Observe si ta routine reste identique, sans forcer." },
] as const;
export const STANCE_RATINGS = ["À travailler", "Assez stable", "Stable"] as const;
export type StanceRating = 1 | 2 | 3;
export type StanceSession = { id: string; date: number; ratings: StanceRating[]; left: boolean };
export type StanceDraft = { id: string; left: boolean; ratings: StanceRating[]; visits: number };
export type StancePractice = { draft: StanceDraft | null; sessions: StanceSession[] };
type StoragePort = Pick<Storage, "getItem" | "setItem">;
export const stancePracticeKey = (id?: string | null) => `mss_academy_stance_practice_v1:${id || "guest"}`;
export const emptyStancePractice = (): StancePractice => ({ draft: null, sessions: [] });
const validRatings = (v: unknown): v is StanceRating[] => Array.isArray(v) && v.every(x => x === 1 || x === 2 || x === 3);
const validId = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= 100;
export function parseStancePractice(raw: unknown): StancePractice {
  const state = raw && typeof raw === "object" ? raw as Partial<StancePractice> : {};
  const d = state.draft;
  const draft = d && validId(d.id) && typeof d.left === "boolean" && validRatings(d.ratings) && d.ratings.length < STANCE_BLOCKS.length && Number.isInteger(d.visits) && d.visits >= 0 && d.visits <= 3
    ? { id: d.id, left: d.left, ratings: [...d.ratings], visits: d.visits } : null;
  const seen = new Set<string>();
  const sessions = (Array.isArray(state.sessions) ? state.sessions : []).filter(s => {
    if (!s || !validId(s.id) || !Number.isFinite(s.date) || s.date < 0 || s.date > 8640000000000000 || typeof s.left !== "boolean" || !validRatings(s.ratings) || s.ratings.length !== STANCE_BLOCKS.length || seen.has(s.id)) return false;
    seen.add(s.id); return true;
  }).sort((a,b) => b.date - a.date).slice(0,12).map(s => ({id:s.id,date:s.date,left:s.left,ratings:[...s.ratings]}));
  return {draft: draft && !seen.has(draft.id) ? draft : null, sessions};
}
export function loadStancePractice(id?: string | null, storage?: StoragePort): StancePractice {
  try { return parseStancePractice(JSON.parse((storage ?? localStorage).getItem(stancePracticeKey(id)) || "null")); }
  catch { return emptyStancePractice(); }
}
export function saveStancePractice(id: string | null | undefined, state: StancePractice, storage?: StoragePort): boolean {
  try { (storage ?? localStorage).setItem(stancePracticeKey(id), JSON.stringify(state)); return true; } catch { return false; }
}
export function startStancePractice(state: StancePractice, left: boolean, id: string): StancePractice {
  if (state.draft || !validId(id) || state.sessions.some(s=>s.id===id)) return state;
  return {...state,draft:{id,left,ratings:[],visits:0}};
}
export function countStanceVisit(state: StancePractice): StancePractice {
  const d = state.draft;
  return !d || d.visits >= 3 ? state : {...state,draft:{...d,visits:d.visits+1}};
}
export function rateStanceBlock(state: StancePractice, rating: StanceRating, date: number): StancePractice {
  const d = state.draft;
  if (!d || d.visits !== 3 || !validRatings([rating]) || !Number.isFinite(date) || date < 0 || date > 8640000000000000) return state;
  const ratings = [...d.ratings,rating];
  if (ratings.length < STANCE_BLOCKS.length) return {...state,draft:{...d,ratings,visits:0}};
  return {draft:null,sessions:[{id:d.id,date,left:d.left,ratings},...state.sessions.filter(s=>s.id!==d.id)].slice(0,12)};
}
export function stancePracticeAdvice(ratings: readonly StanceRating[]): string {
  if (ratings.length !== STANCE_BLOCKS.length) return "Termine les trois blocs pour obtenir ton bilan.";
  const min = Math.min(...ratings);
  if (min === 3) return "Tes trois repères sont jugés stables. Reproduis cette routine lors de ta prochaine séance.";
  const focus = ratings.indexOf(min as StanceRating);
  return `Priorité : ${STANCE_BLOCKS[focus]!.title.toLowerCase()}. Reprends ce repère et ajuste un seul paramètre à la fois.`;
}
