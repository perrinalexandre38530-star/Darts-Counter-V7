import React from 'react';
import { createPortal } from 'react-dom';
import { X01_ACHIEVEMENTS, mergeAchievementCounts, type AchievementEvent, type X01AchievementCounts, type X01AchievementMap } from '../lib/x01v3/x01Achievements';
import { readCanonicalX01IndexV2, ensureCanonicalX01IndexV2, resolveCanonicalX01ProfileId } from '../lib/x01CanonicalIndexStoreV2';
import { useLang } from '../contexts/LangContext';
import nineArt from '../assets/x01-achievements/nine.webp';
import bigFishArt from '../assets/x01-achievements/bigFish.webp';
import max180Art from '../assets/x01-achievements/max180.webp';
import score177Art from '../assets/x01-achievements/score177.webp';
import score174Art from '../assets/x01-achievements/score174.webp';
import score171Art from '../assets/x01-achievements/score171.webp';
import score170Art from '../assets/x01-achievements/score170.webp';
import score162Art from '../assets/x01-achievements/score162.webp';
import tripleBullArt from '../assets/x01-achievements/tripleBull.webp';
import highCheckoutArt from '../assets/x01-achievements/highCheckout.webp';
import score150Art from '../assets/x01-achievements/score150.webp';
import score151Art from '../assets/x01-achievements/score151.webp';
import score152Art from '../assets/x01-achievements/score152.webp';
import score153Art from '../assets/x01-achievements/score153.webp';
import score154Art from '../assets/x01-achievements/score154.webp';
import score155Art from '../assets/x01-achievements/score155.webp';
import score156Art from '../assets/x01-achievements/score156.webp';
import score157Art from '../assets/x01-achievements/score157.webp';
import score158Art from '../assets/x01-achievements/score158.webp';
import score159Art from '../assets/x01-achievements/score159.webp';
import score160Art from '../assets/x01-achievements/score160.webp';
import score161Art from '../assets/x01-achievements/score161.webp';
import score164Art from '../assets/x01-achievements/score164.webp';
import score165Art from '../assets/x01-achievements/score165.webp';
import score167Art from '../assets/x01-achievements/score167.webp';
import score168Art from '../assets/x01-achievements/score168.webp';
import './X01AchievementCards.css';

const achievementArt = {nine:nineArt,bigFish:bigFishArt,max180:max180Art,score177:score177Art,score174:score174Art,score171:score171Art,score170:score170Art,score162:score162Art,tripleBull:tripleBullArt,highCheckout:highCheckoutArt,nineMiss:nineArt,score150:score150Art,score151:score151Art,score152:score152Art,score153:score153Art,score154:score154Art,score155:score155Art,score156:score156Art,score157:score157Art,score158:score158Art,score159:score159Art,score160:score160Art,score161:score161Art,score164:score164Art,score165:score165Art,score167:score167Art,score168:score168Art};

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
export function X01MatchAchievementPanel({map,players}:{map:X01AchievementMap|undefined;players?:readonly {id:string;name?:string}[]}) {
  if(!map)return null;
  return <>{<X01AchievementPanel counts={mergeAchievementCounts(Object.values(map))} covered compact/>}
    {players&&players.length>1&&players.map(p=>map[p.id]&&Object.keys(map[p.id]).length>0?<div key={p.id} className="x01-achievement-player"><b>{p.name??p.id}</b><X01AchievementPanel counts={map[p.id]} covered compact/></div>:null)}</>;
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
    if(!pid)return {covered:false,counts:{}};
    const rows:X01AchievementCounts[]=[];
    const seen=new Set<string>();
    for(const match of readCanonicalX01IndexV2()?.index.matches??[]){
      if(!['finished','completed','done','ended'].includes(match.status)||seen.has(match.matchId))continue;
      const player=match.participants.find(p=>p.canonicalProfileId===pid&&p.achievements!==undefined);
      if(!player?.achievements)continue;
      rows.push(player.achievements);seen.add(match.matchId);
    }
    return {covered:rows.length>0,counts:mergeAchievementCounts(rows)};
  },[profileId,revision]);
  if(!profileId)return null;
  if(!result.covered)return <div className="x01-achievement-panel x01-achievement-note">{lang==='fr'?'Exploits X01 : aucune statistique détaillée disponible.':'X01 highlights: no documented statistics available.'}</div>;
  return <X01AchievementPanel {...result}/>;
}
