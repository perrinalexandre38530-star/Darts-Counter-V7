import React from "react";
import { createPortal } from "react-dom";
import "../styles/competition-music-dock-p10.css";
import MusicDockIcon from "./settings/MusicDockIcon";
import { claimExternalMusicFocus, releaseExternalMusicFocus, registerMssAmbientStop, isExternalMusicFocused } from "../lib/musicPlaybackFocus";
import ExternalPlaylistPlayer from "./settings/ExternalPlaylistPlayer";
import { useLang } from "../contexts/LangContext";
import { pickLegacyLocalizedText } from "../i18n/legacyLocalizedText";
import PlexMusicPlayer from "./settings/PlexMusicPlayer";
import { readMusicAccountHint } from "../lib/musicAccountMemory";
import MusicAccountPlaylists from "./settings/MusicAccountPlaylists";
import { useAuthOnline } from "../hooks/useAuthOnline";
import { setMusicAccountOwner, getMusicAccount, subscribeMusicAccounts, loadMusicConnectConfig, loadYouTubeIdentity, accountClientIds } from "../lib/musicAccountPlaylists";
import MusicProviderIcon from "./settings/MusicProviderIcon";
import {MUSIC_PROVIDERS, type MusicProvider} from "../lib/externalMusic";
import { parseMusicPlaylist, MUSIC_PROVIDER_NAMES } from "../lib/externalMusic";
import { useAudio } from "../contexts/AudioContext";
import { useAwenaOptional } from "../awena/AwenaProvider";
import { useTheme } from "../contexts/ThemeContext";
import { isCapacitorNativeRuntime } from "../lib/nativePlatform";
import {
  getAudioPreferences,
  clearExternalMusicSelection,
  updateAudioPreferences,
  suspendNavigationMusicForExternal,
  getEnabledTrackIds,
  NAVIGATION_MUSIC_PREVIEW_EVENT,
  subscribeAudioPreferences,
  type AudioPreferences,
} from "../lib/audioPreferences";
import {
  getNavigationMusicTrack,
  type NavigationMusicTrackId,
} from "../lib/navigationMusicCatalog";
import {
  GAMEPLAY_ROUTE_STATE_EVENT,
  isGameplayRouteName,
  type GameplayRouteStateDetail,
} from "../lib/gameplayRoutes";
import {
  AWENA_NAVIGATION_MUSIC_REQUEST_EVENT,
  type AwenaNavigationMusicRequestDetail,
} from "../lib/navigationMusicControl";
import {
  AWENA_AUDIO_FOCUS_EVENT,
  isAwenaAudioFocusActive,
  type AwenaAudioFocusDetail,
} from "../lib/awenaAudioFocus";

// Release fingerprint: check the running bundle, not just the source ZIP.
const MUSIC_DOCK_REVISION = "MSS_MUSIC_DOCK_P14_V62";
const MUSIC_DOCK_VERSION_LABEL = "P14";

type NavigationMusicZone = "navigation" | null;

type NowPlayingBanner = {
  trackId?: NavigationMusicTrackId;
  title: string;
};

export function isNavigationGameplayRoute(routeLike: unknown): boolean {
  return isGameplayRouteName(routeLike);
}

export function navigationMusicZoneForRoute(
  routeLike: unknown,
  gameplayActive = false,
): NavigationMusicZone {
  const route = String(routeLike || "").trim().toLowerCase();
  // training_mode hosts both menu/config and live training. The live phase is
  // supplied via the gameplayActive override from TrainingModePage.
  if (!route || gameplayActive || (route !== "training_mode" && isGameplayRouteName(route))) return null;
  return "navigation";
}

export function createRandomTrackOrder<T>(trackIds: readonly T[], avoidFirst?: T | null): T[] {
  const order = [...trackIds];
  for (let index = order.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    const current = order[index];
    const swap = order[swapIndex];
    if (current === undefined || swap === undefined) continue;
    order[index] = swap;
    order[swapIndex] = current;
  }
  if (order.length > 1 && avoidFirst != null && order[0] === avoidFirst) {
    const swapIndex = 1 + Math.floor(Math.random() * (order.length - 1));
    const first = order[0];
    const swap = order[swapIndex];
    if (first !== undefined && swap !== undefined) {
      order[0] = swap;
      order[swapIndex] = first;
    }
  }
  return order;
}

