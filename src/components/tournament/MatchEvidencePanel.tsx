import React from 'react';
import { addMatchPhoto, listMatchPhotos, removeMatchPhoto, listRemoteMatchPhotos, getRemoteMatchPhoto, syncRemoteMatchPhoto, setRemoteMatchPhotoPublished, deleteRemoteMatchPhoto, canSyncMatchPhotos, currentMatchPhotoAccess, type PhotoAccessRole, type MatchEvidence, type RemoteMatchEvidence } from '../../lib/tournaments/matchMedia';
import { parseExternalScoreFile, parseScoreCaptureText, recognizeScorePhoto, type ScoreCaptureDraft } from '../../lib/tournaments/scoreCapture';
import '../../styles/tournament-match-media.css';
import MatchPhotoAccess from './MatchPhotoAccess';

type EditableLeg = {winner:''|'a'|'b';visitsA:string;visitsB:string};
type Props = {
  tournamentId: string;
  matchId: string;
  publicSpectatorId?: string;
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
export default function MatchEvidencePanel({tournamentId,matchId,publicSpectatorId="",canManage,onApply,onMatchConnectImport}:Props) {
  const camera = React.useRef<HTMLInputElement>(null);
  const gallery = React.useRef<HTMLInputElement>(null);
  const fileInput = React.useRef<HTMLInputElement>(null);
  const [photos,setPhotos] = React.useState<MatchEvidence[]>([]);
  const [remotePhotos,setRemotePhotos] = React.useState<RemoteMatchEvidence[]>([]);
  const [remoteUrls,setRemoteUrls] = React.useState<Record<string,string>>({});
  const [remoteError,setRemoteError] = React.useState('');
  const cloudReady = /^tour-public-[\da-f-]{36}$/i.test(publicSpectatorId);
  const canCloudOwner = canManage && canSyncMatchPhotos(publicSpectatorId);
  const [mediaRole,setMediaRole] = React.useState<PhotoAccessRole|null>(null);
  const canCloudPrivateRead = canCloudOwner || mediaRole !== null;
  const canCloudUpload = canCloudOwner || mediaRole === 'contributor';
  const canCaptureLocal = canManage || canCloudUpload;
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
    if (!canCaptureLocal) {setPhotos([]);return;}
    const result = await listMatchPhotos(tournamentId,matchId);
    setPhotos(result);
  },[tournamentId,matchId,canCaptureLocal]);
  const refreshRemote = React.useCallback(async()=>{
    if (!cloudReady) {setRemotePhotos([]);return;}
    const result=await listRemoteMatchPhotos(publicSpectatorId,matchId,canCloudPrivateRead);
    setRemotePhotos(result);
  },[cloudReady,publicSpectatorId,matchId,canCloudPrivateRead]);
  React.useEffect(()=>{
    let active=true;
    setMediaRole(null);
    if(cloudReady && !canCloudOwner)void currentMatchPhotoAccess(publicSpectatorId).then(role=>{if(active)setMediaRole(role);});
    return ()=>{active=false;};
  },[cloudReady,canCloudOwner,publicSpectatorId]);
  React.useEffect(()=>{
    setMessage('');setError('');setDraft(null);
    void refresh().catch((err:any)=>setError(String(err?.message||err)));
    setRemoteError('');
    void refreshRemote().catch((err:any)=>setRemoteError(String(err?.message||err)));
  },[refresh,refreshRemote]);
  React.useEffect(()=>{
    const next:Record<string,string> = {};
    for (const photo of photos) next[photo.id]=URL.createObjectURL(photo.blob);
    setUrls(next);
    return ()=>{Object.values(next).forEach(url=>URL.revokeObjectURL(url));};
  },[photos]);

  React.useEffect(()=>{
    let alive=true;
    const allocated:string[]=[];
    setRemoteUrls({});
    if(cloudReady && remotePhotos.length){
      void (async()=>{
        const images:Record<string,string>={};
        // Bounded sequential download prevents a large surge of full-size photos on mobile.
        for(const entry of remotePhotos.slice(0,12)){
          if(!alive)break;
          try{
            const blob=await getRemoteMatchPhoto(publicSpectatorId,matchId,entry.id,canCloudPrivateRead);
            if(!alive)break;
            const url=URL.createObjectURL(blob);
            allocated.push(url);
            images[entry.id]=url;
            setRemoteUrls({...images});
          }catch{/* Remote list remains usable when an image fails to load. */}
        }
      })();
    }
    return ()=>{alive=false;allocated.forEach(url=>URL.revokeObjectURL(url));};
  },[cloudReady,publicSpectatorId,matchId,canCloudPrivateRead,remotePhotos]);
  async function cloudAction(action:()=>Promise<void>,success:string){
    if(!canCloudUpload || busy)return;
    setError('');setMessage('');setBusy(true);
    try{await action();await refreshRemote();setMessage(success);}
    catch(e:any){setError(String(e?.message||e));}
    finally{setBusy(false);}
  }
  async function scanRemote(photo:RemoteMatchEvidence){
    if(!canManage || busy)return;
    setError('');setMessage('Chargement de la photo publiée…');setBusy(true);
    try{
      const blob=await getRemoteMatchPhoto(publicSpectatorId,matchId,photo.id,canCloudPrivateRead);
      const recognized=await recognizeScorePhoto(blob,label=>setMessage(label));
      loadDraft(recognized);
      setMessage('Lecture terminée. Vérifie les scores avant toute sauvegarde.');
    }catch(e:any){setError(String(e?.message||e));setMessage('');}
    finally{setBusy(false);}
  }

  function loadDraft(next:ScoreCaptureDraft) {
    setDraft(next);
    setRawText(next.rawText);
    setScoreA(next.scoreA === null ? '' : String(next.scoreA));
    setScoreB(next.scoreB === null ? '' : String(next.scoreB));
    setLegs(editableLegs(next));
  }
  async function uploadFile(file?:File) {
    if (!file || !canCaptureLocal || busy) return;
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
    {canCaptureLocal ? <div className="mss-match-evidence-actions">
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
        <small>{new Date(photo.capturedAt).toLocaleString('fr-FR')} · {Math.ceil(photo.size/1024)} Ko · {remotePhotos.some(row=>row.id===photo.id)?'☁ Synchronisée':'📱 Sur cet appareil'}</small>
        <div className="mss-match-evidence-item-actions">
          {urls[photo.id] ? <a href={urls[photo.id]} download={`tournoi-${matchId}-${photo.id}.${photo.mime === 'image/webp' ? 'webp' : 'jpg'}`} className="mss-match-evidence-download">Exporter</a> : null}
          {canManage ? <button type="button" disabled={busy} onClick={()=>void scan(photo)}>Scanner</button> : null}
          {canCloudUpload && !remotePhotos.some(row=>row.id===photo.id) ? <button type="button" disabled={busy} onClick={()=>void cloudAction(()=>syncRemoteMatchPhoto(publicSpectatorId,matchId,photo),canCloudOwner ? 'Photo synchronisée en privé. Tu peux décider séparément de la publier aux spectateurs.' : 'Photo privée déposée. Seul le propriétaire peut la publier.')}>☁ Synchroniser</button> : null}
          {canCaptureLocal ? <button type="button" disabled={busy} aria-label="Supprimer cette photo" onClick={()=>{if(!window.confirm('Supprimer cette photo de ce téléphone ?'))return;setBusy(true);void removeMatchPhoto(tournamentId,matchId,photo.id).then(refresh).catch((err:any)=>setError(String(err?.message||err))).finally(()=>setBusy(false));}}>Supprimer</button> : null}
        </div>
      </div>) : <div className="mss-match-evidence-empty">Aucune photo enregistrée pour cette rencontre.</div>}
    </div>
    {cloudReady ? <section className="mss-match-evidence-cloud" aria-label="Photos synchronisées dans le cloud">
      <div className="mss-match-evidence-cloud-head"><strong>☁ PHOTOS SYNCHRONISÉES</strong><button type="button" disabled={busy} onClick={()=>void refreshRemote().catch(e=>setRemoteError(String(e?.message||e)))}>Actualiser</button></div>
      {remoteError ? <small role="alert" className="mss-match-evidence-error">{remoteError}</small> : null}
      <MatchPhotoAccess publicId={publicSpectatorId} owner={canCloudOwner} role={mediaRole} onRoleChange={setMediaRole} />
      {remotePhotos.length ? <div className="mss-match-evidence-gallery">{remotePhotos.map(photo=><div key={photo.id} className="mss-match-evidence-item">
        {remoteUrls[photo.id] ? <a href={remoteUrls[photo.id]} target="_blank" rel="noopener noreferrer"><img src={remoteUrls[photo.id]} alt={`Justificatif du match ${photo.published?'public':'privé'}`} /></a> : <span>Chargement de la photo…</span>}
        <small>☁ {photo.published?'Visible depuis le QR':'Privée : administrateur uniquement'} · {Math.ceil(photo.size/1024)} Ko</small>
        <div className="mss-match-evidence-item-actions">
          {remoteUrls[photo.id] ? <a href={remoteUrls[photo.id]} download={`tournoi-${matchId}-${photo.id}.${photo.mime === 'image/webp' ? 'webp' : photo.mime === 'image/png' ? 'png' : 'jpg'}`} className="mss-match-evidence-download">Exporter</a> : null}
          {canManage && remoteUrls[photo.id] ? <button type="button" disabled={busy} onClick={()=>void scanRemote(photo)}>Scanner</button> : null}
          {canCloudOwner ? <button type="button" disabled={busy} onClick={()=>{
            if(!photo.published && !window.confirm('Cette photo sera consultable par toute personne ayant le QR spectateur. Vérifie qu’elle ne contient aucune donnée privée. Publier ?'))return;
            void cloudAction(()=>setRemoteMatchPhotoPublished(publicSpectatorId,matchId,photo.id,!photo.published),photo.published?'Photo redevenue privée.':'Photo visible depuis le QR spectateur.');
          }}>{photo.published?'🔒 Rendre privée':'👁 Publier au QR'}</button> : null}
          {canCloudOwner ? <button type="button" disabled={busy} onClick={()=>{
            if(!window.confirm('Supprimer définitivement cette photo synchronisée pour tous les appareils ?'))return;
            void cloudAction(()=>deleteRemoteMatchPhoto(publicSpectatorId,matchId,photo.id),'Photo distante supprimée. La copie locale, si présente, est conservée.');
          }}>Supprimer du cloud</button> : null}
        </div>
      </div>)}</div> : <small>Aucune photo {canCloudPrivateRead?'synchronisée':'publiée'} pour cette rencontre.</small>}
      {canManage && !canCloudPrivateRead ? <small>Pour accéder aux photos privées depuis cet appareil, demande un code d’invitation au propriétaire du tournoi.</small> : null}
    </section> : null}
    <small className="mss-match-evidence-note">Les photos locales restent sur cet appareil. Les codes de collaboration autorisent uniquement les photos ; seul le propriétaire peut les publier au QR. L’OCR propose des valeurs à vérifier, jamais un score validé automatiquement.</small>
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
