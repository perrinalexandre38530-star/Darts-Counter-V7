import React from 'react';
import type { X01ProMatchReportV1 } from '../lib/x01ProMatchReport';
import tickerX01 from '../assets/tickers/ticker_x01.png';

type Props = { snapshot?: X01ProMatchReportV1; accent?: string; lang?: string; live?: boolean; unavailableReason?: string };

/** Same report data in the live MATCH tab and the finished/history screen.
 * Export engine is loaded only when requested, to preserve scoring startup. */
export default function X01ProReportPanel({snapshot,accent='#f6c256',lang='fr',live=false,unavailableReason}:Props) {
  const fr=lang.toLowerCase().startsWith('fr');
  const tr=(a:string,b:string)=>fr?a:b;
  const [expanded,setExpanded]=React.useState(false);
  const [section,setSection]=React.useState(0);
  const [busy,setBusy]=React.useState(false);
  const [notice,setNotice]=React.useState('');
  const lock=React.useRef(false);
  const details=snapshot?.report.details?.filter(d=>d.rows.length)||[];
  const current=details[Math.min(section,Math.max(0,details.length-1))];
  const action:React.CSSProperties={border:`1px solid ${accent}`,color:accent,background:'rgba(255,255,255,.035)',fontSize:11,fontWeight:900,borderRadius:11,padding:'9px 10px',cursor:'pointer',minHeight:36};
  const exportPdf=async()=>{
    if(!snapshot||lock.current)return;
    lock.current=true;setBusy(true);setNotice('');
    // Capture the report on click, not after the async import: live play may advance.
    const report={...snapshot.report,tickerSrc:tickerX01};
    try {
      const {exportChallengeResults}=await import('../lib/challengeResultsExport');
      const result=await exportChallengeResults(report,'pdf');
      setNotice(result.status==='downloaded'?tr('PDF enregistré.','PDF saved.'):result.status==='download-started'?tr('Téléchargement PDF demandé.','PDF download requested.'):result.status==='cancelled'?tr('Export annulé.','Export cancelled.'):tr('Export indisponible sur cet appareil.','Export unavailable on this device.'));
    } catch(error) { console.warn('[X01] PRO report export',error);setNotice(tr('Export PDF impossible.','PDF export failed.')); }
    finally{lock.current=false;setBusy(false);}
  };
  if(!snapshot)return <div style={{textAlign:'center',color:'#aeb6c3',fontSize:11,lineHeight:1.45,padding:'6px 0'}}>{unavailableReason||tr(live?'Le rapport sera disponible après une volée validée avec les données compatibles.':'Rapport PRO non enregistré pour cette partie.','PRO report not available for this match.')}</div>;
  return <div style={{display:'grid',gap:8,minWidth:0,color:'inherit'}}>
    <div style={{display:'flex',gap:6,flexWrap:'wrap'}}>
      <button type="button" style={{...action,flex:'1 1 120px'}} aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>{expanded?tr('MASQUER LE RAPPORT','HIDE REPORT'):tr('VOIR LE RAPPORT PRO','VIEW PRO REPORT')}</button>
      <button type="button" style={{...action,flex:'1 1 120px'}} disabled={busy} onClick={()=>void exportPdf()}>{busy?tr('PRÉPARATION…','PREPARING…'):'EXPORT PDF'}</button>
    </div>
    <div style={{fontSize:10,textAlign:'center',color:'#aeb6c3'}}>{live?tr('Instantané des volées validées.','Snapshot of completed visits.'):tr('Rapport enregistré avec la partie.','Report saved with the match.')}{snapshot.incomplete?tr(' Replay incomplet : données partielles, records et taux indisponibles.','Incomplete replay: partial data; records and rates unavailable.'):''}{snapshot.estimated?tr(' * Score total ou fléchettes complétées : précision limitée.',' * Total-score or padded darts: limited accuracy.'):''}</div>
    {notice&&<div role="status" style={{fontSize:11,textAlign:'center',color:accent}}>{notice}</div>}
    {expanded&&current&&<>
      <select aria-label={tr('Section du rapport','Report section')} value={Math.min(section,details.length-1)} onChange={e=>setSection(Number(e.target.value))} style={{...action,width:'100%',background:'#141922',fontSize:12,color:accent,textAlign:'center'}}>{details.map((d,i)=><option key={`${i}-${d.title}`} value={i}>{d.title}</option>)}</select>
      {current.note&&<div style={{fontSize:11,textAlign:'center',color:'#aeb6c3'}}>{current.note}</div>}
      <div style={{overflowX:'auto',maxWidth:'100%'}}><table style={{width:'100%',borderCollapse:'collapse',fontSize:11,textAlign:'center',fontVariantNumeric:'tabular-nums'}}>
        <thead><tr>{current.columns.map((col,i)=><th key={i} scope="col" style={{padding:'7px 6px',background:'#171c25',color:accent,whiteSpace:'normal',minWidth:i===0?62:46}}>{col}</th>)}</tr></thead>
        <tbody>{current.rows.map((row,i)=><tr key={i} style={{borderBottom:'1px solid #ffffff14',background:i%2?'#ffffff04':'transparent'}}>{row.map((val,j)=><td key={j} style={{padding:'7px 6px',fontWeight:j===0?850:650,overflowWrap:'anywhere'}}>{val}</td>)}</tr>)}</tbody>
      </table></div>
    </>}
  </div>;
}