export default function NavigationBackgroundMusic({
  route,
  gameplayActive = false,
  musicUiAllowed = true,
}: {
  route: string;
  gameplayActive?: boolean;
  musicUiAllowed?: boolean;
}) {
  const musicAuth = useAuthOnline();
  const {lang}=useLang();
  const L=(fr:string,en:string,es:string)=>pickLegacyLocalizedText(lang,fr,en,es);
  const [,musicAccountUpdate]=React.useReducer(n=>n+1,0);
  React.useLayoutEffect(()=>{if(musicAuth.ready&&setMusicAccountOwner(musicAuth.userId || null))clearExternalMusicSelection();},[musicAuth.ready,musicAuth.userId]);
  React.useEffect(()=>{
    const check=()=>{
      const p=getAudioPreferences();
      if(p.musicProvider!=='mss'&&((p.musicProvider==='deezer'||p.musicProvider==='tidal')||!getMusicAccount(p.musicProvider,musicAuth.userId||null)?.playlists.some(item=>item.url===p.externalPlaylists[p.musicProvider as keyof typeof p.externalPlaylists])))clearExternalMusicSelection();
      musicAccountUpdate();
    };
    check();return subscribeMusicAccounts(check);
  },[musicAuth.userId,musicAuth.ready]);
  // Load the installation configuration before any Connect button is pressed.
  React.useEffect(()=>{if(musicAuth.ready)void loadMusicConnectConfig(musicAuth.userId||null,musicAuth.session?.access_token,true).then(()=>{if(accountClientIds.youtube)void loadYouTubeIdentity().catch(()=>{});});},[musicAuth.ready,musicAuth.userId,musicAuth.session?.access_token]);
  const { muted, setMuted } = useAudio();
  const awena = useAwenaOptional();
  const { theme } = useTheme();
  // Training shares one route for its menu and active exercise. Do not silence
  // the ambient player until the training runner actually enters PLAY.
  const [trainingPlayActive, setTrainingPlayActive] = React.useState(false);
  const zone = navigationMusicZoneForRoute(route, gameplayActive || (route === "training_mode" && trainingPlayActive));
  const [prefs, setPrefs] = React.useState<AudioPreferences>(() => getAudioPreferences());
  const [musicPanelOpen,setMusicPanelOpen]=React.useState(false);
  const [playerEngaged,setPlayerEngaged]=React.useState(false);
  const focusOwner=React.useRef({});
  const focusActiveRef=React.useRef(false);
  const [externalVolume,setExternalVolume]=React.useState(()=>getAudioPreferences().navigationVolume);
  const [externalMuted,setExternalMuted]=React.useState(false);
  const [volumeOpen,setVolumeOpen]=React.useState(false);
  const playerPanel=React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(()=>{if(playerPanel.current)playerPanel.current.scrollTop=0;},[musicPanelOpen]);
  const [externalFocus,setExternalFocus]=React.useState(isAwenaAudioFocusActive());
  React.useEffect(()=>{const f=(e:Event)=>setExternalFocus(!!(e as CustomEvent<AwenaAudioFocusDetail>).detail?.active);window.addEventListener(AWENA_AUDIO_FOCUS_EVENT,f);return()=>window.removeEventListener(AWENA_AUDIO_FOCUS_EVENT,f);},[]);
  const [selectedProvider,setSelectedProvider]=React.useState<MusicProvider|null>(null);
  // P14: changing menus closes the UI but does not destroy the Plex session.
  React.useEffect(()=>{setMusicPanelOpen(false);setVolumeOpen(false);},[route]);
  const desktopQuery='(orientation: landscape) and (min-width: 1000px) and (min-height: 550px) and (pointer: fine)';
  const [desktop,setDesktop]=React.useState(()=>typeof window!=='undefined'&&window.matchMedia(desktopQuery).matches);
  React.useEffect(()=>{const q=window.matchMedia(desktopQuery);const sync=()=>setDesktop(q.matches);sync();q.addEventListener('change',sync);return()=>q.removeEventListener('change',sync);},[]);
  const [trackDetails,setTrackDetails]=React.useState<{artist:string;title:string;artistImage?:string;albumImage?:string}|null>(null);
  const detailsKey=React.useRef('');
  const onTrackDetails=React.useCallback((details:{artist:string;title:string;artistImage?:string;albumImage?:string})=>setTrackDetails(details),[]);
  const [musicPageVisible,setMusicPageVisible]=React.useState(()=>typeof document!=="undefined"&&document.visibilityState==="visible");
  React.useEffect(()=>{
    const onVisibility=()=>setMusicPageVisible(document.visibilityState==="visible");
    document.addEventListener("visibilitychange",onVisibility);onVisibility();
    return ()=>document.removeEventListener("visibilitychange",onVisibility);
  },[]);
  const [headerDock,setHeaderDock]=React.useState<{element:HTMLElement;top:number;left:number;width:number}|null>(null);
  React.useLayoutEffect(()=>{
    if(!musicUiAllowed||!zone){setHeaderDock(null);return;}
    let observed:HTMLElement|null=null;
    let frame=0;
    const resize=typeof ResizeObserver==='undefined'?null:new ResizeObserver(()=>schedule());
    const sync=()=>{
      const selector=route==='tournament_view'?'.mss-competition-full-header [data-mss-music-dock]':'[data-mss-global-music-dock]';
      const element=(route!=='tournament_view'?document.querySelector<HTMLElement>('.dc-themed-route [data-mss-page-music-dock]'):null)||document.querySelector<HTMLElement>(selector);
      if(element!==observed){resize?.disconnect();if(element){resize?.observe(element);if(element.parentElement)resize?.observe(element.parentElement);}observed=element;}
      if(!element){setHeaderDock(null);return;}
      const slot=element.querySelector<HTMLElement>('.mss-music-desktop-reserve')||element;
      const r=slot.getBoundingClientRect();const next={element,top:Math.round(r.top),left:Math.round(r.left),width:Math.round(r.width)};
      setHeaderDock(old=>old?.element===element&&old.top===next.top&&old.left===next.left&&old.width===next.width?old:next);
    };
    function schedule(){cancelAnimationFrame(frame);frame=requestAnimationFrame(sync);}
    const observer=new MutationObserver(schedule);observer.observe(document.body,{childList:true,subtree:true});
    sync();window.addEventListener('resize',schedule);window.addEventListener('scroll',schedule,true);
    return()=>{observer.disconnect();resize?.disconnect();cancelAnimationFrame(frame);window.removeEventListener('resize',schedule);window.removeEventListener('scroll',schedule,true);};
  },[route,musicUiAllowed,zone]);
  const [nowPlaying, setNowPlaying] = React.useState<NowPlayingBanner | null>(null);
  const [nowPlayingVisible, setNowPlayingVisible] = React.useState(false);

  const audioRef = React.useRef<HTMLAudioElement | null>(null);
  const zoneRef = React.useRef<NavigationMusicZone>(null);
  const cycleRef = React.useRef<NavigationMusicTrackId[]>([]);
  const cursorRef = React.useRef(0);
  const currentTrackIdRef = React.useRef<NavigationMusicTrackId | null>(null);
  const explicitTrackActiveRef = React.useRef(false);
  const pausedByPreviewRef = React.useRef(false);
  const pausedByAwenaRef = React.useRef(isAwenaAudioFocusActive());
  const pendingAutoplayRef = React.useRef(false);
  const pendingTrackStartRef = React.useRef(false);
  const playRequestSerialRef = React.useRef(0);
  const playInFlightRef = React.useRef<Promise<void> | null>(null);
  const trackLoadSerialRef = React.useRef(0);
  const announcedTrackSerialRef = React.useRef(0);
  const advancedTrackSerialRef = React.useRef(-1);
  const nowPlayingShowRafRef = React.useRef<number | null>(null);
  const nowPlayingHideTimerRef = React.useRef<number | null>(null);
  const nowPlayingClearTimerRef = React.useRef<number | null>(null);
  const volumeRafRef = React.useRef<number | null>(null);
  const mountedRef = React.useRef(false);
  const prefsRef = React.useRef(prefs);
  const routeRef = React.useRef(route);
  const gameplayActiveRef = React.useRef(gameplayActive);
  const mutedRef = React.useRef(muted);
  const nativeRuntime = isCapacitorNativeRuntime();

  const awenaSpeaking = awena?.speechCue?.phase === "pending" || awena?.speechCue?.phase === "speaking";

  // Update the imperative guard in the same event turn as the source switch.
  // The navigation element must not wait for a React render to stop.
  const suspendMssMusic = React.useCallback(() => {
    playRequestSerialRef.current += 1;
    playInFlightRef.current = null;
    pendingAutoplayRef.current = false;
    pendingTrackStartRef.current = false;
    if (volumeRafRef.current !== null) { window.cancelAnimationFrame(volumeRafRef.current); volumeRafRef.current = null; }
    if (audioRef.current) { audioRef.current.muted = true; audioRef.current.volume = 0; }
    try { audioRef.current?.pause(); } catch {}
  }, []);
  React.useEffect(() => subscribeAudioPreferences(next => {
    prefsRef.current = next;
    if (isExternalMusicFocused() || next.musicProvider !== "mss" || !next.masterEnabled || !next.navigationMusicEnabled) suspendMssMusic();
    if (isExternalMusicFocused() && next.navigationMusicEnabled && next.musicProvider !== "mss") suspendNavigationMusicForExternal();
    setPrefs(next);
  }), [suspendMssMusic]);
  React.useEffect(() => { routeRef.current = route; }, [route]);
  React.useEffect(() => { gameplayActiveRef.current = gameplayActive; }, [gameplayActive]);
  React.useEffect(() => { mutedRef.current = muted; }, [muted]);

  const cancelVolumeRamp = React.useCallback(() => {
    if (volumeRafRef.current != null && typeof window !== "undefined") {
      window.cancelAnimationFrame(volumeRafRef.current);
      volumeRafRef.current = null;
    }
  }, []);

  const clearNowPlayingTimers = React.useCallback(() => {
    if (typeof window === "undefined") return;
    if (nowPlayingShowRafRef.current != null) {
      window.cancelAnimationFrame(nowPlayingShowRafRef.current);
      nowPlayingShowRafRef.current = null;
    }
    if (nowPlayingHideTimerRef.current != null) {
      window.clearTimeout(nowPlayingHideTimerRef.current);
      nowPlayingHideTimerRef.current = null;
    }
    if (nowPlayingClearTimerRef.current != null) {
      window.clearTimeout(nowPlayingClearTimerRef.current);
      nowPlayingClearTimerRef.current = null;
    }
  }, []);

  const showTrackTitle = React.useCallback((title:string,trackId?:NavigationMusicTrackId) => {
    if (typeof window === "undefined") return;

    clearNowPlayingTimers();
    setNowPlaying({ trackId, title });
    setNowPlayingVisible(false);
    nowPlayingShowRafRef.current = window.requestAnimationFrame(() => {
      nowPlayingShowRafRef.current = window.requestAnimationFrame(() => {
        nowPlayingShowRafRef.current = null;
        setNowPlayingVisible(true);
      });
    });
    nowPlayingHideTimerRef.current = window.setTimeout(() => {
      nowPlayingHideTimerRef.current = null;
      setNowPlayingVisible(false);
    }, 4200);
    nowPlayingClearTimerRef.current = window.setTimeout(() => {
      nowPlayingClearTimerRef.current = null;
      setNowPlaying(null);
    }, 4700);
  }, [clearNowPlayingTimers]);

  const showNowPlayingBanner=React.useCallback((trackId:NavigationMusicTrackId)=>{const track=getNavigationMusicTrack(trackId);if(track)showTrackTitle(track.name,trackId);},[showTrackTitle]);

  const getTargetVolume = React.useCallback((settings = prefsRef.current) => {
    const base = Math.max(0, Math.min(1, settings.navigationVolume));
    if (awenaSpeaking && settings.duckAwenaEnabled) return base * settings.duckAwenaRatio;
    return base;
  }, [awenaSpeaking]);

  const rampVolume = React.useCallback((target: number, durationMs = 320) => {
    const audio = audioRef.current;
    if (!audio || typeof window === "undefined") return;
    cancelVolumeRamp();
    if (isExternalMusicFocused() || !prefsRef.current.navigationMusicEnabled || prefsRef.current.musicProvider !== "mss") { audio.muted = true; audio.volume = 0; return; }
    const from = Number.isFinite(audio.volume) ? audio.volume : target;
    const to = Math.max(0, Math.min(1, target));
    if (Math.abs(from - to) < 0.004) {
      audio.volume = to;
      return;
    }
    const started = performance.now();
    const tick = (now: number) => {
      const ratio = Math.min(1, Math.max(0, (now - started) / Math.max(1, durationMs)));
      const eased = ratio * ratio * (3 - 2 * ratio);
      audio.volume = from + (to - from) * eased;
      if (ratio < 1) volumeRafRef.current = window.requestAnimationFrame(tick);
      else volumeRafRef.current = null;
    };
    volumeRafRef.current = window.requestAnimationFrame(tick);
  }, [cancelVolumeRamp]);

  // MENU MUSIC CONTRACT: navigation/configuration must never pause the playlist.
  // Only an actual gameplay route (handled by zone/hardStopForGameplay) or an
  // explicit music preview/mute setting may suspend this persistent player.
  const canPlay = React.useCallback(() => {
    const settings = prefsRef.current;
    return !isExternalMusicFocused() && !!zoneRef.current
      && !mutedRef.current
      && settings.masterEnabled
      && settings.navigationMusicEnabled
      && settings.musicProvider === "mss"
      && (explicitTrackActiveRef.current || getEnabledTrackIds(settings).length > 0)
      && !pausedByPreviewRef.current
      && !pausedByAwenaRef.current;
  }, [muted]);

  const rebuildCycle = React.useCallback((settings = prefsRef.current) => {
    const active = getEnabledTrackIds(settings);
    cycleRef.current = settings.navigationPlaybackMode === "random"
      ? createRandomTrackOrder(active, currentTrackIdRef.current)
      : active;
    cursorRef.current = 0;
  }, []);

  const takeNextTrackId = React.useCallback(() => {
    const settings = prefsRef.current;
    if (cursorRef.current >= cycleRef.current.length) rebuildCycle(settings);
    const fallback = getEnabledTrackIds(settings)[0] ?? null;
    const next = cycleRef.current[cursorRef.current] ?? fallback;
    if (!next) return null;
    cursorRef.current += 1;
    currentTrackIdRef.current = next;
    return next;
  }, [rebuildCycle]);

  const loadNextTrack = React.useCallback((audio: HTMLAudioElement) => {
    const nextId = takeNextTrackId();
    const track = getNavigationMusicTrack(nextId);
    if (!track) return false;

    // A source replacement must invalidate any previous play() promise.
    // In some Android WebViews the promise can stay alive longer than expected;
    // if it is reused for the next track the playlist stops after track #1.
    playRequestSerialRef.current += 1;
    playInFlightRef.current = null;
    pendingAutoplayRef.current = true;
    pendingTrackStartRef.current = true;

    try { audio.pause(); } catch {}
    audio.src = track.url;
    trackLoadSerialRef.current += 1;
    audio.preload = "auto";
    try { audio.currentTime = 0; } catch {}
    try { audio.load(); } catch {}
    return true;
  }, [takeNextTrackId]);

  const loadRequestedTrack = React.useCallback((audio: HTMLAudioElement, trackId: NavigationMusicTrackId) => {
    const track = getNavigationMusicTrack(trackId);
    if (!track) return false;
    playRequestSerialRef.current += 1;
    playInFlightRef.current = null;
    pendingAutoplayRef.current = true;
    pendingTrackStartRef.current = true;
    explicitTrackActiveRef.current = true;
    currentTrackIdRef.current = trackId;
    audio.pause();
    audio.src = track.url;
    trackLoadSerialRef.current += 1;
    audio.preload = "auto";
    try { audio.currentTime = 0; } catch {}
    try { audio.load(); } catch {}
    return true;
  }, []);

  const announceCurrentTrack = React.useCallback(() => {
    if (!mountedRef.current || !zoneRef.current) return;
    const trackId = currentTrackIdRef.current;
    if (!trackId) return;
    if (announcedTrackSerialRef.current === trackLoadSerialRef.current) return;
    announcedTrackSerialRef.current = trackLoadSerialRef.current;
    showNowPlayingBanner(trackId);
  }, [showNowPlayingBanner]);

  const requestPlay = React.useCallback((): Promise<void> => {
    const audio = audioRef.current;
    if (!audio || !canPlay()) return Promise.resolve();

    // Never call play() against a source that has just been swapped and is not
    // ready yet. Waiting for canplay makes first -> second -> third track
    // chaining reliable on Android WebView as well as desktop browsers.
    if (audio.readyState < HTMLMediaElement.HAVE_FUTURE_DATA) {
      pendingAutoplayRef.current = true;
      pendingTrackStartRef.current = true;
      return Promise.resolve();
    }

    // Coalesce simultaneous React effects into ONE media play request. On boot,
    // route/prefs/lifecycle effects can all ask for playback during the same
    // render. Letting each one call audio.play() created a race where an older
    // promise could resolve late and pause the track started by a newer call.
    if (playInFlightRef.current) return playInFlightRef.current;

    const requestSerial = playRequestSerialRef.current;
    audio.muted = false;
    // Apply the persisted level synchronously before starting. The ramp then
    // keeps later Awena/Settings volume transitions smooth.
    audio.volume = getTargetVolume();

    let nativePlay: Promise<void>;
    try {
      nativePlay = audio.play();
    } catch {
      pendingAutoplayRef.current = canPlay();
      return Promise.resolve();
    }

    const task = nativePlay
      .then(() => {
        // A PLAY route, mute, preview or source replacement can invalidate this
        // attempt while the browser is still resolving play(). Those code paths
        // already stop/replace the player, so a stale promise must NEVER pause a
        // newer valid playback.
        // A late native play resolution must not revive ambience during external playback.
        if (!canPlay()) {
          audio.muted = true;
          try { audio.pause(); } catch {}
          return;
        }
        if (requestSerial !== playRequestSerialRef.current) return;
        pendingAutoplayRef.current = false;
        pendingTrackStartRef.current = false;
        rampVolume(getTargetVolume(), 220);
        // The banner is deliberately NOT triggered here. Only the real media
        // `playing` event may announce a title.
      })
      .catch(() => {
        if (requestSerial === playRequestSerialRef.current && canPlay()) {
          pendingAutoplayRef.current = true;
        }
      })
      .finally(() => {
        if (playInFlightRef.current === task) playInFlightRef.current = null;
      });

    playInFlightRef.current = task;
    return task;
  }, [canPlay, getTargetVolume, rampVolume]);

  const resetPlaylist = React.useCallback((keepZone: NavigationMusicZone = zoneRef.current) => {
    const audio = audioRef.current;
    if (!audio) return;
    playRequestSerialRef.current += 1;
    playInFlightRef.current = null;
    try { audio.pause(); } catch {}
    cycleRef.current = [];
    cursorRef.current = 0;
    currentTrackIdRef.current = null;
    explicitTrackActiveRef.current = false;
    zoneRef.current = keepZone;
    pendingAutoplayRef.current = false;
    pendingTrackStartRef.current = false;
    if (keepZone) {
      rebuildCycle();
      loadNextTrack(audio);
    } else {
      try { audio.currentTime = 0; } catch {}
      audio.removeAttribute("src");
    }
  }, [loadNextTrack, rebuildCycle]);

  const hardStopForGameplay = React.useCallback(() => {
    // Invalidate every pending play() call before touching the element.
    playRequestSerialRef.current += 1;
    playInFlightRef.current = null;
    pendingAutoplayRef.current = false;
    pendingTrackStartRef.current = false;
    pausedByPreviewRef.current = false;
    zoneRef.current = null;
    cycleRef.current = [];
    cursorRef.current = 0;
    currentTrackIdRef.current = null;
    explicitTrackActiveRef.current = false;
    announcedTrackSerialRef.current = trackLoadSerialRef.current;
    clearNowPlayingTimers();
    setNowPlayingVisible(false);
    setNowPlaying(null);
    cancelVolumeRamp();

    const audio = audioRef.current;
    if (!audio) return;
    try { audio.pause(); } catch {}
    try { audio.currentTime = 0; } catch {}
    try { audio.removeAttribute("src"); } catch {}
    try { audio.load(); } catch {}
  }, [cancelVolumeRamp, clearNowPlayingTimers]);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    mountedRef.current = true;

    // Keep navigation music on its own media element. This is intentionally
    // separate from `dc-splash-audio`: sharing the React-managed splash player
    // caused the intro source/volume lifecycle to interfere with the first
    // navigation track after boot. The dedicated player is the architecture
    // that was working before the now-playing banner was introduced.
    const audio = new Audio();
    audio.preload = "auto";
    audio.loop = false;
    audio.autoplay = false;
    audio.muted = false;
    audio.volume = getTargetVolume();
    audioRef.current = audio;
    const unregisterAmbient = registerMssAmbientStop(suspendMssMusic);

    const onPlaying = () => {
      if (!mountedRef.current || !zoneRef.current || !canPlay()) { audio.muted=true; try { audio.pause(); } catch {} return; }
      pendingAutoplayRef.current = false;
      announceCurrentTrack();
    };
    const onCanPlay = () => {
      // Source changes are deliberately started from canplay. Calling play()
      // immediately after audio.load() is unreliable on Android WebView and was
      // the reason the playlist could stop after the first title.
      if (!mountedRef.current || !zoneRef.current || !canPlay()) return;
      if (pendingTrackStartRef.current || audio.paused || pendingAutoplayRef.current) {
        pendingTrackStartRef.current = false;
        void requestPlay();
      }
    };
    const advanceToNextTrack = () => {
      if (!mountedRef.current || !zoneRef.current || !canPlay()) return;

      // `ended` is the canonical signal, but some Android WebViews have also
      // been observed to expose `audio.ended === true` through `pause` without
      // reliably delivering the ended callback. Guard by source serial so both
      // signals can safely call this function without skipping two tracks.
      const completedSerial = trackLoadSerialRef.current;
      if (advancedTrackSerialRef.current === completedSerial) return;
      advancedTrackSerialRef.current = completedSerial;

      if (explicitTrackActiveRef.current) explicitTrackActiveRef.current = false;
      if (getEnabledTrackIds(prefsRef.current).length > 0 && loadNextTrack(audio)) {
        // loadNextTrack marks the source as pending; onCanPlay owns the actual
        // start so the transition is deterministic.
        return;
      }
      currentTrackIdRef.current = null;
      pendingTrackStartRef.current = false;
      try { audio.removeAttribute("src"); } catch {}
    };
    const onEnded = () => {
      advanceToNextTrack();
    };
    const onPause = () => {
      if (audio.ended) advanceToNextTrack();
    };
    const onError = () => {
      // A single damaged/unsupported asset must not kill the whole playlist.
      // Skip it and continue with the next enabled title.
      if (!mountedRef.current || !zoneRef.current || !canPlay()) return;
      advanceToNextTrack();
    };
    const onPlayGuard = () => { if (!canPlay()) suspendMssMusic(); };
    audio.addEventListener("play", onPlayGuard);
    audio.addEventListener("playing", onPlaying);
    audio.addEventListener("canplay", onCanPlay);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("error", onError);
    return () => {
      mountedRef.current = false;
      playRequestSerialRef.current += 1;
      playInFlightRef.current = null;
      cancelVolumeRamp();
      clearNowPlayingTimers();
      unregisterAmbient();
      audio.removeEventListener("play", onPlayGuard);
      audio.removeEventListener("playing", onPlaying);
      audio.removeEventListener("canplay", onCanPlay);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("error", onError);
      try { audio.pause(); } catch {}
      audioRef.current = null;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const onGameplayRouteState = (event: Event) => {
      const detail = (event as CustomEvent<GameplayRouteStateDetail>).detail;
      if (String(detail?.route || "").toLowerCase() === "training_mode") {
        // Live training play = no navigation music. Config, daily plan,
        // academy and floating sheets all remain navigation surfaces.
        setTrainingPlayActive(Boolean(detail.gameplay));
        if (detail.gameplay) hardStopForGameplay();
        return;
      }
      if (detail?.gameplay || isGameplayRouteName(detail?.route)) {
        hardStopForGameplay();
      }
    };
    window.addEventListener(GAMEPLAY_ROUTE_STATE_EVENT, onGameplayRouteState as EventListener);
    return () => window.removeEventListener(GAMEPLAY_ROUTE_STATE_EVENT, onGameplayRouteState as EventListener);
  }, [hardStopForGameplay]);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const onAwenaMusicRequest = (event: Event) => {
      const detail = (event as CustomEvent<AwenaNavigationMusicRequestDetail>).detail;
      if (detail?.action !== "play" || !detail.trackId) return;
      // Never let an Awena command bypass the PLAY silence contract.
      if (!zoneRef.current || gameplayActiveRef.current || isGameplayRouteName(routeRef.current)) return;
      const settings = prefsRef.current;
      if (isExternalMusicFocused() || mutedRef.current || !settings.masterEnabled || !settings.navigationMusicEnabled || settings.musicProvider !== "mss") return;
      const audio = audioRef.current;
      if (!audio) return;
      if (!loadRequestedTrack(audio, detail.trackId)) return;
      void requestPlay();
    };
    window.addEventListener(AWENA_NAVIGATION_MUSIC_REQUEST_EVENT, onAwenaMusicRequest as EventListener);
    return () => window.removeEventListener(AWENA_NAVIGATION_MUSIC_REQUEST_EVENT, onAwenaMusicRequest as EventListener);
  }, [loadRequestedTrack, requestPlay]);

  React.useEffect(() => {
    const previousZone = zoneRef.current;
    if (zone === previousZone) {
      if (zone) void requestPlay();
      return;
    }
    if (!zone) {
      hardStopForGameplay();
      return;
    }
    zoneRef.current = zone;
    resetPlaylist(zone);
    void requestPlay();
  }, [zone, hardStopForGameplay, requestPlay, resetPlaylist]);

  const playlistSignature = React.useMemo(() => JSON.stringify({
    enabledTrackIds: prefs.enabledTrackIds,
    trackOrder: prefs.trackOrder,
    mode: prefs.navigationPlaybackMode,
  }), [prefs.enabledTrackIds, prefs.trackOrder, prefs.navigationPlaybackMode]);

  const previousPlaylistSignatureRef = React.useRef(playlistSignature);
  React.useEffect(() => {
    if (previousPlaylistSignatureRef.current === playlistSignature) return;
    previousPlaylistSignatureRef.current = playlistSignature;
    if (!zoneRef.current) return;
    resetPlaylist(zoneRef.current);
    void requestPlay();
  }, [playlistSignature, requestPlay, resetPlaylist]);

  React.useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const allowed = !muted
      && prefs.masterEnabled
      && prefs.navigationMusicEnabled
      && prefs.musicProvider === "mss"
      && (explicitTrackActiveRef.current || getEnabledTrackIds(prefs).length > 0);
    if (!allowed) {
      try { audio.pause(); } catch {}
      clearNowPlayingTimers();
      setNowPlayingVisible(false);
      setNowPlaying(null);
      return;
    }
    if (zoneRef.current && !pausedByPreviewRef.current && !pausedByAwenaRef.current) void requestPlay();
  }, [muted, prefs.masterEnabled, prefs.navigationMusicEnabled, prefs.musicProvider, prefs.enabledTrackIds, clearNowPlayingTimers, requestPlay]);

  React.useEffect(() => {
    rampVolume(getTargetVolume(prefs), awenaSpeaking ? 180 : 520);
  }, [prefs.navigationVolume, prefs.duckAwenaEnabled, prefs.duckAwenaRatio, awenaSpeaking, getTargetVolume, rampVolume]);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const onAwenaAudioFocus = (event: Event) => {
      const detail = (event as CustomEvent<AwenaAudioFocusDetail>).detail;
      const active = typeof detail?.active === "boolean" ? detail.active : isAwenaAudioFocusActive();
      pausedByAwenaRef.current = active;
      if (active) {
        // Awena always gets exclusive audio priority: pause completely, keep the
        // current position, and resume the same track only after she is done.
        playRequestSerialRef.current += 1;
        playInFlightRef.current = null;
        pendingAutoplayRef.current = false;
        cancelVolumeRamp();
        try { audioRef.current?.pause(); } catch {}
      } else if (zoneRef.current && !pausedByPreviewRef.current) {
        void requestPlay();
      }
    };
    window.addEventListener(AWENA_AUDIO_FOCUS_EVENT, onAwenaAudioFocus as EventListener);
    // A voice/video can acquire focus before this component finishes mounting.
    if (isAwenaAudioFocusActive()) onAwenaAudioFocus(new CustomEvent(AWENA_AUDIO_FOCUS_EVENT, { detail: { active: true } }));
    return () => window.removeEventListener(AWENA_AUDIO_FOCUS_EVENT, onAwenaAudioFocus as EventListener);
  }, [cancelVolumeRamp, requestPlay]);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const onPreview = (event: Event) => {
      const active = !!(event as CustomEvent<{ active?: boolean }>).detail?.active;
      pausedByPreviewRef.current = active;
      if (active) {
        try { audioRef.current?.pause(); } catch {}
      } else {
        void requestPlay();
      }
    };
    window.addEventListener(NAVIGATION_MUSIC_PREVIEW_EVENT, onPreview as EventListener);
    return () => window.removeEventListener(NAVIGATION_MUSIC_PREVIEW_EVENT, onPreview as EventListener);
  }, [requestPlay]);


  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const retry = () => {
      if (!pendingAutoplayRef.current || !canPlay()) return;
      void requestPlay();
    };
    const retryWhenVisible = () => {
      if (document.visibilityState !== "visible") return;
      retry();
    };
    window.addEventListener("pointerdown", retry, { passive: true });
    window.addEventListener("keydown", retry);
    window.addEventListener("pageshow", retry);
    window.addEventListener("focus", retry);
    document.addEventListener("visibilitychange", retryWhenVisible);
    return () => {
      window.removeEventListener("pointerdown", retry);
      window.removeEventListener("keydown", retry);
      window.removeEventListener("pageshow", retry);
      window.removeEventListener("focus", retry);
      document.removeEventListener("visibilitychange", retryWhenVisible);
    };
  }, [canPlay, requestPlay]);

  const external = prefs.musicProvider === "mss" ? null : parseMusicPlaylist(prefs.musicProvider,prefs.externalPlaylists[prefs.musicProvider]);
  const audioOn = !muted && prefs.masterEnabled; // external player does not depend on MSS ambience
  // Closing the expanded UI keeps an engaged player mounted. Explicit stop, mute,
  // authorization loss and gameplay departure still remove playback.
  const authorizedExternal = musicAuth.ready && prefs.musicProvider!=='mss' && prefs.musicProvider!=='deezer' && prefs.musicProvider!=='tidal' && !!external && !!getMusicAccount(prefs.musicProvider,musicAuth.userId||null)?.playlists.some(item=>item.url===external.url);
  const showExternal = musicUiAllowed && !!zone && audioOn && playerEngaged && authorizedExternal && (prefs.musicProvider==='plexamp'||musicPageVisible);
  const desktopDocked=desktop&&route==='tournament_view'&&!!headerDock&&showExternal&&!musicPanelOpen;
  const panelVisible=musicPanelOpen||desktopDocked;
  const trackKey=showExternal?`${musicAuth.userId||'local'}:${prefs.musicProvider}:${external?.url}`:'';
  React.useLayoutEffect(()=>{if(detailsKey.current!==trackKey){detailsKey.current=trackKey;setTrackDetails(null);}},[trackKey]);
  React.useEffect(()=>{if(!musicUiAllowed||!zone){setMusicPanelOpen(false);setPlayerEngaged(false);}},[musicUiAllowed,zone]);
  React.useEffect(()=>{if(!authorizedExternal||!audioOn)setPlayerEngaged(false);},[authorizedExternal,audioOn]);
  // Claim before either child can start, and retain focus during pause, buffering,
  // track changes, and dock resizing. Only teardown releases the session lock.
  React.useLayoutEffect(()=>{
    const owner=focusOwner.current;
    if(!showExternal)return;
    focusActiveRef.current=true;
    claimExternalMusicFocus(owner);
    suspendNavigationMusicForExternal();
    return ()=>{focusActiveRef.current=false;releaseExternalMusicFocus(owner);};
  },[showExternal]);
  const onExternalPlaybackStart=React.useCallback(()=>{
    if(!focusActiveRef.current)return;
    claimExternalMusicFocus(focusOwner.current);
    suspendMssMusic();
    suspendNavigationMusicForExternal();
  },[suspendMssMusic]);
  const externalVolumeSupported=prefs.musicProvider==='youtube'||prefs.musicProvider==='plexamp';
  const connectedAccount=musicAuth.ready&&(['youtube','plexamp'] as const).some(provider=>!!getMusicAccount(provider,musicAuth.userId||null));
  const togglePanel=()=>{if(!musicPanelOpen){setSelectedProvider(prefs.musicProvider!=="mss"?prefs.musicProvider:(readMusicAccountHint(musicAuth.userId||null)?.provider||prefs.musicProvider));if(authorizedExternal&&audioOn)setPlayerEngaged(true);}setMusicPanelOpen(v=>!v);setVolumeOpen(false);};
  const activePlaylist = authorizedExternal && prefs.musicProvider!=="mss" && prefs.musicProvider!=="deezer" ? getMusicAccount(prefs.musicProvider,musicAuth.userId||null)?.playlists.find(item=>item.url===external?.url) : undefined;


  const accent = (theme as any)?.navAccent ?? theme.primary ?? "#22e6ff";
  const panel = theme.navBackground
    ?? (theme as any)?.navBg
    ?? `linear-gradient(135deg, ${theme.card ?? "#090b12"}, ${theme.bg ?? "#05060a"})`;
  const text = theme.text ?? "#ffffff";

  return (<>
    {musicUiAllowed&&zone&&headerDock ? createPortal(<>
      {desktopDocked ? <span className={`mss-music-desktop-reserve ${prefs.musicProvider==='youtube'?'is-youtube':'is-plex'} ${volumeOpen?'has-volume':''}`} aria-hidden="true"/> :
      <button className={`mss-music-header-chip ${connectedAccount?"has-account":""}`} type="button" data-mss-music-revision={MUSIC_DOCK_REVISION} aria-label={L('Ouvrir le lecteur musical','Open music player','Abrir reproductor')} aria-expanded={musicPanelOpen} onClick={togglePanel} style={{'--mss-music-accent':accent} as React.CSSProperties}>
        <span className="mss-music-chip-avatar">{showExternal&&(trackDetails?.artistImage||trackDetails?.albumImage)?<img alt="" src={trackDetails.artistImage||trackDetails.albumImage}/>:<MusicDockIcon name="music"/>}</span>
        {showExternal&&<span className="mss-music-chip-label"><strong>{trackDetails?.artist||MUSIC_PROVIDER_NAMES[prefs.musicProvider]}</strong><small>{trackDetails?.title||activePlaylist?.name||L('Playlist','Playlist','Lista')}</small></span>}
      </button>}
    </>,headerDock.element):null}
    {musicUiAllowed&&zone&&(musicPanelOpen||showExternal) ? createPortal(<section className={`mss-music-dock-player ${musicPanelOpen?"is-expanded":"is-reduced"} ${desktopDocked?"is-header-docked":""} ${!panelVisible?"is-chip-only":""} ${prefs.musicProvider==="youtube"?"is-youtube":""} ${prefs.musicProvider==="plexamp"?"is-plex":""}`} data-mss-music-revision={MUSIC_DOCK_REVISION} aria-label="Music player" style={{"--mss-music-accent":accent,position:"fixed",zIndex:30049,left:desktopDocked?headerDock?.left:undefined,top:desktopDocked?headerDock?.top:undefined,boxSizing:"border-box",display:panelVisible?"flex":"none",flexDirection:"column",overflow:"hidden",padding:8,borderRadius:18,background:"#111520",color:text,border:`1px solid ${accent}55`,boxShadow:"0 12px 32px #000b"} as React.CSSProperties}>
      <div className="mss-music-dock-controls">
        <button className="mss-music-nav-button is-active" type="button" onClick={togglePanel} aria-label={L('Musique','Music','Música')} title={`${L('Musique','Music','Música')} · ${MUSIC_DOCK_VERSION_LABEL}`} aria-expanded={musicPanelOpen}><MusicDockIcon name="music"/></button>
        <div className="mss-music-dock-actions">
          <button className="mss-music-nav-button" type="button" onClick={()=>{if(showExternal&&externalVolumeSupported)setExternalMuted(v=>!v);else{if(muted&&authorizedExternal)setPlayerEngaged(true);setMuted(!muted);}}} aria-pressed={showExternal&&externalVolumeSupported?externalMuted:muted} aria-label={(showExternal&&externalVolumeSupported?externalMuted:muted)?L("Rétablir le son","Unmute","Activar sonido"):L("Couper le son","Mute","Silenciar")} title={L('Son','Sound','Sonido')}><MusicDockIcon name={(showExternal&&externalVolumeSupported?externalMuted:muted)?'mute':'sound'}/></button>
          {showExternal&&externalVolumeSupported&&<button className={`mss-music-nav-button ${volumeOpen?'is-active':''}`} type="button" onClick={()=>setVolumeOpen(v=>!v)} aria-expanded={volumeOpen} aria-label={L('Volume','Volume','Volumen')} title={L('Volume','Volume','Volumen')}><MusicDockIcon name="volume"/></button>}
          {showExternal&&<button className="mss-music-nav-button" type="button" onClick={()=>{setPlayerEngaged(false);setMusicPanelOpen(false);setVolumeOpen(false);}} aria-label={L('Arrêter la lecture','Stop playback','Detener reproducción')} title={L('Arrêter','Stop','Detener')}><MusicDockIcon name="stop"/></button>}
          <button className="mss-music-nav-button" type="button" onClick={togglePanel} aria-label={musicPanelOpen?L("Réduire le lecteur","Minimize player","Minimizar reproductor"):L("Agrandir le lecteur","Expand player","Ampliar reproductor")} title={musicPanelOpen?L('Réduire','Minimize','Minimizar'):L('Agrandir','Expand','Ampliar')}><MusicDockIcon name={musicPanelOpen?'reduce':'expand'}/></button>
        </div>
      </div>
      {volumeOpen&&showExternal&&externalVolumeSupported&&<div className="mss-music-volume"><label htmlFor="mss-external-music-volume">{L('Volume','Volume','Volumen')} · {Math.round(externalVolume*100)}%</label><input id="mss-external-music-volume" type="range" min={0} max={1} step={.01} value={externalVolume} onChange={e=>{setExternalVolume(Number(e.target.value));setExternalMuted(false);}}/></div>}
      <div className={`mss-music-dock-body ${musicPanelOpen&&showExternal?"has-player":""}`} ref={playerPanel} style={{minHeight:0,overflowY:"auto",overscrollBehavior:"contain"}}>
      {showExternal&&prefs.musicProvider==="plexamp"&&external?<PlexMusicPlayer key={external.url} owner={musicAuth.userId||null} url={external.url} volume={externalMuted?0:externalVolume} minimized={!musicPanelOpen} paused={externalFocus} onTrack={showTrackTitle} onTrackDetails={onTrackDetails} onPlaybackStart={onExternalPlaybackStart}/>:null}
      {showExternal&&prefs.musicProvider!=="mss"&&prefs.musicProvider!=="plexamp"&&external?<ExternalPlaylistPlayer key={external.url} provider={prefs.musicProvider} url={external.url} name={activePlaylist?.name} accent={accent} volume={externalVolume} muted={externalMuted} minimized={!musicPanelOpen} owner={musicAuth.userId||null} onTrack={showTrackTitle} onTrackDetails={onTrackDetails} videoAllowed={panelVisible} onPlaybackStart={onExternalPlaybackStart}/>:null}
      {musicPanelOpen&&<div className="mss-music-provider-bar" style={{display:"flex",justifyContent:"space-around",flexWrap:"wrap",gap:4,margin:"6px 0"}}>{MUSIC_PROVIDERS.map(provider=><button key={provider} type="button" aria-label={MUSIC_PROVIDER_NAMES[provider]} aria-pressed={selectedProvider===provider} title={MUSIC_PROVIDER_NAMES[provider]} onClick={()=>{setSelectedProvider(provider);if(provider==='mss'){setPlayerEngaged(false);updateAudioPreferences({musicProvider:'mss',navigationMusicEnabled:true});}}} style={{padding:7,borderRadius:12,background:selectedProvider===provider?`${accent}15`:'transparent',border:`1px solid ${selectedProvider===provider?accent:'transparent'}`}}><MusicProviderIcon provider={provider}/></button>)}</div>}
      {musicPanelOpen&&selectedProvider&&selectedProvider!=='mss'&&<MusicAccountPlaylists compact key={selectedProvider} provider={selectedProvider} selectedUrl={prefs.musicProvider===selectedProvider?prefs.externalPlaylists[selectedProvider]:undefined} onSelect={url=>{const parsed=parseMusicPlaylist(selectedProvider,url);if(parsed){suspendMssMusic();setMuted(false);setPlayerEngaged(true);updateAudioPreferences({masterEnabled:true,musicProvider:selectedProvider,navigationMusicEnabled:false,externalPlaylists:{...getAudioPreferences().externalPlaylists,[selectedProvider]:parsed.url}});}}} onDisconnect={()=>{const current=getAudioPreferences();const externalPlaylists={...current.externalPlaylists};delete externalPlaylists[selectedProvider];updateAudioPreferences({externalPlaylists,...(current.musicProvider===selectedProvider?{musicProvider:'mss' as const}:{})});}}/>}
      {musicPanelOpen&&prefs.musicProvider==='youtube'&&!desktop&&showExternal&&<small style={{opacity:.75}}>{L('Sur téléphone, réduire arrête la vidéo YouTube.','On mobile, minimizing stops the YouTube video.','En móvil, minimizar detiene el vídeo de YouTube.')}</small>}
      {musicPanelOpen&&selectedProvider===prefs.musicProvider&&selectedProvider!=='mss'&&authorizedExternal&&!audioOn&&<small role="status">{L('Son général désactivé : réactive le son pour afficher le lecteur.','Sound off: enable sound to display the player.','Sonido desactivado: activa el sonido para mostrar el reproductor.')}</small>}
      {musicPanelOpen&&<small className="mss-music-revision" style={{display:"block",textAlign:"right",opacity:.65,fontSize:10,marginTop:4}}>MSS Music · {MUSIC_DOCK_VERSION_LABEL}</small>}
      {musicPanelOpen&&selectedProvider==='mss'&&<small>{nowPlaying?.title||L('Playlist intégrée','Built-in playlist','Lista integrada')}</small>}
      </div>
    </section>,document.body):null}
    {nowPlaying ? <div
      aria-live="polite"
      aria-atomic="true"
      style={{
        position: "fixed",
        zIndex: 10050,
        top: "calc(env(safe-area-inset-top, 0px) + 7px)",
        left: "50%",
        maxWidth: "min(calc(100vw - 28px), 360px)",
        transform: nowPlayingVisible ? "translate(-50%, 0) scale(1)" : "translate(-50%, -10px) scale(.97)",
        opacity: nowPlayingVisible ? 1 : 0,
        transition: "opacity 240ms ease, transform 280ms cubic-bezier(.2,.8,.2,1)",
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          minHeight: 30,
          padding: "5px 11px 5px 7px",
          borderRadius: 999,
          border: `1px solid ${accent}88`,
          background: panel,
          color: text,
          boxShadow: `0 8px 24px rgba(0,0,0,.34), 0 0 18px ${accent}35`,
          backdropFilter: nativeRuntime ? "none" : "blur(14px) saturate(1.18)",
          WebkitBackdropFilter: nativeRuntime ? "none" : "blur(14px) saturate(1.18)",
          overflow: "hidden",
        }}
      >
        <span
          aria-hidden="true"
          style={{
            width: 22,
            height: 22,
            flex: "0 0 22px",
            display: "grid",
            placeItems: "center",
            borderRadius: 999,
            color: accent,
            background: `${accent}18`,
            boxShadow: `inset 0 0 0 1px ${accent}48, 0 0 12px ${accent}25`,
          }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 18V5l10-2v13" />
            <circle cx="6" cy="18" r="3" />
            <circle cx="16" cy="16" r="3" />
          </svg>
        </span>
        <span
          style={{
            minWidth: 0,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            fontSize: 11.5,
            lineHeight: 1.1,
            fontWeight: 950,
            letterSpacing: .2,
            textShadow: `0 0 10px ${accent}35`,
          }}
        >
          {nowPlaying.title}
        </span>
      </div>
    </div>:null}
  </>);
}
