import * as React from "react";
import GlobalTopNav from "./GlobalTopNav";
import {setMusicVoiceActivity} from "../lib/musicVoiceActivity";
import {useYoutubeHeaderDock} from "../hooks/useYoutubeHeaderDock";
import {useUniversalMusicConnect} from "../hooks/useUniversalMusicConnect";
import {useWebMusicRecognition} from "../hooks/useWebMusicRecognition";
import WebMusicRecognitionPanel from "./settings/WebMusicRecognitionPanel";
import StreamingServiceLinks from "./settings/StreamingServiceLinks";
import NativeMusicConnectPanel from "./settings/NativeMusicConnectPanel";
import BandcampPilot from "./settings/BandcampPilot";
import {getBandcampSession,subscribeBandcampSession,selectBandcampSurface,setBandcampDockOpen,playBandcampSelection} from "../lib/bandcampSession";
import {getBandcampPlayback,subscribeBandcampPlayback,stopBandcampPlayback,toggleBandcampPlayback,nextBandcampTrack,previousBandcampTrack,setBandcampShuffle,setBandcampVolume,setBandcampInterrupted,seekBandcampPlayback,retryBandcampPlayback} from "../lib/bandcampPlayback";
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
import AppLogo from "../assets/MSS_LOGO_OFFICIEL.jpg";
import {MUSIC_PROVIDERS, isDirectMusicProviderEnabled, publicMusicSelection, type MusicProvider} from "../lib/externalMusic";
import { parseMusicPlaylist, MUSIC_PROVIDER_NAMES } from "../lib/externalMusic";
import { useAudio } from "../contexts/AudioContext";
import { useAwenaOptional } from "../awena/AwenaProvider";
import { useTheme } from "../contexts/ThemeContext";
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
  NAVIGATION_MUSIC_TRACKS,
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
const MUSIC_DOCK_REVISION = "MSS_GLOBAL_TOPNAV_P43_V99_VOLUME_ARTWORK";
const MUSIC_DOCK_VERSION_LABEL = "TOPNAV P4.3 · MUSIC CONNECT V99 · PC 0.3.2";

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
  go, organizationMode, organizationId,
}: {
  route: string;
  gameplayActive?: boolean;
  musicUiAllowed?: boolean;
  go: (route: any, params?: any) => void;
  organizationMode?: boolean;
  organizationId?: string | null;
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
  const [musicPanelOpen,setMusicPanelOpen]=React.useState(()=>getBandcampSession().dockRoute===route);
  const bandcampSelected=React.useSyncExternalStore(subscribeBandcampSession,()=>getBandcampSession().dockSelected,()=>false);
  const restoreBandcampDock=React.useSyncExternalStore(subscribeBandcampSession,()=>getBandcampSession().dockRoute===route,()=>false);
  React.useEffect(()=>{if(restoreBandcampDock&&musicUiAllowed&&zone)setMusicPanelOpen(true);},[restoreBandcampDock,musicUiAllowed,zone]);
  const [youtubeDock,setYoutubeDock]=React.useState(true);
  const [playerEngaged,setPlayerEngaged]=React.useState(false);
  const [youtubeHandoff,setYoutubeHandoff]=React.useState(false);
  const nativeMusic=useUniversalMusicConnect(musicUiAllowed);
  const detectedTrack=nativeMusic.track;
  const nativeSourceId=detectedTrack?.sourceId?.toLowerCase()||"";
  const nativeSource=detectedTrack?.source?.trim().toLowerCase()||"";
  const nativeArtist=detectedTrack?.artist?.trim().toLowerCase()||"";
  const ownSession=nativeSourceId==="com.multisportsscoring.app"||nativeSourceId.startsWith("com.multisportsscoring.app.")||
    nativeSource==="multisports scoring"||nativeSource==="mss"||
    (nativeArtist==="mss"&&NAVIGATION_MUSIC_TRACKS.some(t=>t.name.toLowerCase()===detectedTrack?.title?.trim().toLowerCase()));
  const nativeAuthorized=!!(nativeMusic.available&&nativeMusic.enabled&&nativeMusic.permission);
  const detectedExternal=nativeAuthorized&&!nativeMusic.unavailable&&!ownSession&&detectedTrack?.playing===true;
  const [nativePlaying,setNativePlaying]=React.useState(false);
  React.useEffect(()=>{
    if(!nativeAuthorized){setNativePlaying(false);return;}
    if(detectedExternal){setNativePlaying(true);return;}
    // The same release grace applies to a transient own/empty snapshot.
    const timer=window.setTimeout(()=>setNativePlaying(false),5000);
    return()=>window.clearTimeout(timer);
  },[nativeAuthorized,ownSession,detectedExternal]);
  const webRecognition=useWebMusicRecognition(musicUiAllowed&&!nativeMusic.available);
  // The share picker itself is not consent. Take audio focus only after the
  // selected tab has been accepted, or while a fresh recognition is displayed.
  const webFocus=musicUiAllowed&&!nativeMusic.available&&(!!webRecognition.track||(webRecognition.running&&webRecognition.status!=="sharing"));
  const webFocusOwner=React.useRef({});
  const [nativeYoutubeMode,setNativeYoutubeMode]=React.useState(true);
  const nativeYoutubeReady=nativeMusic.platform==="android"&&nativeMusic.available&&nativeMusic.enabled&&nativeMusic.permission&&nativeYoutubeMode;
  const nativeFocusOwner=React.useRef({});
  const resumeAmbientRef=React.useRef<boolean|null>(null);
  const focusOwner=React.useRef({});
  const focusActiveRef=React.useRef(false);
  const [externalVolume,setExternalVolume]=React.useState(()=>getAudioPreferences().navigationVolume);
  const [externalMuted,setExternalMuted]=React.useState(false);
  const [volumeOpen,setVolumeOpen]=React.useState(false);
  const playerPanel=React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(()=>{if(playerPanel.current)playerPanel.current.scrollTop=0;},[musicPanelOpen]);
  const bandcampPlayback=React.useSyncExternalStore(subscribeBandcampPlayback,getBandcampPlayback,getBandcampPlayback);
  const bandcampActive=!!bandcampPlayback.track;
  const bandcampTime=(seconds:number)=>{const n=Math.max(0,Math.floor(Number.isFinite(seconds)?seconds:0));return `${Math.floor(n/60)}:${String(n%60).padStart(2,'0')}`;};
  React.useEffect(()=>()=>stopBandcampPlayback(),[]);
  React.useLayoutEffect(()=>{setBandcampVolume(muted||!prefs.masterEnabled||externalMuted?0:externalVolume);},[muted,prefs.masterEnabled,externalMuted,externalVolume]);
  const [externalFocus,setExternalFocus]=React.useState(isAwenaAudioFocusActive());
  React.useEffect(()=>{const f=(e:Event)=>setExternalFocus(!!(e as CustomEvent<AwenaAudioFocusDetail>).detail?.active);window.addEventListener(AWENA_AUDIO_FOCUS_EVENT,f);return()=>window.removeEventListener(AWENA_AUDIO_FOCUS_EVENT,f);},[]);
  React.useLayoutEffect(()=>{setBandcampInterrupted(externalFocus);},[externalFocus]);
  React.useLayoutEffect(()=>{if(nativePlaying||!musicUiAllowed)stopBandcampPlayback();},[nativePlaying,musicUiAllowed]);
  const [selectedProvider,setSelectedProvider]=React.useState<MusicProvider|null>(null);
  const youtubeReady=!!accountClientIds.youtube;
  React.useEffect(()=>{if(selectedProvider&&!isDirectMusicProviderEnabled(selectedProvider,youtubeReady))setSelectedProvider('mss');},[selectedProvider,youtubeReady]);
  // P14: changing menus closes the UI but does not destroy the Plex session.
  React.useEffect(()=>{if(getBandcampSession().dockRoute!==route){setMusicPanelOpen(false);setBandcampDockOpen(null);}setVolumeOpen(false);},[route]);
  const [trackDetails,setTrackDetails]=React.useState<{artist:string;title:string;artistImage?:string;albumImage?:string}|null>(null);
  const detailsKey=React.useRef('');
  const onTrackDetails=React.useCallback((details:{artist:string;title:string;artistImage?:string;albumImage?:string})=>setTrackDetails(details),[]);
  const [musicPageVisible,setMusicPageVisible]=React.useState(()=>typeof document!=="undefined"&&document.visibilityState==="visible");
  React.useEffect(()=>{
    const onVisibility=()=>setMusicPageVisible(document.visibilityState==="visible");
    document.addEventListener("visibilitychange",onVisibility);onVisibility();
    return ()=>document.removeEventListener("visibilitychange",onVisibility);
  },[]);
  const [nowPlaying, setNowPlaying] = React.useState<NowPlayingBanner | null>(null);
  const [, setNowPlayingVisible] = React.useState(false);
  const [ambientTrack,setAmbientTrack]=React.useState<string|null>(null);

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
  React.useLayoutEffect(()=>{
    const owner=nativeFocusOwner.current;
    if(!nativePlaying)return;
    claimExternalMusicFocus(owner);
    suspendMssMusic();
    // Native detection is temporary focus, not a change to the saved ambience setting.
    setPlayerEngaged(false);
    return()=>releaseExternalMusicFocus(owner);
  },[nativePlaying,suspendMssMusic]);
  React.useLayoutEffect(()=>{
    const owner=webFocusOwner.current;
    if(!webFocus)return;
    claimExternalMusicFocus(owner);
    suspendMssMusic();
    // An explicit switch to external recognition must not leave the old
    // embedded playlist playing or obscure the recognized track.
    stopBandcampPlayback();
    setPlayerEngaged(false);
    // Unlike native focus, do not persist a changed ambience preference:
    // recognition is a temporary, user-authorized session.
    return()=>releaseExternalMusicFocus(owner);
  },[webFocus,suspendMssMusic]);
  React.useEffect(() => subscribeAudioPreferences(next => {
    const previous=prefsRef.current;
    if(getBandcampPlayback().track&&(next.musicProvider!==previous.musicProvider||(!previous.navigationMusicEnabled&&next.navigationMusicEnabled)||JSON.stringify(next.externalPlaylists)!==JSON.stringify(previous.externalPlaylists)))stopBandcampPlayback();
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

  const showNowPlayingBanner=React.useCallback((trackId:NavigationMusicTrackId)=>{const track=getNavigationMusicTrack(trackId);if(track){showTrackTitle(track.name,trackId);}},[showTrackTitle]);

  const awenaSpeakingRef=React.useRef(awenaSpeaking);
  React.useLayoutEffect(()=>{awenaSpeakingRef.current=awenaSpeaking;},[awenaSpeaking]);
  const getTargetVolume = React.useCallback((settings = prefsRef.current) => {
    const base = Math.max(0, Math.min(1, settings.navigationVolume));
    if (awenaSpeakingRef.current && settings.duckAwenaEnabled) return base * settings.duckAwenaRatio;
    return base;
  }, []);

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
      && !pausedByAwenaRef.current
      && !isAwenaAudioFocusActive();
  }, []);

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
    if (!audio.paused && !audio.ended && !audio.muted) return Promise.resolve();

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
        if (requestSerial !== playRequestSerialRef.current) return;
        if (!canPlay()) {
          audio.muted = true;
          try { audio.pause(); } catch {}
          return;
        }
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
      const trackId = currentTrackIdRef.current;
      setAmbientTrack(trackId ? getNavigationMusicTrack(trackId)?.name ?? null : null);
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
      setAmbientTrack(null);
      advanceToNextTrack();
    };
    const onPause = () => {
      if (audio.paused || audio.ended) setAmbientTrack(null);
      if (audio.ended) advanceToNextTrack();
    };
    const onError = () => {
      setAmbientTrack(null);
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
      if (pausedByAwenaRef.current === active) return;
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
  // Keep the external session mounted across routes and master mute. Only explicit
  // stop, authorization loss or leaving the private app shell releases playback.
  const authorizedExternal = musicAuth.ready && prefs.musicProvider!=='mss' && prefs.musicProvider!=='deezer' && prefs.musicProvider!=='tidal' && !!external && !!getMusicAccount(prefs.musicProvider,musicAuth.userId||null)?.playlists.some(item=>item.url===external.url);
  const showExternal = musicUiAllowed && playerEngaged && authorizedExternal && !nativePlaying && !bandcampActive && !webFocus;
  const voiceMusicOwner=React.useRef({});
  // Keep the reservation through buffering, voice interruptions and track changes.
  const protectVoiceMusic=(musicUiAllowed&&(nativePlaying||webFocus))||
    (audioOn&&(showExternal||bandcampActive||Boolean(zone&&prefs.musicProvider==="mss"&&prefs.navigationMusicEnabled&&(explicitTrackActiveRef.current||getEnabledTrackIds(prefs).length))));
  React.useLayoutEffect(()=>{setMusicVoiceActivity(voiceMusicOwner.current,protectVoiceMusic);},[protectVoiceMusic]);
  React.useLayoutEffect(()=>{const owner=voiceMusicOwner.current;return()=>setMusicVoiceActivity(owner,false);},[]);
  const headerVideoPosition=useYoutubeHeaderDock(route,showExternal&&prefs.musicProvider==="youtube"&&youtubeDock&&!!zone);
  const compactVideo=showExternal&&prefs.musicProvider==="youtube"&&youtubeDock&&!!zone&&!musicPanelOpen&&!youtubeHandoff&&headerVideoPosition?.mode==="video";
  const panelVisible=(musicPanelOpen||compactVideo)&&musicPageVisible;
  const trackKey=showExternal?`${musicAuth.userId||'local'}:${prefs.musicProvider}:${external?.url}`:'';
  React.useLayoutEffect(()=>{if(detailsKey.current!==trackKey){detailsKey.current=trackKey;setTrackDetails(null);}},[trackKey]);
  React.useEffect(()=>{if(!musicUiAllowed){setMusicPanelOpen(false);setPlayerEngaged(false);}},[musicUiAllowed]);
  React.useEffect(()=>{if(!authorizedExternal)setPlayerEngaged(false);},[authorizedExternal]);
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
  React.useEffect(()=>{if(!nativePlaying&&!bandcampActive&&!webFocus&&zone)void requestPlay();},[nativePlaying,bandcampActive,webFocus,zone,requestPlay]);
  const externalVolumeSupported=prefs.musicProvider==='youtube'||prefs.musicProvider==='plexamp';
  // This is a shared control, not a second player. Local MSS volume persists in
  // Audio preferences; the existing embedded-player volume remains session-local.
  const controlsExternalVolume=!nativePlaying&&!webFocus&&(bandcampActive||(showExternal&&externalVolumeSupported));
  const volumeControl={
    label:controlsExternalVolume
      ? L("Volume","Volume","Volumen") + " · " + (bandcampActive?"Bandcamp":MUSIC_PROVIDER_NAMES[prefs.musicProvider])
      : L("Volume MSS","MSS volume","Volumen MSS"),
    value:controlsExternalVolume?externalVolume:prefs.navigationVolume,
    onChange:(value:number)=>{
      if(controlsExternalVolume){setExternalVolume(value);setExternalMuted(false);}
      else updateAudioPreferences({navigationVolume:value});
    },
    notice:nativePlaying||webFocus
      ?L("Lecteur externe : règle son volume sur l’appareil ou dans son lecteur.","External playback: adjust its volume on the device or in its player.","Reproducción externa: ajusta su volumen en el dispositivo o reproductor.")
      :undefined,
  };
  const openPanel=()=>{setYoutubeHandoff(false);setYoutubeDock(true);setBandcampDockOpen(route);setSelectedProvider(publicMusicSelection(prefs.musicProvider!=="mss"?prefs.musicProvider:(readMusicAccountHint(musicAuth.userId||null)?.provider||prefs.musicProvider),youtubeReady));if(!bandcampActive&&authorizedExternal&&audioOn&&!nativePlaying&&!webFocus&&!(nativeYoutubeReady&&prefs.musicProvider==="youtube"))setPlayerEngaged(true);setMusicPanelOpen(true);};
  const closePanel=()=>{setMusicPanelOpen(false);setVolumeOpen(false);setBandcampDockOpen(null);};
  const activePlaylist = authorizedExternal && prefs.musicProvider!=="mss" && prefs.musicProvider!=="deezer" ? getMusicAccount(prefs.musicProvider,musicAuth.userId||null)?.playlists.find(item=>item.url===external?.url) : undefined;


  const accent = (theme as any)?.navAccent ?? theme.primary ?? "#22e6ff";
  const connectedTrack=nativeMusic.track;
  const nativeTrack=connectedTrack&&nativePlaying&&!ownSession?{...connectedTrack,artist:connectedTrack.artist||connectedTrack.source,title:connectedTrack.title||L("Titre non fourni","Title unavailable","Título no disponible")}:null;
  const openNativeYouTube=()=>{
    if(nativeMusic.platform!=="android")return;
    const url=selectedProvider==="youtube"||prefs.musicProvider==="youtube"?getAudioPreferences().externalPlaylists.youtube:undefined;
    const parsed=url?parseMusicPlaylist("youtube",url):null;
    const id=parsed?new URL(parsed.url).searchParams.get("list")||"":"";
    stopBandcampPlayback();setPlayerEngaged(false);suspendMssMusic();suspendNavigationMusicForExternal();void nativeMusic.openYouTubeMusic(id);
  };
  const startBandcamp=(index:number)=>{if(!musicAuth.ready||nativePlaying||!musicUiAllowed)return;if(webFocus||webRecognition.running)webRecognition.stop();setPlayerEngaged(false);setExternalMuted(false);suspendMssMusic();setMuted(false);updateAudioPreferences({masterEnabled:true});setBandcampVolume(externalVolume);playBandcampSelection(index);};
  const webTrack=webFocus&&webRecognition.track?{...webRecognition.track,artist:webRecognition.track.artist||L("Artiste non fourni","Artist unavailable","Artista no disponible")}:null;
  const webPendingTrack=webFocus&&webRecognition.running&&!webTrack?{artist:'MSS Music Connect',title:webRecognition.status==='silence'?L('Aucun son détecté','No sound detected','Sin sonido'):webRecognition.status==='title-not-visible'?L('Titre non trouvé','Title not found','Título no encontrado'):webRecognition.status==='not-found'?L('Morceau non reconnu','No match','Sin coincidencia'):webRecognition.status==='waiting'?L('Reviens dans MSS','Return to MSS','Vuelve a MSS'):L('Détection en cours…','Detecting…','Detectando…')}:null;
  // Preserve a terminal recognition diagnostic when no other player is showing.
  const webStatusLabels: Partial<Record<typeof webRecognition.status,string>> = {
    'ocr-unavailable': L('Lecture visuelle indisponible','Visual reading unavailable','Lectura visual no disponible'),
    'unsupported': L('Partage incompatible','Unsupported share','Compartición incompatible'),
    'no-audio': L('Audio non partagé','Audio not shared','Audio no compartido'),
    'silence': L('Aucun son détecté','No sound detected','Sin sonido'),
    'not-found': L('Morceau non reconnu','No match','Sin coincidencia'),
    'provider-error': webRecognition.diagnostic?.code ? `AudD #${webRecognition.diagnostic.code}` : webRecognition.diagnostic?.http ? `AudD HTTP ${webRecognition.diagnostic.http}` : webRecognition.diagnostic?.stage==='transport' ? L('Connexion AudD impossible','Cannot reach AudD','No se puede conectar a AudD') : webRecognition.diagnostic?.stage==='timeout' ? L('Délai AudD dépassé','AudD timeout','Tiempo AudD agotado') : L('Erreur HTTP 502 · voir diagnostic','HTTP 502 · see diagnostics','HTTP 502 · ver diagnóstico'),
    'recording-error': L('Capture audio impossible','Audio capture failed','Error de captura'),
    'timeout': L('Délai dépassé','Recognition timed out','Tiempo agotado'),
    'quota': L('Quota atteint','Quota reached','Cuota agotada'),
    'limit': L('Limite de session atteinte','Session limit reached','Límite de sesión'),
    'error': L('Reconnaissance indisponible','Recognition unavailable','Reconocimiento no disponible'),
    'cancelled': L('Partage annulé','Sharing cancelled','Compartición cancelada'),
    'ended': L('Partage terminé','Sharing ended','Compartición finalizada'),
  };
  const webDiagnosticTrack = musicUiAllowed&&!nativeMusic.available&&!webRecognition.running&&webStatusLabels[webRecognition.status] ? {artist:'MSS Music Connect',title:webStatusLabels[webRecognition.status]!}:null;
  const currentMusicTrack = webFocus ? (webTrack||webPendingTrack) : bandcampPlayback.track ? {artist:bandcampPlayback.track.artist||'Bandcamp',title:bandcampPlayback.track.title,albumImage:bandcampPlayback.art} : showExternal ? (trackDetails || {artist:MUSIC_PROVIDER_NAMES[prefs.musicProvider],title:activePlaylist?.name||L('Playlist','Playlist','Lista')}) : (nativeTrack || (zone && audioOn && prefs.musicProvider==='mss' && prefs.navigationMusicEnabled && ambientTrack ? {artist:'MSS',title:ambientTrack,artistImage:AppLogo} : null));
  const track = currentMusicTrack || webDiagnosticTrack;
  return musicUiAllowed ? <GlobalTopNav route={route} gameplayActive={!zone} go={go} organizationMode={organizationMode} organizationId={organizationId} open={musicPanelOpen} onOpen={openPanel} onClose={closePanel} track={track} volumeControl={volumeControl} nativeMusicPlaying={nativePlaying||webFocus} youtubeSuspended={showExternal&&prefs.musicProvider==="youtube"&&!panelVisible} compactVideo={compactVideo} headerVideoPosition={headerVideoPosition} onHideVideo={()=>setYoutubeDock(false)}>
    <section className="mss-control-player" data-mss-music-revision={MUSIC_DOCK_REVISION} aria-label="Music player" style={{"--mss-music-accent":accent} as React.CSSProperties}>
      <div className="mss-music-dock-controls">
        <button className="mss-music-nav-button is-active" type="button" onClick={closePanel} aria-label={L('Musique','Music','Música')} title={`${L('Musique','Music','Música')} · ${MUSIC_DOCK_VERSION_LABEL}`} aria-expanded={musicPanelOpen}><MusicDockIcon name="music"/></button>
        <div className="mss-music-dock-actions">
          <button className="mss-music-nav-button" type="button" onClick={()=>{if(bandcampActive||(showExternal&&externalVolumeSupported))setExternalMuted(v=>!v);else{if(muted&&authorizedExternal&&!nativePlaying&&!webFocus&&!(nativeYoutubeReady&&prefs.musicProvider==="youtube"))setPlayerEngaged(true);setMuted(!muted);}}} aria-pressed={(bandcampActive||(showExternal&&externalVolumeSupported))?externalMuted:muted} aria-label={((bandcampActive||(showExternal&&externalVolumeSupported))?externalMuted:muted)?L("Rétablir le son","Unmute","Activar sonido"):L("Couper le son","Mute","Silenciar")} title={L('Son','Sound','Sonido')}><MusicDockIcon name={((bandcampActive||(showExternal&&externalVolumeSupported))?externalMuted:muted)?'mute':'sound'}/></button>
          <button className={`mss-music-nav-button ${volumeOpen?'is-active':''}`} type="button" onClick={()=>setVolumeOpen(v=>!v)} aria-expanded={volumeOpen} aria-label={L('Volume','Volume','Volumen')} title={L('Volume','Volume','Volumen')}><MusicDockIcon name="volume"/></button>
          {showExternal&&<button className="mss-music-nav-button" type="button" onClick={()=>{setPlayerEngaged(false);setVolumeOpen(false);const previous=resumeAmbientRef.current;resumeAmbientRef.current=null;if(previous!==null){setSelectedProvider("mss");updateAudioPreferences({musicProvider:"mss",navigationMusicEnabled:previous});}}} aria-label={L('Arrêter la lecture','Stop playback','Detener reproducción')} title={L('Arrêter','Stop','Detener')}><MusicDockIcon name="stop"/></button>}
          <button className="mss-music-nav-button" type="button" onClick={closePanel} aria-label={musicPanelOpen?L("Réduire le lecteur","Minimize player","Minimizar reproductor"):L("Agrandir le lecteur","Expand player","Ampliar reproductor")} title={musicPanelOpen?L('Réduire','Minimize','Minimizar'):L('Agrandir','Expand','Ampliar')}><MusicDockIcon name={musicPanelOpen?'reduce':'expand'}/></button>
        </div>
      </div>
      {volumeOpen&&<div className="mss-music-volume"><label htmlFor="mss-external-music-volume">{volumeControl.label} · {Math.round(volumeControl.value*100)}%</label><input id="mss-external-music-volume" type="range" min={0} max={1} step={.01} value={volumeControl.value} onChange={e=>volumeControl.onChange(Number(e.target.value))}/>{volumeControl.notice&&<small>{volumeControl.notice}</small>}</div>}
      <div className={`mss-music-dock-body ${musicPanelOpen&&showExternal?"has-player":""}`} ref={playerPanel} style={{minHeight:0,overflowY:"auto",overscrollBehavior:"contain"}}>
      {showExternal&&prefs.musicProvider==="plexamp"&&external?<PlexMusicPlayer key={external.url} owner={musicAuth.userId||null} url={external.url} volume={muted||externalMuted?0:externalVolume} minimized={!musicPanelOpen} paused={externalFocus} onTrack={showTrackTitle} onTrackDetails={onTrackDetails} onPlaybackStart={onExternalPlaybackStart}/>:null}
      {showExternal&&prefs.musicProvider!=="mss"&&prefs.musicProvider!=="plexamp"&&external?<ExternalPlaylistPlayer key={external.url} provider={prefs.musicProvider} url={external.url} name={activePlaylist?.name} accent={accent} volume={externalVolume} muted={muted||externalMuted} minimized={!musicPanelOpen} owner={musicAuth.userId||null} onTrack={showTrackTitle} onTrackDetails={onTrackDetails} videoAllowed={panelVisible} onPlaybackStart={onExternalPlaybackStart} onOpenExternally={()=>{setYoutubeHandoff(true);closePanel();}}/>:null}
      {musicPanelOpen&&<NativeMusicConnectPanel music={nativeMusic} L={L} onOpenYouTube={openNativeYouTube} nativeYoutubeMode={nativeYoutubeMode} setNativeYoutubeMode={setNativeYoutubeMode}/>}
      {musicPanelOpen&&!nativeMusic.available&&(webRecognition.visibleSupported||webRecognition.supported)&&<details open={webRecognition.running||undefined} style={{padding:6,fontSize:12}}><summary style={{cursor:"pointer"}}>{L("Secours navigateur (facultatif)","Browser fallback (optional)","Alternativa web (opcional)")}</summary><WebMusicRecognitionPanel recognition={webRecognition} L={L}/></details>}
      {musicPanelOpen&&<details open={showExternal||bandcampActive||undefined} style={{padding:6,fontSize:12}}><summary style={{cursor:"pointer"}}>{L("Services musicaux","Music services","Servicios musicales")}</summary><div className="mss-music-provider-bar" style={{display:"flex",justifyContent:"space-around",flexWrap:"wrap",gap:4,margin:"6px 0"}}>{MUSIC_PROVIDERS.filter(provider=>provider!=="deezer").map(provider=><button key={provider} type="button" aria-label={MUSIC_PROVIDER_NAMES[provider]} aria-pressed={!bandcampSelected&&selectedProvider===provider} disabled={!isDirectMusicProviderEnabled(provider,youtubeReady)} title={isDirectMusicProviderEnabled(provider,youtubeReady)?MUSIC_PROVIDER_NAMES[provider]:L("Connexion directe en attente","Direct connection pending","Conexión directa pendiente")} onClick={()=>{if(!isDirectMusicProviderEnabled(provider,youtubeReady))return;selectBandcampSurface("dock",false);setSelectedProvider(provider);if(provider==='mss'&&!nativePlaying){if(webFocus||webRecognition.running)webRecognition.stop();stopBandcampPlayback();resumeAmbientRef.current=null;setPlayerEngaged(false);updateAudioPreferences({musicProvider:'mss',navigationMusicEnabled:true});}}} style={{padding:7,borderRadius:12,opacity:isDirectMusicProviderEnabled(provider,youtubeReady)?1:.38,filter:isDirectMusicProviderEnabled(provider,youtubeReady)?"none":"grayscale(1)",cursor:isDirectMusicProviderEnabled(provider,youtubeReady)?"pointer":"not-allowed",background:!bandcampSelected&&selectedProvider===provider?`${accent}15`:'transparent',border:`1px solid ${!bandcampSelected&&selectedProvider===provider?accent:'transparent'}`}}><MusicProviderIcon provider={provider}/><span>{provider==="mss"?"MSS":provider==="youtube"?"YouTube":provider==="plexamp"?"Plexamp":MUSIC_PROVIDER_NAMES[provider]}</span>{!isDirectMusicProviderEnabled(provider,youtubeReady)&&<small>{L("En attente","Pending","Pendiente")}</small>}</button>)}<button type="button" aria-label="Bandcamp" aria-pressed={bandcampSelected} title="Bandcamp · bêta" onClick={()=>{selectBandcampSurface("dock",true);setBandcampDockOpen(route);}} style={{padding:7,borderRadius:12,background:bandcampSelected?`${accent}15`:"transparent",border:`1px solid ${bandcampSelected?accent:"transparent"}`}}><MusicProviderIcon provider="bandcamp-pilot"/><span>Bandcamp</span></button></div>

      <StreamingServiceLinks L={L} onOpenDeezer={nativeMusic.platform==="android"&&nativeMusic.available?()=>nativeMusic.openDeezer(""):undefined}/>
      {musicPanelOpen&&nativePlaying&&<small role="status">{L("Lecture externe active : arrête-la dans ton application musicale avant de lancer une autre source MSS.","External playback active: stop it in your music app before playing another MSS source.","Reproducción externa activa: detenla en tu app antes de iniciar otra fuente MSS.")}</small>}
       {musicPanelOpen&&bandcampActive&&<div style={{display:'grid',gap:8,padding:10,border:'1px solid #629aa855',borderRadius:12}}>
        <div style={{display:'flex',gap:10,alignItems:'center'}}>{bandcampPlayback.art&&<img src={bandcampPlayback.art} referrerPolicy="no-referrer" alt="" width={44} height={44} style={{borderRadius:7,objectFit:'cover'}}/>}<div style={{flex:1,minWidth:0}}><strong>{bandcampPlayback.track?.title}</strong><small style={{display:'block'}}>{bandcampPlayback.track?.artist||'Bandcamp'} · {bandcampPlayback.index+1}/{bandcampPlayback.total}</small></div></div>
        <div style={{display:'flex',justifyContent:'center',gap:8,flexWrap:'wrap'}}>
          <button type="button" className="mss-music-nav-button" aria-label={L('Précédent','Previous','Anterior')} onClick={previousBandcampTrack}><MusicDockIcon name="previous"/></button>
          <button type="button" className="mss-music-nav-button" aria-label={L('Lecture / pause','Play / pause','Reproducir / pausa')} onClick={toggleBandcampPlayback}><MusicDockIcon name={bandcampPlayback.status==='playing'||bandcampPlayback.status==='loading'?'pause':'play'}/></button>
          <button type="button" className="mss-music-nav-button" aria-label={L('Suivant','Next','Siguiente')} onClick={nextBandcampTrack}><MusicDockIcon name="next"/></button>
          <button type="button" className="mss-music-nav-button" aria-label={L('Arrêter','Stop','Detener')} onClick={stopBandcampPlayback}><MusicDockIcon name="stop"/></button>
          <button type="button" aria-pressed={bandcampPlayback.shuffle} className={`mss-music-nav-button ${bandcampPlayback.shuffle?'is-active':''}`} title={L('Lecture aléatoire','Shuffle','Aleatorio')} onClick={()=>setBandcampShuffle(!bandcampPlayback.shuffle)}>⤨</button>
        </div>
        {bandcampPlayback.duration>0&&<div style={{display:'grid',gap:4}}><input type="range" min={0} max={bandcampPlayback.duration} step={1} value={Math.min(bandcampPlayback.position||0,bandcampPlayback.duration)} disabled={!bandcampPlayback.seekable} onChange={e=>seekBandcampPlayback(Number(e.target.value))} aria-label={L('Position de lecture','Playback position','Posición de reproducción')} style={{width:'100%',accentColor:accent}}/><small style={{display:'flex',justifyContent:'space-between',fontVariantNumeric:'tabular-nums'}}><span>{bandcampTime(bandcampPlayback.position)}</span><span>{bandcampTime(bandcampPlayback.duration)}</span></small></div>}
        {bandcampPlayback.status==='loading'&&<small role="status">{L('Chargement du flux Bandcamp…','Loading Bandcamp stream…','Cargando audio…')}</small>}
        {bandcampPlayback.error&&<small role="alert" style={{color:'#ff9d9d'}}>{bandcampPlayback.error==='blocked'?L('Lecture bloquée par le navigateur. Appuie sur Lecture.','Browser blocked playback. Press Play.','Pulsa Reproducir.'):bandcampPlayback.error==='timeout'?L('Le flux ne démarre pas après 20 secondes.','The stream did not start within 20 seconds.','El audio no arrancó en 20 segundos.'):bandcampPlayback.error==='network'?L('Le flux a été interrompu par le réseau.','The stream was interrupted by the network.','La red interrumpió el audio.'):bandcampPlayback.error==='unsupported'?L('Format audio ou accès au flux non pris en charge par le navigateur.','Audio format or stream access not supported by the browser.','Formato o acceso no compatible con el navegador.') : L('Flux audio Bandcamp indisponible. Réessaie ou sélectionne un autre titre.','Bandcamp audio unavailable. Retry or select another track.','Audio no disponible. Reintenta u otro título.')}</small>}
        {bandcampPlayback.error&&<button type="button" className="mss-music-nav-button" style={{width:'auto',justifySelf:'center',paddingInline:12}} onClick={retryBandcampPlayback}>{L('Réessayer','Retry','Reintentar')}</button>}
      </div>}
      {musicPanelOpen&&bandcampSelected&&<BandcampPilot onPlay={nativePlaying?undefined:startBandcamp}/>}
      {musicPanelOpen&&!bandcampSelected&&selectedProvider&&selectedProvider!=='mss'&&selectedProvider!=='deezer'&&isDirectMusicProviderEnabled(selectedProvider,youtubeReady)&&<MusicAccountPlaylists compact key={selectedProvider} provider={selectedProvider} selectedUrl={prefs.musicProvider===selectedProvider?prefs.externalPlaylists[selectedProvider]:undefined} onSelect={url=>{const parsed=parseMusicPlaylist(selectedProvider,url);if(!parsed)return;if(webFocus||webRecognition.running)webRecognition.stop();stopBandcampPlayback();if(selectedProvider==="youtube"&&nativeYoutubeReady){const id=new URL(parsed.url).searchParams.get("list");if(!id)return;setPlayerEngaged(false);suspendMssMusic();suspendNavigationMusicForExternal();updateAudioPreferences({musicProvider:"youtube",navigationMusicEnabled:false,externalPlaylists:{...getAudioPreferences().externalPlaylists,youtube:parsed.url}});void nativeMusic.openYouTubeMusic(id);return;}if(nativePlaying)return;if(parsed){if(getAudioPreferences().musicProvider==="mss")resumeAmbientRef.current=getAudioPreferences().navigationMusicEnabled;suspendMssMusic();setMuted(false);setPlayerEngaged(true);updateAudioPreferences({masterEnabled:true,musicProvider:selectedProvider,navigationMusicEnabled:false,externalPlaylists:{...getAudioPreferences().externalPlaylists,[selectedProvider]:parsed.url}});}}} onDisconnect={()=>{const current=getAudioPreferences();const externalPlaylists={...current.externalPlaylists};delete externalPlaylists[selectedProvider];updateAudioPreferences({externalPlaylists,...(current.musicProvider===selectedProvider?{musicProvider:'mss' as const}:{})});}}/>}
      {musicPanelOpen&&prefs.musicProvider==='youtube'&&showExternal&&<small style={{opacity:.75}}>{headerVideoPosition?.mode==='video'?L('Réduire conserve le lecteur si le ticker est assez grand.','Minimize keeps the player if the header is large enough.','Minimizar conserva el reproductor si hay espacio suficiente.'):L('Le petit ticker affiche une miniature : la lecture intégrée est suspendue. Utilise « Écouter dans YouTube » pour continuer dans un autre onglet.','The small header shows a thumbnail: embedded playback pauses. Use “Listen in YouTube” to continue in another tab.','La cabecera pequeña muestra una miniatura: la reproducción integrada se pausa. Usa « Escuchar en YouTube » para continuar en otra pestaña.')}</small>}
      {musicPanelOpen&&!bandcampSelected&&selectedProvider===prefs.musicProvider&&selectedProvider!=='mss'&&authorizedExternal&&!audioOn&&!showExternal&&<small role="status">{L('Son général désactivé : réactive le son pour afficher le lecteur.','Sound off: enable sound to display the player.','Sonido desactivado: activa el sonido para mostrar el reproductor.')}</small>}
      {musicPanelOpen&&<small className="mss-music-revision" style={{display:"block",textAlign:"right",opacity:.65,fontSize:10,marginTop:4}}>MSS Music · {MUSIC_DOCK_VERSION_LABEL}</small>}
      {musicPanelOpen&&!bandcampSelected&&selectedProvider==='mss'&&<small>{nowPlaying?.title||L('Playlist intégrée','Built-in playlist','Lista integrada')}</small>}
      </details>}
      </div>
    </section>
  </GlobalTopNav> : null;
}
