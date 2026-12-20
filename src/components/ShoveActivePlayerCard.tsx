import React from 'react';
import cricketDartSvg from '../ui_assets/cricket-dart.svg';
import { MSS_HIT, mssHitColor } from '../lib/mssVisualCharter';

type Hit = { v: number; mult: 1 | 2 | 3 };
type Props = {
  profile: any;
  name: string;
  closedCases: number;
  totalCases: number;
  ruleSet: 'traditional' | 'electronic';
  round?: number;
  maxRounds?: number;
  darts: readonly Hit[];
  accent: string;
  onObjective: () => void;
  /** Option générique : permet aux variantes Cricket d'utiliser exactement la carte SHOVE. */
  objectiveTitle?: string;
  objectiveSubtitle?: string;
  /** Points affichés dans le modèle SHOVE pour les modes Cricket avec scoring. */
  score?: number;
  dartsPlayed?: number;
  /** Variante score : conserve la carte SHOVE, remplace uniquement les marques centrales. */
  raceMetric?: { value: React.ReactNode; label: string; objective: React.ReactNode; objectiveDetail: string; meta: string; status?: string; progress?: number };

};

/** MSS SHOVE : avatar crop à gauche, marques centrales et objectif entièrement cliquable. */
export default function ShoveActivePlayerCard(p: Props) {
  const avatar = p.profile?.avatarDataUrl || p.profile?.avatarUrl || p.profile?.avatar || p.profile?.photoDataUrl || null;
  const traditional = p.ruleSet === 'traditional';
  const objective = p.objectiveTitle || (traditional ? '1 À 9' : '15 À BULL');
  const objectiveSub = p.objectiveSubtitle || (traditional ? 'ORDRE LIBRE' : 'DANS L’ORDRE');
  const displayedDarts = typeof p.dartsPlayed === "number" ? Math.min(3, Math.max(0, p.dartsPlayed)) : p.darts.length;
  const showRound = Number.isFinite(p.round) && Number.isFinite(p.maxRounds) && Number(p.maxRounds) > 0;
  return <section data-shove-active-player="mss-hero-v5" data-race-active-player={p.raceMetric ? "1" : undefined} aria-label={p.raceMetric ? "Joueur actif" : undefined} style={{position:'relative',isolation:'isolate',flex:'0 0 auto',minHeight:124,borderRadius:18,border:`1px solid ${p.accent}a8`,background:`linear-gradient(100deg,${p.accent}1b,rgba(9,13,22,.99) 65%)`,overflow:'hidden',boxShadow:`inset 0 1px 0 ${p.accent}a8, inset 0 0 24px ${p.accent}16`}}>
    {avatar ? <img src={avatar} alt="" aria-hidden="true" style={{position:'absolute',left:-38,top:-24,width:178,height:182,objectFit:'cover',objectPosition:'center',opacity:.21,filter:'saturate(.8)',pointerEvents:'none'}}/> : null}
    <div aria-hidden="true" style={{position:'absolute',inset:0,pointerEvents:'none',background:'linear-gradient(90deg,transparent 0%,rgba(6,9,15,.45) 36%,rgba(6,9,15,.70) 70%)'}}/>
    <div style={{position:'relative',display:'grid',gridTemplateColumns:'minmax(0,1fr) minmax(112px,32%)',gap:6,padding:7,minHeight:124,alignItems:'stretch'}}>
      <div style={{minWidth:0,display:'flex',flexDirection:'column',justifyContent:'center',alignItems:'center',gap:2,textAlign:'center',paddingLeft:12}}>
        {p.raceMetric && <span className="mss-race-active-label">JOUEUR ACTIF{p.profile?.isBot ? " · BOT IA" : ""}</span>}
        <strong style={{color:p.accent,fontSize:'clamp(14px,3.1vw,19px)',fontWeight:1000,textTransform:'uppercase',letterSpacing:.55,maxWidth:'100%',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{p.name}</strong>
        {p.raceMetric ? <div className="mss-race-primary" aria-label={p.raceMetric.label}><strong>{p.raceMetric.value}</strong><small>{p.raceMetric.label}</small></div> : <div aria-label={`${p.closedCases} case${p.closedCases>1?'s':''} fermée${p.closedCases>1?'s':''} sur ${p.totalCases}`} style={{color:p.accent,fontWeight:1000,letterSpacing:-1.5,fontSize:'clamp(38px,10vw,53px)',lineHeight:1.0,textShadow:`0 0 18px ${p.accent}40`}}>{p.closedCases}<span style={{fontWeight:850,letterSpacing:0,fontSize:15,color:'#bdc8d9'}}>/{p.totalCases}</span></div>}

        {typeof p.score === "number" ? <span style={{fontSize:10,fontWeight:950,color:"#dbe4f2"}}>SCORE <strong style={{fontSize:15,color:p.accent}}>{p.score}</strong></span> : null}
        <div data-shove-darts="cricket-svg" aria-label={`${displayedDarts} fléchette(s) jouée(s) sur 3`} style={{display:'flex',gap:7,alignItems:'center',justifyContent:'center',paddingTop:4}}>
          {Array.from({length:3},(_,i)=>{
            const dart = p.darts[i];
            const played = i < displayedDarts;
            return <span key={i} title={dart ? `Fléchette ${i+1} enregistrée` : `Fléchette ${i+1} à jouer`}
              style={{width:30,height:21,display:'inline-block',flex:'0 0 auto',backgroundColor:dart ? mssHitColor(dart) : played ? p.accent : MSS_HIT.empty,opacity:dart||played?1:.35,WebkitMaskImage:`url(${cricketDartSvg})`,maskImage:`url(${cricketDartSvg})`,WebkitMaskRepeat:'no-repeat',maskRepeat:'no-repeat',WebkitMaskSize:'contain',maskSize:'contain',WebkitMaskPosition:'center',maskPosition:'center',filter:dart?`drop-shadow(0 0 5px ${mssHitColor(dart)})`:'none',transform:'rotate(-20deg)'}}/>;
          })}
        </div>
      </div>
      <button type="button" data-shove-objective-trigger="1" onClick={p.onObjective} aria-label={p.raceMetric ? "Voir les règles et objectifs" : "Voir objectifs, conseils, marques, règles et réglages"} style={{minWidth:0,display:'flex',flexDirection:'column',justifyContent:'center',alignItems:'center',gap:4,border:`1px solid ${p.accent}70`,background:`linear-gradient(160deg,${p.accent}18,rgba(4,7,13,.90))`,borderRadius:14,padding:'6px 4px',textAlign:'center',cursor:'pointer',color:'#fff'}}>
        <span style={{fontSize:10,fontWeight:1000,letterSpacing:.5,color:p.accent}}>OBJECTIF</span>
        <strong style={{fontSize:'clamp(14px,3vw,21px)',lineHeight:1.1,fontWeight:1000,color:'#fff'}}>{p.raceMetric?.objective ?? objective}</strong>
        <span style={{fontSize:10,fontWeight:1000,color:p.accent,letterSpacing:.4}}>{p.raceMetric?.objectiveDetail ?? objectiveSub}</span>
        {p.raceMetric ? <small className="mss-race-objective-meta">{p.raceMetric.meta}</small> : showRound ? <small style={{fontSize:9,fontWeight:900,color:'#d0d8e6'}}>TOUR {p.round}/{p.maxRounds}</small> : null}
      </button>
    </div>
    {p.raceMetric && <div className="mss-race-active-status">{p.raceMetric.progress!==undefined && <div className="mss-race-active-progress"><i style={{width:Math.max(0,Math.min(100,p.raceMetric.progress))+"%"}}/></div>}{p.raceMetric.status && <small>{p.raceMetric.status}</small>}</div>}
    <span data-shove-border-overlay="1" aria-hidden="true" style={{position:'absolute',inset:0,zIndex:3,pointerEvents:'none',borderRadius:17,border:`1px solid ${p.accent}a8`,boxShadow:`inset 0 1px 0 ${p.accent}88`}} />
  </section>;
}
