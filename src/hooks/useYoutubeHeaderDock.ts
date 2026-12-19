import * as React from "react";
import {placeYoutubeHeaderDock, type YoutubeDockPosition} from "../lib/youtubeHeaderDock";

const HEADER = '[data-mss-page-header="1"], [data-mss-top-ticker], .msc-config-ticker-header, .msc-landscape-header, .mss-competition-full-header, .msc-mode-play-header, .msc-sport-home-welcome-card';
const CONTROL = '[data-mss-protected-control="true"], button, [role="button"], a[href], input, select';
const visible = (el:HTMLElement) => {
  const r=el.getBoundingClientRect();const s=window.getComputedStyle(el);
  return r.width>1&&r.height>1&&s.visibility!=="hidden"&&s.display!=="none"&&Number(s.opacity)>0&& !el.closest('[hidden], [aria-hidden="true"]');
};

/** Measure the active menu's real header, keeping the player in its original DOM
 * container. No reparenting, route layout changes or global mutation observer. */
export function useYoutubeHeaderDock(route:string, enabled:boolean):YoutubeDockPosition|null {
  const [position,setPosition]=React.useState<YoutubeDockPosition|null>(null);
  React.useLayoutEffect(()=>{
    if(!enabled){setPosition(null);return;}
    let raf=0;let watched:HTMLElement|null=null;let watchedRoot:HTMLElement|null=null;
    const update=(next:YoutubeDockPosition|null)=>setPosition(old=>old?.top===next?.top&&old?.left===next?.left&&old?.width===next?.width&&old?.height===next?.height&&old?.mode===next?.mode?old:next);
    const schedule=()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(measure);};
    const resize=typeof ResizeObserver!=="undefined"?new ResizeObserver(schedule):null;
    const mutation=typeof MutationObserver!=="undefined"?new MutationObserver(schedule):null;
    function measure(){
      const root=document.querySelector<HTMLElement>('.dc-themed-route[data-msc-route]');
      if(root!==watchedRoot){mutation?.disconnect();watchedRoot=root;if(root)mutation?.observe(root,{childList:true,subtree:true});}
      if(!root){update(null);return;}
      const width=document.documentElement.clientWidth||window.innerWidth;
      const height=document.documentElement.clientHeight||window.innerHeight;
      const nav=document.querySelector<HTMLElement>('.mss-topnav');
      const navBottom=nav?.getBoundingClientRect().bottom??0;
      const isHeader=(el:HTMLElement)=>visible(el)&&!el.closest('dialog,[role="dialog"],[aria-modal="true"]')&&el.getBoundingClientRect().width>=50;
      const candidates=Array.from(root.querySelectorAll<HTMLElement>(HEADER)).filter(isHeader);
      // Legacy headers may be semantic <header> or unmarked ticker wrappers.
      // Never use a game card as a fallback: require a protected navigation control.
      const legacy=()=>Array.from(root.querySelectorAll<HTMLElement>('header, img[src*="ticker"]')).map(el=>{
        if(el.tagName==='HEADER')return el;
        let parent=el.parentElement;
        for(let i=0;i<3&&parent&&parent!==root;i++,parent=parent.parentElement){
          if(parent.querySelector('[data-mss-protected-control="true"]')&&parent.getBoundingClientRect().height<=320)return parent;
        }
        return null;
      }).find((el):el is HTMLElement=>!!el&&isHeader(el)&&!!el.querySelector('[data-mss-protected-control="true"]'));
      // Select the real header even when scrolled offscreen, rather than jumping to a card.
      const header=candidates[0]??legacy()??null;
      if(header!==watched){resize?.disconnect();watched=header;if(header)resize?.observe(header);resize?.observe(root);if(nav)resize?.observe(nav);}
      if(!header){update(null);return;}
      const r=header.getBoundingClientRect();
      if(r.bottom<=navBottom||r.top>=height*.45){update(null);return;}
      let left=0,right=width,bottom=height;
      const bottomNav=document.querySelector<HTMLElement>('.bottom-nav');
      if(bottomNav&&visible(bottomNav)){
        const b=bottomNav.getBoundingClientRect();
        if(b.width>width*.5&&b.top>height*.5)bottom=Math.min(bottom,b.top);
        else if(b.height>height*.5){if(b.left<width/2)left=Math.max(left,b.right);else right=Math.min(right,b.left);}
      }
      const controls=[...Array.from(header.querySelectorAll<HTMLElement>(CONTROL)),...Array.from(document.querySelectorAll<HTMLElement>('[data-mss-floating-control], [data-mss-x01-end-awena]'))];
      const obstacles=controls.filter(visible).map(el=>el.getBoundingClientRect()).filter(b=>b.bottom>r.top&&b.top<r.bottom&&b.right>r.left&&b.left<r.right);
      update(placeYoutubeHeaderDock(r,obstacles,{left,right,top:Math.max(0,navBottom),bottom}));
    }
    measure();
    const timers=[80,280,800].map(ms=>window.setTimeout(schedule,ms));
    window.addEventListener('resize',schedule);window.addEventListener('orientationchange',schedule);window.addEventListener('scroll',schedule,true);window.addEventListener('dc:floating-controls-refresh',schedule);
    return()=>{cancelAnimationFrame(raf);timers.forEach(t=>clearTimeout(t));resize?.disconnect();mutation?.disconnect();window.removeEventListener('resize',schedule);window.removeEventListener('orientationchange',schedule);window.removeEventListener('scroll',schedule,true);window.removeEventListener('dc:floating-controls-refresh',schedule);};
  },[route,enabled]);
  return enabled?position:null;
}
