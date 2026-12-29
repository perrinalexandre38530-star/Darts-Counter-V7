import React from "react";
import { createPortal } from "react-dom";
import { BottomNavIcon } from "../../components/BottomNav";
import X01PagedContent, { chunks } from "../../components/X01PagedContent";
import { useLang } from "../../contexts/LangContext";
import { useTheme } from "../../contexts/ThemeContext";
import logo from "../../assets/games/logo-bowling.webp";

export type PremiumIcon = "summary"|"progress"|"distribution"|"compare"|"records"|"score"|"stats"|"ranking"|"logs"|"history"|"replay"|"new"|"saved"|"close";
export function TenpinIcon({name,size=22}:{name:PremiumIcon;size?:number}){
  if(name==="stats"||name==="progress")return <BottomNavIcon name="stats" size={size}/>;
  if(name==="ranking"||name==="records")return <BottomNavIcon name="tournaments" size={size}/>;
  if(name==="summary")return <BottomNavIcon name="home" size={size}/>;

  const paths:Partial<Record<PremiumIcon,string>>={
    new:"M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M12 7v10M7 12h10",
    score:"M3 4h18v16H3z M3 9h18 M3 14h18 M9 4v16 M15 4v16",
    distribution:"M12 3v9h9A9 9 0 0 0 12 3z M9 3.5A9 9 0 1 0 20.5 15H9z",
    compare:"M3 8h18m-4-4 4 4-4 4M21 16H3m4-4-4 4 4 4",
    logs:"M8 5h13M8 12h13M8 19h13M3 4v2M3 11v2M3 18v2",
    history:"M3 12a9 9 0 1 1 3 6.7M3 4v8h8M12 7v5l4 2",
    replay:"M20 8A9 9 0 1 0 21 15M20 3v6h-6",
    saved:"M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M8 12l3 3 5-6",
    close:"M6 6l12 12M18 6 6 18",
  };
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>;
}
export function TenpinIconNav<T extends string>({items,active,onChange,label}:{items:readonly {id:T;label:string;icon:PremiumIcon}[];active:T;onChange:(id:T)=>void;label:string}){
  return <nav className="tenpin-icon-nav" aria-label={label}>{items.map(item=><button type="button" key={item.id} aria-pressed={active===item.id} onClick={()=>onChange(item.id)}><TenpinIcon name={item.icon}/><span>{item.label}</span></button>)}</nav>;
}
export function TenpinAction({icon,label,onClick,disabled=false}:{icon:PremiumIcon;label:string;onClick:()=>void;disabled?:boolean}){
  return <button type="button" className="tenpin-icon-action" disabled={disabled} onClick={onClick}><TenpinIcon name={icon}/><span>{label}</span></button>;
}
/** Reuse the X01 fitted pages. Smaller chunks in short H/V viewports. */
export function useTenpinPageSize(normal=4,short=2,medium=short+1){
  const [height,setHeight]=React.useState(()=>typeof window==="undefined"?800:window.innerHeight);
  React.useEffect(()=>{const update=()=>setHeight(window.innerHeight);window.addEventListener("resize",update);return()=>window.removeEventListener("resize",update);},[]);
  return height<520?short:height<720?Math.min(normal,medium):normal;
}
export { chunks };
export function TenpinPages({pages,labels}:{pages:React.ReactNode[];labels?:string[]}){
  const {lang}=useLang();
  return <div className="tenpin-pages"><X01PagedContent fr={String(lang).startsWith("fr")} pages={pages} labels={labels}/></div>;
}
export function TenpinFullModal({title,onClose,children,logoSrc=logo}:{title:string;onClose:()=>void;children:React.ReactNode;logoSrc?:string}){
  const {theme}=useTheme(),{lang}=useLang(),fr=String(lang).startsWith("fr");
  const dialog=React.useRef<HTMLDivElement>(null),close=React.useRef<HTMLButtonElement>(null);
  const titleId=React.useId();
  React.useEffect(()=>{
    close.current?.focus();
    const key=(e:KeyboardEvent)=>{
      if(e.key==="Escape"){e.preventDefault();e.stopPropagation();onClose();return;}
      if(e.key!=="Tab")return;
      const nodes=Array.from(dialog.current?.querySelectorAll<HTMLElement>("button:not([disabled]),[href],input:not([disabled]),select:not([disabled]),[tabindex='0']")??[]).filter(n=>n.getClientRects().length>0);
      const first=nodes[0],last=nodes.at(-1);
      if(!first)return;
      if(!dialog.current?.contains(document.activeElement)||(!e.shiftKey&&document.activeElement===last)||(e.shiftKey&&document.activeElement===first)){e.preventDefault();(e.shiftKey?last:first)?.focus();}
    };
    document.addEventListener("keydown",key,true);
    return()=>document.removeEventListener("keydown",key,true);
  },[onClose]);
  return createPortal(<div ref={dialog} className="tenpin-full-modal" role="dialog" aria-modal="true" aria-labelledby={titleId} style={{"--tenpin-accent":theme.primary} as React.CSSProperties}>
    <img className="tenpin-modal-watermark" src={logoSrc} alt="" aria-hidden="true"/>
    <header className="tenpin-modal-header"><h2 id={titleId}>{title}</h2><button ref={close} type="button" onClick={onClose} aria-label={fr?"Fermer":"Close"}><TenpinIcon name="close" size={26}/></button></header>
    <div className="tenpin-full-body">{children}</div>
  </div>,document.body);
}
