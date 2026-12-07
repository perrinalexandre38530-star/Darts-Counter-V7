import React from 'react';
import { addMatchPhoto, listMatchPhotos, removeMatchPhoto, type MatchEvidence } from '../../lib/tournaments/matchMedia';
import { parseExternalScoreFile, parseScoreCaptureText, recognizeScorePhoto, type ScoreCaptureDraft } from '../../lib/tournaments/scoreCapture';
import '../../styles/tournament-match-media.css';

type EditableLeg = {winner:''|'a'|'b';visitsA:string;visitsB:string};
type Props = {
  tournamentId: string;
  matchId: string;
  canManage: boolean;
  onApply?: (draft: ScoreCaptureDraft) => void;
  onMatchConnectImport?: (raw:string) => boolean;
};

const visitsText = (values: number[]) => values.join(' / ');
function parseVisits(input:string) {
  return input.split(/[\s\/,;|]+/g).filter(Boolean).map(Number).filter(v=>Number.isInteger(v)&&v>=0&&v<=180).slice(0,120);
}
function editableLegs(draft: ScoreCaptureDraft): EditableLeg[] {
  return draft.legs.map(leg=>({winner:leg.winner,visitsA:visitsText(leg.visitsA),visitsB:visitsText(leg.visitsB)}));
}

