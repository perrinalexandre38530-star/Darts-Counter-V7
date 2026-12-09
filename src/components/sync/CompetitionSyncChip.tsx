import React from 'react';
import { getAccountScopeId } from '../../lib/accountScope';
import { getCompetitionSyncStatus, COMPETITION_SYNC_STATUS_EVENT, COMPETITION_SYNC_FORCE_EVENT } from '../../lib/tournaments/competitionAccountSync';
import { claimUnownedLocalCompetitions, exportCompetitionSyncRecovery } from '../../lib/tournaments/storeLocal';
import { saveJsonStringToDevice } from '../../lib/nativeJsonFileTransfer';

export default function CompetitionSyncChip() {
  const [status,setStatus] = React.useState(getCompetitionSyncStatus);
  const [expanded,setExpanded] = React.useState(false);
  const [notice,setNotice] = React.useState('');
  React.useEffect(() => {
    const change = () => setStatus(getCompetitionSyncStatus());
    window.addEventListener(COMPETITION_SYNC_STATUS_EVENT,change);
    change();
    return () => window.removeEventListener(COMPETITION_SYNC_STATUS_EVENT,change);
  },[]);
  const sync = () => window.dispatchEvent(new Event(COMPETITION_SYNC_FORCE_EVENT));
  const claim = async () => {
    const uid = getAccountScopeId();
    if (!uid || status.userId !== uid) return;
    if (!window.confirm('Rattacher au compte connecté toutes les anciennes compétitions locales sans propriétaire identifié ? Confirme uniquement si elles t’appartiennent.')) return;
    try { await claimUnownedLocalCompetitions(uid); setNotice('Rattachement terminé.'); sync(); }
    catch (e:any) { setNotice(String(e?.message || e)); }
  };
  const recover = async () => {
    const uid = getAccountScopeId();
    if (!uid) return;
    try {
      const rows = await exportCompetitionSyncRecovery(uid);
      if (!rows.length) { setNotice('Aucune version locale divergente conservée.'); return; }
      const result = await saveJsonStringToDevice(JSON.stringify({version:1,competitions:rows}),`mss-competition-recovery-${Date.now()}.json`);
      if (result.cancelled) return;
      if (!result.ok) throw new Error("Export non confirmé");
      setNotice('Versions divergentes exportées.');
    } catch (e:any) { setNotice(String(e?.message || e)); }
  };
  const color = status.state === 'synced' ? '#7fe2a9' : status.state === 'syncing' ? '#4fb4ff' : status.state === 'limited' || status.state === 'error' ? '#ffb36b' : '#aaa';
  const title = ({idle:'SYNC COMPTE · EN ATTENTE',synced:'SYNC COMPTE · À JOUR',syncing:'SYNC COMPTE · EN COURS',offline:'SYNC COMPTE · HORS LIGNE',limited:'SYNC COMPTE · À VÉRIFIER',error:'SYNC COMPTE · EN ATTENTE'})[status.state];
  const style:React.CSSProperties = {border:`1px solid ${color}55`,borderRadius:10,background:'rgba(0,0,0,.24)',color,padding:'5px 9px',fontSize:10,fontWeight:800,cursor:'pointer'};
  return <div style={{marginTop:8,textAlign:'center'}}>
    <button type="button" style={style} onClick={()=>setExpanded(v=>!v)} aria-expanded={expanded} title={status.message}>↻ {title}</button>
    {expanded && <div style={{marginTop:6,display:'grid',gap:6,fontSize:11,lineHeight:1.35}}>
      <span role="status">{status.message}</span>
      <div style={{display:'flex',flexWrap:'wrap',justifyContent:'center',gap:5}}>
        <button type="button" style={style} onClick={sync}>Synchroniser maintenant</button>
        {!!status.unclaimed && <button type="button" style={style} onClick={()=>void claim()}>Rattacher les anciennes ({status.unclaimed})</button>}
        <button type="button" style={style} onClick={()=>void recover()}>Exporter versions divergentes</button>
      </div>
      {notice && <span role="status">{notice}</span>}
    </div>}
  </div>;
}
