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
  let recognizedVisits = 0;
  const warnings: string[] = [];
  for (const original of lines) {
    const line = original.replace(/[–—−]/g, '-').replace(/[Oo](?=\d)/g, '0');
    const header = /^(?:leg|manche)\s*#?\s*(\d{1,2})\b/i.exec(line);
    if (header) {
      current = { winner: '', visitsA: [], visitsB: [] };
      if (legs.length < 50) legs.push(current);
      else current = null;
      continue;
    }
    const scoreLine = /\b(?:score\s*(?:final)?|r[eé]sultat|sets?|legs?\s+gagn[eé]s?)\s*[:=]?\s*(\d{1,2})\s*[-:]\s*(\d{1,2})\b/i.exec(line)
      || /^(\d{1,2})\s*[-:]\s*(\d{1,2})$/.exec(line);
    if (scoreLine) {
      const first = scoreLine.length === 3 ? scoreLine[1] : scoreLine[1];
      const second = scoreLine[2];
      const a = validScore(first), b = validScore(second);
      if (a !== null && b !== null && (a !== 0 || b !== 0)) { scoreA = a; scoreB = b; }
      continue;
    }
    // Row such as "V1 | 100 | 85" or "100  85". Single-number rows cannot reliably identify players.
    const stripped = line.replace(/^(?:v(?:ol[eé]e)?\s*#?\d{1,2}|tour\s*\d{1,2}|t\d{1,2})\s*[|:;,\-]?\s*/i, '');
    const pair = /^(\d{1,3})\s*(?:[|;,\t]|\s{2,})\s*(\d{1,3})\s*$/.exec(stripped);
    if (pair) {
      const a = validVisit(pair[1]), b = validVisit(pair[2]);
      if (a !== null && b !== null) {
        if (!current) {
          current = { winner: '', visitsA: [], visitsB: [] };
          legs.push(current);
        }
        if (current.visitsA.length < 120) { current.visitsA.push(a); current.visitsB.push(b); recognizedVisits++; }
      }
    }
  }
  if (scoreA === null || scoreB === null) warnings.push('Score final non identifié : renseigne-le manuellement.');
  if (!recognizedVisits) warnings.push('Aucune paire de volées reconnue avec certitude : contrôle le texte brut.');
  if (confidence !== null && confidence < 65) warnings.push('Lecture OCR incertaine : vérifie soigneusement chaque valeur.');
  warnings.push('L’ordre gauche/droite des colonnes et le type de score (sets ou legs) doivent être confirmés.');
  return { source: 'photo', scoreA, scoreB, legs, rawText, confidence, warnings };
}

export function parseExternalScoreFile(text: string, fileName: string): ScoreCaptureDraft {
  const raw = String(text || '').slice(0, 100000);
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
      legs, rawText: raw, confidence: null,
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
    return {source:'csv',scoreA:null,scoreB:null,legs:[...groups.entries()].sort((a,b)=>a[0]-b[0]).map(([,g])=>g),rawText:raw,confidence:null,warnings:['Le CSV contient les volées uniquement : le score final doit être renseigné manuellement.']};
  }
  throw new Error('Choisis un fichier .json (format MSS) ou .csv (volées).');
}

type TesseractGlobal = { createWorker:(language: string, oem?: number, options?: {logger?: (msg:any)=>void}) => Promise<{ recognize:(file: Blob)=>Promise<{data:{text:string;confidence:number}}>;terminate:()=>Promise<any> }> };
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
    script.onload = () => host.Tesseract ? resolve(host.Tesseract) : reject(new Error('Le moteur OCR ne s’est pas initialisé.'));
    script.onerror = () => reject(new Error('Impossible de charger le moteur OCR. Une connexion réseau est nécessaire au premier scan.'));
    document.head.appendChild(script);
  }).catch((err) => { engineLoading = null; throw err; });
  return engineLoading;
}

export async function recognizeScorePhoto(blob: Blob, onProgress?: (label:string)=>void): Promise<ScoreCaptureDraft> {
  const engine = await loadOcrEngine();
  const worker = await engine.createWorker('eng', 1, {logger:(event:any)=> {
    if (event?.status) onProgress?.(`${event.status} ${Number.isFinite(event?.progress) ? `${Math.round(event.progress * 100)} %` : ''}`.trim());
  }});
  try {
    onProgress?.('Lecture du document…');
    const result = await worker.recognize(blob);
    return parseScoreCaptureText(result.data.text, result.data.confidence);
  } finally { await worker.terminate(); }
}
