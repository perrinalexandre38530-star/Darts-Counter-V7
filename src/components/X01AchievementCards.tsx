import { canonicalX01ParticipantRows } from "../lib/x01CanonicalIndexV2";
import React from 'react';
import { createPortal } from 'react-dom';
import { X01_ACHIEVEMENTS, mergeAchievementCounts, type AchievementEvent, type X01AchievementCounts, type X01AchievementMap } from '../lib/x01v3/x01Achievements';
import { readCanonicalX01IndexV2, ensureCanonicalX01IndexV2, resolveCanonicalX01ProfileId } from '../lib/x01CanonicalIndexStoreV2';
import { useLang } from '../contexts/LangContext';
import ProfileAvatar from './ProfileAvatar';
import { x01MatchRecordKpis, type X01RecordKpi } from '../lib/x01MatchRecordKpis';
import { achievementArt } from './x01AchievementArt';
import './X01AchievementCards.css';



export function X01AchievementOverlay({events,playerName}:{events:AchievementEvent[];playerName:string}) {
  const success=events.filter(e=>e.id!=='nineMiss');
  if(!success.length||typeof document==='undefined')return null;
  const primary=success.find(e=>e.id==='nine')??success.find(e=>e.id==='bigFish')??success[0]!;
  const def=X01_ACHIEVEMENTS.find(d=>d.id===primary.id)!;
  const title=primary.id==='highCheckout'?`${primary.score} FINISH`:def.title;
  const extra=success.filter(e=>e!==primary).map(e=>X01_ACHIEVEMENTS.find(d=>d.id===e.id)?.title).filter(Boolean);
  return createPortal(<div className="x01-achievement-overlay" role="status" aria-live="polite">
    <div className="x01-achievement-sticker" style={{'--achievement-color':def.color} as React.CSSProperties}>
      <img src={achievementArt[primary.id]} alt={title} draggable={false}/>
      <div className="x01-achievement-copy">
        <small>{playerName}</small>{primary.id==='highCheckout'&&<strong>{title}</strong>}
        {extra.length>0&&<span>{extra.join(' · ')}</span>}
      </div>
    </div>
  </div>,document.body);
}

export function X01AchievementPanel({counts,covered,compact=false}:{counts:X01AchievementCounts;covered:boolean;compact?:boolean}) {
  const {lang}=useLang();const fr=lang==='fr';
  if(!covered)return null;
  const attempts=(counts.nine??0)+(counts.nineMiss??0);
  const defs=X01_ACHIEVEMENTS.filter(d=>d.id!=='nine'&&d.id!=='nineMiss'&&(!compact||!!counts[d.id]));
  if(compact&&!attempts&&!defs.length)return null;
  return <section className="x01-achievement-panel">
    <header>{fr?'Exploits X01 · records':'X01 highlights · records'}</header>
    <div className="x01-achievement-grid">
      {(!compact||attempts>0)&&<div className="x01-achievement-stat x01-achievement-nine">
        <span>9-DARTER</span><strong>{counts.nine??0} / {attempts}</strong>
        <small>{fr?'Réussis':'Hit'} · {counts.nineMiss??0} {fr?'manqués':'missed'}{attempts?' · '+Math.round(100*(counts.nine??0)/attempts)+' %':''}</small>
      </div>}
      {defs.map(d=><div key={d.id} className="x01-achievement-stat" style={{'--achievement-color':d.color} as React.CSSProperties}><span>{fr?d.fr:d.en}</span><strong>{counts[d.id]??0}</strong></div>)}
    </div>
    {!compact&&<small className="x01-achievement-note">{fr?'Parties documentées uniquement. Un 9-darter = tentative réelle au début de la 3e volée.':'Documented matches only. A 9-darter attempt requires a possible checkout at the start of visit three.'}</small>}
  </section>;
}
export function X01MatchAchievementPanel({map,players,records,compact=false}:{map?:X01AchievementMap;players?:readonly {id:string;name?:string;matchColor?:string;medallionProfile?:any;avatarDataUrl?:string|null;avatarUrl?:string|null}[];records?:readonly X01RecordKpi[];compact?:boolean}) {
  const {lang}=useLang();const fr=lang.toLowerCase().startsWith('fr');
  if(!players?.length)return null;
  const items=records??x01MatchRecordKpis(players.map(p=>p.id),map);
  if(!items.length)return null;
  return <section className={`x01-match-records ${compact?'compact':''}`} aria-label={fr?'Exploits et records du match':'Match highlights and records'}>
    <h4>{fr?'Exploits & records':'Highlights & records'}</h4>
    <div className="x01-match-records-grid">{items.map(item=>{
      const player=players.find(p=>p.id===item.playerId);
      if(!player)return null;
      const color=player.matchColor||'var(--dc-accent,#f6c256)';
      return <div key={item.playerId+':'+item.id} className="x01-match-record" style={{'--record-player':color} as React.CSSProperties} title={`${player.name??player.id} · ${fr?item.fr:item.en}`} aria-label={`${player.name??player.id} · ${fr?item.fr:item.en} : ${item.value}`}>
        <div className="x01-match-record-main"><ProfileAvatar profile={player.medallionProfile||player} size={compact?25:32} noFrame showStars={false} loading="eager"/><strong>{item.value}</strong></div>
        <span className="x01-match-record-label">{fr?item.fr:item.en}</span>
      </div>;
    })}</div>
  </section>;
}
export function X01ProfileAchievementPanel({profileId}:{profileId?:string|null}) {
  const {lang}=useLang();
  const [revision,setRevision]=React.useState(0);
  React.useEffect(()=>{
    ensureCanonicalX01IndexV2('x01-achievements');
    const update=()=>setRevision(v=>v+1);
    window.addEventListener('dc-x01-canonical-index-ready',update);
    window.addEventListener('dc-x01-canonical-updated',update);
    return ()=>{window.removeEventListener('dc-x01-canonical-index-ready',update);window.removeEventListener('dc-x01-canonical-updated',update);};
  },[]);
  const result=React.useMemo(()=>{
    const pid=resolveCanonicalX01ProfileId(profileId);
    if(!pid)return {covered:false,counts:{},documented:0,total:0};
    const observations=canonicalX01ParticipantRows(readCanonicalX01IndexV2()?.index.matches??[],pid);
    const rows=observations.flatMap(({player})=>player.achievements?[player.achievements]:[]);
    return {covered:rows.length>0,counts:mergeAchievementCounts(rows),documented:rows.length,total:observations.length};
  },[profileId,revision]);
  if(!profileId)return null;
  if(!result.covered)return <div className="x01-achievement-panel x01-achievement-note">{lang==='fr'?'Exploits X01 : aucune statistique détaillée disponible.':'X01 highlights: no documented statistics available.'}</div>;
  return <><X01AchievementPanel {...result}/><small className="x01-achievement-note">{result.documented}/{result.total} {lang==='fr'?'parties documentées':'documented matches'}</small></>;
}
