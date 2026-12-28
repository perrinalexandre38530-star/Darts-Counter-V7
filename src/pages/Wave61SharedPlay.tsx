import { adventureGuide } from "../awena/AwenaAdventureP24";
import { hiddenGuide, hiddenSettings } from "../awena/AwenaHiddenP23";
import { publishP19 } from "../awena/AwenaCoachP19";
import "./wave61/MexicainFiesta.css";
// @ts-nocheck
// Architecture V10+ : socle Wave61 partagé, enrichi par passes dédiées.
import React from "react";
import { buildMexicainRoundStandings } from "../lib/gameEngines/mexicainStandings";
import { mexicainLiveRoundStatus, mexicainVariantName } from "../lib/gameEngines/mexicainPresentation";
import { getMexicainContract } from "../lib/gameEngines/wave61Engine";
import { mexicainScoreDarts, mariachiAccepts, type MariachiContract } from "../lib/gameEngines/mexicainMariachi";
import { shouldShowWave61VisitRecap, isWave61VisitRecapBlocking, releaseMexicainPendingBotRecap } from "../lib/gameEngines/mexicainTurnFlow";
import { resolveBotGameDifficulty, resolveBotStars } from "../lib/botSkillLevel";
import { createPortal } from "react-dom";
import BackDot from "../components/BackDot";
import InfoDot from "../components/InfoDot";
import PageHeader from "../components/PageHeader";
import cricketDartSvg from "../ui_assets/cricket-dart.svg";
import mexicainRoundArt from "../assets/tickers/mexicain_round_target.webp";
import ShovePennyCricketBoard from "../components/ShovePennyCricketBoard";
import KeypadTargets from "../components/KeypadTargets";
import ShoveActivePlayerCard from "../components/ShoveActivePlayerCard";
import ShoveObjectivesModal from "../components/ShoveObjectivesModal";
import ShoveStatsDashboard from "../components/ShoveStatsDashboard";
import ShoveFinalExportActions from "../components/ShoveFinalExportActions";
import MexicainFinalSummary from "./wave61/MexicainFinalSummary";
import ShoveTurnBriefing from "../components/ShoveTurnBriefing";
import ShoveMatchMidZone from "../components/ShoveMatchMidZone";
import shovePlayersTicker from "../assets/tickers/ticker_shove_players.webp";
import shoveMarksTicker from "../assets/tickers/ticker_shove_marks.webp";
import ShoveFloatingHeader from "../components/ShoveFloatingHeader";

function ShoveRankingNavIcon({ color = "currentColor", size = 18 }: { color?: string; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M7 20h10" stroke={color} strokeWidth="1.9" strokeLinecap="round"/>
    <path d="M9 20v-6" stroke={color} strokeWidth="1.9" strokeLinecap="round"/>
    <path d="M15 20v-9" stroke={color} strokeWidth="1.9" strokeLinecap="round"/>
    <path d="M12 20v-3" stroke={color} strokeWidth="1.9" strokeLinecap="round"/>
    <path d="M8.5 5.5h7l-.55 3.25a3.15 3.15 0 0 1-3.1 2.63h-.7a3.15 3.15 0 0 1-3.1-2.63L8.5 5.5Z" stroke={color} strokeWidth="1.9" strokeLinejoin="round"/>
    <path d="M8.35 6H6.9a1.4 1.4 0 0 0-1.38 1.66l.07.39A2.75 2.75 0 0 0 8.29 10h.52" stroke={color} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="M15.65 6h1.45a1.4 1.4 0 0 1 1.38 1.66l-.07.39A2.75 2.75 0 0 1 15.71 10h-.52" stroke={color} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>;
}
import { x01PlaySfxV3 } from "../lib/x01SfxV3";
import { projectShoveMarks, shoveNextTarget, shoveTargets, shoveRuleSet, shoveClosedCases, shoveTotalMarks } from "../lib/gameEngines/shoveAPennyTargets";
import { buildShoveAdvice } from "../lib/gameEngines/shoveAPennyAdvice";
import { rankShovePlayers } from "../lib/gameEngines/shoveAPennyRanking";
import { useAwenaOptional } from "../awena/AwenaProvider";
import { useFullscreenPlay } from "../hooks/useFullscreenPlay";
import { useViewport } from "../hooks/useViewport";
import { useLang } from "../contexts/LangContext";
import { DARTS_WAVE_61 } from "../games/dartsWave61";
import { getWave61Preset } from "../games/dartsWave61Families";
import { History } from "../lib/history";
import { getTicker } from "../lib/tickers";
import {
  buildWave61Advice,
  buildWave61VisitComment,
  playWave61FeedbackTone,
  wave61ToneForVisit,
} from "../lib/wave61Feedback";
import type { Dart as UIDart } from "../lib/types";
import {
  cloneWave61State,
  createWave61State,
  getWave61Target,
  normalizeWave61Config,
  pickWave61BotDarts,
  playWave61Visit,
  wave61DartLabel,
  wave61MineNeighborCount,
  wave61PrimaryMetric,
  wave61LucioleTarget,
  wave61GoldenTarget,
  WAVE61_ENGINE_VERSION,
  type Wave61State,
} from "../lib/gameEngines/wave61Engine";
import { decideWave61SeriesLeg } from "../lib/gameEngines/wave61SeriesDecision";
import { withWave61EightModeUndoCheckpoint, getWave61EightModeUndoCheckpoint, getWave61PendingBotVisitRecap, normalizeWave61EightModeRestoredState } from "../lib/gameEngines/wave61EightModeCheckpoint";
import {
  Meter,
  ModeEndPanel,
  NewModeInput,
  PlayerCard,
  SOFT,
  VisitTimeline,
  actionStyle,
  isBotProfile,
  panelStyle,
  playerName,
  resolveModeProfiles,
  uiToGameDart,
} from "./newModes/newModePlayShared";
import {
  AthleticsPanel,
  ChatSourisPanel,
  ChienChatPanel,
  FreefallPanel,
  JumpRopePanel,
  MazeChasePanel,
  RollerCoasterPanel,
  SoleilPanel,
  TugRushPanel,
  TyrolienPanel,
} from "./wave61/Wave61RacePanels";
import {
  ApocalypsePanel,
  CosmoKnightsPanel,
  DodgeballPanel,
  EperviersPanel,
  HotPotatoPanel,
  IcebergPanel,
  JurassicPanel,
  KnockbackPanel,
  LoupPanel,
  SpartacusPanel,
  ZombieSiegePanel,
} from "./wave61/Wave61SurvivalCombatPanels";
import {
  DisjonctePanel,
  DracoSpheresPanel,
  EscapeGamePanel,
  Heist180Panel,
  HollywoodPanel,
  JardinierPanel,
  MayaPanel,
  MicroscopiaPanel,
  MythologiePanel,
  ObjectifLunePanel,
  PetitBacPanel,
  PyramidesPanel,
} from "./wave61/Wave61MissionAdventurePanels";
import {
  AttilaPanel,
  BlackFlagPanel,
  ChevalTroiePanel,
  GalaxiesPanel,
  MenhirMayhemPanel,
  PoseidonPanel,
  SabaudiaDauphinePanel,
  VikingsPanel,
} from "./wave61/Wave61ConquestPanels";
import {
  EverestPanel,
  MontBlancPanel,
  Summit14Panel,
} from "./wave61/Wave61AscentPanels";
import {
  FinalBuzzerPanel,
  JackpotPanel,
  MafiaPanel,
} from "./wave61/Wave61PartyArcadePanels";
import {
  MistigriPanel,
  RadinPanel,
  CorbeauRenardPanel,
  DartsImpossiblePanel,
} from "./wave61/Wave61FablePartyPanels";
import Wave61EndSummary, { buildWave61EndRows, buildWave61MatchStats } from "./wave61/Wave61EndSummary";

const P22_RULES: Readonly<Record<string, string>> = {
  double_down: "Parcours 15 · 16 · DOUBLE · 17 · 18 · TRIPLE · 19 · 20 · BULL. Si aucun dart ne valide le contrat du round, le score est divisé par deux.",
  nine_dart_century: "Neuf fléchettes maximum pour viser 100. À la fin, 100 exact est parfait ; sinon le plus proche sans dépasser gagne. Si tous dépassent, le plus petit dépassement l’emporte.",
  hi_score: "Nombre de rounds configurable : additionne simplement le score de toutes les volées. Le meilleur total à la fin gagne.",
  green_vs_red: "Trois formats : DUEL, TEAM ou MULTI. VERT suit 1·4·6·15·17·19·16·11·9·5 ; ROUGE suit 20·12·14·8·7·3·2·10·13·18. Les variantes règlent le nombre de D/T comptables par volée, le scoring (touches ou valeurs réelles), l’accès au BULL et le barème des pénalités. Le simple peut être saisi uniquement pour enregistrer une erreur et sa pénalité ; il ne valide jamais un objectif GREEN VS RED.",
  black_vs_white: "Même écran et mêmes formats que GREEN VS RED, mais avec les pistes NOIRE et BLANCHE : les simples de sa piste marquent, la piste adverse et les MISS pénalisent, les D/T et le BULL suivent la configuration. Le meilleur total après les rounds gagne.",
  three_colors: "Chaque volée doit contenir trois couleurs différentes parmi NOIR, BLANC, VERT et ROUGE. Les simples donnent NOIR/BLANC, les doubles et triples VERT/ROUGE selon le secteur. Les Bulls peuvent représenter VERT/ROUGE selon la configuration. Une combinaison valide marque la somme configurée des trois impacts ; sinon la volée vaut 0 ou applique la pénalité choisie.",
  knockback: "Pars de 0 et atteins exactement l'objectif. Si ton nouveau score égale celui d'un adversaire, il est renvoyé à 0. Un dépassement provoque un BUST.",
  saut_a_la_corde: "Enchaîne les secteurs dans le rythme. S/D/T valent 1/2/3 sauts, BULL donne un gros bonus et une erreur casse le combo.",
  une_ptite_raclette: "Prépare des assiettes de raclette avant les autres. Les secteurs 1/4/7/10/13/16/19 donnent du fromage, 2/5/8/11/14/17/20 des pommes de terre et 3/6/9/12/15/18 de la charcuterie. Simple = 1 portion, Double = 2, Triple = 3 ; les Bulls chauffent tous les ingrédients et une recette complète sert immédiatement une raclette.",
  tug_rush: "Deux camps tirent une corde virtuelle. Le secteur demandé donne de la traction, doubles/triples renforcent le tir et les BULL déclenchent les plus gros coups.",
  tyrolien: "Franchis cinq sections de câble en maintenant ta vitesse. Les secteurs de checkpoint font progresser, BULL booste la glisse et le vent peut faire reculer.",
  roller_coaster: "Gère vitesse et progression sur cinq sections. Les bons secteurs accélèrent ; trop de vitesse dans un looping ou virage provoque une pénalité.",
  athletisme: "Meeting en six épreuves : Sprint, Haies, Longueur, Hauteur, Javelot et Relais. Chaque discipline transforme les darts en points spécifiques.",
  jardinier: "Fais pousser puis récolte cinq cultures. Les bonnes cibles accélèrent la croissance, BULL arrose et les erreurs assèchent le jardin.",
  disjoncte: "Alimente six circuits sans faire sauter l'installation. Doubles/triples sont puissants mais font grimper la surcharge ; BULL met à la terre.",
};

function familyRules(spec: any, preset: any) {
  const signature: Record<string, string> = {
    align_4: "Chaque impact choisit une colonne 1–7. Les jetons tombent dans la grille 7×6 et le premier alignement de quatre gagne.",
    demineur: "Les secteurs 1–20 forment une grille 5×4. Les cases sûres donnent des indices voisins ; BULL scanne une case sûre et DBULL en scanne deux.",
    codebreaker: "Trois secteurs composent une tentative. L'application indique les valeurs exactes et les valeurs présentes mais déplacées. Trois exactes déverrouillent le code.",
    face_mystere: "Chaque secteur représente un suspect. Une mauvaise accusation révèle un nouvel indice et élimine automatiquement les suspects incompatibles.",
    colin_maillard: "Mémorise une séquence cachée de six secteurs. Utilise l'aperçu de 2 secondes avant de lancer puis reproduis la suite dans l'ordre.",
    replicat: "Le premier joueur crée la référence. Ensuite chaque volée doit copier la précédente : numéros en Facile, segments exacts en Normal, séquence parfaite en Difficile.",
    double_down: "Parcours 15 · 16 · DOUBLE · 17 · 18 · TRIPLE · 19 · 20 · BULL. Si aucun dart ne valide le contrat du round, le score est divisé par deux.",
    nine_dart_century: "Neuf fléchettes maximum pour viser 100. À la fin, 100 exact est parfait ; sinon le plus proche sans dépasser gagne. Si tous dépassent, le plus petit dépassement l’emporte.",
    shove_a_penny: "Traditionnel : ferme librement les numéros 1 à 9, trois marques par case. Électronique : 15 à 20 puis BULL dans l'ordre. Les marques en trop sont offertes au joueur suivant.",
    black_vs_white: "Même écran et mêmes formats que GREEN VS RED, mais avec les pistes NOIRE et BLANCHE : les simples de sa piste marquent, la piste adverse et les MISS pénalisent, les D/T et le BULL suivent la configuration. Le meilleur total après les rounds gagne.",
    green_vs_red: "Trois formats : DUEL, TEAM ou MULTI. VERT suit 1·4·6·15·17·19·16·11·9·5 ; ROUGE suit 20·12·14·8·7·3·2·10·13·18. Les variantes règlent le nombre de D/T comptables par volée, le scoring (touches ou valeurs réelles), l’accès au BULL et le barème des pénalités. Le simple peut être saisi uniquement pour enregistrer une erreur et sa pénalité ; il ne valide jamais un objectif GREEN VS RED.",
    three_colors: "Chaque volée doit contenir trois couleurs différentes parmi NOIR, BLANC, VERT et ROUGE. Les simples donnent NOIR/BLANC, les doubles et triples VERT/ROUGE selon le secteur. Les Bulls peuvent représenter VERT/ROUGE selon la configuration. Une combinaison valide marque la somme configurée des trois impacts ; sinon la volée vaut 0 ou applique la pénalité choisie.",
    hi_score: "Nombre de rounds configurable : additionne simplement le score de toutes les volées. Le meilleur total à la fin gagne.",
    sniper: "Une série de contrats de précision s'enchaîne. Plus la difficulté monte, plus le lit exact S/D/T/BULL devient obligatoire.",
    luciole: "La cible s'illumine brièvement au début du tour puis disparaît. Mémorise le secteur et touche-le avant que la luciole suivante apparaisse.",
    golden_dart: "Une cible dorée secrète se cache parmi les 20 secteurs. Chaque erreur révèle un indice ; trouve-la pour gagner une marque d'or et passer à la suivante.",
    final_buzzer: "Huit défis sous pression. Le buzzer coupe la volée après 1, 2 ou 3 darts selon le tour ; réussir sur la dernière fléchette autorisée déclenche un bonus Clutch.",
    jackpot: "Chaque volée devient trois rouleaux de machine à sous. Les secteurs produisent des symboles, BULL agit comme WILD et trois SEVEN déclenchent le jackpot progressif.",
    mafia: "Alternance Nuit/Jour avec rôles cachés. La Mafia attaque la nuit, le Détective enquête, le Médecin protège ; le jour, les darts deviennent des votes d'élimination.",
    heist_180: "Quatre phases de casse : repérage, effraction, coffre, fuite. Les bons lits font avancer, les BULL réduisent la chaleur et une alarme à 100 % fait perdre une phase.",
    escape_game: "Cinq verrous à franchir dans l'ordre. Le secteur demandé ouvre le verrou courant ; BULL/DBULL servent de jokers et les erreurs ajoutent des pénalités.",
    objectif_lune: "Remplis le carburant, décolle, stabilise l'orbite puis alunis. Les BULL alimentent la fusée et sécurisent la trajectoire.",
    hollywood: "Tourne six scènes successives : casting, action, cascade, drame, première et Oscars. Multiplicateurs et BULL rapportent des étoiles.",
    calendrier_maya: "Active cinq sceaux avant que la jauge de fin du cycle n'atteigne 100 %. Les BULL stabilisent le calendrier.",
    pyramides: "Traverse cinq chambres jusqu'au sarcophage. La torche s'épuise sur les erreurs, les BULL la rechargent et l'obscurité peut faire reculer.",
    draco_spheres: "Retrouve sept orbes dans l'ordre. Les BULL et triples chargent l'énergie ; à 100 %, une sphère bonus est invoquée.",
    mythologie: "Affronte six épreuves divines. Les BULL augmentent la faveur des dieux et peuvent offrir une marque bonus.",
    jardinier: "Fais pousser puis récolte cinq cultures. Les bonnes cibles accélèrent la croissance, BULL arrose et les erreurs assèchent le jardin.",
    microscopia: "Isole six échantillons microscopiques tout en contrôlant la contamination. BULL désinfecte le laboratoire.",
    disjoncte: "Alimente six circuits sans faire sauter l'installation. Doubles/triples sont puissants mais font grimper la surcharge ; BULL met à la terre.",
    petit_bac: "Six catégories et une lettre liée au secteur. Touche la lettre demandée pour valider la catégorie ; BULL sert de joker. La saisie des mots sera ajoutée dans le Play dédié.",
    mexicain: "CLASSIQUE : un secteur commun par manche (1 à 20 ou BULL). MEXICO : nouveau secteur sans répétition. MARIACHI : contrat commun personnalisable (plusieurs secteurs, doubles, triples, couleurs, pairs/impairs, ou FIESTA). Seuls les impacts conformes comptent ; les autres valent 0. Bonus facultatifs : TORTILLA (D + T sur le même numéro valide, +1 × numéro), ENCHILADAS (S + D + T, +4 × numéro), non cumulables. Chacun lance 3 fléchettes. Si tous ont le même score, personne ne perd de vie ; sinon tous les derniers ex æquo perdent une vie. Le dernier survivant gagne.",
    hot_potato: "La mèche descend à chaque tour. Touche le secteur demandé pour transmettre proprement la patate ; une mèche à zéro provoque une explosion et coûte une vie.",
    zombie_siege: "Un camp commence infecté. Les zombies propagent la contamination, les survivants renforcent leurs barricades et les BULL permettent de réduire l'infection.",
    le_loup: "Le loup doit toucher sa cible pour attraper un joueur et transmettre le rôle. Les fuyards progressent et peuvent obtenir une protection au BULL.",
    eperviers: "Les coureurs doivent traverser le terrain jusqu'à 100. Les Éperviers capturent les coureurs ; après plusieurs touches, un coureur rejoint le camp des Éperviers.",
    ballon_prisonnier: "Les impacts exacts attaquent un adversaire. À 0 PV il devient prisonnier ; BULL/DBULL permet de libérer un allié ou de renforcer l'esquive.",
    iceberg: "Sécurise cinq compartiments avant que l'eau et les impacts ne détruisent la coque. Les BULL activent les pompes et les bonnes zones réparent le navire.",
    jurassic_dart: "Progresse dans l'expédition tout en contrôlant la menace des dinosaures. Les BULL servent de tranquillisants ; une menace trop élevée déclenche une attaque.",
    apocalypse: "Collecte des ressources, consolide ton refuge et traverse les catastrophes. Les zones sûres font progresser le refuge et les BULL servent de medkits.",
    mistigri: "Le mauvais rôle circule entre les joueurs. Touche la cible du tour pour transmettre la pression, évite les pénalités et garde le Mistigri le moins longtemps possible.",
    radin: "Chaque impact doit rapporter sans trop exposer ton capital. Les bonnes zones sécurisent ton pactole tandis que les erreurs t'obligent à payer plus cher.",
    corbeau_renard: "Ruse, bluff et opportunisme : sécurise ton butin, fais tomber l'adversaire dans le piège et profite des ouvertures créées par les bons impacts.",
    darts_impossible: "Suite de contrats ultra-précis sous tension. Les erreurs déclenchent l'alarme ; les BULL sécurisent l'infiltration et les impacts exacts valident la mission.",
    knockback: "Pars de 0 et atteins exactement l'objectif. Si ton nouveau score égale celui d'un adversaire, il est renvoyé à 0. Un dépassement provoque un BUST.",
    spartacus: "Combats d'arène avec PV, armure, garde et gloire. Les bonnes fenêtres déclenchent les attaques, tandis que les BULL renforcent la garde.",
    cosmo_knights: "Les impacts sur la constellation chargent le Cosmos. À 100 %, un COSMO BURST frappe l'adversaire ; BULL charge aussi le bouclier.",
    vikings: "Conquiers des territoires nordiques. Les impacts sur le secteur actif créent de la pression, les fortifications adverses absorbent les attaques et la Fureur déclenche un Raid du Jarl.",
    black_flag: "Pars à la conquête d'un archipel pirate. Les îles peuvent changer de propriétaire, les fortifications protègent les positions et le Butin chargé à 100 % déclenche une Bordée.",
    menhir_mayhem: "Capture villages, carrières et camps. Les triples chargent davantage la Potion et une jauge pleine déclenche un Menhir géant pour accélérer la conquête.",
    attila: "La marche des Huns traverse sept territoires. Les volées parfaites renforcent la charge et la Terreur permet de lancer une offensive massive.",
    poseidon: "Domine récifs, ports, détroits et abysses. Les BULL renforcent la Marée et le Trident ajoute une poussée de conquête supplémentaire.",
    cheval_de_troie: "Construis le cheval, mène le siège, infiltre la cité puis prends la citadelle. Les erreurs font monter l'alerte ; BULL améliore la discrétion.",
    sabaudia_dauphine: "Conquête territoriale alpine entre Sabaudia et Dauphiné. Les positions peuvent être fortifiées et une Influence pleine renforce les territoires déjà contrôlés.",
    galaxies: "Colonise des systèmes stellaires. Doubles/triples accélèrent l'expansion, l'Énergie alimente l'Hyperdrive et les systèmes fortifiés résistent aux invasions.",
    mont_blanc: "Monte jusqu'à 4 809 m en franchissant refuge, glacier et arête. La météo réduit la progression, les erreurs augmentent la fatigue et les BULL ouvrent une fenêtre de récupération.",
    everest: "Expédition haute altitude jusqu'à 8 849 m avec camps successifs, oxygène, acclimatation, fatigue et météo. Un manque d'oxygène ou une fatigue extrême force le repli.",
    summit_14: "Enchaîne les quatorze sommets de plus de 8 000 m. Chaque sommet demande plusieurs marques, tandis que fatigue, oxygène et météo persistent sur toute la campagne.",
    tug_rush: "Deux camps tirent une corde virtuelle. Le secteur demandé donne de la traction, doubles/triples renforcent le tir et les BULL déclenchent les plus gros coups.",
    un_deux_trois_soleil: "Phase verte : touche le secteur demandé pour avancer. Phase SOLEIL : reste immobile avec MISS ou sécurise au BULL ; tout autre impact fait reculer.",
    chat_souris: "Le chat part en chasse tandis que les souris disposent d'avance. Le chat capture en rattrapant leur position ; une souris gagne si elle atteint le refuge.",
    maze_chase: "Suis le chemin du labyrinthe, collecte les couloirs dans l'ordre et utilise BULL comme power mode pour repousser le poursuivant.",
    chien_chat: "Deux pistes parallèles : chiens et chats progressent chacun vers l'arrivée avec leurs propres bonus. Secteur 5 = os, secteur 17 = poisson, BULL = raccourci.",
    roller_coaster: "Gère vitesse et progression sur cinq sections. Les bons secteurs accélèrent ; trop de vitesse dans un looping ou virage provoque une pénalité.",
    athletisme: "Meeting en six épreuves : Sprint, Haies, Longueur, Hauteur, Javelot et Relais. Chaque discipline transforme les darts en points spécifiques.",
    chute_libre: "Descends depuis 4000 m et ouvre le parachute au bon moment avec BULL/DBULL. Trop tôt ne sert à rien ; trop tard entraîne le crash.",
    tyrolien: "Franchis cinq sections de câble en maintenant ta vitesse. Les secteurs de checkpoint font progresser, BULL booste la glisse et le vent peut faire reculer.",
    saut_a_la_corde: "Enchaîne les secteurs dans le rythme. S/D/T valent 1/2/3 sauts, BULL donne un gros bonus et une erreur casse le combo.",
    une_ptite_raclette: "Prépare des assiettes de raclette avant les autres. Les secteurs 1/4/7/10/13/16/19 donnent du fromage, 2/5/8/11/14/17/20 des pommes de terre et 3/6/9/12/15/18 de la charcuterie. Simple = 1 portion, Double = 2, Triple = 3 ; les Bulls chauffent tous les ingrédients et une recette complète sert immédiatement une raclette.",
  };
  return <div style={{ display: "grid", gap: 9, fontSize: 12.5, lineHeight: 1.5 }}>
    <div><b style={{ color: preset.accent }}>CONCEPT</b><br />{spec.infoBody}</div>
    <div><b style={{ color: preset.accent }}>MOTEUR V{WAVE61_ENGINE_VERSION}</b><br />{signature[spec.id] || `Famille ${preset.label}. Scoring par dart, progression, historique, bots et Undo sont mutualisés.`}</div>
    <div><b style={{ color: "#ffcc80" }}>ARCHITECTURE</b><br />Chaque mode dispose maintenant de son fichier Play dédié et peut recevoir ses propres réglages sans casser les autres jeux.</div>
  </div>;
}

function Align4Board({ state, accent }: any) {
  const board = state?.special?.board;
  if (!Array.isArray(board)) return null;
  const connectLength = Number(state?.config?.modeOptions?.connectLength || 4);
  const bullColumn = Number(state?.config?.modeOptions?.bullColumn || 7);
  const moves = state?.special?.align4Moves || [];
  const last = moves[moves.length - 1];
  const active = state?.players?.[state?.activePlayerIndex];
  const token = state?.config?.participantMode === "teams" ? String(state?.config?.teamByPlayer?.[active?.id] || "A") : active?.id;
  const streak = (grid: any[][], who: any) => {
    if (!who) return 0;
    let best = 0;
    for (let r = 0; r < 6; r++) for (let c = 0; c < 7; c++) {
      if (grid[r]?.[c] !== who) continue;
      for (const [dr, dc] of [[0,1],[1,0],[1,1],[1,-1]]) {
        let n = 1;
        while (grid[r+n*dr]?.[c+n*dc] === who) n++;
        best = Math.max(best, n);
      }
    }
    return best;
  };
  const winningCols = [0,1,2,3,4,5,6].filter(c => {
    const grid = board.map((row: any[]) => [...row]);
    for (let r = 5; r >= 0; r--) if (!grid[r][c]) {
      grid[r][c] = token;
      return streak(grid, token) >= connectLength;
    }
    return false;
  }).map(c => c+1);
  const tokenColors: Record<string, string> = {};
  let idx = 0;
  for (const row of board) for (const token of row) if (token && !tokenColors[token]) tokenColors[token] = idx++ % 2 ? "#ff5e78" : accent;
  return <div style={{ ...panelStyle(accent + "55"), padding: 10 }}>
    <div style={{ color: accent, fontSize: 10, fontWeight: 1100, marginBottom: 7 }}>ALIGN {connectLength} · PLATEAU EN DIRECT</div>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 4, maxWidth: 430, margin: "0 auto" }}>
      {board.flatMap((row: any[], r: number) => row.map((token: string | null, c: number) => <div key={`${r}-${c}`} style={{ aspectRatio: "1", borderRadius: 999, border: "1px solid rgba(255,255,255,.13)", background: token ? tokenColors[token] || accent : "rgba(255,255,255,.045)", boxShadow: token ? `0 0 12px ${tokenColors[token] || accent}66` : "inset 0 2px 8px rgba(0,0,0,.4)" }} />))}
    </div>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 4, marginTop: 5, color: SOFT, fontSize: 8.5, textAlign: "center" }}>{[1,2,3,4,5,6,7].map((n)=><span key={n}>{board[0]?.[n-1] ? "PLEIN" : n === bullColumn ? `BULL·${n}` : `COL ${n}`}</span>)}</div>
    <div style={{marginTop:6,color:SOFT,fontSize:9}}>DERNIER COUP : {last ? `COL ${last.col} · LIGNE ${last.row}` : "—"} · Meilleure série : {streak(board, token)}/{connectLength}</div>
    <div style={{color:accent,fontSize:9}}>MENACE ACTUELLE : {winningCols.length ? `victoire possible en COL ${winningCols.join(", ")}` : "aucune victoire immédiate"}</div>
  </div>;
}

function MineBoard({ state, accent }: any) {
  const revealed = new Set((state?.special?.revealed || []).map(Number));
  const exploded = new Set((state?.special?.exploded || []).map(Number));
  const mines = new Set((state?.special?.mines || []).map(Number));
  const finished = state?.phase === "finished";
  return <div style={{ ...panelStyle(accent + "55"), padding: 10 }}>
    <div style={{ display: "flex", justifyContent: "space-between", gap: 10, marginBottom: 7 }}>
      <div style={{ color: accent, fontSize: 10, fontWeight: 1100 }}>DÉMINEUR · GRILLE 5 × 4</div>
      <div style={{ color: SOFT, fontSize: 9, fontWeight: 900 }}>{Math.max(0, 20 - revealed.size)} case(s) cachée(s)</div>
    </div>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(5,1fr)", gap: 5 }}>
      {Array.from({ length: 20 }, (_, i) => i + 1).map((n) => {
        const shown = revealed.has(n) || finished;
        const mine = mines.has(n);
        const explodedMine = exploded.has(n);
        const around = shown && !mine ? wave61MineNeighborCount(state, n) : 0;
        return <div key={n} style={{ minHeight: 44, borderRadius: 10, display: "grid", placeItems: "center", border: `1px solid ${shown ? (mine ? "rgba(255,84,84,.55)" : accent + "55") : "rgba(255,255,255,.10)"}`, background: shown ? (mine ? "rgba(255,70,70,.12)" : `${accent}0d`) : "rgba(255,255,255,.035)", color: shown ? (mine ? "#ff8e8e" : "#fff") : "#7d8495", fontWeight: 1100, boxShadow: explodedMine ? "0 0 16px rgba(255,74,74,.26)" : "none" }}>
          {shown ? (mine ? (explodedMine ? "💥" : "💣") : <span>{around ? <b style={{ color: around >= 3 ? "#ff9d8a" : around === 2 ? "#ffd36a" : accent }}>{around}</b> : "·"}</span>) : "?"}
        </div>;
      })}
    </div>
    <div style={{ marginTop: 7, color: SOFT, fontSize: 9.2, lineHeight: 1.45 }}>Les chiffres indiquent le nombre de mines autour de la case. {Number(state?.config?.modeOptions?.scannerStrength ?? 1) <= 0 ? "Scanner BULL désactivé." : `BULL = scanner ${Number(state?.config?.modeOptions?.scannerStrength ?? 1)} case(s) sûre(s) · DBULL = ${Number(state?.config?.modeOptions?.scannerStrength ?? 1) + 1}.`}</div>
  </div>;
}

function CodebreakerPanel({ state, accent }: any) {
  const history = (state?.special?.codeHistory || []).slice(-6).reverse();
  const secret = state?.special?.secretCode || [];
  return <div style={{ ...panelStyle(accent + "55"), padding: 10 }}>
    <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center" }}>
      <div style={{ color: accent, fontSize: 10, fontWeight: 1100 }}>CODEBREAKER · CODE À {secret.length || state?.config?.modeOptions?.codeLength || 3} SECTEURS</div>
      <div style={{ color: SOFT, fontSize: 9 }}>{state?.phase === "finished" ? `CODE ${secret.join(" · ")}` : "CODE MASQUÉ"}</div>
    </div>
    <div style={{ display: "grid", gap: 5, marginTop: 8 }}>
      {history.length ? history.map((h: any, i: number) => <div key={`${h.playerId}-${i}`} style={{ display: "grid", gridTemplateColumns: "1fr auto auto", gap: 8, alignItems: "center", padding: "6px 8px", borderRadius: 10, background: "rgba(255,255,255,.035)", border: "1px solid rgba(255,255,255,.08)", fontSize: 9.5 }}>
        <b style={{ color: "#fff" }}>{(h.guess || []).map((n: number) => n || "—").join(" · ")}</b>
        <span style={{ color: accent, fontWeight: 1000 }}>● {h.exact} exact</span>
        <span style={{ color: "#ffd36a", fontWeight: 1000 }}>◐ {h.present} déplacé</span>
      </div>) : <div style={{ color: SOFT, fontSize: 9.5 }}>Aucune tentative. Lance {secret.length || state?.config?.modeOptions?.codeLength || 3} fléchette(s) pour proposer le code.</div>}
    </div>
  </div>;
}

function FaceMysterePanel({ state, accent }: any) {
  const candidates = new Set((state?.special?.faceCandidates || []).map(Number));
  const clues = state?.special?.faceClues || [];
  const secret = Number(state?.special?.faceSecret || 0);
  return <div style={{ ...panelStyle(accent + "55"), padding: 10 }}>
    <div style={{ display: "flex", justifyContent: "space-between", gap: 8, marginBottom: 7 }}>
      <div style={{ color: accent, fontSize: 10, fontWeight: 1100 }}>FACE MYSTÈRE · ENQUÊTE EN DIRECT</div>
      <div style={{ color: SOFT, fontSize: 9, fontWeight: 900 }}>PROGRESSION ENQUÊTE · {20-candidates.size}/20 éliminés</div>
    </div>
    <div style={{color:SOFT,fontSize:9}}>MUR DES SUSPECTS</div>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(10,1fr)", gap: 4 }}>
      {Array.from({ length: 20 }, (_, i) => i + 1).map((n) => {
        const alive = candidates.has(n);
        const reveal = state?.phase === "finished" && n === secret;
        return <div key={n} style={{ minHeight: 34, borderRadius: 9, display: "grid", placeItems: "center", border: `1px solid ${reveal ? accent : alive ? "rgba(255,255,255,.12)" : "rgba(255,255,255,.045)"}`, background: reveal ? `${accent}24` : alive ? "rgba(255,255,255,.045)" : "rgba(255,255,255,.015)", color: reveal ? "#fff" : alive ? "#dce1ec" : "#4d5360", fontSize: 9.5, fontWeight: 1000, textDecoration: alive ? "none" : "line-through" }}>{n}</div>;
      })}
    </div>
    <div style={{ display: "grid", gap: 4, marginTop: 8 }}>
      <b style={{color:accent,fontSize:9}}>DOSSIER D’INDICES</b>
      {clues.slice(-4).map((c: any, i: number) => <div key={`${c.key}-${i}`} style={{ color: "#dce1ec", fontSize: 9.5 }}>🔎 {c.label}</div>)}
      {!clues.length ? <div style={{ color: SOFT, fontSize: 9.5 }}>RÉFLEXE ENQUÊTE : vise un suspect. Une erreur révélera un indice et réduira la liste.</div> : null}
    </div>
    <div style={{color:SOFT,fontSize:9,marginTop:5}}>DERNIER SUSPECT : {candidates.size === 1 ? [...candidates][0] : "—"}</div>
    <div style={{color:SOFT,fontSize:9}}>DERNIÈRES ACCUSATIONS : {(state?.special?.faceHistory || []).slice(-5).map((h:any)=>h.guess).join(" · ") || "—"}</div>
    {state?.phase === "finished" && state?.winnerId ? <b style={{color:accent,fontSize:10}}>AFFAIRE RÉSOLUE · {secret}</b> : null}
  </div>;
}

function ColinBoard({ state, accent, reveal, onReveal, previewMs = 2000 }: any) {
  const sequence = state?.special?.colinSequence || [];
  const player = state?.players?.[state?.activePlayerIndex];
  const step = Number(state?.special?.colinStepByPlayer?.[player?.id] || 0);
  return <div style={{ ...panelStyle(accent + "55"), padding: 10 }}>
    <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center" }}>
      <div><div style={{ color: accent, fontSize: 10, fontWeight: 1100 }}>COLIN-MAILLARD · MÉMOIRE</div><div style={{ color: SOFT, fontSize: 9, marginTop: 2 }}>Progression actuelle : {Math.min(step, sequence.length)}/{sequence.length}</div></div>
      <button type="button" onClick={onReveal} title="APERÇU 2s" style={actionStyle(accent, false)}>{`👁 APERÇU ${(Math.max(500, Number(previewMs || 2000)) / 1000).toFixed(1).replace(".0", "")}s`}</button>
    </div>
    <div style={{ display: "grid", gridTemplateColumns: `repeat(${Math.max(1, sequence.length)},1fr)`, gap: 5, marginTop: 8 }}>
      {sequence.map((n: number, i: number) => <div key={`${n}-${i}`} style={{ minHeight: 42, borderRadius: 10, display: "grid", placeItems: "center", border: `1px solid ${i < step ? accent + "77" : "rgba(255,255,255,.10)"}`, background: i < step ? `${accent}18` : "rgba(255,255,255,.03)", color: i < step ? accent : "#fff", fontWeight: 1100 }}>{reveal ? n : i < step ? "✓" : "?"}</div>)}
    </div>
  </div>;
}


function ReplicatPanel({ state, accent }: any) {
  const ref = state?.special?.lastVisitDarts || [];
  const level = state?.config?.difficulty || "normal";
  return <div style={{ ...panelStyle(accent + "55"), padding: 10 }}>
    <div style={{ color: accent, fontSize: 10, fontWeight: 1100 }}>REPLICAT · RÉFÉRENCE À COPIER</div>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 6, marginTop: 8 }}>
      {[0,1,2].map((i) => <div key={i} style={{ minHeight: 46, borderRadius: 11, display: "grid", placeItems: "center", border: `1px solid ${accent}44`, background: `${accent}0b`, color: "#fff", fontWeight: 1100 }}>{ref[i] ? wave61DartLabel(ref[i]) : "—"}</div>)}
    </div>
    <div style={{ marginTop: 7, color: SOFT, fontSize: 9.5 }}>{!ref.length ? "La première volée crée la référence sans marquer de copie." : level === "easy" ? "FACILE · même numéro, multiplicateur libre" : level === "hard" ? "DIFFICILE · les 3 darts doivent reproduire la séquence parfaite" : "NORMAL · segment et multiplicateur exacts"}</div>
  </div>;
}

function DoubleDownPanel({ state, accent, target }: any) {
  const seq = ["15", "16", "DOUBLE", "17", "18", "TRIPLE", "19", "20", "BULL"];
  const round = Math.min(seq.length - 1, Number(state?.roundIndex || 0));
  return <div style={{ ...panelStyle(accent + "55"), padding: 10 }}>
    <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><b style={{ color: accent, fontSize: 10 }}>DOUBLE DOWN · CONTRATS</b><span style={{ color: SOFT, fontSize: 9 }}>{target?.label || seq[round]}</span></div>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(9,1fr)", gap: 4, marginTop: 8 }}>{seq.map((x,i)=><div key={x+i} style={{ minHeight: 34, borderRadius: 8, display:"grid", placeItems:"center", border:`1px solid ${i===round?accent+"88":"rgba(255,255,255,.08)"}`, background:i<round?`${accent}14`:i===round?`${accent}20`:"rgba(255,255,255,.025)", color:i<=round?"#fff":"#697181", fontSize:8.5, fontWeight:1000 }}>{i<round?"✓":x}</div>)}</div>
    <div style={{ marginTop: 7, color: SOFT, fontSize: 9.3 }}>Aucun hit sur le contrat = score ÷ 2.</div>
  </div>;
}

function CenturyPanel({ state, accent }: any) {
  return <div style={{ ...panelStyle(accent + "55"), padding: 10 }}>
    <div style={{ color: accent, fontSize: 10, fontWeight: 1100 }}>9 DART CENTURY · OBJECTIF {state?.config?.goal || 100}</div>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(120px,1fr))", gap: 6, marginTop: 8 }}>{state.players.map((p:any)=>{ const st=state.statsByPlayer?.[p.id]||{}; const score=Number(state.scores?.[p.id]||0); return <div key={p.id} style={{borderRadius:10,padding:"7px 8px",background:"rgba(255,255,255,.035)",border:"1px solid rgba(255,255,255,.08)"}}><div style={{fontSize:9,color:SOFT,fontWeight:900}}>{p.name}</div><div style={{fontSize:18,color:"#fff",fontWeight:1100}}>{score}<span style={{fontSize:9,color:SOFT}}> / {state.config.goal}</span></div><div style={{fontSize:8.5,color:score>state.config.goal?"#ff8d8d":accent}}>{Math.min(9,Number(st.darts||0))}/9 darts · {state.special?.centuryBustsByPlayer?.[p.id]||0} bust</div></div>})}</div>
  </div>;
}

const GVR_GREEN_PATH = [1, 4, 6, 15, 17, 19, 16, 11, 9, 5] as const;
const GVR_RED_PATH = [20, 12, 14, 8, 7, 3, 2, 10, 13, 18] as const;
const GVR_GREEN = "#44e58f";
const GVR_RED = "#ff5c69";
const BW_BLACK_PATH = [20, 12, 14, 8, 7, 3, 2, 10, 13, 18] as const;
const BW_WHITE_PATH = [1, 4, 6, 15, 17, 19, 16, 11, 9, 5] as const;
const BW_BLACK = "#7b8493";
const BW_WHITE = "#f2f5fb";
function isColorDuelMode(id:any){ return id === "green_vs_red" || id === "black_vs_white"; }
function isFinishedColorVariant(id:any){ return isColorDuelMode(id) || id === "three_colors" || id === "la_suite" || id === "color_call" || id === "bim_bam_boum" || id === "saute_moutons" || id === "troupeau_en_danger" || id === "une_ptite_raclette"; }
const THREE_COLORS_TONES:Record<string,string>={BLACK:"#7b8493",WHITE:"#f2f5fb",GREEN:GVR_GREEN,RED:GVR_RED};
function blackWhiteToneFor(state:any,id:any){ return String(state?.special?.blackWhiteColorByPlayer?.[String(id)]||"BLACK") === "WHITE" ? BW_WHITE : BW_BLACK; }
const GVR_DARTBOARD_ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5] as const;

function gvrPolar(cx:number, cy:number, r:number, deg:number){
  const rad=(deg-90)*(Math.PI/180);
  return { x: cx + r*Math.cos(rad), y: cy + r*Math.sin(rad) };
}
function gvrRingSlicePath(cx:number, cy:number, innerR:number, outerR:number, startDeg:number, endDeg:number){
  const outerStart=gvrPolar(cx,cy,outerR,startDeg);
  const outerEnd=gvrPolar(cx,cy,outerR,endDeg);
  const innerEnd=gvrPolar(cx,cy,innerR,endDeg);
  const innerStart=gvrPolar(cx,cy,innerR,startDeg);
  const large=Math.abs(endDeg-startDeg)>180?1:0;
  return `M ${outerStart.x} ${outerStart.y} A ${outerR} ${outerR} 0 ${large} 1 ${outerEnd.x} ${outerEnd.y} L ${innerEnd.x} ${innerEnd.y} A ${innerR} ${innerR} 0 ${large} 0 ${innerStart.x} ${innerStart.y} Z`;
}
function GreenRedAssetIcon({ src, color, size = 12, rotateDeg = 0 }: { src: string; color: string; size?: number; rotateDeg?: number }) {
  return <span aria-hidden="true" style={{
    display:"inline-block",
    width:size,
    height:size,
    flex:"0 0 auto",
    backgroundColor:color,
    WebkitMaskImage:`url(${src})`,
    maskImage:`url(${src})`,
    WebkitMaskRepeat:"no-repeat",
    maskRepeat:"no-repeat",
    WebkitMaskPosition:"center",
    maskPosition:"center",
    WebkitMaskSize:"contain",
    maskSize:"contain",
    transform:`rotate(${rotateDeg}deg)`,
    filter:`drop-shadow(0 0 3px ${color}44)`,
  }} />;
}
function GreenRedDartIcon({ color, size = 12 }: { color: string; size?: number }) {
  return <GreenRedAssetIcon src={cricketDartSvg} color={color} size={size} rotateDeg={0} />;
}
function GreenRedVisitIcon({ color, size = 12 }: { color: string; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 120 88" style={{ display:"block",overflow:"visible",filter:`drop-shadow(0 0 3px ${color}44)` }}>
    <g fill={color}>
      <g transform="translate(28 45) rotate(-28)"><path d="M0-34C-5-34-10-30-13-25L-7-14H7L13-25C10-30 5-34 0-34Z"/><rect x="-2" y="-33" width="4" height="20" rx="1"/><path d="M-3-14H3L4-5H-4Z"/><path d="M-5-5H5L7 14L4 24H-4L-7 14Z"/><path d="M-2 24H2L0 39Z"/></g>
      <g transform="translate(60 39)"><path d="M0-36C-5-36-10-32-13-27L-7-15H7L13-27C10-32 5-36 0-36Z"/><rect x="-2" y="-35" width="4" height="21" rx="1"/><path d="M-3-15H3L4-6H-4Z"/><path d="M-5-6H5L7 15L4 26H-4L-7 15Z"/><path d="M-2 26H2L0 43Z"/></g>
      <g transform="translate(92 45) rotate(28)"><path d="M0-34C-5-34-10-30-13-25L-7-14H7L13-25C10-30 5-34 0-34Z"/><rect x="-2" y="-33" width="4" height="20" rx="1"/><path d="M-3-14H3L4-5H-4Z"/><path d="M-5-5H5L7 14L4 24H-4L-7 14Z"/><path d="M-2 24H2L0 39Z"/></g>
    </g>
  </svg>;
}
function GreenRedTargetBoard({ color, step, bullRule, size = 70, label }: { color: "GREEN" | "RED"; step: number; bullRule: string; size?: number; label?: string }) {
  const tone = color === "RED" ? GVR_RED : GVR_GREEN;
  const path = color === "RED" ? GVR_RED_PATH : GVR_GREEN_PATH;
  const targetNumber = step >= 10 ? null : Number(path[step] || path[0]);
  const bull25Active = step >= 10 && (bullRule !== "color_lock" || color === "GREEN");
  const bull50Active = step >= 10 && (bullRule !== "color_lock" || color === "RED");
  const ringOutline = "rgba(255,255,255,.18)";
  const cx = 120;
  const cy = 120;
  const outerDoubleR = 98;
  const innerDoubleR = 84;
  const outerTripleR = 58;
  const innerTripleR = 48;
  const innerSingleR = 20;
  const bullOuterR = 14;
  const bullInnerR = 7.5;
  const numberRadius = 113;
  const targetIndex = targetNumber ? GVR_DARTBOARD_ORDER.indexOf(targetNumber as any) : -1;
  const inactiveDark = "#2a2f39";
  const inactiveLight = "#656d7a";
  const highlightFill = `${tone}2a`;
  const numberInactive = "#8a93a5";

  return <div style={{ display:"grid", justifyItems:"center", gap:6 }}>
    <svg width={size} height={size} viewBox="0 0 240 240" aria-hidden="true" style={{ display:"block", overflow:"visible", filter:`drop-shadow(0 0 12px ${tone}33)` }}>
      <circle cx={cx} cy={cy} r="106" fill="rgba(5,7,12,.985)" stroke="rgba(255,255,255,.18)" strokeWidth="2.5" />
      {GVR_DARTBOARD_ORDER.map((num, index) => {
        const start = -9 + index * 18;
        const end = start + 18;
        const isTarget = targetNumber === num;
        const doubleBase = isTarget ? highlightFill : inactiveDark;
        const tripleBase = isTarget ? highlightFill : inactiveDark;
        const singleBase = inactiveLight;
        const numberFill = isTarget ? tone : numberInactive;
        const angle = start + 9;
        return <g key={num}>
          <path d={gvrRingSlicePath(cx,cy,innerDoubleR,outerDoubleR,start,end)} fill={doubleBase} stroke={ringOutline} strokeWidth="1.05" />
          <path d={gvrRingSlicePath(cx,cy,outerTripleR,innerDoubleR,start,end)} fill={singleBase} stroke={ringOutline} strokeWidth="0.95" />
          <path d={gvrRingSlicePath(cx,cy,innerTripleR,outerTripleR,start,end)} fill={tripleBase} stroke={ringOutline} strokeWidth="1.05" />
          <path d={gvrRingSlicePath(cx,cy,innerSingleR,innerTripleR,start,end)} fill={singleBase} stroke={ringOutline} strokeWidth="0.95" />
          {isTarget ? <>
            <path d={gvrRingSlicePath(cx,cy,innerDoubleR,outerDoubleR,start,end)} fill="none" stroke={tone} strokeWidth="5.2" strokeLinejoin="round" />
            <path d={gvrRingSlicePath(cx,cy,innerTripleR,outerTripleR,start,end)} fill="none" stroke={tone} strokeWidth="5.2" strokeLinejoin="round" />
          </> : null}
          <text x={gvrPolar(cx,cy,numberRadius,angle).x} y={gvrPolar(cx,cy,numberRadius,angle).y} fill={numberFill} fontSize="12.5" fontWeight="950" textAnchor="middle" dominantBaseline="middle">{num}</text>
        </g>;
      })}
      <circle cx={cx} cy={cy} r={bullOuterR} fill={bull25Active ? highlightFill : inactiveLight} stroke={bull25Active ? tone : "rgba(255,255,255,.24)"} strokeWidth={bull25Active ? 4.8 : 1.6} />
      <circle cx={cx} cy={cy} r={bullInnerR} fill={bull50Active ? highlightFill : inactiveDark} stroke={bull50Active ? tone : "rgba(255,255,255,.24)"} strokeWidth={bull50Active ? 4.8 : 1.6} />
      <circle cx={cx} cy={cy} r={outerDoubleR} fill="none" stroke="rgba(255,255,255,.20)" strokeWidth="1.5" />
      <circle cx={cx} cy={cy} r={innerDoubleR} fill="none" stroke="rgba(255,255,255,.14)" strokeWidth="1" />
      <circle cx={cx} cy={cy} r={outerTripleR} fill="none" stroke="rgba(255,255,255,.14)" strokeWidth="1" />
      <circle cx={cx} cy={cy} r={innerTripleR} fill="none" stroke="rgba(255,255,255,.14)" strokeWidth="1" />
    </svg>
    {label ? <div style={{ color:tone, fontSize:8.1, fontWeight:1080, letterSpacing:.55, textAlign:"center", lineHeight:1.15 }}>{label}</div> : null}
  </div>;
}

function GreenRedToolIcon({ kind, size = 22 }: { kind: "ranking" | "players" | "stats" | "history"; size?: number }) {
  const p = { fill:"none", stroke:"currentColor", strokeWidth:1.9, strokeLinecap:"round", strokeLinejoin:"round" } as const;
  if (kind === "ranking") return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path {...p} d="M8 4h8v3.5c0 3-1.7 5.2-4 5.2s-4-2.2-4-5.2V4Z"/><path {...p} d="M8 6H5.5C5.5 9 6.7 10.5 9 10.8M16 6h2.5c0 3-1.2 4.5-3.5 4.8M12 12.7V17M9 20h6M10 17h4"/></svg>;
  if (kind === "players") return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><circle {...p} cx="9" cy="8" r="3"/><circle {...p} cx="16.5" cy="9" r="2.3"/><path {...p} d="M3.8 19c.5-3.6 2.4-5.4 5.2-5.4s4.7 1.8 5.2 5.4M14.1 14.4c.7-.5 1.6-.8 2.6-.8 2.2 0 3.7 1.5 4.1 4.3"/></svg>;
  if (kind === "stats") return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path {...p} d="M4 19V6M4 19h16"/><path {...p} d="m7 15 4-4 3 2 5-6"/><path {...p} d="M16.5 7H19v2.5"/></svg>;
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path {...p} d="M6 4.5h9l3 3V19a1.5 1.5 0 0 1-1.5 1.5h-10A1.5 1.5 0 0 1 5 19V6A1.5 1.5 0 0 1 6.5 4.5Z"/><path {...p} d="M15 4.5V8h3M8 11h8M8 14h8M8 17h5"/></svg>;
}


function greenRedSeriesSpec(stateOrConfig: any) {
  const cfg = stateOrConfig?.config || stateOrConfig || {};
  const raw = String(cfg?.modeOptions?.seriesFormat || "single").toLowerCase();
  if (raw === "single") return { raw, label: "1 MANCHE", winsTo: 1, enabled: false };
  const n = Math.max(1, Number(raw.replace(/\D/g, "")) || 1);
  if (raw.startsWith("bo")) return { raw, label: `BO ${n}`, winsTo: Math.floor(n / 2) + 1, enabled: n > 1 };
  if (raw.startsWith("ft")) return { raw, label: `FT ${n}`, winsTo: n, enabled: n > 1 };
  return { raw: "single", label: "1 MANCHE", winsTo: 1, enabled: false };
}

function variantSeriesWinsKey(modeId:any) {
  if (modeId === "green_vs_red") return "greenRedMatchWins";
  if (modeId === "black_vs_white") return "blackWhiteMatchWins";
  if (modeId === "three_colors") return "threeColorsMatchWins";
  if (modeId === "la_suite") return "laSuiteMatchWins";
  if (modeId === "color_call") return "colorCallMatchWins";
  if (modeId === "bim_bam_boum") return "bimBamBoumMatchWins";
  if (modeId === "saute_moutons") return "sauteMoutonsMatchWins";
  if (modeId === "troupeau_en_danger") return "troupeauMatchWins";
  if (modeId === "une_ptite_raclette") return "racletteMatchWins";
  return "variantMatchWins";
}

function variantSeriesGameIndexKey(modeId:any) {
  if (modeId === "green_vs_red") return "greenRedGameIndex";
  if (modeId === "black_vs_white") return "blackWhiteGameIndex";
  if (modeId === "three_colors") return "threeColorsGameIndex";
  if (modeId === "la_suite") return "laSuiteGameIndex";
  if (modeId === "color_call") return "colorCallGameIndex";
  if (modeId === "bim_bam_boum") return "bimBamBoumGameIndex";
  if (modeId === "saute_moutons") return "sauteMoutonsGameIndex";
  if (modeId === "troupeau_en_danger") return "troupeauGameIndex";
  if (modeId === "une_ptite_raclette") return "racletteGameIndex";
  return "variantGameIndex";
}

function variantSeriesSnapshot(state:any, modeId:any) {
  const series = greenRedSeriesSpec(state);
  const winsKey = variantSeriesWinsKey(modeId);
  const gameIndexKey = variantSeriesGameIndexKey(modeId);
  const wins = { ...(state?.special?.[winsKey] || {}) };
  return {
    enabled: !!series.enabled,
    format: series.raw,
    label: series.label,
    winsTo: series.winsTo,
    gameIndex: Number(state?.special?.[gameIndexKey] || 1),
    teamMode: state?.config?.participantMode === "teams",
    wins,
    intermission: state?.special?.seriesIntermission
      ? JSON.parse(JSON.stringify(state.special.seriesIntermission))
      : null,
  };
}

function variantSeriesLegWinsForEnd(state:any, modeId:any) {
  const series = variantSeriesSnapshot(state, modeId);
  if (!series.enabled) return { [String(state?.winnerId || "")]: 1 };
  if (series.teamMode) {
    return Object.fromEntries((state?.players || []).map((player:any) => {
      const teamId = String(state?.config?.teamByPlayer?.[player.id] || "");
      return [String(player.id), Number(series.wins?.[`team:${teamId}`] || 0)];
    }));
  }
  return Object.fromEntries((state?.players || []).map((player:any) => [String(player.id), Number(series.wins?.[String(player.id)] || 0)]));
}

function carryVariantSeriesSpecial(fresh:any, completed:any, modeId:any) {
  const out:any = { ...(fresh?.special || {}) };
  const source:any = completed?.special || {};
  const prefix = modeId === "three_colors" ? "threeColors" : modeId === "la_suite" ? "laSuite" : modeId === "color_call" ? "colorCall" : "";
  if (modeId === "black_vs_white") {
    ["blackWhiteColorByPlayer","blackWhiteValidHitsByPlayer","blackWhiteWrongColorByPlayer","blackWhiteMissesByPlayer","blackWhiteDtHitsByPlayer","blackWhiteBullPointsByPlayer","blackWhitePenaltyPointsByPlayer","blackWhitePerfectVisitsByPlayer"].forEach((key) => {
      if (source[key] != null) out[key] = JSON.parse(JSON.stringify(source[key]));
    });
    if (Array.isArray(source.colorModeHistory)) out.colorModeHistory = JSON.parse(JSON.stringify(source.colorModeHistory));
  }
  if (prefix) {
    Object.keys(source).forEach((key) => {
      if (!key.startsWith(prefix)) return;
      // These fields must be regenerated/reset for the new leg instead of being copied.
      if (modeId === "color_call" && key === "colorCallSequence") return;
      if (modeId === "la_suite" && key === "laSuiteCurrentStreakByPlayer") return;
      out[key] = JSON.parse(JSON.stringify(source[key]));
    });
    if (modeId === "la_suite") {
      out.laSuiteCurrentStreakByPlayer = Object.fromEntries((fresh?.players || []).map((p:any)=>[String(p.id),0]));
    }
    if (Array.isArray(source.colorModeHistory)) out.colorModeHistory = JSON.parse(JSON.stringify(source.colorModeHistory));
  }
  if (modeId === "bim_bam_boum") {
    ["bimBamBoumBestStreakByPlayer","bimBamBoumCombosByPlayer","bimBamBoumFailedByPlayer","bimBamBoumSuperByPlayer","bimBamBoumBonusByPlayer","bimBamBoumHistory"].forEach((key)=>{
      if (source[key] != null) out[key] = JSON.parse(JSON.stringify(source[key]));
    });
    out.bimBamBoumStreakByPlayer = Object.fromEntries((fresh?.players || []).map((p:any)=>[String(p.id),0]));
  }
  if (modeId === "saute_moutons") {
    ["sauteMoutonsDistanceByPlayer","sauteMoutonsLeapfrogsByPlayer","sauteMoutonsBestJumpByPlayer","sauteMoutonsBullJumpsByPlayer","sauteMoutonsHistory"].forEach((key)=>{
      if (source[key] != null) out[key] = JSON.parse(JSON.stringify(source[key]));
    });
  }
  if (modeId === "troupeau_en_danger") {
    ["troupeauWavesRepelledByPlayer","troupeauSheepLostByPlayer","troupeauSheepSavedByPlayer","troupeauBestDefenseByPlayer","troupeauPatouActionsByPlayer","troupeauHistory"].forEach((key)=>{
      if (source[key] != null) out[key] = JSON.parse(JSON.stringify(source[key]));
    });
  }
  if (modeId === "une_ptite_raclette") {
    ["racletteVarietyBonusByPlayer","racletteMissPenaltyByPlayer","racletteBullBonusByPlayer","racletteBestServeByPlayer","racletteHistory"].forEach((key)=>{
      if (source[key] != null) out[key] = JSON.parse(JSON.stringify(source[key]));
    });
    const previousMatch = source.racletteMatchServedByPlayer || {};
    const completedLeg = source.racletteServedByPlayer || {};
    out.racletteMatchServedByPlayer = Object.fromEntries((fresh?.players || []).map((p:any)=>{
      const id=String(p.id); return [id, Number(previousMatch[id]||0)+Number(completedLeg[id]||0)];
    }));
  }
  return out;
}

function VariantSeriesScoreboard({ state, profiles, modeId, accent }: any) {
  const series = greenRedSeriesSpec(state);
  if (!series.enabled || !state || !Array.isArray(state.players) || state.players.length < 2) return null;
  const byId = new Map((profiles || []).map((p:any) => [String(p.id), p]));
  const wins = state?.special?.[variantSeriesWinsKey(modeId)] || {};
  const callTone = modeId === "color_call" ? (THREE_COLORS_TONES[colorCallTarget(state)] || accent) : accent;
  const tone = modeId === "color_call" ? callTone : accent;
  const teamMode = state?.config?.participantMode === "teams";
  const teamIds = teamMode ? Array.from(new Set((state.players || []).map((p:any)=>String(state?.config?.teamByPlayer?.[p.id] || "")).filter(Boolean))) : [];
  return <div data-variant-series-scoreboard={modeId} data-series-team-mode={teamMode?"1":"0"} style={{height:36,flex:"0 0 36px",margin:"10px 8px 4px",padding:"3px 5px",borderRadius:11,border:"1px solid rgba(255,255,255,.09)",background:"linear-gradient(180deg,rgba(13,17,25,.98),rgba(5,8,14,.99))",display:"grid",gridTemplateColumns:"auto minmax(0,1fr)",gap:6,alignItems:"center",boxShadow:"0 5px 16px rgba(0,0,0,.24)"}}>
    <div style={{padding:"0 7px",color:"#8e98aa",fontSize:7.2,fontWeight:1100,letterSpacing:.7,whiteSpace:"nowrap"}}>{series.label}</div>
    <div style={{display:"flex",alignItems:"center",gap:5,minWidth:0,overflowX:"auto",scrollbarWidth:"none"}}>
      {teamMode ? teamIds.map((teamId:any)=>{
        const members=(state.players||[]).filter((p:any)=>String(state?.config?.teamByPlayer?.[p.id]||"")===String(teamId));
        return <div key={String(teamId)} style={{flex:"0 0 auto",height:28,minWidth:92,maxWidth:150,padding:"2px 7px",borderRadius:999,border:`1px solid ${tone}45`,background:`${tone}0c`,display:"grid",gridTemplateColumns:"minmax(0,1fr) auto",gap:6,alignItems:"center"}}><span style={{minWidth:0}}><b style={{display:"block",color:"#eef1f8",fontSize:7.4,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>TEAM {String(teamId)}</b><small style={{display:"block",color:"#8993a5",fontSize:6.2}}>{members.length} joueur{members.length>1?"s":""}</small></span><strong style={{color:tone,fontSize:13,fontWeight:1200}}>{Number(wins?.[`team:${teamId}`]||0)}</strong></div>;
      }) : (state.players || []).map((p:any) => {
        const id=String(p.id); const prof:any=byId.get(id)||p; const avatar=prof?.avatarDataUrl||prof?.avatarUrl||prof?.avatar||null;
        return <div key={id} style={{flex:"0 0 auto",height:28,minWidth:78,maxWidth:126,padding:"2px 6px 2px 3px",borderRadius:999,border:`1px solid ${tone}45`,background:`${tone}0c`,display:"grid",gridTemplateColumns:"24px minmax(0,1fr) auto",gap:4,alignItems:"center"}}>
          <div style={{width:22,height:22,borderRadius:999,overflow:"hidden",border:`1px solid ${tone}66`,display:"grid",placeItems:"center",fontSize:8,fontWeight:1100,color:tone}}>{avatar?<img src={avatar} alt="" style={{width:"100%",height:"100%",objectFit:"cover"}}/>:String(p?.name||"?").slice(0,1).toUpperCase()}</div>
          <b style={{color:"#eef1f8",fontSize:7.4,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{p?.name||"—"}</b>
          <strong style={{color:tone,fontSize:13,fontWeight:1200}}>{Number(wins?.[id]||0)}</strong>
        </div>;
      })}
    </div>
  </div>;
}

function greenRedToneFor(state: any, playerId: any) {
  const color = String(state?.special?.greenRedColorByPlayer?.[String(playerId)] || "GREEN");
  return color === "RED" ? GVR_RED : GVR_GREEN;
}

function GreenRedDuelScoreboard({ state, profiles }: any) {
  const series = greenRedSeriesSpec(state);
  if (!series.enabled || !state || state.players?.length !== 2 || String(state?.config?.modeOptions?.matchFormat || "duel") !== "duel") return null;
  const byId = new Map((profiles || []).map((p:any) => [String(p.id), p]));
  const [left, right] = state.players;
  const wins = state?.special?.greenRedMatchWins || {};
  const side = (p:any, align:"left"|"right") => {
    const id = String(p?.id || "");
    const profile:any = byId.get(id) || p;
    const tone = greenRedToneFor(state, id);
    const avatar = profile?.avatarDataUrl || profile?.avatarUrl || profile?.avatar || null;
    return <div style={{display:"flex",alignItems:"center",justifyContent:align==="left"?"flex-start":"flex-end",gap:6,minWidth:0}}>
      {align==="left" ? <div style={{width:24,height:24,borderRadius:999,overflow:"hidden",border:`1.5px solid ${tone}`,background:`${tone}18`,display:"grid",placeItems:"center",fontSize:9,fontWeight:1100}}>{avatar?<img src={avatar} alt="" style={{width:"100%",height:"100%",objectFit:"cover"}}/>:String(p?.name||"?").slice(0,1).toUpperCase()}</div> : null}
      <b style={{color:tone,fontSize:8.5,fontWeight:1100,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{p?.name || "—"}</b>
      {align==="right" ? <div style={{width:24,height:24,borderRadius:999,overflow:"hidden",border:`1.5px solid ${tone}`,background:`${tone}18`,display:"grid",placeItems:"center",fontSize:9,fontWeight:1100}}>{avatar?<img src={avatar} alt="" style={{width:"100%",height:"100%",objectFit:"cover"}}/>:String(p?.name||"?").slice(0,1).toUpperCase()}</div> : null}
    </div>;
  };
  return <div data-green-red-series-scoreboard="1" data-green-red-duel-scoreboard="1" style={{height:34,flex:"0 0 34px",margin:"10px 8px 4px",padding:"3px 8px",borderRadius:11,border:"1px solid rgba(255,255,255,.09)",background:"linear-gradient(180deg,rgba(13,17,25,.98),rgba(5,8,14,.99))",display:"grid",gridTemplateColumns:"minmax(0,1fr) auto minmax(0,1fr)",gap:8,alignItems:"center",boxShadow:"0 5px 16px rgba(0,0,0,.24)"}}>
    {side(left,"left")}
    <div style={{display:"flex",alignItems:"baseline",justifyContent:"center",gap:5,minWidth:82}}>
      <strong style={{color:"#fff",fontSize:16,lineHeight:1,fontWeight:1200}}>{Number(wins?.[String(left?.id)] || 0)}</strong>
      <span style={{color:"#7f8999",fontSize:7.2,fontWeight:1000,letterSpacing:.7}}>{series.label}</span>
      <strong style={{color:"#fff",fontSize:16,lineHeight:1,fontWeight:1200}}>{Number(wins?.[String(right?.id)] || 0)}</strong>
    </div>
    {side(right,"right")}
  </div>;
}

function GreenRedPanel({ state }: any) {
  const active = state?.players?.[state?.activePlayerIndex];
  const activeId = String(active?.id || "");
  const color = String(state?.special?.greenRedColorByPlayer?.[activeId] || "GREEN");
  const path = color === "GREEN" ? GVR_GREEN_PATH : GVR_RED_PATH;
  const tone = color === "RED" ? GVR_RED : GVR_GREEN;
  const step = Math.min(10, Number(state?.special?.greenRedStepByPlayer?.[activeId] || 0));
  const bullRule = String(state?.config?.modeOptions?.bullRule || "classic");
  const bullLabel = bullRule === "color_lock"
    ? (color === "GREEN" ? "BULL 25" : "BULL 50")
    : "BULL";
  const cells = [...path, bullLabel] as any[];

  return <section data-green-red-objective-rail="1" style={{...panelStyle(tone+"55"),padding:"8px 9px",background:`linear-gradient(145deg,${tone}0d,rgba(5,8,14,.98))`}}>
    <div style={{display:"flex",justifyContent:"space-between",gap:8,alignItems:"center"}}>
      <div style={{color:tone,fontSize:8.8,fontWeight:1100,letterSpacing:.65}}>FRISE D'OBJECTIFS · {color}</div>
      <div style={{color:SOFT,fontSize:7.5,fontWeight:950}}>ÉTAPE {step+1}/11</div>
    </div>
    <div style={{display:"grid",gridTemplateColumns:"repeat(11,minmax(0,1fr))",gap:3,marginTop:5}}>
      {cells.map((n:any,i:number)=><div key={`${n}-${i}`} title={i===10?bullLabel:undefined} style={{minHeight:31,borderRadius:7,display:"grid",placeItems:"center",textAlign:"center",lineHeight:1.02,padding:i===10?"2px 1px":0,background:i<step?`${tone}20`:i===step?`${tone}16`:"rgba(255,255,255,.022)",border:`1px solid ${i===step?tone+"cc":i<step?tone+"55":"rgba(255,255,255,.055)"}`,color:i<=step?"#fff":"#59616e",fontSize:i===10?5.4:8.4,fontWeight:1100,boxShadow:i===step?`0 0 13px ${tone}25`:"none"}}>{i<step?"✓":i===10?<span>{bullRule==="color_lock"?(color==="GREEN"?<>BULL<br/>25</>:<>BULL<br/>50</>):<>BULL</>}</span>:n}</div>)}
    </div>
  </section>;
}

function GreenRedSituationPanel({ state, profiles, stretch = false }: any) {
  const profileById = new Map((profiles || []).map((p:any) => [String(p.id), p]));
  const format = String(state?.config?.modeOptions?.matchFormat || "duel");
  const bullRule = String(state?.config?.modeOptions?.bullRule || "classic");
  const rows = (state?.players || []).map((p:any) => {
    const id = String(p?.id || "");
    const color = String(state?.special?.greenRedColorByPlayer?.[id] || "GREEN");
    const step = Math.min(10, Number(state?.special?.greenRedStepByPlayer?.[id] || 0));
    const path = color === "RED" ? GVR_RED_PATH : GVR_GREEN_PATH;
    const target = step >= 10
      ? (bullRule === "color_lock" ? (color === "GREEN" ? "BULL 25" : "BULL 50") : "BULL")
      : `D/T ${path[step]}`;
    return { ...p, id, color, tone: color === "RED" ? GVR_RED : GVR_GREEN, step, target, score: Number(state?.scores?.[id] || 0), profile: profileById.get(id) || p };
  });
  const green = rows.filter((r:any) => r.color === "GREEN");
  const red = rows.filter((r:any) => r.color === "RED");
  const sum = (arr:any[]) => arr.reduce((acc:any, r:any) => acc + Number(r.score || 0), 0);
  const progressPct = (arr:any[]) => arr.length ? Math.round((arr.reduce((acc:any, r:any) => acc + r.step, 0) / (arr.length * 10)) * 100) : 0;
  const active = rows.find((r:any) => r.id === String(state?.players?.[state?.activePlayerIndex]?.id || ""));
  const lastVisit = Array.isArray(state?.visits) && state.visits.length ? state.visits[state.visits.length - 1] : null;
  const lastPlayer = lastVisit ? rows.find((r:any) => r.id === String(lastVisit.playerId)) : null;
  const lastProfile:any = lastPlayer?.profile || null;

  const dartLabel = (d:any) => {
    const bed = String(d?.bed || "").toUpperCase();
    if (!d || bed === "MISS") return "MISS";
    if (bed === "IB") return "BULL 50";
    if (bed === "OB") return "BULL 25";
    const n = Number(d?.number || 0);
    return `${bed || "S"}${Number.isFinite(n) && n > 0 ? n : ""}`;
  };
  const dartTone = (d:any) => {
    const bed = String(d?.bed || "").toUpperCase();
    if (!d) return "#59616e";
    if (bed === "MISS") return "#ff5c69";
    if (bed === "IB") return "#ff4655";
    if (bed === "OB") return "#3fd88a";
    if (bed === "T") return "#d85ed3";
    if (bed === "D") return "#4ebfe7";
    return "#dce5f1";
  };

  const side = (label:string, items:any[], tone:string) => {
    const pct = progressPct(items);
    return <div style={{borderRadius:14,border:`1px solid ${tone}42`,background:`linear-gradient(145deg,${tone}10,rgba(7,10,16,.97))`,padding:"8px 9px",minWidth:0,position:"relative",overflow:"hidden"}}>
      <div style={{position:"absolute",inset:"auto -18px -24px auto",width:70,height:70,borderRadius:999,background:`${tone}0b`}}/>
      <div style={{display:"grid",gridTemplateColumns:"auto minmax(0,1fr) auto",gap:6,alignItems:"center",position:"relative"}}>
        <span style={{width:17,height:17,borderRadius:999,display:"grid",placeItems:"center",border:`1px solid ${tone}88`,background:`${tone}20`,color:tone,fontSize:9}}>●</span>
        <b style={{color:tone,fontSize:8.3,letterSpacing:.65,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{label}</b>
        <strong style={{color:"#fff",fontSize:20,lineHeight:1,fontWeight:1200}}>{sum(items)}</strong>
      </div>
      <div style={{height:4,borderRadius:999,background:"rgba(255,255,255,.055)",overflow:"hidden",marginTop:7}}>
        <div style={{height:"100%",width:`${Math.max(0,Math.min(100,pct))}%`,borderRadius:999,background:tone,boxShadow:`0 0 10px ${tone}66`}}/>
      </div>
      <div style={{display:"flex",justifyContent:"space-between",gap:6,marginTop:4,color:"#7f8998",fontSize:7.2,fontWeight:900}}>
        <span>{items.length} J.</span><span>{pct}%</span>
      </div>
    </div>;
  };

  const lastDarts = Array.isArray(lastVisit?.darts) ? lastVisit.darts.slice(0,3) : [];
  return <section data-green-red-situation="1" style={{...panelStyle((active?.tone || GVR_GREEN)+"45"),padding:8,background:"linear-gradient(145deg,rgba(255,255,255,.018),rgba(5,8,14,.98))",height:stretch?"100%":undefined,minHeight:0,boxSizing:"border-box",display:stretch?"grid":undefined,gridTemplateRows:stretch?"auto minmax(0,1fr) minmax(0,1fr)":undefined,alignContent:stretch?"stretch":undefined}}>
    <div style={{display:"flex",justifyContent:"space-between",gap:8,alignItems:"center",marginBottom:6}}>
      <div style={{color:active?.tone || GVR_GREEN,fontSize:8.8,fontWeight:1100,letterSpacing:.7}}>SITUATION</div>
      <div style={{color:SOFT,fontSize:7.2,fontWeight:950,padding:"2px 6px",borderRadius:999,border:"1px solid rgba(255,255,255,.07)"}}>{format === "teams" ? "TEAM" : format === "multi_random" ? "MULTI" : "DUEL"}</div>
    </div>
    <div style={{display:"grid",gridTemplateColumns:"minmax(0,1fr) minmax(0,1fr)",gap:6}}>
      {side("VERT",green,GVR_GREEN)}{side("ROUGE",red,GVR_RED)}
    </div>
    <div style={{display:"grid",gridTemplateColumns:"minmax(0,.9fr) minmax(0,1.1fr)",gap:6,marginTop:6}}>
      <div style={{borderRadius:13,border:`1px solid ${(active?.tone || GVR_GREEN)}45`,background:`linear-gradient(145deg,${active?.tone || GVR_GREEN}12,rgba(7,10,16,.96))`,padding:"7px 8px",display:"grid",gridTemplateColumns:"26px minmax(0,1fr)",gap:7,alignItems:"center",minWidth:0}}>
        <div style={{width:26,height:26,borderRadius:9,display:"grid",placeItems:"center",border:`1px solid ${(active?.tone || GVR_GREEN)}66`,color:active?.tone || GVR_GREEN,fontSize:16}}>◎</div>
        <div style={{minWidth:0}}>
          <div style={{color:"#7f8998",fontSize:6.8,fontWeight:950,letterSpacing:.55}}>PROCHAINE CIBLE</div>
          <div style={{marginTop:1,color:"#fff",fontSize:12.5,fontWeight:1200,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{active?.target || "—"}</div>
        </div>
      </div>
      <div style={{borderRadius:13,border:"1px solid rgba(255,255,255,.07)",background:"rgba(255,255,255,.022)",padding:"6px 7px",minWidth:0}}>
        <div style={{display:"grid",gridTemplateColumns:"22px minmax(0,1fr)",gap:6,alignItems:"center",marginBottom:5}}>
          <div style={{width:22,height:22,borderRadius:999,overflow:"hidden",border:`1px solid ${lastPlayer?.tone || "rgba(255,255,255,.16)"}`,background:"rgba(255,255,255,.04)",display:"grid",placeItems:"center",fontSize:8,fontWeight:1000}}>
            {lastProfile?.avatarDataUrl || lastProfile?.avatarUrl ? <img src={lastProfile.avatarDataUrl || lastProfile.avatarUrl} alt="" style={{width:"100%",height:"100%",objectFit:"cover"}}/> : String(lastPlayer?.name || "—").slice(0,1).toUpperCase()}
          </div>
          <div style={{minWidth:0}}>
            <div style={{color:"#7f8998",fontSize:6.7,fontWeight:950,letterSpacing:.5}}>DERNIÈRE VOLÉE</div>
            <div style={{color:lastPlayer?.tone || "#dce5f1",fontSize:8.3,fontWeight:1050,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{lastPlayer?.name || "Aucune volée"}</div>
          </div>
        </div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:4}}>
          {Array.from({length:3},(_,i)=>lastDarts[i]).map((d:any,i:number)=>{const tone=dartTone(d);return <div key={i} style={{minHeight:25,borderRadius:8,display:"grid",placeItems:"center",border:`1px solid ${d?tone+"88":"rgba(255,255,255,.055)"}`,background:d?`${tone}16`:"rgba(255,255,255,.018)",color:d?tone:"#4e5662",fontSize:7.7,fontWeight:1150,boxShadow:d?`inset 0 -2px 0 ${tone}45`:"none"}}>{d?dartLabel(d):"—"}</div>})}
        </div>
      </div>
    </div>
  </section>;
}

function GreenRedSituationBanner({ state, onClick }: any) {
  const activeId = String(state?.players?.[state?.activePlayerIndex]?.id || "");
  const activeColor = String(state?.special?.greenRedColorByPlayer?.[activeId] || "GREEN");
  const tone = activeColor === "RED" ? GVR_RED : GVR_GREEN;
  const bullRule = String(state?.config?.modeOptions?.bullRule || "classic");
  const step = Math.min(10, Number(state?.special?.greenRedStepByPlayer?.[activeId] || 0));
  const path = activeColor === "RED" ? GVR_RED_PATH : GVR_GREEN_PATH;
  const target = step >= 10
    ? (bullRule === "color_lock" ? (activeColor === "GREEN" ? "BULL 25" : "BULL 50") : "BULL")
    : `D/T ${path[step]}`;
  const greenIds = (state?.players || []).filter((p:any)=>String(state?.special?.greenRedColorByPlayer?.[String(p.id)] || "GREEN") === "GREEN").map((p:any)=>String(p.id));
  const redIds = (state?.players || []).filter((p:any)=>String(state?.special?.greenRedColorByPlayer?.[String(p.id)] || "GREEN") === "RED").map((p:any)=>String(p.id));
  const greenScore = greenIds.reduce((sum:number,id:string)=>sum + Number(state?.scores?.[id] || 0), 0);
  const redScore = redIds.reduce((sum:number,id:string)=>sum + Number(state?.scores?.[id] || 0), 0);
  return <button
    type="button"
    data-green-red-situation-banner="1"
    onClick={onClick}
    style={{
      minHeight:36,
      width:"100%",
      borderRadius:12,
      border:`1px solid ${tone}4d`,
      background:`linear-gradient(90deg,${tone}10,rgba(6,9,15,.97) 36%,rgba(6,9,15,.99))`,
      display:"grid",
      gridTemplateColumns:"auto minmax(0,1fr) auto auto auto",
      alignItems:"center",
      gap:7,
      padding:"5px 8px",
      color:"#fff",
      cursor:"pointer",
      minWidth:0,
      boxShadow:`inset 0 0 18px ${tone}0b`,
    }}
  >
    <span style={{width:18,height:18,borderRadius:999,display:"grid",placeItems:"center",border:`1px solid ${tone}78`,background:`${tone}18`,color:tone,fontSize:9}}>◎</span>
    <span style={{minWidth:0,textAlign:"left"}}>
      <b style={{display:"block",color:tone,fontSize:7.6,letterSpacing:.65,lineHeight:1}}>SITUATION</b>
      <span style={{display:"block",marginTop:2,color:"#fff",fontSize:9.5,fontWeight:1100,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{target}</span>
    </span>
    <span style={{color:GVR_GREEN,fontSize:8.3,fontWeight:1100,whiteSpace:"nowrap"}}>VERT {greenScore}</span>
    <span style={{color:GVR_RED,fontSize:8.3,fontWeight:1100,whiteSpace:"nowrap"}}>ROUGE {redScore}</span>
    <span aria-hidden="true" style={{color:tone,fontSize:18,lineHeight:1}}>›</span>
  </button>;
}


function Wave61VisitRecap({ recap, accent, onClose, durationMs = 3000 }: any) {
  if (!recap) return null;
  const tone = recap.tone || accent;
  const manualContinue = !!recap.isBot;
  const dartLabel = (d:any) => wave61DartLabel(d);
  const gvr = recap.greenRedResult || null;
  const three = recap.threeColorsResult || null;
  const suite = recap.laSuiteResult || null;
  const call = recap.colorCallResult || null;
  const bbb = recap.bimBamBoumResult || null;
  const sheepRace = recap.sauteMoutonsResult || null;
  const flock = recap.troupeauResult || null;
  const raclette = recap.racletteResult || null;
  const scoreMode = String(gvr?.scoreModel || "");
  const scoringLabel = bbb ? (bbb.valid ? `${bbb.superBoom ? "SUPER BOUM" : "COMBO VALIDÉ"} · +${Number(bbb.delta||0)} pts${Number(bbb.bonus||0)?` · BONUS +${Number(bbb.bonus||0)}`:""}` : `COMBO CASSÉ${Number(bbb.delta||0)<0?` · ${Number(bbb.delta||0)} pts`:" · 0"}`) : sheepRace ? `BOND +${Number(sheepRace.distance||0)} · CASE ${Number(sheepRace.from||0)} → ${Number(sheepRace.to||0)} / ${Number(sheepRace.trackLength||0)}` : flock ? (flock.repelled ? `VAGUE REPOUSSÉE · DÉFENSE ${Number(flock.defense||0)} / ${Number(flock.pressure||0)}` : `MEUTE ENTRÉE · ${Number(flock.lost||0)} MOUTON${Number(flock.lost||0)>1?"S":""} PERDU${Number(flock.lost||0)>1?"S":""}`) : raclette ? (Number(raclette.served||0)>0 ? `🫕 ${Number(raclette.served||0)} RACLETTE${Number(raclette.served||0)>1?"S":""} SERVIE${Number(raclette.served||0)>1?"S":""}${Number(raclette.varietyAwarded||0)?` · PLATEAU +${Number(raclette.varietyAwarded||0)}`:""}` : `ASSIETTE EN PRÉPARATION · 🧀 ${Number(raclette.stock?.cheese||0)} · 🥔 ${Number(raclette.stock?.potato||0)} · 🥓 ${Number(raclette.stock?.charcuterie||0)}`) : three ? (three.valid ? `3 COULEURS VALIDÉES · ${Number(three.baseScore||0)} pts${Number(three.bonus||0)?` + bonus ${Number(three.bonus||0)}`:""}` : `VOLÉE INCOMPLÈTE${Number(three.penalty||0)?` · -${Number(three.penalty||0)}`:" · 0"}`) : suite ? (suite.valid ? `SUITE VALIDÉE · ${(suite.numbers||[]).join(" - ")} · +${Number(suite.delta||0)}` : `PAS DE SUITE · ${(suite.numbers||[]).join(" - ")} · 0`) : call ? `COULEUR ${call.target} · ${Number(call.hits||0)}/3 · +${Number(call.delta||0)}` : scoreMode === "hit_count" ? "1 touche valide = 1 pt" : scoreMode === "board_value" ? "Valeur réelle cible" : "";
  const resultByIndex = Array.isArray(gvr?.dartResults) ? gvr.dartResults : bbb ? (recap.darts||[]).map((_:any,i:number)=>({result:bbb.valid?"valid":"penalty",phase:["BIM","BAM","BOUM"][i],points:Number(bbb.scores?.[i]||0)})) : three ? (three.colors||[]).map((color:any)=>({result:color?"valid":"penalty",points:0,color})) : suite ? (recap.darts||[]).map((_:any)=>({result:suite.valid?"valid":"penalty"})) : call ? (recap.darts||[]).map((d:any)=>({result:threeColorFromUiDart({v:d?.number??(d?.bed==="OB"||d?.bed==="IB"?25:0),mult:d?.bed==="T"?3:d?.bed==="D"||d?.bed==="IB"?2:1})===call.target?"valid":"penalty",color:threeColorFromUiDart({v:d?.number??(d?.bed==="OB"||d?.bed==="IB"?25:0),mult:d?.bed==="T"?3:d?.bed==="D"||d?.bed==="IB"?2:1})})) : raclette ? (recap.darts||[]).map((d:any)=>{ if(!d||d?.bed==="MISS") return {result:"penalty",racletteLabel:"❄️ MISS · ÇA REFROIDIT"}; if(d?.bed==="OB"||d?.bed==="IB") return {result:"valid",racletteLabel:`🔥 ${d?.bed==="IB"?"DBULL":"BULL"} · +${d?.bed==="IB"?2:1} PARTOUT`}; const n=Number(d?.number||0), portion=d?.bed==="T"?3:d?.bed==="D"?2:1, family=n%3===1?"🧀 FROMAGE":n%3===2?"🥔 PDT":"🥓 CHARCUT."; return {result:"valid",racletteLabel:`${family} · +${portion}`}; }) : [];
  const resultTone = (item:any) => three && item?.color ? (THREE_COLORS_TONES[String(item.color) as keyof typeof THREE_COLORS_TONES] || tone) : item?.result === "valid" ? tone : item?.result === "transfer" ? "#58d8ff" : item?.result === "penalty" ? "#ff6574" : item?.result === "duplicate" ? "#f5b522" : "#8c95a6";
  const resultText = (item:any) => {
    if (!item) return "—";
    if (item.racletteLabel) return String(item.racletteLabel);
    if (item.result === "valid") return item.phase ? `${item.phase} · ${Number(item.points||0)} pts` : item.color ? String(item.color) : `VALIDE · +${Number(item.points || 0)}`;
    if (item.result === "penalty") return Number(item.penalty || 0) > 0 ? `PÉNALITÉ · -${Number(item.penalty || 0)}` : "HORS CONTRAT · 0";
    if (item.result === "transfer") return Number(item.transfer || 0) > 0 ? `OFFERT · +${Number(item.transfer || 0)} ADV.` : "HORS CONTRAT · 0";
    if (item.result === "duplicate") return "DÉJÀ COMPTÉ · 0";
    return "0";
  };
  const scoreDelta = Number(recap.scoreAfter || 0) - Number(recap.scoreBefore || 0);
  const overlay = <div role="status" aria-live="polite" aria-label="Résumé de la volée" style={{position:"fixed",inset:0,zIndex:2147483000,display:"grid",placeItems:"center",padding:"16px",background:"rgba(0,0,0,.46)",backdropFilter:"blur(5px)",pointerEvents:"auto"}}>
    <div style={{width:"min(470px,calc(100vw - 24px))",maxWidth:"100%",minWidth:0,borderRadius:18,border:`1px solid ${tone}88`,background:"linear-gradient(180deg,rgba(18,22,33,.995),rgba(7,10,16,.995))",boxShadow:`0 24px 60px rgba(0,0,0,.72),0 0 28px ${tone}2e`,padding:12,display:"grid",gap:9,boxSizing:"border-box",overflow:"hidden",position:"relative"}}>{!manualContinue ? <button type="button" aria-label="Fermer le récapitulatif" onClick={onClose} style={{position:"absolute",top:8,right:8,zIndex:3,width:32,height:32,borderRadius:11,border:"1px solid rgba(255,255,255,.13)",background:"rgba(9,12,18,.86)",color:"#fff",display:"grid",placeItems:"center",cursor:"pointer",boxShadow:"0 6px 18px rgba(0,0,0,.32)"}}><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button> : null}
      <div style={{display:"grid",gridTemplateColumns:"40px minmax(0,1fr) minmax(56px,auto)",gap:9,alignItems:"center",minWidth:0,paddingRight:38}}>
        <div style={{width:40,height:40,borderRadius:999,overflow:"hidden",display:"grid",placeItems:"center",border:`1.5px solid ${tone}`,background:`${tone}14`,color:tone,fontWeight:1100}}>{recap.avatar?<img src={recap.avatar} alt="" style={{width:"100%",height:"100%",objectFit:"cover"}}/>:String(recap.playerName||"?").slice(0,1).toUpperCase()}</div>
        <div style={{minWidth:0}}><div style={{color:tone,fontSize:8,fontWeight:1100,letterSpacing:.7}}>{recap.isBot?"BOT IA · RÉCAP VOLÉE":"RÉCAP VOLÉE"}</div><div style={{color:"#fff",fontSize:14,fontWeight:1150,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{recap.playerName}</div><div style={{color:"#aeb5c8",fontSize:8.3,marginTop:2,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>Objectif · {recap.targetLabel || "—"}</div></div>
        <div style={{textAlign:"right"}}><div style={{color:"#aeb5c8",fontSize:6.7,fontWeight:950}}>BILAN</div><div style={{color:scoreDelta>0?tone:scoreDelta<0?"#ff6574":"#fff",fontSize:20,fontWeight:1200,lineHeight:1}}>{scoreDelta>0?"+":""}{scoreDelta}</div></div>
      </div>

      {scoringLabel ? <div style={{borderRadius:9,padding:"6px 8px",background:`${tone}10`,border:`1px solid ${tone}35`,color:tone,fontSize:8.2,fontWeight:1000,textAlign:"center"}}>{scoringLabel}</div> : null}

      <div style={{display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:6}}>
        {Array.from({length:3},(_,i)=>recap.darts?.[i]).map((d:any,i:number)=>{const detail=resultByIndex[i];const dt=resultTone(detail);return <div key={i} style={{minWidth:0,borderRadius:12,border:`1px solid ${dt}88`,background:`linear-gradient(180deg,${dt}18,rgba(7,10,16,.98))`,padding:"8px 5px",display:"grid",gap:4,placeItems:"center",boxShadow:`inset 0 -2px 0 ${dt}44`}}><div style={{color:dt,fontSize:13,fontWeight:1200}}>{d?dartLabel(d):"—"}</div><div style={{color:dt,fontSize:6.5,fontWeight:1000,textAlign:"center",lineHeight:1.15}}>{resultText(detail)}</div></div>})}
      </div>

      <div style={{display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:5}}>
        <div style={{borderRadius:9,padding:"6px 4px",textAlign:"center",background:"rgba(255,255,255,.028)",border:"1px solid rgba(255,255,255,.06)"}}><div style={{color:"#8f98aa",fontSize:6.4,fontWeight:950}}>{bbb?"COMBO":sheepRace?"DISTANCE":flock?"DÉFENSE":raclette?"RACLETTES":"TOUCHES VALIDES"}</div><div style={{color:tone,fontSize:11,fontWeight:1150,marginTop:2}}>{bbb?(bbb.valid?"OK":"KO"):sheepRace?`+${Number(sheepRace.distance||0)}`:flock?Number(flock.defense||0):raclette?`+${Number(raclette.served||0)}`:`${Number(recap.hits || 0)}/3`}</div></div>
        <div style={{borderRadius:9,padding:"6px 4px",textAlign:"center",background:"rgba(255,255,255,.028)",border:"1px solid rgba(255,255,255,.06)"}}><div style={{color:"#8f98aa",fontSize:6.4,fontWeight:950}}>{bbb?"SÉRIE":sheepRace?"MEILLEUR BOND":flock?"MOUTONS RESTANTS":raclette?"STOCK 🧀/🥔/🥓":gvr?.penaltyModel==="transfer"?"OFFERT À L'ADV.":"PÉNALITÉ"}</div><div style={{color:flock&&Number(flock.sheepLeft||0)<=2?"#ff6574":"#fff",fontSize:11,fontWeight:1150,marginTop:2}}>{bbb?Number(bbb.streak||0):sheepRace?Number(sheepRace.bestJump||0):flock?`${Number(flock.sheepLeft||0)}/${Number(flock.maxFlock||0)}`:raclette?`${Number(raclette.stock?.cheese||0)}/${Number(raclette.stock?.potato||0)}/${Number(raclette.stock?.charcuterie||0)}`:gvr?.penaltyModel==="transfer"?`+${Number(recap.transferGivenDelta||0)}`:(recap.penaltyDelta?`-${recap.penaltyDelta}`:"0")}</div></div>
        <div style={{borderRadius:9,padding:"6px 4px",textAlign:"center",background:"rgba(255,255,255,.028)",border:"1px solid rgba(255,255,255,.06)"}}><div style={{color:"#8f98aa",fontSize:6.4,fontWeight:950}}>{bbb?"BONUS":sheepRace?"POSITION":flock?"PRESSION":raclette?"BONUS":(three||suite||call) ? "SCORE" : "ÉTAPE"}</div><div style={{color:"#fff",fontSize:11,fontWeight:1150,marginTop:2}}>{bbb?`+${Number(bbb.bonus||0)}`:sheepRace?`${Number(sheepRace.to||0)}/${Number(sheepRace.trackLength||0)}`:flock?Number(flock.pressure||0):raclette?`+${Number(raclette.varietyAwarded||0)+Number(raclette.bullBonus||0)}`:(three||suite||call) ? `${recap.scoreBefore} → ${recap.scoreAfter}` : `${recap.progressBefore} → ${recap.progressAfter}`}</div></div>
      </div>

      <div style={{color:"#aeb5c8",fontSize:7.5,lineHeight:1.35,textAlign:"center"}}>{gvr?.contractRule==="official_unique"?"Règle officielle · 1 Double et 1 Triple maximum comptés dans la volée":gvr?.contractRule==="unlimited"?"Variante libre · jusqu’à 3 D/T valides dans la volée":""}</div>
      {manualContinue ? <button type="button" data-wave61-bot-recap-continue="1" onClick={onClose} style={{minHeight:38,borderRadius:11,border:`1px solid ${tone}88`,background:`linear-gradient(180deg,${tone}28,${tone}12)`,color:"#fff",fontSize:9.5,fontWeight:1150,letterSpacing:.7,cursor:"pointer",boxShadow:`inset 0 0 18px ${tone}12`}}>CONTINUER</button> : <div style={{display:"grid",gap:4}}><div style={{height:4,borderRadius:999,overflow:"hidden",background:"rgba(255,255,255,.08)"}}><div style={{width:"100%",height:"100%",borderRadius:999,background:`linear-gradient(90deg,${tone},${tone}88)`,transformOrigin:"left center",animation:`wave61VisitRecapCountdown ${durationMs}ms linear forwards`}}/></div><div style={{color:"#8f98aa",fontSize:7.1,fontWeight:850,textAlign:"center"}}>Analyse automatique · {Math.round(durationMs/1000)} secondes</div></div>}
    </div>
  </div>;
  return typeof document !== "undefined" ? createPortal(overlay, document.body) : overlay;
}

function Wave61SeriesIntermission({ data, state, profiles, accent, onContinue, onUndo }: any) {
  if (!data) return null;
  const byId = new Map((profiles || []).map((p:any)=>[String(p.id),p]));
  const winnerId = String(data.winnerId || "");
  const winnerProfile:any = byId.get(winnerId) || state?.players?.find((p:any)=>String(p.id)===winnerId) || null;
  const winnerName = data.winnerTeamId ? `TEAM ${String(data.winnerTeamId)}` : (winnerProfile?.name || data.winnerName || "Manche gagnée");
  const wins = data.wins && typeof data.wins === "object" ? data.wins : {};
  const teamMode = !!data.teamMode;
  const entries = teamMode
    ? Array.from(new Set((state?.players || []).map((p:any)=>String(state?.config?.teamByPlayer?.[p.id] || "")).filter(Boolean))).map((teamId:any)=>({ key:`team:${teamId}`, label:`TEAM ${teamId}`, value:Number(wins?.[`team:${teamId}`]||0) }))
    : (state?.players || []).map((p:any)=>({ key:String(p.id), label:String(p.name||"Joueur"), value:Number(wins?.[String(p.id)]||0) }));
  const overlay=<div data-wave61-series-intermission="1" role="dialog" aria-modal="true" aria-label="Fin de manche" style={{position:"fixed",inset:0,zIndex:2147483100,display:"grid",placeItems:"center",padding:16,background:"rgba(0,0,0,.58)",backdropFilter:"blur(7px)",pointerEvents:"auto"}}>
    <div style={{width:"min(500px,calc(100vw - 24px))",borderRadius:20,border:`1px solid ${accent}88`,background:`radial-gradient(circle at 50% 0%,${accent}20,transparent 42%),linear-gradient(180deg,rgba(18,22,33,.998),rgba(7,10,16,.998))`,boxShadow:`0 28px 70px rgba(0,0,0,.76),0 0 34px ${accent}28`,padding:14,display:"grid",gap:11}}>
      <div style={{textAlign:"center"}}><div style={{color:accent,fontSize:8.5,fontWeight:1150,letterSpacing:1.1}}>{String(data.seriesLabel||"SÉRIE")} · MANCHE {Number(data.completedGameIndex||1)}</div><div style={{marginTop:4,color:"#fff",fontSize:24,fontWeight:1250,lineHeight:1.05}}>🏁 MANCHE GAGNÉE</div><div style={{marginTop:5,color:accent,fontSize:14,fontWeight:1150}}>{winnerName}</div></div>
      <div style={{display:"grid",gridTemplateColumns:`repeat(${Math.max(1,Math.min(4,entries.length))},minmax(0,1fr))`,gap:6}}>{entries.map((entry:any)=><div key={entry.key} style={{borderRadius:11,padding:"8px 6px",textAlign:"center",border:`1px solid ${entry.key===(data.winnerKey||"")?accent+"88":"rgba(255,255,255,.08)"}`,background:entry.key===(data.winnerKey||"")?`${accent}13`:"rgba(255,255,255,.025)"}}><b style={{display:"block",color:entry.key===(data.winnerKey||"")?accent:"#fff",fontSize:16}}>{entry.value}</b><span style={{display:"block",marginTop:2,color:"#9ba5b8",fontSize:7.1,fontWeight:950,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{entry.label}</span></div>)}</div>
      <div style={{borderRadius:11,padding:"8px 10px",border:"1px solid rgba(255,255,255,.07)",background:"rgba(255,255,255,.025)",textAlign:"center",color:"#b8c0cf",fontSize:8.6,lineHeight:1.45}}>La manche suivante est prête mais reste en pause. Les scores de série et les statistiques cumulées sont déjà sauvegardés.</div>
      <button type="button" data-wave61-series-continue="1" onClick={onContinue} style={{minHeight:44,borderRadius:12,border:`1px solid ${accent}88`,background:`linear-gradient(180deg,${accent}32,${accent}16)`,color:"#fff",fontSize:10,fontWeight:1200,letterSpacing:.8,cursor:"pointer"}}>CONTINUER · MANCHE {Number(data.nextGameIndex||2)}</button>
      {onUndo ? <button type="button" data-wave61-series-undo="1" onClick={onUndo} style={{minHeight:34,borderRadius:10,border:"1px solid rgba(255,255,255,.11)",background:"rgba(255,255,255,.035)",color:"#c8cfdd",fontSize:8.6,fontWeight:1000,cursor:"pointer"}}>↶ ANNULER LA VOLÉE GAGNANTE</button> : null}
    </div>
  </div>;
  return typeof document !== "undefined" ? createPortal(overlay,document.body) : overlay;
}

function BlackWhitePanel({ state, currentThrow }: any) {
  const p=state?.players?.[state?.activePlayerIndex]; const id=String(p?.id||""); const color=String(state?.special?.blackWhiteColorByPlayer?.[id]||"BLACK"); const tone=color==="WHITE"?BW_WHITE:BW_BLACK; const path=color==="WHITE"?BW_WHITE_PATH:BW_BLACK_PATH;
  const dtRule=String(state?.config?.modeOptions?.dtRule||"penalty");
  const bullRule=String(state?.config?.modeOptions?.bullRule||"neutral");
  const live=(currentThrow||[]).map((d:any)=>{const v=Number(d?.v||0),m=Number(d?.mult||1);if(v===0)return {label:"MISS",ok:false};if(v===25)return {label:m===2?"BULL 50":"BULL 25",ok:bullRule==="bonus"};const own=path.includes(v as any);const ok=own&&(m===1||dtRule==="score");return {label:`${m===3?"T":m===2?"D":"S"}${v}`,ok};});
  const valid=live.filter((x:any)=>x.ok).length;
  return <section data-black-white-situation="1" style={{...panelStyle(tone+"55"),padding:"8px 9px",background:`linear-gradient(145deg,${tone}0d,rgba(5,8,14,.98))`}}><div style={{display:"flex",justifyContent:"space-between",gap:8}}><b style={{color:tone,fontSize:8.8}}>PISTE {color === "WHITE" ? "BLANCHE" : "NOIRE"}</b><span style={{color:SOFT,fontSize:7.5}}>SECTEURS AUTORISÉS</span></div><div style={{display:"grid",gridTemplateColumns:"repeat(10,minmax(0,1fr))",gap:3,marginTop:5}}>{path.map((n:number)=><div key={n} style={{minHeight:31,borderRadius:7,display:"grid",placeItems:"center",background:`${tone}12`,border:`1px solid ${tone}55`,color:"#fff",fontSize:8.4,fontWeight:1100}}>{n}</div>)}</div><div data-black-white-live-preview="1" style={{display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr)) auto",gap:4,alignItems:"center",marginTop:6}}>{Array.from({length:3},(_,i)=>live[i]).map((x:any,i)=><div key={i} style={{borderRadius:8,padding:"5px 4px",textAlign:"center",border:`1px solid ${x?(x.ok?"#72e39a66":"#ff6b7966"):"rgba(255,255,255,.08)"}`,background:x?(x.ok?"rgba(70,200,110,.08)":"rgba(255,90,110,.08)"):"rgba(255,255,255,.025)",color:x?(x.ok?"#7cf0ad":"#ff8b98"):SOFT,fontSize:7.2,fontWeight:1000}}>{x?`${x.ok?"✓":"×"} ${x.label}`:"—"}</div>)}<b style={{color:valid?"#7cf0ad":SOFT,fontSize:8.2,whiteSpace:"nowrap"}}>{valid}/3 VALIDES</b></div></section>;
}
function BlackWhiteSituationPanel({ state, profiles, stretch=false }: any) {
  const byId=new Map((profiles||[]).map((p:any)=>[String(p.id),p]));
  const rows=(state?.players||[]).map((p:any)=>{const id=String(p.id);const color=String(state?.special?.blackWhiteColorByPlayer?.[id]||"BLACK");const tone=color==="WHITE"?BW_WHITE:BW_BLACK;return {...p,id,color,tone,score:Number(state?.scores?.[id]||0),profile:byId.get(id)||p,valid:Number(state?.special?.blackWhiteValidHitsByPlayer?.[id]||0),pen:Number(state?.special?.blackWhitePenaltyPointsByPlayer?.[id]||0)}});
  const side=(label:string,items:any[],tone:string)=><div style={{borderRadius:14,border:`1px solid ${tone}42`,background:`linear-gradient(145deg,${tone}10,rgba(7,10,16,.97))`,padding:"8px 9px",minWidth:0}}><div style={{display:"flex",justifyContent:"space-between",gap:6}}><b style={{color:tone,fontSize:8.5}}>{label}</b><strong style={{color:"#fff",fontSize:14}}>{items.reduce((a:any,r:any)=>a+r.score,0)}</strong></div><div style={{display:"grid",gap:4,marginTop:5}}>{items.map((r:any)=><div key={r.id} style={{display:"grid",gridTemplateColumns:"minmax(0,1fr) auto",gap:6,fontSize:8}}><span style={{color:"#e9edf7",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{r.name} · {r.valid} valides</span><b style={{color:tone}}>{r.score}</b></div>)}</div></div>;
  return <section data-black-white-situation-panel="1" style={{...panelStyle("rgba(255,255,255,.08)"),padding:8,display:"grid",gridTemplateColumns:"1fr 1fr",gap:6,height:stretch?"100%":undefined,minHeight:0}}>{side("PISTE NOIRE",rows.filter((r:any)=>r.color==="BLACK"),BW_BLACK)}{side("PISTE BLANCHE",rows.filter((r:any)=>r.color==="WHITE"),BW_WHITE)}</section>;
}
function BlackWhiteDuelScoreboard({ state, profiles }: any) {
  const series=greenRedSeriesSpec(state); if(!series.enabled||!state||state.players?.length!==2)return null; const byId=new Map((profiles||[]).map((p:any)=>[String(p.id),p])); const [l,r]=state.players; const wins=state?.special?.blackWhiteMatchWins||{};
  const side=(p:any,align:string)=>{const id=String(p?.id||"");const prof:any=byId.get(id)||p;const tone=blackWhiteToneFor(state,id);const av=prof?.avatarDataUrl||prof?.avatarUrl||prof?.avatar||null;return <div style={{display:"flex",alignItems:"center",justifyContent:align==="left"?"flex-start":"flex-end",gap:6,minWidth:0}}>{align==="left"?<div style={{width:24,height:24,borderRadius:999,overflow:"hidden",border:`1.5px solid ${tone}`}}>{av?<img src={av} alt="" style={{width:"100%",height:"100%",objectFit:"cover"}}/>:null}</div>:null}<b style={{color:tone,fontSize:8.5,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{p?.name||"—"}</b>{align==="right"?<div style={{width:24,height:24,borderRadius:999,overflow:"hidden",border:`1.5px solid ${tone}`}}>{av?<img src={av} alt="" style={{width:"100%",height:"100%",objectFit:"cover"}}/>:null}</div>:null}</div>};
  return <div data-black-white-series-scoreboard="1" style={{height:34,flex:"0 0 34px",margin:"10px 8px 4px",padding:"3px 8px",borderRadius:11,border:"1px solid rgba(255,255,255,.09)",background:"linear-gradient(180deg,rgba(13,17,25,.98),rgba(5,8,14,.99))",display:"grid",gridTemplateColumns:"minmax(0,1fr) auto minmax(0,1fr)",gap:8,alignItems:"center"}}>{side(l,"left")}<div style={{display:"flex",gap:5,alignItems:"baseline"}}><strong>{Number(wins?.[String(l?.id)]||0)}</strong><span style={{color:"#7f8999",fontSize:7.2}}>{series.label}</span><strong>{Number(wins?.[String(r?.id)]||0)}</strong></div>{side(r,"right")}</div>;
}
function BlackWhiteInput({ state, activePlayer, currentThrow, setCurrentThrow, multiplier, setMultiplier, onValidate }: any) {
  const id=String(activePlayer?.id||""); const color=String(state?.special?.blackWhiteColorByPlayer?.[id]||"BLACK"); const tone=color==="WHITE"?BW_WHITE:BW_BLACK; const path=color==="WHITE"?BW_WHITE_PATH:BW_BLACK_PATH; const full=currentThrow.length>=3;
  React.useEffect(()=>setMultiplier(1),[id,color]); const push=(v:number,m:number)=>{if(full)return;setCurrentThrow((x:UIDart[])=>x.length>=3?x:[...x,{v,mult:m}]);setMultiplier(1)}; const cancel=()=>{if(multiplier!==1){setMultiplier(1);return;}setCurrentThrow((x:UIDart[])=>x.slice(0,-1));}; const lab=(d:any)=>!d?"—":Number(d.v)===0?"MISS":Number(d.v)===25?(Number(d.mult)===2?"BULL 50":"BULL 25"):`${Number(d.mult)===3?"T":Number(d.mult)===2?"D":"S"}${d.v}`;
  const btn=(c:string,a=false,solid=false):React.CSSProperties=>({minHeight:34,borderRadius:11,border:`1px solid ${a?c:"rgba(255,255,255,.12)"}`,background:solid?`linear-gradient(180deg,${c},${c}cc)`:a?`${c}28`:"linear-gradient(180deg,rgba(18,23,33,.98),rgba(7,10,16,.99))",color:solid?"#111":"#fff",fontWeight:1100,fontSize:9.5});
  return <div data-black-white-keypad="1" style={{...panelStyle(tone+"55"),height:"100%",padding:6,display:"flex",flexDirection:"column",gap:4,overflow:"hidden"}}><div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:4}}>{Array.from({length:3},(_,i)=>currentThrow[i]).map((d:any,i)=><div key={i} style={{minHeight:24,borderRadius:9,border:`1px solid ${d?tone+"88":"rgba(255,255,255,.08)"}`,display:"grid",placeItems:"center",color:d?"#fff":"#59616e",fontSize:8.8,fontWeight:1150}}>{lab(d)}</div>)}</div><div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:4}}><button onClick={()=>setMultiplier(multiplier===2?1:2)} style={btn("#4ebfe7",multiplier===2)}>DOUBLE</button><button onClick={()=>setMultiplier(multiplier===3?1:3)} style={btn("#d85ed3",multiplier===3)}>TRIPLE</button><button onClick={()=>push(0,1)} style={btn("#ff5c69")}>MISS</button><button onClick={cancel} style={btn("#f5b522",false,true)}>ANNULER</button></div><div style={{display:"grid",gridTemplateColumns:"repeat(5,1fr)",gap:4,flex:"1 1 auto",minHeight:0}}>{path.map((n:number)=><button key={n} onClick={()=>push(n,multiplier)} style={{...btn(tone),minHeight:34}}>{n}</button>)}</div><div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:4}}><button onClick={()=>push(25,1)} style={btn("#3fd88a")}>BULL 25</button><button onClick={()=>push(25,2)} style={btn("#ff4655")}>BULL 50</button></div><button onClick={onValidate} disabled={!currentThrow.length} style={{...btn(tone,true),minHeight:36,opacity:currentThrow.length?1:.45}}>VALIDER LA VOLÉE</button></div>;
}


function liveDartValue(d:any){
  const v=Number(d?.v||0), m=Number(d?.mult||1);
  return Math.max(0,v*m);
}
function liveDartLabel(d:any){
  if(!d || Number(d?.v||0)===0) return "MISS";
  const v=Number(d.v||0),m=Number(d.mult||1);
  if(v===25) return m===2?"DBULL 50":"BULL 25";
  return `${m===3?"T":m===2?"D":"S"}${v}`;
}
function BimBamBoumPanel({ state, currentThrow, accent }:any){
  const p=state?.players?.[state?.activePlayerIndex]; const id=String(p?.id||"");
  const streak=Number(state?.special?.bimBamBoumStreakByPlayer?.[id]||0); const best=Number(state?.special?.bimBamBoumBestStreakByPlayer?.[id]||0); const combos=Number(state?.special?.bimBamBoumCombosByPlayer?.[id]||0);
  const tones=["#55b9ff","#ffd24b","#ff5a4f"]; const labels=["BIM","BAM","BOUM"];
  const liveScore=(currentThrow||[]).reduce((s:number,d:any)=>s+liveDartValue(d),0);
  const ready=(currentThrow?.length||0)===3;
  return <section data-bim-bam-boum-situation="1" style={{...panelStyle(accent+"55"),padding:"8px 9px",background:"linear-gradient(145deg,rgba(28,70,145,.16),rgba(65,9,9,.14),rgba(5,8,14,.98))"}}>
    <div style={{display:"flex",justifyContent:"space-between",gap:8,alignItems:"center"}}><b style={{color:accent,fontSize:8.8}}>SITUATION · BIM BAM BOUM</b><span style={{color:SOFT,fontSize:7.5}}>COMBOS {combos} · SÉRIE {streak} · BEST {best}</span></div>
    <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:5,marginTop:6}}>{labels.map((lab,i)=>{const dart=currentThrow?.[i],done=!!dart;return <div key={lab} style={{minHeight:48,borderRadius:10,border:`1px solid ${tones[i]}${done?"aa":"44"}`,background:`${tones[i]}${done?"20":"0b"}`,display:"grid",placeItems:"center",boxShadow:done?`0 0 16px ${tones[i]}33`:"none"}}><b style={{color:tones[i],fontSize:14}}>{lab}</b><span style={{color:done?"#fff":"#7d8795",fontSize:7.2,fontWeight:1000}}>{done?liveDartLabel(dart):"EN ATTENTE"}</span></div>})}</div>
    <div data-bim-bam-boum-live-preview="1" style={{display:"grid",gridTemplateColumns:"1fr auto",gap:8,alignItems:"center",marginTop:6,padding:"5px 7px",borderRadius:9,background:"rgba(255,255,255,.035)",border:"1px solid rgba(255,255,255,.07)"}}>
      <span style={{color:ready?"#fff":SOFT,fontSize:7.4,fontWeight:950}}>{ready?"COMBO PRÊT À VALIDER":"COMPLÈTE LES 3 TEMPS"}</span><b style={{color:ready?"#ffd24b":accent,fontSize:9.2}}>LIVE {liveScore} pts</b>
    </div>
    <div style={{marginTop:6,height:5,borderRadius:999,background:"rgba(255,255,255,.07)",overflow:"hidden"}}><div style={{height:"100%",width:`${Math.min(100,(streak/3)*100)}%`,background:"linear-gradient(90deg,#55b9ff,#ffd24b,#ff5a4f)",transition:"width .2s"}}/></div>
  </section>;
}
function SauteMoutonsPanel({ state, currentThrow, accent }:any){
  const track=Math.max(6,Number(state?.config?.modeOptions?.trackLength??state?.config?.goal??20));
  const rows=(state?.players||[]).map((p:any)=>({id:String(p.id),name:p.name,pos:Number(state?.progress?.[p.id]||0)})).sort((a:any,b:any)=>b.pos-a.pos);
  const active=state?.players?.[state?.activePlayerIndex]; const activeId=String(active?.id||"");
  const leapBonus=Math.max(0,Number(state?.config?.modeOptions?.leapfrogBonus??1));
  const bull25=Math.max(1,Number(state?.config?.modeOptions?.bull25Jump??4)), bull50=Math.max(1,Number(state?.config?.modeOptions?.bull50Jump??6));
  let projected=Number(state?.progress?.[activeId]||0), liveLeapfrogs=0;
  for(const d of (currentThrow||[])){
    const v=Number(d?.v||0),m=Number(d?.mult||1);
    let jump=v===25?(m===2?bull50:bull25):(v===0?0:(m===3?3:m===2?2:1));
    if(jump<=0) continue;
    const before=projected, intended=Math.min(track,projected+jump);
    const crossed=(state?.players||[]).filter((p:any)=>String(p.id)!==activeId).some((p:any)=>{const op=Number(state?.progress?.[p.id]||0);return op>before&&op<=intended;});
    projected=Math.min(track,intended+(crossed?leapBonus:0)); if(crossed&&leapBonus) liveLeapfrogs++;
  }
  const base=Number(state?.progress?.[activeId]||0), gain=Math.max(0,projected-base);
  return <section data-saute-moutons-situation="1" style={{...panelStyle(accent+"55"),padding:"8px 9px",background:"linear-gradient(145deg,rgba(74,160,86,.10),rgba(5,8,14,.98))"}}>
    <div style={{display:"flex",justifyContent:"space-between",gap:8}}><b style={{color:accent,fontSize:8.8}}>COURSE · SAUTE-MOUTONS</b><span style={{color:SOFT,fontSize:7.5}}>ARRIVÉE · CASE {track}</span></div>
    <div data-saute-moutons-live-preview="1" style={{display:"grid",gridTemplateColumns:"1fr auto auto",gap:7,alignItems:"center",marginTop:6,padding:"5px 7px",borderRadius:9,background:"rgba(255,255,255,.035)",border:"1px solid rgba(255,255,255,.07)"}}>
      <b style={{color:"#fff",fontSize:7.7,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{active?.name||"JOUEUR ACTIF"}</b><span style={{color:liveLeapfrogs?"#ffd24b":SOFT,fontSize:7.3,fontWeight:950}}>{liveLeapfrogs?`🐑 +${liveLeapfrogs} SAUT${liveLeapfrogs>1?"S":""}`:"PROJECTION"}</span><b style={{color:accent,fontSize:9}}>+{gain} → {projected}/{track}</b>
    </div>
    <div style={{display:"grid",gap:5,marginTop:6}}>{rows.slice(0,6).map((r:any,i:number)=><div key={r.id} style={{display:"grid",gridTemplateColumns:"18px 70px minmax(0,1fr) 34px",gap:6,alignItems:"center",opacity:r.id===activeId?1:.82}}><b style={{color:i===0?"#ffd24b":"#9aa5b6",fontSize:8}}>#{i+1}</b><span style={{color:"#fff",fontSize:8,fontWeight:1000,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{r.name}</span><div style={{height:8,borderRadius:999,background:"rgba(255,255,255,.07)",overflow:"hidden"}}><div style={{height:"100%",width:`${Math.min(100,(r.pos/track)*100)}%`,background:`linear-gradient(90deg,${accent},#ffd24b)`}}/></div><b style={{color:accent,fontSize:8,textAlign:"right"}}>{r.pos}/{track}</b></div>)}</div>
  </section>;
}
function TroupeauDangerPanel({ state, currentThrow, accent }:any){
  const p=state?.players?.[state?.activePlayerIndex]; const id=String(p?.id||""); const max=Math.max(1,Number(state?.config?.modeOptions?.flockSize??8)); const left=Number(state?.special?.flockRemainingByPlayer?.[id]??max); const diff=String(state?.config?.modeOptions?.wolfDifficulty||"normal"); const pressure=(diff==="easy"?35:diff==="hard"?75:diff==="alpha"?95:55)+Math.max(0,Math.floor(Number(state?.roundIndex||0)/2)*5);
  const patouPower=Math.max(0,Number(state?.config?.modeOptions?.patouPower??10));
  const bullCount=(currentThrow||[]).filter((d:any)=>Number(d?.v||0)===25).length;
  const defense=(currentThrow||[]).reduce((s:number,d:any)=>s+liveDartValue(d),0)+bullCount*patouPower;
  const projectedLoss=defense>=pressure?0:Math.max(1,Math.ceil((pressure-defense)/35));
  const shepherdSave=state?.config?.modeOptions?.shepherdSave!==false&&(currentThrow||[]).some((d:any)=>Number(d?.v||0)===25&&Number(d?.mult||1)===2);
  return <section data-troupeau-danger-situation="1" style={{...panelStyle("#ff654f66"),padding:"8px 9px",background:"linear-gradient(145deg,rgba(255,82,56,.12),rgba(5,8,14,.98))"}}>
    <div style={{display:"flex",justifyContent:"space-between",gap:8}}><b style={{color:"#ff7b63",fontSize:8.8}}>SITUATION · TROUPEAU EN DANGER</b><span style={{color:SOFT,fontSize:7.5}}>MEUTE {diff.toUpperCase()} · PRESSION {pressure}</span></div>
    <div data-troupeau-danger-live-preview="1" style={{display:"grid",gridTemplateColumns:"1fr auto",gap:8,alignItems:"center",marginTop:6,padding:"5px 7px",borderRadius:9,background:defense>=pressure?"rgba(70,190,105,.08)":"rgba(255,90,70,.07)",border:`1px solid ${defense>=pressure?"rgba(70,220,120,.28)":"rgba(255,100,80,.22)"}`}}>
      <span style={{color:defense>=pressure?"#7cf09b":"#ff9a88",fontSize:7.5,fontWeight:1000}}>{defense>=pressure?"🐕 VAGUE REPOUSSÉE":currentThrow?.length?`🐺 RISQUE : -${Math.max(0,projectedLoss-(shepherdSave?1:0))} MOUTON${projectedLoss>1?"S":""}`:"🐺 PRÉPARE TA DÉFENSE"}</span>
      <b style={{color:defense>=pressure?"#7cf09b":"#ffd24b",fontSize:9}}>DÉFENSE {defense}/{pressure}</b>
    </div>
    <div style={{display:"grid",gridTemplateColumns:"1.1fr .9fr",gap:6,marginTop:6}}><div style={{borderRadius:10,border:"1px solid rgba(255,255,255,.09)",padding:"7px 8px",background:"rgba(255,255,255,.025)"}}><div style={{color:"#fff",fontSize:7.2,fontWeight:1000}}>MOUTONS RESTANTS</div><div style={{display:"flex",alignItems:"baseline",gap:6,marginTop:2}}><strong style={{color:"#ffd24b",fontSize:24}}>{left}</strong><span style={{color:SOFT,fontSize:8}}>/ {max}</span></div><div style={{height:6,borderRadius:999,background:"rgba(255,255,255,.07)",overflow:"hidden"}}><div style={{height:"100%",width:`${Math.max(0,Math.min(100,left/max*100))}%`,background:"linear-gradient(90deg,#ff6655,#ffd24b,#70df8a)"}}/></div></div><div style={{borderRadius:10,border:`1px solid ${accent}44`,padding:"7px 8px",background:`${accent}0c`,display:"grid",alignContent:"center"}}><b style={{color:accent,fontSize:8}}>🐕 PATOU</b><span style={{color:"#fff",fontSize:11,fontWeight:1100,marginTop:2}}>+{patouPower} / BULL</span><span style={{color:SOFT,fontSize:7.2,marginTop:2}}>DBULL : sauvetage Berger {state?.config?.modeOptions?.shepherdSave===false?"OFF":"ON"}</span></div></div>
  </section>;
}

function RaclettePanel({ state, currentThrow, accent }:any){
  const p=state?.players?.[state?.activePlayerIndex]; const id=String(p?.id||""); const stock={cheese:0,potato:0,charcuterie:0,...(state?.special?.racletteStockByPlayer?.[id]||{})};
  const recipeCheese=Math.max(2,Number(state?.config?.modeOptions?.recipeCheese??6)); const recipePotato=Math.max(1,Number(state?.config?.modeOptions?.recipePotato??3)); const recipeCharcuterie=Math.max(1,Number(state?.config?.modeOptions?.recipeCharcuterie??3));
  const served=Number(state?.progress?.[id]||0); const goal=Math.max(1,Number(state?.config?.goal||3)); const live={cheese:0,potato:0,charcuterie:0};
  (currentThrow||[]).forEach((d:any)=>{ if(!d||d?.bed==="MISS") return; if(d?.bed==="OB"||d?.bed==="IB"){ const bonus=d?.bed==="IB"?2:1; live.cheese+=bonus; live.potato+=bonus; live.charcuterie+=bonus; return; } const portion=d?.bed==="T"?3:d?.bed==="D"?2:1; const n=Number(d?.v||d?.number||0); const fam=n%3===1?"cheese":n%3===2?"potato":"charcuterie"; live[fam]+=portion; });
  const left={cheese:Math.max(0,recipeCheese-stock.cheese),potato:Math.max(0,recipePotato-stock.potato),charcuterie:Math.max(0,recipeCharcuterie-stock.charcuterie)};
  return <section data-raclette-situation="1" style={{...panelStyle("#f4b24f55"),padding:"8px 9px",background:"linear-gradient(145deg,rgba(244,178,79,.12),rgba(5,8,14,.98))"}}><div style={{display:"flex",justifyContent:"space-between",gap:8}}><b style={{color:"#f4b24f",fontSize:8.8}}>SITUATION · UNE P'TITE RACLETTE ?</b><span style={{color:SOFT,fontSize:7.5}}>{served}/{goal} raclettes servies</span></div><div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:5,marginTop:6}}>{[["🧀 FROMAGE",stock.cheese,recipeCheese,"#ffd56a"],["🥔 PDT",stock.potato,recipePotato,"#f0d18a"],["🥓 CHARCUT.",stock.charcuterie,recipeCharcuterie,"#ff9c7a"]].map(([label,val,target,color]:any)=><div key={label} style={{borderRadius:10,border:`1px solid ${color}44`,background:`${color}12`,padding:"6px 4px",textAlign:"center"}}><b style={{display:"block",color,fontSize:12}}>{val}/{target}</b><span style={{display:"block",marginTop:2,color:SOFT,fontSize:6.5}}>{label}</span></div>)}</div><div data-raclette-live-preview="1" style={{marginTop:6,borderRadius:9,padding:"6px 7px",border:"1px solid rgba(255,255,255,.08)",background:"rgba(255,255,255,.025)"}}><div style={{display:"flex",justifyContent:"space-between",gap:8,alignItems:"center"}}><span style={{color:"#fff",fontSize:7.5,fontWeight:1000}}>MANQUE · 🧀 {left.cheese} · 🥔 {left.potato} · 🥓 {left.charcuterie}</span><span style={{color:SOFT,fontSize:7.2}}>{(currentThrow||[]).length}/3 darts</span></div><div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:4,marginTop:5}}>{[["+🧀",live.cheese],["+🥔",live.potato],["+🥓",live.charcuterie]].map(([label,val]:any)=><div key={label} style={{borderRadius:8,padding:"5px 3px",textAlign:"center",background:val?"rgba(244,178,79,.12)":"rgba(255,255,255,.02)",border:`1px solid ${val?"rgba(244,178,79,.35)":"rgba(255,255,255,.06)"}`}}><b style={{color:val?"#f4b24f":SOFT,fontSize:10}}>{val||0}</b><div style={{fontSize:6.3,color:SOFT}}>{label}</div></div>)}</div></div></section>;
}

function threeColorFromUiDart(d:any){
  if(!d)return null; const v=Number(d.v||0),m=Number(d.mult||1); if(v===0)return null; if(v===25)return m===2?"RED":"GREEN"; if(m===1)return BW_WHITE_PATH.includes(v as any)?"WHITE":"BLACK"; return BW_WHITE_PATH.includes(v as any)?"GREEN":"RED";
}
function ThreeColorsPanel({ state, currentThrow, accent }:any){
  const p=state?.players?.[state?.activePlayerIndex]; const id=String(p?.id||""); const counts={BLACK:0,WHITE:0,GREEN:0,RED:0,...(state?.special?.threeColorsColorHitsByPlayer?.[id]||{})}; const hist=(state?.special?.colorModeHistory||[]); const last=[...hist].reverse().find((x:any)=>x?.mode==="three_colors"&&String(x?.playerId||"")===id);
  const liveColors=(currentThrow||[]).map((d:any)=>threeColorFromUiDart(d)).filter(Boolean); const distinct=[...new Set(liveColors)]; const ready=(currentThrow?.length||0)===3; const liveValid=ready&&distinct.length===3;
  return <section data-three-colors-situation="1" style={{...panelStyle(accent+"55"),padding:"8px 9px",background:"linear-gradient(145deg,rgba(255,255,255,.025),rgba(5,8,14,.98))"}}><div style={{display:"flex",justifyContent:"space-between",gap:8}}><b style={{color:accent,fontSize:8.8}}>SITUATION · 3 COULEURS</b><span style={{color:SOFT,fontSize:7.5}}>{Number(state?.special?.threeColorsValidVisitsByPlayer?.[id]||0)} volées valides</span></div><div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:4,marginTop:6}}>{["BLACK","WHITE","GREEN","RED"].map(c=><div key={c} style={{borderRadius:8,padding:"5px 3px",textAlign:"center",border:`1px solid ${THREE_COLORS_TONES[c]}44`,background:`${THREE_COLORS_TONES[c]}0b`}}><b style={{color:THREE_COLORS_TONES[c],fontSize:10}}>{Number(counts[c]||0)}</b><div style={{fontSize:6,color:SOFT}}>{c}</div></div>)}</div><div data-three-colors-live-preview="1" style={{display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr)) auto",gap:4,alignItems:"center",marginTop:6}}>{Array.from({length:3},(_,i)=>liveColors[i]).map((c:any,i)=><div key={i} style={{borderRadius:8,padding:"5px 3px",textAlign:"center",border:`1px solid ${c?THREE_COLORS_TONES[c]+"66":"rgba(255,255,255,.08)"}`,background:c?`${THREE_COLORS_TONES[c]}12`:"rgba(255,255,255,.025)",color:c?THREE_COLORS_TONES[c]:SOFT,fontSize:7,fontWeight:1000}}>{c||"—"}</div>)}<b style={{color:ready?(liveValid?"#7cf0ad":"#ff8b98"):SOFT,fontSize:7.8,whiteSpace:"nowrap"}}>{ready?(liveValid?"✓ 3 COULEURS":"× DOUBLON"): `${distinct.length}/3`}</b></div>{last?<div style={{marginTop:5,textAlign:"center",fontSize:7.5,color:last.valid?"#7cf0ad":"#ff8b98",fontWeight:1000}}>DERNIÈRE VOLÉE · {last.valid?`+${last.delta}`:"0"}</div>:null}</section>;
}
function quickModeMeta(state:any, modeId:string, playerId:string, accent:string){
  const id=String(playerId||""); const score=Number(state?.scores?.[id]||0); const visits=(state?.visits||[]).filter((v:any)=>String(v?.playerId||"")===id).length; const darts=Number(state?.statsByPlayer?.[id]?.darts||0);
  if(modeId==="shove_a_penny"){
    const marks=state?.special?.shoveMarksByPlayer?.[id]||{};
    const rule=shoveRuleSet(state.config?.modeOptions?.ruleSet);
    const targets=shoveTargets(rule); const per=Math.max(2,Number(state.config?.modeOptions?.marksPerBox||3));
    const count=shoveTotalMarks(marks,rule);
    const closed=shoveClosedCases(marks,per,rule);
    const st=state?.statsByPlayer?.[id]||{};
    return {tone:accent,rank:closed,sub:`${closed}/${targets.length} cases fermées · ${count}/${targets.length*per} marques`,items:[['MARQUES',`${count}/${targets.length*per}`],['CASES FERMÉES',`${closed}/${targets.length}`],['FLÉCHETTES',darts],['VOLÉES',visits],['DOUBLES',Number(st.doubles||0)],['TRIPLES',Number(st.triples||0)]]};
  }
  if(modeId==="green_vs_red"){const color=String(state?.special?.greenRedColorByPlayer?.[id]||"GREEN");const tone=color==="RED"?GVR_RED:GVR_GREEN;const step=Number(state?.special?.greenRedStepByPlayer?.[id]||0);return {tone,rank:score,sub:`${color} · étape ${step}/11`,items:[["SCORE",score],["PROGRESSION",`${step}/11`],["PÉNALITÉS",Number(state?.special?.greenRedPenaltyByPlayer?.[id]||0)],["BONUS",Number(state?.special?.greenRedBullBonusByPlayer?.[id]||0)]]};}
  if(modeId==="black_vs_white"){const color=String(state?.special?.blackWhiteColorByPlayer?.[id]||"BLACK");const tone=color==="WHITE"?BW_WHITE:BW_BLACK;return {tone,rank:score,sub:`PISTE ${color} · ${Number(state?.special?.blackWhiteValidHitsByPlayer?.[id]||0)} valides`,items:[["SCORE",score],["VALIDES",Number(state?.special?.blackWhiteValidHitsByPlayer?.[id]||0)],["ERREURS",Number(state?.special?.blackWhiteWrongColorByPlayer?.[id]||0)],["PARFAITES",Number(state?.special?.blackWhitePerfectVisitsByPlayer?.[id]||0)]]};}
  if(modeId==="three_colors"){const ok=Number(state?.special?.threeColorsValidVisitsByPlayer?.[id]||0),ko=Number(state?.special?.threeColorsInvalidVisitsByPlayer?.[id]||0),total=ok+ko;return {tone:accent,rank:score,sub:`${ok} volée(s) validée(s) · ${total?Math.round(ok/total*100):0}%`,items:[["SCORE",score],["VOLÉES OK",ok],["RÉUSSITE",`${total?Math.round(ok/total*100):0}%`],["BEST",Number(state?.special?.threeColorsBestVisitByPlayer?.[id]||0)]]};}
  if(modeId==="la_suite"){const ok=Number(state?.special?.laSuiteValidVisitsByPlayer?.[id]||0),ko=Number(state?.special?.laSuiteInvalidVisitsByPlayer?.[id]||0),total=ok+ko;return {tone:accent,rank:score,sub:`${ok} suite(s) · série max ${Number(state?.special?.laSuiteLongestStreakByPlayer?.[id]||0)}`,items:[["SCORE",score],["SUITES OK",ok],["RÉUSSITE",`${total?Math.round(ok/total*100):0}%`],["SÉRIE MAX",Number(state?.special?.laSuiteLongestStreakByPlayer?.[id]||0)]]};}
  if(modeId==="color_call"){const hits=Number(state?.special?.colorCallHitsByPlayer?.[id]||0),cdarts=Number(state?.special?.colorCallDartsByPlayer?.[id]||0),tone=THREE_COLORS_TONES[colorCallTarget(state)]||accent;return {tone,rank:score,sub:`${hits}/${cdarts||0} touches · ${cdarts?Math.round(hits/cdarts*100):0}%`,items:[["SCORE",score],["TOUCHES",hits],["PRÉCISION",`${cdarts?Math.round(hits/cdarts*100):0}%`],["PARFAITES",Number(state?.special?.colorCallPerfectVisitsByPlayer?.[id]||0)]]};}
  if(modeId==="bim_bam_boum"){const combos=Number(state?.special?.bimBamBoumCombosByPlayer?.[id]||0),failed=Number(state?.special?.bimBamBoumFailedByPlayer?.[id]||0),total=combos+failed;return {tone:"#ff9f2f",rank:score,sub:`${combos} combo(s) · série max ${Number(state?.special?.bimBamBoumBestStreakByPlayer?.[id]||0)}`,items:[["SCORE",score],["COMBOS",combos],["RÉUSSITE",`${total?Math.round(combos/total*100):0}%`],["SUPER BOUM",Number(state?.special?.bimBamBoumSuperByPlayer?.[id]||0)]]};}
  if(modeId==="saute_moutons"){const track=Math.max(6,Number(state?.config?.modeOptions?.trackLength??state?.config?.goal??20)),pos=Number(state?.progress?.[id]||0);return {tone:"#8be86f",rank:pos,sub:`case ${pos}/${track} · ${Number(state?.special?.sauteMoutonsLeapfrogsByPlayer?.[id]||0)} saut(s)`,items:[["POSITION",`${pos}/${track}`],["CASES",Number(state?.special?.sauteMoutonsDistanceByPlayer?.[id]||0)],["SAUTS",Number(state?.special?.sauteMoutonsLeapfrogsByPlayer?.[id]||0)],["BEST BOND",Number(state?.special?.sauteMoutonsBestJumpByPlayer?.[id]||0)]]};}
  if(modeId==="troupeau_en_danger"){const max=Math.max(1,Number(state?.config?.modeOptions?.flockSize??8)),left=Number(state?.special?.flockRemainingByPlayer?.[id]??max);return {tone:"#ff7b63",rank:left,sub:`${left}/${max} moutons · ${Number(state?.special?.troupeauWavesRepelledByPlayer?.[id]||0)} vague(s)`,items:[["MOUTONS",`${left}/${max}`],["VAGUES OK",Number(state?.special?.troupeauWavesRepelledByPlayer?.[id]||0)],["SAUVÉS",Number(state?.special?.troupeauSheepSavedByPlayer?.[id]||0)],["BEST DÉFENSE",Number(state?.special?.troupeauBestDefenseByPlayer?.[id]||0)]]};}
  if(modeId==="une_ptite_raclette"){const stock={cheese:0,potato:0,charcuterie:0,...(state?.special?.racletteStockByPlayer?.[id]||{})};const served=Number(state?.progress?.[id]||0);return {tone:"#f4b24f",rank:served,sub:`${served}/${Math.max(1,Number(state?.config?.goal||3))} raclettes · bonus ${Number(state?.special?.racletteVarietyBonusByPlayer?.[id]||0)}`,items:[["RACLETTES",served],["🧀",stock.cheese],["🥔",stock.potato],["🥓",stock.charcuterie]]};}
  return {tone:accent,rank:score,sub:`${visits} volée(s) · ${darts} fléchette(s)`,items:[["SCORE",score],["FLÉCHETTES",darts],["VOLÉES",visits],["BULLS",Number(state?.statsByPlayer?.[id]?.bulls||0)]]};
}

function VariantPerformancePanel({ state, modeId, accent }:any){
  const p=state?.players?.[state?.activePlayerIndex]; const id=String(p?.id||""); const visits=(state?.visits||[]).filter((v:any)=>String(v?.playerId||"")===id).length; const darts=Number(state?.statsByPlayer?.[id]?.darts||0); const score=Number(state?.scores?.[id]||0);
  let rows:any[]=[]; let headline="SUIVI DE PERFORMANCE"; let tone=accent;
  if(modeId==="green_vs_red"){
    const color=String(state?.special?.greenRedColorByPlayer?.[id]||"GREEN"); tone=color==="RED"?GVR_RED:GVR_GREEN; const step=Math.min(10,Number(state?.special?.greenRedStepByPlayer?.[id]||0)); const pen=Number(state?.special?.greenRedPenaltyByPlayer?.[id]||0); const bonus=Number(state?.special?.greenRedBullBonusByPlayer?.[id]||0);
    rows=[["PROGRESSION",`${step}/10`],["SCORE",score],["PÉNALITÉS",pen],["BONUS",bonus]];
  } else if(modeId==="black_vs_white"){
    const color=String(state?.special?.blackWhiteColorByPlayer?.[id]||"BLACK"); tone=color==="WHITE"?BW_WHITE:BW_BLACK; rows=[["VALIDES",Number(state?.special?.blackWhiteValidHitsByPlayer?.[id]||0)],["ERREURS",Number(state?.special?.blackWhiteWrongColorByPlayer?.[id]||0)],["PÉNALITÉS",Number(state?.special?.blackWhitePenaltyPointsByPlayer?.[id]||0)],["PARFAITES",Number(state?.special?.blackWhitePerfectVisitsByPlayer?.[id]||0)]];
  } else if(modeId==="three_colors"){
    const ok=Number(state?.special?.threeColorsValidVisitsByPlayer?.[id]||0), ko=Number(state?.special?.threeColorsInvalidVisitsByPlayer?.[id]||0), total=ok+ko; rows=[["VOLÉES OK",ok],["RÉUSSITE",total?`${Math.round(ok/total*100)}%`:"0%"],["BEST",Number(state?.special?.threeColorsBestVisitByPlayer?.[id]||0)],["PÉNALITÉS",Number(state?.special?.threeColorsPenaltyByPlayer?.[id]||0)]];
  } else if(modeId==="la_suite"){
    const ok=Number(state?.special?.laSuiteValidVisitsByPlayer?.[id]||0), ko=Number(state?.special?.laSuiteInvalidVisitsByPlayer?.[id]||0), total=ok+ko; rows=[["SUITES OK",ok],["RÉUSSITE",total?`${Math.round(ok/total*100)}%`:"0%"],["SÉRIE MAX",Number(state?.special?.laSuiteLongestStreakByPlayer?.[id]||0)],["PÉNALITÉS",Number(state?.special?.laSuitePenaltyByPlayer?.[id]||0)]];
  } else if(modeId==="color_call"){
    const hits=Number(state?.special?.colorCallHitsByPlayer?.[id]||0), cdarts=Number(state?.special?.colorCallDartsByPlayer?.[id]||0); tone=THREE_COLORS_TONES[colorCallTarget(state)]||accent; rows=[["TOUCHES",hits],["PRÉCISION",cdarts?`${Math.round(hits/cdarts*100)}%`:"0%"],["PARFAITES",Number(state?.special?.colorCallPerfectVisitsByPlayer?.[id]||0)],["PÉNALITÉS",Number(state?.special?.colorCallPenaltyByPlayer?.[id]||0)]];
  } else if(modeId==="bim_bam_boum"){
    const combos=Number(state?.special?.bimBamBoumCombosByPlayer?.[id]||0), failed=Number(state?.special?.bimBamBoumFailedByPlayer?.[id]||0), total=combos+failed; tone="#ff9f2f"; rows=[["COMBOS",combos],["RÉUSSITE",total?`${Math.round(combos/total*100)}%`:"0%"],["SÉRIE MAX",Number(state?.special?.bimBamBoumBestStreakByPlayer?.[id]||0)],["SUPER BOUM",Number(state?.special?.bimBamBoumSuperByPlayer?.[id]||0)]];
  } else if(modeId==="saute_moutons"){
    const track=Math.max(6,Number(state?.config?.modeOptions?.trackLength??state?.config?.goal??20)); tone="#8be86f"; rows=[["POSITION",`${Number(state?.progress?.[id]||0)}/${track}`],["CASES GAGNÉES",Number(state?.special?.sauteMoutonsDistanceByPlayer?.[id]||0)],["SAUTS",Number(state?.special?.sauteMoutonsLeapfrogsByPlayer?.[id]||0)],["BEST BOND",Number(state?.special?.sauteMoutonsBestJumpByPlayer?.[id]||0)]];
  } else if(modeId==="troupeau_en_danger"){
    const max=Math.max(1,Number(state?.config?.modeOptions?.flockSize??8)), left=Number(state?.special?.flockRemainingByPlayer?.[id]??max); tone="#ff7b63"; rows=[["MOUTONS",`${left}/${max}`],["VAGUES OK",Number(state?.special?.troupeauWavesRepelledByPlayer?.[id]||0)],["SAUVÉS",Number(state?.special?.troupeauSheepSavedByPlayer?.[id]||0)],["BEST DÉFENSE",Number(state?.special?.troupeauBestDefenseByPlayer?.[id]||0)]];
  } else if(modeId==="une_ptite_raclette"){
    const stock={cheese:0,potato:0,charcuterie:0,...(state?.special?.racletteStockByPlayer?.[id]||{})}; tone="#f4b24f"; rows=[["RACLETTES",Number(state?.progress?.[id]||0)],["BONUS PLAT",Number(state?.special?.racletteVarietyBonusByPlayer?.[id]||0)],["BULL BONUS",Number(state?.special?.racletteBullBonusByPlayer?.[id]||0)],["PÉNALITÉS",Number(state?.special?.racletteMissPenaltyByPlayer?.[id]||0)]];
  }
  return <section data-variant-performance={modeId} style={{...panelStyle(tone+"45"),padding:"7px 8px",background:`linear-gradient(145deg,${tone}0d,rgba(5,8,14,.985))`}}><div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8}}><b style={{color:tone,fontSize:8.3,fontWeight:1100,letterSpacing:.72}}>{headline}</b><span style={{color:SOFT,fontSize:7.2}}>{visits} volée(s) · {darts} fléchette(s)</span></div><div style={{display:"grid",gridTemplateColumns:"repeat(4,minmax(0,1fr))",gap:4,marginTop:5}}>{rows.map(([label,value]:any)=><div key={label} style={{borderRadius:9,border:"1px solid rgba(255,255,255,.07)",background:"rgba(255,255,255,.028)",padding:"6px 4px",textAlign:"center",minWidth:0}}><strong style={{display:"block",color:tone,fontSize:12,fontWeight:1200,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{value}</strong><span style={{display:"block",marginTop:2,color:SOFT,fontSize:6.3,fontWeight:950,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{label}</span></div>)}</div></section>;
}
function LaSuitePanel({state,currentThrow,accent}:any){
  const p=state?.players?.[state?.activePlayerIndex]; const id=String(p?.id||""); const hist=[...(state?.special?.colorModeHistory||[])].reverse().find((x:any)=>x?.mode==="la_suite"&&String(x?.playerId||"")===id); const strict=String(state?.config?.modeOptions?.sequenceOrder||"any")==="ascending";
  const nums=(currentThrow||[]).filter((d:any)=>Number(d?.v||0)>0&&Number(d?.v||0)!==25).map((d:any)=>Number(d.v)); const sorted=[...nums].sort((a,b)=>a-b); const consecutive=sorted.length===3&&new Set(sorted).size===3&&sorted[1]===sorted[0]+1&&sorted[2]===sorted[1]+1; const orderOk=!strict||(nums.length===3&&nums[1]===nums[0]+1&&nums[2]===nums[1]+1); const ready=(currentThrow?.length||0)===3; const liveValid=ready&&consecutive&&orderOk;
  return <section data-la-suite-situation="1" style={{...panelStyle(accent+"55"),padding:"8px 9px"}}><div style={{display:"flex",justifyContent:"space-between",gap:8}}><b style={{color:accent,fontSize:8.8}}>SITUATION · LA SUITE</b><span style={{color:SOFT,fontSize:7.5}}>{strict?"ORDRE CROISSANT":"ORDRE LIBRE"}</span></div><div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:5,marginTop:6}}>{["N","N+1","N+2"].map((x,i)=><div key={x} style={{minHeight:39,borderRadius:10,border:`1px solid ${accent}${i===1?"88":"44"}`,background:`${accent}${i===1?"16":"09"}`,display:"grid",placeItems:"center",color:"#fff",fontWeight:1200,fontSize:12}}>{nums[i]??x}</div>)}</div><div data-la-suite-live-preview="1" style={{marginTop:6,borderRadius:9,padding:"5px 7px",textAlign:"center",border:`1px solid ${ready?(liveValid?"#72e39a55":"#ff6b7955"):"rgba(255,255,255,.08)"}`,background:ready?(liveValid?"rgba(70,200,110,.07)":"rgba(255,90,110,.07)"):"rgba(255,255,255,.025)",color:ready?(liveValid?"#7cf0ad":"#ff8b98"):SOFT,fontSize:7.6,fontWeight:1050}}>{ready?(liveValid?`✓ SUITE ${nums.join(" → ")} VALIDÉE`:`× ${strict&&!orderOk?"ORDRE INCORRECT":"PAS UNE SUITE"}`):`LIVE · ${nums.length}/3 NOMBRES`}</div>{hist?<div style={{marginTop:6,textAlign:"center",fontSize:8,color:hist.valid?"#7cf0ad":"#ff8b98",fontWeight:1050}}>DERNIÈRE VOLÉE · {(hist.numbers||[]).join(" - ")} · {hist.valid?`+${hist.delta}`:"0"}</div>:null}</section>;
}
function ColorCallPanel({state,currentThrow,accent}:any){
  const target=colorCallTarget(state); const tone=THREE_COLORS_TONES[target]||accent; const p=state?.players?.[state?.activePlayerIndex]; const id=String(p?.id||""); const byColor={BLACK:0,WHITE:0,GREEN:0,RED:0,...(state?.special?.colorCallHitsByColorByPlayer?.[id]||{})};
  const live=(currentThrow||[]).map((d:any)=>({color:threeColorFromUiDart(d),label:liveDartLabel(d),score:liveDartValue(d)})); const hits=live.filter((x:any)=>x.color===target).length; const livePts=live.filter((x:any)=>x.color===target).reduce((s:number,x:any)=>s+x.score,0); const ready=(currentThrow?.length||0)===3;
  return <section data-color-call-situation="1" style={{...panelStyle(tone+"55"),padding:"8px 9px",background:`linear-gradient(145deg,${tone}0d,rgba(5,8,14,.98))`}}><div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8}}><div><b style={{color:tone,fontSize:8.8}}>COULEUR APPELÉE</b><div style={{color:"#fff",fontSize:20,fontWeight:1250,marginTop:2}}>{target}</div></div><span style={{width:34,height:34,borderRadius:999,background:tone,border:"2px solid rgba(255,255,255,.26)",boxShadow:`0 0 18px ${tone}55`}}/></div><div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:4,marginTop:6}}>{["BLACK","WHITE","GREEN","RED"].map(c=><div key={c} style={{borderRadius:8,padding:"5px 3px",textAlign:"center",border:`1px solid ${THREE_COLORS_TONES[c]}44`,background:`${THREE_COLORS_TONES[c]}0b`}}><b style={{color:THREE_COLORS_TONES[c],fontSize:10}}>{Number(byColor[c]||0)}</b><div style={{fontSize:6,color:SOFT}}>{c}</div></div>)}</div><div data-color-call-live-preview="1" style={{display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr)) auto",gap:4,alignItems:"center",marginTop:6}}>{Array.from({length:3},(_,i)=>live[i]).map((x:any,i)=><div key={i} style={{borderRadius:8,padding:"5px 3px",textAlign:"center",border:`1px solid ${x?.color?THREE_COLORS_TONES[x.color]+"66":"rgba(255,255,255,.08)"}`,background:x?.color?`${THREE_COLORS_TONES[x.color]}12`:"rgba(255,255,255,.025)",color:x?.color===target?"#7cf0ad":x?.color?THREE_COLORS_TONES[x.color]:SOFT,fontSize:7,fontWeight:1000}}>{x?`${x.color===target?"✓":"×"} ${x.label}`:"—"}</div>)}<b style={{color:hits?"#7cf0ad":SOFT,fontSize:7.8,whiteSpace:"nowrap"}}>{hits}/3 · +{livePts}{ready?"":" LIVE"}</b></div></section>;
}
function SequenceInput({currentThrow,setCurrentThrow,multiplier,setMultiplier,onValidate,accent}:any){
  const full=currentThrow.length>=3; const push=(v:number,m:number)=>{if(full)return;setCurrentThrow((x:UIDart[])=>x.length>=3?x:[...x,{v,mult:m}]);setMultiplier(1)}; const cancel=()=>{if(multiplier!==1){setMultiplier(1);return;}setCurrentThrow((x:UIDart[])=>x.slice(0,-1));}; const label=(d:any)=>!d?"—":Number(d.v)===0?"MISS":`${Number(d.mult)===3?"T":Number(d.mult)===2?"D":"S"}${d.v}`; const btn=(c:string,a=false):React.CSSProperties=>({minHeight:32,borderRadius:10,border:`1px solid ${a?c:"rgba(255,255,255,.12)"}`,background:a?`${c}28`:"linear-gradient(180deg,rgba(18,23,33,.98),rgba(7,10,16,.99))",color:"#fff",fontWeight:1100,fontSize:9});
  return <div data-la-suite-keypad="1" style={{...panelStyle(accent+"55"),height:"100%",padding:6,display:"flex",flexDirection:"column",gap:4,overflow:"hidden"}}><div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:4}}>{Array.from({length:3},(_,i)=>currentThrow[i]).map((d:any,i)=><div key={i} style={{minHeight:25,borderRadius:9,border:`1px solid ${d?accent+"88":"rgba(255,255,255,.08)"}`,display:"grid",placeItems:"center",color:d?"#fff":"#59616e",fontSize:8.8,fontWeight:1150}}>{label(d)}</div>)}</div><div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:4}}><button onClick={()=>setMultiplier(multiplier===2?1:2)} style={btn("#4ebfe7",multiplier===2)}>DOUBLE</button><button onClick={()=>setMultiplier(multiplier===3?1:3)} style={btn("#d85ed3",multiplier===3)}>TRIPLE</button><button onClick={()=>push(0,1)} style={btn("#ff5c69")}>MISS</button><button onClick={cancel} style={btn("#f5b522")}>ANNULER</button></div><div style={{display:"grid",gridTemplateColumns:"repeat(5,1fr)",gap:4,flex:"1 1 auto",minHeight:0}}>{Array.from({length:20},(_,i)=>i+1).map(n=><button key={n} onClick={()=>push(n,multiplier)} style={{...btn(accent),minHeight:30}}>{n}</button>)}</div><button onClick={onValidate} disabled={!currentThrow.length} style={{...btn(accent,true),minHeight:35,opacity:currentThrow.length?1:.45}}>VALIDER LA VOLÉE</button></div>;
}
function ColorCallInput({state,currentThrow,setCurrentThrow,multiplier,setMultiplier,onValidate,accent}:any){
  const target=colorCallTarget(state); const targetTone=THREE_COLORS_TONES[target]||accent; const full=currentThrow.length>=3; const push=(v:number,m:number)=>{if(full)return;setCurrentThrow((x:UIDart[])=>x.length>=3?x:[...x,{v,mult:m}]);setMultiplier(1)}; const cancel=()=>{if(multiplier!==1){setMultiplier(1);return;}setCurrentThrow((x:UIDart[])=>x.slice(0,-1));}; const lab=(d:any)=>!d?"—":Number(d.v)===0?"MISS":Number(d.v)===25?(Number(d.mult)===2?"BULL 50":"BULL 25"):`${Number(d.mult)===3?"T":Number(d.mult)===2?"D":"S"}${d.v}`; const btn=(c:string,a=false):React.CSSProperties=>({minHeight:32,borderRadius:10,border:`1px solid ${a?c:"rgba(255,255,255,.12)"}`,background:a?`${c}28`:"linear-gradient(180deg,rgba(18,23,33,.98),rgba(7,10,16,.99))",color:"#fff",fontWeight:1100,fontSize:9});
  return <div data-color-call-keypad="1" style={{...panelStyle(targetTone+"55"),height:"100%",padding:6,display:"flex",flexDirection:"column",gap:4,overflow:"hidden"}}><div style={{borderRadius:9,padding:"5px 8px",textAlign:"center",border:`1px solid ${targetTone}55`,background:`${targetTone}12`,color:targetTone,fontSize:8,fontWeight:1100}}>COULEUR CIBLE · {target}</div><div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:4}}>{Array.from({length:3},(_,i)=>currentThrow[i]).map((d:any,i)=><div key={i} style={{minHeight:24,borderRadius:9,border:"1px solid rgba(255,255,255,.08)",display:"grid",placeItems:"center",color:d?"#fff":"#59616e",fontSize:8.8,fontWeight:1150}}>{lab(d)}</div>)}</div><div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:4}}><button onClick={()=>setMultiplier(multiplier===2?1:2)} style={btn("#4ebfe7",multiplier===2)}>DOUBLE</button><button onClick={()=>setMultiplier(multiplier===3?1:3)} style={btn("#d85ed3",multiplier===3)}>TRIPLE</button><button onClick={()=>push(0,1)} style={btn("#ff5c69")}>MISS</button><button onClick={cancel} style={btn("#f5b522")}>ANNULER</button></div><div style={{display:"grid",gridTemplateColumns:"repeat(5,1fr)",gap:4,flex:"1 1 auto",minHeight:0}}>{Array.from({length:20},(_,i)=>i+1).map(n=>{const c=multiplier===1?(BW_WHITE_PATH.includes(n as any)?"WHITE":"BLACK"):(BW_WHITE_PATH.includes(n as any)?"GREEN":"RED"); const tone=THREE_COLORS_TONES[c]; return <button key={n} onClick={()=>push(n,multiplier)} style={{...btn(tone,c===target),minHeight:30,opacity:c===target?1:.58}}>{n}</button>})}</div><div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:4}}><button onClick={()=>push(25,1)} style={{...btn(GVR_GREEN,target==="GREEN"),opacity:target==="GREEN"?1:.58}}>BULL 25</button><button onClick={()=>push(25,2)} style={{...btn(GVR_RED,target==="RED"),opacity:target==="RED"?1:.58}}>BULL 50</button></div><button onClick={onValidate} disabled={!currentThrow.length} style={{...btn(targetTone,true),minHeight:35,opacity:currentThrow.length?1:.45}}>VALIDER LA VOLÉE</button></div>;
}

function GreenVsRedInput({ state, activePlayer, currentThrow, setCurrentThrow, multiplier, setMultiplier, onValidate }: any) {
  const playerId = String(activePlayer?.id || "");
  const ownColor = String(state?.special?.greenRedColorByPlayer?.[playerId] || "GREEN") as "GREEN" | "RED";
  const step = Math.min(10, Number(state?.special?.greenRedStepByPlayer?.[playerId] || 0));
  const isBullStage = step >= 10;
  const ownPath = ownColor === "GREEN" ? GVR_GREEN_PATH : GVR_RED_PATH;
  const oppPath = ownColor === "GREEN" ? GVR_RED_PATH : GVR_GREEN_PATH;
  const ownTone = ownColor === "GREEN" ? GVR_GREEN : GVR_RED;
  const oppTone = ownColor === "GREEN" ? GVR_RED : GVR_GREEN;
  const targetNumber = !isBullStage ? Number(ownPath[step]) : null;
  const full = currentThrow.length >= 3;
  const bullRule = String(state?.config?.modeOptions?.bullRule || "classic");
  const bullAccess = String(state?.config?.modeOptions?.bullAccess || "final_only");
  const scoreModel = String(state?.config?.modeOptions?.scoreModel || "hit_count");
  const contractRule = String(state?.config?.modeOptions?.contractRule || "official_unique");
  const penaltyModel = String(state?.config?.modeOptions?.penaltyModel || "graded");
  const greenBullBonus = Number(state?.config?.modeOptions?.greenBullBonus || 0);
  const redBullBonus = Number(state?.config?.modeOptions?.redBullBonus || 0);
  const ownBullBed = ownColor === "GREEN" ? "OB" : "IB";

  React.useEffect(() => { setMultiplier(1); }, [playerId, ownColor, step]);

  const appendNumber = (n:number) => {
    if (full || isBullStage) return;
    const mult = multiplier === 2 || multiplier === 3 ? multiplier : 1;
    setCurrentThrow((prev:UIDart[]) => prev.length >= 3 ? prev : [...prev, { v:n, mult }]);
    setMultiplier(1);
  };
  const appendMiss = () => {
    if (full) return;
    setCurrentThrow((prev:UIDart[]) => prev.length >= 3 ? prev : [...prev, { v:0, mult:1 }]);
    setMultiplier(1);
  };
  const appendBull = (inner:boolean) => {
    if (full) return;
    setCurrentThrow((prev:UIDart[]) => prev.length >= 3 ? prev : [...prev, { v:25, mult:inner ? 2 : 1 }]);
    setMultiplier(1);
  };
  const cancelLast = () => {
    if (multiplier !== 1) { setMultiplier(1); return; }
    setCurrentThrow((prev:UIDart[]) => prev.slice(0,-1));
  };
  const dartLabel = (d:any) => {
    if (!d) return "—";
    if (Number(d.v) === 0) return "MISS";
    if (Number(d.v) === 25) return Number(d.mult) === 2 ? "BULL 50" : "BULL 25";
    return `${Number(d.mult) === 3 ? "T" : Number(d.mult) === 2 ? "D" : "S"}${d.v}`;
  };
  const dartTone = (d:any) => {
    if (!d) return "#4d5665";
    if (Number(d.v) === 0) return "#ff5c69";
    if (Number(d.v) === 25) return Number(d.mult) === 2 ? "#ff4655" : "#3fd88a";
    if (Number(d.mult) === 3) return "#d85ed3";
    if (Number(d.mult) === 2) return "#4ebfe7";
    const n = Number(d.v || 0);
    return ownPath.includes(n) ? ownTone : oppPath.includes(n) ? oppTone : "#c9ced8";
  };
  const visitSlotStyle = (d:any):React.CSSProperties => {
    const tone = dartTone(d);
    return { minHeight:24,borderRadius:9,border:`1px solid ${d ? tone+"88" : "rgba(255,255,255,.08)"}`,background:d?`linear-gradient(180deg,${tone}18,rgba(7,10,16,.98))`:"linear-gradient(180deg,rgba(18,23,33,.98),rgba(7,10,16,.98))",display:"grid",placeItems:"center",color:d?tone:"#59616e",fontSize:8.8,fontWeight:1150,boxShadow:d?`inset 0 -2px 0 ${tone}55`:"inset 0 -2px 0 rgba(255,255,255,.04)" };
  };
  const keyStyle = (tone:string, active=false, solid=false):React.CSSProperties => ({
    minHeight:32,borderRadius:11,border:`1px solid ${active?tone+"bb":solid?tone+"90":"rgba(255,255,255,.12)"}`,
    background:solid?`linear-gradient(180deg,${tone}e6,${tone}bf)`:active?`linear-gradient(180deg,${tone}2f,rgba(8,12,18,.98))`:`linear-gradient(180deg,rgba(18,23,33,.98),rgba(7,10,16,.99))`,
    color:solid?"#111":"#fff",fontWeight:1100,fontSize:9.2,cursor:"pointer",boxShadow:active?`0 0 14px ${tone}32,inset 0 0 0 1px ${tone}22`:"inset 0 -2px 0 rgba(255,255,255,.04)",touchAction:"manipulation"
  });
  const x01DoubleStyle:React.CSSProperties = {
    minHeight:34,borderRadius:11,border:`1px solid ${multiplier===2?"#9bd7ff":"rgba(255,255,255,.08)"}`,
    background:"rgba(46,150,193,.2)",color:"#bfeaff",fontWeight:1100,fontSize:9.6,cursor:"pointer",touchAction:"manipulation",
    boxShadow:multiplier===2?"0 0 16px rgba(46,150,193,.22)":"none",
  };
  const x01TripleStyle:React.CSSProperties = {
    minHeight:34,borderRadius:11,border:`1px solid ${multiplier===3?"#ffd0ff":"rgba(255,255,255,.08)"}`,
    background:"rgba(179,68,151,.2)",color:"#ffccff",fontWeight:1100,fontSize:9.6,cursor:"pointer",touchAction:"manipulation",
    boxShadow:multiplier===3?"0 0 16px rgba(179,68,151,.22)":"none",
  };
  const x01MissStyle:React.CSSProperties = {
    minHeight:34,borderRadius:11,border:"1px solid rgba(255,152,165,.32)",
    background:"linear-gradient(180deg,rgba(255,86,106,.18),rgba(0,0,0,.32))",color:"#ffe6ea",fontWeight:1100,fontSize:9.6,cursor:"pointer",touchAction:"manipulation",
  };
  const x01CancelStyle:React.CSSProperties = {
    minHeight:34,borderRadius:11,border:"1px solid rgba(255,180,0,.34)",
    background:"linear-gradient(180deg,rgba(255,198,58,.96),rgba(255,175,0,.90))",color:"#1a1a1a",fontWeight:1100,fontSize:9.2,cursor:"pointer",touchAction:"manipulation",
    boxShadow:"0 8px 18px rgba(255,170,0,.20)",
  };
  const bull25ValidNow = isBullStage ? (bullRule !== "color_lock" || ownBullBed === "OB") : (bullAccess === "color_anytime" && ownBullBed === "OB");
  const bull50ValidNow = isBullStage ? (bullRule !== "color_lock" || ownBullBed === "IB") : (bullAccess === "color_anytime" && ownBullBed === "IB");

  return <div data-green-red-keypad="1" style={{...panelStyle(ownTone+"55"),height:"100%",minHeight:0,overflow:"hidden",padding:6,display:"flex",flexDirection:"column",gap:4,background:`linear-gradient(180deg,${ownTone}08,rgba(5,7,12,.995) 25%)`}}>
    <div data-green-red-visit-preview="1" style={{display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:4}}>
      {Array.from({length:3},(_,i)=>currentThrow[i]).map((d:any,i:number)=><div key={i} style={visitSlotStyle(d)}>{dartLabel(d)}</div>)}
    </div>

    <div style={{display:"grid",gridTemplateColumns:"repeat(4,minmax(0,1fr))",gap:4}}>
      <button type="button" onClick={()=>setMultiplier(multiplier===2?1:2)} style={x01DoubleStyle}>DOUBLE</button>
      <button type="button" onClick={()=>setMultiplier(multiplier===3?1:3)} style={x01TripleStyle}>TRIPLE</button>
      <button type="button" onClick={appendMiss} disabled={full} style={{...x01MissStyle,opacity:full ? .45 : 1}}>MISS</button>
      <button type="button" onClick={cancelLast} disabled={!currentThrow.length&&multiplier===1} style={{...x01CancelStyle,opacity:(!currentThrow.length&&multiplier===1) ? .45 : 1}}>↶ ANNULER</button>
    </div>

    <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:4}}>
      <button type="button" onClick={()=>appendBull(false)} disabled={full} title={bull25ValidNow?"BULL 25 valide":"BULL 25 pénalité"} style={{...keyStyle("#3fd88a",true),minHeight:29,border:"1px solid rgba(63,216,138,.62)",background:"linear-gradient(180deg,rgba(63,216,138,.28),rgba(8,45,30,.58))",color:"#a8ffd0",opacity:full ? .45 : 1,boxShadow:"inset 0 -2px 0 rgba(63,216,138,.24),0 0 12px rgba(63,216,138,.10)"}}>BULL 25</button>
      <button type="button" onClick={()=>appendBull(true)} disabled={full} title={bull50ValidNow?"BULL 50 valide":"BULL 50 pénalité"} style={{...keyStyle("#ff4655",true),minHeight:29,border:"1px solid rgba(255,70,85,.62)",background:"linear-gradient(180deg,rgba(255,70,85,.28),rgba(60,10,18,.58))",color:"#ffb3ba",opacity:full ? .45 : 1,boxShadow:"inset 0 -2px 0 rgba(255,70,85,.24),0 0 12px rgba(255,70,85,.10)"}}>BULL 50</button>
    </div>

    {!isBullStage ? <div style={{display:"grid",gridTemplateColumns:"repeat(5,minmax(0,1fr))",gridTemplateRows:"repeat(4,minmax(0,1fr))",gap:3,flex:"1 1 auto",minHeight:0}}>
      {Array.from({length:20},(_,i)=>i+1).map((n:number)=>{
        const own=ownPath.includes(n); const target=n===targetNumber; const tone=own?ownTone:oppTone;
        return <button key={n} type="button" disabled={full} onClick={()=>appendNumber(n)} aria-label={`Secteur ${n}`} style={{minHeight:0,borderRadius:9,border:`1px solid ${target?tone:tone+"55"}`,background:target?`linear-gradient(180deg,${tone}40,${tone}1c)`:`linear-gradient(180deg,${tone}12,rgba(7,10,16,.98))`,color:full?"#56606f":"#fff",fontSize:12,fontWeight:1150,cursor:full?"not-allowed":"pointer",boxShadow:target?`0 0 14px ${tone}35`:"none"}}>{n}</button>;
      })}
    </div> : <div style={{flex:"1 1 auto",minHeight:0,display:"grid",placeItems:"center",borderRadius:12,border:`1px solid ${ownTone}33`,background:`${ownTone}08`,color:ownTone,fontSize:9.3,fontWeight:1050,textAlign:"center",padding:8}}>ÉTAPE FINALE · joue le BULL autorisé par la variante</div>}

    <button type="button" onClick={onValidate} disabled={!currentThrow.length} style={{...x01CancelStyle,minHeight:31,opacity:currentThrow.length ? 1 : .42,cursor:currentThrow.length?"pointer":"not-allowed"}}>VALIDER</button>
  </div>;
}



/** Mexico UI icons: same 24px outline geometry and rounded strokes as BottomNav. */
function MexIcon({ name, size = 22 }: { name: string; size?: number }) {
  const line = { fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  const shape: Record<string, React.ReactNode> = {
    objective: <><circle {...line} cx="12" cy="12" r="8"/><circle {...line} cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><path {...line} d="M12 2v3M22 12h-3M12 22v-3M2 12h3"/></>,
    players: <><circle {...line} cx="9" cy="8" r="3"/><path {...line} d="M3.5 20v-2c0-3 2.3-5 5.5-5s5.5 2 5.5 5v2"/><path {...line} d="M16 5.5a3 3 0 0 1 0 5.7M17.5 14c2.2.5 3 2.2 3 4v2"/></>,
    ranking: <><path {...line} d="M8 4h8v6a4 4 0 0 1-8 0V4ZM8 6H4v2a4 4 0 0 0 4 4M16 6h4v2a4 4 0 0 1-4 4M12 14v4M8 21h8M9 18h6v3H9z"/></>,
    history: <><path {...line} d="M3 10a9 9 0 1 1 2 7M3 4v6h6"/><path {...line} d="M12 7v5l3 2"/></>,
    settings: <><circle {...line} cx="12" cy="12" r="3"/><path {...line} d="m10 2-.6 2.4-2.1.9-2.2-1.1-2 3.4 1.8 1.6-.3 2.3-2.1 1.4 1.1 3.8 2.5-.2 1.7 1.6-.1 2.5 3.9.9 1.1-2.2 2.3-.4 1.8 1.7 3.4-2-1-2.3.8-2.2 2.4-.6V9.4L19 8.6l-.8-2.2 1-2.3-3.4-2-1.8 1.7-2.3-.4L10.6 2z" transform="translate(0 1) scale(.91) translate(1.2 .2)"/></>,
    rules: <><circle {...line} cx="12" cy="12" r="9"/><path {...line} d="M12 10.5V17M12 7h.01" strokeWidth="2.5"/></>,
    undo: <><path {...line} d="M8 7 3 12l5 5"/><path {...line} d="M3 12h11a6 6 0 0 1 0 12" transform="translate(0 -4)"/></>,
    close: <><path {...line} d="M5 5 19 19M19 5 5 19"/></>,
    miss: <><circle {...line} cx="12" cy="12" r="8"/><path {...line} d="M7 7 17 17M17 7 7 17"/></>,
    check: <><path {...line} d="M4 12 10 18 20 6"/></>,
  };
  return <svg aria-hidden="true" focusable="false" width={size} height={size} viewBox="0 0 24 24">{shape[name] || shape.rules}</svg>;
}

/** The same three SVG darts are reused for an empty/filled visit; color is CSS driven. */
function MexDart({size=27}:{size?:number}) {
  return <svg aria-hidden="true" focusable="false" width={size} height={size} viewBox="0 0 40 40" className="mex-dart-svg">
    <path d="m6 33 7.5-7.5" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round"/>
    <path d="m12 27 13-13" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round"/>
    <path d="m22 18 3.5-3.5" fill="none" stroke="#f8d795" strokeWidth="1.2" strokeLinecap="round"/>
    <path d="M26 13 30 3l6 1-1 6-9 4Z" fill="currentColor" fillOpacity=".76" stroke="currentColor" strokeLinejoin="round" strokeWidth="1"/>
    <path d="M30 4 35 10M36 4 26 13" fill="none" stroke="currentColor" strokeWidth=".8"/>
    <path d="m4 35 4-5 1.5 1.5L4 35Z" fill="currentColor"/>
  </svg>;
}

function MexHeartLives({ lives = 0 }: { lives?: number }) {
  const count = Math.max(0, Math.min(7, Number(lives || 0)));
  if (!count) return <span className="mex-heart-row mex-empty">☠</span>;
  return <span className="mex-heart-row" aria-label={`${count} vies`}>{Array.from({ length: count }, (_, i) => <span key={i}>♥</span>)}</span>;
}

function MexicainTargetInput({ state, currentThrow, setCurrentThrow, onValidate, accent }: any) {
  const targetNumber = Number(state?.special?.mexicainTargets?.[state?.roundIndex] || 20);
  const bull = targetNumber === 21;
  const contract:MariachiContract|null = getMexicainContract(state);
  const mariachiFiesta = !!contract && mexicainVariantName(state?.config?.modeOptions) === "FIESTA";
  const [selectedMultiplier,setSelectedMultiplier]=React.useState<1|2|3>(1);
  // A FIESTA contract may switch from DOUBLES to TRIPLES between rounds.
  // Start each new round on a legal multiplier, but still let the player select
  // a forbidden multiplier deliberately to record a real zero-point impact.
  const contractKey = `${state?.roundIndex ?? 0}:${contract?.kind ?? "classic"}:${contract?.beds?.join("") ?? ""}`;
  React.useEffect(() => {
    if (!contract?.enabled) return;
    const preferred: 1|2|3 = contract.beds.includes("S") ? 1 : contract.beds.includes("D") ? 2 : 3;
    setSelectedMultiplier(preferred);
  }, [contractKey]);
  const locked = currentThrow.length >= 3 || state.phase !== "playing";
  const combo=mexicainScoreDarts((currentThrow||[]).map(uiToGameDart),targetNumber,contract,state?.config?.modeOptions?.mexicainBonus==='yes');
  const append = (mult: number, isMiss = false, selectedNumber?:number) => {
    if (locked) return;
    setCurrentThrow((previous: UIDart[]) => previous.length >= 3 ? previous : [...previous, isMiss ? {v:0,mult:1} : {v:selectedNumber ?? (bull?25:targetNumber),mult}]);
  };
  const dartText = (d: any) => !d ? "" : Number(d.v) === 0 ? "MISS" : Number(d.v) === 25 ? (Number(d.mult) === 2 ? "BULL50" : "BULL25") : `${Number(d.mult) === 3 ? "T" : Number(d.mult) === 2 ? "D" : "S"}${d.v}`;
  const dartTone = (d: any) => !d ? "empty" : Number(d.v) === 0 ? "miss" : Number(d.v) === 25 ? (Number(d.mult)===2?"bull50":"bull25") : Number(d.mult) === 3 ? "triple" : Number(d.mult) === 2 ? "double" : "single";
  return <section className={`mex-target-input ${contract?'mex-mariachi-input':''}`} data-mexicain-target-input="1" aria-label={contract?'Saisie du contrat MARIACHI':'Saisie sur la cible tirée au sort'}>
    <div className="mex-target-slots" role="group" aria-label={`${currentThrow.length} impacts sur 3`}>
      {[0,1,2].map(i => <div key={i} className={`mex-dart-slot ${currentThrow[i] ? "is-filled" : ""} mex-dart-${dartTone(currentThrow[i])}`} aria-label={`Fléchette ${i+1} : ${dartText(currentThrow[i]) || "à jouer"}`}><MexDart/><span>{dartText(currentThrow[i]) || `D${i+1}`}</span></div>)}
    </div>
    {combo.bonusName ? <div className="mex-combo-notice" role="status" aria-live="polite"><strong>{combo.bonusName}</strong><span>+{combo.bonus} POINTS BONUS</span></div> : null}
    {contract ? <>
      <div className="mex-mariachi-keytop">
        <span aria-label={mariachiFiesta ? "Contrat FIESTA en cours" : "Contrat MARIACHI en cours"}>🎺 {mariachiFiesta ? "FIESTA · " : ""}{contract.label}</span>
        <div className="mex-mariachi-multipliers" role="group" aria-label="Multiplicateur de l'impact">
          {([1,2,3] as const).map(m=><button key={m} type="button" className={`mex-hit-${m===1?'single':m===2?'double':'triple'}`} aria-pressed={selectedMultiplier===m} onClick={()=>setSelectedMultiplier(m)}>{m===1?'S':m===2?'D':'T'}</button>)}
        </div>
      </div>
      <div className="mex-mariachi-numgrid" role="group" aria-label="Numéros 1 à 20 — les impacts hors contrat valent zéro">
        {Array.from({length:20},(_,i)=>i+1).map(n=>{
          const valid=mariachiAccepts({number:n,bed:selectedMultiplier===3?'T':selectedMultiplier===2?'D':'S'},contract);
          return <button key={n} type="button" disabled={locked} aria-label={`${selectedMultiplier===3?'Triple':selectedMultiplier===2?'Double':'Simple'} ${n} ${valid?'autorisé':'hors contrat'}`} className={`mex-hit-${selectedMultiplier===3?'triple':selectedMultiplier===2?'double':'single'} ${valid?'is-in-contract':'is-out-contract'}`} onClick={()=>append(selectedMultiplier,false,n)}>{n}</button>;
        })}
      </div>
      <div className="mex-target-keys mex-mariachi-actions" data-mexicain-actions="1" aria-label="Actions de la volée">
        <button className={`mex-hit-bull25 ${mariachiAccepts({bed:'OB'},contract)?'is-in-contract':'is-out-contract'}`} disabled={locked} onClick={()=>append(1,false,25)}>BULL25</button>
        <button className={`mex-hit-bull50 ${mariachiAccepts({bed:'IB'},contract)?'is-in-contract':'is-out-contract'}`} disabled={locked} onClick={()=>append(2,false,25)}>BULL50</button>
        <button className="mex-hit-miss" disabled={locked} onClick={()=>append(1,true)}>MISS</button>
        <button className="mex-hit-undo" disabled={!currentThrow.length} onClick={()=>setCurrentThrow((previous:UIDart[])=>previous.slice(0,-1))}><MexIcon name="undo" size={16}/> ANNULER</button>
        <button className="mex-hit-validate" disabled={currentThrow.length!==3||state.phase!=="playing"} onClick={onValidate}><MexIcon name="check" size={16}/> VALIDER</button>
      </div>
    </> : <div className="mex-target-keys">
      {bull ? <><button type="button" className="mex-hit-bull25" disabled={locked} onClick={()=>append(1)}>BULL 25</button><button type="button" className="mex-hit-bull50" disabled={locked} onClick={()=>append(2)}>BULL 50</button></> : <><button type="button" className="mex-hit-single" disabled={locked} onClick={()=>append(1)}>S{targetNumber}</button><button type="button" className="mex-hit-double" disabled={locked} onClick={()=>append(2)}>D{targetNumber}</button><button type="button" className="mex-hit-triple" disabled={locked} onClick={()=>append(3)}>T{targetNumber}</button></>}
      <button type="button" className="mex-hit-miss" disabled={locked} onClick={()=>append(1,true)}><MexIcon name="miss" size={17}/> MISS</button>
      <button type="button" className="mex-hit-undo" disabled={!currentThrow.length} onClick={()=>setCurrentThrow((previous:UIDart[])=>previous.slice(0,-1))}><MexIcon name="undo" size={17}/> ANNULER</button>
      <button type="button" className="mex-hit-validate" disabled={currentThrow.length !== 3 || state.phase!=="playing"} onClick={onValidate}><MexIcon name="check" size={18}/> VALIDER</button>
    </div>}
  </section>;
}

function MexicainActivePlayer({player,profile,state,currentThrow,onOpenScore}:any) {
  const id=String(player?.id||"");
  const portrait=profile?.avatarDataUrl||profile?.avatarUrl||profile?.avatar||null;
  const lives=Math.max(0, Number(state?.lives?.[id]||0));
  const confirmed=Number(state?.special?.mexicainRoundScores?.[id]||0);
  const targetNumber=Number(state?.special?.mexicainTargets?.[state?.roundIndex]||20);
  const round=Number(state?.roundIndex||0)+1;
  const survivors=(state?.players||[]).filter((p:any)=>!state?.eliminated?.[p.id]).length;
  // The live total includes the impacts currently being entered, before VALIDATE.
  const contract=getMexicainContract(state);
  const pending=mexicainScoreDarts((currentThrow||[]).map(uiToGameDart),targetNumber,contract,
    state?.config?.modeOptions?.mexicainBonus==='yes').total;
  const liveScore=confirmed+pending;
  return <section className="mex-active-player mex-active-player-premium mex-active-v167" data-mexicain-active-player="1">
    {portrait ? <div className="mex-active-watermark" style={{backgroundImage:`url(${portrait})`}} aria-hidden="true"/> : null}
    <div className="mex-active-topline" aria-label={`${survivors} survivants et trois fléchettes`}>
      <span><MexIcon name="players" size={15}/> {survivors} SURVIVANTS</span>
      <span className="mex-active-three-darts" aria-label="Trois fléchettes par joueur">{[0,1,2].map(i=><img key={i} src={cricketDartSvg} alt=""/>)}</span>
    </div>
    <div className="mex-active-identity">
      <div className="mex-active-avatar">{portrait ? <img src={portrait} alt=""/> : <span>{String(player?.name||"?").slice(0,2).toUpperCase()}</span>}</div>
      <div className="mex-active-description"><strong>{player?.name||"—"}</strong><div className="mex-active-hearts" aria-label={`${lives} vies restantes`}>{Array.from({length:Math.min(7,Math.max(lives,3))},(_,i)=><span key={i} className={i<lives?"alive":"lost"}>♥</span>)}</div></div>
      <button type="button" className="mex-active-score-trigger" onClick={onOpenScore} aria-label={`RONDA ${round}, ${liveScore} points en cours. Voir le détail des scores`}>
        <small>RONDA {round}</small>
        <strong>{liveScore}</strong>
        <span>PTS MANCHE</span>
      </button>
    </div>
  </section>;
}

function MexicainScoreDetail({ state, currentThrow, tab, onTabChange }: any) {
  const history:any[]=state?.special?.mexicainHistory || [];
  const players:any[]=state?.players || [];
  const activeScores=state?.special?.mexicainRoundScores || {};
  const round=Number(state?.roundIndex||0)+1;
  const roundTarget=Number(state?.special?.mexicainTargets?.[state?.roundIndex]||20);
  const activeId=state?.players?.[state?.activePlayerIndex]?.id;
  const pendingResult=mexicainScoreDarts((currentThrow||[]).map(uiToGameDart),roundTarget,getMexicainContract(state),
    state?.config?.modeOptions?.mexicainBonus==='yes');
  const pendingScore=pendingResult.total;
  const tabs=[{id:"round",label:"MANCHE",icon:"objective"},{id:"recap",label:"RÉCAP",icon:"history"},{id:"evolution",label:"ÉVOLUTION",icon:"ranking"},{id:"survival",label:"VIES",icon:"players"}];
  const lines=players.map((p:any,i:number)=>({
    player:p,
    values:history.map((h:any)=>Number((h.scores||[]).find((x:any)=>String(x.id)===String(p.id))?.score||0)),
    color:["#e9c77a","#64dcb1","#f56d68","#74c5f5","#cda3f4","#ffa65a"][i%6],
  }));
  // Reconstitution des vies à la fin de chaque manche : utilise uniquement le journal moteur.
  // Valeur initiale définie par la variante, jamais à partir des scores d'une volée.
  const initialLives=state?.config?.modeOptions?.progressive === "survival" ? 5 : 3;
  const livesByPlayer=players.map((p:any,i:number)=>{
    let remaining=initialLives;
    const values=[remaining];
    for(const h of history){
      if ((h.losers||[]).some((id:any)=>String(id)===String(p.id)))
        remaining=Math.max(0,remaining-Number(h.lifeLoss||1));
      values.push(remaining);
    }
    return {player:p,values,color:lines[i]?.color||"#f0cb83"};
  });
  const roundStandings=buildMexicainRoundStandings(players,history,initialLives);
  const maxRound=Math.max(1,history.length);
  const maxValue=Math.max(1,...lines.flatMap((l:any)=>l.values));
  return <div className="mex-score-detail">
    <nav className="mex-score-tabs" aria-label="Détails des scores">{tabs.map(t=><button type="button" key={t.id} className={tab===t.id?"selected":""} onClick={()=>onTabChange(t.id)}><MexIcon name={t.icon} size={17}/><span>{t.label}</span></button>)}</nav>
    {tab==="round"?<div className="mex-score-rows"><h4>RONDA {round} · {getMexicainContract(state)?.label || `CIBLE ${Number(state?.special?.mexicainTargets?.[state?.roundIndex]||20)===21?"BULL":state?.special?.mexicainTargets?.[state?.roundIndex]}`}</h4>{players.map(p=><div key={p.id}><b>{p.name}</b><strong>{activeScores[p.id]==null?(state.eliminated?.[p.id] ? "ÉLIMINÉ" : String(p.id)===String(activeId)&&currentThrow?.length?`${pendingScore} PTS · ${pendingResult.bonusName ? pendingResult.bonusName + ' +' + pendingResult.bonus : 'SAISIE EN COURS'}`:"EN ATTENTE"):`${Number(activeScores[p.id])} PTS VALIDÉS`}</strong></div>)}</div>:null}
    {tab==="recap"?<div className="mex-score-history">{history.length?history.slice().reverse().map((h:any,i:number)=><section key={i}><h4>RONDA {h.round} · {h.contractLabel||`CIBLE ${h.target===21?"BULL":h.target}`}</h4>{(h.scores||[]).map((sc:any)=><div key={sc.id}><span>{players.find((p:any)=>String(p.id)===String(sc.id))?.name||sc.id}</span><strong>{sc.score} PTS {h.bonuses?.[sc.id]?.name?`· ${h.bonuses[sc.id].name} +${h.bonuses[sc.id].points} (inclus)` : ''} {h.losers?.includes(sc.id)?`· −${h.lifeLoss} ♥`:""}</strong></div>)}</section>):<p>Aucune manche terminée pour le moment.</p>}</div>:null}
    {tab==="survival"?<div className="mex-score-evolution">
      <h4>ÉVOLUTION DES VIES · SURVIE</h4>
      {history.length ? <>
        <svg viewBox="0 0 320 178" role="img" aria-label="Évolution des vies restantes par manche" preserveAspectRatio="xMidYMid meet">
          <path d="M28 12V151H310" stroke="#d0b987" strokeWidth="1" fill="none" opacity=".65" />
          {Array.from({length:initialLives+1},(_,i)=> <g key={i}><line x1="28" y1={151-(i/initialLives)*139} x2="310" y2={151-(i/initialLives)*139} stroke="#ffffff" strokeOpacity=".10"/><text x="13" y={154-(i/initialLives)*139} fill="#d9cba4" fontSize="9">{i}</text></g>)}
          {livesByPlayer.map((l:any)=><polyline key={l.player.id} fill="none" stroke={l.color} strokeWidth="2.8" strokeLinejoin="round" strokeLinecap="round" points={l.values.map((v:number,i:number)=>`${28+(i/Math.max(1,history.length))*282},${151-(v/initialLives)*139}`).join(" ")}/>)}
        </svg>
        <div className="mex-chart-legend">{livesByPlayer.map((l:any)=><span key={l.player.id}><i style={{background:l.color}}/>{l.player.name} · {l.values[l.values.length-1]} ♥</span>)}</div>
        <div className="mex-score-history">{history.map((h:any,i:number)=><section key={i}><h4>RONDA {h.round}</h4>{livesByPlayer.map((l:any)=><div key={l.player.id}><span>{l.player.name}</span><strong>{l.values[i+1]} ♥</strong></div>)}</section>)}</div>
      </> : <p>Les vies évolueront après la première manche terminée.</p>}
    </div>:null}
    {tab==="evolution"?<div className="mex-score-evolution"><h4>ÉVOLUTION DES POINTS PAR MANCHE</h4>{history.length?<><svg viewBox="0 0 320 178" role="img" aria-label="Graphique des scores par manche" preserveAspectRatio="xMidYMid meet"><path d="M28 12V151H310" stroke="#d0b987" strokeWidth="1" fill="none" opacity=".65"/>{[0,1,2,3,4].map(k=><line key={k} x1="28" y1={12+k*34.75} x2="310" y2={12+k*34.75} stroke="#ffffff" strokeOpacity=".10"/>)}{lines.map((l:any)=><polyline key={l.player.id} fill="none" stroke={l.color} strokeWidth="2.8" strokeLinejoin="round" strokeLinecap="round" points={l.values.map((v:number,i:number)=>`${28+((i+.5)/maxRound)*282},${151-(v/maxValue)*139}`).join(" ")}/>)}<text x="7" y="14" fill="#d9cba4" fontSize="9">{maxValue}</text><text x="16" y="154" fill="#d9cba4" fontSize="9">0</text></svg><div className="mex-chart-legend">{lines.map((l:any)=><span key={l.player.id}><i style={{background:l.color}}/>{l.player.name}</span>)}</div></>:<p>Le graphique apparaîtra après la première manche terminée.</p>}<h4>CLASSEMENT DE SURVIE PAR MANCHE</h4><p className="mex-ranking-rule">Priorité aux vies restantes, puis aux points cumulés.</p>{roundStandings.map((entry:any)=><div className="mex-rank-evolution" key={entry.round}><b>RONDA {entry.round}</b>{entry.standings.map((standing:any)=><span key={standing.playerId}>#{standing.rank} {players.find((p:any)=>String(p.id)===standing.playerId)?.name || standing.playerId} · {standing.lives} ♥ · {standing.totalPoints} pts{standing.eliminated ? " · ÉLIMINÉ" : ""}</span>)}</div>)}</div>:null}
  </div>;
}

function MexicainPanel({ state, accent, detailed = false, avatarFor }: any) {
  const n = Number(state?.special?.mexicainTargets?.[state?.roundIndex] || 20);
  const contract=getMexicainContract(state);
  const mariachiFiesta=!!contract && mexicainVariantName(state?.config?.modeOptions)==="FIESTA";
  const target = contract ? (mariachiFiesta ? "FIESTA" : "MARIACHI") : n === 21 ? "BULL" : String(n);
  const current = state?.special?.mexicainRoundScores || {};
  const last = (state?.special?.mexicainHistory || []).slice(-1)[0];
  const active = state?.players?.[state?.activePlayerIndex]?.id;
  const living = (state?.players || []).filter((p:any) => !state?.eliminated?.[p.id]);

  return <section className={`mex-fiesta-scoreboard ${detailed ? "mex-detailed" : "mex-compact"}`} data-mexicain-panel="1" aria-label="Tableau de manche du Mexicain">
    {detailed ? <div className="mex-score-head"><span><b>RONDA {Number(state?.roundIndex || 0)+1}</b></span><span>{living.length} SURVIVANTS</span><span className="mex-score-darts">{[0,1,2].map(i=><img key={i} src={cricketDartSvg} alt=""/>)}</span></div> : null}
    <div className={`mex-target-stage mex-target-art ${contract?'mex-target-is-mariachi':''}`} role="group" aria-label={contract?`Contrat commun : ${contract.label}`:`Cible commune du round : ${target}`}><img className="mex-target-artwork" src={mexicainRoundArt} alt="" aria-hidden="true"/><span className="mex-target-objective-label">{contract ? (mariachiFiesta ? "🎺 FIESTA · CONTRAT" : "🎺 CONTRAT MARIACHI") : state?.config?.modeOptions?.targetMode === "mexico" ? "MEXICO · OBJECTIF" : "OBJECTIF"}</span><strong className="mex-target-number">{target}</strong>{contract ? <small className="mex-target-contract-label">{contract.label}</small> : null}</div>
    {detailed ? <div className="mex-player-grid">{(state?.players||[]).map((p:any)=>{
      const out=!!state?.eliminated?.[p.id]; const hearts=Math.max(0,Number(state?.lives?.[p.id]||0));
      const value=current[p.id];
      const roundStatus=mexicainLiveRoundStatus(state,p.id);
      const avatar = typeof avatarFor === "function" ? avatarFor(p.id) : null;
      return <div key={p.id} className={`mex-player-tile ${active===p.id?"mex-active":""} ${out?"mex-out":""}`}>
        {avatar ? <div className="mex-player-avatar-bg" style={{backgroundImage:`url(${avatar})`}} aria-hidden="true"/> : null}
        <div className="mex-player-tile-shade" aria-hidden="true"/>
        <div className="mex-player-top"><b>{String(p.name||"Joueur").toUpperCase()}</b><strong>{value == null ? "—" : value}</strong></div>
        <div className="mex-player-bottom"><span aria-label={`${hearts} vies`}>{"♥ ".repeat(Math.min(hearts,7)) || "☠"}</span><small>{roundStatus}</small></div>
      </div>;
    })}</div> : null}
    {detailed && last ? <div className="mex-round-result">🌶️ {last.losers?.length ? `Manche précédente : ${last.losers.map((id:string)=>state.players.find((p:any)=>p.id===id)?.name||id).join(", ")} · -${last.lifeLoss} vie(s)` : "Manche précédente : égalité générale, aucune vie perdue"}</div> : null}
  </section>;
}

function HiScorePanel({ state, accent }: any) {
  const rows = state.players.map((p:any) => {
    const visits = (state.visits || []).filter((v:any) => String(v.playerId) === String(p.id));
    const visitScores = visits.map((v:any) => Number(v.scoreDelta ?? v.score ?? 0));
    const best = visitScores.length ? Math.max(...visitScores) : 0;
    const total = Number(state.scores?.[p.id] || 0);
    const avg = visits.length ? Math.round((total / visits.length) * 10) / 10 : 0;
    return { p, total, best, avg, count: visits.length };
  }).sort((a:any,b:any)=>b.total-a.total);
  const leader = rows[0]?.total || 0;
  return <div style={{ ...panelStyle(accent + "55"), padding: 10 }}>
    <div style={{ color: accent, fontSize: 10, fontWeight: 1100 }}>HI SCORE · CLASSEMENT LIVE</div>
    <div style={{ display:"grid", gap:6, marginTop:8 }}>
      {rows.map((row:any, i:number) => <div key={row.p.id} style={{ display:"grid", gridTemplateColumns:"24px minmax(0,1fr) auto", gap:8, alignItems:"center", borderRadius:10, padding:"7px 8px", background:i===0?`${accent}12`:"rgba(255,255,255,.028)", border:`1px solid ${i===0?accent+"55":"rgba(255,255,255,.07)"}` }}>
        <div style={{ color:i===0?accent:SOFT, fontSize:11, fontWeight:1100 }}>#{i+1}</div>
        <div style={{ minWidth:0 }}><div style={{ color:"#fff", fontSize:10, fontWeight:1000, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{row.p.name}</div><div style={{ marginTop:2, color:SOFT, fontSize:8.2 }}>AVG/volée {row.avg} · BEST {row.best} · {row.count} volée{row.count>1?"s":""}</div></div>
        <div style={{ textAlign:"right" }}><div style={{ color:i===0?accent:"#fff", fontSize:19, fontWeight:1150, lineHeight:1 }}>{row.total}</div><div style={{ marginTop:2, color:SOFT, fontSize:7.8 }}>{i===0?"LEADER":`-${Math.max(0,leader-row.total)}`}</div></div>
      </div>)}
    </div>
  </div>;
}

function SniperPanel({ state, accent }: any) {
  const p=state.players[state.activePlayerIndex]; const contracts=state.special?.sniperContracts||[]; const step=Number(state.special?.sniperStepByPlayer?.[p?.id]||0);
  const label=(c:any)=>!c?"—":c.bed==="IB"?"DBULL":c.bed==="OB"?"BULL":`${c.bed}${c.number||""}`;
  return <div style={{ ...panelStyle(accent + "55"), padding: 10 }}><div style={{display:"flex",justifyContent:"space-between",gap:8}}><b style={{color:accent,fontSize:10}}>SNIPER · CONTRATS</b><span style={{color:SOFT,fontSize:9}}>MISSION {Math.min(step+1,contracts.length)}/{Math.min(contracts.length,state.config.goal||contracts.length)}</span></div><div style={{display:"grid",gridTemplateColumns:"repeat(6,1fr)",gap:4,marginTop:8}}>{contracts.slice(0,Math.min(12,state.config.goal||12)).map((c:any,i:number)=><div key={i} style={{minHeight:38,borderRadius:8,display:"grid",placeItems:"center",background:i<step?`${accent}14`:i===step?`${accent}25`:"rgba(255,255,255,.025)",border:`1px solid ${i===step?accent+"88":"rgba(255,255,255,.07)"}`,color:i<=step?"#fff":"#667080",fontSize:9,fontWeight:1100}}>{i<step?"✓":label(c)}</div>)}</div></div>;
}

function LuciolePanel({ state, accent, reveal }: any) {
  const p=state.players[state.activePlayerIndex]; const step=Number(state.special?.lucioleStepByPlayer?.[p?.id]||0); const target=wave61LucioleTarget(state,p?.id);
  return <div style={{ ...panelStyle(accent + "55"), padding: 10, textAlign:"center" }}><div style={{color:accent,fontSize:10,fontWeight:1100}}>LUCIOLE · FLASH MÉMOIRE</div><div style={{marginTop:8,minHeight:72,borderRadius:16,display:"grid",placeItems:"center",border:`1px solid ${reveal?accent+"aa":"rgba(255,255,255,.08)"}`,background:reveal?`radial-gradient(circle,${accent}33,${accent}09 52%,transparent 70%)`:"rgba(255,255,255,.025)",boxShadow:reveal?`0 0 28px ${accent}44`:"none",fontSize:reveal?34:28,fontWeight:1200,color:reveal?"#fff":"#4c5360"}}>{reveal?target:"✦"}</div><div style={{marginTop:6,color:SOFT,fontSize:9.3}}>La luciole s'affiche 1,6 s au changement de tour · progression {step}/{state.config.goal}</div></div>;
}

function GoldenDartPanel({ state, accent }: any) {
  const clues=state.special?.goldenClues||[]; const target=wave61GoldenTarget(state);
  return <div style={{ ...panelStyle(accent + "55"), padding: 10 }}><div style={{display:"flex",justifyContent:"space-between",gap:8}}><b style={{color:accent,fontSize:10}}>GOLDEN DART · CIBLE SECRÈTE</b><span style={{color:SOFT,fontSize:9}}>{state.special?.goldenIndex||0}+ trouvée(s)</span></div><div style={{minHeight:54,marginTop:8,borderRadius:13,border:`1px solid ${accent}55`,background:`linear-gradient(135deg,${accent}15,rgba(255,255,255,.02))`,display:"grid",placeItems:"center",color:accent,fontSize:20,fontWeight:1200}}>🌟 {state.phase==="finished"?`SECTEUR ${target}`:"???"}</div><div style={{display:"flex",gap:5,flexWrap:"wrap",marginTop:7}}>{clues.length?clues.slice(-4).map((c:any,i:number)=><span key={i} style={{borderRadius:999,padding:"5px 8px",background:"rgba(255,255,255,.04)",border:"1px solid rgba(255,255,255,.08)",color:"#e7ebf4",fontSize:8.8,fontWeight:900}}>🔎 {c.label}</span>):<span style={{color:SOFT,fontSize:9.2}}>Aucun indice : tente un secteur de 1 à 20.</span>}</div></div>;
}


export default function Wave61SharedPlay(props: any) {
  const { w: viewportW, h: viewportH, isLandscapeTablet } = useViewport();
  const awena = useAwenaOptional();
  const go = props?.go ?? props?.setTab;
  const store = props?.store;
  const resumeRecord = props?.params?.rec || props?.params?.record || props?.params?.match || null;
  const rawModeId = String(props?.forcedModeId || props?.params?.gameId || props?.gameId || resumeRecord?.modeId || resumeRecord?.game?.modeId || "");
  const modeId = rawModeId === "galaxyes" ? "galaxies" : rawModeId;
  const spec = DARTS_WAVE_61.find((m) => m.id === modeId) || DARTS_WAVE_61[0];
  // Same compact, responsive Play for the 8 new variants/FUN modes: fixed keypad,
  // mode-specific situation/KPI panels, quick stats, BO/FT scoreboard and BOT recap.
  const classicFiveMode = ["double_down", "nine_dart_century", "shove_a_penny", "green_vs_red", "black_vs_white", "three_colors", "la_suite", "color_call", "hi_score", "bim_bam_boum", "saute_moutons", "troupeau_en_danger", "une_ptite_raclette"].includes(spec.id);
  useFullscreenPlay({ enabled: true, lockBodyScroll: classicFiveMode });
  const preset = getWave61Preset(spec.id);
  const { lang } = useLang();
  const rawConfig = props?.params?.config || resumeRecord?.resume?.config || resumeRecord?.payload?.config || {};
  const config = React.useMemo(() => normalizeWave61Config(spec.id, rawConfig), []);
  const profiles = React.useMemo(() => resolveModeProfiles(config, store), [config, store]);
  const players = React.useMemo(() => profiles.map((p: any, i: number) => ({ id: String(p.id || `p${i+1}`), name: playerName(p, i) })), [profiles]);
  const restored = resumeRecord?.resume?.state || resumeRecord?.payload?.stateSnapshot || null;
  const [state, setState] = React.useState<Wave61State>(() => {
    const initial = normalizeWave61EightModeRestoredState(
      restored?.mode === "wave61" && restored?.modeId === spec.id ? cloneWave61State(restored) : createWave61State(players, spec.id, config)
    );
    // Répare aussi les parties restaurées avec un ancien récap BOT invisible.
    return releaseMexicainPendingBotRecap(initial);
  });
  const restoredThrow = resumeRecord?.resume?.currentThrow || resumeRecord?.payload?.currentThrow || [];
  const restoredMultiplier = Number(resumeRecord?.resume?.multiplier ?? resumeRecord?.payload?.multiplier ?? 1);
  const [currentThrow, setCurrentThrow] = React.useState<UIDart[]>(() => Array.isArray(restoredThrow) ? restoredThrow.slice(0, 3) : []);
  const [shoveGiftRecipientId, setShoveGiftRecipientId] = React.useState("");
  const [multiplier, setMultiplier] = React.useState<1 | 2 | 3>(() => restoredMultiplier === 2 || restoredMultiplier === 3 ? restoredMultiplier : 1);
  const [undo, setUndo] = React.useState<Wave61State[]>([]);
  const [notice, setNotice] = React.useState("");
  // V193: un récap BOT en attente doit survivre à un rechargement depuis History.
  // Un récap humain reste éphémère; seul CONTINUER peut débloquer le BOT.
  const [visitRecap, setVisitRecap] = React.useState<any>(() => shouldShowWave61VisitRecap(spec.id) ? getWave61PendingBotVisitRecap(state) : null);
  const [adviceText, setAdviceText] = React.useState("");
  const [shoveOverlay, setShoveOverlay] = React.useState<any>(null);
  const shoveAnnouncedTurnRef = React.useRef("");
  const shoveFallbackSfxCountRef = React.useRef(currentThrow.length);
  const [quickPanel, setQuickPanel] = React.useState<null | "rules" | "settings" | "players" | "history" | "ranking" | "stats" | "objective" | "situation" | "shove_marks" | "shove_advice" | "shove_objective">(null);
  const [mexScoreTab, setMexScoreTab] = React.useState("round");
  const adviceTimerRef = React.useRef<number | null>(null);
  const adviceSpeechTimerRef = React.useRef<number | null>(null);
  const lastAdviceKeyRef = React.useRef("");
  const lastVoiceAtRef = React.useRef(0);
  const [memoryReveal, setMemoryReveal] = React.useState(false);
  const memoryTimerRef = React.useRef<number | null>(null);
  const [lucioleReveal, setLucioleReveal] = React.useState(spec.id === "luciole");
  const lucioleTimerRef = React.useRef<number | null>(null);
  const botBusy = React.useRef(false);
  const finishedRef = React.useRef(false);
  const matchIdRef = React.useRef(String(resumeRecord?.id || resumeRecord?.matchId || `wave61-${spec.id}-${Date.now()}-${Math.random().toString(36).slice(2,8)}`));
  const profileById = React.useMemo(() => new Map(profiles.map((p: any) => [String(p.id), p])), [profiles]);
  const botIds = React.useMemo(() => new Set((config.botIds || []).map(String)), [config.botIds]);
  const activePlayer = state.players[state.activePlayerIndex];
  const activeProfile = activePlayer ? profileById.get(String(activePlayer.id)) || activePlayer : null;
  const activeIsBot = !!activeProfile && isBotProfile(activeProfile, botIds);
  const shoveGiftCandidates = state.players.filter((p:any) => p.id !== activePlayer?.id && !state.eliminated[p.id]
    && (state.config.participantMode !== "teams" || state.config.teamByPlayer?.[p.id] !== state.config.teamByPlayer?.[activePlayer?.id]));
  const shoveNextGiftRecipientId = (() => {
    const ordered = state.players;
    const index = Math.max(0, state.activePlayerIndex);
    for (let i = 1; i < ordered.length; i++) {
      const id = ordered[(index + i) % ordered.length]?.id;
      if (shoveGiftCandidates.some((p:any) => p.id === id)) return id;
    }
    return "";
  })();
  const shoveActualGiftRecipientId = shoveGiftCandidates.some((p:any) => p.id === shoveGiftRecipientId)
    ? shoveGiftRecipientId : shoveNextGiftRecipientId;
  React.useEffect(() => setShoveGiftRecipientId(""), [state.activePlayerIndex, state.turnIndex]);
  const target = getWave61Target(state);
  const shoveRule = shoveRuleSet(state.config?.modeOptions?.ruleSet);
  const shoveMarksPerBox = Math.max(2, Math.min(5, Number(state.config?.modeOptions?.marksPerBox || 3)));
  const shoveProjectedMarks = spec.id === "shove_a_penny"
    ? projectShoveMarks(state.special?.shoveMarksByPlayer?.[activePlayer?.id], currentThrow.map(uiToGameDart), shoveMarksPerBox, shoveRule)
    : {};
  const shoveCurrentTarget = spec.id === "shove_a_penny" ? shoveNextTarget(shoveProjectedMarks, shoveMarksPerBox, shoveRule) : null;
  const shoveClosedCount = spec.id === "shove_a_penny"
    ? shoveClosedCases(shoveProjectedMarks, shoveMarksPerBox, shoveRule) : 0;
  const accent = preset.accent;
  const modeTicker = React.useMemo(() => getTicker(spec.id, lang), [spec.id, lang]);
  const dedicatedPlayHint = spec.id === "shove_a_penny"
    ? shoveRule === "traditional" ? "1 à 9 libres · 3 marques/case · surplus offert · dernière marque personnelle" : "15 → 20 → BULL · 3 marques/case · ordre imposé"
    : String(props?.dedicatedPlayHint || "");
  const targetAdviceEnabled = config?.targetAdviceEnabled !== false;
  const awenaCommentaryEnabled = config?.awenaCommentaryEnabled !== false;
  const wave61SfxEnabled = config?.wave61SfxEnabled !== false;
  // La cible interactive et le clavier classique passent aussi par le hit X01.
  // Le clavier ciblé appelle directement le son lors du geste utilisateur.
  React.useEffect(() => {
    const count = currentThrow.length;
    if (spec.id === 'shove_a_penny' && config.scoreInputMethod !== 'target' && wave61SfxEnabled && count > shoveFallbackSfxCountRef.current) {
      const dart = currentThrow[count - 1];
      if (dart && dart.v !== 0) void x01PlaySfxV3('dart_hit', {rateLimitMs:0});
    }
    shoveFallbackSfxCountRef.current = count;
  }, [currentThrow.length, spec.id, config.scoreInputMethod, wave61SfxEnabled]);
  // Le texte suit instantanément les marques projetées et chaque hit/UNDO du joueur actif.
  const shoveAdviceText = spec.id === "shove_a_penny"
    ? buildShoveAdvice(state, String(activePlayer?.id || ""), shoveProjectedMarks, currentThrow)
    : adviceText;

  React.useEffect(() => {
    if (state.phase !== "playing" || !activePlayer || activeIsBot || !targetAdviceEnabled || (!["shove_a_penny","mexicain"].includes(spec.id) && !Object.prototype.hasOwnProperty.call(P22_RULES, spec.id) && !hiddenGuide(spec.id) && !adventureGuide(spec.id))) return;
    return publishP19("wave61_play", () => {
      const hidden = hiddenGuide(spec.id);
      if (hidden) return {route:"wave61_play",sport:"darts",key:`${matchIdRef.current}-${spec.id}-${state.turnIndex}-${activePlayer.id}`,
        title:`${spec.label} · CONSEIL`, situation:`Manche ${state.roundIndex + 1} · ${currentThrow.length}/3 fléchettes saisies.`,
        advice:hidden[0], detail:`${hidden[1]} ${hiddenSettings(spec.id, state.config.modeOptions, state.config.difficulty)} Les impacts saisis restent provisoires jusqu'à validation. AWENA ne révèle pas les solutions ni les informations privées.`};
      const adventure = adventureGuide(spec.id);
      if (adventure) {
        const metric = wave61PrimaryMetric(state, activePlayer.id);
        const visits = state.visits || [];
        let last: (typeof visits)[number] | undefined;
        for (let i = visits.length - 1; i >= 0; i--) {
          if (String(visits[i].playerId) === String(activePlayer.id)) { last = visits[i]; break; }
        }
        const events = (last?.events || []).filter((event): event is string => typeof event === "string" && !!event.trim());
        return {route:"wave61_play",sport:"darts",key:`${matchIdRef.current}-${spec.id}-${state.turnIndex}-${activePlayer.id}`,
          title:`${spec.label} · CONSEIL`,
          situation:`${activePlayer.name} · ${metric.label} : ${metric.value} · ${metric.sub} · ${currentThrow.length}/3 fléchettes saisies.`,
          advice: `${adventure[0]} ${target?.label ? `Objectif actuel : ${target.label}.` : ""}`,
          detail:[adventure[1], `Variante : ${state.config.variantId || "non précisée"}. Difficulté : ${state.config.difficulty}.`,
            last ? `Dernière volée validée : ${events.length ? events.join(" ; ") : "aucun événement explicatif enregistré"}.` : "Aucune volée antérieure validée pour ce joueur.",
            "Les fléchettes saisies restent provisoires jusqu'à validation."].join("\n\n")};
      }
      const shove = spec.id === "shove_a_penny";
      if (Object.prototype.hasOwnProperty.call(P22_RULES, spec.id)) {
        // Read only the active player's most recent validated visit, on demand.
        const visits = state.visits || [];
        let last: (typeof visits)[number] | undefined;
        for (let i = visits.length - 1; i >= 0; i--) {
          if (String(visits[i].playerId) === String(activePlayer.id)) { last = visits[i]; break; }
        }
        const events = (last?.events || []).filter((event): event is string => typeof event === "string" && !!event.trim());
        const score = state.scores?.[activePlayer.id];
        const progress = state.progress?.[activePlayer.id];
        const situation = [`${activePlayer.name}`, `Manche ${state.roundIndex + 1}`, `${currentThrow.length}/3 fléchettes saisies`,
          ...(typeof score === "number" && Number.isFinite(score) ? [`Score validé : ${score}`] : [])].join(" · ");
        return {route:"wave61_play",sport:"darts",key:`${matchIdRef.current}-${spec.id}-${state.turnIndex}-${activePlayer.id}`,
          title:`${spec.label} · CONSEIL`, situation,
          advice:buildWave61Advice(state) || P22_RULES[spec.id],
          detail:[`Règle : ${P22_RULES[spec.id]}`, `Variante : ${state.config.variantId || "non précisée"}.`,
            ...(typeof progress === "number" && Number.isFinite(progress) ? [`Progression enregistrée : ${progress}.`] : []),
            last ? `Dernière volée validée de ce joueur : ${events.length ? events.join(" ; ") : "aucun événement explicatif enregistré"}.` : "Aucune volée antérieure validée pour ce joueur.",
            "Les fléchettes saisies dans la volée actuelle ne constituent pas encore un résultat validé."].join("\n\n")};
      }
      return {route:"wave61_play",sport:"darts",key:`${matchIdRef.current}-${spec.id}-${state.turnIndex}-${activePlayer.id}`,
        title:`${spec.label} · CONSEIL`,
        situation:shove ? `${activePlayer.name} · ${shoveClosedCount} case(s) fermée(s) dans la projection de la volée.` : `${activePlayer.name} · ${Number(state.lives?.[activePlayer.id]||0)} vie(s) · ${target?.label || "Objectif de la manche"}.`,
        advice:shove ? (shoveAdviceText || "Respecte les cases encore ouvertes.") : (buildWave61Advice(state) || "Respecte la cible commune de la manche."),
        detail:shove ? `Version ${shoveRule === "traditional" ? "traditionnelle : 1 à 9 libres" : "électronique : 15 à 20 puis Bull dans l'ordre"}. ${shoveMarksPerBox} marques par case. Les marques affichées avant validation restent provisoires. Les surplus suivent la règle configurée.` : `Variante : ${state.config.variantId || "non précisée"}. ${currentThrow.length}/3 fléchettes saisies. Le plus petit score de la manche est pénalisé suivant la variante ; la sanction finale dépend de tous les scores validés.`};
    });
  }, [state,spec.id,spec.label,activePlayer,activeIsBot,targetAdviceEnabled,shoveRule,shoveMarksPerBox,shoveClosedCount,shoveAdviceText,target,currentThrow.length]);

  // L'annonce ne se déclenche qu'une fois par tour, et attend la fermeture du bilan précédent.
  React.useEffect(() => {
    if (spec.id !== "shove_a_penny" || state.phase !== "playing" || shoveOverlay || !activePlayer) return;
    const key = `${state.startedAt}:${state.turnIndex}:${state.activePlayerIndex}:${activePlayer.id}`;
    if (shoveAnnouncedTurnRef.current === key) return;
    shoveAnnouncedTurnRef.current = key;
    const marks = { ...(state.special?.shoveMarksByPlayer?.[activePlayer.id] || {}) };
    const closed = shoveTargets(shoveRule).filter(n => Number(marks[String(n)] || 0) >= shoveMarksPerBox).length;
    const avatar = (profileById.get(String(activePlayer.id)) as any)?.avatarDataUrl || (profileById.get(String(activePlayer.id)) as any)?.avatarUrl || null;
    setShoveOverlay({ phase: "before", seq: key + ":before", name: activePlayer.name, avatar, marks, ruleSet: shoveRule,
      message: `À toi de jouer ${activePlayer.name} ! ${closed} case${closed > 1 ? "s" : ""} fermée${closed > 1 ? "s" : ""}. Bonne volée !` });
  }, [spec.id, state.startedAt, state.turnIndex, state.activePlayerIndex, state.phase, activePlayer?.id, shoveOverlay?.seq]);

  React.useEffect(() => {
    if (!shoveOverlay || spec.id !== "shove_a_penny") return;
    if (awenaCommentaryEnabled && awena?.say) {
      lastVoiceAtRef.current = Date.now();
      void awena.say(shoveOverlay.message).catch(() => undefined);
    }
    const timer = window.setTimeout(() => setShoveOverlay((current:any) => current?.seq === shoveOverlay.seq ? null : current), 5000);
    return () => window.clearTimeout(timer);
  }, [shoveOverlay?.seq, spec.id]);

  const buildRecord = React.useCallback((s: Wave61State, status: "in_progress" | "finished") => {
    const rankings = buildWave61EndRows(s, profiles);
    const matchStats = buildWave61MatchStats(s);
    const winnerIds = rankings.filter((row: any) => row.winner).map((row: any) => row.id);
    const playerStats = Object.fromEntries(rankings.map((row: any) => [row.id, {
      id: row.id,
      name: row.name,
      rank: row.rank,
      isWinner: row.winner,
      team: row.team,
      score: row.score,
      progress: row.progress,
      health: row.health,
      lives: row.lives,
      darts: row.darts,
      visits: row.visits,
      hits: row.hits,
      misses: row.misses,
      bulls: row.bulls,
      doubles: row.doubles,
      triples: row.triples,
      bestVisit: row.bestVisit,
      bestCombo: row.bestCombo,
      damage: row.damage,
      damageTaken: row.damageTaken,
      safeReveals: row.safeReveals,
      accuracy: row.accuracy,
      ...(spec.id === "shove_a_penny" ? {
        shoveAPenny: {
          marks: Number(s.progress?.[row.id] || 0),
          closedCases: shoveTargets(shoveRuleSet(s.config?.modeOptions?.ruleSet)).filter((n) => Number(s.special?.shoveMarksByPlayer?.[row.id]?.[String(n)] || 0) >= Number(s.config?.modeOptions?.marksPerBox || 3)).length,
          marksBySector: { ...(s.special?.shoveMarksByPlayer?.[row.id] || {}) },
          finishPosition: (s.special?.shoveFinishOrder || []).indexOf(row.id) + 1 || null,
          darts: row.darts, visits: row.visits, accuracy: row.accuracy,
          doubles: row.doubles, triples: row.triples, misses: row.misses,
        },
      } : {}),
      ...(spec.id === "black_vs_white" ? {
        blackVsWhite: {
          validHits: Number(s.special?.blackWhiteValidHitsByPlayer?.[row.id] || 0),
          wrongColor: Number(s.special?.blackWhiteWrongColorByPlayer?.[row.id] || 0),
          misses: Number(s.special?.blackWhiteMissesByPlayer?.[row.id] || 0),
          dtHits: Number(s.special?.blackWhiteDtHitsByPlayer?.[row.id] || 0),
          bullPoints: Number(s.special?.blackWhiteBullPointsByPlayer?.[row.id] || 0),
          penaltyPoints: Number(s.special?.blackWhitePenaltyPointsByPlayer?.[row.id] || 0),
          perfectVisits: Number(s.special?.blackWhitePerfectVisitsByPlayer?.[row.id] || 0),
          track: String(s.special?.blackWhiteColorByPlayer?.[row.id] || "BLACK"),
        },
      } : {}),
      ...(spec.id === "three_colors" ? {
        threeColors: {
          validVisits: Number(s.special?.threeColorsValidVisitsByPlayer?.[row.id] || 0),
          invalidVisits: Number(s.special?.threeColorsInvalidVisitsByPlayer?.[row.id] || 0),
          colorHits: { ...(s.special?.threeColorsColorHitsByPlayer?.[row.id] || {}) },
          bestVisit: Number(s.special?.threeColorsBestVisitByPlayer?.[row.id] || 0),
          bonusPoints: Number(s.special?.threeColorsPerfectBonusByPlayer?.[row.id] || 0),
          penaltyPoints: Number(s.special?.threeColorsPenaltyByPlayer?.[row.id] || 0),
        },
      } : {}),
      ...(spec.id === "la_suite" ? {
        laSuite: { validVisits:Number(s.special?.laSuiteValidVisitsByPlayer?.[row.id]||0), invalidVisits:Number(s.special?.laSuiteInvalidVisitsByPlayer?.[row.id]||0), bestVisit:Number(s.special?.laSuiteBestVisitByPlayer?.[row.id]||0), longestStreak:Number(s.special?.laSuiteLongestStreakByPlayer?.[row.id]||0), bonusPoints:Number(s.special?.laSuiteBonusByPlayer?.[row.id]||0), penaltyPoints:Number(s.special?.laSuitePenaltyByPlayer?.[row.id]||0) },
      } : {}),
      ...(spec.id === "color_call" ? {
        colorCall: { hits:Number(s.special?.colorCallHitsByPlayer?.[row.id]||0), darts:Number(s.special?.colorCallDartsByPlayer?.[row.id]||0), wrongColor:Number(s.special?.colorCallWrongColorByPlayer?.[row.id]||0), misses:Number(s.special?.colorCallMissesByPlayer?.[row.id]||0), penaltyPoints:Number(s.special?.colorCallPenaltyByPlayer?.[row.id]||0), perfectVisits:Number(s.special?.colorCallPerfectVisitsByPlayer?.[row.id]||0), bestVisit:Number(s.special?.colorCallBestVisitByPlayer?.[row.id]||0), hitsByColor:{...(s.special?.colorCallHitsByColorByPlayer?.[row.id]||{})} },
      } : {}),
      ...(spec.id === "bim_bam_boum" ? {
        bimBamBoum: { combos:Number(s.special?.bimBamBoumCombosByPlayer?.[row.id]||0), failed:Number(s.special?.bimBamBoumFailedByPlayer?.[row.id]||0), bestStreak:Number(s.special?.bimBamBoumBestStreakByPlayer?.[row.id]||0), superBoom:Number(s.special?.bimBamBoumSuperByPlayer?.[row.id]||0), bonusPoints:Number(s.special?.bimBamBoumBonusByPlayer?.[row.id]||0) },
      } : {}),
      ...(spec.id === "saute_moutons" ? {
        sauteMoutons: { distance:Number(s.special?.sauteMoutonsDistanceByPlayer?.[row.id]||0), leapfrogs:Number(s.special?.sauteMoutonsLeapfrogsByPlayer?.[row.id]||0), bestJump:Number(s.special?.sauteMoutonsBestJumpByPlayer?.[row.id]||0), bullJumps:Number(s.special?.sauteMoutonsBullJumpsByPlayer?.[row.id]||0), position:Number(s.progress?.[row.id]||0) },
      } : {}),
      ...(spec.id === "troupeau_en_danger" ? {
        troupeau: { sheepLeft:Number(s.special?.flockRemainingByPlayer?.[row.id]??s.config?.modeOptions?.flockSize??8), wavesRepelled:Number(s.special?.troupeauWavesRepelledByPlayer?.[row.id]||0), sheepLost:Number(s.special?.troupeauSheepLostByPlayer?.[row.id]||0), sheepSaved:Number(s.special?.troupeauSheepSavedByPlayer?.[row.id]||0), bestDefense:Number(s.special?.troupeauBestDefenseByPlayer?.[row.id]||0), patouActions:Number(s.special?.troupeauPatouActionsByPlayer?.[row.id]||0) },
      } : {}),
      ...(spec.id === "une_ptite_raclette" ? {
        raclette: { served:Number(s.special?.racletteServedByPlayer?.[row.id]||0), matchServed:Number(s.special?.racletteMatchServedByPlayer?.[row.id]||0)+Number(s.special?.racletteServedByPlayer?.[row.id]||0), stock:{cheese:Number(s.special?.racletteStockByPlayer?.[row.id]?.cheese||0),potato:Number(s.special?.racletteStockByPlayer?.[row.id]?.potato||0),charcuterie:Number(s.special?.racletteStockByPlayer?.[row.id]?.charcuterie||0)}, varietyBonus:Number(s.special?.racletteVarietyBonusByPlayer?.[row.id]||0), bullBonus:Number(s.special?.racletteBullBonusByPlayer?.[row.id]||0), missPenalty:Number(s.special?.racletteMissPenaltyByPlayer?.[row.id]||0), bestServe:Number(s.special?.racletteBestServeByPlayer?.[row.id]||0) },
      } : {}),
    }]));
    const series = isFinishedColorVariant(spec.id) ? variantSeriesSnapshot(s, spec.id) : null;
    return {
      id: matchIdRef.current,
      matchId: matchIdRef.current,
      resumeId: matchIdRef.current,
      kind: spec.id,
      mode: spec.id,
      modeId: spec.id,
      sport: "darts",
      status,
      createdAt: s.startedAt,
      updatedAt: Date.now(),
      finishedAt: status === "finished" ? (s.finishedAt || Date.now()) : undefined,
      winnerId: s.winnerId,
      winnerIds,
      winnerTeamId: s.winnerTeamId,
      players: s.players.map((player: any, index: number) => {
        const profile: any = profileById.get(String(player.id)) || player;
        return {
          id: String(player.id),
          name: playerName(profile, index) || String(player.name || `Joueur ${index + 1}`),
          avatarDataUrl: profile?.avatarDataUrl ?? null,
        };
      }),
      game: { mode: spec.id, modeId: spec.id, variantId: s.config?.variantId, engineFamily: s.family, engineVersion: WAVE61_ENGINE_VERSION, resumeRoute: "wave61_play" },
      summary: { mode: spec.id, modeId: spec.id, variantId: s.config?.variantId, family: s.family, winnerId: s.winnerId, winnerIds, winnerTeamId: s.winnerTeamId, finalScores: s.scores, finalProgress: s.progress, health: s.health, lives: s.lives, rankings, playerStats, statsByPlayer: s.statsByPlayer, matchStats, config: s.config, series, mexicain: spec.id === "mexicain" ? { rounds: [...(s.special?.mexicainHistory || [])].map((r:any)=>({round:r.round,target:r.target,contractLabel:r.contractLabel,bonuses:r.bonuses,scores:(r.scores||[]).map((x:any)=>({id:x.id,score:x.score})),losers:[...(r.losers||[])],lifeLoss:r.lifeLoss})), startingLives:s.config?.modeOptions?.progressive === "survival" ? 5 : 3, finalLives:{...s.lives} } : undefined, shoveAPenny: spec.id === "shove_a_penny" ? { ruleSet: s.config?.modeOptions?.ruleSet, endMode: s.config?.modeOptions?.endMode, marksPerBox: s.config?.modeOptions?.marksPerBox || 3, finishOrder: [...(s.special?.shoveFinishOrder || [])], marksByPlayer: { ...(s.special?.shoveMarksByPlayer || {}) } } : undefined, outcome: s.special?.troupeauSoloDefeat ? "defeat" : (status === "finished" ? "victory" : null) },
      resume: { mode: "wave61", modeId: spec.id, variantId: s.config?.variantId, config: s.config, state: cloneWave61State(s), route: "wave61_play", currentThrow: currentThrow.slice(0, 3), multiplier, updatedAt: Date.now() },
      payload: { kind: spec.id, mode: spec.id, modeId: spec.id, variantId: s.config?.variantId, sport: "darts", winnerId: s.winnerId, winnerIds, winnerTeamId: s.winnerTeamId, config: s.config, stateSnapshot: cloneWave61State(s), currentThrow: currentThrow.slice(0, 3), multiplier, visits: s.visits, series, stats: { players: playerStats, match: matchStats } },
    };
  }, [profiles, profileById, spec.id, currentThrow, multiplier]);

  // Serialize checkpoints for this match. Two overlapping IndexedDB upserts
  // (BOT recap then CONTINUER) must never finish in the opposite order.
  const historyWriteQueueRef = React.useRef<Promise<void>>(Promise.resolve());
  const [finalHistorySaveError, setFinalHistorySaveError] = React.useState("");
  const persist = React.useCallback((s: Wave61State, clearDraft = false) => {
    // Une partie n'existe dans l'Historique V4 qu'après sa première volée validée.
    // Les saisies partielles restent enregistrables après cette première volée.
    if (spec.id === "shove_a_penny" && s.phase === "playing" && !(s.visits || []).length) return;
    if (s.phase === "finished" && finishedRef.current) return;
    const record = buildRecord(s, s.phase === "finished" ? "finished" : "in_progress");
    // Committing a visit consumes the draft. The React state setters below are
    // asynchronous, so never store the previous throw in the new leg's resume.
    if (clearDraft) {
      record.resume.currentThrow = [];
      record.resume.multiplier = 1;
      record.payload.currentThrow = [];
      record.payload.multiplier = 1;
    }
    if (s.phase === "finished") finishedRef.current = true;
    historyWriteQueueRef.current = historyWriteQueueRef.current
      .catch(() => undefined)
      .then(() => History.upsert(record))
      .then(() => { if (spec.id === "shove_a_penny" || spec.id === "mexicain") setFinalHistorySaveError(""); })
      .catch((error) => {
        console.warn('[wave61-history] checkpoint save failed', error);
        if (spec.id === "shove_a_penny" || spec.id === "mexicain") {
          if (s.phase === "finished") finishedRef.current = false;
          setFinalHistorySaveError(String((error as Error)?.message || error || "Enregistrement impossible"));
        }
      });
  }, [buildRecord, spec.id]);

  const commit = React.useCallback((next: Wave61State, previous = state) => {
    setUndo((u) => [...u.slice(-39), cloneWave61State(previous)]);

    let committed = next;
    let seriesNotice = "";
    if (isFinishedColorVariant(spec.id) && next.phase === "finished") {
      const series = greenRedSeriesSpec(config);
      if (series.enabled && !next.special?.troupeauSoloDefeat) {
        const winsKey = variantSeriesWinsKey(spec.id);
        const gameIndexKey = variantSeriesGameIndexKey(spec.id);
        const decision = decideWave61SeriesLeg({
          format: String(config?.modeOptions?.seriesFormat || "single"),
          teamMode: config.participantMode === "teams",
          teamByPlayer: config.teamByPlayer || {},
          winnerId: next.winnerId,
          winnerTeamId: next.winnerTeamId,
          previousWins: (previous.special as any)?.[winsKey] || {},
          gameIndex: (previous.special as any)?.[gameIndexKey] || 1,
        });
        const previousWins = decision.wins;
        const winnerKey = decision.winnerKey;
        const matchWon = decision.matchWon;

        if (!matchWon) {
          const fresh = createWave61State(players, spec.id, config);
          fresh.startedAt = previous.startedAt;
          fresh.visits = [...(next.visits || [])];
          fresh.statsByPlayer = JSON.parse(JSON.stringify(next.statsByPlayer || {}));
          const { completedGameIndex, nextGameIndex } = decision;
          fresh.special = {
            ...carryVariantSeriesSpecial(fresh, next, spec.id),
            [winsKey]: previousWins,
            [gameIndexKey]: nextGameIndex,
            // Persist the last pre-win state so UNDO also works after History reload.
            // This snapshot cannot contain itself: a game in progress has no intermission.
            seriesIntermissionUndo: cloneWave61State(previous),
            seriesIntermission: {
              modeId: spec.id,
              seriesLabel: series.label,
              winsTo: series.winsTo,
              winnerKey,
              winnerId: next.winnerId || null,
              winnerTeamId: decision.winnerTeamId,
              winnerName: next.players.find((p:any)=>String(p.id)===String(next.winnerId||""))?.name || "",
              wins: { ...previousWins },
              teamMode: config.participantMode === "teams",
              completedGameIndex,
              nextGameIndex,
              createdAt: Date.now(),
            },
          };
          committed = fresh;
          finishedRef.current = false;
          seriesNotice = `🏁 Manche gagnée · ${series.label} : ${Math.max(...Object.values(previousWins).map((v:any)=>Number(v)||0),0)}/${series.winsTo}`;
        } else {
          committed = cloneWave61State(next);
          committed.special = {
            ...(committed.special || {}),
            [winsKey]: previousWins,
            [gameIndexKey]: Number((previous.special as any)?.[gameIndexKey] || 1),
          };
        }
      }
    }

    const last = next.visits[next.visits.length - 1];
    const recapPlayerId = String(last?.playerId || previous.players?.[previous.activePlayerIndex]?.id || "");
    const recapPlayer:any = profileById.get(recapPlayerId) || previous.players?.find((p:any)=>String(p.id)===recapPlayerId) || null;
    // Pas de popup bloquante pour le Mexicain : la manche et les scores sont
    // visibles dans l'interface dédiée. Les autres modes gardent leur récap.
    if (last && recapPlayerId && shouldShowWave61VisitRecap(spec.id)) {
      const color = spec.id === "green_vs_red" ? String(next.special?.greenRedColorByPlayer?.[recapPlayerId] || previous.special?.greenRedColorByPlayer?.[recapPlayerId] || "GREEN") : spec.id === "black_vs_white" ? String(next.special?.blackWhiteColorByPlayer?.[recapPlayerId] || previous.special?.blackWhiteColorByPlayer?.[recapPlayerId] || "BLACK") : "";
      const tone = spec.id === "green_vs_red" ? (color === "RED" ? GVR_RED : GVR_GREEN) : spec.id === "black_vs_white" ? (color === "WHITE" ? BW_WHITE : BW_BLACK) : accent;
      const beforePenalty = Number(spec.id==="black_vs_white"?previous.special?.blackWhitePenaltyPointsByPlayer?.[recapPlayerId]:previous.special?.greenRedPenaltyByPlayer?.[recapPlayerId] || 0);
      const afterPenalty = Number(spec.id==="black_vs_white"?next.special?.blackWhitePenaltyPointsByPlayer?.[recapPlayerId]:next.special?.greenRedPenaltyByPlayer?.[recapPlayerId] || 0);
      const beforeBonus = Number(previous.special?.greenRedBullBonusByPlayer?.[recapPlayerId] || 0);
      const afterBonus = Number(next.special?.greenRedBullBonusByPlayer?.[recapPlayerId] || 0);
      const beforeTransferGiven = Number(previous.special?.greenRedTransferGivenByPlayer?.[recapPlayerId] || 0);
      const afterTransferGiven = Number(next.special?.greenRedTransferGivenByPlayer?.[recapPlayerId] || 0);
      const beforeTransferReceived = Number(previous.special?.greenRedTransferReceivedByPlayer?.[recapPlayerId] || 0);
      const afterTransferReceived = Number(next.special?.greenRedTransferReceivedByPlayer?.[recapPlayerId] || 0);
      const blackWhiteResult = spec.id === "black_vs_white" ? ([...(next.special?.colorModeHistory || [])].reverse().find((entry:any)=>entry?.mode==="black_vs_white"&&String(entry?.playerId||"")===recapPlayerId)||null) : null;
      const threeColorsResult = spec.id === "three_colors" ? ([...(next.special?.colorModeHistory || [])].reverse().find((entry:any)=>entry?.mode==="three_colors"&&String(entry?.playerId||"")===recapPlayerId)||null) : null;
      const laSuiteResult = spec.id === "la_suite" ? ([...(next.special?.colorModeHistory || [])].reverse().find((entry:any)=>entry?.mode==="la_suite"&&String(entry?.playerId||"")===recapPlayerId)||null) : null;
      const colorCallResult = spec.id === "color_call" ? ([...(next.special?.colorModeHistory || [])].reverse().find((entry:any)=>entry?.mode==="color_call"&&String(entry?.playerId||"")===recapPlayerId)||null) : null;
      const greenRedResult = spec.id === "green_vs_red"
        ? ([...(next.special?.greenRedHistory || [])].reverse().find((entry:any) => String(entry?.playerId || "") === recapPlayerId) || null)
        : null;
      const bimBamBoumResult = spec.id === "bim_bam_boum" ? ([...(next.special?.bimBamBoumHistory || [])].reverse().find((entry:any)=>String(entry?.playerId||"")===recapPlayerId)||null) : null;
      const sauteMoutonsResult = spec.id === "saute_moutons" ? ([...(next.special?.sauteMoutonsHistory || [])].reverse().find((entry:any)=>String(entry?.playerId||"")===recapPlayerId)||null) : null;
      const troupeauResult = spec.id === "troupeau_en_danger" ? ([...(next.special?.troupeauHistory || [])].reverse().find((entry:any)=>String(entry?.playerId||"")===recapPlayerId)||null) : null;
      const racletteResult = spec.id === "une_ptite_raclette" ? ([...(next.special?.racletteHistory || [])].reverse().find((entry:any)=>String(entry?.playerId||"")===recapPlayerId)||null) : null;
      const nextVisitRecap = {
        visitId: last.id,
        playerId: recapPlayerId,
        playerName: playerName(recapPlayer),
        avatar: recapPlayer?.avatarDataUrl || recapPlayer?.avatarUrl || recapPlayer?.avatar || null,
        isBot: isBotProfile(recapPlayer, botIds),
        tone,
        color,
        darts: Array.isArray(last.darts) ? last.darts.slice(0,3) : [],
        visitScore: Number(last.visitScore || 0),
        delta: Number(last.delta || 0),
        hits: Number(last.hits || 0),
        events: Array.isArray(last.events) ? last.events.filter(Boolean) : [],
        targetLabel: last.targetLabel || (spec.id === "three_colors" ? "3 couleurs différentes" : spec.id === "la_suite" ? "3 nombres consécutifs" : spec.id === "color_call" ? `Couleur ${colorCallTarget(previous)}` : spec.id === "bim_bam_boum" ? "BIM → BAM → BOUM" : spec.id === "saute_moutons" ? `Atteindre la case ${Number(config?.modeOptions?.trackLength || config?.goal || 20)}` : spec.id === "troupeau_en_danger" ? "Repousser la vague de loups" : spec.id === "une_ptite_raclette" ? "Servir une nouvelle raclette" : ""),
        scoreBefore: Number(previous.scores?.[recapPlayerId] || 0),
        scoreAfter: Number(next.scores?.[recapPlayerId] || 0),
        progressBefore: Number(previous.progress?.[recapPlayerId] || 0),
        progressAfter: Number(next.progress?.[recapPlayerId] || 0),
        penaltyDelta: Math.max(0, afterPenalty - beforePenalty),
        transferGivenDelta: Math.max(0, afterTransferGiven - beforeTransferGiven),
        transferReceivedDelta: Math.max(0, afterTransferReceived - beforeTransferReceived),
        bonusDelta: Math.max(0, afterBonus - beforeBonus),
        greenRedResult,
        blackWhiteResult,
        threeColorsResult,
        laSuiteResult,
        colorCallResult,
        bimBamBoumResult,
        sauteMoutonsResult,
        troupeauResult,
        racletteResult,
        blackWhiteValidHits: Number(next.special?.blackWhiteValidHitsByPlayer?.[recapPlayerId]||0),
      };
      setVisitRecap(nextVisitRecap);
      if (nextVisitRecap.isBot) {
        // Serializable state only: no React closures / timers in the History snapshot.
        // If the BOT just won a leg, this is saved alongside seriesIntermission.
        committed = cloneWave61State(committed);
        committed.special = {
          ...(committed.special || {}),
          pendingBotVisitRecap: nextVisitRecap,
        };
      }
    }
    if (spec.id === "shove_a_penny") {
      const actorId = String(previous.players[previous.activePlayerIndex]?.id || "");
      const actorName = String(previous.players[previous.activePlayerIndex]?.name || "Joueur");
      const oldMarks = { ...(previous.special?.shoveMarksByPlayer?.[actorId] || {}) };
      const newMarks = { ...(next.special?.shoveMarksByPlayer?.[actorId] || {}) };
      const targets = shoveTargets(shoveRuleSet(previous.config?.modeOptions?.ruleSet));
      const delta = targets.reduce((sum,n) => sum + Math.max(0,Number(newMarks[String(n)] || 0)-Number(oldMarks[String(n)] || 0)),0);
      const completed = targets.filter(n => Number(newMarks[String(n)] || 0)>=Number(previous.config?.modeOptions?.marksPerBox || 3)).length;
      const profile = profileById.get(actorId) as any;
      const avatar = profile?.avatarDataUrl || profile?.avatarUrl || null;
      const giftEvent = (next.visits[next.visits.length-1]?.events || []).find((e:any)=>String(e).includes('surplus'));
      setShoveOverlay({ phase: "after", seq: `${next.startedAt}:${next.turnIndex}:${next.visits.length}:after`, name: actorName,
        avatar, marks: newMarks, previousMarks: oldMarks, ruleSet: shoveRuleSet(previous.config?.modeOptions?.ruleSet),
        message: `${actorName}, ${delta} nouvelle${delta>1?'s':''} marque${delta>1?'s':''}. ${completed} case${completed>1?'s':''} fermée${completed>1?'s':''}. ${giftEvent ? 'Des surplus ont été attribués.' : 'Bien joué !'}` });
    }
    // Keep one non-recursive undo checkpoint across History/Android reloads.
    // A winning BO/FT leg already has seriesIntermissionUndo instead.
    committed = withWave61EightModeUndoCheckpoint(committed, previous);
    setState(committed);
    setCurrentThrow([]);
    setMultiplier(1);
    const mexCompletedRound = spec.id === "mexicain" && Number(next.special?.mexicainHistory?.length || 0) > Number(previous.special?.mexicainHistory?.length || 0)
      ? next.special.mexicainHistory[next.special.mexicainHistory.length - 1] : null;
    const mexRoundNotice = !mexCompletedRound ? "" : !mexCompletedRound.losers?.length
      ? "🇲🇽 ÉGALITÉ GÉNÉRALE · aucune vie perdue"
      : `🇲🇽 ${mexCompletedRound.losers.map((id:string) => next.players.find((p) => p.id === id)?.name || id).join(", ")} : −${mexCompletedRound.lifeLoss} vie(s)`;
    setNotice(seriesNotice || (committed.phase === "finished" ? `🏆 ${next.players.find((p) => p.id === next.winnerId)?.name || "Victoire"} remporte ${spec.label}` : mexRoundNotice || (last?.events || []).join(" · ")));
    playWave61FeedbackTone(wave61ToneForVisit(next, last), wave61SfxEnabled);
    if (awenaCommentaryEnabled && spec.id !== "shove_a_penny" && !hiddenGuide(spec.id)) {
      const comment = buildWave61VisitComment(next, last);
      if (comment && awena?.say) {
        lastVoiceAtRef.current = Date.now();
        void awena.say(comment).catch(() => undefined);
      }
    }
    persist(committed, true);
  }, [state, spec.id, spec.label, config, players, persist, wave61SfxEnabled, awenaCommentaryEnabled, awena, profileById, botIds, accent]);

  const validate = () => {
    if (!currentThrow.length || state.phase !== "playing" || activeIsBot
      || isWave61VisitRecapBlocking(spec.id, visitRecap, state.special?.pendingBotVisitRecap)
      || (spec.id === "shove_a_penny" && shoveOverlay) || state.special?.seriesIntermission) return;
    if (spec.id === "shove_a_penny" && state.config?.modeOptions?.giftTargetRule === "shooter_choice" && shoveGiftCandidates.length > 1) {
      const beforeThrow = cloneWave61State(state);
      beforeThrow.config.modeOptions = { ...(beforeThrow.config.modeOptions || {}), giftRecipientId: shoveActualGiftRecipientId };
      commit(playWave61Visit(beforeThrow, currentThrow.map(uiToGameDart)));
    } else {
      commit(playWave61Visit(state, currentThrow.map(uiToGameDart)));
    }
  };

  const persistedSeriesUndo = state.special?.seriesIntermission?.modeId === spec.id
    && state.special?.seriesIntermissionUndo?.modeId === spec.id
    && state.special?.seriesIntermissionUndo?.phase === "playing"
    ? state.special.seriesIntermissionUndo : null;
  const persistedLastVisitUndo = getWave61EightModeUndoCheckpoint(state);
  const canUndo = undo.length > 0 || !!persistedSeriesUndo || !!persistedLastVisitUndo;
  const doUndo = () => {
    const previousState = undo.length ? undo[undo.length - 1] : (persistedSeriesUndo || persistedLastVisitUndo);
    if (!previousState) return;
    const restored = cloneWave61State(previousState);
    finishedRef.current = false;
    setState(restored);
    setUndo((items) => items.slice(0, -1));
    setCurrentThrow([]);
    setMultiplier(1);
    setVisitRecap(null);
    setShoveOverlay(null);
    shoveAnnouncedTurnRef.current = "";
    setNotice("Dernière volée annulée");
    if (spec.id === "shove_a_penny" && restored.phase === "playing" && !(restored.visits || []).length) {
      // Undo of the FIRST validated visit: remove the now-empty live checkpoint.
      // This deletion is queued after any pending upsert to avoid a phantom
      // "partie en cours" appearing again in History V4 / on another device.
      const matchId = matchIdRef.current;
      // History V4 tombstones are intentionally irreversible for cloud restores.
      // Start a NEW canonical match identity if play resumes after this undo.
      matchIdRef.current = `wave61-${spec.id}-${Date.now()}-${Math.random().toString(36).slice(2,8)}`;
      historyWriteQueueRef.current = historyWriteQueueRef.current
        .catch(() => undefined)
        .then(() => History.remove(matchId))
        .catch((error) => {
          console.warn('[shove-history] removal of empty checkpoint failed', error);
          setNotice("Annulation effectuée, mais la suppression de l'archive vide a échoué.");
        });
    } else {
      persist(restored, true);
    }
  };

  const closeVisitRecap = () => {
    if (visitRecap?.isBot && state.special?.pendingBotVisitRecap) {
      // Release the BOT turn only after an explicit CONTINUER, and persist the
      // acknowledgement so the next reload cannot replay an old modal.
      if (String(state.special.pendingBotVisitRecap.visitId) === String(visitRecap.visitId)) {
        const acknowledged = cloneWave61State(state);
        delete acknowledged.special.pendingBotVisitRecap;
        setState(acknowledged);
        // The first finished record was already written. Allow one final
        // idempotent upsert recording the explicit BOT acknowledgement.
        if (acknowledged.phase === "finished") finishedRef.current = false;
        persist(acknowledged, true);
      }
    }
    setVisitRecap(null);
  };

  const continueSeries = () => {
    if (!state.special?.seriesIntermission || state.phase !== "playing") return;
    const next = cloneWave61State(state);
    const nextIndex = Number(next.special?.seriesIntermission?.nextGameIndex || next.special?.[variantSeriesGameIndexKey(spec.id)] || 1);
    if (next.special) {
      delete next.special.seriesIntermission;
      delete next.special.seriesIntermissionUndo;
    }
    setVisitRecap(null);
    setCurrentThrow([]);
    setMultiplier(1);
    setNotice(`🎯 Manche ${nextIndex} · ${greenRedSeriesSpec(next).label}`);
    setState(next);
    persist(next, true);
  };

  React.useEffect(() => {
    if (!visitRecap || visitRecap.isBot) return;
    const timer = window.setTimeout(() => setVisitRecap((current:any) => current?.visitId === visitRecap.visitId ? null : current), isFinishedColorVariant(spec.id) ? 5000 : 3000);
    return () => window.clearTimeout(timer);
  }, [visitRecap?.visitId, visitRecap?.isBot, spec.id]);

  React.useEffect(() => {
    if (!activeIsBot || state.phase === "finished"
      || isWave61VisitRecapBlocking(spec.id, visitRecap, state.special?.pendingBotVisitRecap)
      || (spec.id === "shove_a_penny" && shoveOverlay) || state.special?.seriesIntermission) return;
    let cancelled = false;
    const scheduledPlayerId = String(activePlayer?.id || "");
    const timer = window.setTimeout(() => {
      if (cancelled || botBusy.current) return;
      botBusy.current = true;
      try {
        const botDifficulty = resolveBotGameDifficulty(activeProfile, "normal");
        const generated = pickWave61BotDarts(state, botDifficulty, resolveBotStars(activeProfile));
        const botDarts = Array.isArray(generated) && generated.length
          ? generated.slice(0, 3)
          : ([{ bed: "MISS" }, { bed: "MISS" }, { bed: "MISS" }] as any);
        commit(playWave61Visit(state, botDarts));
      } catch (error) {
        console.error("[Wave61][BOT] turn failed", { modeId: spec.id, playerId: scheduledPlayerId, error });
        try {
          commit(playWave61Visit(state, [{ bed: "MISS" }, { bed: "MISS" }, { bed: "MISS" }] as any));
        } catch (fallbackError) {
          console.error("[Wave61][BOT] fallback turn failed", { modeId: spec.id, playerId: scheduledPlayerId, error: fallbackError });
          setNotice("BOT : impossible de jouer cette volée. Tour débloqué au prochain rafraîchissement.");
        }
      } finally {
        botBusy.current = false;
      }
    }, 620);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      // Important pour React StrictMode : le premier montage est immédiatement
      // nettoyé en développement. Le verrou ne doit jamais survivre à ce cleanup.
      botBusy.current = false;
    };
  }, [state, activeIsBot, activePlayer?.id, activeProfile, config.botLevel, spec.id, commit, visitRecap, shoveOverlay?.seq, state.special?.seriesIntermission]);

  React.useEffect(() => { if (state.phase === "playing") persist(state); }, []);

  // Reprise Wave61 exacte : même les fléchettes déjà saisies mais pas encore validées
  // sont enregistrées. Toutes les pages Wave61 profitent de ce garde-fou.
  React.useEffect(() => {
    if (state.phase !== "playing") return;
    const timer = window.setTimeout(() => persist(state), 120);
    return () => window.clearTimeout(timer);
  }, [currentThrow, multiplier, state, persist]);

  React.useEffect(() => {
    setMemoryReveal(false);
    if (memoryTimerRef.current) window.clearTimeout(memoryTimerRef.current);
    return () => { if (memoryTimerRef.current) window.clearTimeout(memoryTimerRef.current); };
  }, [activePlayer?.id, state.roundIndex]);

  React.useEffect(() => {
    if (adviceTimerRef.current) window.clearTimeout(adviceTimerRef.current);
    if (adviceSpeechTimerRef.current) window.clearTimeout(adviceSpeechTimerRef.current);
    if (!targetAdviceEnabled || state.phase !== "playing" || activeIsBot) {
      setAdviceText("");
      return;
    }
    const adviceKey = `${spec.id}:${state.turnIndex}:${state.roundIndex}:${activePlayer?.id || ""}`;
    if (lastAdviceKeyRef.current === adviceKey) return;
    lastAdviceKeyRef.current = adviceKey;
    const advice = spec.id === "shove_a_penny"
      ? (shoveRule === "traditional"
        ? "Choisis librement une case de 1 à 9 encore ouverte. Trois marques ferment une case ; une marque de victoire doit être obtenue par toi-même."
        : "Ferme la case " + (shoveCurrentTarget === 25 ? "BULL" : shoveCurrentTarget ?? "finale") + " avant de passer à la suivante.")
      : (hiddenGuide(spec.id)?.[0] || buildWave61Advice(state));
    if (!advice) return;
    setAdviceText(advice);
    playWave61FeedbackTone("turn", wave61SfxEnabled);
    if (spec.id !== "shove_a_penny") adviceTimerRef.current = window.setTimeout(() => setAdviceText(""), 3000);
    if (awenaCommentaryEnabled && awena?.say && spec.id !== "shove_a_penny") {
      const elapsed = Date.now() - lastVoiceAtRef.current;
      const delay = Math.max(220, 1650 - Math.max(0, elapsed));
      adviceSpeechTimerRef.current = window.setTimeout(() => {
        lastVoiceAtRef.current = Date.now();
        void awena.say(advice).catch(() => undefined);
      }, delay);
    }
    return () => {
      if (adviceTimerRef.current) window.clearTimeout(adviceTimerRef.current);
      if (adviceSpeechTimerRef.current) window.clearTimeout(adviceSpeechTimerRef.current);
    };
  }, [spec.id, state.turnIndex, state.roundIndex, state.phase, activePlayer?.id, activeIsBot, targetAdviceEnabled, awenaCommentaryEnabled, wave61SfxEnabled]);

  React.useEffect(() => {
    return () => {
      if (adviceTimerRef.current) window.clearTimeout(adviceTimerRef.current);
      if (adviceSpeechTimerRef.current) window.clearTimeout(adviceSpeechTimerRef.current);
    };
  }, []);

  React.useEffect(() => {
    if (spec.id !== "luciole" || state.phase !== "playing") return;
    setLucioleReveal(true);
    if (lucioleTimerRef.current) window.clearTimeout(lucioleTimerRef.current);
    const revealMs = Math.max(500, Number(config?.modeOptions?.revealMs || 1600));
    lucioleTimerRef.current = window.setTimeout(() => setLucioleReveal(false), revealMs);
    return () => { if (lucioleTimerRef.current) window.clearTimeout(lucioleTimerRef.current); };
  }, [spec.id, activePlayer?.id, state.turnIndex, state.phase]);

  function revealMemory() {
    setMemoryReveal(true);
    if (memoryTimerRef.current) window.clearTimeout(memoryTimerRef.current);
    const previewMs = Math.max(500, Number(config?.modeOptions?.previewMs || 2000));
    memoryTimerRef.current = window.setTimeout(() => setMemoryReveal(false), previewMs);
  }

  function replay() {
    matchIdRef.current = `wave61-${spec.id}-${Date.now()}-${Math.random().toString(36).slice(2,8)}`;
    finishedRef.current = false;
    setUndo([]);
    setNotice("");
    setAdviceText("");
    setVisitRecap(null);
    setShoveOverlay(null);
    shoveAnnouncedTurnRef.current = "";
    lastAdviceKeyRef.current = "";
    setCurrentThrow([]);
    setMultiplier(1);
    setState(createWave61State(players, spec.id, config));
  }

  const retryFinalHistorySave = () => {
    finishedRef.current = false;
    persist(state, true);
  };
  const roundLabel = spec.id === "shove_a_penny" && String(state.config?.modeOptions?.endMode || "first_finish") !== "fixed_rounds" ? state.roundIndex + 1 : Math.min(config.rounds, state.roundIndex + 1);
  const teamMode = config.participantMode === "teams";

  const renderModeSpecificPanel = () => <>
    {spec.id === "align_4" ? <Align4Board state={state} accent={accent} /> : null}
    {spec.id === "demineur" ? <MineBoard state={state} accent={accent} /> : null}
    {spec.id === "codebreaker" ? <CodebreakerPanel state={state} accent={accent} /> : null}
    {spec.id === "face_mystere" ? <FaceMysterePanel state={state} accent={accent} /> : null}
    {spec.id === "colin_maillard" ? <ColinBoard state={state} accent={accent} reveal={memoryReveal} onReveal={revealMemory} previewMs={config?.modeOptions?.previewMs || 2000} /> : null}
    {spec.id === "replicat" ? <ReplicatPanel state={state} accent={accent} /> : null}
    {spec.id === "double_down" ? <DoubleDownPanel state={state} accent={accent} target={target} /> : null}
    {spec.id === "nine_dart_century" ? <CenturyPanel state={state} accent={accent} /> : null}
    {spec.id === "green_vs_red" ? <GreenRedPanel state={state} /> : spec.id === "black_vs_white" ? <BlackWhitePanel state={state} currentThrow={currentThrow} /> : spec.id === "three_colors" ? <ThreeColorsPanel state={state} currentThrow={currentThrow} accent={accent} /> : spec.id === "la_suite" ? <LaSuitePanel state={state} currentThrow={currentThrow} accent={accent} /> : spec.id === "color_call" ? <ColorCallPanel state={state} currentThrow={currentThrow} accent={accent} /> : null}
    {spec.id === "bim_bam_boum" ? <BimBamBoumPanel state={state} currentThrow={currentThrow} accent={accent} /> : spec.id === "saute_moutons" ? <SauteMoutonsPanel state={state} currentThrow={currentThrow} accent={accent} /> : spec.id === "troupeau_en_danger" ? <TroupeauDangerPanel state={state} currentThrow={currentThrow} accent={accent} /> : spec.id === "une_ptite_raclette" ? <RaclettePanel state={state} currentThrow={currentThrow} accent={accent} /> : null}
    {spec.id === "hi_score" ? <HiScorePanel state={state} accent={accent} /> : null}
    {spec.id === "sniper" ? <SniperPanel state={state} accent={accent} /> : null}
    {spec.id === "luciole" ? <LuciolePanel state={state} accent={accent} reveal={lucioleReveal} /> : null}
    {spec.id === "golden_dart" ? <GoldenDartPanel state={state} accent={accent} /> : null}
    {spec.id === "final_buzzer" ? <FinalBuzzerPanel state={state} accent={accent} /> : null}
    {spec.id === "jackpot" ? <JackpotPanel state={state} accent={accent} /> : null}
    {spec.id === "mafia" ? <MafiaPanel state={state} accent={accent} /> : null}
    {spec.id === "tug_rush" ? <TugRushPanel state={state} accent={accent} /> : null}
    {spec.id === "un_deux_trois_soleil" ? <SoleilPanel state={state} accent={accent} /> : null}
    {spec.id === "chat_souris" ? <ChatSourisPanel state={state} accent={accent} /> : null}
    {spec.id === "maze_chase" ? <MazeChasePanel state={state} accent={accent} /> : null}
    {spec.id === "chien_chat" ? <ChienChatPanel state={state} accent={accent} /> : null}
    {spec.id === "roller_coaster" ? <RollerCoasterPanel state={state} accent={accent} /> : null}
    {spec.id === "athletisme" ? <AthleticsPanel state={state} accent={accent} /> : null}
    {spec.id === "chute_libre" ? <FreefallPanel state={state} accent={accent} /> : null}
    {spec.id === "tyrolien" ? <TyrolienPanel state={state} accent={accent} /> : null}
    {spec.id === "saut_a_la_corde" ? <JumpRopePanel state={state} accent={accent} /> : null}
    {spec.id === "heist_180" ? <Heist180Panel state={state} accent={accent} /> : null}
    {spec.id === "escape_game" ? <EscapeGamePanel state={state} accent={accent} /> : null}
    {spec.id === "objectif_lune" ? <ObjectifLunePanel state={state} accent={accent} /> : null}
    {spec.id === "hollywood" ? <HollywoodPanel state={state} accent={accent} /> : null}
    {spec.id === "calendrier_maya" ? <MayaPanel state={state} accent={accent} /> : null}
    {spec.id === "pyramides" ? <PyramidesPanel state={state} accent={accent} /> : null}
    {spec.id === "draco_spheres" ? <DracoSpheresPanel state={state} accent={accent} /> : null}
    {spec.id === "mythologie" ? <MythologiePanel state={state} accent={accent} /> : null}
    {spec.id === "jardinier" ? <JardinierPanel state={state} accent={accent} /> : null}
    {spec.id === "microscopia" ? <MicroscopiaPanel state={state} accent={accent} /> : null}
    {spec.id === "disjoncte" ? <DisjonctePanel state={state} accent={accent} /> : null}
    {spec.id === "petit_bac" ? <PetitBacPanel state={state} accent={accent} /> : null}
    {spec.id === "mexicain" ? <MexicainPanel state={state} accent={accent} /> : null}
    {spec.id === "hot_potato" ? <HotPotatoPanel state={state} accent={accent} /> : null}
    {spec.id === "zombie_siege" ? <ZombieSiegePanel state={state} accent={accent} /> : null}
    {spec.id === "le_loup" ? <LoupPanel state={state} accent={accent} /> : null}
    {spec.id === "eperviers" ? <EperviersPanel state={state} accent={accent} /> : null}
    {spec.id === "ballon_prisonnier" ? <DodgeballPanel state={state} accent={accent} /> : null}
    {spec.id === "iceberg" ? <IcebergPanel state={state} accent={accent} /> : null}
    {spec.id === "jurassic_dart" ? <JurassicPanel state={state} accent={accent} /> : null}
    {spec.id === "apocalypse" ? <ApocalypsePanel state={state} accent={accent} /> : null}
    {spec.id === "mistigri" ? <MistigriPanel state={state} accent={accent} /> : null}
    {spec.id === "radin" ? <RadinPanel state={state} accent={accent} /> : null}
    {spec.id === "corbeau_renard" ? <CorbeauRenardPanel state={state} accent={accent} /> : null}
    {spec.id === "darts_impossible" ? <DartsImpossiblePanel state={state} accent={accent} /> : null}
    {spec.id === "knockback" ? <KnockbackPanel state={state} accent={accent} /> : null}
    {spec.id === "spartacus" ? <SpartacusPanel state={state} accent={accent} /> : null}
    {spec.id === "cosmo_knights" ? <CosmoKnightsPanel state={state} accent={accent} /> : null}
    {spec.id === "vikings" ? <VikingsPanel state={state} accent={accent} /> : null}
    {spec.id === "black_flag" ? <BlackFlagPanel state={state} accent={accent} /> : null}
    {spec.id === "menhir_mayhem" ? <MenhirMayhemPanel state={state} accent={accent} /> : null}
    {spec.id === "attila" ? <AttilaPanel state={state} accent={accent} /> : null}
    {spec.id === "poseidon" ? <PoseidonPanel state={state} accent={accent} /> : null}
    {spec.id === "cheval_de_troie" ? <ChevalTroiePanel state={state} accent={accent} /> : null}
    {spec.id === "sabaudia_dauphine" ? <SabaudiaDauphinePanel state={state} accent={accent} /> : null}
    {spec.id === "galaxies" ? <GalaxiesPanel state={state} accent={accent} /> : null}
    {spec.id === "mont_blanc" ? <MontBlancPanel state={state} accent={accent} /> : null}
    {spec.id === "everest" ? <EverestPanel state={state} accent={accent} /> : null}
    {spec.id === "summit_14" ? <Summit14Panel state={state} accent={accent} /> : null}
  </>;


  const isClassicFive = classicFiveMode;

  const classicObjective = (() => {
    if (spec.id === "double_down") return target?.label || "Contrat du round";
    if (spec.id === "nine_dart_century") return "100 en 9 fléchettes";
    if (spec.id === "shove_a_penny") return shoveCurrentTarget === null ? "TOUTES LES CASES FERMÉES" : shoveRule === "traditional" ? "1 À 9 · ORDRE LIBRE" : "Fermer " + (shoveCurrentTarget === 25 ? "BULL" : shoveCurrentTarget);
    if (spec.id === "green_vs_red") return target?.label || "D/T du numéro courant · finale BULL";
    if (spec.id === "black_vs_white") return "Jouer uniquement les secteurs de sa piste";
    if (spec.id === "three_colors") return "Obtenir 3 couleurs différentes";
    if (spec.id === "la_suite") return "Composer 3 nombres consécutifs";
    if (spec.id === "color_call") return `Toucher la couleur ${colorCallTarget(state)}`;
    if (spec.id === "hi_score") return "Faire le plus gros score";
    return target?.label || "Objectif";
  })();

  const classicInputHeight = isFinishedColorVariant(spec.id)
    ? (viewportH > 0 && viewportH < 700 ? "268px" : viewportH > 0 && viewportH < 840 ? "282px" : "294px")
    : spec.id === "shove_a_penny" && config.scoreInputMethod === "target"
      ? (viewportH > 0 && viewportH < 700 ? "clamp(252px,37dvh,300px)" : "clamp(274px,37dvh,329px)")
      : viewportH > 0 && viewportH < 700
        ? "clamp(265px,39dvh,315px)"
        : "clamp(290px,41dvh,355px)";

  const renderClassicQuickModal = () => {
    if (!quickPanel) return null;
    if (spec.id === "shove_a_penny" && quickPanel === "shove_objective") return <ShoveObjectivesModal
      name={String(activePlayer?.name || 'Joueur')} marks={shoveProjectedMarks} marksPerBox={shoveMarksPerBox}
      ruleSet={shoveRule} round={roundLabel} maxRounds={String(state.config?.modeOptions?.endMode || "first_finish") === "fixed_rounds" ? config.rounds : 0} advice={shoveAdviceText}
      accent={accent} config={state.config} onClose={()=>setQuickPanel(null)}
      onConfigure={()=>{setQuickPanel(null);go?.("wave61_config",{gameId:spec.id});}} />;
    const titles: Record<string,string> = {
      rules: "RÈGLES DU MODE",
      settings: "RÉGLAGES DE LA PARTIE",
      players: "LISTE DES JOUEURS",
      history: "LOGS · ACTIONS",
      ranking: "CLASSEMENT LIVE",
      stats: "STATISTIQUES DE LA PARTIE",
      objective: "OBJECTIFS DÉTAILLÉS",
      situation: "SITUATION DE PARTIE",
      shove_marks: "TABLEAU DE MARQUES",
      shove_advice: "CONSEIL AWENA",
    };
    const optionRows = Object.entries(config?.modeOptions || {});
    return <div
      role="dialog"
      aria-modal="true"
      aria-label={titles[quickPanel] || "Informations"}
      onClick={() => setQuickPanel(null)}
      style={{ position:"fixed", inset:0, zIndex:1200, background:"rgba(0,0,0,.76)", backdropFilter:"blur(8px)", display:"grid", placeItems:"center", padding:14 }}
    >
      <div onClick={(e)=>e.stopPropagation()} style={{ width:"min(560px,96vw)", maxHeight:"78dvh", overflow:"auto", borderRadius:20, border:`1px solid ${accent}66`, background:"linear-gradient(155deg,rgba(14,18,29,.99),rgba(5,7,13,.99))", boxShadow:`0 22px 70px rgba(0,0,0,.7),0 0 34px ${accent}20`, padding:13 }}>
        {spec.id === "shove_a_penny" ? (
          <ShoveFloatingHeader
            title={titles[quickPanel] || "INFORMATIONS"}
            accent={accent}
            onClose={() => setQuickPanel(null)}
          />
        ) : (
          <div style={{ display:"grid", gridTemplateColumns:"minmax(0,1fr) 38px", gap:8, alignItems:"center" }}>
            <div><div style={{ color:accent, fontSize:9, fontWeight:1100, letterSpacing:1.05 }}>{titles[quickPanel]}</div><div style={{ marginTop:2, color:"#fff", fontSize:16, fontWeight:1100 }}>{spec.label}</div></div>
            <button type="button" onClick={()=>setQuickPanel(null)} aria-label="Fermer" style={{ width:38, height:38, borderRadius:12, border:"1px solid rgba(255,255,255,.12)", background:"rgba(255,255,255,.04)", color:"#fff", fontSize:18, cursor:"pointer" }}>×</button>
          </div>
        )}

        {quickPanel === "rules" ? <div style={{ marginTop:12, display:"grid", gap:9 }}>
          <div style={{ ...panelStyle(accent+"44"), padding:11, color:"#e9edf7", fontSize:11.5, lineHeight:1.55 }}>{familyRules(spec,preset)}</div>
          {dedicatedPlayHint ? <div style={{ ...panelStyle("rgba(255,255,255,.09)"), padding:10, color:SOFT, fontSize:10.5, lineHeight:1.45 }}>{dedicatedPlayHint}</div> : null}
        </div> : null}

        {quickPanel === "settings" ? <div style={{ marginTop:12, display:"grid", gap:6 }}>
          <div style={{ display:"grid", gridTemplateColumns:"repeat(3,minmax(0,1fr))", gap:6 }}>
            <div style={{ ...panelStyle(accent+"35"), padding:8, textAlign:"center" }}><div style={{ color:accent, fontSize:15, fontWeight:1150 }}>{config.rounds}</div><div style={{ color:SOFT, fontSize:7.5, fontWeight:950 }}>ROUNDS</div></div>
            <div style={{ ...panelStyle(accent+"35"), padding:8, textAlign:"center" }}><div style={{ color:accent, fontSize:15, fontWeight:1150 }}>{state.players.length}</div><div style={{ color:SOFT, fontSize:7.5, fontWeight:950 }}>JOUEURS</div></div>
            <div style={{ ...panelStyle(accent+"35"), padding:8, textAlign:"center" }}><div style={{ color:accent, fontSize:15, fontWeight:1150 }}>{String(config.difficulty || "normal").toUpperCase()}</div><div style={{ color:SOFT, fontSize:7.5, fontWeight:950 }}>DIFFICULTÉ</div></div>
          </div>
          {optionRows.length ? optionRows.map(([key,value]:any)=><div key={key} style={{ display:"grid", gridTemplateColumns:"minmax(0,1fr) auto", gap:10, padding:"8px 4px", borderBottom:"1px solid rgba(255,255,255,.06)", alignItems:"center" }}><span style={{ color:"#dfe4ef", fontSize:10, fontWeight:850 }}>{String(key).replace(/([A-Z])/g," $1").toUpperCase()}</span><b style={{ color:accent, fontSize:10 }}>{typeof value==="boolean"?(value?"ON":"OFF"):String(value)}</b></div>) : <div style={{ color:SOFT, fontSize:10.5 }}>Aucun réglage avancé pour cette partie.</div>}
        </div> : null}

        {quickPanel === "objective" && isColorDuelMode(spec.id) ? <div style={{ marginTop:12, display:"grid", gap:8 }}>
          {(() => {
            const id=String(activePlayer?.id||"");
            if(spec.id==="black_vs_white"){const color=String(state.special?.blackWhiteColorByPlayer?.[id]||"BLACK");const tone=color==="WHITE"?BW_WHITE:BW_BLACK;const path=color==="WHITE"?BW_WHITE_PATH:BW_BLACK_PATH;return <><div style={{...panelStyle(tone+"55"),padding:12,textAlign:"center"}}><div style={{color:tone,fontSize:9,fontWeight:1100}}>PISTE {color==="WHITE"?"BLANCHE":"NOIRE"}</div><div style={{color:"#fff",fontSize:17,fontWeight:1200,marginTop:6}}>{path.join(" · ")}</div><div style={{color:SOFT,fontSize:9.5,marginTop:5}}>Score {Number(state.scores?.[id]||0)}</div></div><div style={{...panelStyle("rgba(255,255,255,.10)"),padding:11,color:"#dce2ed",fontSize:10.5,lineHeight:1.55}}>Les simples de ta piste marquent leur numéro. Les D/T, BULL, erreurs et MISS suivent les pénalités/bonus définis en configuration.</div></>;}
            const color=String(state.special?.greenRedColorByPlayer?.[id]||"GREEN");
            const tone=color==="RED"?GVR_RED:GVR_GREEN;
            const path=color==="RED"?GVR_RED_PATH:GVR_GREEN_PATH;
            const step=Math.min(10,Number(state.special?.greenRedStepByPlayer?.[id]||0));
            const bull=String(config?.modeOptions?.bullRule||"classic");
            const targetLabel=step>=10?(bull==="color_lock"?(color==="GREEN"?"BULL 25":"BULL 50"):"BULL"):`D/T ${path[step]}`;
            return <><div style={{...panelStyle(tone+"55"),padding:12,textAlign:"center",display:"grid",justifyItems:"center",gap:8}}><div style={{color:tone,fontSize:9,fontWeight:1100,letterSpacing:.8}}>PISTE ACTUELLE · {String(config?.modeOptions?.matchFormat || "duel") === "teams" ? (color === "GREEN" ? "TEAM VERTE" : "TEAM ROUGE") : color}</div><div style={{color:"#fff",fontSize:24,fontWeight:1200,lineHeight:1}}>{targetLabel}</div><GreenRedTargetBoard color={color as any} step={step} bullRule={bull} size={168} label={targetLabel} /><div style={{color:SOFT,fontSize:9.5}}>Étape {step+1}/11 · Score {Number(state.scores?.[id]||0)}</div></div><div style={{...panelStyle("rgba(255,255,255,.10)"),padding:11,color:"#dce2ed",fontSize:10.5,lineHeight:1.55}}>La cible est volontairement grisée pour mieux lire l'objectif du joueur. Seules les couronnes DOUBLE et TRIPLE de la valeur courante restent colorées et entourées. Le numéro actif reprend la couleur du joueur. À l'étape finale : {bull==="color_lock"?"BULL DE COULEUR — Vert = BULL 25, Rouge = BULL 50.":bull==="color_bonus"?"BULL BONUS — BULL 25 et BULL 50 sont valables ; celui de ta couleur reçoit le bonus configuré.":"CLASSIQUE — BULL 25 et BULL 50 sont valables."}</div></>;
          })()}
        </div> : null}

        {quickPanel === "situation" && isColorDuelMode(spec.id) ? <div style={{ marginTop:12 }}>
          {spec.id==="black_vs_white"?<BlackWhiteSituationPanel state={state} profiles={profiles}/>:<GreenRedSituationPanel state={state} profiles={profiles} />}
        </div> : null}

        {quickPanel === "objective" && spec.id === "three_colors" ? <div style={{marginTop:12,display:"grid",gap:8}}><div style={{...panelStyle(accent+"55"),padding:12,textAlign:"center"}}><div style={{color:accent,fontSize:9,fontWeight:1100}}>OBJECTIF DE LA VOLÉE</div><div style={{color:"#fff",fontSize:22,fontWeight:1200,marginTop:4}}>3 COULEURS DIFFÉRENTES</div><div style={{display:"flex",justifyContent:"center",gap:7,marginTop:8}}>{["BLACK","WHITE","GREEN","RED"].map(c=><span key={c} style={{width:17,height:17,borderRadius:999,background:THREE_COLORS_TONES[c],border:"1px solid rgba(255,255,255,.3)"}}/>)}</div></div><div style={{...panelStyle("rgba(255,255,255,.10)"),padding:11,color:"#dce2ed",fontSize:10.5,lineHeight:1.55}}>Les 3 fléchettes doivent former trois couleurs différentes. Score : {String(config?.modeOptions?.scoreMode||"real")==="base"?"somme des numéros sans multiplicateur":"valeur réelle des impacts"}. {String(config?.modeOptions?.bullColors||"colors")==="colors"?"BULL 25 = VERT et BULL 50 = ROUGE.":"Les Bulls sont neutres et ne peuvent pas compléter la combinaison."}</div></div> : null}
        {quickPanel === "objective" && spec.id === "la_suite" ? <div style={{marginTop:12,display:"grid",gap:8}}><div style={{...panelStyle(accent+"55"),padding:12,textAlign:"center"}}><div style={{color:accent,fontSize:9,fontWeight:1100}}>OBJECTIF DE LA VOLÉE</div><div style={{color:"#fff",fontSize:22,fontWeight:1200,marginTop:4}}>3 NOMBRES CONSÉCUTIFS</div><div style={{color:SOFT,fontSize:10,marginTop:6}}>{String(config?.modeOptions?.sequenceOrder||"any")==="ascending"?"Ordre strict croissant":"Ordre libre dans la volée"}</div></div></div> : null}
        {quickPanel === "objective" && spec.id === "color_call" ? <div style={{marginTop:12,display:"grid",gap:8}}><div style={{...panelStyle((THREE_COLORS_TONES[colorCallTarget(state)]||accent)+"55"),padding:12,textAlign:"center"}}><div style={{color:THREE_COLORS_TONES[colorCallTarget(state)]||accent,fontSize:9,fontWeight:1100}}>COULEUR APPELÉE</div><div style={{color:"#fff",fontSize:24,fontWeight:1200,marginTop:4}}>{colorCallTarget(state)}</div><div style={{width:34,height:34,borderRadius:999,background:THREE_COLORS_TONES[colorCallTarget(state)]||accent,margin:"8px auto 0",border:"2px solid rgba(255,255,255,.28)"}}/></div></div> : null}
        {quickPanel === "objective" && spec.id === "bim_bam_boum" ? <div data-bim-objective-modal="1" style={{marginTop:12,display:"grid",gap:8}}><div style={{...panelStyle("#ff9f2f55"),padding:12,textAlign:"center"}}><div style={{color:"#ffb24c",fontSize:9,fontWeight:1100}}>COMBO À CONSTRUIRE</div><div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:6,marginTop:8}}>{["BIM · SIMPLE","BAM · DOUBLE","BOUM · TRIPLE"].map((x,i)=><div key={x} style={{padding:"9px 4px",borderRadius:10,border:"1px solid rgba(255,170,70,.28)",background:i===2?"rgba(255,120,40,.12)":"rgba(255,255,255,.03)",color:i===2?"#ffd24b":"#fff",fontSize:9,fontWeight:1100}}>{x}</div>)}</div><div style={{color:SOFT,fontSize:9.5,marginTop:8}}>Même secteur en règle classique · SUPER BOUM selon la configuration.</div></div></div> : null}
        {quickPanel === "objective" && spec.id === "saute_moutons" ? <div data-saute-objective-modal="1" style={{marginTop:12,display:"grid",gap:8}}><div style={{...panelStyle("#8be86f55"),padding:12,textAlign:"center"}}><div style={{color:"#8be86f",fontSize:9,fontWeight:1100}}>COURSE DU TROUPEAU</div><div style={{color:"#fff",fontSize:22,fontWeight:1200,marginTop:4}}>ATTEINDRE LA CASE {Math.max(6,Number(config?.modeOptions?.trackLength??config?.goal??20))}</div><div style={{display:"grid",gridTemplateColumns:"repeat(5,1fr)",gap:5,marginTop:9}}>{[["S",1],["D",2],["T",3],["B25",Number(config?.modeOptions?.bull25Jump??4)],["B50",Number(config?.modeOptions?.bull50Jump??6)]].map(([k,v]:any)=><div key={k} style={{borderRadius:9,border:"1px solid rgba(139,232,111,.28)",padding:"7px 2px",background:"rgba(139,232,111,.07)"}}><b style={{display:"block",color:"#8be86f",fontSize:10}}>+{v}</b><span style={{color:SOFT,fontSize:7}}>{k}</span></div>)}</div><div style={{color:SOFT,fontSize:9.5,marginTop:8}}>Dépasser un adversaire déclenche le bonus saute-mouton configuré.</div></div></div> : null}
        {quickPanel === "objective" && spec.id === "troupeau_en_danger" ? <div data-troupeau-objective-modal="1" style={{marginTop:12,display:"grid",gap:8}}><div style={{...panelStyle("#ff7b6355"),padding:12,textAlign:"center"}}><div style={{color:"#ff8f78",fontSize:9,fontWeight:1100}}>MISSION DE DÉFENSE</div><div style={{color:"#fff",fontSize:21,fontWeight:1200,marginTop:4}}>PROTÉGER {Math.max(1,Number(config?.modeOptions?.flockSize??8))} MOUTONS</div><div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:6,marginTop:9}}><div style={{borderRadius:10,padding:9,border:"1px solid rgba(255,255,255,.1)",background:"rgba(255,255,255,.03)"}}><b style={{color:"#ffd24b",fontSize:10}}>🐕 PATOU</b><div style={{color:SOFT,fontSize:8,marginTop:3}}>BULL : +{Number(config?.modeOptions?.patouPower??10)} défense</div></div><div style={{borderRadius:10,padding:9,border:"1px solid rgba(255,255,255,.1)",background:"rgba(255,255,255,.03)"}}><b style={{color:"#9fd7ff",fontSize:10}}>🧑‍🌾 BERGER</b><div style={{color:SOFT,fontSize:8,marginTop:3}}>DBULL : sauvetage {config?.modeOptions?.shepherdSave===false?"OFF":"ON"}</div></div></div><div style={{color:SOFT,fontSize:9.5,marginTop:8}}>Chaque volée doit produire assez de défense pour repousser la pression de la meute.</div></div></div> : null}
        {quickPanel === "objective" && spec.id === "une_ptite_raclette" ? <div data-raclette-objective-modal="1" style={{marginTop:12,display:"grid",gap:8}}><div style={{...panelStyle("#f4b24f55"),padding:12,textAlign:"center"}}><div style={{color:"#f4c15d",fontSize:9,fontWeight:1100}}>SERVICE À TABLE</div><div style={{color:"#fff",fontSize:21,fontWeight:1200,marginTop:4}}>SERVIR {Math.max(1,Number(config?.goal||3))} RACLETTES</div><div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:6,marginTop:9}}>{[["🧀",Number(config?.modeOptions?.recipeCheese??6),"FROMAGE"],["🥔",Number(config?.modeOptions?.recipePotato??3),"PDT"],["🥓",Number(config?.modeOptions?.recipeCharcuterie??3),"CHARCUT."]].map(([icon,v,label]:any)=><div key={label} style={{borderRadius:10,padding:8,border:"1px solid rgba(244,178,79,.28)",background:"rgba(244,178,79,.08)"}}><b style={{display:"block",color:"#f4b24f",fontSize:14}}>{icon} × {v}</b><span style={{color:SOFT,fontSize:7.4}}>{label}</span></div>)}</div><div style={{color:SOFT,fontSize:9.2,marginTop:8}}>1/4/7/10/13/16/19 = fromage · 2/5/8/11/14/17/20 = pommes de terre · 3/6/9/12/15/18 = charcuterie. Bulls : coup de chaud bonus.</div></div></div> : null}

        {quickPanel === "ranking" ? <div data-seven-mode-ranking="1" style={{ marginTop:12, display:"grid", gap:6 }}>
          {[...(state.players||[])].map((p:any)=>({p,meta:quickModeMeta(state,spec.id,String(p.id),accent)})).sort((a:any,b:any)=>spec.id==="shove_a_penny" ? rankShovePlayers(state).indexOf(String(a.p.id))-rankShovePlayers(state).indexOf(String(b.p.id)) : Number(b.meta.rank||0)-Number(a.meta.rank||0)).map(({p,meta}:any,i:number)=><div key={p.id} style={{display:"grid",gridTemplateColumns:"30px minmax(0,1fr) auto",gap:8,alignItems:"center",padding:"8px 9px",borderRadius:12,border:`1px solid ${meta.tone}45`,background:"rgba(255,255,255,.025)"}}><b style={{color:meta.tone}}>#{i+1}</b><div><b style={{color:"#fff",fontSize:10}}>{p.name}</b><div style={{color:meta.tone,fontSize:8,marginTop:1}}>{meta.sub}</div></div><strong style={{color:meta.tone,fontSize:18}}>{Math.round(Number(meta.rank||0))}</strong></div>)}
        </div> : null}

        {quickPanel === "shove_marks" && spec.id === "shove_a_penny" ? <div style={{marginTop:12}}><ShovePennyCricketBoard state={state} profiles={profiles} accent={accent} activePlayerId={activePlayer?.id} previewMarks={shoveProjectedMarks} marksPerBox={shoveMarksPerBox} ruleSet={shoveRule}/></div> : null}
        {quickPanel === "shove_advice" && spec.id === "shove_a_penny" ? <div style={{marginTop:12,display:"grid",gridTemplateColumns:"44px minmax(0,1fr)",gap:12,alignItems:"center",border:`1px solid ${accent}44`,borderRadius:14,padding:12}}><img src="/awena/awena-avatar.webp" alt="Awena" style={{width:44,height:44,borderRadius:999}}/><div style={{color:"#fff",fontSize:13,lineHeight:1.5}}>{shoveAdviceText || "Aucun nouveau conseil pour cette volée."}</div></div> : null}
        {quickPanel === "stats" ? (spec.id === "shove_a_penny" ?
          <ShoveStatsDashboard state={state} profiles={profiles} accent={accent} activePlayerId={activePlayer?.id} compactHeader /> :
          <div data-seven-mode-stats="1" style={{ marginTop:12, display:"grid", gridTemplateColumns:"repeat(2,minmax(0,1fr))", gap:7 }}>
            {(() => { const id=String(activePlayer?.id||""); const meta=quickModeMeta(state,spec.id,id,accent); return meta.items.map(([label,value]:any)=><div key={label} style={{...panelStyle(meta.tone+"30"),padding:10,textAlign:"center"}}><div style={{color:SOFT,fontSize:7.5,fontWeight:950}}>{label}</div><b style={{display:"block",marginTop:3,color:meta.tone,fontSize:20}}>{value}</b></div>); })()}
          </div>) : null}

        {quickPanel === "players" ? <div data-seven-mode-players="1" style={{ marginTop:12, display:"grid", gap:7 }}>
          {spec.id === "shove_a_penny" ? <b style={{fontSize:10,letterSpacing:.8,color:accent,marginBottom:2}}>ORDRE DE PASSAGE · DE 1 À {state.players.length}</b> : null}
          {state.players.map((p:any,i:number)=>{ const prof=profileById.get(String(p.id))||p; const meta=quickModeMeta(state,spec.id,String(p.id),accent); return <div key={p.id} style={{display:'grid',gridTemplateColumns:spec.id==='shove_a_penny'?'26px minmax(0,1fr)':'1fr',gap:6,alignItems:'center'}}>{spec.id==='shove_a_penny'?<b style={{fontSize:13,color:accent,textAlign:'center'}}>{i+1}</b>:null}<PlayerCard profile={prof} active={state.activePlayerIndex===i} accent={meta.tone} value={meta.rank} subValue={meta.sub} /></div>; })}
        </div> : null}

        {quickPanel === "history" ? <div style={{ marginTop:12 }}>
          {state.visits?.length ? <VisitTimeline visits={state.visits} profiles={profiles} accent={accent} title="DERNIÈRES ACTIONS" limit={10} /> : <div style={{ color:SOFT, fontSize:10.5, textAlign:"center", padding:18 }}>Aucune volée enregistrée.</div>}
        </div> : null}
      </div>
    </div>;
  };

  const mexAvatarFor = (playerId: any) => {
    const prof: any = profileById.get(String(playerId)) || state.players?.find((p:any)=>String(p.id)===String(playerId)) || null;
    return prof?.avatarDataUrl || prof?.avatarUrl || prof?.avatar || null;
  };
  // Mexicain : les informations secondaires quittent le plateau et sont ouvertes à la demande.
  const mexicainMenu = spec.id === "mexicain" ? <nav className="mex-floating-nav" aria-label="Informations du Mexicain">
    {([
      ["objective", "MANCHE"], ["players", "JOUEURS"], ["ranking", "CLASSEMENT"],
      ["history", "HISTORIQUE"], ["settings", "RÉGLAGES"], ["rules", "RÈGLES"],
    ] as const).map(([id, label]) => <button key={id} type="button" title={label} aria-label={label} aria-haspopup="dialog" aria-expanded={quickPanel===id} onClick={() => setQuickPanel(id)}><span className="mex-nav-icon"><MexIcon name={id} size={23}/></span><small>{label}</small></button>)}
  </nav> : null;
  const mexicainModal = spec.id === "mexicain" && quickPanel ? <div className="mex-floating-backdrop" role="presentation" onClick={() => setQuickPanel(null)}>
    <section className="mex-floating-dialog" role="dialog" aria-modal="true" aria-label="Informations du Mexicain" onClick={event => event.stopPropagation()}>
      <header className="mex-floating-header">
        {modeTicker ? <img src={modeTicker} alt="Le Mexicain"/> : <strong>🇲🇽 LE MEXICAIN</strong>}
        <button type="button" className="mex-floating-close" onClick={() => setQuickPanel(null)} aria-label="Fermer"><MexIcon name="close" size={20}/></button>
      </header>
      <h3>{({ objective:"MANCHE EN COURS", stats:"SCORES ET ÉVOLUTION", players:"JOUEURS ET VIES", ranking:"CLASSEMENT", history:"HISTORIQUE DES VOLÉES", settings:"CONFIGURATION", rules:"RÈGLES DU MEXICAIN" } as Record<string,string>)[quickPanel] || "INFORMATIONS"}</h3>
      <div className="mex-floating-content">
        {quickPanel === "stats" ? <MexicainScoreDetail state={state} currentThrow={currentThrow} tab={mexScoreTab} onTabChange={setMexScoreTab}/> : null}
        {quickPanel === "objective" ? <MexicainPanel state={state} accent={accent} detailed avatarFor={mexAvatarFor} /> : null}
        {quickPanel === "players" ? <div className="mex-floating-list">{state.players.map((player:any,index:number) => { const lives = Number(state.lives?.[player.id]||0); const total = Number(state.scores?.[player.id]||0); const round = Number(state.special?.mexicainRoundScores?.[player.id]||0); const avatar = mexAvatarFor(player.id); return <div key={player.id} className={`mex-player-list-card ${state.eliminated?.[player.id] ? "mex-list-out" : ""}`}>{avatar ? <div className="mex-list-avatar-bg" style={{backgroundImage:`url(${avatar})`}} aria-hidden="true"/> : null}<div className="mex-list-shade" aria-hidden="true"/><div className="mex-list-main"><span><b>{index+1}. {player.name}</b><small>{state.activePlayerIndex===index ? "JOUEUR ACTIF" : state.eliminated?.[player.id] ? "ÉLIMINÉ" : "EN JEU"}</small></span><em>{total} PTS AU TOTAL</em></div><div className="mex-list-side"><strong>{round} <small>PTS MANCHE</small></strong><MexHeartLives lives={lives} /></div></div>})}</div> : null}
        {quickPanel === "ranking" ? <div className="mex-floating-list">{[...state.players].sort((a:any,b:any) => Number(state.lives?.[b.id]||0)-Number(state.lives?.[a.id]||0) || Number(state.scores?.[b.id]||0)-Number(state.scores?.[a.id]||0)).map((player:any,index:number) => { const avatar = mexAvatarFor(player.id); const lives = Number(state.lives?.[player.id]||0); const score = Number(state.scores?.[player.id]||0); return <div key={player.id} className="mex-player-list-card mex-ranking-card">{avatar ? <div className="mex-list-avatar-bg" style={{backgroundImage:`url(${avatar})`}} aria-hidden="true"/> : null}<div className="mex-list-shade" aria-hidden="true"/><div className="mex-list-main"><span><b>#{index+1} · {player.name}</b><small>{score} points validés</small></span><em>{state.eliminated?.[player.id] ? "ÉLIMINÉ" : lives > 0 ? "EN COURSE" : "OUT"}</em></div><div className="mex-list-side"><strong>{lives} <small>VIES</small></strong><MexHeartLives lives={lives} /></div></div>})}</div> : null}
        {quickPanel === "history" ? <><VisitTimeline visits={state.visits} profiles={profiles} accent={accent} title="VOLÉES JOUÉES" limit={15}/>{(state.special?.mexicainHistory||[]).slice(-8).reverse().map((entry:any,index:number) => <div key={index} className="mex-history-line"><strong>RONDA {entry.round} · {entry.contractLabel || `CIBLE ${entry.target===21?"BULL":entry.target}`}</strong><span>{entry.losers?.length ? `${entry.losers.map((id:string)=>state.players.find((p:any)=>p.id===id)?.name||id).join(", ")} : −${entry.lifeLoss} vie(s)` : "ÉGALITÉ GÉNÉRALE · AUCUNE VIE PERDUE"}</span>{Object.entries(entry.bonuses || {}).filter(([, bonus]:any) => bonus?.name && Number(bonus.points)>0).map(([playerId, bonus]:any)=><small key={playerId}>{state.players.find((p:any)=>String(p.id)===String(playerId))?.name || playerId} : {bonus.name} +{bonus.points} pts (inclus dans le score)</small>)}</div>)}</> : null}
        {quickPanel === "settings" ? <div className="mex-floating-list"><div><span>Variante</span><strong>{({classic:"CLASSIQUE",survival:"SURVIE",progressive:"PROGRESSIF"} as Record<string,string>)[String(config?.modeOptions?.progressive||"classic")]||"CLASSIQUE"}</strong></div><div><span>BULL au tirage</span><strong>{config?.modeOptions?.bullEnabled==="no"?"NON":"OUI"}</strong></div><div><span>Participants</span><strong>{state.players.length}</strong></div><div><span>Manches maximales</span><strong>{config.rounds}</strong></div><div><span>Objectif</span><strong>{getMexicainContract(state)?.label || (config?.modeOptions?.targetMode === "mexico" ? "MEXICO · cible renouvelée" : config?.modeOptions?.targetMode === "fixed" ? "CIBLE FIXE" : "TIRAGE ALÉATOIRE")}</strong></div><div><span>Bonus</span><strong>{config?.modeOptions?.mexicainBonus === "yes" ? "TORTILLA / ENCHILADAS" : "DÉSACTIVÉS"}</strong></div><button type="button" onClick={()=>{setQuickPanel(null);go?.("wave61_config",{gameId:spec.id});}}>MODIFIER LA CONFIGURATION</button></div> : null}
        {quickPanel === "rules" ? <div className="mex-floating-rules"><div className="mex-rule-card"><span className="mex-rule-icon"><MexIcon name="objective" size={18} /></span><p>{getMexicainContract(state) ? `MARIACHI : un contrat commun à tous les joueurs pour la RONDA (${getMexicainContract(state)?.label}). Selon la configuration : secteurs, multiplicateurs, couleurs réelles, pairs/impairs ou FIESTA.` : config?.modeOptions?.targetMode === "mexico" ? "MEXICO : une cible commune différente à chaque manche, sans répétition avant de parcourir tous les secteurs autorisés." : "LE MEXICAIN : chaque manche impose une cible commune parmi les secteurs 1 à 20, et éventuellement le BULL."}</p></div><div className="mex-rule-card"><span className="mex-rule-icon"><MexIcon name="rules" size={18} /></span><p>Chaque joueur lance trois fléchettes. {getMexicainContract(state) ? "Seuls les impacts conformes au contrat rapportent des points ; les autres valent zéro. Le contrat est identique pour tous les joueurs de la manche." : "Seules les touches de la cible demandée comptent : simple, double et triple conservent leur valeur."} {config?.modeOptions?.mexicainBonus === "yes" ? "Bonus facultatifs activés : TORTILLA = D + T d'un même secteur valide (+1 × secteur) ; ENCHILADAS = S + D + T (+4 × secteur). Ils ne se cumulent pas et sont inclus dans le score." : "Bonus TORTILLA / ENCHILADAS désactivés."}</p></div><div className="mex-rule-card"><span className="mex-rule-icon"><MexIcon name="players" size={18} /></span><p>ÉGALITÉS : si tous les joueurs ont le même score, personne ne perd de vie. Sinon, tous les joueurs à égalité sur le score le plus faible perdent chacun une vie. Aucune égalité ne bloque une volée.</p></div><div className="mex-rule-card"><span className="mex-rule-icon"><MexIcon name="ranking" size={18} /></span><p>Le dernier joueur encore en vie remporte la partie.</p></div><button type="button" className="mex-related-killer" onClick={()=>{setQuickPanel(null);go?.("killer_config",{gameId:"killer"});}}><MexIcon name="players" size={19}/> DÉCOUVRIR LE KILLER · MODE APPARENTÉ</button></div> : null}
      </div>
    </section>
  </div> : null;

  if (isClassicFive) {
    const activeMetric = activePlayer ? wave61PrimaryMetric(state, activePlayer.id) : { value:"—", label:"", sub:"" };
    const activeStats = activePlayer ? (state.statsByPlayer?.[activePlayer.id] || {}) : {};
    const dartsPlayed = Number(activeStats?.darts || 0);
    const visitCount = activePlayer ? (state.visits || []).filter((v:any)=>String(v.playerId)===String(activePlayer.id)).length : 0;
    const tickerHeight = isLandscapeTablet ? 54 : 82;
    const quickButtons = (spec.id === "shove_a_penny" ? [
      { id:"stats", icon:"▥", label:"STATS" },
      { id:"ranking", icon:"🏆", label:"CLASSEMENT" },
      { id:"players", icon:"◉", label:"JOUEURS", wide:true },
      { id:"history", icon:"↺", label:"ACTIONS" },
    ] : isFinishedColorVariant(spec.id) ? [
      { id:"ranking", label:"CLASSEMENT" },
      { id:"players", label:"LISTE DE JOUEURS", wide:true },
      { id:"stats", label:"STATS" },
      { id:"history", label:"LOGS" },
    ] : [
      { id:"rules", icon:"◎", label:"RÈGLES" },
      { id:"settings", icon:"⚙", label:"RÉGLAGES" },
      { id:"players", icon:"◉", label:"JOUEURS" },
      { id:"history", icon:"↺", label:"ACTIONS" },

    ]) as any[];
    const shovePassingOrder = spec.id === "shove_a_penny"
      ? Array.from({ length: state.players.length }, (_, index) => state.players[(state.activePlayerIndex + index) % state.players.length]).filter(Boolean)
      : [];
    const gvrActiveId = String(activePlayer?.id || "");
    const gvrColor = spec.id === "green_vs_red" ? String(state.special?.greenRedColorByPlayer?.[gvrActiveId] || "GREEN") : "";
    const gvrTone = gvrColor === "RED" ? GVR_RED : GVR_GREEN;
    const gvrPath = gvrColor === "RED" ? GVR_RED_PATH : GVR_GREEN_PATH;
    const gvrStep = spec.id === "green_vs_red" ? Math.min(10, Number(state.special?.greenRedStepByPlayer?.[gvrActiveId] || 0)) : 0;
    const gvrBullRule = String(state?.config?.modeOptions?.bullRule || "classic");
    const gvrBullTargetLabel = gvrBullRule === "color_lock" ? (gvrColor === "GREEN" ? "BULL 25" : "BULL 50") : "BULL";
    const gvrTargetLabel = spec.id === "green_vs_red" ? (gvrStep >= 10 ? gvrBullTargetLabel : `D/T ${gvrPath[gvrStep]}`) : classicObjective;
    const bwActiveId=String(activePlayer?.id||""); const bwColor=spec.id==="black_vs_white"?String(state.special?.blackWhiteColorByPlayer?.[bwActiveId]||"BLACK"):""; const bwTone=bwColor==="WHITE"?BW_WHITE:BW_BLACK; const duelTone=spec.id==="black_vs_white"?bwTone:gvrTone; const duelColor=spec.id==="black_vs_white"?bwColor:gvrColor; const duelTargetLabel=spec.id==="black_vs_white"?"SECTEURS DE TA PISTE":gvrTargetLabel;
    const gvrAvatar = activeProfile?.avatarDataUrl || activeProfile?.avatarUrl || activeProfile?.avatar || null;
    const threeId=String(activePlayer?.id||"");

    return <div className={spec.id === "mexicain" ? "mex-fiesta-play" : undefined} data-wave61-classic-five={spec.id} style={{ height:"calc(var(--vh,1vh) * 100 - 18px)", minHeight:0, overflow:"hidden", display:"flex", flexDirection:"column", background:`radial-gradient(circle at 50% 0%,${accent}14,transparent 34%),#070a11` }}>
      <PageHeader
        tickerSrc={modeTicker || undefined}
        tickerAlt={spec.label}
        tickerHeight={tickerHeight}
        tickerBottomGap={spec.id === "shove_a_penny" ? (isLandscapeTablet ? 11 : 16) : isColorDuelMode(spec.id) ? (isLandscapeTablet ? 8 : 16) : (isLandscapeTablet ? 7 : 9)}
        tickerFit="cover"
        left={<BackDot onClick={()=>go?.("wave61_config",{gameId:spec.id})} color={isColorDuelMode(spec.id)?duelTone:accent} glow={`${isColorDuelMode(spec.id)?duelTone:accent}88`} />}
        right={<div style={{position:'relative',display:'grid',placeItems:'center'}}>
          <InfoDot title={`${spec.label} — règles`} color={isColorDuelMode(spec.id)?duelTone:accent} glow={`${isColorDuelMode(spec.id)?duelTone:accent}77`} content={familyRules(spec,preset)} />
          {spec.id === 'shove_a_penny' ? <button type="button" data-shove-awena-bubble="1" title="Conseil d’Awena" aria-label="Afficher le conseil d’Awena en temps réel" onClick={()=>setQuickPanel('shove_advice')}
            style={{position:'absolute',top:-5,left:-11,width:21,height:19,zIndex:4,display:'grid',placeItems:'center',borderRadius:'9px 9px 4px 9px',background:accent,color:'#231507',border:'1px solid #ffe3a3',fontSize:12,fontWeight:1100,cursor:'pointer',boxShadow:`0 1px 7px ${accent}77`,transform:'rotate(-9deg)'}}>!</button> : null}
        </div>}
      />
      {spec.id === "shove_a_penny" ? <div data-shove-header-clearance="1" aria-hidden="true" style={{flex:"0 0 10px",height:10,minHeight:10,pointerEvents:"none"}} /> : null}
      {isColorDuelMode(spec.id) ? <div aria-hidden="true" style={{height:isLandscapeTablet?4:8,flex:`0 0 ${isLandscapeTablet?4:8}px`}} /> : null}
      {spec.id === "green_vs_red" ? <GreenRedDuelScoreboard state={state} profiles={profiles} /> : spec.id === "black_vs_white" ? (state.players?.length===2 && String(state?.config?.modeOptions?.matchFormat||"duel")==="duel" ? <BlackWhiteDuelScoreboard state={state} profiles={profiles} /> : <VariantSeriesScoreboard state={state} profiles={profiles} modeId={spec.id} accent={accent} />) : ["three_colors","la_suite","color_call","bim_bam_boum","saute_moutons","troupeau_en_danger","une_ptite_raclette"].includes(spec.id) ? <VariantSeriesScoreboard state={state} profiles={profiles} modeId={spec.id} accent={accent} /> : null}

      {adviceText && !isColorDuelMode(spec.id) && spec.id !== "shove_a_penny" ? <div role="status" aria-live="polite" style={{ position:"fixed", zIndex:95, top:tickerHeight+10, right:8, width:"min(330px,calc(100vw - 16px))", borderRadius:14, padding:"7px 8px", display:"grid", gridTemplateColumns:"34px minmax(0,1fr)", gap:7, alignItems:"center", border:`1px solid ${accent}70`, background:"rgba(8,11,19,.97)", boxShadow:`0 12px 30px rgba(0,0,0,.5),0 0 20px ${accent}18` }}>
        <img src="/awena/awena-avatar.webp" alt="Awena" style={{ width:34,height:34,borderRadius:"50%",objectFit:"cover",border:`1px solid ${accent}88` }}/>
        <div><div style={{ color:accent,fontSize:7.5,fontWeight:1100,letterSpacing:.8 }}>AWENA · CONSEIL</div><div style={{ color:"#fff",fontSize:9,lineHeight:1.3,fontWeight:850,marginTop:1 }}>{adviceText}</div></div>
      </div> : null}

      {state.phase === "finished" ? <div style={{ flex:1,minHeight:0,overflowY:"auto",padding:10,display:"grid",placeItems:"start center" }}>
        <div style={{ width:"min(720px,100%)" }}><ModeEndPanel title={spec.label} winner={state.winnerId} outcome={state.special?.troupeauSoloDefeat ? "defeat" : undefined} profiles={profiles} legWins={variantSeriesLegWinsForEnd(state, spec.id)} accent={accent} onReplay={replay} onStats={()=>go?.("darts_mode_summary",{rec:buildRecord(state,"finished"),mode:spec.id,from:"game_end"})} onHistory={()=>go?.("statsHub",{tab:"history",mode:spec.id,focusMatchId:matchIdRef.current})} onConfig={()=>go?.("wave61_config",{gameId:spec.id})} onGames={()=>go?.("games",{gamesView:"all"})} extra={spec.id === "mexicain" ? <MexicainFinalSummary state={state} profiles={profiles}/> : <Wave61EndSummary state={state} profiles={profiles} accent={accent} familyLabel={preset.label}/>} exportActions={spec.id === "mexicain" || spec.id === "shove_a_penny" ? <ShoveFinalExportActions record={buildRecord(state,"finished")} accent={accent} saveError={finalHistorySaveError} onRetrySave={retryFinalHistorySave}/> : null} /></div>
      </div> : <div style={isLandscapeTablet
        ? { flex:1,minHeight:0,display:"grid",gridTemplateColumns:"minmax(0,.92fr) minmax(440px,1.08fr)",gap:8,padding:"5px 7px 7px",overflow:"hidden" }
        : { flex:1,minHeight:0,display:"flex",flexDirection:"column",overflow:"hidden" }
      }>
        <section key={spec.id === "shove_a_penny" ? `shove-info-${state.turnIndex}-${String(activePlayer?.id || "")}` : "shared-info"} data-wave61-classic-info="1" style={isLandscapeTablet
          ? { minWidth:0,minHeight:0,overflowY:"auto",overscrollBehavior:"contain",padding:spec.id === "shove_a_penny" ? "8px 2px 8px" : "8px 2px 8px",display:spec.id === "shove_a_penny" ? "flex" : "grid",flexDirection:spec.id === "shove_a_penny" ? "column" : undefined,gap:7,alignContent:"start" }
          : { flex:"1 1 auto",minHeight:0,overflowY:isFinishedColorVariant(spec.id)?"hidden":"auto",overscrollBehavior:"contain",padding:isFinishedColorVariant(spec.id)?"6px 8px 4px":spec.id === "shove_a_penny" ? "8px 8px 7px" : "8px 8px 7px",display:isFinishedColorVariant(spec.id)||spec.id==="shove_a_penny"?"flex":"grid",flexDirection:isFinishedColorVariant(spec.id)||spec.id==="shove_a_penny"?"column":undefined,gap:isFinishedColorVariant(spec.id)?4:7,alignContent:"start" }
        }>
          {spec.id === "shove_a_penny" ? <ShoveActivePlayerCard
            profile={activeProfile} name={String(activePlayer?.name || "—")}
            closedCases={shoveClosedCount}
            totalCases={shoveTargets(shoveRule).length}
            ruleSet={shoveRule} round={roundLabel} maxRounds={String(state.config?.modeOptions?.endMode || "first_finish") === "fixed_rounds" ? config.rounds : 0}
            darts={currentThrow} accent={accent}
            onObjective={()=>setQuickPanel("shove_objective")}
          /> : isColorDuelMode(spec.id) ? <section data-color-duel-active-player={spec.id} style={{ position:"relative",overflow:"hidden",minHeight:viewportH>0&&viewportH<760?98:104,flex:"0 0 auto",marginTop:0,borderRadius:18,border:`1px solid ${duelTone}70`,background:`radial-gradient(circle at 18% 50%,${duelTone}20,transparent 34%),linear-gradient(145deg,${duelTone}10,rgba(5,8,14,.985))`,boxShadow:`inset 0 0 38px ${duelTone}0c,0 12px 28px rgba(0,0,0,.28)`,display:"grid",gridTemplateColumns:"72px minmax(0,1fr) 102px",gap:7,alignItems:"stretch",padding:7 }}>
            <div style={{position:"relative",zIndex:1,display:"grid",placeItems:"center",minWidth:0}}>
              <div style={{width:76,height:76,borderRadius:999,overflow:"hidden",border:`1.5px solid ${duelTone}66`,background:`linear-gradient(180deg,${duelTone}18,rgba(7,10,16,.96))`,boxShadow:`0 0 18px ${duelTone}18,inset 0 0 20px rgba(255,255,255,.03)`}}>{gvrAvatar?<img src={gvrAvatar} alt="" style={{width:"100%",height:"100%",objectFit:"cover",opacity:.72}}/>:<div style={{width:"100%",height:"100%",display:"grid",placeItems:"center",fontSize:34,fontWeight:1200,color:duelTone}}>{String(activePlayer?.name||"?").slice(0,1).toUpperCase()}</div>}</div>
            </div>
            <div style={{position:"relative",zIndex:1,minWidth:0,display:"grid",alignContent:"center",justifyItems:"center",textAlign:"center",padding:"2px 0"}}>
              <div style={{color:duelTone,fontSize:15,fontWeight:1200,letterSpacing:.55,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",maxWidth:"100%",textTransform:"uppercase"}}>{activePlayer?.name || "—"}</div>
              <div style={{color:"#f5f7ff",fontSize:7.4,fontWeight:1050,letterSpacing:.8,marginTop:2}}>{duelColor} · ÉTAPE {gvrStep+1}/11</div>
              <div style={{color:duelTone,fontSize:38,lineHeight:1,fontWeight:1250,letterSpacing:-1.35,textShadow:`0 0 18px ${duelTone}45`,marginTop:2}}>{Math.round(Number(state.scores?.[gvrActiveId]||0))}</div>
              <div style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:6,marginTop:6,width:"100%",maxWidth:178}}>
                <div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:6,borderRadius:10,padding:"5px 6px",border:"1px solid rgba(255,255,255,.08)",background:"rgba(255,255,255,.04)"}}><span style={{display:"inline-flex",alignItems:"center",justifyContent:"center",width:12,height:12,color:duelTone,lineHeight:1}}><GreenRedDartIcon color={duelTone} size={12} /></span><span style={{width:1,height:12,background:"rgba(255,255,255,.12)"}}/><strong style={{color:"#fff",fontSize:10.5,fontWeight:1150,lineHeight:1}}>{dartsPlayed}</strong></div>
                <div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:6,borderRadius:10,padding:"5px 6px",border:"1px solid rgba(255,255,255,.08)",background:"rgba(255,255,255,.04)"}}><span style={{display:"inline-flex",alignItems:"center",justifyContent:"center",width:12,height:12,color:duelTone,lineHeight:1}}><GreenRedVisitIcon color={duelTone} size={12} /></span><span style={{width:1,height:12,background:"rgba(255,255,255,.12)"}}/><strong style={{color:"#fff",fontSize:10.5,fontWeight:1150,lineHeight:1}}>{visitCount}</strong></div>
              </div>
            </div>
            <button type="button" onClick={()=>setQuickPanel("objective")} style={{position:"relative",zIndex:1,minWidth:0,borderRadius:15,border:`1px solid ${duelTone}70`,background:`linear-gradient(180deg,${duelTone}22,rgba(7,10,16,.95))`,color:"#fff",display:"grid",alignContent:"center",justifyItems:"center",gap:4,padding:"8px 7px",cursor:"pointer",boxShadow:`inset 0 0 20px ${duelTone}0e`}}>
              <small style={{fontSize:6.8,color:duelTone,fontWeight:1050,letterSpacing:.9}}>PISTE {duelColor}</small>
              <span style={{color:"#fff",fontSize:7.1,fontWeight:1100,letterSpacing:.7}}>OBJECTIF</span>
              <strong style={{fontSize:gvrStep>=10?14:17,lineHeight:1.02,color:"#fff",textAlign:"center"}}>{duelTargetLabel}</strong>
              <span style={{fontSize:6.3,lineHeight:1.2,color:"#b8c0cf"}}>{gvrStep>=10?"BULL final" : "Double / Triple"}</span>
            </button>
          </section> : spec.id === "three_colors" ? <section data-three-colors-active-player="1" style={{position:"relative",overflow:"hidden",minHeight:viewportH>0&&viewportH<760?98:104,flex:"0 0 auto",marginTop:0,borderRadius:18,border:`1px solid ${accent}70`,background:`radial-gradient(circle at 18% 50%,${accent}20,transparent 34%),linear-gradient(145deg,${accent}10,rgba(5,8,14,.985))`,boxShadow:`inset 0 0 38px ${accent}0c,0 12px 28px rgba(0,0,0,.28)`,display:"grid",gridTemplateColumns:"72px minmax(0,1fr) 102px",gap:7,alignItems:"stretch",padding:7}}><div style={{position:"absolute",left:0,right:0,top:0,height:3,display:"grid",gridTemplateColumns:"repeat(4,1fr)"}}>{["BLACK","WHITE","GREEN","RED"].map(c=><span key={c} style={{background:THREE_COLORS_TONES[c]}}/>)}</div><div style={{display:"grid",placeItems:"center"}}><div style={{width:76,height:76,borderRadius:999,overflow:"hidden",border:`1.5px solid ${accent}66`,background:`${accent}12`}}>{gvrAvatar?<img src={gvrAvatar} alt="" style={{width:"100%",height:"100%",objectFit:"cover",opacity:.72}}/>:<div style={{width:"100%",height:"100%",display:"grid",placeItems:"center",fontSize:34,fontWeight:1200,color:accent}}>{String(activePlayer?.name||"?").slice(0,1).toUpperCase()}</div>}</div></div><div style={{display:"grid",alignContent:"center",justifyItems:"center",textAlign:"center"}}><div style={{color:accent,fontSize:15,fontWeight:1200,textTransform:"uppercase"}}>{activePlayer?.name||"—"}</div><div style={{color:"#f5f7ff",fontSize:7.4,fontWeight:1050,letterSpacing:.8,marginTop:2}}>ROUND {roundLabel}/{config.rounds}</div><div style={{color:accent,fontSize:38,lineHeight:1,fontWeight:1250,marginTop:2}}>{Math.round(Number(state.scores?.[threeId]||0))}</div><div data-variant-active-counters="three_colors" style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:6,marginTop:6,width:"100%",maxWidth:178}}><div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:6,borderRadius:10,padding:"5px 6px",border:"1px solid rgba(255,255,255,.08)",background:"rgba(255,255,255,.04)"}}><span style={{display:"inline-flex",color:accent}}><GreenRedDartIcon color={accent} size={12}/></span><span style={{width:1,height:12,background:"rgba(255,255,255,.12)"}}/><strong style={{color:"#fff",fontSize:10.5}}>{dartsPlayed}</strong></div><div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:6,borderRadius:10,padding:"5px 6px",border:"1px solid rgba(255,255,255,.08)",background:"rgba(255,255,255,.04)"}}><span style={{display:"inline-flex",color:accent}}><GreenRedVisitIcon color={accent} size={12}/></span><span style={{width:1,height:12,background:"rgba(255,255,255,.12)"}}/><strong style={{color:"#fff",fontSize:10.5}}>{visitCount}</strong></div></div></div><button type="button" onClick={()=>setQuickPanel("objective")} style={{borderRadius:15,border:`1px solid ${accent}70`,background:`linear-gradient(180deg,${accent}22,rgba(7,10,16,.95))`,color:"#fff",display:"grid",alignContent:"center",justifyItems:"center",gap:4,padding:"8px 7px",cursor:"pointer"}}><span style={{color:"#fff",fontSize:7.1,fontWeight:1100}}>OBJECTIF</span><strong style={{fontSize:16,lineHeight:1.02,color:"#fff",textAlign:"center"}}>3 COULEURS</strong><span style={{fontSize:6.3,color:"#b8c0cf"}}>différentes</span><span style={{display:"flex",gap:3}}>{["BLACK","WHITE","GREEN","RED"].map(c=><i key={c} style={{width:7,height:7,borderRadius:999,background:THREE_COLORS_TONES[c]}}/>)}</span></button></section> : (spec.id === "la_suite" || spec.id === "color_call") ? (()=>{const id=String(activePlayer?.id||"");const isCall=spec.id==="color_call";const call=isCall?colorCallTarget(state):"";const tone=isCall?(THREE_COLORS_TONES[call]||accent):accent;const sub=isCall?`COULEUR ${call}`:(String(config?.modeOptions?.sequenceOrder||"any")==="ascending"?"SUITE STRICTE":"SUITE LIBRE");return <section data-four-variants-active-player={spec.id} style={{position:"relative",overflow:"hidden",minHeight:viewportH>0&&viewportH<760?98:104,flex:"0 0 auto",marginTop:0,borderRadius:18,border:`1px solid ${tone}70`,background:`radial-gradient(circle at 18% 50%,${tone}20,transparent 34%),linear-gradient(145deg,${tone}10,rgba(5,8,14,.985))`,boxShadow:`inset 0 0 38px ${tone}0c,0 12px 28px rgba(0,0,0,.28)`,display:"grid",gridTemplateColumns:"72px minmax(0,1fr) 102px",gap:7,alignItems:"stretch",padding:7}}><div style={{display:"grid",placeItems:"center"}}><div style={{width:76,height:76,borderRadius:999,overflow:"hidden",border:`1.5px solid ${tone}66`,background:`${tone}12`}}>{gvrAvatar?<img src={gvrAvatar} alt="" style={{width:"100%",height:"100%",objectFit:"cover",opacity:.72}}/>:<div style={{width:"100%",height:"100%",display:"grid",placeItems:"center",fontSize:34,fontWeight:1200,color:tone}}>{String(activePlayer?.name||"?").slice(0,1).toUpperCase()}</div>}</div></div><div style={{display:"grid",alignContent:"center",justifyItems:"center",textAlign:"center"}}><div style={{color:tone,fontSize:15,fontWeight:1200,textTransform:"uppercase"}}>{activePlayer?.name||"—"}</div><div style={{color:"#f5f7ff",fontSize:7.4,fontWeight:1050,letterSpacing:.8,marginTop:2}}>ROUND {roundLabel}/{config.rounds} · {sub}</div><div style={{color:tone,fontSize:38,lineHeight:1,fontWeight:1250,marginTop:2}}>{Math.round(Number(state.scores?.[id]||0))}</div><div data-variant-active-counters={spec.id} style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:6,marginTop:6,width:"100%",maxWidth:178}}><div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:6,borderRadius:10,padding:"5px 6px",border:"1px solid rgba(255,255,255,.08)",background:"rgba(255,255,255,.04)"}}><span style={{display:"inline-flex",color:tone}}><GreenRedDartIcon color={tone} size={12}/></span><span style={{width:1,height:12,background:"rgba(255,255,255,.12)"}}/><strong style={{color:"#fff",fontSize:10.5}}>{dartsPlayed}</strong></div><div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:6,borderRadius:10,padding:"5px 6px",border:"1px solid rgba(255,255,255,.08)",background:"rgba(255,255,255,.04)"}}><span style={{display:"inline-flex",color:tone}}><GreenRedVisitIcon color={tone} size={12}/></span><span style={{width:1,height:12,background:"rgba(255,255,255,.12)"}}/><strong style={{color:"#fff",fontSize:10.5}}>{visitCount}</strong></div></div></div><button type="button" onClick={()=>setQuickPanel("objective")} style={{borderRadius:15,border:`1px solid ${tone}70`,background:`linear-gradient(180deg,${tone}22,rgba(7,10,16,.95))`,color:"#fff",display:"grid",alignContent:"center",justifyItems:"center",gap:4,padding:"8px 7px",cursor:"pointer"}}><span style={{color:tone,fontSize:7.1,fontWeight:1100}}>OBJECTIF</span><strong style={{fontSize:15,lineHeight:1.02,color:"#fff",textAlign:"center"}}>{isCall?call:"N · N+1 · N+2"}</strong><span style={{fontSize:6.3,color:"#b8c0cf"}}>{isCall?"couleur appelée":"3 nombres consécutifs"}</span>{isCall?<span style={{width:13,height:13,borderRadius:999,background:tone,border:"1px solid rgba(255,255,255,.25)"}}/>:null}</button></section>})() : <div style={{ ...panelStyle(accent+"62"), padding:9, background:`linear-gradient(145deg,${accent}12,rgba(5,8,14,.97))` }}>
            <div style={{ display:"flex",justifyContent:"space-between",gap:8,alignItems:"center",marginBottom:6 }}>
              <div><div style={{ color:accent,fontSize:8.5,fontWeight:1100,letterSpacing:.9 }}>{spec.label.toUpperCase()} · ROUND {roundLabel}/{config.rounds}</div><div style={{ color:"#fff",fontSize:13.5,fontWeight:1100,marginTop:2 }}>{activePlayer?.name || "—"} joue</div></div>
              <button type="button" onClick={doUndo} disabled={!canUndo} style={{ ...actionStyle(accent,!canUndo),minHeight:36,padding:"0 10px",fontSize:9 }}>↶ UNDO</button>
            </div>
            {activePlayer ? <PlayerCard profile={activeProfile} active accent={accent} value={activeMetric.value} subValue={`${activeMetric.label} · ${activeMetric.sub}`} /> : null}
            <div style={{ display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:5,marginTop:6 }}>
              <div style={{ borderRadius:10,padding:"6px 5px",textAlign:"center",background:"rgba(255,255,255,.03)",border:"1px solid rgba(255,255,255,.07)" }}><div style={{ color:accent,fontWeight:1150,fontSize:13 }}>{dartsPlayed}</div><div style={{ color:SOFT,fontSize:7,fontWeight:950 }}>FLÉCHETTES</div></div>
              <div style={{ borderRadius:10,padding:"6px 5px",textAlign:"center",background:"rgba(255,255,255,.03)",border:"1px solid rgba(255,255,255,.07)" }}><div style={{ color:accent,fontWeight:1150,fontSize:13 }}>{visitCount}</div><div style={{ color:SOFT,fontSize:7,fontWeight:950 }}>VOLÉES</div></div>
              <div style={{ borderRadius:10,padding:"6px 5px",textAlign:"center",background:"rgba(255,255,255,.03)",border:"1px solid rgba(255,255,255,.07)",minWidth:0 }}><div style={{ color:accent,fontWeight:1150,fontSize:10.5,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis" }}>{classicObjective}</div><div style={{ color:SOFT,fontSize:7,fontWeight:950 }}>OBJECTIF</div></div>
            </div>
          </div>}

          <div data-color-duel-tool-strip={isFinishedColorVariant(spec.id)?spec.id:undefined} style={{ display:"grid",gridTemplateColumns:isFinishedColorVariant(spec.id)?".68fr 2fr .68fr .68fr":spec.id==="shove_a_penny"?".85fr 1fr 2fr .85fr":"repeat(4,minmax(0,1fr))",gap:5 }}>
            {quickButtons.map((b:any)=>{
              const toolTone=isColorDuelMode(spec.id)?duelTone:accent;
              const isGvr=isFinishedColorVariant(spec.id);
              const isPlayers=isGvr&&b.id==="players";
              return <button key={b.id} type="button" onClick={()=>setQuickPanel(b.id as any)} title={b.label} aria-label={b.label} style={{ position:"relative",overflow:"hidden",minHeight:isGvr?42:48,borderRadius:13,border:`1px solid ${toolTone}${isPlayers?"66":"38"}`,background:spec.id==="shove_a_penny"&&b.id==="players"?`url(${shovePlayersTicker}) center/100% 100% no-repeat`:isPlayers&&modeTicker?`linear-gradient(90deg,rgba(3,8,10,.82),${toolTone}28,rgba(3,8,10,.82)),url(${modeTicker}) center/cover no-repeat`:`linear-gradient(180deg,${toolTone}0b,rgba(7,10,16,.96))`,color:toolTone,display:"grid",placeItems:"center",cursor:"pointer",minWidth:0,boxShadow:isPlayers?`inset 0 0 22px rgba(0,0,0,.52),0 0 14px ${toolTone}12`:"none" }}>
                {spec.id==="shove_a_penny"&&b.id==="players" ? <><div aria-hidden="true" style={{position:'absolute',inset:0,background:'linear-gradient(180deg,rgba(5,8,14,.18),rgba(5,8,14,.58))'}} /><div style={{position:'relative',zIndex:1,display:'grid',justifyItems:'center',alignContent:'center',padding:'4px 10px',gap:3,width:'100%'}}><span style={{fontSize:'clamp(11px,2.5vw,16px)',fontWeight:1200,letterSpacing:.8,color:toolTone,textShadow:'0 1px 5px rgba(0,0,0,.9)'}}>JOUEURS</span></div></> : isGvr ? <GreenRedToolIcon kind={b.id as any} size={isPlayers?25:21}/> : spec.id==="shove_a_penny"&&b.id==="ranking" ? <><span style={{display:'inline-flex',color:toolTone,lineHeight:1}}><ShoveRankingNavIcon color={toolTone} size={18} /></span><span style={{ fontSize:6.6,fontWeight:1000,letterSpacing:.4,whiteSpace:"nowrap" }}>{b.label}</span></> : <><span style={{ color:toolTone,fontSize:17,lineHeight:1 }}>{b.icon}</span><span style={{ fontSize:6.6,fontWeight:1000,letterSpacing:.4,whiteSpace:"nowrap" }}>{b.label}</span></>}
              </button>;
            })}
          </div>

          {spec.id === "shove_a_penny" ? <button type="button" aria-label="Ouvrir le tableau de marques de tous les joueurs" title="Tableau de marques" data-shove-board-trigger="1" onClick={()=>setQuickPanel("shove_marks")} style={{position:'relative',width:'100%',height:67,flex:'0 0 67px',borderRadius:12,border:`1px solid ${accent}85`,background:'#0a0c13',padding:0,overflow:'hidden',cursor:'pointer'}}><img src={shoveMarksTicker} alt="TABLEAU DE MARQUES" style={{width:'100%',height:'100%',display:'block',objectFit:'fill'}}/><div aria-hidden="true" style={{position:'absolute',inset:0,background:'linear-gradient(180deg,rgba(4,7,13,.08),rgba(4,7,13,.34))'}}/><div style={{position:'absolute',left:'50%',top:'50%',transform:'translate(-50%,-50%)',fontSize:'clamp(12px,2.7vw,18px)',fontWeight:1200,letterSpacing:.8,color:accent,textTransform:'uppercase',textAlign:'center',textShadow:'0 2px 7px rgba(0,0,0,.95),0 0 6px rgba(0,0,0,.8)',whiteSpace:'nowrap'}}>TABLEAU DES MARQUES</div></button> : null}
          {spec.id === "shove_a_penny" && state.config?.modeOptions?.giftTargetRule === "shooter_choice" && shoveGiftCandidates.length>1 && !activeIsBot ? <div style={{display:"grid",gridTemplateColumns:"minmax(0,1fr) minmax(135px,1fr)",gap:6,alignItems:"center",padding:"5px 7px",borderRadius:10,border:`1px solid ${accent}44`}}><label htmlFor="shove-gift-pick" style={{color:accent,fontSize:9,fontWeight:950}}>SURPLUS → JOUEUR</label><select id="shove-gift-pick" value={shoveActualGiftRecipientId} onChange={e=>setShoveGiftRecipientId(e.target.value)} style={{width:"100%",background:"#111824",color:"#fff",borderRadius:9,padding:7,border:"1px solid #485669"}}>{shoveGiftCandidates.map((p:any)=><option key={p.id} value={p.id}>{p.name}</option>)}</select></div> : null}
          {notice && spec.id !== "shove_a_penny" ? <div style={{ borderRadius:11,padding:"6px 8px",background:`${accent}0d`,border:`1px solid ${accent}2d`,color:"#eef1f8",fontSize:9.2,fontWeight:850,lineHeight:1.25 }}>{notice}</div> : null}

          {spec.id === "shove_a_penny" ? <ShoveMatchMidZone
            state={state}
            activePlayerId={String(activePlayer?.id || "")}
            accent={accent}
            showAd={viewportW >= 320 && !isLandscapeTablet && !activeIsBot && state.phase === "playing" && !shoveOverlay && !visitRecap && !quickPanel && !state.special?.seriesIntermission && !state.special?.pendingBotVisitRecap}
          /> : null}
          {isFinishedColorVariant(spec.id) && !isColorDuelMode(spec.id) ? <div data-variant-live-stack={spec.id} style={{flex:"1 1 0",minHeight:0,overflow:"hidden",display:"grid",gridTemplateRows:"minmax(74px,1fr) auto",gap:4}}><div style={{minHeight:0,overflow:"hidden",display:"grid",alignContent:"start"}}>{renderModeSpecificPanel()}</div><VariantPerformancePanel state={state} modeId={spec.id} accent={accent} /></div> : <>{renderModeSpecificPanel()}{isFinishedColorVariant(spec.id) ? <VariantPerformancePanel state={state} modeId={spec.id} accent={accent} /> : null}</>}
          {isColorDuelMode(spec.id) ? <div style={{flex:"1 1 0",minHeight:viewportH>0&&viewportH<760?132:150,overflow:"hidden"}}>{spec.id==="black_vs_white"?<BlackWhiteSituationPanel state={state} profiles={profiles} stretch />:<GreenRedSituationPanel state={state} profiles={profiles} stretch />}</div> : null}

          {!isFinishedColorVariant(spec.id) && spec.id !== "shove_a_penny" ? <div style={{ ...panelStyle(accent+"3d"), padding:8, display:"grid", gridTemplateColumns:"minmax(0,1fr) auto", gap:8, alignItems:"center" }}>
            <div style={{ minWidth:0 }}><div style={{ color:accent,fontSize:8,fontWeight:1100,letterSpacing:.7 }}>OBJECTIF ACTIF</div><div style={{ color:"#fff",fontSize:14,fontWeight:1100,marginTop:2,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis" }}>{classicObjective}</div>{dedicatedPlayHint ? <div style={{ color:SOFT,fontSize:8.6,lineHeight:1.3,marginTop:2 }}>{dedicatedPlayHint}</div> : null}</div>
            <div style={{ width:54,height:54,borderRadius:15,border:`1px solid ${accent}55`,background:`${accent}0d`,display:"grid",placeItems:"center",color:accent,fontSize:20 }}>🎯</div>
          </div> : null}
        </section>

        <section data-wave61-classic-input="fixed" style={isLandscapeTablet
          ? { minWidth:0,minHeight:0,overflow:"hidden",display:"flex",flexDirection:"column" }
          : { flex:`0 0 ${classicInputHeight}`,height:classicInputHeight,minHeight:0,overflow:"hidden",padding:"0 8px max(6px,env(safe-area-inset-bottom))",background:"linear-gradient(180deg,rgba(4,7,12,.88),rgba(4,7,12,1))",borderTop:"1px solid rgba(255,255,255,.07)",boxShadow:"0 -12px 28px rgba(0,0,0,.42)" }
        }>
          {!activeIsBot ? (spec.id === "green_vs_red" && config.scoreInputMethod !== "dartboard" ? <GreenVsRedInput state={state} activePlayer={activePlayer} currentThrow={currentThrow} setCurrentThrow={setCurrentThrow} multiplier={multiplier} setMultiplier={setMultiplier} onValidate={validate} accent={accent} /> : spec.id === "black_vs_white" && config.scoreInputMethod !== "dartboard" ? <BlackWhiteInput state={state} activePlayer={activePlayer} currentThrow={currentThrow} setCurrentThrow={setCurrentThrow} multiplier={multiplier} setMultiplier={setMultiplier} onValidate={validate} /> : spec.id === "three_colors" && config.scoreInputMethod !== "dartboard" ? <ThreeColorsInput currentThrow={currentThrow} setCurrentThrow={setCurrentThrow} multiplier={multiplier} setMultiplier={setMultiplier} onValidate={validate} accent={accent} /> : spec.id === "la_suite" && config.scoreInputMethod !== "dartboard" ? <SequenceInput currentThrow={currentThrow} setCurrentThrow={setCurrentThrow} multiplier={multiplier} setMultiplier={setMultiplier} onValidate={validate} accent={accent} /> : spec.id === "color_call" && config.scoreInputMethod !== "dartboard" ? <ColorCallInput state={state} currentThrow={currentThrow} setCurrentThrow={setCurrentThrow} multiplier={multiplier} setMultiplier={setMultiplier} onValidate={validate} accent={accent} /> : spec.id === "shove_a_penny" && config.scoreInputMethod === "target" ? <KeypadTargets
            allowedNumbers={shoveRule === "traditional" ? [...shoveTargets(shoveRule)] : shoveCurrentTarget !== null && shoveCurrentTarget !== 25 ? [shoveCurrentTarget] : []}
            showBull={shoveRule === "electronic" && shoveCurrentTarget === 25}
            showDBull={shoveRule === "electronic" && shoveCurrentTarget === 25}
            selectedMultiplier={multiplier}
            onMultiplierChange={setMultiplier}
            darts={currentThrow}
            onDart={(dart) => {
              if (wave61SfxEnabled && dart.v !== 0) void x01PlaySfxV3('dart_hit', {rateLimitMs:0});
              setCurrentThrow((previous) => previous.length >= 3 ? previous : [...previous, dart]);
            }}
            onBackspace={() => setCurrentThrow((previous) => previous.slice(0, -1))}
            onUndoVisit={doUndo}
            canUndoVisit={canUndo}
            onValidate={validate}
            disabled={state.phase !== "playing" || !!shoveOverlay || !!visitRecap || !!state.special?.seriesIntermission || !!state.special?.pendingBotVisitRecap}
            accent={accent}
            title={shoveRule === "traditional" ? "FERMER 1 À 9 · ORDRE LIBRE" : shoveCurrentTarget === 25 ? "DERNIÈRE CASE · BULL" : "CASE À FERMER"}
            progressLabel={shoveRule === "traditional" ? shoveClosedCount + "/9 CASES" : shoveCurrentTarget === null ? "TERMINÉ" : String(shoveProjectedMarks[String(shoveCurrentTarget)] || 0) + "/" + shoveMarksPerBox + " MARQUES"}
            validateLabel="VALIDER"
          /> : <NewModeInput currentThrow={currentThrow} setCurrentThrow={setCurrentThrow} multiplier={multiplier} setMultiplier={setMultiplier} onValidate={validate} preferredMethod={config.scoreInputMethod} validateLabel="VALIDER LA VOLÉE" accent={accent} fitMinScale={isLandscapeTablet?0.30:0.36} guideSegmentNumbers={spec.id === "green_vs_red" && target?.kind === "number" ? [target.value] : null} guideBull={spec.id === "green_vs_red" && target?.kind === "bull"} />) : <div style={{ ...panelStyle(accent+"35"),height:"100%",display:"grid",placeItems:"center",textAlign:"center",color:SOFT,fontSize:11,padding:12 }}><div><div style={{fontSize:32}}>🤖</div><b style={{color:accent}}>{activePlayer?.name}</b><div style={{marginTop:5}}>calcule son prochain lancer…</div></div></div>}
        </section>
      </div>}
      {renderClassicQuickModal()}
      {spec.id === "shove_a_penny" && shoveOverlay ? <ShoveTurnBriefing
        phase={shoveOverlay.phase} name={shoveOverlay.name} avatar={shoveOverlay.avatar}
        marks={shoveOverlay.marks} previousMarks={shoveOverlay.previousMarks} accent={accent}
        marksPerBox={shoveMarksPerBox} ruleSet={shoveOverlay.ruleSet} message={shoveOverlay.message}
        onClose={()=>setShoveOverlay(null)} /> : null}
      {visitRecap ? <Wave61VisitRecap recap={visitRecap} accent={isColorDuelMode(spec.id) ? duelTone : accent} onClose={closeVisitRecap} durationMs={isFinishedColorVariant(spec.id) ? 5000 : 3000} /> : null}
      {!visitRecap && state.special?.seriesIntermission ? <Wave61SeriesIntermission data={state.special.seriesIntermission} state={state} profiles={profiles} accent={isColorDuelMode(spec.id) ? duelTone : accent} onContinue={continueSeries} onUndo={canUndo ? doUndo : null} /> : null}
      <style>{`@keyframes wave61VisitRecapCountdown{from{transform:scaleX(1)}to{transform:scaleX(0)}}`}</style>
    </div>;
  }

  if (isLandscapeTablet) {
    const compactHeight = viewportH > 0 && viewportH <= 560;
    const activeMetric = activePlayer ? wave61PrimaryMetric(state, activePlayer.id) : { value: "—", label: "", sub: "" };
    const activeProfile = activePlayer ? (profileById.get(String(activePlayer.id)) || activePlayer) : null;
    const tickerHeight = compactHeight ? 48 : Math.max(58, Math.min(82, Math.round(viewportH * 0.105)));
    const familyBadge = state.family === "survival" || state.family === "combat" ? "⚔️ SURVIE" : state.family === "ascent" ? "⛰️ ASCENSION" : state.family === "conquest" ? "🗺️ CONQUÊTE" : state.family === "deduction" ? "🧩 INDICES" : state.family === "rhythm" ? "⚡ COMBO" : state.family === "race" ? "🏁 COURSE" : state.family === "mission" ? "🗝️ MISSION" : "🎯 ACTION";

    return <div className={spec.id === "mexicain" ? "mex-fiesta-play" : undefined} data-wave61-landscape="three-zone" style={{ height: "100dvh", minHeight: 0, overflow: "hidden", display: "flex", flexDirection: "column", background: `radial-gradient(circle at 50% 0%,${accent}13,transparent 35%)` }}>
      <PageHeader title={spec.id === "mexicain" && modeTicker ? undefined : spec.label} subtitle={spec.id === "mexicain" && modeTicker ? undefined : `${preset.label} · moteur V${WAVE61_ENGINE_VERSION}`} tickerSrc={spec.id === "mexicain" ? modeTicker || undefined : undefined} tickerHeight={spec.id === "mexicain" ? 80 : 92} tickerFit="cover" tickerBottomGap={7} left={<BackDot onClick={() => go?.("wave61_config", { gameId: spec.id })} color={accent} glow={`${accent}88`} />} right={spec.id === "mexicain" ? <button type="button" className="mex-awena-medallion" title="Règles du Mexicain" aria-label="Ouvrir les règles" onClick={()=>setQuickPanel("rules")}><img src="/awena/awena-avatar.webp" alt="Awena"/></button> : <InfoDot title={`${spec.label} — règles`} color={accent} glow={`${accent}77`} content={familyRules(spec, preset)} />} />
      {spec.id !== "mexicain" && modeTicker ? <div data-wave61-landscape-ticker="1" style={{ flex: `0 0 ${tickerHeight}px`, minHeight: 0, padding: "3px 8px 2px", display: "grid", placeItems: "center" }}><img src={modeTicker} alt={spec.label} style={{ width: "min(760px,58vw)", height: tickerHeight - 5, objectFit: "cover", borderRadius: 13, display: "block", border: `1px solid ${accent}44`, boxShadow: `0 8px 24px rgba(0,0,0,.34)` }} /></div> : null}
      {adviceText && spec.id !== "mexicain" ? <div role="status" aria-live="polite" style={{ position: "fixed", zIndex: 95, top: compactHeight ? 56 : 76, right: 10, width: "min(350px,34vw)", borderRadius: 14, padding: "7px 9px", display: "grid", gridTemplateColumns: "34px minmax(0,1fr) auto", gap: 7, alignItems: "center", border: `1px solid ${accent}70`, background: "linear-gradient(145deg,rgba(12,15,26,.97),rgba(5,7,13,.98))", boxShadow: `0 14px 34px rgba(0,0,0,.48),0 0 22px ${accent}20` }}>
        <img src="/awena/awena-avatar.webp" alt="Awena" style={{ width: 34, height: 34, borderRadius: "50%", objectFit: "cover", border: `1px solid ${accent}88` }} />
        <div><div style={{ color: accent, fontSize: 7.8, fontWeight: 1100, letterSpacing: .8 }}>AWENA · CONSEIL</div><div style={{ marginTop: 1, color: "#fff", fontSize: 9.2, fontWeight: 850, lineHeight: 1.28 }}>{adviceText}</div></div>
        {awenaCommentaryEnabled ? <button type="button" aria-label="Répéter le conseil Awena" onClick={() => { lastVoiceAtRef.current = Date.now(); void awena?.say?.(adviceText).catch(() => undefined); }} style={{ width: 28, height: 28, borderRadius: 9, border: `1px solid ${accent}55`, background: `${accent}12`, color: accent, cursor: "pointer" }}>🔊</button> : null}
      </div> : null}

      {state.phase === "finished" ? <div style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: 10, display: "grid", placeItems: "start center" }}><div style={{ width: "min(980px,94vw)" }}><ModeEndPanel title={spec.label} winner={state.winnerId} outcome={state.special?.troupeauSoloDefeat ? "defeat" : undefined} profiles={profiles} legWins={variantSeriesLegWinsForEnd(state, spec.id)} accent={accent} onReplay={replay} onStats={() => go?.("darts_mode_summary", { rec: buildRecord(state, "finished"), mode: spec.id, from: "game_end" })} onHistory={() => go?.("statsHub", { tab: "history", mode: spec.id, focusMatchId: matchIdRef.current })} onConfig={() => go?.("wave61_config", { gameId: spec.id })} onGames={() => go?.("games", { gamesView: "all" })} extra={spec.id === "mexicain" ? <MexicainFinalSummary state={state} profiles={profiles}/> : <Wave61EndSummary state={state} profiles={profiles} accent={accent} familyLabel={preset.label} />} exportActions={spec.id === "mexicain" || spec.id === "shove_a_penny" ? <ShoveFinalExportActions record={buildRecord(state,"finished")} accent={accent} saveError={finalHistorySaveError} onRetrySave={retryFinalHistorySave}/> : null} /></div></div> : <div data-wave61-play-grid="three-zone" style={{ flex: 1, minHeight: 0, overflow: "hidden", display: "grid", gridTemplateColumns: viewportW >= 1180 ? "minmax(0,.78fr) minmax(0,1.05fr) minmax(0,1.17fr)" : "minmax(0,.82fr) minmax(0,1.03fr) minmax(0,1.15fr)", gap: compactHeight ? 6 : 8, padding: compactHeight ? "5px 7px 7px" : "7px 9px 9px" }}>
        <section data-wave61-zone="players" style={{ minWidth: 0, minHeight: 0, overflow: "hidden", display: "flex", flexDirection: "column", gap: 6 }}>

          {spec.id === "mexicain" ? <MexicainActivePlayer player={activePlayer} profile={activeProfile} state={state} currentThrow={currentThrow} onOpenScore={()=>{setMexScoreTab("round");setQuickPanel("stats");}} /> : <div style={{ ...panelStyle(accent + "45"), padding: compactHeight ? 7 : 9, flex: "0 0 auto" }}>
            <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 7, alignItems: "center" }}><div><div style={{ color: accent, fontSize: compactHeight ? 8.4 : 9.5, fontWeight: 1100, letterSpacing: .8 }}>ROUND {roundLabel}/{config.rounds}</div><div style={{ marginTop: 2, color: "#fff", fontSize: compactHeight ? 12 : 14, fontWeight: 1000 }}>{activePlayer?.name || "—"}</div></div><button type="button" onClick={doUndo} disabled={!canUndo} style={{ ...actionStyle(accent, !canUndo), minHeight: compactHeight ? 32 : 36, padding: "0 8px", fontSize: 9 }}>↶ UNDO</button></div>
            {activeProfile ? <div style={{ marginTop: 6 }}><PlayerCard profile={activeProfile} active accent={accent} value={activeMetric.value} subValue={`${activeMetric.label} · ${activeMetric.sub}${teamMode ? ` · Team ${config.teamByPlayer?.[activePlayer?.id] || "?"}` : ""}`} badge={state.eliminated?.[activePlayer?.id || ""] ? "OUT" : null} muted={!!state.eliminated?.[activePlayer?.id || ""]} /></div> : null}
          </div>}
          {spec.id === "mexicain" ? <section className="mex-landscape-roster" aria-label="État des joueurs de la manche">
            <div className="mex-landscape-roster-heading"><span>JOUEURS · RONDA {Number(state.roundIndex || 0) + 1}</span><span>VIES / POINTS VALIDÉS</span></div>
            {(state.players || []).map((player: any) => {
              const p = profileById.get(String(player.id)) || player;
              const image = p.avatarDataUrl || p.avatarUrl || p.avatar || null;
              const eliminated = !!state.eliminated?.[player.id];
              const validated = state.special?.mexicainRoundScores?.[player.id];
              const lives = Math.max(0, Number(state.lives?.[player.id] || 0));
              return <div key={player.id} className={`mex-landscape-roster-row${eliminated ? " is-out" : ""}${activePlayer?.id === player.id ? " is-active" : ""}`}>
                <span className="mex-landscape-roster-avatar">{image ? <img src={image} alt="" /> : String(player.name || "?").slice(0, 1)}</span>
                <div className="mex-landscape-roster-name"><strong>{player.name || "Joueur"}</strong><small>{eliminated ? "ÉLIMINÉ" : activePlayer?.id === player.id ? "EN COURS" : validated == null ? "À JOUER" : "VOLÉE VALIDÉE"}</small></div>
                <div className="mex-landscape-roster-score"><strong>{validated == null ? "—" : Number(validated)}</strong><small>{lives} ♥</small></div>
              </div>;
            })}
          </section> : null}
          {teamMode ? <div style={{ ...panelStyle("rgba(255,255,255,.08)"), padding: 6, display: "flex", gap: 5, flexWrap: "wrap", flex: "0 0 auto" }}>{Object.entries(state.teamScores || {}).map(([team, score]: any) => <span key={team} style={{ borderRadius: 999, padding: "4px 7px", border: `1px solid ${team === "A" ? accent + "55" : "#ff657d55"}`, color: team === "A" ? accent : "#ff8fa0", fontSize: 8.5, fontWeight: 1000 }}>TEAM {team} · {Math.round(Number(score || 0))}</span>)}</div> : null}
          {spec.id !== "mexicain" ? <div data-wave61-player-list="scroll" style={{ flex: 1, minHeight: 0, overflowY: "auto", display: "grid", alignContent: "start", gap: 5, paddingRight: 2 }}>
            {state.players.map((p: any, i: number) => { const prof = profileById.get(String(p.id)) || p; const metric = wave61PrimaryMetric(state, p.id); const eliminated = !!state.eliminated[p.id]; return <div key={p.id} style={{ opacity: state.activePlayerIndex === i ? .72 : 1 }}><PlayerCard profile={prof} active={state.activePlayerIndex === i} accent={accent} value={metric.value} subValue={`${metric.label} · ${metric.sub}${teamMode ? ` · Team ${config.teamByPlayer?.[p.id] || "?"}` : ""}`} badge={eliminated ? "OUT" : null} muted={eliminated} /></div>; })}
          </div> : null}
        </section>

        <section data-wave61-zone="mission" style={{ minWidth: 0, minHeight: 0, overflowY: "auto", display: "grid", alignContent: "start", gap: 6, paddingRight: 2 }}>
          {notice ? <div style={{ borderRadius: 11, padding: "6px 8px", background: `${accent}0d`, border: `1px solid ${accent}2f`, color: "#e9ecf5", fontSize: 9.2, fontWeight: 850 }}>{notice}</div> : null}

      {spec.id !== "mexicain" && config?.modeOptions && Object.keys(config.modeOptions).length ? <div style={{ ...panelStyle(accent + "2d"), padding: "6px 7px", display: "flex", gap: 4, flexWrap: "wrap", alignItems: "center" }}><span style={{ color: accent, fontSize: 7.8, fontWeight: 1100 }}>RÉGLAGES</span>{Object.entries(config.modeOptions).slice(0, compactHeight ? 5 : 9).map(([key, value]: any) => <span key={key} style={{ borderRadius: 999, padding: "3px 5px", border: "1px solid rgba(255,255,255,.09)", background: "rgba(255,255,255,.03)", color: "#cfd5e4", fontSize: 7.4, fontWeight: 850 }}>{key.replace(/([A-Z])/g, " $1").toUpperCase()} · {key.endsWith("Ms") ? `${Number(value) / 1000}s` : typeof value === "boolean" ? (value ? "ON" : "OFF") : String(value)}</span>)}</div> : null}
          {mexicainMenu}
          {renderModeSpecificPanel()}
          {spec.id !== "mexicain" ? <div style={{ ...panelStyle(accent + "3d"), padding: compactHeight ? 8 : 10, display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 8, alignItems: "center" }}>
            <div><div style={{ color: accent, fontSize: 8.5, fontWeight: 1100, letterSpacing: .7 }}>{spec.id === "mexicain" ? "🎯 OBJECTIF DE LA MANCHE" : target ? "OBJECTIF ACTIF" : "OBJECTIF LIBRE"}</div><div style={{ marginTop: 3, color: "#fff", fontSize: compactHeight ? 14 : 17, fontWeight: 1100, lineHeight: 1.12 }}>{spec.id === "golden_dart" ? "Trouve le secteur doré grâce aux indices" : spec.id === "luciole" ? "Mémorise la luciole avant qu'elle s'éteigne" : target?.label || (state.family === "score" ? "Marque le maximum" : spec.id === "align_4" ? "Choisis ta colonne avec le secteur" : "Fais progresser ta mission")}</div>{!compactHeight && spec.id !== "mexicain" ? <div style={{ marginTop: 4, color: SOFT, fontSize: 8.8, lineHeight: 1.35 }}>{spec.infoBody}</div> : null}</div>
            <div style={{ minWidth: compactHeight ? 58 : 70, minHeight: compactHeight ? 54 : 68, borderRadius: 15, border: `1px solid ${accent}66`, background: `${accent}0d`, display: "grid", placeItems: "center", textAlign: "center", color: accent, fontWeight: 1100, fontSize: compactHeight ? 8.5 : 9.5 }}>{familyBadge}</div>
          </div> : null}
          {spec.id !== "mexicain" ? <VisitTimeline visits={state.visits} profiles={profiles} accent={accent} title="ACTIONS DU MOTEUR" limit={compactHeight ? 2 : 3} /> : null}
        </section>

        <section data-wave61-zone="input" aria-label={spec.id === "mexicain" ? "Clavier du Mexicain" : undefined} style={{ minWidth: 0, minHeight: 0, overflowX: "hidden", overflowY: spec.id === "mexicain" ? "auto" : "hidden", overscrollBehaviorY: spec.id === "mexicain" ? "contain" : undefined, WebkitOverflowScrolling: spec.id === "mexicain" ? "touch" : undefined, display: "flex", flexDirection: "column" }}>
          {!activeIsBot ? (spec.id === "mexicain" ? <MexicainTargetInput state={state} currentThrow={currentThrow} setCurrentThrow={setCurrentThrow} onValidate={validate} accent={accent} /> : <NewModeInput currentThrow={currentThrow} setCurrentThrow={setCurrentThrow} multiplier={multiplier} setMultiplier={setMultiplier} onValidate={validate} preferredMethod={config.scoreInputMethod} validateLabel="VALIDER LA VOLÉE" accent={accent} fitMinScale={compactHeight ? 0.28 : 0.34} />) : <div style={{ ...panelStyle(accent + "35"), height: "100%", display: "grid", placeItems: "center", textAlign: "center", color: SOFT, fontSize: 12, padding: 14 }}><div><div style={{ fontSize: 34 }}>🤖</div><b style={{ color: accent }}>{activePlayer?.name}</b><div style={{ marginTop: 6 }}>calcule son prochain lancer…</div></div></div>}
        </section>
      </div>}
      {visitRecap ? <Wave61VisitRecap recap={visitRecap} accent={accent} onClose={closeVisitRecap} durationMs={isColorDuelMode(spec.id) ? 5000 : 3000} /> : null}
      {!visitRecap && state.special?.seriesIntermission ? <Wave61SeriesIntermission data={state.special.seriesIntermission} state={state} profiles={profiles} accent={accent} onContinue={continueSeries} onUndo={canUndo ? doUndo : null} /> : null}
      <style>{`@keyframes wave61VisitRecapCountdown{from{transform:scaleX(1)}to{transform:scaleX(0)}}`}</style>
      {mexicainModal}
    </div>;
  }

  return <div className={spec.id === "mexicain" ? "mex-fiesta-play mex-fiesta-portrait" : undefined} style={{ minHeight: "calc(var(--vh,1vh) * 100)", paddingBottom: 18, background: `radial-gradient(circle at 50% 0%,${accent}13,transparent 35%)` }}>
    {state.special?.seriesIntermission ? <Wave61SeriesIntermission data={state.special.seriesIntermission} state={state} profiles={profiles} accent={accent} onContinue={continueSeries} onUndo={canUndo ? doUndo : null} /> : null}
    <PageHeader title={spec.id === "mexicain" && modeTicker ? undefined : spec.label} subtitle={spec.id === "mexicain" && modeTicker ? undefined : `${preset.label} · moteur V${WAVE61_ENGINE_VERSION}`} tickerSrc={spec.id === "mexicain" ? modeTicker || undefined : undefined} tickerAlt={spec.label} tickerHeight={spec.id === "mexicain" ? 126 : 92} tickerBottomGap={8} tickerFit="cover" left={<BackDot onClick={() => go?.("wave61_config", { gameId: spec.id })} color={accent} glow={`${accent}88`} />} right={spec.id === "mexicain" ? <button type="button" className="mex-awena-medallion" title="Règles du Mexicain" aria-label="Ouvrir les règles" onClick={()=>setQuickPanel("rules")}><img src="/awena/awena-avatar.webp" alt="Awena"/></button> : <InfoDot title={`${spec.label} — règles`} color={accent} glow={`${accent}77`} content={familyRules(spec, preset)} />} />
    {spec.id !== "mexicain" && modeTicker ? <div style={{ padding: "5px 8px 1px", maxWidth: 1040, margin: "0 auto" }}><img src={modeTicker} alt={spec.label} style={{ width: "100%", maxHeight: 210, aspectRatio: "800 / 230", objectFit: "cover", borderRadius: 14, display: "block", border: `1px solid ${accent}44`, boxShadow: `0 10px 30px rgba(0,0,0,.36)` }} /></div> : null}
    {adviceText && spec.id !== "mexicain" ? <div role="status" aria-live="polite" style={{ position: "fixed", zIndex: 95, top: 86, right: 12, width: "min(360px,calc(100vw - 24px))", borderRadius: 16, padding: "9px 10px", display: "grid", gridTemplateColumns: "42px minmax(0,1fr) auto", gap: 9, alignItems: "center", border: `1px solid ${accent}70`, background: "linear-gradient(145deg,rgba(12,15,26,.97),rgba(5,7,13,.98))", boxShadow: `0 16px 42px rgba(0,0,0,.48),0 0 26px ${accent}20` }}>
      <img src="/awena/awena-avatar.webp" alt="Awena" style={{ width: 42, height: 42, borderRadius: "50%", objectFit: "cover", border: `1px solid ${accent}88`, boxShadow: `0 0 14px ${accent}35` }} />
      <div><div style={{ color: accent, fontSize: 8.8, fontWeight: 1100, letterSpacing: 1 }}>AWENA · CONSEIL CIBLE</div><div style={{ marginTop: 2, color: "#fff", fontSize: 10.4, fontWeight: 850, lineHeight: 1.35 }}>{adviceText}</div></div>
      {awenaCommentaryEnabled ? <button type="button" aria-label="Répéter le conseil Awena" onClick={() => { lastVoiceAtRef.current = Date.now(); void awena?.say?.(adviceText).catch(() => undefined); }} style={{ width: 32, height: 32, borderRadius: 10, border: `1px solid ${accent}55`, background: `${accent}12`, color: accent, fontWeight: 1100, cursor: "pointer" }}>🔊</button> : null}
    </div> : null}
    <div style={{ padding: "7px 8px 18px", maxWidth: 1040, margin: "0 auto", display: "grid", gap: 8 }}>
      {spec.id === "mexicain" ? <MexicainActivePlayer player={activePlayer} profile={activeProfile} state={state} currentThrow={currentThrow} onOpenScore={()=>{setMexScoreTab("round");setQuickPanel("stats");}} /> : <div style={{ ...panelStyle(accent + "45"), padding: 9, display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 9, alignItems: "center" }}>
        <div><div style={{ color: accent, fontSize: 10, fontWeight: 1100, letterSpacing: 1 }}>ROUND {roundLabel}/{config.rounds} · {preset.label.toUpperCase()}</div><div style={{ marginTop: 3, color: "#fff", fontSize: 14, fontWeight: 1000 }}>{state.phase === "finished" ? "Partie terminée" : `${activePlayer?.name || "—"} joue`}</div>{spec.id !== "mexicain" && dedicatedPlayHint ? <div style={{ marginTop: 3, color: SOFT, fontSize: 9.2, lineHeight: 1.3 }}>{dedicatedPlayHint}</div> : null}</div>
        <button type="button" onClick={doUndo} disabled={!canUndo} style={actionStyle(accent, !canUndo)}>↶ UNDO</button>
      </div>}
      {mexicainMenu}

      {notice ? <div style={{ borderRadius: 12, padding: "7px 10px", background: `${accent}0d`, border: `1px solid ${accent}2f`, color: "#e9ecf5", fontSize: 10.5, fontWeight: 850 }}>{notice}</div> : null}

      {spec.id !== "mexicain" && config?.modeOptions && Object.keys(config.modeOptions).length ? <div style={{ ...panelStyle(accent + "2d"), padding: "7px 9px", display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
        <span style={{ color: accent, fontSize: 8.8, fontWeight: 1100, letterSpacing: .8 }}>RÉGLAGES MODE</span>
        {Object.entries(config.modeOptions).map(([key, value]: any) => {
          const labels: Record<string,string> = { mineCount: "MINES", scannerStrength: "SCANNER", mineDamage: "DÉGÂTS", connectLength: "ALIGNEMENT", bullColumn: "BULL→COL", codeLength: "CODE", allowRepeats: "RÉPÉTITIONS", cluesPerMiss: "INDICES/ERREUR", sequenceLength: "SÉQUENCE", previewMs: "APERÇU", revealMs: "LUMIÈRE", wrongPenalty: "PÉNALITÉ", headshotBonus: "HEADSHOT", nightDamage: "NUIT", dayVoteMultiplier: "VOTES", medicShield: "BOUCLIER", captureThreshold: "SEUIL", territoryGoal: "OBJECTIF", resourceBoost: "RESSOURCE", baseFort: "FORT", torchStart: "TORCHE", torchDrain: "USURE", chamberNeed: "SALLE", weatherSeverity: "MÉTÉO", oxygenReserve: "OXYGÈNE", climbPower: "ASCENSION", peakThreshold: "SOMMET", burstThreshold: "COSMO", burstDamage: "BURST", shieldCap: "BOUCLIER", energyThreshold: "ÉNERGIE", bullEnergy: "BULL ÉNERGIE", tripleEnergy: "TRIPLE ÉNERGIE", trialNeed: "ÉPREUVE", favorThreshold: "FAVEUR", bullFavor: "BULL FAVEUR", alertGain: "ALERTE", bullStealth: "DISCRÉTION", phaseNeedBonus: "PHASE", attackThreshold: "ATTAQUE", tranquilizerPower: "TRANQ.", securityDamage: "SÉCURITÉ", pullPowerPct: "TRACTION", slipPenalty: "RECUL", bullBoostPct: "BULL", copyPoints: "COPIE", perfectBonus: "PARFAIT", failurePenalty: "ERREUR", missPenaltyPercent: "SANCTION", hitMultiplierPct: "TOUCHES", bustBack: "BUST", bustResetAfter: "RESET BUST", marksPerBox: "MARQUES", overflowRule: "SURPLUS", overflowBonus: "BONUS SURPLUS", finishSteps: "PISTE", tripleAdvance: "TRIPLE", wrongColorAdvance: "MAUV. COULEUR", scoreMultiplierPct: "SCORE", bullBonus: "BULL BONUS", missPenalty: "MISS", collisionResetPct: "COLLISION", collisionScoreBonus: "KNOCK BONUS", fuseLength: "MÈCHE", passFuseBonus: "BONUS PASSE", explosionDamage: "EXPLOSION", infectionPowerPct: "INFECTION", barricadePowerPct: "BARRICADE", curePowerPct: "SOIN", catchLives: "CAPTURE", escapePowerPct: "FUITE", bullProtectionCharges: "PROTECTION", catchThreshold: "SEUIL CAPTURE", crossingGoal: "TRAVERSÉE", runPowerPct: "COURSE", damagePowerPct: "DÉGÂTS", releaseHealth: "LIBÉRATION", compartmentGoal: "COMPART.", floodPowerPct: "INONDATION", pumpPowerPct: "POMPES", refugeGoal: "REFUGE", disasterThreshold: "CATASTROPHE", medkitPowerPct: "MEDKIT", startingArmor: "ARMURE", guardCap: "GARDE", attackPowerPct: "ATTAQUE", movePowerPct: "AVANCÉE", stopPenalty: "STOP", freezeBonus: "FIGÉ", mouseHeadStart: "AVANCE SOURIS", movementPowerPct: "DÉPLACEMENT", bullShortcutPct: "BULL RACCOURCI", ghostGap: "ÉCART FANTÔME", ghostAdvance: "VITESSE FANTÔME", bullPowerCharge: "POWER BULL", bonusMove: "BONUS PISTE", bullShortcut: "RACCOURCI", routePowerPct: "PISTE", dangerLimit: "LIMITE", missSpeedLoss: "PERTE VITESSE", sprintTripleBonus: "TRIPLE SPRINT", relayPerfectBonus: "RELAIS PARFAIT", startAltitude: "ALTITUDE", fallSpeedPct: "CHUTE", parachuteWindowPct: "FENÊTRE", startSpeed: "VITESSE DÉPART", boostPowerPct: "BOOST", windPenalty: "VENT", missJumpPenalty: "FAUTE", paceStep: "RYTHME", bullJumpBonusPct: "BULL SAUT", fixedCutoff: "BUZZER", clutchBonus: "CLUTCH", streakCap: "SÉRIE", phaseNeed: "PHASE", heatGain: "CHALEUR", bullCooling: "REFROID.", directStepPower: "VERROUS", bullJokerPower: "JOKER BULL", penaltyBackAfter: "ERREURS", fuelGainPct: "CARBURANT", stabilityLoss: "STABILITÉ", fuelMinimum: "MIN FUEL", sceneNeed: "PRISES", starPowerPct: "ÉTOILES", boxOfficePct: "BOX-OFFICE", sealNeed: "SCEAU", doomGain: "CYCLE", bullDoomRelief: "BULL CYCLE", waterStart: "EAU DÉPART", waterDrain: "EAU/ERREUR", harvestGoal: "RÉCOLTES", contaminationGain: "CONTAM.", bullDecontam: "DÉCONTAM.", qualityPowerPct: "QUALITÉ", hitOverloadPct: "CHARGE", wrongOverload: "ERREUR ÉLEC.", directAdvance: "CATÉGORIES", bullAdvance: "JOKER BAC", validationBonus: "VALIDATION", basePot: "POT", potGrowth: "CROISSANCE", payoutMultiplierPct: "GAINS", dangerThreshold: "DANGER", dangerPerMiss: "DANGER/ÉCHEC", bullShield: "BULL BOUCLIER", startWallet: "CAISSE DÉPART", targetWallet: "CAISSE CIBLE", missFee: "COÛT MISS", bullRebate: "COUPON BULL", startingCheese: "FROMAGES DÉPART", cheeseGoal: "FROMAGES CIBLE", fableThreshold: "RUSE", bullGuard: "GARDE BULL", missionCount: "MISSIONS", alarmGain: "ALARME/ERREUR", alarmThreshold: "SEUIL ALARME", failBack: "RECUL" };
          const shown = key.endsWith("Ms") ? `${Number(value) / 1000}s` : typeof value === "boolean" ? (value ? "ON" : "OFF") : String(value);
          return <span key={key} style={{ borderRadius: 999, padding: "4px 7px", border: "1px solid rgba(255,255,255,.10)", background: "rgba(255,255,255,.035)", color: "#cfd5e4", fontSize: 8.5, fontWeight: 900 }}>{labels[key] || key.toUpperCase()} · {shown}</span>;
        })}
      </div> : null}

      {teamMode ? <div style={{ ...panelStyle("rgba(255,255,255,.08)"), padding: 8, display: "flex", gap: 8, flexWrap: "wrap" }}>{Object.entries(state.teamScores || {}).map(([team, score]: any) => <span key={team} style={{ borderRadius: 999, padding: "5px 9px", border: `1px solid ${team === "A" ? accent + "55" : "#ff657d55"}`, color: team === "A" ? accent : "#ff8fa0", fontSize: 10, fontWeight: 1000 }}>TEAM {team} · {Math.round(Number(score || 0))}</span>)}</div> : null}

      {spec.id !== "mexicain" ? <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 7 }}>
        {state.players.map((p: any, i: number) => {
          const prof = profileById.get(String(p.id)) || p;
          const metric = wave61PrimaryMetric(state, p.id);
          const eliminated = !!state.eliminated[p.id];
          const pct = preset.defaultGoal > 0 ? Math.min(100, (Number(state.progress[p.id] || state.scores[p.id] || 0) / Math.max(1, config.goal)) * 100) : 0;
          return <div key={p.id} style={{ display: "grid", gap: 4 }}><PlayerCard profile={prof} active={state.phase !== "finished" && state.activePlayerIndex === i} accent={accent} value={metric.value} subValue={`${metric.label} · ${metric.sub}${teamMode ? ` · Team ${config.teamByPlayer?.[p.id] || "?"}` : ""}`} badge={eliminated ? "OUT" : null} muted={eliminated} />{preset.defaultGoal > 0 && state.family !== "survival" && state.family !== "combat" ? <Meter value={state.progress[p.id] || state.scores[p.id] || 0} max={config.goal} accent={accent} /> : null}</div>;
        })}
      </div> : null}

      

      {spec.id === "align_4" ? <Align4Board state={state} accent={accent} /> : null}
      {spec.id === "demineur" ? <MineBoard state={state} accent={accent} /> : null}
      {spec.id === "codebreaker" ? <CodebreakerPanel state={state} accent={accent} /> : null}
      {spec.id === "face_mystere" ? <FaceMysterePanel state={state} accent={accent} /> : null}
      {spec.id === "colin_maillard" ? <ColinBoard state={state} accent={accent} reveal={memoryReveal} onReveal={revealMemory} previewMs={config?.modeOptions?.previewMs || 2000} /> : null}
      {spec.id === "replicat" ? <ReplicatPanel state={state} accent={accent} /> : null}
      {spec.id === "double_down" ? <DoubleDownPanel state={state} accent={accent} target={target} /> : null}
      {spec.id === "nine_dart_century" ? <CenturyPanel state={state} accent={accent} /> : null}
      {spec.id === "green_vs_red" ? <><GreenRedDuelScoreboard state={state} profiles={profiles} accent={accent} /><GreenRedPanel state={state} accent={accent} /></> : spec.id === "black_vs_white" ? <><BlackWhiteDuelScoreboard state={state} profiles={profiles} /><BlackWhitePanel state={state} currentThrow={currentThrow} /></> : null}
      {spec.id === "sniper" ? <SniperPanel state={state} accent={accent} /> : null}
      {spec.id === "luciole" ? <LuciolePanel state={state} accent={accent} reveal={lucioleReveal} /> : null}
      {spec.id === "golden_dart" ? <GoldenDartPanel state={state} accent={accent} /> : null}
      {spec.id === "final_buzzer" ? <FinalBuzzerPanel state={state} accent={accent} /> : null}
      {spec.id === "jackpot" ? <JackpotPanel state={state} accent={accent} /> : null}
      {spec.id === "mafia" ? <MafiaPanel state={state} accent={accent} /> : null}
      {spec.id === "tug_rush" ? <TugRushPanel state={state} accent={accent} /> : null}
      {spec.id === "un_deux_trois_soleil" ? <SoleilPanel state={state} accent={accent} /> : null}
      {spec.id === "chat_souris" ? <ChatSourisPanel state={state} accent={accent} /> : null}
      {spec.id === "maze_chase" ? <MazeChasePanel state={state} accent={accent} /> : null}
      {spec.id === "chien_chat" ? <ChienChatPanel state={state} accent={accent} /> : null}
      {spec.id === "roller_coaster" ? <RollerCoasterPanel state={state} accent={accent} /> : null}
      {spec.id === "athletisme" ? <AthleticsPanel state={state} accent={accent} /> : null}
      {spec.id === "chute_libre" ? <FreefallPanel state={state} accent={accent} /> : null}
      {spec.id === "tyrolien" ? <TyrolienPanel state={state} accent={accent} /> : null}
      {spec.id === "saut_a_la_corde" ? <JumpRopePanel state={state} accent={accent} /> : null}
      {spec.id === "heist_180" ? <Heist180Panel state={state} accent={accent} /> : null}
      {spec.id === "escape_game" ? <EscapeGamePanel state={state} accent={accent} /> : null}
      {spec.id === "objectif_lune" ? <ObjectifLunePanel state={state} accent={accent} /> : null}
      {spec.id === "hollywood" ? <HollywoodPanel state={state} accent={accent} /> : null}
      {spec.id === "calendrier_maya" ? <MayaPanel state={state} accent={accent} /> : null}
      {spec.id === "pyramides" ? <PyramidesPanel state={state} accent={accent} /> : null}
      {spec.id === "draco_spheres" ? <DracoSpheresPanel state={state} accent={accent} /> : null}
      {spec.id === "mythologie" ? <MythologiePanel state={state} accent={accent} /> : null}
      {spec.id === "jardinier" ? <JardinierPanel state={state} accent={accent} /> : null}
      {spec.id === "microscopia" ? <MicroscopiaPanel state={state} accent={accent} /> : null}
      {spec.id === "disjoncte" ? <DisjonctePanel state={state} accent={accent} /> : null}
      {spec.id === "petit_bac" ? <PetitBacPanel state={state} accent={accent} /> : null}
      {spec.id === "mexicain" ? <MexicainPanel state={state} accent={accent} avatarFor={mexAvatarFor} /> : null}
    {spec.id === "hot_potato" ? <HotPotatoPanel state={state} accent={accent} /> : null}
      {spec.id === "zombie_siege" ? <ZombieSiegePanel state={state} accent={accent} /> : null}
      {spec.id === "le_loup" ? <LoupPanel state={state} accent={accent} /> : null}
      {spec.id === "eperviers" ? <EperviersPanel state={state} accent={accent} /> : null}
      {spec.id === "ballon_prisonnier" ? <DodgeballPanel state={state} accent={accent} /> : null}
      {spec.id === "iceberg" ? <IcebergPanel state={state} accent={accent} /> : null}
      {spec.id === "jurassic_dart" ? <JurassicPanel state={state} accent={accent} /> : null}
      {spec.id === "apocalypse" ? <ApocalypsePanel state={state} accent={accent} /> : null}
      {spec.id === "mistigri" ? <MistigriPanel state={state} accent={accent} /> : null}
      {spec.id === "radin" ? <RadinPanel state={state} accent={accent} /> : null}
      {spec.id === "corbeau_renard" ? <CorbeauRenardPanel state={state} accent={accent} /> : null}
      {spec.id === "darts_impossible" ? <DartsImpossiblePanel state={state} accent={accent} /> : null}
      {spec.id === "knockback" ? <KnockbackPanel state={state} accent={accent} /> : null}
      {spec.id === "spartacus" ? <SpartacusPanel state={state} accent={accent} /> : null}
      {spec.id === "cosmo_knights" ? <CosmoKnightsPanel state={state} accent={accent} /> : null}
      {spec.id === "vikings" ? <VikingsPanel state={state} accent={accent} /> : null}
      {spec.id === "black_flag" ? <BlackFlagPanel state={state} accent={accent} /> : null}
      {spec.id === "menhir_mayhem" ? <MenhirMayhemPanel state={state} accent={accent} /> : null}
      {spec.id === "attila" ? <AttilaPanel state={state} accent={accent} /> : null}
      {spec.id === "poseidon" ? <PoseidonPanel state={state} accent={accent} /> : null}
      {spec.id === "cheval_de_troie" ? <ChevalTroiePanel state={state} accent={accent} /> : null}
      {spec.id === "sabaudia_dauphine" ? <SabaudiaDauphinePanel state={state} accent={accent} /> : null}
      {spec.id === "galaxies" ? <GalaxiesPanel state={state} accent={accent} /> : null}
      {spec.id === "mont_blanc" ? <MontBlancPanel state={state} accent={accent} /> : null}
      {spec.id === "everest" ? <EverestPanel state={state} accent={accent} /> : null}
      {spec.id === "summit_14" ? <Summit14Panel state={state} accent={accent} /> : null}

      {state.phase !== "finished" ? <>
        {spec.id !== "mexicain" ? <div style={{ ...panelStyle(accent + "3d"), padding: 10, display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 10, alignItems: "center" }}>
          <div><div style={{ color: accent, fontSize: 9.5, fontWeight: 1100, letterSpacing: .8 }}>{spec.id === "mexicain" ? "🎯 OBJECTIF DE LA MANCHE" : target ? "OBJECTIF ACTIF" : "OBJECTIF LIBRE"}</div><div style={{ marginTop: 4, color: "#fff", fontSize: 18, fontWeight: 1100 }}>{spec.id === "golden_dart" ? "Trouve le secteur doré grâce aux indices" : spec.id === "luciole" ? "Mémorise la luciole avant qu'elle s'éteigne" : target?.label || (state.family === "score" ? "Marque le maximum" : spec.id === "align_4" ? "Choisis ta colonne avec le secteur" : "Fais progresser ta mission")}</div>{spec.id !== "mexicain" ? <div style={{ marginTop: 4, color: SOFT, fontSize: 9.8, lineHeight: 1.4 }}>{spec.infoBody}</div> : null}</div>
          <div style={{ minWidth: 76, minHeight: 76, borderRadius: 18, border: `1px solid ${accent}66`, background: `${accent}0d`, display: "grid", placeItems: "center", textAlign: "center", color: accent, fontWeight: 1100, fontSize: 11 }}>{state.family === "survival" || state.family === "combat" ? "⚔️\nSURVIE" : state.family === "ascent" ? "⛰️\nASCENSION" : state.family === "conquest" ? "🗺️\nCONQUÊTE" : state.family === "deduction" ? "🧩\nINDICES" : state.family === "rhythm" ? "⚡\nCOMBO" : state.family === "race" ? "🏁\nCOURSE" : state.family === "mission" ? "🗝️\nMISSION" : "🎯\nACTION"}</div>
        </div> : null}

        {!activeIsBot ? (spec.id === "mexicain" ? <MexicainTargetInput state={state} currentThrow={currentThrow} setCurrentThrow={setCurrentThrow} onValidate={validate} accent={accent} /> : <NewModeInput currentThrow={currentThrow} setCurrentThrow={setCurrentThrow} multiplier={multiplier} setMultiplier={setMultiplier} onValidate={validate} preferredMethod={config.scoreInputMethod} validateLabel="VALIDER LA VOLÉE" accent={accent} />) : <div style={{ ...panelStyle(accent + "35"), textAlign: "center", color: SOFT, fontSize: 11, padding: 14 }}><b style={{ color: accent }}>{activePlayer?.name}</b> calcule son prochain lancer…</div>}
        {spec.id !== "mexicain" ? <VisitTimeline visits={state.visits} profiles={profiles} accent={accent} title="ACTIONS DU MOTEUR" limit={5} /> : null}
      </> : <ModeEndPanel title={spec.label} winner={state.winnerId} outcome={state.special?.troupeauSoloDefeat ? "defeat" : undefined} profiles={profiles} legWins={variantSeriesLegWinsForEnd(state, spec.id)} accent={accent} onReplay={replay} onStats={() => go?.("darts_mode_summary", { rec: buildRecord(state, "finished"), mode: spec.id, from: "game_end" })} onHistory={() => go?.("statsHub", { tab: "history", mode: spec.id, focusMatchId: matchIdRef.current })} onConfig={() => go?.("wave61_config", { gameId: spec.id })} onGames={() => go?.("games", { gamesView: "all" })} extra={spec.id === "mexicain" ? <MexicainFinalSummary state={state} profiles={profiles}/> : <Wave61EndSummary state={state} profiles={profiles} accent={accent} familyLabel={preset.label} />} exportActions={spec.id === "mexicain" || spec.id === "shove_a_penny" ? <ShoveFinalExportActions record={buildRecord(state,"finished")} accent={accent} saveError={finalHistorySaveError} onRetrySave={retryFinalHistorySave}/> : null} />}
    </div>
    {mexicainModal}
  </div>;
}
