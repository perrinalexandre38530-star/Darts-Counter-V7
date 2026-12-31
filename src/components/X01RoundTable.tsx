import * as React from 'react';
import './X01FloatingStats.css';
import { achievementArt } from './x01AchievementArt';
import { x01HighScoreId } from '../lib/x01v3/x01Achievements';
import score140 from '../assets/x01-round-scores/140.webp';
import score141 from '../assets/x01-round-scores/141.webp';
import score142 from '../assets/x01-round-scores/142.webp';
import score143 from '../assets/x01-round-scores/143.webp';
import score144 from '../assets/x01-round-scores/144.webp';
import score145 from '../assets/x01-round-scores/145.webp';
import score146 from '../assets/x01-round-scores/146.webp';
import score147 from '../assets/x01-round-scores/147.webp';
import score148 from '../assets/x01-round-scores/148.webp';
import score149 from '../assets/x01-round-scores/149.webp';
const roundLowArt:Record<number,string>={140:score140,141:score141,142:score142,143:score143,144:score144,145:score145,146:score146,147:score147,148:score148,149:score149};

// Shared between X01 Play and the archived match. Only confirmed visits are
// supplied by the caller; an absent visit is not a zero-score round.
export type X01RoundSide = { id:string; name:string; members:string[]; avatar?:string|null; remaining?:number|null; average:string; color?:string };
export type X01RoundVisit = { id:number; playerName?:string; score:number|null; bust:boolean; finish:boolean; after?:number|null; color?:string; nine?:boolean; bigFish?:boolean; verified?:boolean };
type Props = { sides:X01RoundSide[]; perSide:X01RoundVisit[][]; labels:{ title:string; remaining:string; average:string; bust:string }; offset?:number; compactLive?:boolean; detail?:number|null; onSelect?:(id:number)=>void };
export function X01RoundTable({sides,perSide,labels,offset=0,compactLive=false,detail,onSelect}:Props){
  const duel=sides.length===2;
  const length=Math.max(0,...perSide.map(v=>v.length));
  return <div className="xfs-table-scroll" tabIndex={0} role="region" aria-label={labels.title}>
    <table className={`xfs-visits ${duel?'duel':''} ${compactLive?'xfs-live-rounds':''}`}>
      <thead><tr>
        {!duel&&<th className="xfs-num">#</th>}
        {sides.map((s,i)=><React.Fragment key={s.id}>
          {duel&&i===1&&<th className="xfs-num">{compactLive?"":"#"}</th>}
          <th scope="col"><div className="xfs-side-head" style={{...(s.avatar?{'--xfs-avatar':`url("${s.avatar}")`}:{}),...(s.color?{'--xfs-side':s.color}:{})} as React.CSSProperties}>
            <div className="xfs-side-head-avatar" aria-hidden="true"/>
            <span className="xfs-name" style={!compactLive?{color:s.color}:undefined}>{s.name}</span>
            <strong className="xfs-score">{s.remaining??'—'}</strong>
            <small>{!compactLive&&<span>{labels.remaining}</span>}<span>{labels.average}</span><b>{s.average}</b></small>
          </div></th>
        </React.Fragment>)}
      </tr></thead>
      <tbody>{Array.from({length},(_,i)=><tr key={offset+i}>
        {!duel&&<th scope="row" className="xfs-num">{offset+i+1}</th>}
        {sides.map((s,j)=>{
          const v=perSide[j]?.[i];
          const scores=perSide.map(list=>list[i]).filter(r=>r&&!r.bust&&r.score!=null&&Number.isFinite(r.score)).map(r=>r.score!);
          const isBest=!compactLive&&!!v&&!v.bust&&v.score!=null&&scores.length>0&&v.score===Math.max(...scores)&&scores.filter(n=>n===v.score).length===1;
          const highId=v?.score!=null?x01HighScoreId(v.score):undefined;
          const art=!compactLive&&v&&v.verified!==false&&!v.bust&&v.score!=null&&v.score>=140?(highId?achievementArt[highId]:roundLowArt[v.score]):undefined;
          const special=!compactLive&&v?.nine?achievementArt.nine:!compactLive&&v?.bigFish?achievementArt.bigFish:undefined;
          const bigFinish=!compactLive&&v?.finish&&!v.bust&&v.verified!==false&&(v.score??0)>=100;
          const cls=`xfs-visit ${!compactLive?'xfs-archive-visit':''} ${isBest?'round-best':''} ${bigFinish?'round-big-finish':''} ${v?.finish?'finish':v?.bust?'bust':(v?.score??0)>=100?'power':''}`;
          const content=v?<>{s.members.length>1&&<small>{v.playerName}</small>}<strong>{v.bust?labels.bust:art&&!special?<img className={`xfs-round-art ${v.score!=null&&v.score<150?"xfs-round-art-low":""}`} src={art} alt={String(v.score)} title={String(v.score)} />:v.score??'—'}</strong>{special&&<img className="xfs-round-art xfs-round-special" src={special} alt={v.nine?'9-DARTER':'BIG FISH'} />}{!compactLive&&v.nine&&v.bigFish&&<img className="xfs-round-art xfs-round-special" src={achievementArt.bigFish} alt="BIG FISH" />}{v.finish&&<small>FINISH</small>}</>:null;
          return <React.Fragment key={s.id}>
            {duel&&j===1&&<th scope="row" className="xfs-num">{offset+i+1}</th>}
            <td style={(v?.color||s.color)?{'--xfs-side':v?.color||s.color} as React.CSSProperties:undefined}>
              <div className={(compactLive?"xfs-round-cell":"xfs-archive-round-cell")+" "+(duel&&j===0?"left":"right")}>
                {compactLive ? (v&&v.after!=null&&<span className="xfs-round-left" title={labels.remaining}>{v.after}</span>) : (
                  <span className="xfs-archive-remaining" title={labels.remaining} aria-label={v?`${labels.remaining} : ${v.after??'—'}`:undefined} aria-hidden={!v?true:undefined}>{v?(v.after??'—'):''}</span>
                )}
                {!v?(compactLive?'—':<span className="xfs-round-absent">—</span>):onSelect?<button type="button" className={cls} aria-pressed={detail===v.id} onClick={()=>onSelect(v.id)}>{content}</button>:<div className={cls}>{content}</div>}
              </div>
            </td>
          </React.Fragment>;
        })}
      </tr>)}</tbody>
    </table>
  </div>;
}
