export type ViewerTvMenuItem = {
  id: string;
  label: string;
  subtitle: string;
  tab?: string;
  kind?: "route" | "scoreboard";
};

export const VIEWER_TV_MENU: ViewerTvMenuItem[] = [
  { id: "scoreboard", label: "LANCER / REPRENDRE", subtitle: "Nouvelle partie ou scoreboard live", kind: "scoreboard" },
  { id: "games", label: "SPORTS", subtitle: "Choisir une discipline", tab: "gameSelect", kind: "route" },
  { id: "profiles", label: "PROFILS", subtitle: "Joueurs et équipes", tab: "profiles", kind: "route" },
  { id: "online", label: "ONLINE", subtitle: "Communauté et parties", tab: "online", kind: "route" },
  { id: "stats", label: "STATS", subtitle: "Performances et historiques", tab: "statsHub", kind: "route" },
  { id: "agenda", label: "AGENDA", subtitle: "Événements et séances", tab: "agenda", kind: "route" },
  { id: "settings", label: "RÉGLAGES", subtitle: "Écrans et préférences", tab: "settings", kind: "route" },
];

const REMOTE_ALLOWED_TABS = new Set([
  "home",
  "gameSelect",
  "games",
  "profiles",
  "online",
  "stats",
  "statsHub",
  "agenda",
  "settings",
  "cast_host",
  "viewer_host",
  "x01setup",
  "x01_config_v3",
]);

const GAMEPLAY_TABS = new Set([
  "x01",
  "x01_play_v3",
  "cricket",
  "killer_play",
  "shanghai_play",
  "petanque_play",
  "babyfoot_play",
  "pingpong_play",
  "golf_play",
  "darts_mode_play",
  "five_lives_play",
  "warfare_play",
  "battle_royale_play",
  "training_x01_play",
]);

const LABELS: Record<string, string> = {
  home: "Accueil",
  gameSelect: "Sports",
  games: "Sports",
  profiles: "Profils",
  online: "Online",
  stats: "Stats",
  statsHub: "Stats",
  agenda: "Agenda",
  settings: "Réglages",
  cast_host: "Écrans",
  viewer_host: "Viewer",
  x01setup: "X01 · Configuration",
  x01_config_v3: "X01 · Configuration",
  x01: "X01",
  x01_play_v3: "X01 · Partie",
  cricket: "Cricket",
  killer_play: "Killer · Partie",
  shanghai_play: "Shanghai · Partie",
  petanque_play: "Pétanque · Partie",
  babyfoot_play: "Baby-foot · Partie",
  pingpong_play: "Ping-pong · Partie",
  golf_play: "Golf · Partie",
};

export function isViewerRemoteTabAllowed(tab: string) {
  const value = String(tab || "");
  if (REMOTE_ALLOWED_TABS.has(value)) return true;
  // Une TV connectée peut ouvrir les véritables écrans PLAY de l'application.
  if (isViewerGameplayRoute(value)) return true;
  // Les entrées et configurations des modes partagent exactement le même
  // routeur que sur le téléphone ; ne pas les bloquer par une ancienne liste.
  if (/^[a-z][a-z0-9._-]{0,72}$/.test(value) &&
      /(?:_config|_setup|_menu|_home|_stats|_entry_choice|_quick|_arcade)$/.test(value) &&
      !/(?:^admin_|^auth_|^account_|^billing_|^payment_)/.test(value)) return true;

  // Les écrans TV peuvent ouvrir les configurations de jeu déjà existantes
  // sans transformer la télécommande en routeur arbitraire. On limite aux
  // familles de routes de configuration/menus connues de l'application.
  if (/^(?:petanque|babyfoot|pingpong|molkky|dice|foot|darts|killer|shanghai|warfare|five_lives|halve_it|count_up|prisoner|super_bull|happy_mille|jdc|game_170|bobs_27|bowling|knockout|shooter|darts_racer|baseball|attrape_moi|president|football|rugby|capital|loterie|departements|cargo|ocean_control|tic_tac_toe|batard|golf|scram|enculette).*_config$/.test(value)) return true;

  return [
    "cricket",
    "shanghai",
    "battle_royale",
    "training",
    "tournaments",
    "running_plan",
    "fit_plan",
    "esports_rooms",
    "esports_matches",
    "esports_tournaments",
    "esports_profile",
    "esports_stats",
  ].includes(value);
}

