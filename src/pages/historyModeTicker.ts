// History artwork only. Exact filename matching prevents unrelated game tickers
// (e.g. Tossit football instead of Darts football). No generic sport logo.
const keyOf = (value: unknown) => String(value ?? "").toLowerCase().normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "").replace(/[’']/g, "").replace(/[^a-z0-9]/g, "");
const aliases: Record<string, string> = {
  leg: "x01", x01duo: "x01", x01multi: "x01", x01solo: "x01", x01v3: "x01", x01online: "x01",
  "301": "x01", "501": "x01", "701": "x01", "901": "x01",
  challenge_solo: "challenge", challenge_multi: "challenge", challengesolo: "challenge", challengemulti: "challenge",
  killerprogressif: "killer_progressive", progressivekiller: "killer_progressive",
  cutthroat: "cricket_cut_throat", cricketcutthroat: "cricket_cut_throat", encullette: "enculette", enculettevache: "enculette", encullettevache: "enculette", vache: "enculette",
  les5vies: "five_lives", "5vies": "five_lives", big6: "gros_6", batard: "bastard", clock: "tour_horloge", tourdelhorloge: "tour_horloge", trainingclock: "tour_horloge", aroundtheclock: "tour_horloge",
  countup: "count_up", ptithun: "ptit_1", petit1: "ptit_1", fiftyonebyfive: "51_by_5", "51by5": "51_by_5", mariokart: "darts_racer", game170: "v170", "170": "v170", mode170: "v170",
  departements: "territories", territory: "territories", territories: "territories", departments: "territories",
  dartspetanque: "closest_center", dartfootball: "football", dartsfootball: "football", footballdarts: "football", catchme: "attrape_moi", catchmeifyoucan: "attrape_moi",
  lemexicain: "mexicain", lottery: "loterie", trainingx01: "training_x01",
};
// Normalize aliases once, so legacy spelling and punctuation remain equivalent.
const aliasIndex = new Map(Object.entries(aliases).map(([id, name]) => [keyOf(id), keyOf(name)]));
const canonical = (value: unknown) => aliasIndex.get(keyOf(value)) || keyOf(value);
const cricketVariants = new Set(["master", "tactics", "english", "spanish", "hidden", "pickit", "wildcard", "lowball", "mickeymouse", "suddendeath", "wildmouse", "quickie", "random", "cutthroat"]);

export function createHistoryModeTickerResolver(assets: Record<string, string>) {
  const index = new Map<string, string>();
  // Deterministic preference for WebP where both formats exist.
  const priority = (p: string) => /\.webp$/i.test(p) ? 0 : /\.png$/i.test(p) ? 1 : 2;
  for (const [path, url] of Object.entries(assets).sort(([a],[b]) => priority(a)-priority(b) || a.localeCompare(b))) {
    const m = /(?:^|\/)ticker[_-](.+)\.(?:png|webp|jpg|jpeg|svg)$/i.exec(path);
    if (m && url && !index.has(keyOf(m[1]))) index.set(keyOf(m[1]), url);
  }
  function find(id: string, lang: string) {
    const l = keyOf(lang).slice(0, 2);
    return index.get(id + l) || index.get(id) || index.get(id + (l === "fr" ? "en" : "fr")) || null;
  }
  return (entry: any, sport: string, lang: string, family: string | null = null): string | null => {
    const e = entry || {};
    const fields = [e, e.game, e.summary, e.summary?.game, e.summary?.config, e.payload, e.payload?.summary, e.payload?.game, e.payload?.config, e.resume?.config, e.decoded, e.decoded?.config];
    const modes = [e.game?.id, ...fields.flatMap(o => [o?.kind, o?.gameId, o?.modeId, o?.mode])].map(canonical).filter(Boolean);
    const variants = fields.flatMap(o => [o?.variantId, o?.presetVariantId, o?.variant, o?.scoringVariant]).map(canonical).filter(Boolean);
    const s = keyOf(sport);
    if(s==="bowling"&&modes.includes(canonical("bowling_tenpin"))){const v=variants.find(v=>["notap9","notap8","baker","handicap"].includes(v));return (v?find("bowling"+v,lang):null)||find(keyOf("bowling_classic"),lang)||find(keyOf("bowling_sport"),lang);}
    if (s !== "darts") {
      const prefixes: Record<string,string> = {babyfoot:"babyfoot", pingpong:"pingpong", petanque:"petanque", molkky:"molkky", dicegame:"dice", tossit:"tossit"};
      const prefix = prefixes[s] || s;
      if (!prefix) return null;
      const sportModes: Record<string,string> = {singles:"1v1", simple:"1v1", doublette:"2v2", triplette:"3v3", quadrette:"4v4", ffa3:"freeforall", variants:"variantes", handicap:"variantes", fast:"rapide"};
      for (const mode of [...modes, ...variants]) {
        if (mode === prefix || mode === s) continue;
        const candidate = mode.startsWith(prefix) ? mode : prefix + (sportModes[mode] || mode);
        const result = find(candidate,lang); if (result) return result;
      }
      return null;
    }
    if (family) return find(canonical(family),lang);
    if (modes.includes("killerprogressive") || (modes.includes("killer") && variants.some(v => v === "progressive" || v === "killerprogressive"))) return find("killerprogressive",lang);
    if (modes.some(m => m === "cricket" || m.startsWith("cricket") || m === "enculette")) {
      if (fields.some(o => o?.cutThroat === true || o?.isCutThroat === true)) return find("cricketcutthroat",lang);
      for (const v of [...modes, ...variants]) {
        const specific = v === "enculette" ? v : v.startsWith("cricket") && v !== "cricket" ? v : cricketVariants.has(v) ? "cricket"+v : null;
        if (specific) return find(specific,lang);
      }
      return find("cricket",lang);
    }
    // Training X01 is distinct from a regular X01 match.
    if (modes.includes("trainingx01")) return find("trainingx01",lang);
    for (const mode of modes) {
      if (["darts", "training", "traininglab", "match", "leg", "quick", "quickparty", "competition", "unknown"].includes(mode)) continue;
      const result = find(mode,lang); if (result) return result;
      // A known-looking mode without a ticker must not pick a different game's art.
      // Other explicit mode fields may still identify legacy wrappers.
    }
    return null;
  };
}
