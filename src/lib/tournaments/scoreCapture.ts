import {parseScanStats,type ScanStatDraft} from "../matchConnect/scanStats";
/** Conservative image / scoring import parser.
 * All recognition candidates MUST be reviewed and then explicitly saved by the match administrator.
 */
export type CaptureLeg = { winner: '' | 'a' | 'b'; visitsA: number[]; visitsB: number[] };
export type ScoreCaptureDraft = {
  source: 'photo' | 'json' | 'csv';
  scoreA: number | null;
  scoreB: number | null;
  legs: CaptureLeg[];
  rawText: string;
  confidence: number | null;
  warnings: string[];
  legNumbers?: (number | null)[];
  scoreCandidates?: [number, number][];
  reportedStats?: ScanStatDraft;
};

function validScore(value: unknown): number | null {
  if (value === '' || value === null || value === undefined) return null;
  const v = Number(value);
  return Number.isInteger(v) && v >= 0 && v <= 99 ? v : null;
}
function validVisit(value: unknown): number | null {
  if (value === '' || value === null || value === undefined) return null;
  const v = Number(value);
  return Number.isInteger(v) && v >= 0 && v <= 180 ? v : null;
}
function parseVisitList(input: unknown): number[] {
  if (Array.isArray(input)) return input.slice(0, 120).map(validVisit).filter((v): v is number => v !== null);
  if (typeof input === 'string') return input.split(/[\s\/,;|]+/g).slice(0, 120).map(validVisit).filter((v): v is number => v !== null);
  return [];
}