export function isViewerGameplayRoute(tab: string) {
  const value = String(tab || "");
  if (GAMEPLAY_TABS.has(value)) return true;
  return /(?:_play|\.play)$/.test(value) && !/(replay|player)/.test(value);
}

export function viewerRouteLabel(tab: string) {
  const value = String(tab || "");
  if (LABELS[value]) return LABELS[value];
  if (!value) return "MULTISPORTS SCORING";
  return value
    .replace(/[._-]+/g, " ")
    .replace(/\b\w/g, (m) => m.toUpperCase());
}

export function viewerMenuIndexForRoute(tab: string) {
  const value = String(tab || "");
  if (isViewerGameplayRoute(value)) return 0;
  if (["gameSelect", "games", "home", "x01setup", "x01_config_v3"].includes(value)) return 1;
  if (value.startsWith("profile")) return 2;
  if (value === "online" || value.startsWith("spectator") || value.startsWith("message")) return 3;
  if (value.startsWith("stats") || value.includes("leaderboard")) return 4;
  if (value === "agenda" || value.includes("calendar")) return 5;
  if (value === "settings" || value.startsWith("cast_") || value.startsWith("viewer_")) return 6;
  return 1;
}

export function sanitizeViewerRouteParams(params: any) {
  if (!params || typeof params !== "object") return null;
  const allowedKeys = [
    "screenTab",
    "tab",
    "view",
    "gamesView",
    "gamesCategory",
    "gamesSubcategory",
    "gamesSubCategory",
    "gamesFilter",
    "launchMode",
    "modeId",
    "entryTitle",
    "destination",
    "from",
    "id",
    "matchId",
    "resumeId",
    "historyMatchId",
    "profileId",
    "playerId",
    "initialPlayerId",
    "quickParty",
    "online",
    "resume",
    "initialStatsSubTab",
    "mode",
    "sport",
    "organizationId",
    "sessionId",
    "roomId",
    "gameId",
    "variantId",
    "baseGame",
    "preset",
    "format",
    "presetCategory",
    "presetVariantId",
    "presetMode",
    "presetTarget",
    "forceMode",
    "onlineMode",
    "lobbyCode",
    "lobbyId",
    "fresh",
    "variant",
    "game",
  ];
  const out: Record<string, string | number | boolean | null> = {};
  for (const key of allowedKeys) {
    const value = params[key];
    if (value == null) continue;
    if (["string", "number", "boolean"].includes(typeof value)) out[key] = value as any;
  }
  // Les jeux récents transportent également leurs paramètres de configuration
  // sous forme d'objet. Ne pas les perdre pendant la navigation téléphone → TV.
  // Les paramètres de lancement des modes ne sont pas limités à X01.
  // On conserve les données sérialisables utiles (joueurs, variantes, reprise),
  // mais jamais les images volumineuses, les fonctions ou les données secrètes.
  let remaining = 180_000;
  for (const key of [
    "config", "gameConfig", "x01ConfigV3", "cfg", "destinationParams",
    "quickPlayers", "players", "teams", "initialState", "snapshot", "rec",
    "resumeDraft", "payload", "settings",
  ]) {
    const value = params[key];
    if (!value || typeof value !== "object") continue;
    try {
      const seen = new WeakSet<object>();
      const json = JSON.stringify(value, (_k, v) => {
        if (/(?:password|secret|auth(?:orization)?|access[_-]?token|refresh[_-]?token|private[_-]?key)/i.test(_k)) return undefined;
        if (typeof v === "function" || typeof v === "bigint") return undefined;
        if (typeof v === "string" && (v.startsWith("data:image/") || v.length > 24_000)) return undefined;
        if (v && typeof v === "object") {
          if (seen.has(v)) return undefined;
          seen.add(v);
        }
        return v;
      });
      if (json && json.length <= 75_000 && json.length <= remaining) {
        (out as Record<string, any>)[key] = JSON.parse(json);
        remaining -= json.length;
      }
    } catch {}
  }
  return Object.keys(out).length ? out : null;
}
