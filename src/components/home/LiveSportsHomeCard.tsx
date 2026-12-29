import React from "react";
import { useLang } from "../../contexts/LangContext";
import type { SportId } from "../../contexts/SportContext";
import { pickLegacyLocalizedText } from "../../i18n/legacyLocalizedText";
import { isLiveSportsSupportedSport } from "../../sportsLive/support";
import { getCachedSportLiveOverview } from "../../sportsLive/liveApi";
import { liveEndpoint } from "../../sportsLive/liveEndpoint";
import { belongsToSport } from "../../sportsLive/sportIsolation";
import type { SportLiveNewsItem } from "../../sportsLive/types";
import { SPORT_HOME_LOGOS } from "./SportWelcomeWatermark";

type Props = { sport: SportId | string; onClick: () => void; style?: React.CSSProperties };
const memory = new Map<string,{ at:number; rows:SportLiveNewsItem[] }>();
function http(value:unknown): string | undefined {
  try { const url=new URL(String(value)); return url.protocol==="https:"||url.protocol==="http:"?url.href:undefined; } catch { return undefined; }
}
export function selectHomeNews(rows:SportLiveNewsItem[],sport:string) {
  return rows.filter(row=>row && !!row.title && !!http(row.sourceUrl) && belongsToSport(row,sport,true))
    .sort((a,b)=>Number(!!http(b.imageUrl))-Number(!!http(a.imageUrl)) || String(b.publishedAt||"").localeCompare(String(a.publishedAt||"")))[0];
}
export default function LiveSportsHomeCard({ sport, onClick, style }: Props) {
  const { lang } = useLang();
  const key = `${sport}:${lang}`;
  const [state,setState] = React.useState<{key:string;rows:SportLiveNewsItem[]}>({key:"",rows:[]});
  const [failedImage,setFailedImage] = React.useState("");
  React.useEffect(() => {
    if(!isLiveSportsSupportedSport(sport))return;
    const controller=new AbortController();
    const cache=memory.get(key);
    const cached=getCachedSportLiveOverview(sport as SportId,lang)?.news||[];
    setState({key,rows:cache?.rows.length?cache.rows:cached});
    let timer:number|undefined;
    const load=async()=>{
      try {
        const response=await fetch(liveEndpoint(`/api/sports-live/${encodeURIComponent(sport)}/home-news?lang=${encodeURIComponent(lang)}`),{signal:controller.signal,headers:{Accept:"application/json"}});
        if(!response.ok)return;
        const body=await response.json();
        if(controller.signal.aborted || body.sport!==sport || !Array.isArray(body.news))return;
        const rows=body.news.filter((row:SportLiveNewsItem)=>belongsToSport(row,sport,true));
        memory.set(key,{at:Date.now(),rows});
        setState({key,rows:rows.length?rows:cached});
      } catch {}
    };
    if(!cache||Date.now()-cache.at>15*60_000)void load();
    timer=window.setInterval(()=>{if(!document.hidden)void load();},15*60_000);
    return()=>{controller.abort();window.clearInterval(timer);};
  },[key,sport,lang]);
  const article=state.key===key?selectHomeNews(state.rows,String(sport)):undefined;
  const image=http(article?.imageUrl);
  const title=article?.title||pickLegacyLocalizedText(lang,"Actualités et compétitions de la discipline","Sport news and competitions","Noticias y competiciones del deporte");
  const source=http(article?.sourceUrl);
  return <button type="button" className="mss-home-news-card" onClick={()=>{if(source){window.open(source,"_blank","noopener,noreferrer");}else onClick();}} title={title}
    aria-label={`LIVE SPORTS — ${title}`}
    style={{width:"100%",display:"grid",gridTemplateColumns:"clamp(54px,18%,100px) minmax(0,1fr) 12px",gap:6,alignItems:"center",minHeight:48,padding:"3px 6px",borderRadius:9,border:"1px solid #ff425366",background:"linear-gradient(90deg,#8a0e1f,#171520 42%,#07090d)",color:"#fff",cursor:"pointer",textAlign:"left",...style}}>
    <img alt="" src={image&&failedImage!==image?image:SPORT_HOME_LOGOS[String(sport)]} onError={()=>image&&setFailedImage(image)} style={{width:"100%",height:42,objectFit:image&&failedImage!==image?"cover":"contain",borderRadius:5}}/>
    <span style={{minWidth:0,display:"grid",gap:2}}>
      <strong style={{fontSize:10,lineHeight:1,letterSpacing:.5,color:"#ff8390"}}>● LIVE SPORTS{article?.sourceName?` · ${article.sourceName}`:""}</strong>
      <span style={{fontSize:"clamp(10px,2.4vw,14px)",lineHeight:1.13,overflowWrap:"anywhere",fontWeight:750}}>{title}</span>
    </span>
    <span aria-hidden style={{fontSize:20,color:"#ff6576"}}>›</span>
  </button>;
}
