import React from "react";
import {createPortal} from "react-dom";
import {HomeInfoAction,HomeNavigation} from "./HomeInfoAction";
import type {HomeAction} from "./homeActions";
import {useLang} from "../../contexts/LangContext";
import {pickLegacyLocalizedText} from "../../i18n/legacyLocalizedText";

function summary(text:string,limit:number) {
  const clean=text.replace(/\s+/g," ").trim();
  if(clean.length<=limit)return clean;
  const cut=clean.slice(0,limit);
  const last=cut.lastIndexOf(" ");
  return cut.slice(0,last>limit/2?last:limit)+"…";
}
/** Native-size summary with full information in a user-opened dialog rather
 * than shrinking an entire dense card to illegible type. */
export function CompactHomeCard({id,title,text,rows,image,profileId,destination}:{id:string;title:string;text?:string;rows?:{label:string;value:string|number}[];image?:string;profileId?:string|null;destination?:HomeAction}){
  const [open,setOpen]=React.useState<{title:string;text?:string;rows?:{label:string;value:string|number}[]}|null>(null);
  const {lang}=useLang();
  const close=React.useRef<HTMLButtonElement>(null);
  const trigger=React.useRef<HTMLButtonElement>(null);
  const shortened=summary(text||"",110);
  const shortTitle=summary(title,55);
  const hasMore=Boolean(title||text||rows?.length);
  const label=pickLegacyLocalizedText(lang,"Lire l’information complète","Read full information","Leer información completa");
  React.useEffect(()=>{
    if(!open)return;
    const onKey=(e:KeyboardEvent)=>{if(e.key==="Escape")setOpen(null);};
    document.addEventListener("keydown",onKey);close.current?.focus();
    return()=>{document.removeEventListener("keydown",onKey);trigger.current?.focus();};
  },[open]);
  return <article className="mss-p10-info-card mss-p20-decor-card" style={{"--p20-art":image ? `url("${image}")` : "none"} as React.CSSProperties}>
    <strong title={title}>{shortTitle}</strong>
    {rows?.length ? <div className="mss-p10-kpis">{rows.slice(0,4).map((row,i)=><div className="mss-p10-kpi" key={i}><strong>{row.value}</strong><span title={row.label}>{row.label}</span></div>)}</div> : <div className="mss-p10-info-text">{shortened}</div>}
    <div className="mss-p10-action-row"><HomeInfoAction id={id} profileId={profileId} image={image} destination={destination}/>
      {hasMore&&<button ref={trigger} className="mss-p10-read" type="button" aria-label={label} title={label} onClick={()=>setOpen({title,text,rows})}>…</button>}
    </div>
    {open&&createPortal(<div className="mss-p10-detail-backdrop" onClick={()=>setOpen(null)}>
      <section role="dialog" aria-modal="true" aria-label={open.title} className="mss-p10-detail" onClick={e=>e.stopPropagation()}>
        <button ref={close} className="mss-p10-read" type="button" onClick={()=>setOpen(null)} aria-label={pickLegacyLocalizedText(lang,"Fermer","Close","Cerrar")}>×</button>
        <h2>{open.title}</h2><p>{open.text}</p>
        {open.rows?.map((row,i)=><div key={i}>{row.label}: <strong>{row.value}</strong></div>)}
      </section>
    </div>,document.body)}
  </article>;
}
export function HomeCompactVariant({compact,children}:{compact:React.ReactNode;children:React.ReactNode}){
  return React.useContext(HomeNavigation)?.compact ? <>{compact}</> : <>{children}</>;
}
