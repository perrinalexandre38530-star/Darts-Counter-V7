// ============================================
// src/lib/simpleRounds/variants.ts
// Registry des 5 variantes (darts) basées sur rounds simples.
// ============================================

import tickerJdcFr from "../../assets/tickers/ticker_jdc.png";
import tickerJdcEn from "../../assets/tickers/ticker_jdc_en.png";
import tickerHappyMille from "../../assets/tickers/ticker_happy_mille.png";
import ticker170 from "../../assets/tickers/ticker_v170.png";

import { JDC_RULES_TEXT } from "../scoreRace/jdc";
import type { VariantSpec } from "./types";

// Other classic modes retain their original ticker whenever present in the
// installed asset pack; if omitted in a source ZIP PageHeader displays its title.
const legacyTickers = import.meta.glob(["../../assets/tickers/ticker_count_up.{png,webp}", "../../assets/tickers/ticker_super_bull.{png,webp}", "../../assets/tickers/ticker_enculette.{png,webp}"], { eager: true, import: "default" }) as Record<string,string>;
const optionalTicker = (id:string) => legacyTickers["../../assets/tickers/ticker_"+id+".png"] || legacyTickers["../../assets/tickers/ticker_"+id+".webp"] || "";
const tickerCountUp = optionalTicker("count_up");
const tickerSuperBull = optionalTicker("super_bull");
const tickerEnculette = optionalTicker("enculette");

const clampVisit = (n: number) => {
  const v = Math.round(Number.isFinite(n) ? n : 0);
  return Math.max(0, Math.min(180, v));
};

