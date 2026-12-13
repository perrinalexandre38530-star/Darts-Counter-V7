import { MUSIC_PROVIDERS, parseMusicPlaylist, type MusicProvider, type ExternalMusicProvider } from "./externalMusic";
import { NAVIGATION_MUSIC_TRACK_IDS, type NavigationMusicTrackId } from "./navigationMusicCatalog";

export type NavigationPlaybackMode = "random" | "ordered";
export type AudioSfxCategory = "gameplay" | "impact" | "arcade" | "ui";

export type AudioPreferences = {
  version: 11;
  musicProvider: MusicProvider;
  externalPlaylists: Partial<Record<ExternalMusicProvider,string>>;
  masterEnabled: boolean;
  navigationMusicEnabled: boolean;
  navigationVolume: number;
  navigationPlaybackMode: NavigationPlaybackMode;
  enabledTrackIds: NavigationMusicTrackId[];
  trackOrder: NavigationMusicTrackId[];
  duckAwenaEnabled: boolean;
  duckAwenaRatio: number;
  gameplaySfxEnabled: boolean;
  impactSfxEnabled: boolean;
  arcadeSfxEnabled: boolean;
  gameplaySfxVolume: number;
  uiSfxEnabled: boolean;
  uiSfxVolume: number;
};

export const AUDIO_PREFERENCES_STORAGE_KEY = "dc_audio_preferences_v2";
export const AUDIO_PREFERENCES_EVENT = "dc:audio-preferences-changed";
export const NAVIGATION_MUSIC_PREVIEW_EVENT = "dc:navigation-music-preview";

const ORIGINAL_DEFAULT_TRACK_IDS: NavigationMusicTrackId[] = [
  "stadium_pulse",
  "victory_circuit",
  "neon_overdrive",
  "electric_horizon",
];

const VERSION_3_DEFAULT_TRACK_IDS: NavigationMusicTrackId[] = [
  ...ORIGINAL_DEFAULT_TRACK_IDS,
  "midnight_enigma",
  "shadow_frequency",
  "titan_groove",
  "night_drive",
];

const VERSION_4_DEFAULT_TRACK_IDS: NavigationMusicTrackId[] = [
  ...VERSION_3_DEFAULT_TRACK_IDS,
  "stellar_riot",
  "bass_nebula",
  "orbital_echo",
  "garage_impact",
];

const VERSION_5_DEFAULT_TRACK_IDS: NavigationMusicTrackId[] = [
  ...VERSION_4_DEFAULT_TRACK_IDS,
  "pixel_ascension",
  "dreamwave_horizon",
  "steel_reactor",
  "arena_uprising",
];

const VERSION_6_DEFAULT_TRACK_IDS: NavigationMusicTrackId[] = [
  ...VERSION_5_DEFAULT_TRACK_IDS,
  "stone_reverie",
  "obsidian_flow",
];

const VERSION_7_DEFAULT_TRACK_IDS: NavigationMusicTrackId[] = [
  ...VERSION_6_DEFAULT_TRACK_IDS,
  "heartwave_anthem",
  "linear_skyline",
  "oriental_surge",
  "neon_caravan",
];

const VERSION_8_DEFAULT_TRACK_IDS: NavigationMusicTrackId[] = [
  ...VERSION_7_DEFAULT_TRACK_IDS,
  "bassline_jackpot",
  "pulse_wager",
  "distorted_horizon",
  "temporal_drive",
  "scoring_overture",
];

// V9 playlist: preserve existing users’ selection while enabling the newly appended tracks
// only when they previously had every available track enabled.
const VERSION_9_DEFAULT_TRACK_IDS: NavigationMusicTrackId[] = NAVIGATION_MUSIC_TRACK_IDS.slice(0, -13);
const VERSION_10_DEFAULT_TRACK_IDS: NavigationMusicTrackId[] = NAVIGATION_MUSIC_TRACK_IDS.slice(0, -4);

