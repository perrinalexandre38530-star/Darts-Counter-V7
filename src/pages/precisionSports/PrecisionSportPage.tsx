import BowlingTraining from "../bowling/BowlingTraining";
import {practiceTicker} from "../bowling/bowlingTrainingAssets";
import {axeVariant,axeVariantName,type AxeVariant} from "../../engine/axe/axeEngine";
import {axeTicker} from "../axe/axeVariantAssets";
import PremiumHome from "../../components/home/PremiumHome";
import {readAxeRows} from "../axe/axePersistence";
import PrecisionCompetitions from "./PrecisionCompetitions";
import { AxeConfig } from "../axe/AxeLocal";
import { MssFavoriteCard } from "../../components/menus/MssFavoriteCard";
import { MssTrainingMenuCard } from "../../components/menus/MssTrainingMenuCard";
import React from "react";
import { useLang } from "../../contexts/LangContext";
import { useTheme } from "../../contexts/ThemeContext";
import type { Store } from "../../lib/types";
import { PRECISION_SPORTS, type PrecisionSportId, type PrecisionSection } from "../../config/precisionSports";
import { pickLegacyLocalizedText } from "../../i18n/legacyLocalizedText";
import { InlineAdBanner, PageAdBanner } from "../../monetization/AdSlot";
import BackDot from "../../components/BackDot";
import InfoDot from "../../components/InfoDot";
import ActiveProfileCard from "../../components/home/ActiveProfileCard";
import SportHomeWelcomeHeader from "../../components/home/SportHomeWelcomeHeader";
import GameModeEntryChoice from "../../components/GameModeEntryChoice";
import { MssGamesHubCard } from "../../components/menus/MssGamesHubCard";
import { StatsShellCard, StatsShellStyles } from "../../components/menus/StatsShellCard";
import { CompetitionCard } from "../../components/menus/CompetitionCard";
import ProfileAvatar from "../../components/ProfileAvatar";
import bFr from "../../assets/tickers/ticker_bowling_classic_fr.webp";
import bEn from "../../assets/tickers/ticker_bowling_classic_en.webp";
import aFr from "../../assets/tickers/ticker_axethrowing_sport_fr.webp";
import aEn from "../../assets/tickers/ticker_axethrowing_sport_en.webp";
import BowlingQuick from "../bowling/BowlingQuick";
import { History } from "../../lib/history";
import { getStorageUser } from "../../lib/storage";
import { bowlingHomeKpis } from "../bowling/bowlingStatsCenterData";
import { readBowlingStatsMatches } from "../bowling/bowlingStatsRead";
import { bowlingMenuData,bowlingVariantFavorites } from "../bowling/bowlingMenuData";
import "./precisionSport.css";

// Same menu ticker library as Games.tsx. Do not use DARTS-specific mode assets.
import { normalizeBowlingVariant,bowlingVariantName,bowlingRulesText,type BowlingVariant } from "../../engine/bowling/bowlingEngine";
import { variantTicker } from "../bowling/bowlingVariantAssets";
const menuAssets = import.meta.glob("../../assets/tickers/*.{png,webp,jpg,jpeg,svg}", {eager:true,query:"?url",import:"default"}) as Record<string,string>;
const competitionAssets = import.meta.glob("../../assets/ui/competition_*_watermark.png", {eager:true,query:"?url",import:"default"}) as Record<string,string>;
function asset(name:string) {
  const match=Object.keys(menuAssets).find(path=>["png","webp","jpg","jpeg","svg"].some(ext=>path.endsWith(`/ticker_${name}.${ext}`)));
  return match?menuAssets[match]:undefined;
}
const TINT_CLASSIC={border:"rgba(255,215,120,0.45)",bg:"linear-gradient(180deg,rgba(255,215,120,0.16),rgba(255,255,255,0.05))",title:"#FFD88A",glow:"rgba(255,215,120,0.24)"};
const TINT_CHALLENGE={border:"rgba(120,200,255,0.45)",bg:"linear-gradient(180deg,rgba(120,200,255,0.16),rgba(255,255,255,0.05))",title:"#9FD7FF",glow:"rgba(120,200,255,0.24)"};
const TINT_TRAINING={border:"rgba(255,170,90,0.45)",bg:"linear-gradient(180deg,rgba(255,170,90,0.16),rgba(255,255,255,0.05))",title:"#FFBE7A",glow:"rgba(255,170,90,0.24)"};
type Props={competitionId?:string;sport:PrecisionSportId;section:PrecisionSection;returnSection?:unknown;variant?:unknown;axeMode?:unknown;store?:Store;go:(route:any,params?:any)=>void};
type Notice={title:string;body:string};

