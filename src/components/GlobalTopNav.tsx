import {useCompactHome} from "./home/useCompactHome";
import StadiumIcon from "./StadiumIcon";
import {getStadiumControl,subscribeStadiumControl,toggleStadiumControl} from "../lib/x01StadiumControl";
import * as React from "react";
import type {YoutubeDockPosition} from "../lib/youtubeHeaderDock";
import { useTheme } from "../contexts/ThemeContext";
import { useLang, type Lang } from "../contexts/LangContext";
import { isCapacitorNativeRuntime } from "../lib/nativePlatform";
import { useStore } from "../contexts/StoreContext";
import { onlineApi } from "../lib/onlineApi";
import { useAudio } from "../contexts/AudioContext";
import { useAwenaOptional } from "../awena/AwenaProvider";
import { awenaSpeechRecognition } from "../awena/AwenaSpeechRecognition";
import { getAudioPreferences, updateAudioPreferences, subscribeAudioPreferences } from "../lib/audioPreferences";
import { BottomNavIcon } from "./BottomNav";
import MusicDockIcon from "./settings/MusicDockIcon";
import SportQuickSwitch from "./SportQuickSwitch";
import { pickLegacyLocalizedText } from "../i18n/legacyLocalizedText";
import "../styles/global-top-nav.css";