export const DEFAULT_AUDIO_PREFERENCES: AudioPreferences = {
  version: 11,
  musicProvider: "mss",
  externalPlaylists: {},
  masterEnabled: true,
  navigationMusicEnabled: true,
  navigationVolume: 0.22,
  navigationPlaybackMode: "random",
  enabledTrackIds: [...NAVIGATION_MUSIC_TRACK_IDS],
  trackOrder: [...NAVIGATION_MUSIC_TRACK_IDS],
  duckAwenaEnabled: true,
  duckAwenaRatio: 0.25,
  gameplaySfxEnabled: true,
  impactSfxEnabled: true,
  arcadeSfxEnabled: true,
  gameplaySfxVolume: 1,
  uiSfxEnabled: true,
  uiSfxVolume: 1,
};

const clamp01 = (value: unknown, fallback: number) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(0, Math.min(1, parsed));
};

const sanitizeTrackIds = (value: unknown, fallback: NavigationMusicTrackId[]) => {
  const rows = Array.isArray(value) ? value : fallback;
  const valid = rows
    .map((entry) => String(entry || "") as NavigationMusicTrackId)
    .filter((entry) => NAVIGATION_MUSIC_TRACK_IDS.includes(entry));
  return Array.from(new Set(valid));
};

export function sanitizeAudioPreferences(value: unknown): AudioPreferences {
  const raw = value && typeof value === "object" ? (value as Partial<AudioPreferences> & { version?: number }) : {};
  const rawVersion = Number(raw.version || 0);
  const trackOrder = sanitizeTrackIds(raw.trackOrder, [...NAVIGATION_MUSIC_TRACK_IDS]);
  for (const id of NAVIGATION_MUSIC_TRACK_IDS) {
    if (!trackOrder.includes(id)) trackOrder.push(id);
  }

  const storedEnabledTrackIds = sanitizeTrackIds(raw.enabledTrackIds, [...NAVIGATION_MUSIC_TRACK_IDS]);
  const hadOriginalDefaultPlaylist = rawVersion > 0
    && rawVersion < 3
    && storedEnabledTrackIds.length === ORIGINAL_DEFAULT_TRACK_IDS.length
    && ORIGINAL_DEFAULT_TRACK_IDS.every((id) => storedEnabledTrackIds.includes(id));
  const hadVersion3DefaultPlaylist = rawVersion === 3
    && storedEnabledTrackIds.length === VERSION_3_DEFAULT_TRACK_IDS.length
    && VERSION_3_DEFAULT_TRACK_IDS.every((id) => storedEnabledTrackIds.includes(id));
  const hadVersion4DefaultPlaylist = rawVersion === 4
    && storedEnabledTrackIds.length === VERSION_4_DEFAULT_TRACK_IDS.length
    && VERSION_4_DEFAULT_TRACK_IDS.every((id) => storedEnabledTrackIds.includes(id));
  const hadVersion5DefaultPlaylist = rawVersion === 5
    && storedEnabledTrackIds.length === VERSION_5_DEFAULT_TRACK_IDS.length
    && VERSION_5_DEFAULT_TRACK_IDS.every((id) => storedEnabledTrackIds.includes(id));
  const hadVersion6DefaultPlaylist = rawVersion === 6
    && storedEnabledTrackIds.length === VERSION_6_DEFAULT_TRACK_IDS.length
    && VERSION_6_DEFAULT_TRACK_IDS.every((id) => storedEnabledTrackIds.includes(id));
  const hadVersion7DefaultPlaylist = rawVersion === 7
    && storedEnabledTrackIds.length === VERSION_7_DEFAULT_TRACK_IDS.length
    && VERSION_7_DEFAULT_TRACK_IDS.every((id) => storedEnabledTrackIds.includes(id));
  const hadVersion8DefaultPlaylist = rawVersion === 8
    && storedEnabledTrackIds.length === VERSION_8_DEFAULT_TRACK_IDS.length
    && VERSION_8_DEFAULT_TRACK_IDS.every((id) => storedEnabledTrackIds.includes(id));
  const hadVersion9DefaultPlaylist = rawVersion === 9
    && storedEnabledTrackIds.length === VERSION_9_DEFAULT_TRACK_IDS.length
    && VERSION_9_DEFAULT_TRACK_IDS.every((id) => storedEnabledTrackIds.includes(id));
  const hadVersion10DefaultPlaylist = rawVersion === 10
    && storedEnabledTrackIds.length === VERSION_10_DEFAULT_TRACK_IDS.length
    && VERSION_10_DEFAULT_TRACK_IDS.every((id) => storedEnabledTrackIds.includes(id));
  const enabledTrackIds = hadOriginalDefaultPlaylist || hadVersion3DefaultPlaylist || hadVersion4DefaultPlaylist || hadVersion5DefaultPlaylist || hadVersion6DefaultPlaylist || hadVersion7DefaultPlaylist || hadVersion8DefaultPlaylist || hadVersion9DefaultPlaylist || hadVersion10DefaultPlaylist
    ? [...NAVIGATION_MUSIC_TRACK_IDS]
    : storedEnabledTrackIds;

  const externalPlaylists: Partial<Record<ExternalMusicProvider,string>> = {};
  for(const provider of ["youtube","deezer","plexamp","tidal"] as const){
    const playlist=parseMusicPlaylist(provider,raw.externalPlaylists?.[provider]);
    if(playlist)externalPlaylists[provider]=playlist.url;
  }
  const musicProvider= MUSIC_PROVIDERS.includes(raw.musicProvider as MusicProvider) && (raw.musicProvider === "mss" || externalPlaylists[raw.musicProvider as ExternalMusicProvider]) ? raw.musicProvider as MusicProvider : "mss";
  return {
    version: 11,
    musicProvider,
    externalPlaylists,
    masterEnabled: raw.masterEnabled !== false,
    navigationMusicEnabled: raw.navigationMusicEnabled !== false,
    navigationVolume: clamp01(raw.navigationVolume, DEFAULT_AUDIO_PREFERENCES.navigationVolume),
    navigationPlaybackMode: raw.navigationPlaybackMode === "ordered" ? "ordered" : "random",
    enabledTrackIds,
    trackOrder,
    duckAwenaEnabled: raw.duckAwenaEnabled !== false,
    duckAwenaRatio: clamp01(raw.duckAwenaRatio, DEFAULT_AUDIO_PREFERENCES.duckAwenaRatio),
    gameplaySfxEnabled: raw.gameplaySfxEnabled !== false,
    impactSfxEnabled: raw.impactSfxEnabled !== false,
    arcadeSfxEnabled: raw.arcadeSfxEnabled !== false,
    gameplaySfxVolume: clamp01(raw.gameplaySfxVolume, DEFAULT_AUDIO_PREFERENCES.gameplaySfxVolume),
    uiSfxEnabled: raw.uiSfxEnabled !== false,
    uiSfxVolume: clamp01(raw.uiSfxVolume, DEFAULT_AUDIO_PREFERENCES.uiSfxVolume),
  };
}