export default function PrecisionSportPage({sport,section,returnSection,variant:variantParam,axeMode,store,go,competitionId}:Props){
  const {lang}=useLang(), {theme}=useTheme();
  const t=(fr:string,en:string,es:string=en)=>pickLegacyLocalizedText(lang,fr,en,es);
  const french=String(lang).startsWith("fr");
  const cfg=PRECISION_SPORTS[sport], accent=theme.primary||cfg.accent;
  const title=sport==="bowling"?"BOWLING":t("LANCER DE HACHES","AXE THROWING","LANZAMIENTO DE HACHAS");
  const variant=normalizeBowlingVariant(variantParam),axeModeId=axeVariant(axeMode);
  const modeTicker=sport==="bowling"?(variant==="classic"?(french?bFr:bEn):variantTicker(variant,french)):axeTicker(axeModeId,french);
  const [trainingView,setTrainingView]=React.useState<string|null>(null);
  const [notice,setNotice]=React.useState<Notice|null>(null);
  const [competitionView,setCompetitionView]=React.useState<"menu"|"create"|"resume"|"consult">("menu");
  React.useEffect(()=>{setNotice(null);setCompetitionView("menu");setTrainingView(null);},[sport,section]);
  const [competitionKind,setCompetitionKind]=React.useState<"league"|"knockout"|null>(null);
  const activeProfile=store?.profiles?.find(p=>p.id===store?.activeProfileId)??store?.profiles?.[0]??null;
  const storageScope=getStorageUser();
  const [variantFavorites,setVariantFavorites]=React.useState<ReturnType<typeof bowlingVariantFavorites>>([]);
  const [homeKpiRead,setHomeKpiRead]=React.useState<{scope:typeof storageScope;profileId:string|undefined;value:ReturnType<typeof bowlingHomeKpis>}|null>(null);
  const homeKpis=homeKpiRead?.scope===storageScope&&homeKpiRead?.profileId===activeProfile?.id?homeKpiRead?.value:null;
  const [axeKpis,setAxeKpis]=React.useState<{games:number;wins:number;high:number|null;avg:number|null;played:boolean;variants:AxeVariant[]}|null>(null);
  const [bowlingData,setBowlingData]=React.useState<ReturnType<typeof bowlingMenuData>|null>(null);
  React.useEffect(()=>{
    let alive=true; setAxeKpis(null); setBowlingData(null);setHomeKpiRead(null);setVariantFavorites([]);
    if(sport==="bowling" && (section==="home"||section==="favorites"))
      void History.list().then(async rows=>{if(alive&&getStorageUser()===storageScope){setBowlingData(bowlingMenuData(rows,activeProfile?.id));setVariantFavorites(bowlingVariantFavorites(rows,activeProfile?.id));if(section==="home"){const matches=await readBowlingStatsMatches(rows,storageScope,()=>alive);if(alive&&getStorageUser()===storageScope)setHomeKpiRead({scope:storageScope,profileId:activeProfile?.id,value:bowlingHomeKpis(matches,activeProfile?.id)});}}}).catch(()=>{});
    if(sport==="axethrowing"&&(section==="home"||section==="favorites"))void readAxeRows(storageScope).then(rows=>{
      if(!alive||getStorageUser()!==storageScope)return;
      const finished=rows.filter(r=>r.status==="finished");
      const player=activeProfile?.id;
      const mine=finished.filter(r=>r.summary?.axeStats?.some((p:any)=>p.id===player));
      const scores=mine.filter(r=>axeVariant(r.summary?.variant)==="classic"&&r.summary?.rounds===10&&!r.summary?.bonus).flatMap(r=>(r.summary?.axeStats??[]).filter((p:any)=>p.id===player).map((p:any)=>Number(p.score))).filter(Number.isFinite);
      setAxeKpis({games:mine.length,wins:mine.filter(r=>(r.summary?.winnerIds??[]).includes(player)&&(r.summary?.axeStats?.length??0)>1).length,high:scores.length?Math.max(...scores):null,avg:scores.length?scores.reduce((a,b)=>a+b,0)/scores.length:null,played:mine.length>0,variants:[...new Set(mine.map(r=>axeVariant(r.summary?.variant)))]});
    }).catch(()=>{});
    return()=>{alive=false};
  },[sport,section,activeProfile?.id,storageScope]);
  const pending=t("Ce module Bowling / Axe Throwing n’est pas encore disponible.","This Bowling / Axe Throwing module is not available yet.","Este módulo aún no está disponible.");
  const soon=t("Bientôt disponible","Coming soon","Próximamente");
  const labels={games:t("JEUX","GAMES","JUEGOS"),favorites:t("FAVORIS","FAVORITES","FAVORITOS"),all:t("TOUS LES JEUX","ALL GAMES","TODOS LOS JUEGOS"),training:t("TRAINING","TRAINING","ENTRENAMIENTO"),stats:t("STATISTIQUES","STATISTICS","ESTADÍSTICAS"),competitions:t("COMPÉTITIONS","COMPETITIONS","COMPETICIONES")};
  const origin:PrecisionSection = returnSection==="home"||returnSection==="games"||returnSection==="favorites"||returnSection==="stats" ? returnSection : "all";
  const nav=(next:PrecisionSection,selectedVariant:BowlingVariant=variant,selectedAxe:AxeVariant=axeModeId)=>{
    if(next==="competitions")go("tournaments",{precisionSport:sport});
    else if(next==="stats"||next==="training"||next==="home")go(next,{precisionSport:sport});
    else go("games",{precisionSport:sport,...(next==="games"?{}:{precisionSection:next}),...(["entry","quick","arcade"].includes(next)?{bowlingVariant:selectedVariant,axeVariant:selectedAxe,precisionReturn:section==="entry"||section==="quick"||section==="arcade"?origin:section}:{})});
  };
  const unavailable=(name:string)=>setNotice({title:name,body:pending});
  const ticker=(id:string)=>asset(`menu_${id}_${french?"fr":"en"}`)??asset(`menu_${id}_fr`);
  const heading=(name:string,src:string|undefined,back:()=>void,cls="msc-games-header")=><div className={`msc-landscape-header ${cls} mss-precision-reference-header`}>
    <div className="mss-precision-reference-back"><BackDot onClick={back}/></div>
    {src?<img src={src} alt={name} draggable={false}/>:<h1 style={{color:accent,textShadow:`0 0 12px ${accent}66`}}>{name}</h1>}
  </div>;
  const hubCard=(name:string,src:string|undefined,tint:typeof TINT_CLASSIC,body:string,action:()=>void)=><MssGamesHubCard title={name} infoTitle={name} infoBody={body} tickerSrc={src} textColor={theme.text} tint={tint} onClick={action}/>;
  const favorites=()=>hubCard(labels.favorites,ticker("favorites"),TINT_CLASSIC,t("Retrouve tes modes les plus joués.","Find your most-played games."),()=>nav("favorites"));
  const allGames=()=>hubCard(labels.all,ticker("all_games"),TINT_CHALLENGE,t("Parcours toutes les variantes de "+title+".","Browse all "+title+" variants."),()=>nav("all"));
  const training=()=>hubCard(labels.training,ticker("training"),TINT_TRAINING,t("Accède aux outils d’entraînement.","Open practice tools."),()=>nav("training"));
  const ready=sport==="bowling";
  const openMode=()=>nav("entry","classic");
  const feature=()=> <div className="msc-games-quick-launch" style={{display:"flex",justifyContent:"center"}}><button className="msc-games-quick-launch-card" aria-label={ready?"Ten-pin":title} type="button" onClick={openMode} style={{width:"100%",maxWidth:800,aspectRatio:ready?"1200 / 230":"800 / 230",position:"relative",overflow:"hidden",borderRadius:18,border:"1px solid rgba(120,255,180,.45)",background:"linear-gradient(180deg,rgba(120,255,180,.10),rgba(0,0,0,.18))",boxShadow:"0 12px 26px rgba(0,0,0,.55)",padding:0,cursor:"pointer"}}><img src={modeTicker} alt={title} style={{width:"100%",height:"100%",objectFit:"contain",display:"block"}}/></button></div>;
  // Same list-card geometry, color and watermark as DARTS Games, but no DARTS registry/difficulty data.
  function modeCard(mode:string){
    const gameVariant:BowlingVariant=mode==="No Tap 9"?"no-tap-9":mode==="No Tap 8"?"no-tap-8":mode==="Baker"?"baker":mode==="Handicap"?"handicap":"classic";
    const playable=ready||mode==="Classic"||mode==="WATL"||mode==="IATF";
    const axeCardVariant=axeVariant(mode.toLowerCase());
    const body=!ready?(axeCardVariant==="watl"?t("REC 2026 · duel · 10 lancers et Killshots.","REC 2026 · duel · 10 throws and Killshots."):axeCardVariant==="iatf"?t("STANDARD · 3 manches de 5, Clutch.","STANDARD · 3 rounds of 5, Clutch."):t("Règles locales · zones 0 à 6, bonus optionnel.","Local rules · zones 0–6, optional bonus.")):playable?bowlingRulesText(gameVariant,french):pending;
    return <div key={mode} className="mss-precision-mode-card" style={{position:"relative",width:"100%",padding:14,paddingRight:64,textAlign:"left",borderRadius:16,border:`1px solid ${theme.borderSoft}`,background:theme.card,cursor:"pointer",opacity:playable?1:.55,boxShadow:playable?"0 10px 24px rgba(0,0,0,.55)":"none",overflow:"hidden"}}>
      {playable&&<div aria-hidden className="mss-precision-mode-watermark"><img src={(ready?variantTicker(gameVariant,french):axeTicker(axeCardVariant,french))} alt=""/></div>}
      <button type="button" onClick={()=>playable?nav("entry",gameVariant,axeCardVariant):unavailable(mode)} className="mss-precision-mode-action"><strong style={{color:playable?accent:theme.textSoft,textShadow:playable?`0 0 12px ${accent}55`:undefined}}>{mode==="Classic"?t("CLASSIQUE","CLASSIC"):mode}</strong><span style={{color:theme.textSoft}}>{playable?(!ready?body:gameVariant==="classic"?t("Bowling classique · 10 frames","Classic bowling · 10 frames"):gameVariant==="baker"?t("Équipes · rotation par frame","Teams · frame rotation"):gameVariant==="handicap"?t("Score compensé · 10 frames","Adjusted score · 10 frames"):t("Strike accordé · rack complet","Awarded strike · full rack")):soon}</span></button>
      <span className="mss-precision-mode-info"><InfoDot title={mode} disableAwenaTakeover content={<p>{body}</p>}/></span>
    </div>;
  }
  const ad=(placement:"home"|"games"|"stats"|"competitions",slot:string)=> <PageAdBanner placement={placement} slotKey={`page-${sport}-${slot}`}/>;
  const trainingCards=[
    {id:"evolution",title:t("ÉVOLUTION","PROGRESS"),subtitle:t("Progression · Statistiques","Progress · Statistics"),color:"#8CFFCB",src:asset("evolution")},
    {id:"lab",title:t("CENTRE D’ENTRAÎNEMENT","TRAINING CENTER"),subtitle:t("Exercices • Séances • Progression","Drills • Sessions • Progress"),color:"#ff9f8b",src:asset(`training_center_${french?"fr":"en"}`)},
    {id:"free",title:t("ENTRAÎNEMENTS LIBRES","FREE TRAINING"),subtitle:t("Pratique à ton rythme","Practice at your own pace"),color:accent,src:asset(`free_training_${french?"fr":"en"}`)},
    {id:"challenges",title:sport==="bowling"?"RECORDS":"CHALLENGE",subtitle:sport==="bowling"?t("Records des exercices","Drill records"):t("Défis • Records • Classements","Challenges • Records • Rankings"),color:accent,src:undefined},
  ];
  const openBowlingTraining=(id:string)=>{if(section==="academy"&&id!=="exercises"){unavailable(title);return;}setTrainingView(id==="challenges"?"records":id);};
  const trainingCard=(row:typeof trainingCards[number])=><MssTrainingMenuCard key={row.id} id={row.id} title={row.title} subtitle={row.subtitle} tickerSrc={sport==="bowling"?practiceTicker("training",french):row.src} accent={{hex:row.color,border:row.color+"55",glow:row.color+"66"}} theme={theme} background={theme.card} infoGlow={row.color+"55"} onClick={()=>sport==="bowling"?openBowlingTraining(row.id):row.id==="lab"?nav("academy"):row.id==="challenges"?nav("challenges"):unavailable(row.title)} onInfo={()=>sport==="bowling"?openBowlingTraining(row.id):unavailable(row.title)}/>;
  const stat=(name:string,subtitle:string,action?:()=>void)=> <StatsShellCard theme={theme} title={name} subtitle={subtitle} onClick={action??(()=>unavailable(name))} onInfo={()=>unavailable(name)}/>;
  const competition=(tag:string,description:string,tone:"gold"|"blue"|"green"|"pink",watermark:string,onClick:()=>void)=><CompetitionCard tag={tag} title={description} tone={tone} watermark={competitionAssets[`../../assets/ui/competition_${watermark}_watermark.png`]} onClick={onClick} info={<p>{pending}</p>}/>;

  if(section==="competitions"&&(competitionKind||competitionId))return <PrecisionCompetitions sport={sport} store={store} go={go} view={competitionView==="menu"?"resume":competitionView} kind={competitionKind??"league"} initialId={competitionId} onBack={()=>{if(competitionId)go("tournaments",{precisionSport:sport});else setCompetitionKind(null);}}/>;
  if(sport==="bowling"&&(section==="training"||section==="academy")&&trainingView)return <BowlingTraining key={trainingView} store={store} initial={trainingView} onBack={()=>setTrainingView(null)}/>;
  let content:React.ReactNode;
  if(sport === "bowling" && (section === "quick" || section === "arcade"))
    return <BowlingQuick key={variant} variant={variant} store={store} french={french} arcade={section==="arcade"} onBack={()=>nav("entry")} onStart={id=>go("bowling_tenpin_play",{precisionSport:"bowling",resumeId:id})}/>;
  if(sport==="axethrowing"&&(section==="quick"||section==="arcade"))return <AxeConfig key={axeModeId} variant={axeModeId} store={store} go={go} onBack={()=>nav("entry")}/>;
  if(section==="entry"&&!ready)return <GameModeEntryChoice title={axeModeId==="classic"?t("CLASSIQUE","CLASSIC"):axeVariantName(axeModeId)} modeTickerSrc={modeTicker} hideDifficulty onQuick={()=>nav("quick")} onArcade={()=>nav("arcade")} onBack={()=>nav(origin)}/>;
  if(section==="entry"&&ready)return <GameModeEntryChoice title={bowlingVariantName(variant).toUpperCase()} modeTickerSrc={modeTicker} hideDifficulty onQuick={()=>nav("quick")} onArcade={()=>nav("arcade")} onBack={()=>nav(origin)}/>;
  if(section==="home"){
    content=<PremiumHome sport={sport} go={go}
      header={<SportHomeWelcomeHeader sport={sport} title={title+" SCORING"} welcome={t("Bienvenue","Welcome","Bienvenido")} accent={accent} borderSoft={theme.borderSoft}/>}
      topAd={<InlineAdBanner placement="home" slotKey={`home-${sport}-top`} compact offset={0}/>}
      bottomAd={<InlineAdBanner placement="home_secondary" slotKey={`home-${sport}-player`} compact offset={2}/>}>
      {activeProfile&&<div className="msc-home-profile-slot"><ActiveProfileCard profile={activeProfile} hideStarRing hideStatus suppressDefaultStatsSlides stats={{}} globalTitle={labels.stats} globalKpis={sport==="bowling"?[{label:t("Parties","Games"),value:homeKpis?.games??"—"},{label:t("Victoires","Wins"),value:homeKpis?.wins??"—"},{label:t("Record classique","Classic high"),value:homeKpis?.high??"—"},{label:t("Moy. classique","Classic avg"),value:homeKpis?.average?.toFixed(1)??"—"}]:[{label:t("Parties","Games"),value:axeKpis?.games??"—"},{label:t("Victoires","Wins"),value:axeKpis?.wins??"—"},{label:t("Record 10 lancers","10-throw best"),value:axeKpis?.high??"—"},{label:t("Moy. 10 lancers","10-throw avg"),value:axeKpis?.avg?.toFixed(1)??"—"}]}/></div>}{hubCard(labels.games,ticker("games"),TINT_CHALLENGE,t("Choisis un jeu.","Choose a game."),()=>nav("games"))}{training()}{hubCard(labels.stats,menuAssets["../../assets/tickers/ticker_statistics_center_universal.webp"],TINT_CLASSIC,t("Tes performances et ton historique.","Your performance and history."),()=>nav("stats"))}
    </PremiumHome>;
  } else if(section==="games"){
    content=<div className="msc-landscape-page-shell msc-games-layout mss-games-hub-p26 mss-precision-reference" style={{background:theme.pageBackground||theme.bg,color:theme.text}}>
      {heading(labels.games,ticker("games"),()=>nav("home"))}
      <section className="msc-landscape-primary msc-games-primary">
        <div className="mss-games-left-slot mss-games-left-ad">{ad("games","hub-under-header")}<div className="mss-games-left-ad-secondary"><InlineAdBanner placement="games" slotKey={`page-${sport}-hub-landscape-second-promo`} compact offset={1}/></div></div>
        <div className="msc-games-hub-quick-landscape mss-games-left-slot mss-games-left-feature">{feature()}</div>
      </section>
      <aside className="msc-landscape-secondary msc-games-secondary">
        <div className="mss-games-right-stack" style={{display:"flex",flexDirection:"column",gap:12}}><div className="mss-games-right-cards" style={{display:"flex",flexDirection:"column",gap:10}}>
          <div className="msc-games-hub-favorite-portrait mss-games-right-card">{favorites()}</div><div className="mss-games-right-card">{allGames()}</div><div className="mss-games-right-card">{training()}</div>
        </div><div className="msc-games-hub-secondary-quick">{feature()}</div></div>
      </aside>
    </div>;
  } else if(section==="all"||section==="favorites"||section==="arcade"||section==="quick"){
    const isFav=section==="favorites";
    content=<div className="msc-landscape-page-shell msc-games-layout mss-precision-reference" style={{background:theme.pageBackground||theme.bg,color:theme.text}}>
      {heading(isFav?labels.favorites:labels.all,ticker(isFav?"favorites":"all_games"),()=>nav("games"))}
      <section className="msc-landscape-primary msc-games-primary mss-precision-reference-stack">{ad("games",section+"-under-header")}{ready&&<div className="msc-games-primary-quick">{feature()}</div>}{isFav&&!ready&&hubCard(t("REPRENDRE","RESUME"),undefined,TINT_CLASSIC,t("Reprendre une partie enregistrée.","Resume a saved game."),()=>go("axe_local_history",{precisionSport:sport}))}{isFav&&ready&&hubCard(t("REPRENDRE","RESUME"),undefined,TINT_CLASSIC,t("Reprendre une partie enregistrée.","Resume a saved game."),()=>go("bowling_tenpin_history",{precisionSport:"bowling",initialFilter:"running",returnSection:"favorites"}))}</section>
      <aside className="msc-landscape-secondary msc-games-secondary mss-precision-reference-stack">
        {isFav&&!ready?<>{axeKpis?.variants.map(v=>modeCard(v==="classic"?"Classic":v.toUpperCase()))}{allGames()}</>:isFav?<>{[[t("FAVORI — CLASSIQUES","FAVORITE — CLASSICS"),TINT_CLASSIC],[t("FAVORI — TRAINING","FAVORITE — TRAINING"),TINT_TRAINING],[t("FAVORI — VARIANTES","FAVORITE — VARIANTS"),{border:"rgba(160,120,255,0.45)",bg:"linear-gradient(180deg,rgba(160,120,255,0.16),rgba(255,255,255,0.05))",title:"#C7A7FF",glow:"rgba(160,120,255,0.24)"}],[t("FAVORI — DÉFIS","FAVORITE — CHALLENGES"),TINT_CHALLENGE],[t("FAVORI — FUN","FAVORITE — FUN"),{border:"rgba(255,120,200,0.48)",bg:"linear-gradient(180deg,rgba(255,120,200,0.16),rgba(255,255,255,0.05))",title:"#FF9FDC",glow:"rgba(255,120,200,0.26)"}]].map(([label,tint])=>{const favorite=label===t("FAVORI — CLASSIQUES","FAVORITE — CLASSICS")?variantFavorites.find(([v])=>v==="classic"):label===t("FAVORI — VARIANTES","FAVORITE — VARIANTS")?variantFavorites.find(([v])=>v!=="classic"):undefined;return <MssFavoriteCard key={String(label)} title={String(label)} label={ready&&!!favorite?bowlingVariantName(favorite![0]).toUpperCase():t("AUCUN","NONE")} tint={tint as typeof TINT_CLASSIC} visuallyDisabled={!(ready&&!!favorite)} onClick={()=>ready&&!!favorite?nav("entry",favorite![0]):unavailable(String(label))}/>})}{allGames()}</>:<><div className="mss-precision-group-label" style={{borderColor:theme.borderSoft,color:theme.textSoft}}>{t("CLASSIQUES","CLASSICS","CLÁSICOS")}</div>{cfg.modes.map(modeCard)}</>}
      </aside>
    </div>;
  } else if(section==="training"||section==="academy"||section==="challenges"){
    const academyCards=[{id:"guides",title:"GUIDES",subtitle:t("Guides techniques","Technique guides"),color:"#8CFFCB",src:undefined},{id:"exercises",title:t("EXERCICES","DRILLS"),subtitle:t("Exercices et ateliers","Practice drills"),color:accent,src:undefined},{id:"management",title:t("GESTION","MANAGEMENT"),subtitle:t("Programmes et suivi","Programs and tracking"),color:"#ff9f8b",src:undefined}];
    const isRoot=section==="training", name=isRoot?labels.training:section==="academy"?"AWENA ACADEMY":"CHALLENGE";
    content=<div className="container mss-training-menu-responsive mss-precision-reference" style={{background:theme.pageBackground||theme.bg,color:theme.text}}>
      {heading(name,isRoot?ticker("training"):undefined,()=>nav(isRoot?"games":"training"),"msc-training-header")}
      {ad("games",section+"-under-header")}
      <div className="mss-training-menu-cards" style={{display:"flex",flexDirection:"column",gap:10}}>
        {isRoot?trainingCards.map(trainingCard):section==="academy"?academyCards.map(trainingCard):<div role="status" style={{padding:14,color:theme.textSoft}}>{pending}</div>}
      </div>
    </div>;
  } else if(section==="stats"){
    content=<div className="stats-shell-page container msc-landscape-page-shell msc-stats-layout mss-precision-reference" style={{background:theme.pageBackground||theme.bg,color:theme.text}}>
      <StatsShellStyles theme={theme}/>{heading(labels.stats,menuAssets["../../assets/tickers/ticker_statistics_center_universal.webp"],()=>nav("games"),"msc-stats-header")}
      <section className="msc-landscape-primary msc-stats-primary mss-precision-reference-stack">{ad("stats","stats-under-header")}
        <div className="stats-shell-list msc-stats-primary-list mss-precision-reference-stack">
          <div className="stats-shell-card" style={{borderRadius:16,border:`1px solid ${theme.borderSoft}`,background:theme.card,padding:14,display:"flex",alignItems:"center",gap:10}}><ProfileAvatar profile={activeProfile} size={44} showStars={false} showDartOverlay={false}/><button type="button" onClick={()=>ready?go("bowling_tenpin_stats",{precisionSport:"bowling",playerId:activeProfile?.id}):go("axe_local_stats",{precisionSport:sport,playerId:activeProfile?.id})} style={{background:"none",border:0,color:accent,fontWeight:900,textAlign:"left"}}>{t("STATS","STATS")} {activeProfile?.name??title}</button></div>
          {stat(t("PROFILS LOCAUX","LOCAL PROFILES"),t("Performances individuelles","Individual performance"),ready?()=>go("bowling_tenpin_stats",{precisionSport:"bowling"}):()=>go("axe_local_stats",{precisionSport:sport}))}
          {stat(t("CLASSEMENTS","RANKINGS"),t("Classements par mode","Rankings by mode"),ready?()=>go("bowling_tenpin_stats",{precisionSport:"bowling",view:"ranking"}):()=>go("axe_local_stats",{precisionSport:sport}))}
        </div>
      </section>
      <aside className="stats-shell-list msc-landscape-secondary msc-stats-secondary mss-precision-reference-stack">
        {stat(labels.training,t("Statistiques des entraînements","Practice statistics"),ready?()=>nav("training"):undefined)}
        
        {stat(t("HISTORIQUE","HISTORY"),t("Parties et reprise des parties en cours","Games and ongoing matches"),ready?()=>go("bowling_tenpin_history",{precisionSport:"bowling"}):()=>go("axe_local_history",{precisionSport:sport}))}
        {stat(t("SYNC & PARTAGE","SYNC & SHARE"),t("Synchronisation des statistiques","Statistics synchronization"))}
      </aside>
    </div>;
  } else {
    const back=()=>competitionView==="menu"?nav("home"):setCompetitionView("menu");
    const isMenu=competitionView==="menu";
    const actionName=competitionView==="create"?t("Créer","Create"):competitionView==="resume"?t("Reprendre","Resume"):t("Consulter","View");
    content=<div className="msc-competitions-page mss-precision-reference" style={{padding:18,paddingBottom:108,color:theme.text}}><div className={`msc-landscape-page-shell msc-competitions-layout msc-competitions-layout--${competitionView}`}>
      {heading(labels.competitions,asset("competitions"),back,"msc-competitions-header")}
      <section className="msc-landscape-primary msc-competitions-primary mss-precision-reference-stack">{ad("competitions",competitionView+"-under-header")}
        {isMenu?competition(t("CRÉER","CREATE"),t("Création d’une Compétition","Create a Competition"),"gold","league",()=>setCompetitionView("create")):competition(t("LIGUE / CHAMPIONNAT","LEAGUE / CHAMPIONSHIP"),actionName+" · "+title,"gold","league",()=>setCompetitionKind("league"))}
      </section>
      <aside className="msc-landscape-secondary msc-competitions-secondary mss-precision-reference-stack">{isMenu?<>{competition(t("REPRENDRE","RESUME"),t("Reprendre une Compétition en cours","Resume an Ongoing Competition"),"blue","resume",()=>setCompetitionView("resume"))}{competition(t("CONSULTER","VIEW"),t("Historique des compétitions terminées","Completed competitions"),"green","consult",()=>setCompetitionView("consult"))}</>:competition(t("TOURNOI","TOURNAMENT"),actionName+" · "+title,"pink","tournament",()=>setCompetitionKind("knockout"))}</aside>
    </div></div>;
  }
  return <>{content}{notice&&<div role="presentation" onClick={()=>setNotice(null)} style={{position:"fixed",inset:0,background:"rgba(0,0,0,.72)",display:"grid",placeItems:"center",zIndex:90}}><section role="dialog" aria-modal="true" aria-label={notice.title} onClick={e=>e.stopPropagation()} style={{width:"min(420px,90vw)",padding:18,borderRadius:18,border:`1px solid ${accent}55`,background:theme.card,color:theme.text,boxShadow:"0 18px 40px rgba(0,0,0,.7)"}}><strong style={{color:accent}}>{notice.title}</strong><p style={{color:theme.textSoft}}>{notice.body}</p><button type="button" onClick={()=>setNotice(null)} style={{display:"block",marginLeft:"auto",border:0,borderRadius:999,padding:"8px 16px",fontWeight:900,background:accent,color:"#000"}}>{t("Fermer","Close","Cerrar")}</button></section></div>}</>;
}