const WorkspaceSwitcher = React.lazy(() => import("./OrganizationWorkspaceSwitcher"));
const KEY = "mss_global_topnav_collapsed_v1";
const LANGS: [Lang,string,string][] = [
  ["fr","🇫🇷","Français"],["en","🇬🇧","English"],["es","🇪🇸","Español"],["de","🇩🇪","Deutsch"],["it","🇮🇹","Italiano"],["pt","🇵🇹","Português"],["nl","🇳🇱","Nederlands"],["ru","🇷🇺","Русский"],["zh","🇨🇳","中文"],["ja","🇯🇵","日本語"],["ar","🇸🇦","العربية"],["hi","🇮🇳","हिन्दी"],["tr","🇹🇷","Türkçe"],["da","🇩🇰","Dansk"],["no","🇳🇴","Norsk"],["sv","🇸🇪","Svenska"],["is","🇮🇸","Íslenska"],["pl","🇵🇱","Polski"],["ro","🇷🇴","Română"],["sr","🇷🇸","Српски"],["hr","🇭🇷","Hrvatski"],["cs","🇨🇿","Čeština"],
];
function Glyph({name}:{name:string}) {
  const paths:Record<string,React.ReactNode>={more:<><circle cx="12" cy="5" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="12" cy="19" r="1.5"/></>,close:<path d="m6 6 12 12M18 6 6 18"/>,mic:<><rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11v1a7 7 0 0 0 14 0v-1M12 19v3M9 22h6"/></>,effects:<path d="m13 2-9 12h7l-1 8 10-12h-7z"/>,fullscreen:<path d="M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6"/>};
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}
type VolumeControl={label:string;value:number;onChange:(value:number)=>void;notice?:string};
type Props={volumeControl:VolumeControl;route:string; gameplayActive:boolean; go:(route:any,params?:any)=>void; organizationMode?:boolean; organizationId?:string|null; open:boolean; onOpen:()=>void; onClose:()=>void; compactVideo?:boolean; headerVideoPosition?:YoutubeDockPosition|null; onHideVideo?:()=>void; youtubeSuspended?:boolean; nativeMusicPlaying?:boolean; track?:{artist:string;title:string;artistImage?:string;albumImage?:string}|null; children:React.ReactNode};
export default function GlobalTopNav({route,gameplayActive,go,organizationMode,organizationId,open,onOpen,onClose,track,volumeControl,compactVideo=false,headerVideoPosition,onHideVideo,youtubeSuspended=false,nativeMusicPlaying=false,children}:Props){
  const {theme}=useTheme(); const {lang,setLang}=useLang();const {muted,setMuted}=useAudio();const storeBridge=useStore();const awena=useAwenaOptional();
  const L=(fr:string,en:string,es:string)=>pickLegacyLocalizedText(lang,fr,en,es);
  const stadium=React.useSyncExternalStore(subscribeStadiumControl,getStadiumControl);
  const showStadium=route==="x01_play_v3"&&stadium.available;
  const [collapsed,setCollapsed]=React.useState(()=>{try{return localStorage.getItem(KEY)==="1";}catch{return false;}});
  const [playOverride,setPlayOverride]=React.useState(false);
  const [languages,setLanguages]=React.useState(false);
  const [quickVolumeOpen,setQuickVolumeOpen]=React.useState(false);
  const volumeButtonRef=React.useRef<HTMLButtonElement>(null);
  const volumePanelRef=React.useRef<HTMLDivElement>(null);
  const [prefs,setPrefs]=React.useState(getAudioPreferences);
  const [voiceBusy,setVoiceBusy]=React.useState(false);
  const gesture=React.useRef<{x:number;y:number}|null>(null); const suppressClick=React.useRef(false);
  const panelRef=React.useRef<HTMLElement>(null);
  const panelGesture=React.useRef<number|null>(null);
  const moreRef=React.useRef<HTMLButtonElement>(null);
  const wasOpen=React.useRef(false);
  const home=route==="home"||route==="organization_home";
  const compactHome=useCompactHome(route==="home");
  const [compactHidden,setCompactHidden]=React.useState(true);
  React.useLayoutEffect(()=>{setCompactHidden(true);},[compactHome]);
  const hidden=gameplayActive ? !playOverride : compactHome ? compactHidden : collapsed;
  React.useEffect(()=>subscribeAudioPreferences(setPrefs),[]);
  React.useEffect(()=>{setLanguages(false);setPlayOverride(false);setQuickVolumeOpen(false);},[route,gameplayActive]);
  React.useEffect(()=>{if(open||languages||hidden)setQuickVolumeOpen(false);},[open,languages,hidden]);
  React.useEffect(()=>{
    if(!quickVolumeOpen)return;
    const dismiss=(e:PointerEvent)=>{
      const target=e.target;
      if(target instanceof Node&&!volumePanelRef.current?.contains(target)&&!volumeButtonRef.current?.contains(target))setQuickVolumeOpen(false);
    };
    const escape=(e:KeyboardEvent)=>{if(e.key==="Escape"){e.stopPropagation();setQuickVolumeOpen(false);volumeButtonRef.current?.focus();}};
    window.addEventListener("pointerdown",dismiss,true);
    window.addEventListener("keydown",escape);
    return()=>{window.removeEventListener("pointerdown",dismiss,true);window.removeEventListener("keydown",escape);};
  },[quickVolumeOpen]);
  React.useLayoutEffect(()=>{const root=document.documentElement;root.dataset.mssTopnav=hidden?"collapsed":"visible";window.dispatchEvent(new Event("dc:floating-controls-refresh"));return()=>{delete root.dataset.mssTopnav;};},[hidden,route]);
  React.useEffect(()=>{if(open){wasOpen.current=true;panelRef.current?.focus();}else if(wasOpen.current){wasOpen.current=false;moreRef.current?.focus();}},[open]);
  React.useEffect(()=>{if(!open&&!languages)return;const fn=(e:KeyboardEvent)=>{if(e.key==="Escape"){e.stopPropagation();if(languages)setLanguages(false);else onClose();}};window.addEventListener("keydown",fn);return()=>window.removeEventListener("keydown",fn);},[open,languages,onClose]);
  const changeHidden=(next:boolean)=>{if(gameplayActive)setPlayOverride(!next);else if(compactHome)setCompactHidden(next);else{setCollapsed(next);try{localStorage.setItem(KEY,next?"1":"0");}catch{}}if(next){setLanguages(false);onClose();}};
  const confirmLeave=()=>!gameplayActive||window.confirm(L("Une partie est en cours. Quitter cet écran ?","A game is in progress. Leave this screen?","Hay una partida en curso. ¿Salir?"));
  const navigate=(tab:string,params?:any)=>{if(!confirmLeave())return;onClose();go(tab,params??(organizationMode?{organizationId,workspaceMode:true}:undefined));};
  const orgGo=(tab:any,params?:any)=>{onClose();go(tab,params);};
  const afterSport=()=>{onClose();if(!["home","organization_home","live","games","stats","statsHub","tournaments"].includes(route))go("home");};
  const toggleLanguage=()=>{setQuickVolumeOpen(false);setLanguages(v=>!v);};
  const openCenter=()=>{setQuickVolumeOpen(false);setLanguages(false);if(open)onClose();else onOpen();};
  const accent=(theme as any).navAccent||theme.primary||"#22e6ff";
  const themeStyle={"--mss-top-accent":accent,"--mss-top-text":theme.text||"#fff","--mss-top-bg":theme.card||"#10141f"} as React.CSSProperties;
  const languageLabel=L("Langues","Languages","Idiomas");
  const awenaAvailable=!!awena;
  const trackImage=track?.artistImage||track?.albumImage;
  const headerPreview=!open&&headerVideoPosition?.mode==="preview"?headerVideoPosition:null;
  const flags=LANGS.find(x=>x[0]===lang)||LANGS[0]!;
  const applyLanguage=(next:Lang)=>{setLang(next);try{const current=storeBridge.getStore?.()??storeBridge.store;const id=String((current as any)?.activeProfileId||"");if(id&&Array.isArray((current as any)?.profiles)&&typeof storeBridge.update==="function")storeBridge.update((state:any)=>({...state,profiles:(state?.profiles||[]).map((profile:any)=>String(profile?.id||"")===id?{...profile,privateInfo:{...profile.privateInfo,appLang:next},preferences:{...profile.preferences,appLang:next}}:profile)}));}catch(error){console.warn("[TopNav] local language preference",error);}void onlineApi.updateProfile({preferences:{appLang:next},privateInfo:{appLang:next}}).catch(()=>{});};
  const quick=(key:string,label:string,icon:React.ReactNode,action:()=>void,active?:boolean,disabled=false)=><button type="button" key={key} className="mss-top-tile" onClick={action} aria-pressed={active} disabled={disabled}><span className="mss-top-pill">{icon}</span><span>{label}</span></button>;
  return <div className={`mss-topnav-root${isCapacitorNativeRuntime()?" is-native":""}`} style={themeStyle}>
    <div className={`mss-topnav ${hidden?"is-collapsed":""}`} onTouchStart={e=>{const p=e.touches[0];if(!p)return;gesture.current={x:p.clientX,y:p.clientY};suppressClick.current=false;}} onTouchEnd={e=>{const start=gesture.current;gesture.current=null;if(!start)return;const p=e.changedTouches[0];if(!p)return;const dy=p.clientY-start.y;if(Math.abs(dy)>18&&Math.abs(dy)>Math.abs(p.clientX-start.x)){suppressClick.current=true;changeHidden(dy<0);}}} onClickCapture={e=>{if(suppressClick.current){suppressClick.current=false;e.stopPropagation();e.preventDefault();}}}>
      <button type="button" className="mss-top-handle" aria-label={hidden?L("Afficher la barre","Show toolbar","Mostrar barra"):L("Masquer la barre","Hide toolbar","Ocultar barra")} aria-expanded={!hidden} onClick={()=>changeHidden(!hidden)}><span/></button>
      {!hidden&&<nav className={`mss-topnav-row${route==="home"?" mss-topnav-row--home":""}${showStadium?" has-stadium":""}`} aria-label={L("Commandes globales","Global controls","Controles globales")}>
        <div className="mss-top-side mss-top-left"><button className="mss-top-icon" type="button" title={languageLabel} aria-label={languageLabel} aria-expanded={languages} onClick={toggleLanguage}><span className="mss-top-pill mss-top-flag">{flags[1]}</span></button>
          {route==="home"&&<><span id="mss-home-topnav-organizations" className="mss-home-topnav-slot"/><span id="mss-home-topnav-sport" className="mss-home-topnav-slot"/><span id="mss-home-topnav-awena" className="mss-home-topnav-slot"/></>}
          {!home&&route!=="gameSelect"&&<><React.Suspense fallback={null}><WorkspaceSwitcher go={orgGo} currentTab={route} embeddedSize={30} beforeSwitch={confirmLeave}/></React.Suspense><SportQuickSwitch embeddedSize={30} beforeSwitch={confirmLeave} onAfterSwitch={afterSport}/></>}
        </div>
        <button type="button" className="mss-top-track" data-youtube-suspended={youtubeSuspended||undefined} title={youtubeSuspended?L("YouTube suspendu · ouvrir le lecteur","YouTube paused · open player","YouTube en pausa · abrir reproductor"):undefined} aria-label={youtubeSuspended?L("YouTube suspendu, ouvrir le lecteur","YouTube paused, open player","YouTube en pausa, abrir reproductor"):L("Ouvrir le lecteur musical","Open music player","Abrir reproductor")} aria-expanded={open} onClick={openCenter}>
          <span className="mss-top-pill mss-top-art">{trackImage?<img src={trackImage} referrerPolicy="no-referrer" alt=""/>:<MusicDockIcon name="music" size={19}/>}</span>{track&&<span className="mss-top-track-text"><strong title={track.artist}>{track.artist}</strong><small title={track.title}>{track.title}</small></span>}
        </button>
        <div className="mss-top-side mss-top-right">{showStadium&&<button type="button" className="mss-top-icon" aria-pressed={stadium.enabled} title={L("Ambiance tribunes","Stadium ambience","Ambiente estadio")} aria-label={stadium.enabled?L("Couper les tribunes","Mute stadium","Silenciar estadio"):L("Activer les tribunes","Enable stadium","Activar estadio")} onClick={toggleStadiumControl}><span className="mss-top-pill" style={{opacity:stadium.enabled?1:.55}}><StadiumIcon size={19} muted={!stadium.enabled}/></span></button>}<button className="mss-top-icon" type="button" aria-label={muted?L("Rétablir le son","Unmute","Activar sonido"):L("Couper le son","Mute","Silenciar")} aria-pressed={muted} onClick={()=>setMuted(!muted)}><span className="mss-top-pill"><MusicDockIcon name={muted?"mute":"sound"} size={19}/></span></button><button ref={volumeButtonRef} type="button" className="mss-top-icon" title={L("Volume","Volume","Volumen")} aria-label={L("Volume","Volume","Volumen")} aria-expanded={quickVolumeOpen&&!hidden&&!open&&!languages} aria-controls="mss-top-volume-panel" onClick={()=>setQuickVolumeOpen(v=>!v)}><span className="mss-top-pill"><MusicDockIcon name="volume" size={19}/></span></button><button type="button" className="mss-top-icon" title={L("Réglages","Settings","Ajustes")} aria-label={L("Réglages","Settings","Ajustes")} aria-current={route==="settings"?"page":undefined} onClick={()=>navigate("settings")}><span className="mss-top-pill"><BottomNavIcon name="settings" size={19}/></span></button><button ref={moreRef} type="button" className="mss-top-icon" aria-label={L("Centre de contrôle","Control center","Centro de control")} aria-expanded={open} onClick={openCenter}><span className="mss-top-pill"><Glyph name="more"/></span></button></div>
      </nav>}
    </div>
    {quickVolumeOpen&&!hidden&&!open&&!languages&&<div ref={volumePanelRef} id="mss-top-volume-panel" className="mss-top-volume-panel" role="group" aria-label={volumeControl.label}>
      <label htmlFor="mss-top-volume-range"><strong>{volumeControl.label}</strong><span>{Math.round(volumeControl.value*100)}%</span></label>
      <input id="mss-top-volume-range" type="range" min={0} max={1} step={.01} value={volumeControl.value} onChange={e=>volumeControl.onChange(Number(e.target.value))}/>
      {volumeControl.notice&&<small>{volumeControl.notice}</small>}
    </div>}
    {open&&<div className="mss-top-backdrop" onClick={()=>{setLanguages(false);onClose();}}/>}
    {headerPreview&&!languages&&<button type="button" className="mss-youtube-header-preview" style={{top:headerPreview.top,left:headerPreview.left,width:headerPreview.width,height:headerPreview.height}} aria-label={L("YouTube suspendu — ouvrir le lecteur","YouTube paused — open player","YouTube en pausa — abrir reproductor")} title={L("YouTube suspendu — ouvrir le lecteur","YouTube paused — open player","YouTube en pausa — abrir reproductor")} onClick={onOpen}>
      {(track?.albumImage||trackImage)&&<img src={track?.albumImage||trackImage} alt=""/>}<span className="mss-youtube-preview-icon" aria-hidden="true"><svg width="22" height="16" viewBox="0 0 24 17"><rect width="24" height="17" rx="4" fill="#ff0033"/><path d="M10 4.5v8l7-4z" fill="white"/></svg></span>
    </button>}
    {/* Keep this container and its Plex audio element mounted when closed. */}
    <section ref={panelRef} tabIndex={-1} role={open?"dialog":"region"} aria-modal={open||undefined} aria-label={L("Centre de contrôle MSS","MSS control center","Centro de control MSS")} className={`mss-control-center${!open&&compactVideo?" is-video-dock":""}`} hidden={!open&&!compactVideo} style={!open&&compactVideo&&headerVideoPosition?{top:headerVideoPosition.top,left:headerVideoPosition.left,width:headerVideoPosition.width,height:headerVideoPosition.height}:undefined}>
      <header className="mss-control-heading" onTouchStart={e=>{panelGesture.current=e.touches[0]?.clientY??null;}} onTouchEnd={e=>{const start=panelGesture.current;panelGesture.current=null;const end=e.changedTouches[0]?.clientY;if(start!==null&&end!==undefined&&end-start < -24)onClose();}}><strong>{L("CENTRE DE CONTRÔLE","CONTROL CENTER","CENTRO DE CONTROL")}</strong><button type="button" className="mss-top-icon" aria-label={L("Fermer","Close","Cerrar")} onClick={onClose}><span className="mss-top-pill"><Glyph name="close"/></span></button></header>
      {!open&&compactVideo&&<div className="mss-mini-video-actions"><button type="button" aria-label={L("Agrandir le lecteur","Expand player","Ampliar reproductor")} onClick={onOpen}><MusicDockIcon name="expand"/></button><button type="button" aria-label={L("Masquer la vidéo et suspendre","Hide video and pause","Ocultar vídeo y pausar")} onClick={onHideVideo}><Glyph name="close"/></button></div>}
       <div className="mss-control-music">{children}</div>
      {open&&<><div className="mss-control-primary">
        <div className="mss-top-primary-tile"><React.Suspense fallback={null}><WorkspaceSwitcher go={orgGo} currentTab={route} embeddedSize={54} beforeSwitch={confirmLeave}/></React.Suspense><span>ORGANISATIONS</span></div>
        <div className="mss-top-primary-tile"><SportQuickSwitch embeddedSize={54} beforeSwitch={confirmLeave} onAfterSwitch={afterSport}/><span>SPORTSWITCH</span></div>
        <div className="mss-top-primary-tile"><button type="button" className="mss-control-awena" aria-label="IA Awena" disabled={!awenaAvailable} onClick={()=>{if(!awena)return;if((!awena.settings.enabled||awena.settings.interventionMode==="off")&&!window.confirm(L("Activer Awena ?","Enable Awena?","¿Activar Awena?")))return;if(!awena.settings.enabled||awena.settings.interventionMode==="off")awena.setSettings(p=>({...p,enabled:true,interventionMode:p.interventionMode==="off"?"discreet":p.interventionMode}));onClose();awena.openPanel();}}><img src="/awena/awena-avatar.webp" alt=""/></button><span>IA AWENA</span></div>
      </div><div className="mss-control-quick">
        {quick("cast","CAST",<BottomNavIcon name="cast_host"/>,()=>navigate("cast_host"))}
        {quick("settings",L("RÉGLAGES","SETTINGS","AJUSTES"),<BottomNavIcon name="settings"/>,()=>navigate("settings"))}
        {quick("mute",L("SON","SOUND","SONIDO"),<MusicDockIcon name={muted?"mute":"sound"}/>,()=>setMuted(!muted),!muted)}
        {quick("lang",languageLabel,<span className="mss-top-flag">{flags[1]}</span>,toggleLanguage)}
        {quick("ambient",L("AMBIANCE","AMBIENCE","AMBIENTE"),<MusicDockIcon name="music"/>,()=>updateAudioPreferences({navigationMusicEnabled:!prefs.navigationMusicEnabled}),prefs.musicProvider==="mss"&&prefs.navigationMusicEnabled,prefs.musicProvider!=="mss"||nativeMusicPlaying)}
        {quick("effects",L("EFFETS","EFFECTS","EFECTOS"),<Glyph name="effects"/>,()=>{const v=!(prefs.gameplaySfxEnabled||prefs.impactSfxEnabled||prefs.arcadeSfxEnabled||prefs.uiSfxEnabled);updateAudioPreferences({gameplaySfxEnabled:v,impactSfxEnabled:v,arcadeSfxEnabled:v,uiSfxEnabled:v});},prefs.gameplaySfxEnabled||prefs.impactSfxEnabled||prefs.arcadeSfxEnabled||prefs.uiSfxEnabled)}
        {quick("voice",L("VOIX","VOICE","VOZ"),<Glyph name="mic"/>,()=>awena?.setSettings(p=>({...p,voiceEnabled:!p.voiceEnabled})),awena?.settings.voiceEnabled,!awenaAvailable)}
        {quick("listen",L("MICRO AWENA","AWENA MIC","MIC AWENA"),<Glyph name="mic"/>,()=>{if(!awena||voiceBusy)return;setVoiceBusy(true);void (async()=>{try{if(awena.settings.voiceCommandsEnabled){awena.setSettings(p=>({...p,voiceCommandsEnabled:false}));await awenaSpeechRecognition.stop();}else if(await awenaSpeechRecognition.requestPermission())awena.setSettings(p=>({...p,enabled:true,voiceCommandsEnabled:true}));}finally{setVoiceBusy(false);}})();},awena?.settings.voiceCommandsEnabled,!awenaAvailable||voiceBusy)}
        {quick("theme",L("THÈME","THEME","TEMA"),<BottomNavIcon name="settings"/>,()=>navigate("settings",{settingsTab:"theme"}))}
        {quick("sync",L("SYNC","SYNC","SYNC"),<svg width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="1.8"><path d="M20 8a8 8 0 0 0-14-2L3 9m0-5v5h5m-4 7a8 8 0 0 0 14 2l3-3m0 5v-5h-5"/></svg>,()=>navigate("settings",{settingsTab:"sync"}))}
        {quick("display",L("AFFICHAGE","DISPLAY","PANTALLA"),<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M12 17v4M8 21h8"/></svg>,()=>navigate("settings",{settingsTab:"display"}))}
        {quick("fullscreen",L("PLEIN ÉCRAN","FULL SCREEN","PANTALLA"),<Glyph name="fullscreen"/>,()=>{if(document.fullscreenElement)void document.exitFullscreen?.().catch(()=>{});else void document.documentElement.requestFullscreen?.().catch(()=>{});},undefined,!document.fullscreenEnabled)}
      </div></>}
    </section>
    {languages&&<><div className="mss-top-language-backdrop" onClick={()=>setLanguages(false)}/><div className="mss-top-languages" role="dialog" aria-label={languageLabel}><div className="mss-control-heading"><strong>{languageLabel}</strong><button className="mss-top-icon" type="button" aria-label={L("Fermer","Close","Cerrar")} onClick={()=>setLanguages(false)}><Glyph name="close"/></button></div><div className="mss-top-language-grid">{LANGS.map(([code,flag,label])=><button type="button" key={code} aria-pressed={code===lang} onClick={()=>{applyLanguage(code);setLanguages(false);}}><span>{flag}</span><small>{label}</small></button>)}</div></div></>}
  </div>;
}