// External account playlist IDs are private session data, not saved settings.
let sessionSelection: Pick<AudioPreferences,'musicProvider'|'externalPlaylists'> = {musicProvider:'mss',externalPlaylists:{}};
export function clearExternalMusicSelection(){
  if(sessionSelection.musicProvider!=='mss'||Object.keys(sessionSelection.externalPlaylists).length)updateAudioPreferences({musicProvider:'mss',externalPlaylists:{}});
}
export function getAudioPreferences(): AudioPreferences {
  if (typeof window === "undefined") return {
    ...DEFAULT_AUDIO_PREFERENCES,
    enabledTrackIds: [...DEFAULT_AUDIO_PREFERENCES.enabledTrackIds],
    trackOrder: [...DEFAULT_AUDIO_PREFERENCES.trackOrder],
  };
  try {
    const raw = window.localStorage.getItem(AUDIO_PREFERENCES_STORAGE_KEY);
    const stored=raw?JSON.parse(raw):null;
    // Migrate only the old external music selection, leaving every other setting intact.
    if(stored && (Object.keys(stored.externalPlaylists||{}).length || (stored.musicProvider&&stored.musicProvider!=='mss'))){
      try{window.localStorage.setItem(AUDIO_PREFERENCES_STORAGE_KEY,JSON.stringify({...stored,musicProvider:'mss',externalPlaylists:{}}));}catch{}
    }
    return sanitizeAudioPreferences({...stored,...sessionSelection});
  } catch {
    return {
      ...DEFAULT_AUDIO_PREFERENCES,
      ...sessionSelection,
      enabledTrackIds: [...DEFAULT_AUDIO_PREFERENCES.enabledTrackIds],
      trackOrder: [...DEFAULT_AUDIO_PREFERENCES.trackOrder],
    };
  }
}

