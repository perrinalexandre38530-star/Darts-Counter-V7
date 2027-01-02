import React from "react";
import { useTheme } from "../../contexts/ThemeContext";
import { useLang } from "../../contexts/LangContext";
import { pickLegacyLocalizedText } from "../../i18n/legacyLocalizedText";
import { InlineAdBanner } from "../../monetization/AdSlot";
import LiveSportsHomeCard from "./LiveSportsHomeCard";
import "./premiumHome.css";
import "./eventTicker.css";
import "./portraitHarmony.css";
import "./premiumRefinement.css";
import "./premiumFinalPolish.css";

import ArcadeTicker from "./ArcadeTicker";
import { HomeNavigation, HomeInfoAction } from "./HomeInfoAction";
import HomeModesTicker from "./HomeModesTicker";
import {isDesktopHomeFooter} from "./homeDesktopFooter";
import {useCompactHome} from "./useCompactHome";
import HomeHousePromo from "./HomeHousePromo";
import { HOME_ROTATION_MS } from "./homeCarousel";
export { HOME_ROTATION_MS } from "./homeCarousel";
function panels(nodes: React.ReactNode): React.ReactNode[] {
  return React.Children.toArray(nodes).flatMap(node =>
    React.isValidElement<{children?: React.ReactNode}>(node) && node.type === React.Fragment
      ? panels(node.props.children) : [node]);
}

/** Fit existing cards without clipping their text or touching the native ad slots. */
function FitPanel({ children, lane }: { children: React.ReactNode; lane: "left" | "right" | "hidden" }) {
  const box = React.useRef<HTMLDivElement>(null);
  const content = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    if (lane === "hidden") return;
    let frame = 0;
    const measure = () => {
      const b = box.current, c = content.current;
      if (!b || !c || !b.clientWidth || !b.clientHeight) return;
      // Reflow dense cards at a wider logical width before scaling: the visual
      // block still occupies the whole lane instead of becoming a tiny island.
      const bw=b.clientWidth,bh=b.clientHeight;
      c.style.width=`${bw}px`;c.style.minHeight=`${bh}px`;
      let scale=1;
      for(let pass=0;pass<4;pass++){
        const w=Math.max(c.offsetWidth,c.scrollWidth),h=Math.max(c.offsetHeight,c.scrollHeight);
        const next=Math.min(scale,bw/Math.max(1,w),bh/Math.max(1,h));
        if(scale-next<.005)break;
        scale=next;
        c.style.width=`${Math.floor(bw/Math.max(.25,scale))}px`;
        c.style.minHeight=`${Math.floor(bh/Math.max(.25,scale))}px`;
      }
      const w=Math.max(c.offsetWidth,c.scrollWidth),h=Math.max(c.offsetHeight,c.scrollHeight);
      scale=Math.min(scale,bw/Math.max(1,w),bh/Math.max(1,h));
      c.style.setProperty("--home-fit", String(scale));
      c.style.setProperty("--home-fit-x", String(Math.max(0,(b.clientWidth-w*scale)/2))+"px");
      c.style.setProperty("--home-fit-y", String(Math.max(0,(b.clientHeight-h*scale)/2))+"px");
    };
    const refresh = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(measure); };
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(refresh) : null;
    if (box.current) observer?.observe(box.current);
    if (content.current) observer?.observe(content.current);
    window.addEventListener("resize", refresh);
    measure();
    return () => { observer?.disconnect(); cancelAnimationFrame(frame); window.removeEventListener("resize", refresh); };
  },[lane]);
  return <div ref={box} className={`mss-premium-panel mss-premium-panel--${lane}`} hidden={lane==="hidden"}>
    <div ref={content} className="mss-premium-panel-content">{children}</div>
  </div>;
}

/** Compact cards use their native font size. Dense legacy cards remain
 * independently scrollable rather than being scaled down or clipped. */
function CompactPanel({children,shown=true}: {children:React.ReactNode;shown?:boolean}) {
  return <div className="mss-p11-panel" hidden={!shown}><div className="mss-p11-panel-content">{children}</div></div>;
}

