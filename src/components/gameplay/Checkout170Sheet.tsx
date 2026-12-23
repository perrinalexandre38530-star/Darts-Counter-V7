import * as React from "react";
import {checkoutSheetGroups,type CheckoutSheetSegment} from "../../lib/scoreRace/presentation";
import {dartLabel} from "../../lib/scoreRace/engine";
import "../../pages/Checkout170Play.css";

export default function Checkout170Sheet({segments,target,closed,attempt,playerNames={},showNames=false}:{segments:readonly CheckoutSheetSegment[];target:number;closed:number;attempt:number|null;playerNames?:Record<string,string>;showNames?:boolean}){
 const ref=React.useRef<HTMLDivElement>(null);
 const groups=checkoutSheetGroups(segments,target,closed,attempt);
 React.useEffect(()=>{const el=ref.current;if(el)el.scrollTop=el.scrollHeight;},[attempt,segments.length,closed]);
 return <div ref={ref} className="ms170-sheet race-checkout-sheet" aria-label="Trame verticale des scores 170">
  <div className="ms170-line race-checkout-columns"><small>VOLÉE / POINTS</small><small>RESTE</small></div>
  {groups.map(g=><section key={g.attempt} className="race-checkout-group">
   <div className="race-checkout-divider"><b>170 N° {g.attempt}</b>{g.closed&&<small>✓ FERMÉ · DO</small>}</div>
   {g.notStarted?<small className="race-checkout-empty">Pas encore commencé</small>:<>
    <div className="ms170-line start"><span>DÉPART</span><strong>170</strong></div>
    {g.rows.map((seg,i)=><div key={i} className={"ms170-line"+(seg.closed?" closed":seg.bust?" bust":"")}><span>{seg.bust?"BUST":seg.points}<small>{showNames&&seg.playerId?((playerNames[seg.playerId]||"Joueur")+" · "):""}{(seg.darts||[]).map(dartLabel).join(" · ")}</small></span><strong>{seg.after}</strong></div>)}
   </>}
  </section>)}
 </div>;
}
