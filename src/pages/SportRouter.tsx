// ============================================
// src/pages/SportRouter.tsx
// Helper central: retourne les pages selon le sport actif
// ============================================

import React from "react";
import { useSport } from "../contexts/SportContext";

import PrecisionSportPage from "./precisionSports/PrecisionSportPage";
import { isPrecisionSport, precisionGamesSection } from "../config/precisionSports";
import Home from "./Home";
import Games from "./Games";
import StatsShell from "./StatsShell";
import TournamentsHome from "./TournamentsHome";

import PetanqueHome from "./petanque/PetanqueHome";
import PetanquePlay from "./petanque/PetanquePlay";
import PetanqueMenuGames from "./petanque/PetanqueMenuGames";

import BabyFootHome from "./babyfoot/BabyFootHome";
import BabyFootMenuGames from "./babyfoot/BabyFootMenuGames";

import PingPongHome from "./pingpong/PingPongHome";
import PingPongMenuGames from "./pingpong/PingPongMenuGames";

import MolkkyHome from "./molkky/MolkkyHome";
import MolkkyMenuGames from "./molkky/MolkkyMenuGames";
import TossitHome from "./tossit/TossitHome";
import { TossitMenu } from "./tossit/TossitScreens";
import FootHome from "./foot/FootHome";
import FootMenuGames from "./foot/FootMenuGames";

export function SportHome(props: any) {
  const { sport } = useSport();
  if (isPrecisionSport(sport)) return <PrecisionSportPage {...props} sport={sport} section="home" />;
  if (sport === "tossit") return <TossitHome {...props} />;
  if (sport === "petanque") return <PetanqueHome {...props} />;
  if (sport === "babyfoot") return <BabyFootHome {...props} />;
  if (sport === "pingpong") return <PingPongHome {...props} />;
  if (sport === "molkky") return <MolkkyHome {...props} />;
  if (sport === "foot") return <FootHome {...props} />;
  return <Home {...props} />;
}

export function SportGames(props: any) {
  const { sport } = useSport();
  // ✅ Menu "Local" identique DartsCounter, adapté au sport
  if (isPrecisionSport(sport)) return <PrecisionSportPage {...props} sport={sport} section={precisionGamesSection(props.params?.precisionSection)} />;
  if (sport === "tossit") return <TossitMenu {...props} />;
  if (sport === "petanque") return <PetanqueMenuGames {...props} />;
  if (sport === "babyfoot") return <BabyFootMenuGames {...props} />;
  if (sport === "pingpong") return <PingPongMenuGames {...props} />;
  if (sport === "molkky") return <MolkkyMenuGames {...props} />;
  if (sport === "foot") return <FootMenuGames {...props} />;
  return <Games {...props} />;
}

export function SportStats(props: any) {
  const { sport } = useSport();
  if (isPrecisionSport(sport)) return <PrecisionSportPage {...props} sport={sport} section="stats" />;
  // Visuel identique (StatsShell). Plus tard: dashboards pétanque.
  return <StatsShell {...props} />;
}

export function SportTournaments(props: any) {
  const { sport } = useSport();
  if (isPrecisionSport(sport)) return <PrecisionSportPage {...props} sport={sport} section="competitions" />;
  // Tournois commun multi-sport (visuel identique)
  return <TournamentsHome {...props} />;
}

export function SportPetanquePlay(props: any) {
  return <PetanquePlay {...props} />;
}
