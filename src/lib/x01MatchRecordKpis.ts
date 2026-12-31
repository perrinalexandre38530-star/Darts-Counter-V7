import { X01_ACHIEVEMENTS, countAchievementEvents, type X01AchievementMap } from './x01v3/x01Achievements';
import type { X01TvStats } from './x01HistoryTvStats';
import type { projectX01HistoryHighlights } from './x01HistoryHighlights';
export type X01RecordKpi={id:string;playerId:string;fr:string;en:string;value:string};
export function x01MatchRecordKpis(ids:readonly string[], saved:X01AchievementMap|undefined, projection?:ReturnType<typeof projectX01HistoryHighlights>, stats?:X01TvStats):X01RecordKpi[]{
  const result:X01RecordKpi[]=[];
  const observed=countAchievementEvents(projection?.events??[]);
  const push=(id:string,playerId:string,fr:string,en:string,value:number,decimals=0,partial=false)=>{if(Number.isFinite(value)&&value>0)result.push({id,playerId,fr,en,value:value.toFixed(decimals)+(partial?"+":"")});};
  // Each achievement appears only once per player. Saved and replay evidence can overlap.
  for(const d of X01_ACHIEVEMENTS){
    // The individual high scores remain in Power/Rounds; one aggregate avoids a tile for every score.
    if(!['nine','bigFish','max180','tripleBull'].includes(d.id))continue;
    for(const pid of ids){
      const count=Math.max(saved?.[pid]?.[d.id]??0,observed[pid]?.[d.id]??0,d.id==='max180'?(stats?.players[pid]?.core?.t180??0):0);
      push(d.id,pid,d.id==='max180'?'180 réalisés':d.id==='nine'?'9-DARTER':d.fr,d.id==='max180'?'180s hit':d.id==='nine'?'9-DARTER':d.en,count,0,!!projection&&(!stats?.complete||!projection.covered)&&count>(saved?.[pid]?.[d.id]??0));
    }
  }
  if(!stats?.complete)return result;
  // Match records are not career records. Keep ties as separate owners and skip missing data.
  const best=(id:string,fr:string,en:string,get:(p:NonNullable<X01TvStats['players'][string]>)=>number|undefined,low=false,decimals=0)=>{
    const entries=ids.flatMap(pid=>{const p=stats.players[pid];const v=p?get(p):undefined;return typeof v==='number'&&Number.isFinite(v)&&v>0?[{pid,v}]:[];});
    if(!entries.length)return;
    const value=(low?Math.min:Math.max)(...entries.map(e=>e.v));
    for(const e of entries.filter(e=>e.v===value))push(id,e.pid,fr,en,e.v,decimals);
  };
  best('bestCO','Meilleur finish','Best checkout',p=>p.core?.bestCO);
  if(ids.every(pid=>!stats.players[pid]?.estimatedOpening))best('best9','Meilleur First 9 · pts','Best first 9 · pts',p=>p.estimatedOpening?undefined:p.bestFirst9);
  if(!stats.teams){
    if(ids.every(pid=>stats.players[pid]?.exactWinningLegs===stats.players[pid]?.wonLegs))best('fastLeg','Leg le plus rapide · fl.','Fastest leg · darts',p=>p.bestWinningDarts,true);
    best('legStreak','Série de legs','Leg win streak',p=>p.longestWinStreak);
  }
  if(ids.every(pid=>stats.players[pid]?.legAverages?.length===stats.legs&&stats.players[pid]?.legAverages?.every(v=>v!==undefined)))best('bestLegAvg','Meilleure moyenne leg','Best leg average',p=>p.bestLegAverage,false,2);
  for(const pid of ids){const p=stats.players[pid];if(!p)continue;
    push('140range',pid,'Volées 140–179','Visits 140–179',p.core?.t140??0);
    push('co100',pid,'Finishes 100+','100+ checkouts',p.checkouts100??0);
  }
  return result;
}