/** Does not guess a winner: '2–1' may mean legs or sets on an unfamiliar score sheet. */
export function parseScoreCaptureText(text: string, confidence: number | null = null): ScoreCaptureDraft {
  const rawText = String(text || '').slice(0, 30000);
  const lines = rawText.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
  let scoreA: number | null = null;
  let scoreB: number | null = null;
  const legs: CaptureLeg[] = [];
  let current: CaptureLeg | null = null;
  const legNumbers: (number | null)[] = [];
  const explicitScores: [number,number][] = [], bareScores: [number,number][] = [];
  let recognizedVisits = 0;
  let statSection = false;
  const warnings: string[] = [];
  for (const original of lines) {
    const line = original.replace(/[–—−]/g, '-').replace(/[Oo](?=\d)/g, '0');
    const header = /^(?:leg|manche)\s*#?\s*(\d{1,2})\b/i.exec(line);
    if (header) {
      statSection = false;
      current = { winner: '', visitsA: [], visitsB: [] };
      if (legs.length < 50) { legs.push(current); legNumbers.push(Number(header[1])); }
      else current = null;
      continue;
    }
    const explicitScoreLine = /\b(?:score\s*(?:final)?|r[eé]sultat|sets?|legs?\s+gagn[eé]s?)\s*[:=]?\s*(\d{1,2})\s*[-:]\s*(\d{1,2})\b/i.exec(line);
    const scoreLine = explicitScoreLine || /^(\d{1,2})\s*[-:]\s*(\d{1,2})$/.exec(line);
    if (scoreLine) {
      const first = scoreLine[1];
      const second = scoreLine[2];
      const a = validScore(first), b = validScore(second);
      if (a !== null && b !== null && (a !== 0 || b !== 0)) { (explicitScoreLine ? explicitScores : bareScores).push([a,b]); }
      continue;
    }
    // A stats section or explicit stat row must not become a pair of fictional visits.
    if (/^(?:match statistics|match stats|statistiques(?: du match)?|statistics|stats|averages?|moyennes?)\s*[:]?$/i.test(line) || Object.keys(parseScanStats(original).rows).length) {statSection = true; continue;}
    if (statSection && !/^(?:v(?:ol[eé]e)?\s*#?\d{1,2}|tour\s*\d{1,2}|t\d{1,2})\b/i.test(line)) continue;
    // Row such as "V1 | 100 | 85" or "100  85". Single-number rows cannot reliably identify players.
    const stripped = line.replace(/^(?:v(?:ol[eé]e)?\s*#?\d{1,2}|tour\s*\d{1,2}|t\d{1,2})\s*[|:;,\-]?\s*/i, '');
    const pair = /^(\d{1,3})\s*(?:[|;,\t]|\s{2,})\s*(\d{1,3})\s*$/.exec(stripped);
    if (pair) {
      const a = validVisit(pair[1]), b = validVisit(pair[2]);
      if (a !== null && b !== null) {
        if (!current) {
          current = { winner: '', visitsA: [], visitsB: [] };
          if (legs.length >= 50) { current = null; continue; }
          legs.push(current); legNumbers.push(null);
        }
        if (current.visitsA.length < 120) { current.visitsA.push(a); current.visitsB.push(b); recognizedVisits++; }
      }
    }
  }
  const unique = (values: [number,number][]) => values.filter((v,i)=>values.findIndex(x=>x[0]===v[0]&&x[1]===v[1])===i);
  const scoreCandidates = unique(explicitScores.length ? explicitScores : bareScores);
  if (scoreCandidates.length === 1) [scoreA,scoreB] = scoreCandidates[0]!;
  if (scoreCandidates.length > 1) warnings.push('Plusieurs scores contradictoires : aucun score présélectionné.');
  if (!explicitScores.length && bareScores.length) warnings.push('Score sans intitulé : il peut s’agir d’un score intermédiaire.');
  if (scoreA === null || scoreB === null) warnings.push('Score final non identifié : renseigne-le manuellement.');
  if (!recognizedVisits) warnings.push('Aucune paire de volées reconnue avec certitude : contrôle le texte brut.');
  if (confidence !== null && confidence < 65) warnings.push('Lecture OCR incertaine : vérifie soigneusement chaque valeur.');
  warnings.push('L’ordre gauche/droite des colonnes et le type de score (sets ou legs) doivent être confirmés.');
  return { source: 'photo', scoreA, scoreB, legs, rawText, confidence, warnings, legNumbers, scoreCandidates, reportedStats:parseScanStats(rawText) };
}

export function parseExternalScoreFile(text: string, fileName: string): ScoreCaptureDraft {
  const raw = String(text || '');
  if (raw.length > 25 * 1024 * 1024) throw new Error('Fichier de résultat supérieur à 25 Mio.');
  if (/\.json$/i.test(fileName)) {
    let payload: any;
    try { payload = JSON.parse(raw); } catch { throw new Error('JSON invalide.'); }
    if (!payload || !['mss-score-import-v1', 'mss-scoring-v1'].includes(String(payload.format || ''))) {
      throw new Error('Format non reconnu : attendu « mss-score-import-v1 ». Les exports propriétaires nécessitent leur connecteur dédié.');
    }
    const match = payload.match && typeof payload.match === 'object' ? payload.match : payload;
    const legs = Array.isArray(match.legs) ? match.legs.slice(0, 50).map((leg: any): CaptureLeg => ({
      winner: leg.winner === 'a' || leg.winner === 'b' ? leg.winner : '',
      visitsA: parseVisitList(leg.visitsA),
      visitsB: parseVisitList(leg.visitsB),
    })) : [];
    return {
      source: 'json', scoreA: validScore(match.scoreA), scoreB: validScore(match.scoreB),
      legs, rawText: raw.slice(0, 30000), confidence: null,
      warnings: ['Contrôle que les joueurs A/B de l’import correspondent à ceux de cette rencontre.'],
    };
  }
  if (/\.csv$/i.test(fileName)) {
    const lines = raw.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    const headers = String(lines.shift() || '').toLowerCase().split(';').map(s => s.trim());
    if (headers.join('|') !== 'leg|volee|joueur_a|joueur_b') throw new Error('CSV attendu : leg;volee;joueur_a;joueur_b');
    const groups = new Map<number, CaptureLeg>();
    for (const line of lines.slice(0, 1000)) {
      const [legNo, , aa, bb] = line.split(';');
      const leg = Number(legNo);
      if (!Number.isInteger(leg) || leg < 1 || leg > 50) continue;
      const a = validVisit(aa), b = validVisit(bb);
      if (a === null || b === null) continue;
      if (!groups.has(leg)) groups.set(leg, {winner: '', visitsA: [], visitsB: []});
      const group = groups.get(leg)!;
      if (group.visitsA.length < 120) { group.visitsA.push(a); group.visitsB.push(b); }
    }
    return {source:'csv',scoreA:null,scoreB:null,legs:[...groups.entries()].sort((a,b)=>a[0]-b[0]).map(([,g])=>g),rawText:raw.slice(0, 30000),confidence:null,warnings:['Le CSV contient les volées uniquement : le score final doit être renseigné manuellement.']};
  }
  throw new Error('Choisis un fichier .json (format MSS) ou .csv (volées).');
}

type TesseractGlobal = { createWorker:(language: string, oem?: number, options?: {logger?: (msg:any)=>void}) => Promise<{ setParameters?:(params:Record<string,string>)=>Promise<unknown>;recognize:(file: Blob)=>Promise<{data:{text:string;confidence:number}}>;terminate:()=>Promise<any> }> };
let engineLoading: Promise<TesseractGlobal> | null = null;

/** Download OCR code on demand; image pixels stay local in the browser's worker. Requires network on first use. */
function loadOcrEngine(): Promise<TesseractGlobal> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return Promise.reject(new Error('OCR disponible uniquement dans le navigateur.'));
  const host = window as Window & { Tesseract?: TesseractGlobal };
  if (host.Tesseract) return Promise.resolve(host.Tesseract);
  if (!engineLoading) engineLoading = new Promise<TesseractGlobal>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/tesseract.min.js';
    script.async = true;
    const timeout=window.setTimeout(()=>{script.remove();reject(new Error('Chargement OCR trop long. Vérifie la connexion et les restrictions du navigateur.'));},30000);
    script.onload = () => {window.clearTimeout(timeout);host.Tesseract ? resolve(host.Tesseract) : reject(new Error('Le moteur OCR ne s’est pas initialisé.'));};
    script.onerror = () => {window.clearTimeout(timeout);script.remove();reject(new Error('Impossible de charger le moteur OCR. Une connexion réseau est nécessaire au premier scan.'));};
    document.head.appendChild(script);
  }).catch((err) => { engineLoading = null; throw err; });
  return engineLoading;
}

/** Shared OCR worker for a full image or a bounded set of calibrated crops. */
export async function recognizeScoreImages(blobs:readonly Blob[],onProgress?:(label:string)=>void,singleLine=false):Promise<{text:string;confidence:number}[]> {
  const limit=singleLine?24:6;
  if(!blobs.length||blobs.length>limit)throw Error(`Entre une et ${limit} images attendues.`);
  const engine=await loadOcrEngine();
  const worker=await engine.createWorker('eng',1,{logger:(event:any)=>{if(event?.status)onProgress?.(`${event.status} ${Number.isFinite(event?.progress)?Math.round(event.progress*100)+' %':''}`.trim());}});
  try {
    if(singleLine&&worker.setParameters)await worker.setParameters({tessedit_pageseg_mode:'7'});
    const results:{text:string;confidence:number}[]=[];
    for(let i=0;i<blobs.length;i++){onProgress?.(`Lecture ${i+1}/${blobs.length}…`);const result=await worker.recognize(blobs[i]!);results.push({text:result.data.text,confidence:result.data.confidence});}
    return results;
  }finally{await worker.terminate();}
}
export async function recognizeScorePhoto(blob:Blob,onProgress?:(label:string)=>void):Promise<ScoreCaptureDraft>{
 const [result]=await recognizeScoreImages([blob],onProgress);
 return parseScoreCaptureText(result!.text,result!.confidence);
}
