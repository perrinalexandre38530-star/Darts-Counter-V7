export type LiveBroadcast = { name:string; logoUrl?:string; watchUrl?:string };
import type { DartsOrganizationRef } from "../sportsLive/dartsOrganizationMetadata";
export type DartsLiveRegion =
  | "global"
  | "france"
  | "francophone"
  | "uk_ireland"
  | "north_america"
  | "oceania"
  | "spain"
  | "latin_america"
  | "dach"
  | "benelux"
  | "italy"
  | "portugal"
  | "nordic_baltic"
  | "poland"
  | "czechia"
  | "balkans"
  | "eastern_europe"
  | "turkey"
  | "arab_middle_east"
  | "india_asia"
  | "japan_asia"
  | "china_asia"
  | "europe"
  | "asia"
  | "africa";

export type DartsLiveSourceKind =
  | "governing_body"
  | "live_scores"
  | "tour"
  | "streaming"
  | "calendar"
  | "results";

export type DartsLiveSource = {
  id: string;
  name: string;
  shortName?: string;
  description: string;
  kind: DartsLiveSourceKind;
  regions: DartsLiveRegion[];
  locales?: string[];
  official: boolean;
  homeUrl: string;
  scoresUrl?: string;
  resultsUrl?: string;
  calendarUrl?: string;
  watchUrl?: string;
  badges?: string[];
  /** Directory links are not automatically imported score feeds. */
  accessMode?: "directory" | "api_key" | "agreement";
  countryCode?: string;
  countryName?: string;
};

export type DartsLiveLocaleProfile = {
  locale: string;
  label: string;
  preferredRegions: DartsLiveRegion[];
  fallbackRegions: DartsLiveRegion[];
};

export type DartsCompetitionMeta = {
  organizations?: DartsOrganizationRef[];
  continent?: string | null;
  countryCode?: string | null;
  countryName?: string | null;
  family?: "national_teams" | "continental" | "domestic_league" | "domestic_cup" | "regional" | "amateur" | "youth" | "women" | "world" | "other" | null;
  level?: "elite" | "pro" | "semi_pro" | "amateur" | "grassroots" | "mixed" | null;
  tier?: string | null;
  gender?: "men" | "women" | "mixed" | null;
  age?: string | null;
  regionLabel?: string | null;
  logoUrl?: string | null;
  logoPageUrl?: string | null;
};

/** Published per-match statistics. Missing fields are unknown, not zero. */
export type DartsMatchStats = {
  average3?: number;
  first9Average?: number;
  count180?: number;
  highestCheckout?: number;
  checkoutHits?: number;
  checkoutAttempts?: number;
  legsWon?: number;
  setsWon?: number;
};

export type DartsLivePlayer = {
  organizations?: DartsOrganizationRef[];
  matchStats?: DartsMatchStats;
  id?: string | null;
  name: string;
  score?: number | null;
  countryCode?: string | null;
  photoUrl?: string | null;
  /** Verified club/team crest, not a news image or generic federation favicon. */
  logoUrl?: string | null;
};

export type DartsLiveFixture = {
  broadcast?: LiveBroadcast;
  id: string;
  competition?: string | null;
  round?: string | null;
  competitionMeta?: DartsCompetitionMeta | null;
  startsAt?: string | null;
  date?: string | null;
  players: DartsLivePlayer[];
  raw?: unknown;
  sourceName?: string | null;
  sourceUrl?: string | null;
};

export type DartsLiveResult = {
  id: string;
  /** Date de vérification d’une archive embarquée, pas une date de collecte en direct. */
  verifiedArchiveOn?: string;
  playedOn?: string | null;
  competition?: string | null;
  round?: string | null;
  competitionMeta?: DartsCompetitionMeta | null;
  winner: DartsLivePlayer;
  loser: DartsLivePlayer;
  raw?: unknown;
  sourceName?: string | null;
  sourceUrl?: string | null;
};

export type DartsLiveMatch = {
  broadcast?: LiveBroadcast;
  id: string;
  liveAsOf?: string | null;
  competition?: string | null;
  round?: string | null;
  competitionMeta?: DartsCompetitionMeta | null;
  startsAt?: string | null;
  players: DartsLivePlayer[];
  raw?: unknown;
  sourceName?: string | null;
  sourceUrl?: string | null;
};

export type DartsLiveApiOverview = {
  configured: boolean;
  provider: "dartsapi";
  plan?: string | null;
  dataAsOf?: string | null;
  liveAvailable: boolean;
  liveReason?: string | null;
  live: DartsLiveMatch[];
  fixtures: DartsLiveFixture[];
  results: DartsLiveResult[];
  warnings?: string[];
};