/** Photos are local evidence. OCR only prepares an editable draft; this component never changes a match result. */
export default function MatchEvidencePanel({tournamentId,matchId,canManage,onApply,onMatchConnectImport}:Props) {
  const camera = React.useRef<HTMLInputElement>(null);
  const gallery = React.useRef<HTMLInputElement>(null);
  const fileInput = React.useRef<HTMLInputElement>(null);
  const [photos,setPhotos] = React.useState<MatchEvidence[]>([]);
  const [urls,setUrls] = React.useState<Record<string,string>>({});
  const [busy,setBusy] = React.useState(false);
  const [message,setMessage] = React.useState('');
  const [error,setError] = React.useState('');
  const [draft,setDraft] = React.useState<ScoreCaptureDraft|null>(null);
  const [scoreA,setScoreA] = React.useState('');
  const [scoreB,setScoreB] = React.useState('');
  const [legs,setLegs] = React.useState<EditableLeg[]>([]);
  const [rawText,setRawText] = React.useState('');

  const refresh = React.useCallback(async()=>{
    const result = await listMatchPhotos(tournamentId,matchId);
    setPhotos(result);
  },[tournamentId,matchId]);
  React.useEffect(()=>{
    setMessage('');setError('');setDraft(null);
    void refresh().catch((err:any)=>setError(String(err?.message||err)));
  },[refresh]);
  React.useEffect(()=>{
    const next:Record<string,string> = {};
    for (const photo of photos) next[photo.id]=URL.createObjectURL(photo.blob);
    setUrls(next);
    return ()=>{Object.values(next).forEach(url=>URL.revokeObjectURL(url));};
  },[photos]);

  function loadDraft(next:ScoreCaptureDraft) {
    setDraft(next);
    setRawText(next.rawText);
    setScoreA(next.scoreA === null ? '' : String(next.scoreA));
    setScoreB(next.scoreB === null ? '' : String(next.scoreB));
    setLegs(editableLegs(next));
  }
  async function uploadFile(file?:File) {
    if (!file || !canManage || busy) return;
    setError('');setMessage('');setBusy(true);
    try {
      await addMatchPhoto(tournamentId,matchId,file);
      await refresh();
      setMessage('Photo ajoutée au match. Tu peux maintenant lancer la lecture du tableau.');
    } catch (err:any) { setError(String(err?.message||err)); }
    finally { setBusy(false); }
  }
  async function scan(photo:MatchEvidence) {
    if (!canManage || busy) return;
    setError('');setMessage('Chargement du moteur OCR…');setBusy(true);
    try {
      const recognized = await recognizeScorePhoto(photo.blob,label=>setMessage(label));
      loadDraft(recognized);
      setMessage('Lecture terminée. Vérifie les valeurs avant toute importation.');
    } catch (err:any) { setError(String(err?.message||err));setMessage(''); }
    finally { setBusy(false); }
  }
  async function importFile(file?:File) {
    if (!file || !canManage) return;
    setError('');setMessage('');
    try {
      if (file.size > 2_000_000) throw new Error('Fichier de résultat trop volumineux (2 Mo max).');
      const content = await file.text();
      // Match Connect already validates the external IDs, player mapping, best-of,
      // phase format and duplicate provenance. Never convert its envelope into an
      // anonymous OCR draft; that would bypass those checks and lose the source.
      if (/\.json$/i.test(file.name)) {
        let envelope:any = null;
        try { envelope=JSON.parse(content); } catch { throw new Error('JSON invalide.'); }
        if (envelope?.schema === 'mss.match.v1') {
          if (!onMatchConnectImport) throw new Error('Ce match utilise MSS MATCH CONNECT. Ouvre l’éditeur de résultat de la rencontre pour importer son JSON.');
          const accepted=onMatchConnectImport(content);
          if (accepted) {
            setDraft(null);
            setMessage('Match Connect : données chargées pour vérification dans l’éditeur. Aucun résultat enregistré.');
          }
          return;
        }
      }
      const imported = parseExternalScoreFile(content,file.name);
      loadDraft(imported);
      setMessage('Fichier lu. Vérifie la correspondance des joueurs et le score avant d’appliquer.');
    } catch (err:any) { setError(String(err?.message||err)); }
  }
  function apply() {
    if (!draft || !onApply) return;
    const parseScore = (text:string) => /^(?:\d{1,2})$/.test(text.trim()) ? Number(text.trim()) : null;
    const a = parseScore(scoreA), b = parseScore(scoreB);
    if ((a !== null && b === null) || (a === null && b !== null)) {
      setError('Renseigne les deux côtés du score ou aucun.');return;
    }
    const edited:ScoreCaptureDraft={
      ...draft, scoreA:a,scoreB:b,
      legs: legs.map(leg=>({winner:leg.winner,visitsA:parseVisits(leg.visitsA),visitsB:parseVisits(leg.visitsB)})),
      rawText,
    };
    if (edited.scoreA === null && !edited.legs.some(leg=>leg.visitsA.length || leg.visitsB.length)) {
      setError('Aucune valeur exploitable. Corrige le texte ou saisis le résultat manuellement.');return;
    }
    onApply(edited);
    setMessage('Valeurs transférées dans le formulaire. Elles ne sont pas encore enregistrées : vérifie puis valide le résultat.');
  }
  return <section className="mss-match-evidence" aria-label="Photographies et lecture du score">
    <div className="mss-match-evidence-head"><strong>PHOTOS ET SCAN DE SCORE</strong><small>Feuille de marque, tableau papier ou écran d’une autre application</small></div>
    {canManage ? <div className="mss-match-evidence-actions">
      <button type="button" disabled={busy} onClick={()=>camera.current?.click()}>📷 Prendre en photo</button>
      <button type="button" disabled={busy} onClick={()=>gallery.current?.click()}>▧ Galerie</button>
      <button type="button" disabled={busy} onClick={()=>fileInput.current?.click()}>↧ Import MSS / CSV / Match Connect</button>
      <input ref={camera} aria-label="Photographier la feuille de score" type="file" accept="image/*" capture="environment" hidden onChange={event=>{const file=event.target.files?.[0];event.target.value='';void uploadFile(file);}} />
      <input ref={gallery} aria-label="Choisir une image de score" type="file" accept="image/*" hidden onChange={event=>{const file=event.target.files?.[0];event.target.value='';void uploadFile(file);}} />
      <input ref={fileInput} aria-label="Importer un scoring MSS, CSV ou un fichier Match Connect" type="file" accept=".json,.csv,application/json,text/csv" hidden onChange={event=>{const file=event.target.files?.[0];event.target.value='';void importFile(file);}} />
    </div> : null}
    <div className="mss-match-evidence-gallery">
      {photos.length ? photos.map(photo=><div key={photo.id} className="mss-match-evidence-item">
        {urls[photo.id] ? <a href={urls[photo.id]} target="_blank" rel="noopener noreferrer" title="Voir la photo en grand"><img src={urls[photo.id]} alt={`Photo du match prise le ${new Date(photo.capturedAt).toLocaleDateString('fr-FR')}`} /></a> : <span>Photo…</span>}
        <small>{new Date(photo.capturedAt).toLocaleString('fr-FR')} · {Math.ceil(photo.size/1024)} Ko</small>
        <div className="mss-match-evidence-item-actions">
          {urls[photo.id] ? <a href={urls[photo.id]} download={`tournoi-${matchId}-${photo.id}.${photo.mime === 'image/webp' ? 'webp' : 'jpg'}`} className="mss-match-evidence-download">Exporter</a> : null}
          {canManage ? <button type="button" disabled={busy} onClick={()=>void scan(photo)}>Scanner</button> : null}
          {canManage ? <button type="button" disabled={busy} aria-label="Supprimer cette photo" onClick={()=>{if(!window.confirm('Supprimer cette photo de ce téléphone ?'))return;setBusy(true);void removeMatchPhoto(tournamentId,matchId,photo.id).then(refresh).catch((err:any)=>setError(String(err?.message||err))).finally(()=>setBusy(false));}}>Supprimer</button> : null}
        </div>
      </div>) : <div className="mss-match-evidence-empty">Aucune photo enregistrée pour cette rencontre.</div>}
    </div>
    <small className="mss-match-evidence-note">Photos compressées dans le stockage local de cet appareil. Elles ne sont pas encore visibles sur les autres téléphones ou dans le QR spectateur. Un export/synchronisation des médias sera nécessaire pour cela.</small>
    {message ? <p role="status" className="mss-match-evidence-success">{message}</p> : null}
    {error ? <p role="alert" className="mss-match-evidence-error">{error}</p> : null}
    {canManage && draft ? <div className="mss-match-evidence-review">
      <h4>LECTURE À VÉRIFIER — aucune sauvegarde automatique</h4>
      {draft.confidence !== null ? <small>Confiance OCR indicative : {Math.round(draft.confidence)} %</small> : null}
      {draft.warnings.map((warning,index)=><small key={index} className="mss-match-evidence-warning">{warning}</small>)}
      <div className="mss-match-evidence-scores"><label>Score joueur A<input inputMode="numeric" value={scoreA} onChange={event=>setScoreA(event.target.value)} placeholder="Inconnu" /></label><label>Score joueur B<input inputMode="numeric" value={scoreB} onChange={event=>setScoreB(event.target.value)} placeholder="Inconnu" /></label></div>
      {legs.map((leg,index)=><div className="mss-match-evidence-leg" key={index}><b>Leg {index+1}</b><label>Volées joueur A<textarea rows={2} value={leg.visitsA} onChange={event=>setLegs(previous=>previous.map((row,i)=>i===index?{...row,visitsA:event.target.value}:row))}/></label><label>Volées joueur B<textarea rows={2} value={leg.visitsB} onChange={event=>setLegs(previous=>previous.map((row,i)=>i===index?{...row,visitsB:event.target.value}:row))}/></label><label>Vainqueur du leg<select value={leg.winner} onChange={event=>setLegs(previous=>previous.map((row,i)=>i===index?{...row,winner:event.target.value as EditableLeg['winner']}:row))}><option value="">À déterminer</option><option value="a">Joueur A</option><option value="b">Joueur B</option></select></label></div>)}
      <details className="mss-match-evidence-raw"><summary>Voir / corriger le texte reconnu</summary><textarea value={rawText} rows={7} onChange={event=>setRawText(event.target.value)} aria-label="Texte brut reconnu" /><button type="button" onClick={()=>loadDraft(parseScoreCaptureText(rawText,draft.confidence))}>Réanalyser ce texte</button></details>
      {onApply ? <button type="button" className="mss-match-evidence-confirm" onClick={apply}>UTILISER CES VALEURS DANS LE MATCH</button> : <small>Ouvre l’éditeur de résultat pour appliquer ces données.</small>}
    </div> : null}
  </section>;
}
