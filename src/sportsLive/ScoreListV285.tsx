import React from 'react';
import type {DartsLiveResult,DartsLiveMatch} from '../dartsLive/types';
import CompactScoreCard,{CompactCompetition} from './CompactScoreCard';
import {belongsToSport} from './sportIsolation';
import {hasCompleteResult} from './liveDataQuality';
import './scoreListV285.css';
import {scoreCategory,selectScoreRows,type ScoreView} from './scoreDisplayModelV288';
const norm=(s:unknown)=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
function dateLabel(s:string,lang:string){const d=new Date(s.length===10?s+'T12:00:00Z':s);return Number.isFinite(d.getTime())?d.toLocaleDateString(lang,{weekday:'short',day:'numeric',month:'short',year:'numeric'}):'Date non communiquée';}
export function ScoresV285({sport,lang,rows,loading,error,reason,refresh,limit=30}:{sport:string;lang:string;rows:DartsLiveResult[];loading:boolean;error?:string|null;reason?:string|null;refresh:()=>void;limit?:number}){
 const [query,setQuery]=React.useState('');const [shown,setShown]=React.useState(limit);const [mode,setMode]=React.useState<ScoreView>('selection');
 const valid=React.useMemo(()=>rows.filter(r=>belongsToSport(r,sport)&&hasCompleteResult(r)).sort((a,b)=>String(b.playedOn||'').localeCompare(String(a.playedOn||''))),[rows,sport]);
 const matched=React.useMemo(()=>valid.filter(r=>norm([r.competition,r.winner?.name,r.loser?.name,r.playedOn,r.sourceName,r.competitionMeta?.countryName,r.competitionMeta?.countryCode,r.competitionMeta?.regionLabel].join(' ')).includes(norm(query))),[valid,query]);
 const filtered=React.useMemo(()=>selectScoreRows(matched,mode),[matched,mode]);
 const archiveCount=valid.filter(r=>r.verifiedArchiveOn).length;
 const options:[ScoreView,string][]=[['selection','Sélection'],['all','Tous'],['major','Grands circuits'],['semi','Semi-pro'],['clubs','Clubs / amateurs']];
 const grouped=new Map<string,{day:string;name:string;country?:string|null;logo?:string|null;rows:DartsLiveResult[]}>();
 for(const row of filtered.slice(0,shown)){const day=String(row.playedOn||'').slice(0,10),name=row.competition||'Compétition non indiquée',country=row.competitionMeta?.countryCode;const key=JSON.stringify([day,name,country]);if(!grouped.has(key))grouped.set(key,{day,name,country,logo:row.competitionMeta?.logoUrl,rows:[]});grouped.get(key)!.rows.push(row);}
 let lastDay:string|undefined;
 return <div className="msc-v285-list">
  {valid.length>0&&<div className="msc-v285-search"><input type="search" value={query} onChange={e=>{setQuery(e.target.value);setShown(limit);}} placeholder="Joueur, équipe, compétition…" aria-label="Filtrer les résultats"/><span>{filtered.length} scores</span></div>}
  {valid.length>0&&<><div className="msc-v288-levels" role="group" aria-label="Niveau de compétition">{options.map(([id,label])=><button type="button" key={id} aria-pressed={mode===id} onClick={()=>{setMode(id);setShown(limit);}}>{label}{id!=="selection"&&id!=="all"?` · ${matched.filter(r=>scoreCategory(r)===id).length}`:""}</button>)}</div>{archiveCount>0&&<small className="msc-v288-archive">{archiveCount} résultats d’archive vérifiés · dates de rencontre conservées · non LIVE</small>}</>}
  {!valid.length&&<div className="msc-v285-empty" role="status"><strong>{loading?'Chargement des scores…':'Aucun score reçu'}</strong>{!loading&&<><small>{error?'Connexion au serveur indisponible.': reason || 'Aucune rencontre chiffrée disponible pour cette discipline.'}</small><button type="button" onClick={refresh}>Réessayer</button></>}</div>}
  {!!valid.length&&!filtered.length&&<p className="msc-v285-empty">Aucun résultat pour ce niveau ou cette recherche. Les niveaux non confirmés restent dans Tous.</p>}
  {Array.from(grouped.entries()).map(([key,g])=>{const showDay=g.day!==lastDay;lastDay=g.day;return <React.Fragment key={key}>{showDay&&<h3 className="msc-v285-day">{dateLabel(g.day,lang)}</h3>}<div className="msc-v285-group"><CompactCompetition sport={sport} name={g.name} country={g.country} logo={g.logo}/>{g.rows.map(r=><CompactScoreCard key={`${r.sourceName}:${r.id}`} sport={sport} competition={g.name} players={[r.winner,r.loser]} status="result" date={dateLabel(g.day,lang)} round={r.round} sourceName={r.sourceName} sourceUrl={r.sourceUrl} verifiedArchiveOn={r.verifiedArchiveOn} showCompetition={false}/>)}</div></React.Fragment>})}
  {shown<filtered.length&&<button className="msc-v285-more" type="button" onClick={()=>setShown(n=>n+limit)}>Afficher plus de résultats</button>}
 </div>;
}
export function LiveV285({sport,lang,rows}:{sport:string;lang:string;rows:DartsLiveMatch[]}){return <div className="msc-v285-list">{rows.filter(r=>belongsToSport(r,sport)).map(r=><CompactScoreCard key={`${r.sourceName}:${r.id}`} sport={sport} competition={r.competition} country={r.competitionMeta?.countryCode} players={r.players} status="live" date={r.startsAt?new Date(r.startsAt).toLocaleTimeString(lang,{hour:'2-digit',minute:'2-digit'}):undefined} round={r.round} sourceName={r.sourceName} sourceUrl={r.sourceUrl}/>)}</div>}
