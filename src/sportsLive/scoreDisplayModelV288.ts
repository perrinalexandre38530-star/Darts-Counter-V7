import type {DartsLiveResult} from '../dartsLive/types';
import {sourceTextKey} from './sourceResultsKey';
export type ScoreView='selection'|'all'|'major'|'semi'|'clubs';
export function scoreCategory(row:DartsLiveResult):'major'|'semi'|'clubs'|'other'{
 const l=row.competitionMeta?.level;return l==='elite'||l==='pro'?'major':l==='semi_pro'?'semi':l==='amateur'||l==='grassroots'?'clubs':'other';
}
export function scoreCompetitionKey(row:DartsLiveResult){return JSON.stringify([sourceTextKey(row.competition),row.competitionMeta?.countryCode||'']);}
export function selectScoreRows(rows:DartsLiveResult[],view:ScoreView):DartsLiveResult[]{
 const sorted=[...rows].sort((a,b)=>String(b.playedOn||'').localeCompare(String(a.playedOn||'')));
 if(view==='all')return sorted;
 if(view!=='selection')return sorted.filter(r=>scoreCategory(r)===view);
 // Each competition gets a first block before any one league can monopolize the screen.
 const groups=new Map<string,DartsLiveResult[]>();for(const r of sorted){const k=scoreCompetitionKey(r);const group=groups.get(k)||[];group.push(r);groups.set(k,group);}
 const queues={major:[] as DartsLiveResult[][],semi:[] as DartsLiveResult[][],clubs:[] as DartsLiveResult[][],other:[] as DartsLiveResult[][]};
 for(const g of groups.values())queues[scoreCategory(g[0])].push(g);
 const ordered:DartsLiveResult[][]=[];while(Object.values(queues).some(q=>q.length)){for(const k of ['major','clubs','semi','other'] as const){const g=queues[k].shift();if(g)ordered.push(g);}}
 const out:DartsLiveResult[]=[];for(let i=0;i<ordered.reduce((m,g)=>Math.max(m,g.length),0);i+=3){for(const g of ordered)out.push(...g.slice(i,i+3));}return out;
}
