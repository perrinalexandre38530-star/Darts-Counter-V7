import React from "react";
import { useLang } from "../../contexts/LangContext";
import { useTheme } from "../../contexts/ThemeContext";
import { pickLegacyLocalizedText } from "../../i18n/legacyLocalizedText";
import { History } from "../../lib/history";
import { getStorageUser } from "../../lib/storage";
import type { Store } from "../../lib/types";
import type { PrecisionSection } from "../../config/precisionSports";
import { BottomNavIcon } from "../../components/BottomNav";
import { TenpinIcon } from "./TenpinPremiumUI";
import ProfileAvatar from "../../components/ProfileAvatar";
import { MssFavoriteCard } from "../../components/menus/MssFavoriteCard";
import { StatsShellCard, StatsShellStyles } from "../../components/menus/StatsShellCard";
import { InlineAdBanner, PageAdBanner } from "../../monetization/AdSlot";
import BowlingSportHeader from "./BowlingSportHeader";
import { bowlingMenuData } from "./bowlingMenuData";
import classicFr from "../../assets/tickers/ticker_bowling_classic_fr.webp";
import classicEn from "../../assets/tickers/ticker_bowling_classic_en.webp";
import "./bowlingMenus.css";

type Props={section:PrecisionSection;store?:Store;go:(route:any,params?:any)=>void};
export default function BowlingSportMenu({section,store,go}:Props){
  const {lang}=useLang(), {theme}=useTheme();
  const t=(fr:string,en:string,es:string=en)=>pickLegacyLocalizedText(lang,fr,en,es);
  const fr=String(lang).startsWith("fr");
  const profile=store?.profiles?.find(p=>p.id===store?.activeProfileId);
  const storageScope=getStorageUser();
  const [data,setData]=React.useState<ReturnType<typeof bowlingMenuData>|null>(null);
  const [error,setError]=React.useState(false);
  React.useEffect(()=>{
    let alive=true; const scope=storageScope; setData(null);setError(false);
    if(section==="home"||section==="favorites"){
      void History.list().then(rows=>{if(alive&&getStorageUser()===scope)setData(bowlingMenuData(rows,profile?.id));})
        .catch(()=>{if(alive)setError(true);});
    }
    return()=>{alive=false};
  },[section,profile?.id,storageScope]);
  const games=(s:PrecisionSection="games")=>go("games",{precisionSport:"bowling",precisionSection:s,...(s==="entry"?{precisionReturn:section}:{})});
  const history=(filter:"running"|"done"|"all"="all")=>go("bowling_tenpin_history",{precisionSport:"bowling",initialFilter:filter,returnSection:section});
  const stats=(view?:string)=>go("bowling_tenpin_stats",{precisionSport:"bowling",view});
  const back=()=>section==="home"?go("gameSelect"):section==="favorites"||section==="all"?games():go("home",{precisionSport:"bowling"});
  const title=section==="games"||section==="all"?t("JEUX","GAMES","JUEGOS"):section==="favorites"?t("FAVORIS","FAVORITES","FAVORITOS"):section==="stats"?t("CENTRE DE STATISTIQUES","STATISTICS CENTER","CENTRO DE ESTADÍSTICAS"):section==="competitions"?t("COMPÉTITIONS","COMPETITIONS","COMPETICIONES"):t("ENTRAÎNEMENT","TRAINING","ENTRENAMIENTO");
  const shortcuts=[
    {label:t("Jeux","Games","Juegos"),icon:<BottomNavIcon name="games" size={30}/>,action:()=>games(),color:"#48D9FF"},
    {label:t("Favoris","Favorites","Favoritos"),icon:<TenpinIcon name="records" size={30}/>,action:()=>games("favorites"),color:"#FFD37B"},
    {label:t("Reprendre","Resume","Continuar"),icon:<TenpinIcon name="replay" size={30}/>,action:()=>history("running"),color:"#75E8A6",count:data?.running},
    {label:t("Historique","History","Historial"),icon:<TenpinIcon name="history" size={30}/>,action:()=>history("done"),color:"#B7A1FF"},
    {label:t("Statistiques","Statistics","Estadísticas"),icon:<BottomNavIcon name="stats" size={30}/>,action:()=>go("stats",{precisionSport:"bowling"}),color:"#FF9CCB"},
    {label:t("Profils","Profiles","Perfiles"),icon:<BottomNavIcon name="profiles" size={30}/>,action:()=>go("profiles",{view:"locals"}),color:"#FFA85A"},
  ];
  const feature=()=> <button type="button" className="bowling-menu-feature" onClick={()=>games("entry")} aria-label={t("Bowling classique, jouer","Classic bowling, play")}><img src={fr?classicFr:classicEn} alt="BOWLING CLASSIC" draggable={false}/></button>;
  const tile=(row:typeof shortcuts[number])=><button key={row.label} type="button" className="bowling-home-shortcut" style={{"--tile-accent":row.color} as React.CSSProperties} onClick={row.action}><span className="bowling-home-icon">{row.icon}</span><strong>{row.label}</strong>{row.count!=null&&row.count>0&&<b className="bowling-shortcut-count">{row.count}</b>}</button>;
  return <main className={`bowling-sport-menu ${section==="home"?"bowling-compact-home":section==="stats"?"stats-shell-page":""}`} style={{"--bowling-menu-accent":theme.primary, "--bowling-menu-card":theme.card,color:theme.text} as React.CSSProperties}>
    <BowlingSportHeader fr={fr} onBack={section==="home"?undefined:back}/>
    {section==="home"?<>
      <section className="bowling-home-profile">
        <ProfileAvatar profile={profile??null} size={48} showStars={false} showDartOverlay={false}/>
        <div className="bowling-home-person"><strong>{profile?.name??t("Profil local","Local profile","Perfil local")}</strong><small>{t("Bowling classique","Classic bowling","Bolos clásicos")}</small></div>
        <div className="bowling-home-kpi"><small>{t("Parties","Games","Partidas")}</small><b>{data&&profile?data.games:"–"}</b></div>
        <div className="bowling-home-kpi"><small>{t("Record","Best","Récord")}</small><b>{data?.high??"–"}</b></div>
      </section>
      <div className="bowling-home-ads"><InlineAdBanner placement="home" slotKey="home-bowling-top" compact offset={0}/>{profile&&<InlineAdBanner placement="home_secondary" slotKey="home-bowling-player" compact offset={2}/>}</div>
      <nav className="bowling-home-grid" aria-label={t("Raccourcis","Shortcuts","Atajos")}>{shortcuts.map(tile)}</nav>
      {error&&<small role="status">{t("Historique indisponible","History unavailable","Historial no disponible")}</small>}
    </>:<>
      <h1 className="bowling-menu-heading">{title}</h1>
      <PageAdBanner placement={section==="stats"?"stats":section==="competitions"?"competitions":"games"} slotKey={`page-bowling-${section}-under-header`}/>
      {section==="games"||section==="all"?<>
        {feature()}
        <nav className="bowling-menu-grid">{shortcuts.filter((_,i)=>i===1||i===2).map(tile)}</nav>
      </>:section==="favorites"?<>
        {!profile?<p role="status">{t("Sélectionne un profil local.","Choose a local profile.","Selecciona un perfil local.")}</p>:data?.games? <section className="bowling-favorite"><MssFavoriteCard title={t("CLASSIQUES","CLASSICS","CLÁSICOS")} label={`TEN-PIN · ${data.games} ${t("parties","games","partidas")}`} tint={{border:"#FFD37B66",bg:"linear-gradient(180deg,#FFD37B22,#ffffff08)",title:"#FFD37B",glow:"#FFD37B44"}} visuallyDisabled={false} onClick={()=>games("entry")}/></section>:<p role="status">{error?t("Historique indisponible.","History unavailable."):data?t("Aucun favori Bowling pour ce profil.","No Bowling favorite for this profile.","No hay favoritos de bolos para este perfil."):t("Chargement…","Loading…","Cargando…")}</p>}
      </>:section==="stats"?<>
        <StatsShellStyles theme={theme}/>
        <div className="bowling-stats-menu-grid">
          <StatsShellCard theme={theme} title={t("PROFILS LOCAUX","LOCAL PROFILES","PERFILES LOCALES")} subtitle={t("Performances et progression","Performance and progress")} onClick={()=>stats()} onInfo={()=>stats()}/>
          <StatsShellCard theme={theme} title={t("CLASSEMENT","RANKING","CLASIFICACIÓN")} subtitle={t("Moyennes et records Ten-pin","Ten-pin averages and records")} onClick={()=>stats("ranking")} onInfo={()=>stats("ranking")}/>
          <StatsShellCard theme={theme} title={t("HISTORIQUE","HISTORY","HISTORIAL")} subtitle={t("Parties enregistrées","Saved games")} onClick={()=>history()} onInfo={()=>history()}/>
        </div>
      </>:<section className="bowling-menu-unavailable" role="status"><BottomNavIcon name={section==="competitions"?"tournaments":"games"} size={38}/><strong>{section==="competitions"?t("Les compétitions Bowling sont en préparation.","Bowling competitions are in development.","Competiciones de bolos en desarrollo."):t("Les modes d’entraînement Bowling sont en préparation.","Bowling training modes are in development.","Entrenamientos de bolos en desarrollo.")}</strong></section>}
    </>}
  </main>;
}