export const SIMPLE_ROUND_VARIANTS: Record<string, VariantSpec> = {
  jdc: {
    id:"jdc", title:"JDC", tickerSrc:tickerJdcFr, infoTitle:"JDC", infoText:JDC_RULES_TEXT,
    playersOptions:[2,3,4],roundsOptions:[19],objectiveOptions:[0],
    defaults:{players:2,botsEnabled:false,botLevel:"normal",rounds:19,objective:0,humansCount:2},
    applyVisit:()=>({delta:0}), // JDC must use individual dart data through ScoreRace.
    computeWinnerOnEnd:scores=>scores.indexOf(Math.max(...scores)),
  },
  count_up: {
    id: "count_up",
    title: "COUNT-UP",
    tickerSrc: tickerCountUp,
    infoTitle: "Règles COUNT-UP",
    infoText: "Additionne tes points sur X rounds. Score final le plus haut gagne. Si un objectif est défini, le premier à l'atteindre gagne.",
    playersOptions: [2, 3, 4],
    roundsOptions: [5, 8, 10, 12, 15],
    objectiveOptions: [0, 100, 170, 300, 500, 1000],
    defaults: { players: 2, botsEnabled: false, botLevel: "normal", rounds: 10, objective: 0 , humansCount: 1 },
    applyVisit: ({ visit, currentScore, objective }) => {
      const v = clampVisit(visit);
      const next = currentScore + v;
      if (objective > 0 && next >= objective) return { delta: v, forceWin: true };
      return { delta: v };
    },
    computeWinnerOnEnd: (scores) => {
      let best = -Infinity;
      let idx = 0;
      for (let i = 0; i < scores.length; i++) {
        if (scores[i] > best) {
          best = scores[i];
          idx = i;
        }
      }
      return idx;
    },
  },

  super_bull: {
    id: "super_bull",
    title: "SUPER BULL",
    tickerSrc: tickerSuperBull,
    infoTitle: "Règles SUPER BULL",
    infoText: "SUPER BULL se joue uniquement au centre : BULL25 = 25 points, BULL50 = 50 points, toute autre zone = MISS (0). Chaque joueur lance 3 fléchettes par volée. Le meilleur total après X rounds gagne, ou le premier qui atteint l’objectif configuré.",
    playersOptions: [1, 2, 3, 4],
    roundsOptions: [3, 5, 8, 10, 12, 15, 20],
    objectiveOptions: [0, 50, 100, 150, 200, 300, 500, 750, 1000],
    defaults: { players: 1, botsEnabled: false, botLevel: "normal", rounds: 10, objective: 200 , humansCount: 1 },
    applyVisit: ({ visit, currentScore, objective }) => {
      const v = Math.max(0, Math.min(150, clampVisit(visit)));
      const next = currentScore + v;
      if (objective > 0 && next >= objective) return { delta: v, forceWin: true };
      return { delta: v };
    },
    computeWinnerOnEnd: (scores) => {
      let best = -Infinity;
      let idx = 0;
      for (let i = 0; i < scores.length; i++) {
        if (scores[i] > best) {
          best = scores[i];
          idx = i;
        }
      }
      return idx;
    },
  },

  happy_mille: {
    id: "happy_mille",
    title: "HAPPY MILLE",
    tickerSrc: tickerHappyMille,
    infoTitle: "Règles HAPPY MILLE",
    infoText: "Additionne les points de chaque volée de trois fléchettes. Objectif par défaut : 1000. Le premier à l'atteindre ou le dépasser gagne ; sinon meilleur total après les rounds. Égalité : ex æquo.",
    playersOptions: [2, 3, 4],
    roundsOptions: [5, 8, 10, 12, 15],
    objectiveOptions: [0, 300, 500, 700, 1000, 1200],
    defaults: { players: 2, botsEnabled: false, botLevel: "normal", rounds: 10, objective: 1000 , humansCount: 1 },
    applyVisit: ({ visit, currentScore, objective }) => {
      const v = clampVisit(visit);
      const next = currentScore + v;
      if (objective > 0 && next >= objective) return { delta: v, forceWin: true };
      return { delta: v };
    },
    computeWinnerOnEnd: (scores) => {
      let best = -Infinity;
      let idx = 0;
      for (let i = 0; i < scores.length; i++) {
        if (scores[i] > best) {
          best = scores[i];
          idx = i;
        }
      }
      return idx;
    },
  },

  enculette: {
    id: "enculette",
    title: "ENCULETTE / VACHE",
    tickerSrc: tickerEnculette,
    infoTitle: "Règles ENCULETTE / VACHE",
    infoText: "Additionne tes points. Pénalité: si une volée = 0, -50 points. Si un objectif est défini, le premier à l'atteindre gagne ; sinon meilleur score après X rounds.",
    playersOptions: [2, 3, 4],
    roundsOptions: [5, 8, 10, 12, 15],
    objectiveOptions: [0, 100, 200, 300, 500, 1000],
    defaults: { players: 2, botsEnabled: false, botLevel: "normal", rounds: 10, objective: 0 , humansCount: 1 },
    applyVisit: ({ visit, currentScore, objective }) => {
      const v = clampVisit(visit);
      const penalty = v === 0 ? -50 : 0;
      const delta = v + penalty;
      const next = currentScore + delta;
      if (objective > 0 && next >= objective) return { delta, forceWin: true };
      return { delta };
    },
    computeWinnerOnEnd: (scores) => {
      let best = -Infinity;
      let idx = 0;
      for (let i = 0; i < scores.length; i++) {
        if (scores[i] > best) {
          best = scores[i];
          idx = i;
        }
      }
      return idx;
    },
  },

  game_170: {
    id: "game_170",
    title: "170",
    tickerSrc: ticker170,
    infoTitle: "Règles 170",
    infoText: "170 exact : une réussite par volée de 170 (T20 + T20 + BULL50), meilleur total de réussites aux rounds. 170 à fermer : descendre de 170 à zéro en Double Out sur plusieurs volées, puis recommencer ; le premier au nombre de fermetures choisi gagne.",
    playersOptions: [2, 3, 4],
    roundsOptions: [5, 8, 10, 12, 15],
    objectiveOptions: [170],
    defaults: { players: 2, botsEnabled: false, botLevel: "normal", rounds: 10, objective: 170 , humansCount: 1 },
    applyVisit: ({ visit, objective }) => {
      const v = clampVisit(visit);
      const ok = v === objective;
      return { delta: ok ? 1 : 0 };
    },
    computeWinnerOnEnd: (scores) => {
      let best = -Infinity;
      let idx = 0;
      for (let i = 0; i < scores.length; i++) {
        if (scores[i] > best) {
          best = scores[i];
          idx = i;
        }
      }
      return idx;
    },
  },
};

/** JDC is the standalone competitive mode name in every language. */
export function localizedRoundVariant(mode:string,lang:string):VariantSpec {
  const spec=SIMPLE_ROUND_VARIANTS[mode]!;
  return mode==="jdc"&&lang!=="fr"?{...spec,title:"JDC",infoTitle:"JDC",tickerSrc:tickerJdcEn}:spec;
}
