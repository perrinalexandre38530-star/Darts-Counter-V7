import React from 'react';
import type {ChallengeLeaderboardRow} from '../../lib/challengeLeaderboard';
export function onlineFlag(country?:string|null){const code=(country||'').toUpperCase();return /^[A-Z]{2}$/.test(code)?String.fromCodePoint(...Array.from(code,c=>127397+c.charCodeAt(0))):'';}
export function ChallengeOnlinePodium({rows,unit,onSelect}:{rows:ChallengeLeaderboardRow[];unit:string;onSelect:(r:ChallengeLeaderboardRow)=>void}){
 return <div className="mss-online-podium" aria-label="Podium">{[2,1,3].map(rank=>{const r=rows.find(x=>x.rank===rank);return r?<button key={rank} data-rank={rank} onClick={()=>onSelect(r)}>{r.avatarUrl?<img src={r.avatarUrl} alt=""/>:<i>{r.displayName.slice(0,1).toUpperCase()}</i>}<b>{onlineFlag(r.countryCode)} {r.displayName}</b><strong>{r.score} <small>{unit}</small></strong><span>#{rank}</span></button>:<div key={rank}/>})}</div>;
}
export function ChallengeOnlineCompare({rows,unit,onClear}:{rows:ChallengeLeaderboardRow[];unit:string;onClear:()=>void}){
 const metrics:[string,(r:ChallengeLeaderboardRow)=>string][]=[['Résultat',r=>`${r.score} ${unit}`],['Rang',r=>`#${r.rank}`],['Précision',r=>`${r.accuracy.toFixed(1)} %`],['Fléchettes',r=>String(r.darts)],['Meilleure série',r=>String(r.bestStreak)],...(rows.some(r=>r.tieBreakPoints!=null)?[['Départage secteurs',(r:ChallengeLeaderboardRow)=>String(r.tieBreakPoints??'—')] as [string,(r:ChallengeLeaderboardRow)=>string]]:[]),['Tentatives',r=>String(r.playedCount)]];
 return <section className="mss-online-comparison"><header><b>COMPARAISON</b><button onClick={onClear} aria-label="Fermer la comparaison">×</button></header>{rows.length===1?<p>Sélectionnez un deuxième joueur avec ⇄.</p>:<table><thead><tr><th>Performance</th>{rows.map(r=><th key={r.userId}>{onlineFlag(r.countryCode)} {r.displayName}</th>)}</tr></thead><tbody>{metrics.map(([label,read])=><tr key={label}><th>{label}</th>{rows.map(r=><td key={r.userId}>{read(r)}</td>)}</tr>)}</tbody></table>}</section>;
}
