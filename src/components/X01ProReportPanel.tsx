import React from 'react';
import type { X01ReportParticipant } from '../lib/x01ReportAvatars';
import type { X01ProMatchReportV1 } from '../lib/x01ProMatchReport';
import tickerX01 from '../assets/tickers/ticker_x01.png';
import { x01DetailColor } from '../lib/x01ReportColors';
import { presentX01ProReport } from '../lib/x01ProReportPresentation';
import './X01ProVisual.css';
import X01PagedContent, { chunks } from './X01PagedContent';

type Props = { reportParticipants?:X01ReportParticipant[]; snapshot?: X01ProMatchReportV1; accent?: string; lang?: string; live?: boolean; unavailableReason?: string; reconstructed?: boolean; onExpandedChange?: (expanded:boolean)=>void };

/** Same report data in the live MATCH tab and the finished/history screen.
 * Export engine is loaded only when requested, to preserve scoring startup. */
export default function X01ProReportPanel({snapshot,reportParticipants,accent='#f6c256',lang='fr',live=false,unavailableReason,reconstructed=false,onExpandedChange}:Props) {
  const fr=lang.toLowerCase().startsWith('fr');
  const tr=(a:string,b:string)=>fr?a:b;
  const [expanded,setExpanded]=React.useState(false);
  const [section,setSection]=React.useState(0);
  const [busy,setBusy]=React.useState(false);
  const [notice,setNotice]=React.useState('');
  const lock=React.useRef(false);
  React.useEffect(()=>{if(!snapshot&&expanded){setExpanded(false);onExpandedChange?.(false);}},[snapshot,expanded,onExpandedChange]);
  const presentation=React.useMemo(()=>{
    if(!snapshot)return undefined;
    const source=snapshot.report;
    const players=source.players.map(p=>{
      const match=reportParticipants?.find(a=>a.id===p.participantId);
      const metrics=match?.metrics??[];
      return {...p,color:match?.color||p.color,avatarUrl:match?.avatarUrl||p.avatarUrl,metrics:[...p.metrics.filter(m=>!metrics.some(x=>x.label===m.label)),...metrics]};
    });
    return presentX01ProReport({...source,players,participantColors:reportParticipants?.map(p=>({id:p.id,name:p.name,color:p.color}))},lang);
  },[snapshot,lang,reportParticipants]);
  const details=presentation?.details?.filter(d=>d.rows.length)||[];
  const current=details[Math.min(section,Math.max(0,details.length-1))];
  const exportPdf=async()=>{
    if(!presentation||lock.current)return;
    lock.current=true;setBusy(true);setNotice('');
    // Capture the report on click, not after the async import: live play may advance.
    const report={...presentation,tickerSrc:tickerX01};
    try {
      const [{exportChallengeResults},{resolveX01ReportAvatar}]=await Promise.all([import('../lib/challengeResultsExport'),import('../lib/x01ReportAvatars')]);
      const players=await Promise.all(report.players.map(async p=>{
        const participant=reportParticipants?.find(a=>a.id===p.participantId);
        return participant?{...p,avatarUrl:await resolveX01ReportAvatar(participant).catch(()=>p.avatarUrl||null)||p.avatarUrl}:p;
      }));
      const result=await exportChallengeResults({...report,players},'pdf');
      setNotice(result.status==='downloaded'?tr('PDF enregistré.','PDF saved.'):result.status==='download-started'?tr('Téléchargement PDF demandé.','PDF download requested.'):result.status==='cancelled'?tr('Export annulé.','Export cancelled.'):tr('Export indisponible sur cet appareil.','Export unavailable on this device.'));
    } catch(error) { console.warn('[X01] PRO report export',error);setNotice(tr('Export PDF impossible.','PDF export failed.')); }
    finally{lock.current=false;setBusy(false);}
  };
  if(!snapshot)return <div className="xpr-note">{unavailableReason||tr(live?'Le rapport sera disponible après une volée validée avec les données compatibles.':'Rapport PRO non enregistré pour cette partie.','PRO report not available for this match.')}</div>;
  return <div className="xpr-panel" style={{'--xpr-accent':accent} as React.CSSProperties}>
    <div className="xpr-actions">
      <button type="button" className="xpr-control" aria-expanded={expanded} onClick={()=>{setExpanded(!expanded);onExpandedChange?.(!expanded);}}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M3 3v18h18M7 17v-6m5 6V7m5 10V4"/></svg>{expanded?tr('MASQUER LE RAPPORT','HIDE REPORT'):tr('RAPPORT PRO','PRO REPORT')}</button>
      <button type="button" className="xpr-control" disabled={busy} onClick={()=>void exportPdf()}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/></svg>{busy?tr('PRÉPARATION…','PREPARING…'):'EXPORT PDF'}</button>
    </div>
    {(!live||snapshot.incomplete||snapshot.estimated)&&<div className="xpr-note">{live?'':reconstructed?tr('Rapport reconstitué depuis l’historique (lecture seule).','Report reconstructed from history (read only).'):tr('Rapport enregistré avec la partie.','Report saved with the match.')}{snapshot.incomplete?tr(' Replay incomplet : données partielles, records et taux indisponibles.','Incomplete replay: partial data; records and rates unavailable.'):''}{snapshot.estimated?tr(' * Score total ou fléchettes complétées : précision limitée.',' * Total-score or padded darts: limited accuracy.'):''}</div>}
    {notice&&<div role="status" className="xpr-note xpr-status">{notice}</div>}
    {expanded&&current&&<>
      <select aria-label={tr('Section du rapport','Report section')} value={Math.min(section,details.length-1)} onChange={e=>setSection(Number(e.target.value))} className="xpr-control xpr-select">{details.map((d,i)=><option key={`${i}-${d.title}`} value={i}>{d.title}</option>)}</select>
      {current.note&&<div className="xpr-note">{current.note}</div>}
      {live?<X01PagedContent fr={fr} key={section} pages={chunks(current.rows,5).map(rows=><div className="xpr-scroll xpr-paged-table"><table><thead><tr>{current.columns.map((col,i)=><th key={i} scope="col">{col}</th>)}</tr></thead><tbody>{rows.map((row,i)=><tr key={i} style={{color:x01DetailColor(presentation?.participantColors??[],current.columns,row,current.title)}}>{row.map((val,j)=><td key={j} style={{color:"inherit"}}>{val}</td>)}</tr>)}</tbody></table></div>)}/>:
      <div className="xpr-scroll" tabIndex={0} role="region" aria-label={current.title}><table>
        <thead><tr>{current.columns.map((col,i)=><th key={i} scope="col">{col}</th>)}</tr></thead>
        <tbody>{current.rows.map((row,i)=><tr key={i} style={{color:x01DetailColor(presentation?.participantColors??[],current.columns,row,current.title)}}>{row.map((val,j)=><td key={j} style={{color:"inherit"}}>{val}</td>)}</tr>)}</tbody>
      </table></div>}
    </>}
  </div>;
}