export default function PremiumHome({sport, go, header, topAd, bottomAd, compactExtra, children}: {
  sport: string; go: (route: any, params?: any) => void; header: React.ReactNode;
  topAd?: React.ReactNode; bottomAd?: React.ReactNode; compactExtra?: React.ReactNode; children: React.ReactNode;
}) {
  const { theme } = useTheme();
  const { lang } = useLang();
  const tr = (fr:string,en:string,es:string) => pickLegacyLocalizedText(lang,fr,en,es);
  const compact=useCompactHome();
  const slides = panels(children);
  if(slides.length < 2) slides.push(<button type="button" className="mss-premium-fallback" onClick={()=>go("profiles")}>{tr("Profils","Profiles","Perfiles")}</button>);
  if(slides.length < 2) slides.push(<button type="button" className="mss-premium-fallback" onClick={()=>go("games")}>{tr("Jeux","Games","Juegos")}</button>);

  const [landscape,setLandscape] = React.useState(()=>window.matchMedia("(orientation:landscape)").matches);
  React.useEffect(()=>{const m=window.matchMedia("(orientation:landscape)"); const update=()=>setLandscape(m.matches);update();m.addEventListener("change",update);return()=>m.removeEventListener("change",update);},[]);
  const desktopFooter = isDesktopHomeFooter({
    landscape, compact, userAgent:navigator.userAgent, platform:navigator.platform,
    touchPoints:navigator.maxTouchPoints || 0, device:document.documentElement.dataset.mscDevice || "",
    finePointer:window.matchMedia("(pointer:fine)").matches,
  });
  const hasClass = (node: React.ReactNode, pattern: RegExp): boolean => React.isValidElement<{className?: string; children?: React.ReactNode}>(node) && (pattern.test(node.props.className || "") || React.Children.toArray(node.props.children).some(child => hasClass(child, pattern)));
  const hasTicker = (node: React.ReactNode): boolean => React.isValidElement<{children?: React.ReactNode}>(node) && (node.type === ArcadeTicker || React.Children.toArray(node.props.children).some(hasTicker));
  const profileIndex = slides.findIndex(node => hasClass(node, /msc-home-profile-slot|running-home-profile-card|esports-hero-card|mss-fit-home-panel/));
  const eventIndex = slides.findIndex((node,i) => i !== profileIndex && (hasTicker(node) || hasClass(node,/mss-home-ticker-slide|fit-home-ticker-wrap/)));
  // Sports without an event ticker still expose the existing game-mode rotation in portrait.
  if(!landscape && eventIndex<0) slides.push(<div key="p9-modes" className="mss-p9-modes-slide"><HomeModesTicker sport={sport} go={go}/></div>);
  const rotating = landscape ? slides.filter((_,i)=>i!==profileIndex && i!==eventIndex) : slides;
  if (!rotating.length) rotating.push(<button type="button" onClick={()=>go("games")}>{tr("Jeux","Games","Juegos")}</button>);
  // Keep the existing slides mounted exactly once. Statistics and other
  // information have separate visual cells, driven by one carousel cursor.
  const statistics: React.ReactNode[] = [];
  const information: React.ReactNode[] = [];
  if (compact) {
    const statsIndex=slides.findIndex((slide,i)=>i!==profileIndex && (
      hasClass(slide,/mss-home-kpi-slide/) ||
      (React.isValidElement<{tickerSrc?:string}>(slide) && typeof slide.props.tickerSrc==="string" && /statistics_center/i.test(slide.props.tickerSrc))
    ));
    const preferredStats=statsIndex>=0?statsIndex:eventIndex;
    slides.forEach((slide,i)=>{
      if(i===profileIndex)return;
      if(i===preferredStats) statistics.unshift(slide);
      else if(hasClass(slide,/mss-home-tip-slide/)) information.unshift(slide);
      else if(i===eventIndex || hasTicker(slide)) information.push(slide);
      else statistics.push(slide);
    });
    information.unshift(...panels(compactExtra));
    if(statistics.length===0 && information.length>1) statistics.push(information.shift());
    if(information.length===0 && statistics.length>1) information.push(statistics.pop());
    if(!statistics.length) statistics.push(<div key="p11-stats" className="mss-p10-info-card"><strong>{tr("Statistiques","Statistics","Estadísticas")}</strong><HomeInfoAction id="global"/></div>);
    if(!information.length) information.push(<div key="p11-games" className="mss-p10-info-card"><strong>{tr("Modes et entraînement","Modes and training","Modos y entrenamiento")}</strong><HomeInfoAction id="p11-games" destination={{tab:"games",label:"games",image:"menu_games"}}/></div>);
  }
  const count = compact ? Math.max(statistics.length,information.length) : rotating.length;
  const [index, setIndex] = React.useState(0);
  const [focused,setFocused] = React.useState(false);
  const [visible,setVisible] = React.useState(() => !document.hidden);
  const [revision,setRevision] = React.useState(0);
  const touch = React.useRef<{x:number;y:number;interactive:boolean}|null>(null);
  const active = index % count;
  React.useEffect(() => { setIndex(0); setFocused(false); },[sport,landscape,compact]);
  React.useEffect(() => {
    const update = () => setVisible(!document.hidden);
    document.addEventListener("visibilitychange",update);
    return () => document.removeEventListener("visibilitychange",update);
  },[]);
  React.useEffect(() => {
    if (focused || !visible || count < 2) return;
    const id = window.setTimeout(() => setIndex(i => (i + 1) % count),HOME_ROTATION_MS);
    return () => window.clearTimeout(id);
  },[active,count,focused,visible,revision]);
  const select = (i:number) => { setIndex((i+count)%count); setRevision(v=>v+1); };
  const controls = (lane:"left"|"right",current:number) => <div className={`mss-premium-controls mss-premium-controls--${lane}`}>
      <button type="button" onClick={()=>select(active-1)} aria-label={tr("Précédent","Previous","Anterior")}>‹</button>
      <div className="mss-premium-dots">{Array.from({length:count},(_,i)=><button type="button" key={i} aria-label={`${i+1} / ${count}`} aria-current={i===current?"true":undefined} onClick={()=>select(i)}><span/></button>)}</div>
      <button type="button" onClick={()=>select(active+1)} aria-label={tr("Suivant","Next","Siguiente")}>›</button>
    </div>;
  if(!compact) return <HomeNavigation.Provider value={{sport,go,desktopFooter,portrait:!landscape}}><div className={`mss-premium-home${landscape?" mss-home-p4-landscape":" mss-home-p17-portrait"}${desktopFooter?" mss-home-p13-pc":""} mss-home-p20`} style={{"--home-accent":theme.primary || "#F6C256"} as React.CSSProperties}>
    <div className="mss-premium-welcome">{header}</div>
    <div className="mss-premium-ad mss-premium-ad-top">{topAd ?? <InlineAdBanner placement="home" slotKey={`page-home-${sport}-under-header`} compact />}</div>
    {landscape && <>
      <div className="mss-home-p4-modes"><HomeModesTicker sport={sport} go={go}/></div>
      <div className="mss-home-p4-events">{eventIndex>=0 ? <FitPanel lane="left">{slides[eventIndex]}</FitPanel> : <button type="button" onClick={()=>go("stats")}>{tr("Événements et résultats","Events and results","Eventos y resultados")}</button>}</div>
      <div className="mss-home-p4-profile">{profileIndex>=0 ? <FitPanel lane="left">{slides[profileIndex]}</FitPanel> : <button type="button" onClick={()=>go("profiles")}>{tr("Choisir un profil","Choose a profile","Elegir perfil")}</button>}</div>
    </>}
    <div className="mss-premium-news"><LiveSportsHomeCard sport={sport} onClick={() => go("live")} /></div>
    <section className="mss-premium-carousel" aria-label={tr("Informations accueil","Home information","Información de inicio")}
      onFocusCapture={() => setFocused(true)} onBlurCapture={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false); }}
      onTouchStart={e => {const p=e.touches[0]; if(p) touch.current={x:p.clientX,y:p.clientY,interactive:!!(e.target as HTMLElement).closest("button,a,input,select,[role=button],.active-profile-card,.arcade-ticker")};}}
      onTouchEnd={e => {const p=e.changedTouches[0],start=touch.current;touch.current=null;if(!p||!start)return;const dx=p.clientX-start.x,dy=p.clientY-start.y;if(!start.interactive&&Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy))select(active+(dx<0?1:-1));else setRevision(v=>v+1);}}
      onTouchCancel={() => { touch.current=null; }}>
      <div className="mss-premium-stage">
        {rotating.map((slide,i)=>{
          const key = React.isValidElement(slide) ? slide.key ?? i : i;
          if (!landscape && i === eventIndex) return (
            <div key={key} className="mss-home-portrait-event-modes" hidden={i!==active}>
              <div className="mss-home-portrait-events"><FitPanel lane={i===active?"left":"hidden"}>{slide}</FitPanel></div>
              <div className="mss-home-portrait-modes">{i===active && <HomeModesTicker sport={sport} go={go}/>}</div>
            </div>
          );
          return <FitPanel key={key} lane={i===active?"left":"hidden"}>{slide}</FitPanel>;
        })}
      </div>
      {controls("left",active)}

    </section>
    <div className="mss-premium-ad mss-premium-ad-bottom">{bottomAd ?? <InlineAdBanner placement="home_secondary" slotKey={`page-home-${sport}-secondary`} compact offset={2}/>}</div>
    {landscape && <div className="mss-premium-ad mss-premium-ad-right-bottom"><HomeHousePromo offset={3}/></div>}
  </div></HomeNavigation.Provider>;
  return <HomeNavigation.Provider value={{sport,go,compact:true}}>
    <div className="mss-premium-home mss-home-p10-compact mss-home-p11-harmony mss-home-p20" style={{"--home-accent":theme.primary || "#F6C256"} as React.CSSProperties}>
      <div className="mss-premium-welcome">{header}</div>
      <div className="mss-p10-profile mss-p11-cell">
        {profileIndex>=0 ? <CompactPanel>{slides[profileIndex]}</CompactPanel> :
          <button type="button" className="mss-premium-fallback" onClick={()=>go("profiles")}>{tr("Choisir un profil","Choose a profile","Elegir perfil")}</button>}
      </div>
      <div className="mss-p11-modes mss-p11-cell">
        <HomeModesTicker sport={sport} go={go} compact/>
      </div>
      <section className="mss-premium-carousel mss-p11-carousel" aria-label={tr("Informations accueil","Home information","Información de inicio")}
        onFocusCapture={e=>{if(e.target instanceof HTMLElement && e.target.matches(":focus-visible"))setFocused(true);}} onBlurCapture={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))setFocused(false);}}
        onTouchStart={e=>{const p=e.touches[0];if(p)touch.current={x:p.clientX,y:p.clientY,interactive:!!(e.target as HTMLElement).closest("button,a,input,select,[role=button]")};}}
        onTouchEnd={e=>{const p=e.changedTouches[0],start=touch.current;touch.current=null;if(!p||!start)return;const dx=p.clientX-start.x,dy=p.clientY-start.y;if(!start.interactive&&Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy))select(active+(dx<0?1:-1));else setRevision(v=>v+1);}}
        onTouchCancel={()=>{touch.current=null;}}>
        <div className="mss-p11-cell mss-p11-statistics">
          {statistics.map((slide,i)=><CompactPanel key={React.isValidElement(slide)?slide.key??i:i} shown={i===active%statistics.length}>{slide}</CompactPanel>)}
        </div>
        <div className="mss-p11-cell mss-p11-information">
          <div className="mss-p11-information-stage">
            {information.map((slide,i)=><CompactPanel key={React.isValidElement(slide)?slide.key??i:i} shown={i===active%information.length}>{slide}</CompactPanel>)}
          </div>
          {count>1&&<div className="mss-premium-controls mss-p10-controls">
            <button type="button" aria-label={tr("Précédent","Previous","Anterior")} onClick={()=>select(active-1)}>‹</button>
            <span aria-live="off">{active+1}/{count}</span>
            <button type="button" aria-label={tr("Suivant","Next","Siguiente")} onClick={()=>select(active+1)}>›</button>
          </div>}
        </div>
      </section>
      <div className="mss-p11-footer">
        <div className="mss-premium-news"><LiveSportsHomeCard sport={sport} onClick={()=>go("live")}/></div>
        <div className="mss-premium-ad mss-premium-ad-top">{topAd ?? <InlineAdBanner placement="home" slotKey={`page-home-${sport}-under-header`} compact/>}</div>
      </div>
    </div>
  </HomeNavigation.Provider>;
}
