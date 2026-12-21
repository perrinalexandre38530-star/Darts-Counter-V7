import React from 'react';
import {useBridgeCombinedX01} from './BridgeCombinedStats';
import type {BridgeX01Filter} from '../../lib/matchConnect/historyCombinedStats';
import './bridgeWorkspace.css';
const segments=[20,1,18,4,13,6,10,15,2,17,3,19,7,16,8,11,14,9,12,5];
const colors=['#47B5FF','#FF6FB5','#FF9F43'];
/** Only aggregate counts go into this graph. Never synthesize Dart objects for the radar. */
export function BridgeImpactGraph({profileId,offlineProfileId,filter,nativeGraph}:{profileId?:string|null;offlineProfileId?:string|null;filter:BridgeX01Filter;nativeGraph:React.ReactNode}){
 const {result,scope}=useBridgeCombinedX01(profileId,offlineProfileId,filter);
 const [source,setSource]=React.useState<'native'|'combined'|'external'>(nativeGraph==null?'external':'native');
 const [expanded,setExpanded]=React.useState(false);
 React.useEffect(()=>{setSource(nativeGraph==null?'external':'native');setExpanded(false);},[scope,nativeGraph==null]);
 if(!result)return <>{nativeGraph}</>;
 const r=result.ready?result.totals:null;
 const hits=source==='external'?r?.externalSectorHits:r?.sectorHits;
 const coverage=source==='external'?r?.externalSectorMatches:r?.sectorMatches;
 const reports=source==='external'?r?.externalSectorReports:r?.sectorReports;
 const rows=segments.map(n=>({label:String(n),keys:[`S${n}`,`D${n}`,`T${n}`]})).concat([{label:'BULL',keys:['25','50']},{label:'MISS',keys:['0']}]);
 const max=Math.max(1,...rows.map(row=>row.keys.reduce((n,k)=>n+(hits?.[k]??0),0)));
 return <div className="mss-bridge-workspace">
 {nativeGraph==null&&<strong>Hits par segment · imports X01</strong>}
 <div className="mss-impact-sources" role="group" aria-label="Sources des impacts">
 {([['native','MSS'],['combined','MSS + imports'],['external','Imports']] as const).map(([v,label])=><button type="button" aria-pressed={source===v} onClick={()=>setSource(v)} key={v}>{label}</button>)}
 </div>
 {source==='native'?(nativeGraph??<small>Aucun impact MSS pour cette sélection.</small>):!r?<small role="status">Index X01 en cours de chargement.</small>:<>
 <small>{reports??0} rapport(s) avec impacts · {source==='external'?r.externalCount:r.played} parties retenues. Filtres X01 actifs.</small>
 {filter.variant&&filter.variant!=='all'&&<small>Les imports ne déclarent pas la variante : exclus avec ce filtre.</small>}
 {r.possibleOverlap>0&&<small>{r.possibleOverlap} import(s) potentiellement en doublon écarté(s).</small>}
 {Object.keys(hits||{}).length===0?<small>Aucun impact documenté pour cette sélection.</small>:<>
 <div className="mss-impact-grid">
 {rows.map(row=>{
  const vals=row.keys.map(k=>hits?.[k]),sum=vals.reduce<number>((n,v)=>n+(v??0),0),any=vals.some(v=>v!==undefined);
  const title=row.keys.map((k,i)=>`${k}: ${vals[i]===undefined?'—':vals[i]} (${coverage?.[k]??0} rapports)`).join(' · ');
  return <div key={row.label} className="mss-impact-cell" title={title} aria-label={title}>
   <small>{any?sum:'—'}{any&&vals.some(v=>v===undefined)?'*':''}</small>
   <div className="mss-impact-bar">{vals.map((v,i)=><span key={row.keys[i]} style={{height:`${(v??0)/max*100}%`,background:row.label==='MISS'?'#9ca3af':colors[i]}}/>)}</div>
   <b>{row.label}</b>
  </div>;
 })}
 </div>
 <div className="mss-impact-legend">{['S / 25','D / 50','T','MISS'].map((l,i)=><span key={l}><i style={{background:i===3?'#9ca3af':colors[i]}}/>{l}</span>)}</div>
 <small>— inconnu · * secteur partiellement documenté. Totaux observés uniquement.</small>
 <button type="button" className="mss-bridge-action" aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>{expanded?'Masquer les valeurs':'Valeurs et couverture'}</button>
 {expanded&&<div className="mss-impact-values">{rows.map(row=><div key={row.label}><b>{row.label}</b>{row.keys.map(k=><small key={k}>{k}: {hits?.[k]??'—'} · {coverage?.[k]??0} rapport(s)</small>)}</div>)}</div>}
 </>}
 <small>Le radar de précision reste MSS : les imports ne fournissent pas de coordonnées de tir.</small>
 </>}
 </div>;
}