function emitAudioPreferences(next: AudioPreferences) {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(new CustomEvent(AUDIO_PREFERENCES_EVENT, { detail: next }));
  } catch {}
}

export function setAudioPreferences(nextValue: unknown): AudioPreferences {
  const next = sanitizeAudioPreferences(nextValue);
  // External playback and the continuous MSS menu soundtrack are independent.
  // Persist ONLY the off switch, never an external account or playlist. Other
  // MSS tabs on this origin already subscribe to this preference via storage.
  if (next.musicProvider !== "mss") next.navigationMusicEnabled = false;
  sessionSelection={musicProvider:next.musicProvider,externalPlaylists:{...next.externalPlaylists}};
  if (typeof window !== "undefined") {
    try { window.localStorage.setItem(AUDIO_PREFERENCES_STORAGE_KEY, JSON.stringify({...next,musicProvider:"mss",externalPlaylists:{}})); } catch {}
    emitAudioPreferences(next);
  }
  return next;
}

export function updateAudioPreferences(patch: Partial<AudioPreferences>): AudioPreferences {
  return setAudioPreferences({ ...getAudioPreferences(), ...patch, version: 11 });
}

export function suspendNavigationMusicForExternal(): void {
  const current = getAudioPreferences();
  if (current.navigationMusicEnabled) updateAudioPreferences({ navigationMusicEnabled: false });
}

export function resetAudioPreferences(): AudioPreferences {
  return setAudioPreferences({ ...DEFAULT_AUDIO_PREFERENCES, enabledTrackIds: [...NAVIGATION_MUSIC_TRACK_IDS], trackOrder: [...NAVIGATION_MUSIC_TRACK_IDS] });
}

export function subscribeAudioPreferences(listener: (prefs: AudioPreferences) => void) {
  if (typeof window === "undefined") return () => {};
  const onChange = (event: Event) => {
    const detail = (event as CustomEvent<AudioPreferences>)?.detail;
    listener(detail ? sanitizeAudioPreferences(detail) : getAudioPreferences());
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key === AUDIO_PREFERENCES_STORAGE_KEY) listener(getAudioPreferences());
  };
  window.addEventListener(AUDIO_PREFERENCES_EVENT, onChange as EventListener);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(AUDIO_PREFERENCES_EVENT, onChange as EventListener);
    window.removeEventListener("storage", onStorage);
  };
}

export function getEnabledTrackIds(prefs = getAudioPreferences()): NavigationMusicTrackId[] {
  const enabled = new Set(prefs.enabledTrackIds);
  return prefs.trackOrder.filter((id) => enabled.has(id));
}


export function isMasterAudioEnabled(prefs = getAudioPreferences()): boolean {
  return prefs.masterEnabled;
}

export function isAudioCategoryEnabled(category: AudioSfxCategory, prefs = getAudioPreferences()): boolean {
  if (!prefs.masterEnabled) return false;
  if (category === "ui") return prefs.uiSfxEnabled;
  if (!prefs.gameplaySfxEnabled) return false;
  if (category === "impact") return prefs.impactSfxEnabled;
  if (category === "arcade") return prefs.arcadeSfxEnabled;
  return true;
}

export function resolveAudioVolume(localVolume: number, category: AudioSfxCategory, prefs = getAudioPreferences()): number {
  if (!isAudioCategoryEnabled(category, prefs)) return 0;
  const local = clamp01(localVolume, 1);
  const global = category === "ui" ? prefs.uiSfxVolume : prefs.gameplaySfxVolume;
  return Math.max(0, Math.min(1, local * global));
}
