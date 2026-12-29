import type { DartsGameDef } from "./dartsGameRegistry";

export function configPathForGame(g: any): string {
    const raw = String(g?.configTab || g?.configPath || "");
    if (raw) return raw.startsWith("tab:") ? raw : `tab:${raw}`;

    // Les cartes Training et placeholders n'ont pas de route dédiée avec `_config`.
    if (g?.tab === "training" || g?.tab === "mode_not_ready") return `tab:${g.tab}`;

    // Trois routes natives n'ont volontairement PAS le suffixe `_config`.
    // Sinon la carte CRICKET / SHANGHAI / BATTLE ROYALE tombe sur GameSelect.
    if (g?.id === "enculette") return "tab:enculette_config";
    if (g?.tab === "cricket") {
      return g?.variantId ? `tab:cricket?variantId=${encodeURIComponent(String(g.variantId))}` : "tab:cricket";
    }
    if (["shanghai", "battle_royale"].includes(String(g?.tab || ""))) return `tab:${g.tab}`;

    // ✅ Variantes Cricket : ouvre l'onglet Cricket avec pré-sélection
    const baseGame = String(g?.baseGame || "");
    const variantId = String(g?.variantId || "");
    if ((baseGame || g?.tab) === "cricket" && variantId) {
      return `tab:cricket?variantId=${encodeURIComponent(variantId)}`;
    }
    if (g?.tab === "halve_it_config" && variantId === "split_score") {
      return "tab:halve_it_config?variantId=split_score";
    }
    if (g?.tab === "five_lives_config" && variantId === "chase") {
      return "tab:five_lives_config?variantId=chase";
    }
    if (g?.tab === "killer_config" && variantId) {
      return `tab:killer_config?gameId=${encodeURIComponent(String(g?.id || "killer_progressive"))}&variantId=${encodeURIComponent(variantId)}`;
    }

    const tab = String(g?.tab || "");
    if (tab) {
      // Wave61 partage un routeur de configuration : le gameId est obligatoire
      // pour que chaque carte ouvre bien SON mode au lieu du fallback (tug_rush).
      if (tab === "wave61_config") {
        return `tab:wave61_config?gameId=${encodeURIComponent(String(g?.id || ""))}`;
      }
      if (/config/i.test(tab)) return `tab:${tab}`;
      if (/_play$/i.test(tab)) return `tab:${tab.replace(/_play$/i, "_config")}`;
      if (/Play$/i.test(tab)) return `tab:${tab.replace(/Play$/i, "Config")}`;
      if (/Play/i.test(tab)) return `tab:${tab.replace(/Play/gi, "Config")}`;

      // ✅ si un jeu a un baseGame, on utilise cet onglet
      if (baseGame) return `tab:${baseGame}`;

      return `tab:${g.id}_config`;
    }
    if (baseGame) return `tab:${baseGame}`;
    return `tab:${g.id}_config`;
  }

  const NATIVE_ENTRY_TABS = new Set([
    "x01_config_v3", "cricket", "killer", "killer_config", "five_lives_config", "training", "mode_not_ready",
    "shanghai", "halve_it_config", "super_bull_config", "shooter_config",
    "bowling_config", "baseball_config", "president_config", "bss_king_config",
  ]);

export function resolveDartsGameEntry(g: DartsGameDef, title: string): {tab:string;params?:Record<string,unknown>} | null {
    const path = configPathForGame(g);
    const raw = path.startsWith("tab:") ? path.slice(4) : path;
    const [destination, query] = raw.split("?");
    if (!destination || /[\/#]/.test(destination)) return null;
    const destinationParams: Record<string, string> = {};
    if (query) for (const piece of query.split("&")) {
      const [key, val] = piece.split("=");
      if (key) destinationParams[decodeURIComponent(key)] = decodeURIComponent(val || "");
    }
    if (g.variantId && !destinationParams.variantId) destinationParams.variantId = g.variantId;
    if (g.id && (destination === "wave61_config" || destination === "darts_mode_config") && !destinationParams.gameId) destinationParams.gameId = g.id;

    if (NATIVE_ENTRY_TABS.has(destination) && !(
      // Ces presets accèdent directement à une configuration dans V156.
      (destination === "five_lives_config" && g.id === "chase") ||
      (destination === "halve_it_config" && g.id === "split_score")
    )) {
      return {tab:destination, params:Object.keys(destinationParams).length ? destinationParams : undefined};
    }
    return {tab:"darts_entry_choice", params:{
      gameId: g.id, entryTitle: title, destination,
      destinationParams, gamesCategory: g.category,
    }};
  }


/** Home includes training cards from the TrainingMenu, not just Games. */
export function resolveDartsHomeEntry(g: DartsGameDef, title: string) {
  if (!g.ready) return null;
  if (g.tab === "training") {
    if (g.id === "training_x01") return {tab:"training_x01"};
    if (g.id === "tour_horloge") return {tab:"training_clock"};
    return {tab:"training_mode",params:{modeId:g.id}};
  }
  return resolveDartsGameEntry(g,title);
}
