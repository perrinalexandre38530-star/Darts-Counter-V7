import React, { useEffect, useLayoutEffect, useState } from "react";
import DartsSpecialZonesRulesVisual from "../components/DartsSpecialZonesRulesVisual";
import "./PublicLandingPage.css";
import publicP9Fr from "./publicWebsiteP9/fr.html?raw";
import publicP9En from "./publicWebsiteP9/en.html?raw";
import awena from "../assets/running/home_actions/running_discipline_awena.webp";
import darts from "../assets/games/logo-darts.webp";
import petanque from "../assets/games/logo-petanque.webp";
import tossit from "../assets/games/logo-tossit.webp";
import { TOSSIT_MODES, TOSSIT_PLANNED } from "./tossit/tossitEngine";
import babyfoot from "../assets/games/logo-babyfoot.webp";
import pingpong from "../assets/games/logo-pingpong.webp";
import molkky from "../assets/games/logo-molkky.webp";
import running from "../assets/games/logo-running-performance.webp";
import fit from "../assets/games/logo-fit-performance.webp";
import esports from "../assets/games/logo-esports.webp";
import dice from "../assets/games/logo-dicegame.webp";
import football from "../assets/games/logo-foot.webp";
import gegeDeglingue from "../assets/avatars/crados-bots/deglingos_gege_deglingue.webp";
import greenMachine from "../assets/avatars/bots-pro/green-machine.png";
import trainingTickerFr from "../assets/tickers/ticker_training_center_fr.webp";
import trainingTickerEn from "../assets/tickers/ticker_training_center_en.webp";
import { DARTS_GAMES as BASE_DARTS_GAMES, type DartsGameDef } from "../games/dartsGameRegistry";
import { DARTS_PUBLIC_RULE_AUDIT } from "../games/dartsPublicRulesAudit";
import { useLang, type Lang } from "../contexts/LangContext";
import { ptit1RulesCopy } from "../games/ptit1/ptit1LocalizedRules";


// Some legacy rule illustrations are absent from this reference ZIP. Optional
// imports retain the original artwork when present in the full repository.
const legacyMedia = import.meta.glob([
  "../assets/LOGO.webp",
  "../assets/games/logo-chess.webp",
  "../assets/games/logo-billard.webp",
  "../assets/games/logo-archery.webp",
  "../assets/games/logo-tennis.webp",
  "../assets/games/logo-frisbee.webp",
  "../assets/games/logo-pickleball.webp",
  "../assets/games/logo-volley.webp",
  "../assets/games/logo-cornhole.webp",
  "../assets/games/logo-basket.webp",
  "../assets/games/logo-rugby.webp",
  "../assets/games/logo-badminton.webp",
  "../assets/games/logo-padel.webp",
  "../assets/avatars/firefighter-bots/kael.webp",
  "../assets/avatars/killer-bots/zeno.webp",
  "../assets/avatars/attrape-moi/eliaz.png",
  "../assets/avatars/loterie-bots/lucky.webp",
  "../assets/public-landing/screen-sports.webp",
  "../assets/public-landing/screen-x01.webp",
  "../assets/public-landing/screen-stats.webp",
  "../assets/public-landing/languages-22-fr.webp",
  "../assets/public-landing/languages-22-en.webp",
  "../assets/petanque_explain/petanque_explain_vertical.webp",
  "../assets/petanque_explain/petanque_explain_horizontal.webp",
  "../assets/ptit1/ptit1_config_classique.webp",
  "../assets/ptit1/ptit1_rules_recap_vertical.webp",
  "../assets/ptit1/ptit1_rules_recap_horizontal.webp",
  "../assets/ptit1/ptit1_rules_recap_vertical_en.webp",
  "../assets/ptit1/ptit1_rules_recap_horizontal_en.webp",
  "../assets/rules/darts-single-zones/zone_petit_simple.webp",
  "../assets/rules/darts-single-zones/zone_gros_simple.webp",
  "../assets/rules/darts-single-zones/zone_petit_simple_en.webp",
  "../assets/rules/darts-single-zones/zone_gros_simple_en.webp",
  "../assets/gros6-zones/zone_outer_ring.webp",
  "../assets/gros6-zones/zone_closed_4.webp",
  "../assets/gros6-zones/zone_closed_6.webp",
  "../assets/gros6-zones/zone_closed_8_top.webp",
  "../assets/gros6-zones/zone_closed_8_bottom.webp",
  "../assets/gros6-zones/zone_closed_9.webp",
  "../assets/gros6-zones/zone_closed_10.webp",
  "../assets/gros6-zones/zone_closed_14.webp",
  "../assets/gros6-zones/zone_closed_16.webp",
  "../assets/gros6-zones/zone_closed_18_top.webp",
  "../assets/gros6-zones/zone_closed_18_bottom.webp",
  "../assets/gros6-zones/zone_closed_19.webp",
  "../assets/gros6-zones/zone_closed_20.webp",
], { eager: true, import: "default" }) as Record<string, string>;
const logo = legacyMedia["../assets/LOGO.webp"] || "/seo/p9/mss.webp";
const chess = legacyMedia["../assets/games/logo-chess.webp"];
const billard = legacyMedia["../assets/games/logo-billard.webp"];
const archery = legacyMedia["../assets/games/logo-archery.webp"];
const tennis = legacyMedia["../assets/games/logo-tennis.webp"];
const frisbee = legacyMedia["../assets/games/logo-frisbee.webp"];
const pickleball = legacyMedia["../assets/games/logo-pickleball.webp"];
const volley = legacyMedia["../assets/games/logo-volley.webp"];
const cornhole = legacyMedia["../assets/games/logo-cornhole.webp"];
const basket = legacyMedia["../assets/games/logo-basket.webp"];
const rugby = legacyMedia["../assets/games/logo-rugby.webp"];
const badminton = legacyMedia["../assets/games/logo-badminton.webp"];
const padel = legacyMedia["../assets/games/logo-padel.webp"];
const kael = legacyMedia["../assets/avatars/firefighter-bots/kael.webp"];
const zeno = legacyMedia["../assets/avatars/killer-bots/zeno.webp"];
const eliaz = legacyMedia["../assets/avatars/attrape-moi/eliaz.png"];
const lucky = legacyMedia["../assets/avatars/loterie-bots/lucky.webp"];
const screenSports = legacyMedia["../assets/public-landing/screen-sports.webp"];
const screenX01 = legacyMedia["../assets/public-landing/screen-x01.webp"];
const screenStats = legacyMedia["../assets/public-landing/screen-stats.webp"];
const languages22Fr = legacyMedia["../assets/public-landing/languages-22-fr.webp"];
const languages22En = legacyMedia["../assets/public-landing/languages-22-en.webp"];
const petanqueExplainPortrait = legacyMedia["../assets/petanque_explain/petanque_explain_vertical.webp"];
const petanqueExplainLandscape = legacyMedia["../assets/petanque_explain/petanque_explain_horizontal.webp"];
const ptit1ExampleVisual = legacyMedia["../assets/ptit1/ptit1_config_classique.webp"];
const ptit1RulesRecapPortrait = legacyMedia["../assets/ptit1/ptit1_rules_recap_vertical.webp"];
const ptit1RulesRecapLandscape = legacyMedia["../assets/ptit1/ptit1_rules_recap_horizontal.webp"];
const ptit1RulesRecapPortraitEn = legacyMedia["../assets/ptit1/ptit1_rules_recap_vertical_en.webp"];
const ptit1RulesRecapLandscapeEn = legacyMedia["../assets/ptit1/ptit1_rules_recap_horizontal_en.webp"];
const smallSingleZoneVisual = legacyMedia["../assets/rules/darts-single-zones/zone_petit_simple.webp"];
const bigSingleZoneVisual = legacyMedia["../assets/rules/darts-single-zones/zone_gros_simple.webp"];
const smallSingleZoneVisualEn = legacyMedia["../assets/rules/darts-single-zones/zone_petit_simple_en.webp"];
const bigSingleZoneVisualEn = legacyMedia["../assets/rules/darts-single-zones/zone_gros_simple_en.webp"];
const zoneOuterRing = legacyMedia["../assets/gros6-zones/zone_outer_ring.webp"];
const zoneClosed4 = legacyMedia["../assets/gros6-zones/zone_closed_4.webp"];
const zoneClosed6 = legacyMedia["../assets/gros6-zones/zone_closed_6.webp"];
const zoneClosed8Top = legacyMedia["../assets/gros6-zones/zone_closed_8_top.webp"];
const zoneClosed8Bottom = legacyMedia["../assets/gros6-zones/zone_closed_8_bottom.webp"];
const zoneClosed9 = legacyMedia["../assets/gros6-zones/zone_closed_9.webp"];
const zoneClosed10 = legacyMedia["../assets/gros6-zones/zone_closed_10.webp"];
const zoneClosed14 = legacyMedia["../assets/gros6-zones/zone_closed_14.webp"];
const zoneClosed16 = legacyMedia["../assets/gros6-zones/zone_closed_16.webp"];
const zoneClosed18Top = legacyMedia["../assets/gros6-zones/zone_closed_18_top.webp"];
const zoneClosed18Bottom = legacyMedia["../assets/gros6-zones/zone_closed_18_bottom.webp"];
const zoneClosed19 = legacyMedia["../assets/gros6-zones/zone_closed_19.webp"];
const zoneClosed20 = legacyMedia["../assets/gros6-zones/zone_closed_20.webp"];

const landingTickerAssets = import.meta.glob("../assets/tickers/*.{png,webp}", {
  eager: true,
  import: "default",
}) as Record<string, string>;

const LANDING_EXPLANATION_VISUALS = {
  closest_center: {
    portrait: petanqueExplainPortrait,
    landscape: petanqueExplainLandscape,
    alt: "Awena vous explique le mode PETANQUE : enrôlement des fléchettes, analyse caméra, classement et points.",
  },
} as const;

const MSS_EXCLUSIVE_DARTS = new Set(["darts_firefighter", "crados", "bss_king", "attrape_moi", "loterie", "menteur", "president", "kilo_de_merde", "pendu", "cargo", "ptit_hun"]);
const NEW_PUBLIC_DARTS = new Set(["kilo_de_merde", "bss_king", "ptit_hun", "mistigri", "corbeau_renard", "radin", "darts_impossible", "chase", "split_score", "black_vs_white", "three_colors", "la_suite", "color_call", "bim_bam_boum", "saute_moutons", "troupeau_en_danger", "une_ptite_raclette", "top_10", "tic_tac_toe"]);
const DARTS_CATEGORY_LABEL: Record<string,string> = {
  classic: "GRANDS CLASSIQUES",
  variant: "VARIANTES",
  challenge: "DÉFIS",
  fun: "FUN",
  training: "ENTRAÎNEMENT",
};

const PTIT1_SPECIAL_ZONE_VISUALS = [
  { id: "outer_numbers_ring", image: zoneOuterRing, titleFr: "Contour extérieur", titleEn: "Outer ring", bodyFr: "Anneau extérieur situé au-delà du double. Il représente la grande zone périphérique hors lit classique.", bodyEn: "Outer ring beyond the double bed. It represents the large peripheral off-board area." },
  { id: "closed_4", image: zoneClosed4, titleFr: "Hors cible 4", titleEn: "Off-target 4", bodyFr: "Zone spéciale externe alignée sur le secteur 4.", bodyEn: "External special area aligned with sector 4." },
  { id: "closed_6", image: zoneClosed6, titleFr: "Hors cible 6", titleEn: "Off-target 6", bodyFr: "Zone spéciale externe alignée sur le secteur 6.", bodyEn: "External special area aligned with sector 6." },
  { id: "closed_8_top", image: zoneClosed8Top, titleFr: "Hors cible 8 haut", titleEn: "Off-target 8 top", bodyFr: "Zone spéciale externe au-dessus du secteur 8.", bodyEn: "External special area above sector 8." },
  { id: "closed_8_bottom", image: zoneClosed8Bottom, titleFr: "Hors cible 8 bas", titleEn: "Off-target 8 bottom", bodyFr: "Zone spéciale externe sous le secteur 8.", bodyEn: "External special area below sector 8." },
  { id: "closed_9", image: zoneClosed9, titleFr: "Hors cible 9", titleEn: "Off-target 9", bodyFr: "Zone spéciale externe alignée sur le secteur 9.", bodyEn: "External special area aligned with sector 9." },
  { id: "closed_10", image: zoneClosed10, titleFr: "Hors cible 10", titleEn: "Off-target 10", bodyFr: "Zone spéciale externe alignée sur le secteur 10.", bodyEn: "External special area aligned with sector 10." },
  { id: "closed_14", image: zoneClosed14, titleFr: "Hors cible 14", titleEn: "Off-target 14", bodyFr: "Zone spéciale externe alignée sur le secteur 14.", bodyEn: "External special area aligned with sector 14." },
  { id: "closed_16", image: zoneClosed16, titleFr: "Hors cible 16", titleEn: "Off-target 16", bodyFr: "Zone spéciale externe alignée sur le secteur 16.", bodyEn: "External special area aligned with sector 16." },
  { id: "closed_18_top", image: zoneClosed18Top, titleFr: "Hors cible 18 haut", titleEn: "Off-target 18 top", bodyFr: "Zone spéciale externe au-dessus du secteur 18.", bodyEn: "External special area above sector 18." },
  { id: "closed_18_bottom", image: zoneClosed18Bottom, titleFr: "Hors cible 18 bas", titleEn: "Off-target 18 bottom", bodyFr: "Zone spéciale externe sous le secteur 18.", bodyEn: "External special area below sector 18." },
  { id: "closed_19", image: zoneClosed19, titleFr: "Hors cible 19", titleEn: "Off-target 19", bodyFr: "Zone spéciale externe alignée sur le secteur 19.", bodyEn: "External special area aligned with sector 19." },
  { id: "closed_20", image: zoneClosed20, titleFr: "Hors cible 20", titleEn: "Off-target 20", bodyFr: "Zone spéciale externe alignée sur le secteur 20.", bodyEn: "External special area aligned with sector 20." },
] as const;

const PUBLIC_RULE_CONFIG_COPY: Record<string,string> = {
  x01: "Avant de jouer, choisissez le score de départ (301, 501, 701 ou 901), le mode d’entrée et de sortie (Simple, Double ou Master selon les options proposées), puis le format du match en legs et en sets. Vous pouvez également régler l’ordre des joueurs, les sons et la voix lorsque ces options sont activées.",
  cricket: "La configuration permet de choisir les participants et les variantes proposées par le Cricket, puis de préparer la partie autour des cibles 15, 16, 17, 18, 19, 20 et Bull. Les options disponibles déterminent notamment la façon de fermer les cibles et de comptabiliser les points pendant la partie.",
  killer: "Avant le lancement, sélectionnez les joueurs puis la manière d’attribuer les numéros. La configuration permet de préparer la phase où chaque joueur devient Killer, puis la phase d’élimination. Lorsque les options correspondantes sont disponibles, vous pouvez aussi jouer avec des bots IA et adapter leur niveau.",
  shanghai: "Choisissez les joueurs et les paramètres de la partie avant de commencer. Le jeu fait ensuite progresser la cible de round en round ; l’objectif est de marquer sur le numéro demandé et de rechercher un Shanghai en réalisant un simple, un double et un triple du même numéro pendant le même round.",
  battle_royale: "La configuration sert à préparer les participants, le format de la confrontation et les éventuelles options d’élimination proposées par ce mode. Chaque joueur doit ensuite survivre aux manches successives jusqu’à la condition de victoire prévue par la partie.",
  warfare: "Avant la partie, répartissez les participants dans les camps prévus par le mode et choisissez les options disponibles. La partie se joue ensuite comme un affrontement : les touches valides attaquent les cibles adverses et la victoire dépend de la destruction ou de l’élimination du camp opposé.",
  five_lives: "Chaque joueur commence avec un nombre de vies défini par le mode. La configuration permet de choisir les participants et les options disponibles ; pendant la partie, chaque volée doit respecter l’objectif imposé sous peine de perdre une vie. Le dernier joueur encore en jeu remporte la partie.",
  chase: "Variante des 5 vies : chaque joueur part avec 5 vies par défaut, joue 3 fléchettes et doit égaler ou dépasser le score de la volée précédente. À chaque échec, il perd une vie, mais sa propre volée devient la référence à battre. Ordre initial aléatoire, fixé ou déterminé par la Bull, puis mélangé après chaque cycle complet. Le dernier survivant remporte la partie.",
  gros_6: "Avant le lancement, choisissez les joueurs ou les équipes, la gestion des vies et les options de cible proposées par le mode. Gros 6 commence sur le simple 6 : le joueur dispose de trois fléchettes pour atteindre la cible active. Une validation permet d’imposer la cible suivante ; un échec fait perdre une vie selon les règles choisies. Les bots IA peuvent être ajoutés lorsque cette option est activée.",
  golf: "La configuration permet de choisir les joueurs et le parcours proposé par le mode. Chaque manche correspond à un trou et à une cible précise ; le but est de terminer le parcours avec le meilleur résultat possible en optimisant chaque volée.",
  scram: "Préparez les participants et les rôles prévus par la variante avant de lancer la partie. Scram oppose généralement un joueur qui ferme les cibles à un joueur qui cherche à marquer dessus ; les rôles et le comptage sont ensuite inversés afin de comparer les performances.",
  enculette: "Choisissez les joueurs et le nombre de rounds avant de commencer. Chaque volée ajoute son score au total, avec les pénalités prévues par le mode lorsqu’une volée ne rapporte rien. La configuration sert surtout à fixer la durée de la partie et les conditions de classement.",
  cricket_cut_throat: "Préparez les participants comme pour un Cricket, puis utilisez la variante Cut Throat : une fois une cible fermée de votre côté, les points supplémentaires sont envoyés aux adversaires qui ne l’ont pas encore fermée. La configuration permet d’adapter le format de la partie et les participants.",
  killer_progressive: "Choisissez les joueurs, puis laissez le mode attribuer ou déterminer le numéro de chacun selon les règles proposées. La progression vers le statut de Killer et les conditions d’élimination sont ensuite gérées automatiquement pendant la partie.",
  super_bull: "Définissez le nombre de rounds et, lorsqu’il est proposé, l’objectif à atteindre. SUPER BULL est centré sur les deux zones du centre : BULL25 rapporte 25 points et BULL50 rapporte 50 points. La configuration permet d’adapter la durée du défi aux joueurs.",
  happy_mille: "Choisissez les participants, le nombre de rounds et l’objectif de score proposé par le mode. Chaque volée fait progresser le total ; le but est d’atteindre l’objectif fixé, avec les règles de fin prévues par la variante.",
  v170: "Réglez le nombre de rounds puis lancez le défi. L’objectif est de réaliser une volée totalisant exactement 170 ; chaque réussite est comptabilisée par le mode afin de départager les joueurs à la fin du nombre de manches prévu.",
  challenge: "Choisissez une cible de 1 à 20 ou le Bull, puis définissez le nombre de volées du défi. La partie mesure ensuite la capacité de chaque joueur à atteindre précisément cette cible pendant toute la session.",
  count_up: "Choisissez les participants, le nombre de rounds et éventuellement un objectif de score. Toutes les fléchettes valides s’ajoutent au total : la configuration permet donc d’en faire soit un défi limité en manches, soit une course vers un score cible.",
  split_score: "Variante officielle de HALVE-IT : chaque joueur commence avec 40 points. Neuf manches de 3 fléchettes imposent successivement 15, 16, n’importe quel double, 17, 18, n’importe quel triple, 19, 20 et Bull. Seules les touches valides sont ajoutées ; aucune touche valide divise le score total par deux (arrondi inférieur). Le plus gros score final gagne, en solo, joueurs, équipes ou avec des bots IA.",
  halve_it: "HALVE-IT est le jeu principal : configurez les joueurs, les équipes, les bots IA, le score de départ et le parcours de cibles (7, 9 ou 12 manches). Chaque volée comporte 3 fléchettes ; aucune touche conforme divise le score en deux. Sa variante SPLIT SCORE propose un départ fixe à 40 points et un parcours officiel de 9 manches. Les deux sont accessibles depuis leurs écrans de configuration.",
  bobs_27: "Le défi démarre avec 27 points et parcourt successivement les doubles D1 à D20 puis le Double Bull. La configuration prépare les participants et la session ; chaque double réussi fait progresser le score, tandis que les échecs appliquent la pénalité propre à Bob’s 27.",
  shooter: "Choisissez les joueurs et la séquence de cibles proposée par le mode. La configuration permet d’adapter le parcours de précision et les zones autorisées avant de lancer la série de volées.",
  baseball: "Préparez les joueurs pour les neuf manches. À la manche N, le numéro N devient la cible : simple, double et triple produisent des valeurs différentes. Le mode comptabilise automatiquement les runs et gère le classement final.",
  attrape_moi: "Configurez les participants et les paramètres de poursuite proposés par le mode, notamment l’avance du Fuyard lorsqu’elle est réglable. La partie oppose ensuite le Fuyard aux poursuivants jusqu’à ce qu’il s’échappe ou soit rattrapé.",
  football: "Choisissez les joueurs ou équipes et les paramètres du match proposés par le mode. La partie reproduit une rencontre de football avec possession, phases d’attaque et occasions de marquer, le moteur gérant automatiquement l’évolution du match.",
  rugby: "Préparez les participants ou équipes et le format de rencontre. La progression se fait à travers les zones prévues par le terrain de jeu jusqu’à l’essai, avec les transformations et règles spécifiques gérées par le moteur.",
  capital: "Choisissez les participants et le nombre de rounds. Chaque manche impose un objectif différent — par exemple doubles, triples, nombres pairs ou impairs — et seuls les tirs conformes à la contrainte active sont pris en compte.",
  departements: "Choisissez la carte ou la variante territoriale proposée, puis les participants. Les touches permettent ensuite de conquérir ou défendre les zones correspondantes ; la configuration adapte la partie au territoire sélectionné.",
  darts_firefighter: "Choisissez les membres de la brigade, les éventuels bots IA et les options de mission proposées. Pendant la partie, les touches déclenchent les actions de lutte contre l’incendie sur la carte ; le Bull et le Double Bull peuvent produire des actions spéciales selon les règles du mode.",
  cargo: "Choisissez les participants et les paramètres de mission disponibles. Chaque joueur doit réussir les séries et contrats demandés pour charger sa cargaison ; le moteur suit automatiquement la progression des palettes et les objectifs accomplis.",
  demineur: "Choisissez les participants et les paramètres de grille proposés. Les secteurs 1 à 20 correspondent aux cases du terrain : une touche révèle une case et les indices permettent de déduire où se trouvent les mines. L’objectif est de sécuriser la grille sans provoquer d’explosion.",
  heist_180: "Préparez les joueurs ou équipes et les paramètres du casse. La partie enchaîne préparation, ouverture du coffre, récupération du butin puis évasion ; les réussites aux fléchettes font progresser l’opération tandis que les erreurs augmentent la pression de l’alarme.",
  mexicain: "LE MEXICAIN : cible aléatoire commune à toute la manche (1 à 20 ou BULL). Chaque joueur lance trois fléchettes. Seules les touches sur la cible sont comptées, avec leurs multiplicateurs. Le plus petit score perd une vie, sauf si tous les joueurs sont à égalité. Le dernier survivant gagne.",
  hot_potato: "Choisissez les participants et les réglages de la manche. La patate chaude circule entre les joueurs : réussir l’objectif demandé permet de la transmettre, tandis que le compte à rebours maintient la pression jusqu’à l’explosion et à la perte d’une vie.",
  zombie_siege: "Configurez les survivants, les équipes et les paramètres de siège disponibles. Les touches servent à attaquer, défendre ou gérer la contamination ; selon l’évolution de la partie, un joueur peut rejoindre la horde et modifier l’équilibre du combat.",
  un_deux_trois_soleil: "Choisissez les joueurs et la longueur de la course proposée. Les réussites permettent d’avancer pendant les phases autorisées ; lorsque le jeu passe en STOP, les erreurs ou actions interdites déclenchent les pénalités prévues. Le premier à atteindre l’arrivée gagne.",
  le_loup: "Choisissez les participants et les paramètres de poursuite. Un joueur prend le rôle du Loup tandis que les autres tentent de conserver leur avance ; les zones touchées font progresser la poursuite, permettent de fuir ou peuvent transmettre le rôle selon la règle active.",
  chat_souris: "Préparez les joueurs ou équipes et les paramètres de la poursuite. La Souris cherche à progresser sur son parcours tandis que le Chat réduit l’écart ; chaque volée peut accélérer la fuite, rapprocher le poursuivant ou déclencher la capture.",
  eperviers: "Choisissez les participants et le format de la traversée. Les joueurs doivent progresser sans se faire capturer par l’Épervier ; les captures modifient progressivement la manche jusqu’à la condition de victoire prévue.",
  colin_maillard: "Configurez les participants et la difficulté proposée. Les informations utiles sont masquées ou révélées progressivement : il faut mémoriser les indices, déduire les bonnes zones puis les atteindre avec les fléchettes.",
  ballon_prisonnier: "Répartissez les joueurs ou équipes et choisissez les paramètres disponibles. Les touches servent à attaquer les adversaires, éviter l’élimination et, selon les zones spéciales, libérer des prisonniers. Le moteur suit automatiquement les vies et l’état des équipes.",
  final_buzzer: "Choisissez les équipes, le nombre de manches et les contraintes proposées. Chaque manche impose un objectif sous pression du chronomètre ; les résultats successifs alimentent le score jusqu’au buzzer final.",
  maze_chase: "Choisissez les participants et le parcours proposé. Les secteurs de la cible commandent la progression dans le labyrinthe ; bonus, raccourcis et poursuivants modifient la course jusqu’à la sortie.",
  escape_game: "Préparez les joueurs ou équipes et la durée de la mission. La partie enchaîne des énigmes adaptées aux fléchettes — codes, clés, séquences et cadenas — qu’il faut résoudre avant la fin du temps imparti.",
  iceberg: "Choisissez l’équipage et les paramètres de survie. Les tirs servent à préserver l’intégrité du navire, réparer les compartiments et répondre aux événements maritimes ; la partie se termine par la survie, l’évacuation ou la perte du bâtiment.",
  objectif_lune: "Préparez les joueurs ou équipes et les paramètres de mission. Les différentes phases demandent de gérer carburant, décollage, orbite puis alunissage ; simples, doubles et triples influencent la puissance, la précision et la consommation.",
  roller_coaster: "Choisissez les participants et le parcours. Les touches font progresser le wagon à travers montées, descentes, aiguillages et zones de boost ; la gestion de la vitesse et des choix de trajectoire détermine l’arrivée.",
  jackpot: "Configurez les participants, le nombre de manches et les options proposées. Chaque volée génère une combinaison ; certaines associations déclenchent multiplicateurs, mini-jackpots ou jackpot majeur et alimentent le classement.",
  hollywood: "Choisissez les joueurs ou équipes et le format du tournage. Chaque manche correspond à une scène avec son propre objectif — précision, cascade, box-office ou finale — et les performances construisent le résultat du film.",
  mafia: "Choisissez les participants puis laissez le mode distribuer les rôles et préparer les phases de jour et de nuit. Les performances aux fléchettes influencent les actions, pouvoirs et accusations sans révéler immédiatement les camps.",
  codebreaker: "Choisissez les joueurs et la difficulté du code. Une combinaison secrète de zones de la cible doit être retrouvée ; après chaque tentative, le jeu fournit des indices sur les éléments corrects et leur position afin d’affiner la déduction.",
  hi_score: "Choisissez les participants, le nombre de rounds et éventuellement les bots IA. Il n’y a aucune cible imposée : chaque fléchette conserve sa valeur réelle et le but est simplement d’accumuler le plus gros total possible. À la fin des rounds configurés, le classement est établi selon le score total.",
  green_vs_red: "GREEN VS RED se joue à deux. Le joueur 1 suit la piste verte 1-4-6-15-17-19-16-11-9-5 puis BULL ; le joueur 2 suit la piste rouge 20-12-14-8-7-3-2-10-13-18 puis BULL. À chaque numéro, seuls le DOUBLE et le TRIPLE comptent, une fois chacun au maximum. Tout D/T de la couleur adverse retire sa valeur du score. La dernière étape accepte BULL25 et DBULL50 ; le meilleur total gagne.",
  shove_a_penny: "SHOVE HA’PENNY : fermez les numéros de 1 à 9 dans l’ordre de votre choix, à trois marques par case. Simple = 1, double = 2, triple = 3. Les surplus peuvent être offerts aux adversaires, mais la marque gagnante doit être personnelle. Modes : victoire au premier joueur, classement complet sans limite de tours ou rounds limités. Variante électronique disponible : 15 à 20 puis Bull, dans l’ordre.",
  nine_dart_century: "Le défi est fixe : atteindre exactement 100 points en trois volées, soit neuf fléchettes maximum. Les touches conservent leur valeur réelle. Si une volée fait dépasser 100, elle est annulée comme un bust ; atteindre exactement 100 provoque la victoire immédiate. Les bots IA et leur difficulté peuvent être configurés.",
  double_down: "La partie suit neuf contrats fixes : 15, 16, n’importe quel double, 17, 18, n’importe quel triple, 19, 20 puis Bull. Seules les touches conformes au contrat actif rapportent. Si aucune fléchette de la volée ne valide le contrat, le score cumulé est divisé par deux.",
  knockback: "Choisissez au moins deux participants, en individuel ou en équipes, puis le nombre de rounds et la difficulté. Chaque volée génère une attaque calculée à partir des touches et du score réalisé ; l’adversaire ciblé perd des points de vie. Un joueur à zéro PV est éliminé et le dernier joueur — ou la dernière équipe — encore actif remporte le combat.",
  replicat: "Choisissez les participants, l’objectif de copies, le nombre de rounds et la difficulté. La première volée crée la séquence de référence ; les suivantes doivent la reproduire fléchette par fléchette. En Facile, le même numéro suffit ; en Normal, le segment doit être identique ; en Difficile, toute la séquence doit être parfaite pour progresser.",
  mistigri: "Choisissez les participants ou deux équipes, le nombre de rounds, les vies, la difficulté et éventuellement des bots IA. Cette première version dédiée utilise le moteur Survival : l’objectif est d’éviter de conserver le Mistigri et de transmettre la pression au bon moment. Les réglages exclusifs supplémentaires du mode restent prévus pour une évolution ultérieure.",
  radin: "Choisissez les participants ou deux équipes, le nombre de rounds, la difficulté et éventuellement des bots IA. Le principe consiste à accumuler un pactole tout en limitant les pertes et en faisant payer les mauvaises décisions aux adversaires. Cette première version utilise le moteur Score ; des paramètres avancés propres à Radin pourront encore compléter la configuration.",
  corbeau_renard: "Choisissez les participants ou deux équipes, le nombre de rounds, la difficulté et éventuellement des bots IA. Inspiré de la fable, le mode repose sur la ruse : protéger son butin et exploiter les ouvertures adverses. Le moteur Mission, la sauvegarde, la reprise et l’historique sont déjà intégrés à cette première version.",
  darts_impossible: "Choisissez les participants ou deux équipes, le nombre de rounds, la difficulté et éventuellement des bots IA. Le mode propose un défi d’infiltration et de précision fondé sur des contrats exigeants. La base actuelle permet déjà de jouer des parties complètes ; des réglages experts supplémentaires pourront enrichir les futures missions.",
  align_4: "Choisissez les participants puis la longueur de l’alignement à réaliser : 3, 4 ou 5 jetons. Le Bull peut également être configuré pour envoyer le jeton vers une colonne centrale ou vers le bord. Chaque réussite place un jeton sur la grille ; le premier joueur qui réalise l’alignement demandé remporte la partie.",
  apocalypse: "Réglez la solidité nécessaire du refuge, le seuil de catastrophe et la puissance des medkits déclenchés par le Bull. Les joueurs doivent renforcer leur abri tout en limitant la montée du chaos ; les réussites sécurisent la survie alors que les erreurs rapprochent la catastrophe.",
  athletisme: "Choisissez le coefficient général des épreuves et les bonus proposés, notamment le bonus de Triple au sprint et celui du relais parfait 20→19→18. La partie enchaîne plusieurs disciplines inspirées de l’athlétisme et transforme les performances aux fléchettes en résultats d’épreuves.",
  attila: "Réglez la résistance des cités, le nombre de territoires à dominer et le gain de terreur. Chaque volée sert à conquérir et consolider des territoires ; la partie se termine lorsque l’objectif de domination configuré est atteint.",
  black_flag: "Choisissez la résistance des îles et des forts, le nombre de zones nécessaires pour gagner et l’intensité du gain de butin. Les joueurs progressent comme des équipages pirates : ils attaquent les positions, accumulent le butin et cherchent à contrôler suffisamment de zones pour l’emporter.",
  calendrier_maya: "Réglez la progression nécessaire pour chaque sceau, l’avancée de la fin du cycle provoquée par les erreurs et la réduction obtenue grâce au Bull. Il faut compléter les sceaux successifs avant que le compteur du cycle n’atteigne son seuil critique.",
  cheval_de_troie: "Choisissez la vitesse à laquelle l’alerte monte sur une erreur, la réduction d’alerte accordée par le Bull et la difficulté des différentes phases. La mission demande de progresser discrètement à travers l’infiltration et le siège sans laisser l’alerte devenir incontrôlable.",
  chien_chat: "Réglez la puissance des bonus Os / Poisson, la distance du raccourci obtenu au Bull et la puissance générale sur la piste. Le Chien et le Chat progressent sur leur parcours en exploitant les bonus et les raccourcis jusqu’à la condition d’arrivée prévue.",
  chute_libre: "Choisissez l’altitude de départ, la vitesse de chute et la largeur de la fenêtre d’ouverture du parachute. Le joueur doit gérer sa descente et réussir les objectifs au bon moment : une chute plus rapide ou une fenêtre plus étroite augmente fortement la difficulté.",
  cosmo_knights: "Réglez le seuil nécessaire pour déclencher le Cosmo Burst, sa puissance et la capacité maximale du bouclier cosmos. Les touches chargent l’énergie et alimentent la défense ; atteindre le seuil permet de lancer une attaque spéciale plus puissante.",
  disjoncte: "Choisissez la surcharge générée par les réussites, la pénalité de surcharge provoquée par une erreur et la puissance de refroidissement du Bull. Il faut produire suffisamment d’énergie sans laisser le système dépasser sa limite ; le Bull sert de soupape pour reprendre le contrôle.",
  draco_spheres: "Réglez le seuil d’énergie requis pour obtenir l’orbe bonus ainsi que l’énergie gagnée grâce au Bull et aux Triples. Les joueurs chargent progressivement leur jauge en visant les zones les plus rentables ; atteindre le seuil permet d’activer le bonus prévu par le mode.",
  darts_poker: "Choisissez les participants puis jouez six fléchettes pour construire la meilleure main de cinq cartes. Les secteurs 1 à 20 portent chacun une carte visible qui est remplacée lorsqu’elle est récupérée. Les Doubles donnent des jetons Échange, les Triples et le Bull des jetons Choix, et le Double Bull agit comme Joker. La meilleure combinaison de poker remporte la manche.",
  knockout: "Choisissez les participants et les paramètres d’élimination proposés. Knockout est référencé comme une variante de survie par score proche des 5 Vies ; son moteur spécifique reste indiqué comme à compléter dans le registre actuel, donc la fiche publique ne présente pas de règles supplémentaires comme déjà disponibles.",
  loterie: "Choisissez le nombre de cartons par joueur et la variante. En LOTERIE, une volée produit un total à retrouver sur les cartons, avec une plage adaptée au niveau. En EXPRESS, le jeu demande un simple, un double ou un triple exact avec un nombre d’essais limité. Toutes les occurrences correspondantes sont révélées et le premier carton entièrement complété gagne.",
  fifty_one_by_five: "Choisissez les participants, la cible finale — 31, 51, 71 ou 101 selon les variantes proposées — et la règle de bust. Chaque joueur lance trois fléchettes : la somme de la volée ne rapporte que si elle est divisible par 5, puis le quotient est ajouté au score. Il faut atteindre exactement l’objectif configuré.",
  looper: "Choisissez les participants et les paramètres de vies. Le meneur pose une cible précise et le joueur suivant doit la reproduire exactement, y compris la distinction entre simple intérieur et simple extérieur. Une réussite permet de poser la cible suivante ; un échec coûte une vie. Le dernier survivant remporte la partie.",
  call_three: "Choisissez les participants et le nombre de rounds. Avant chaque volée, trois cibles sont appelées et doivent être jouées dans l’ordre, une cible par fléchette. Un Simple vaut 1 point, un Double 2 et un Triple 3. Une fois tous les rounds terminés, le meilleur total gagne.",
  steeplechase: "Choisissez les participants puis lancez la course autour de la cible. Le parcours part du 20 et suit l’ordre physique des petits simples jusqu’au 5. Des haies imposent notamment T13, T17, T8 et T5 avant l’arrivée au Bull. Le premier joueur qui boucle entièrement le parcours gagne.",
  closest_center: "Choisissez les joueurs puis activez le format souhaité : nombre de manches, mode individuel ou équipes A/B et méthode de scoring (tous les impacts classés ou seul le plus proche). Avant la première manche, chaque joueur enrôle ses 3 fléchettes devant la caméra. Le mode contrôle aussi que les sets restent suffisamment distincts pour garantir l’attribution automatique des impacts.",
  ptit_hun: "Choisissez les participants puis configurez librement l’anti-score : durée, score de départ, valeur du gros simple, sanctions Double/Triple/Bull25/MISS, DBULL, Zéro Absolu, Triple Nul et Bouclier du Hun. Le Jackpot peut afficher une ou deux zones spéciales uniquement sur des Doubles ou Triples ; toucher la zone annule toute la volée et lui donne 0 point. À la fin, le score le plus bas gagne.",
  pendu: "Choisissez les participants et les paramètres de survie. Le joueur actif annonce ou reçoit un défi qu’il doit réussir, puis les autres tentent de le reproduire. Chaque échec ajoute une partie au pendu ; lorsque le dessin est complet, le joueur est éliminé. Le dernier survivant gagne.",
  menteur: "Choisissez les participants et le nombre de vies. À chaque tour, il faut surenchérir sur l’annonce précédente ou accuser le joueur de mentir. Le joueur défié tente alors de réaliser son contrat avec sa volée : s’il échoue il perd une vie, sinon c’est le challenger qui est pénalisé.",
  crados: "Choisissez les joueurs ou équipes, les paramètres de manche et les options disponibles. Les secteurs de la cible se couvrent progressivement de crasse aux couleurs des joueurs. Marcher dans la crasse adverse contamine votre jauge tandis que le Bull peut nettoyer. Le dernier joueur ou camp encore en jeu remporte la manche.",
  bss_king: "Choisissez les participants, puis le quota de 3, 5 ou 7 écussons avant le Trône. À chaque tournée, tous les joueurs tentent le même objectif avec jusqu’à 3 fléchettes et le meilleur score gagne 1 écusson ; une égalité en tête ne donne rien. Activez ou non les défis BSS Chaos, puis choisissez le couronnement : Bull ou DBull, ou DBull uniquement. Dès que le quota d’écussons est atteint, toucher le Bull final demandé donne immédiatement la victoire et le titre de BSS KING.",
  castle: "Choisissez les participants et l’objectif de construction. Chaque joueur possède son propre numéro : un Simple ajoute 1 brique, un Double 2 et un Triple 3. Toucher le numéro d’un adversaire détruit le même nombre de briques dans son château. Dans la règle classique, le premier à construire 15 briques gagne.",
  gotcha: "Choisissez les participants, le total cible et le mode de sortie Straight, Double ou Master lorsqu’il est proposé, ainsi que la règle de bust. Tous commencent à zéro et progressent vers le total exact. Si votre score cumulé devient exactement égal à celui d’un adversaire, GOTCHA : son score est remis à zéro.",
  training_finish_do: "Choisissez un score de départ et saisissez les impacts réels. Terminez sur un double ou BULL50 ; les routes de sortie sont recalculées après chaque fléchette.",
  training_x01: "Choisissez le score de départ et les paramètres d’entraînement X01. La session travaille la construction de score, les fins de manche et la régularité ; les statistiques enregistrent vos performances pour suivre votre progression au fil des séances.",
  tour_horloge: "Choisissez le parcours d’entraînement et les paramètres disponibles. Le principe consiste à toucher successivement les nombres demandés autour de la cible ; la session mesure votre précision et votre progression sur l’ensemble du tour.",
  training_doubleio: "Choisissez le type d’exercice Double In ou Double Out et les paramètres de session. L’entraînement se concentre sur les doubles nécessaires pour entrer ou terminer un X01 et conserve les résultats utiles à votre suivi de précision.",
  training_challenges: "Sélectionnez le challenge d’entraînement et sa durée ou son objectif lorsqu’ils sont proposés. Chaque exercice impose une contrainte précise afin de travailler un aspect particulier du lancer et de comparer les résultats entre sessions.",
  training_super_bull: "Définissez la durée de la session et les paramètres proposés. L’entraînement est entièrement centré sur BULL25 et BULL50 afin de mesurer la précision, la régularité et l’efficacité sur le centre de la cible.",
  training_precision_gauntlet: "Choisissez les paramètres de la session puis suivez la succession de cibles imposées. Precision Gauntlet mesure votre capacité à rester précis lorsque les objectifs changent et conserve les résultats de la série.",
  training_time_attack: "Réglez la durée du contre-la-montre et les paramètres disponibles. Le but est d’enchaîner le plus efficacement possible les objectifs demandés avant la fin du temps, avec un suivi du rythme et du résultat final.",
  training_repeat_master: "Choisissez la durée ou le nombre de répétitions de la session. Repeat Master demande de reproduire plusieurs fois la même cible ou séquence afin de travailler la constance et de mesurer le taux de réussite.",
  training_ghost: "Configurez la session et la référence à battre lorsqu’elle est proposée. Ghost Mode vous oppose à une performance de référence : chaque volée permet de voir si vous êtes en avance ou en retard et de travailler votre régularité sous pression.",
  bim_bam_boum: "Choisissez les participants, le nombre de rounds, le format 1 manche / BO / FT et le contrat BIM → BAM → BOUM. En Classique, la volée doit enchaîner Simple, Double puis Triple sur le même secteur. Réglez le bonus BOUM, l'activation du SUPER BOUM et l'éventuelle pénalité en cas de combo raté.",
  saute_moutons: "Choisissez le format 1 manche / BO / FT, la longueur de la piste, le bonus accordé lorsqu'un mouton en dépasse un autre et la puissance des Bulls. Simple avance d'une case, Double de deux, Triple de trois ; Bull 25 et DBull 50 déclenchent de grands bonds. Le premier joueur qui atteint l'arrivée gagne la manche.",
  troupeau_en_danger: "Choisissez le format 1 manche / BO / FT, la taille du troupeau, le nombre de vagues, la difficulté des loups et la puissance du Patou. Chaque volée doit produire assez de défense pour repousser la pression de la meute. Une défense insuffisante fait perdre des moutons ; Bull et DBull activent les meilleures protections du Patou et du Berger.",
  une_ptite_raclette: "Choisissez le format 1 manche / BO / FT, le nombre de raclettes à servir, la quantité de fromage, pommes de terre et charcuterie nécessaire pour une assiette, puis les bonus et pénalités. Simples, Doubles et Triples ajoutent 1, 2 ou 3 portions. Les Bulls ajoutent des portions à chaque ingrédient et une recette complète sert immédiatement une raclette.",
  black_vs_white: "Choisissez les participants puis attribuez les pistes NOIRE et BLANCHE. Réglez le comportement des Doubles/Triples (bonus, neutre ou pénalité), le bonus BULL ainsi que les pénalités de mauvaise couleur, MISS et D/T. Le nombre de rounds détermine la durée de la partie.",
  three_colors: "Choisissez les participants et le nombre de rounds. À chaque volée, vous devez obtenir trois couleurs différentes parmi NOIR, BLANC, VERT et ROUGE. Seules les volées complètes à trois couleurs marquent la somme réelle de leurs impacts.",
  la_suite: "Choisissez les participants, le nombre de rounds, l’ordre LIBRE ou STRICT et le modèle de scoring. Une volée doit former trois nombres consécutifs ; sinon elle vaut zéro. En scoring réel, les multiplicateurs sont conservés ; en scoring secteurs, seuls les numéros sont additionnés.",
  color_call: "Choisissez les participants, le nombre de rounds et le bonus de volée parfaite. À chaque tour, une couleur NOIRE, BLANCHE, VERTE ou ROUGE est appelée. Seuls les impacts correspondant à cette couleur marquent ; trois réussites sur la même volée peuvent déclencher le bonus configuré.",
};

function publicRuleConfigCopy(game: DartsGameDef, lang: Lang, tr: (key:string, fallback:string) => string) {
  const generic = tr("rules.configNarrative", "Avant de lancer la partie, vous choisissez les joueurs et les réglages proposés par ce mode. Vous pouvez adapter le format de partie et les paramètres de jeu disponibles depuis son écran de configuration.");
  // The detailed audited copy is currently authored in French. For every other
  // language, prefer its translated generic configuration text unless a
  // dedicated game translation exists, so French can never leak into EN/ES/etc.
  if (lang !== "fr") return tr(`game.${game.id}.configNarrative`, generic);
  return PUBLIC_RULE_CONFIG_COPY[game.id]
    || "Avant de lancer la partie, choisissez les participants puis adaptez les paramètres proposés par ce mode depuis son écran de configuration. Les réglages affichés sont ceux réellement disponibles pour cette variante.";
}

const PUBLIC_LANGUAGES: ReadonlyArray<{ code: Lang; label: string; flag: string }> = [
  { code: "fr", label: "Français", flag: "🇫🇷" },
  { code: "en", label: "English", flag: "🇬🇧" },
  { code: "es", label: "Español", flag: "🇪🇸" },
  { code: "de", label: "Deutsch", flag: "🇩🇪" },
  { code: "it", label: "Italiano", flag: "🇮🇹" },
  { code: "pt", label: "Português", flag: "🇵🇹" },
  { code: "nl", label: "Nederlands", flag: "🇳🇱" },
  { code: "pl", label: "Polski", flag: "🇵🇱" },
  { code: "ro", label: "Română", flag: "🇷🇴" },
  { code: "sr", label: "Srpski", flag: "🇷🇸" },
  { code: "hr", label: "Hrvatski", flag: "🇭🇷" },
  { code: "da", label: "Dansk", flag: "🇩🇰" },
  { code: "no", label: "Norsk", flag: "🇳🇴" },
  { code: "sv", label: "Svenska", flag: "🇸🇪" },
  { code: "is", label: "Íslenska", flag: "🇮🇸" },
  { code: "cs", label: "Čeština", flag: "🇨🇿" },
  { code: "tr", label: "Türkçe", flag: "🇹🇷" },
  { code: "ar", label: "العربية", flag: "🇸🇦" },
  { code: "ru", label: "Русский", flag: "🇷🇺" },
  { code: "hi", label: "हिन्दी", flag: "🇮🇳" },
  { code: "zh", label: "中文", flag: "🇨🇳" },
  { code: "ja", label: "日本語", flag: "🇯🇵" },
];


// Public catalogue only: FINISH DO is already routed via the Training hub.
const DARTS_GAMES: DartsGameDef[] = BASE_DARTS_GAMES.some(g => g.id === "training_finish_do") ? BASE_DARTS_GAMES : [...BASE_DARTS_GAMES, {
  id: "training_finish_do", label: "FINISH DO", category: "training", entry: "training", tab: "training", ready: true,
  maxPlayers: 1, supportsTeams: false, supportsBots: false, statsKey: "training:finish_do", infoTitle: "FINISH DO",
  infoBody: "Entraînement aux sorties Double Out : termine sur un double ou BULL50. En cas de BUST, le score revient à sa valeur de début de volée. Awena propose des combinaisons et des plans B.",
}];

function landingTickerFor(gameId: string, lang: Lang): string | null {
  const alias: Record<string,string> = {
    fifty_one_by_five: "51_by_5",
    mario_kart: "darts_racer",
    departements: "territories_fr",
    training_finish_do: "finish_do",
    training_super_bull: "super_bull",
    ptit_hun: "ptit_1",
  };
  const id = alias[gameId] || gameId;
  const candidates = lang === "fr" ? [`ticker_${id}_fr.webp`,`ticker_${id}_fr.png`,`ticker_${id}.webp`,`ticker_${id}.png`] : [`ticker_${id}_en.webp`,`ticker_${id}_en.png`,`ticker_${id}.webp`,`ticker_${id}.png`];
  for (const wanted of candidates) {
    const hit = Object.entries(landingTickerAssets).find(([key]) => key.endsWith("/"+wanted));
    if (hit) return hit[1];
  }
  return null;
}

function publicTossitTickerFor(modeId: string, lang: Lang): string {
  const imageId = modeId === "classic" ? "tossit_classic" : modeId === "speed" ? "tossit_speed" :
    ["target", "border"].includes(modeId) ? "tossit_target" :
    ["battle", "sniper", "conquest", "river", "cornhole", "goalkeeper", "football_pitch", "thief_cop", "reach", "rainbow", "chores", "bottle"].includes(modeId) ? `tossit_${modeId}` : "tossit_games";
  return landingTickerFor(imageId, lang) || tossit;
}
function publicTossitDescription(modeId: string, description: string, lang: Lang): string {
  if (String(lang).startsWith("fr")) return description;
  const english: Record<string,string> = {
    thief_cop: "Alternate roles across four rounds. The Cop scores for arrests; a takedown secures a round.",
    reach: "Throw as high as possible on a smooth vertical surface. Height and stuck darts determine the MSS challenge ranking.",
    rainbow: "Build colourful rings, shapes or towers. Use the optional MSS creative challenge score to compare your attempts.",
    chores: "Assign household tasks using a chore target poster. Free Day and special hits cancel tasks; a noncompetitive MSS family session.",
    bottle: "An alcohol-free MSS bottle target challenge: closest dart and darts stuck on the bottle score points.",
  };
  return english[modeId] ?? description;
}
function tossitObjectiveForPublic(modeId: string, target: number, lang: Lang) {
  const fr = String(lang).startsWith("fr");
  if (["battle", "conquest"].includes(modeId)) return fr ? "Format MSS : manches gagnées" : "MSS format: rounds won";
  if (modeId === "sniper") return fr ? "Objectif : empilement sur Mega dart" : "Goal: stack on Mega dart";
  if (modeId === "football_pitch") return fr ? "Premier à 5 buts • chemin validé manuellement" : "First to 5 goals • manually verified dart path";
  if (modeId === "cornhole") return fr ? "Exactement 21 points • annulation & bust" : "Exactly 21 points • cancellation & bust";
  if (modeId === "thief_cop") return fr ? "4 manches • seul le policier marque" : "4 rounds • only the cop scores";
  if (modeId === "reach") return fr ? "Défi MSS • record de hauteur en cm" : "MSS challenge • best height in cm";
  if (modeId === "rainbow") return fr ? "Défi créatif • barème de points MSS" : "Creative challenge • MSS points format";
  if (modeId === "chores") return fr ? "Affectation des tâches • sans vainqueur" : "Task assignment • noncompetitive";
  if (modeId === "bottle") return fr ? "3/5 manches • barème MSS sans alcool" : "3/5 rounds • alcohol-free MSS scoring";
  if (modeId === "tictac") return fr ? "Aligner 3 ou 4 ventouses" : "Connect 3 or 4 darts";
  return fr ? `Objectif : ${target} points` : `Target: ${target} points`;
}

function publicDartsUrl(id: string) {
  const locale = new URLSearchParams(window.location.hash.split("?")[1] || "").get("lang");
  return `#/welcome/darts/${encodeURIComponent(id)}${locale === "fr" || locale === "en" ? "?lang=" + locale : ""}`;
}

function forcePublicPageTop() {
  const root = document.scrollingElement || document.documentElement;
  root.scrollTop = 0;
  document.documentElement.scrollTop = 0;
  document.body.scrollTop = 0;
  window.scrollTo(0, 0);
}

function openPublicDartsRule(event: React.MouseEvent<HTMLAnchorElement>, id: string) {
  event.preventDefault();
  // pushState is intentional: unlike assigning location.hash, it does not ask
  // the browser to restore the previous vertical position of this hash route.
  window.history.pushState(null, "", publicDartsUrl(id));
  forcePublicPageTop();
  window.dispatchEvent(new HashChangeEvent("hashchange"));
  window.requestAnimationFrame(forcePublicPageTop);
  window.setTimeout(forcePublicPageTop, 0);
  window.setTimeout(forcePublicPageTop, 80);
  window.setTimeout(forcePublicPageTop, 250);
}

function isPublicDartsDevelopment(game: DartsGameDef) {
  const audit = DARTS_PUBLIC_RULE_AUDIT[game.id];
  if (audit?.status === "available") return false;
  if (audit?.status === "development") return true;
  return !game.ready || game.tab === "mode_not_ready";
}

function isFrenchRulesVisual(lang?: string) {
  return String(lang || "fr").toLowerCase().startsWith("fr");
}

function DartsSingleZoneVisuals({ smallLabel, bigLabel, lang, className = "" }: { smallLabel: string; bigLabel: string; lang?: string; className?: string }) {
  const isFr = isFrenchRulesVisual(lang);
  const smallVisual = isFr ? smallSingleZoneVisual : smallSingleZoneVisualEn;
  const bigVisual = isFr ? bigSingleZoneVisual : bigSingleZoneVisualEn;
  return <section className={`mssSingleZoneVisuals ${className}`.trim()} aria-label={`${smallLabel} / ${bigLabel}`}>
    <figure><img src={smallVisual} alt={smallLabel} loading="lazy" decoding="async"/><figcaption>{smallLabel}</figcaption></figure>
    <figure><img src={bigVisual} alt={bigLabel} loading="lazy" decoding="async"/><figcaption>{bigLabel}</figcaption></figure>
  </section>;
}

function Ptit1ResponsiveRecapVisual({ alt, lang }: { alt: string; lang?: string }) {
  const isFr = isFrenchRulesVisual(lang);
  const portrait = isFr ? ptit1RulesRecapPortrait : ptit1RulesRecapPortraitEn;
  const landscape = isFr ? ptit1RulesRecapLandscape : ptit1RulesRecapLandscapeEn;
  return <figure className="mssPtit1RecapVisual">
    <picture>
      <source media="(orientation: portrait)" srcSet={portrait} />
      <img src={landscape} alt={alt} loading="lazy" decoding="async" />
    </picture>
  </figure>;
}

function ptit1SpecialZoneVisuals(lang: Lang) {
  const isFr = String(lang || "fr").toLowerCase().startsWith("fr");
  return PTIT1_SPECIAL_ZONE_VISUALS.map((item) => ({
    ...item,
    title: isFr ? item.titleFr : item.titleEn,
    body: isFr ? item.bodyFr : item.bodyEn,
  }));
}

function Ptit1PublicRules({ lang }: { lang: Lang }) {
  const c = ptit1RulesCopy(lang);
  const recapAlt = String(lang || "fr").toLowerCase().startsWith("fr")
    ? "Récapitulatif visuel du mode P'TIT 1 avec règles, zone de petit simple, exemple de tour et affichage en jeu."
    : "Visual summary of P'TIT 1 showing the rules, the small single area, a sample visit and the in-game screen.";
  const specialZonesIntro = String(lang || "fr").toLowerCase().startsWith("fr")
    ? "Ces visuels montrent les zones spéciales déjà disponibles. Elles correspondent aux zones hors cible ou périphériques utilisées par le mode lorsqu'elles sont activées."
    : "These visuals show the special zones already available. They correspond to off-board or peripheral areas used by the mode when they are enabled.";
  const specialZonesTitle = String(lang || "fr").toLowerCase().startsWith("fr") ? "ZONES SPÉCIALES" : "SPECIAL ZONES";
  const recapTitle = String(lang || "fr").toLowerCase().startsWith("fr") ? "RÉCAPITULATIF VISUEL" : "VISUAL SUMMARY";
  const recapBody = String(lang || "fr").toLowerCase().startsWith("fr")
    ? "En portrait, l'image verticale est affichée automatiquement. En paysage, la version horizontale prend le relais."
    : "In portrait, the vertical artwork is shown automatically. In landscape, the horizontal version is used.";
  const specialZones = ptit1SpecialZoneVisuals(lang);
  const definitions = [
    [c.smallLabel, c.small, "#74f3cf"],
    [c.bigLabel, c.big, "#ffb54d"],
    [c.doubleLabel, c.double, "#72d8ff"],
    [c.tripleLabel, c.triple, "#d28cff"],
    [c.bull25Label, c.bull25, "#ff8f70"],
    [c.dbullLabel, c.dbull, "#7ce8ff"],
    [c.missLabel, c.miss, "#ff6b7a"],
    [c.jackpotLabel, c.jackpot, "#ffd84d"],
    [c.tripleNulLabel, c.tripleNul, "#c9a4ff"],
    [c.shieldLabel, c.shield, "#75efbd"],
    [c.zeroLabel, c.zero, "#6fdcff"],
  ] as const;
  return <section className="mssPtit1RuleContent" id="regles">
    <article className="mssPtit1RuleIntro">
      <div><span>01</span><h2>{c.principleTitle}</h2><p>{c.principle}</p></div>
      <div><span>02</span><h2>{c.victoryTitle}</h2><p>{c.victory}</p></div>
    </article>
    <article className="mssPtit1RecapSection">
      <div className="mssPtit1GlossaryHead"><span>03</span><h2>{recapTitle}</h2></div>
      <p className="mssPtit1RecapLead">{recapBody}</p>
      <Ptit1ResponsiveRecapVisual alt={recapAlt} lang={String(lang || "fr")} />
    </article>
    <DartsSingleZoneVisuals smallLabel={c.smallLabel} bigLabel={c.bigLabel} lang={String(lang || "fr")} className="is-ptit1" />
    <article className="mssPtit1Glossary">
      <div className="mssPtit1GlossaryHead"><span>04</span><h2>{c.glossaryTitle}</h2></div>
      <div className="mssPtit1GlossaryGrid">
        {definitions.map(([label, body, color]) => <div key={label} style={{"--ptit-rule-color": color} as React.CSSProperties}><strong>{label}</strong><p>{body}</p></div>)}
      </div>
    </article>
    <aside className="mssPtit1ConfigNote" id="configuration"><b>05</b><p>{c.configNote}</p></aside>
    <article className="mssPtit1SpecialZones">
      <div className="mssPtit1GlossaryHead"><span>06</span><h2>{specialZonesTitle}</h2></div>
      <p className="mssPtit1SpecialZonesLead">{specialZonesIntro}</p>
      <DartsSpecialZonesRulesVisual lang={String(lang || "fr")} borderColor="rgba(255,216,77,.45)" />
      <div className="mssPtit1SpecialZonesGrid">
        {specialZones.map((zone) => <div key={zone.id} className="mssPtit1SpecialZoneCard"><img src={zone.image} alt={zone.title} loading="lazy" decoding="async" /><div><strong>{zone.title}</strong><p>{zone.body}</p></div></div>)}
      </div>
    </article>
    <article className="mssPtit1Example">
      <div className="mssPtit1ExampleArt"><img src={ptit1ExampleVisual} alt={c.exampleImageAlt} loading="lazy" decoding="async" /></div>
      <div className="mssPtit1ExampleCopy">
        <span>07</span><h2>{c.exampleTitle}</h2><p>{c.exampleLead}</p>
        <div className="mssPtit1ExampleMath"><b>{c.example1}</b><b>{c.example2}</b><b>{c.example3}</b></div>
        <strong>{c.exampleTotal}</strong><p>{c.exampleExplain}</p>
      </div>
    </article>
  </section>;
}

function DartsRulePage({ game, onBack, onOpenApp, lang, setLang, t }: { game: DartsGameDef; onBack: () => void; onOpenApp: () => void; lang: Lang; setLang: (lang: Lang) => void; t: (key: string, fallback?: string) => string }) {
  const tr = (key: string, fallback: string) => lang === "fr" ? fallback : t(`landing.${key}`, fallback);
  const ticker = landingTickerFor(game.id, lang);
  const ptit1Copy = game.id === "ptit_hun" ? ptit1RulesCopy(lang) : null;
  const explainVisual = LANDING_EXPLANATION_VISUALS[game.id as keyof typeof LANDING_EXPLANATION_VISUALS];
  useLayoutEffect(() => {
    if ("scrollRestoration" in window.history) window.history.scrollRestoration = "manual";
    const top = forcePublicPageTop;
    top();
    const a = window.requestAnimationFrame(top);
    const b = window.setTimeout(top, 0);
    const c = window.setTimeout(top, 80);
    const d = window.setTimeout(top, 250);
    const e = window.setTimeout(top, 600);
    return () => { window.cancelAnimationFrame(a); window.clearTimeout(b); window.clearTimeout(c); window.clearTimeout(d); window.clearTimeout(e); };
  }, [game.id]);
  const exclusive = MSS_EXCLUSIVE_DARTS.has(game.id);
  const publicLabel = game.id === "kilo_de_merde" && lang !== "fr" ? "The Kilo of Shit" : tr(`game.${game.id}.label`, game.label);
  const audit = DARTS_PUBLIC_RULE_AUDIT[game.id];
  const development = isPublicDartsDevelopment(game);
  const objective = game.id === "kilo_de_merde" ? (lang === "fr" ? "Réunis quatre cartes identiques puis affronte les autres aux fléchettes : trois tirs au BULL chacun, le plus faible score prend la pénalité. Le 7 déclenche la chasse d’eau." : "Collect four matching cards, then compete in darts: three throws at the bull each. The lowest scorer draws a penalty card; a 7 flushes their kilos.") : ptit1Copy ? ptit1Copy.principle : t(`landing.game.${game.id}.objective`, game.infoBody.split(".")[0] + ".");
  const catalogueGames = DARTS_GAMES.filter((item) => item.id !== game.id);
  const sameCategoryGames = catalogueGames.filter((item) => item.category === game.category && isPublicDartsDevelopment(item) === development).slice(0, 4);
  const currentIndex = DARTS_GAMES.findIndex((item) => item.id === game.id);
  const previousGame = currentIndex > 0 ? DARTS_GAMES[currentIndex - 1] : null;
  const nextGame = currentIndex >= 0 && currentIndex < DARTS_GAMES.length - 1 ? DARTS_GAMES[currentIndex + 1] : null;
  return <main key={`${game.id}-${lang}`} className="mssLanding mssRulesPage">
    <header className="mssNav">
      <button className="mssBrand" onClick={onBack}><img src={logo} alt=""/><span translate="no" data-i18n-skip="true">MULTISPORTS <b>SCORING</b></span></button>
      <nav><button className="mssRulesBack" onClick={onBack}>{tr("rules.allModesBack", "← TOUS LES MODES")}</button></nav>
      <label className="mssLanguageSelect" title="Choisir la langue">
        <span aria-hidden="true">{(PUBLIC_LANGUAGES.find((item) => item.code === lang) || PUBLIC_LANGUAGES[0]).flag}</span>
        <select value={lang} onChange={(event) => setLang(event.target.value as Lang)} aria-label="Choisir la langue de la page">
          {PUBLIC_LANGUAGES.map((item) => <option key={item.code} value={item.code}>{item.flag} {item.label}</option>)}
        </select>
      </label>
      <button className="mssOpen" onClick={onOpenApp}>{tr("actions.openApp", "OUVRIR L’APPLICATION")}</button>
    </header>
    <div className="mssRuleBreadcrumb"><button onClick={onBack}>{tr("rules.dartsModes", "MODES DE FLÉCHETTES")}</button><span>›</span><b>{publicLabel}</b><i>{development ? tr("status.development", "EN DÉVELOPPEMENT") : tr("status.available", "DISPONIBLE")}</i></div>
    <section className="mssRuleHero">
      <div className="mssRuleHeroArt">
        {ticker ? <img src={ticker} alt={`Visuel réel ${publicLabel} dans MULTISPORTS SCORING`} decoding="async" fetchPriority="high"/> :
          <div className="mssRuleFallback"><img src={darts} alt=""/><span>MULTISPORTS SCORING</span><strong>{publicLabel}</strong></div>}
      </div>
      <div className="mssRuleHeroCopy">
        <div className="mssEyebrow">{exclusive ? tr("rules.exclusiveMode", "MODE EXCLUSIF MULTISPORTS SCORING") : tr(`category.${game.category}`, DARTS_CATEGORY_LABEL[game.category] || "MODE FLÉCHETTES")}</div>
        {development && <div className="mssDevBanner">{tr("status.development", "EN DÉVELOPPEMENT")}</div>}
        <p>{development ? tr("rules.developmentIntro", "Ce mode fait partie du catalogue MULTISPORTS SCORING mais son moteur de jeu n’est pas encore disponible dans cette version. Sa fiche présente le concept actuellement défini.") : (ptit1Copy ? ptit1Copy.principle : (game.id === "kilo_de_merde" ? (lang === "fr" ? "Jeu indépendant mêlant cartes et fléchettes : échangez vos cartes pour former un carré, puis lancez trois fléchettes au BULL. Le plus faible score reçoit une carte de pénalité ; un 7 efface ses kilos." : "A standalone darts-and-cards game: exchange cards to collect four of a kind, then shoot three darts at the bull. The lowest scorer draws the penalty card; a 7 flushes their kilos.") : tr(`game.${game.id}.info`, game.infoBody)))}</p>
        <div className="mssRuleBadges">
          <span>{tr("rules.players", "JOUEURS")}</span>
          {game.supportsTeams && <span>{tr("rules.teams", "ÉQUIPES")}</span>}
          {game.supportsBots && <span>{tr("rules.aiBots", "BOTS IA")}</span>}
        </div>
      </div>
    </section>
    <nav className="mssRuleQuickNav" aria-label="Navigation dans la règle">
      <a href="#regles">{tr("rules.rules", "RÈGLES")}</a>
      <a href="#configuration">{tr("rules.configuration", "CONFIGURATION")}</a>
      <a href="#autres-modes">{tr("rules.otherModes", "AUTRES MODES")}</a>
    </nav>
    <section className="mssRuleSummary">
      <div><span>{tr("rules.objective", "OBJECTIF")}</span><strong>{(game.id === "kilo_de_merde" ? objective : tr(`game.${game.id}.objective`, objective))}</strong></div>
      <div><span>{tr("rules.category", "CATÉGORIE")}</span><strong>{exclusive ? tr("rules.mssExclusive", "Exclusivité MSS") : tr(`category.${game.category}`, DARTS_CATEGORY_LABEL[game.category] || "Fléchettes")}</strong></div>
      <div><span>{tr("rules.options", "OPTIONS")}</span><strong>{[game.supportsTeams ? tr("rules.teams", "Équipes") : "", game.supportsBots ? tr("rules.aiBots", "Bots IA") : ""].filter(Boolean).join(" • ") || tr("rules.dependsMode", "Selon le mode")}</strong></div>
    </section>
    {game.id === "gros_6" ? <>
      <DartsSingleZoneVisuals smallLabel={tr("rules.smallSingle", "PETIT SIMPLE")} bigLabel={tr("rules.bigSingle", "GROS SIMPLE")} lang={String(lang || "fr")} className="is-gros6" />
      <section className="mssRuleExplainVisual" aria-label={lang === "fr" ? "Zones spéciales du Gros 6" : "Big 6 special zones"}>
        <DartsSpecialZonesRulesVisual lang={String(lang || "fr")} borderColor="rgba(255,210,0,.45)" />
      </section>
    </> : null}
    {explainVisual ? <section className="mssRuleExplainVisual" aria-labelledby={`mss-rule-explain-${game.id}`}>
      <div className="mssRuleExplainVisualHead">
        <span>{tr("rules.awenaPoster", "AWENA T’EXPLIQUE LE MODE")}</span>
        <h2 id={`mss-rule-explain-${game.id}`}>{tr("rules.visualWalkthrough", "Vue d’ensemble du déroulé de partie")}</h2>
        <p>{tr("rules.visualWalkthroughBody", "Cette infographie résume l’enrôlement des fléchettes, l’analyse caméra, le classement, le calcul des points et le résultat de manche.")}</p>
      </div>
      <picture>
        <source media="(max-width: 840px)" srcSet={explainVisual.portrait} />
        <img src={explainVisual.landscape} alt={explainVisual.alt} loading="lazy" decoding="async" />
      </picture>
    </section> : null}
    {development && <section className="mssDevelopmentNotice"><div><span>{tr("rules.modePreparing", "MODE EN PRÉPARATION")}</span><h2>{tr("rules.sheetWillEvolve", "Cette fiche évoluera avec le développement du moteur.")}</h2><p>{tr("rules.developmentNotice", "Le concept est déjà référencé dans le catalogue MULTISPORTS SCORING. Les règles, options et écrans jouables seront détaillés ici uniquement lorsqu’ils seront réellement intégrés à l’application.")}</p></div><b>WORK IN<br/>PROGRESS</b></section>}
    {game.id === "ptit_hun" && !development ? <Ptit1PublicRules lang={lang} /> : <>
    <section className="mssRuleContent" id="regles">
      <article><b>01</b><h2>{tr("rules.objective", "OBJECTIF")}</h2><p>{(game.id === "kilo_de_merde" ? objective : tr(`game.${game.id}.objective`, objective))}</p></article>
      <article><b>02</b><h2>{tr("rules.principle", "PRINCIPE & RÈGLES")}</h2><p>{(game.id === "kilo_de_merde" ? (lang === "fr" ? "Jeu indépendant mêlant cartes et fléchettes : échangez vos cartes pour former un carré, puis lancez trois fléchettes au BULL. Le plus faible score reçoit une carte de pénalité ; un 7 efface ses kilos." : "A standalone darts-and-cards game: exchange cards to collect four of a kind, then shoot three darts at the bull. The lowest scorer draws the penalty card; a 7 flushes their kilos.") : tr(`game.${game.id}.info`, game.infoBody))}</p></article>
      <article><b>03</b><h2>{tr("rules.format", "FORMAT DE PARTIE")}</h2><p>{tr("rules.formatBody", "Le format est déterminé par la configuration propre à ce mode dans MULTISPORTS SCORING.")}{game.supportsTeams ? ` ${tr("rules.teamsBody", "Les équipes sont prises en charge lorsque cette option est proposée.")}` : ""}{game.supportsBots ? ` ${tr("rules.botsBody", "Les bots IA peuvent être utilisés lorsque la configuration du mode les active.")}` : ""}</p></article>
      <article className="mssRuleConfig" id="configuration"><b>04</b><h2>{tr("rules.parameters", "RÈGLES & PARAMÈTRES")}</h2>{development ? <p>{tr("rules.developmentConfig", "EN DÉVELOPPEMENT — aucun paramétrage jouable ne doit être présenté comme disponible tant que le moteur n’est pas activé.")}</p> : <p>{publicRuleConfigCopy(game, lang, tr)}</p>}</article>
      <article><b>05</b><h2>{tr("rules.status", "STATUT DANS MSS")}</h2><p>{development ? tr("rules.developmentStatusBody", "EN DÉVELOPPEMENT — le concept est référencé dans le catalogue MSS, mais la partie jouable n’est pas encore activée.") : tr("rules.availableStatusBody", "DISPONIBLE — le mode est activé dans MULTISPORTS SCORING. La configuration de partie applique les options et variantes prévues par ce moteur.")}</p></article>
      {!development && <article><b>06</b><h2>{tr("rules.flow", "DÉROULEMENT")}</h2><p>{tr("rules.flowBody", "Créez ou sélectionnez vos profils, réglez les options du mode puis lancez la partie. MULTISPORTS SCORING assure le suivi du tour, des scores et des événements propres à ce jeu.")}</p></article>}
      {!development && <article><b>07</b><h2>{tr("rules.end", "FIN DE PARTIE")}</h2><p>{tr("rules.endBody", "La condition de fin et le classement appliqués sont ceux du moteur de ce mode. Les particularités confirmées figurent dans la section « Règles & paramètres » ci-dessus.")}</p></article>}
    </section>
    </>}
    {sameCategoryGames.length > 0 && <section className="mssRuleRelated" id="autres-modes"><div className="mssRuleRelatedHead"><span>{tr("rules.discoverAlso", "À DÉCOUVRIR AUSSI")}</span><h2>{tr("rules.sameFamily", "D’autres modes de la même famille")}</h2></div><div className="mssRuleRelatedGrid">{sameCategoryGames.map((related) => { const art = landingTickerFor(related.id, lang); return <a key={related.id} href={publicDartsUrl(related.id)} onClick={(event) => openPublicDartsRule(event, related.id)}>{art ? <img src={art} alt="" loading="lazy" decoding="async"/> : <div className="mssRuleRelatedFallback"><img src={darts} alt=""/></div>}<span>{tr(`game.${related.id}.label`, related.label)}</span></a>; })}</div></section>}
    <nav className="mssRulePager">
      {previousGame ? <a href={publicDartsUrl(previousGame.id)} onClick={(event) => openPublicDartsRule(event, previousGame.id)}><small>{tr("rules.previous", "← MODE PRÉCÉDENT")}</small><strong>{tr(`game.${previousGame.id}.label`, previousGame.label)}</strong></a> : <span/>}
      <button onClick={onBack}>{tr("rules.allModes", "TOUS LES MODES")}</button>
      {nextGame ? <a href={publicDartsUrl(nextGame.id)} className="isNext" onClick={(event) => openPublicDartsRule(event, nextGame.id)}><small>{tr("rules.next", "MODE SUIVANT →")}</small><strong>{tr(`game.${nextGame.id}.label`, nextGame.label)}</strong></a> : <span/>}
    </nav>
    <section className="mssRuleCta"><div><span>{development ? tr("rules.soonMss", "BIENTÔT DANS MSS") : tr("rules.readyTry", "PRÊT À ESSAYER ?")}</span><h2>{development ? `${publicLabel} ${tr("rules.isPreparing", "est actuellement en développement.")}` : `${publicLabel} ${tr("rules.isAvailableIn", "est disponible dans MULTISPORTS SCORING.")}`}</h2></div>{!development && <button onClick={onOpenApp}>{tr("actions.playInApp", "JOUER DANS L’APPLICATION")}</button>}</section>
  </main>;
}

const sports = [
  [darts,"Fléchettes"],[petanque,"Pétanque"],[tossit,"TOSSIT SCORING"],[babyfoot,"Baby-foot"],[pingpong,"Ping-pong"],
  [molkky,"Mölkky"],[running,"Running Perf"],[fit,"Fit Perf"],[football,"Football"],
  [basket,"Basket"],[rugby,"Rugby"],[tennis,"Tennis"],[padel,"Padel"],
  [badminton,"Badminton"],[volley,"Volley"],[pickleball,"Pickleball"],[cornhole,"Cornhole"],
  [billard,"Billard"],[chess,"Échecs"],[archery,"Tir à l’arc"],[frisbee,"Frisbee"],
  [dice,"Jeux de dés"],[esports,"eSports"]
] as const;

const features = [
  ["23","disciplines réunies dans le même univers"],
  ["∞","équipes, profils et adversaires personnalisables"],
  ["LOCAL + ONLINE","solo, duo, équipes et multijoueur"],
  ["STATS","historique, performances, records et classements"]
] as const;

export default function PublicLandingPage({ onOpenApp }: { onOpenApp: () => void }) {
  const { lang, setLang, t } = useLang();
  const tr = (key: string, fallback: string) => lang === "fr" ? fallback : t(`landing.${key}`, fallback);
  const currentPublicLanguage = PUBLIC_LANGUAGES.find((item) => item.code === lang) || PUBLIC_LANGUAGES[0];
  const ptit1LandingCopy = ptit1RulesCopy(lang);
  const [routeHash, setRouteHash] = useState(() => window.location.hash);
  const publicParams = new URLSearchParams(routeHash.split("?")[1] || "");
  const legacySection = publicParams.get("legacy") === "1" ? publicParams.get("section") : null;
  const catalogSport = publicParams.get("sport");
  const changePublicLanguage = (next: Lang) => {
    setLang(next);
    if (publicParams.has("lang")) {
      const params = new URLSearchParams(window.location.hash.split("?")[1] || "");
      params.set("lang", next);
      window.history.replaceState(null, "", window.location.hash.split("?")[0] + "?" + params.toString());
      setRouteHash(window.location.hash);
    }
  };
  const [dartsFilter, setDartsFilter] = useState<"classic"|"exclusive"|"fun"|"challenge"|"variant"|"training"|"development">("classic");
  const [dartsSearch, setDartsSearch] = useState("");

  useEffect(() => {
    const syncHash = () => setRouteHash(window.location.hash);
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, []);

  useEffect(() => {
    const locale = new URLSearchParams(routeHash.split("?")[1] || "").get("lang");
    if (locale === "fr" || locale === "en") setLang(locale);
  }, [routeHash, setLang]);

  useEffect(() => {
    if (!/^#\/welcome\/darts\//.test(routeHash)) return;
    // Chaque fiche de règle doit toujours s’ouvrir depuis son début,
    // même si le visiteur était très bas dans le catalogue ou dans la fiche précédente.
    forcePublicPageTop();
    const frame = window.requestAnimationFrame(forcePublicPageTop);
    const t1 = window.setTimeout(forcePublicPageTop, 80);
    const t2 = window.setTimeout(forcePublicPageTop, 250);
    const t3 = window.setTimeout(forcePublicPageTop, 600);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(t1); window.clearTimeout(t2); window.clearTimeout(t3);
    };
  }, [routeHash]);

  const allDartsGames = DARTS_GAMES.filter((g) => (g.entry === "games" || g.entry === "training") && g.id !== "top_10_training");
  const readyDartsGames = allDartsGames.filter((g) => !isPublicDartsDevelopment(g));
  const developmentDartsGames = allDartsGames.filter((g) => isPublicDartsDevelopment(g));
  const ruleMatch = routeHash.match(/^#\/welcome\/darts\/([^?]+)/);
  if (ruleMatch) {
    const id = decodeURIComponent(ruleMatch[1]);
    const game = allDartsGames.find((g) => g.id === id);
    if (game) return <DartsRulePage game={game} onOpenApp={onOpenApp} lang={lang} setLang={changePublicLanguage} t={t} onBack={() => {
      if (publicParams.has("lang")) { window.location.assign(lang === "en" ? "/en/darts/modes/" : "/fr/flechettes/modes/"); return; }
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}#/welcome?catalog=1`);
      setRouteHash("#/welcome?catalog=1");
      window.setTimeout(() => document.getElementById("darts-modes")?.scrollIntoView({ block: "start", behavior: "auto" }), 0);
    }} />;
  }

  const catalogueGroups = (() => {
    const groups = {
      classic: [] as DartsGameDef[],
      exclusive: [] as DartsGameDef[],
      fun: [] as DartsGameDef[],
      challenge: [] as DartsGameDef[],
      variant: [] as DartsGameDef[],
      training: [] as DartsGameDef[],
      development: [] as DartsGameDef[],
    };
    for (const game of allDartsGames) {
      if (isPublicDartsDevelopment(game)) groups.development.push(game);
      else if (MSS_EXCLUSIVE_DARTS.has(game.id)) groups.exclusive.push(game);
      else if (game.category === "classic") groups.classic.push(game);
      else if (game.category === "fun") groups.fun.push(game);
      else if (game.category === "challenge") groups.challenge.push(game);
      else if (game.category === "training") groups.training.push(game);
      else groups.variant.push(game);
    }
    return groups;
  })();

  const categoryDartsGames = catalogueGroups[dartsFilter];
  const normalizedDartsSearch = dartsSearch.trim().toLocaleLowerCase("fr");
  const filteredDartsGames = normalizedDartsSearch
    ? categoryDartsGames.filter((game) => `${game.label} ${game.infoBody}`.toLocaleLowerCase("fr").includes(normalizedDartsSearch))
    : categoryDartsGames;

  const catalogueCards = [
    ["classic","GRANDS CLASSIQUES","Les incontournables des fléchettes : X01, Cricket, Killer, Shanghai et autres références."],
    ["exclusive","EXCLUSIVITÉS MSS","Les créations propres à MULTISPORTS SCORING : Firefighter, CRADOS, BSS KING, Loterie, Menteur, Président, Le Pendu, Cargo…"],
    ["fun","FUN","Des parties pensées pour l’ambiance, les soirées et les règles décalées."],
    ["challenge","DÉFIS","CHALLENGE et les autres modes à objectifs : scoring, précision, performance, duel et élimination."],
    ["variant","VARIANTES","Des façons différentes de jouer et de revisiter la cible."],
    ["training","TRAINING","Training X01, Tour de l’horloge, Double In / Double Out, Challenges, Super Bull, Ghost Mode, Precision Gauntlet, Repeat Master et Time Attack."],
    ["development","EN DÉVELOPPEMENT","Les prochains modes déjà référencés dans MSS, clairement séparés des jeux actuellement jouables."],
  ] as const;

  // Keep the historical searchable rule catalogue accessible via its existing hash.
  // P9 is static HTML generated from the same source as the crawlable FR/EN pages.
  if ((lang === "fr" || lang === "en") && !routeHash.startsWith("#/welcome?catalog=1") && publicParams.get("legacy") !== "1") {
    return <div className="mssP9AppShell" onClick={(event) => { const target = event.target as HTMLElement; const link = target.closest("a"); if (link?.getAttribute("href") === "/#/gameSelect" && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) { event.preventDefault(); onOpenApp(); } }}><link rel="stylesheet" href="/seo/p9.css" /><div dangerouslySetInnerHTML={{ __html: lang === "fr" ? publicP9Fr : publicP9En }} /></div>;
  }

  const legacyCatalogueOnly = routeHash.startsWith("#/welcome?catalog=1");
  const legacyScope = legacySection && ["languages","preview","centre-entrainement","stats","organisations","online","awena","community"].includes(legacySection) ? legacySection : "";
  return <main key={lang} className={`mssLanding${legacyCatalogueOnly ? " mssP9LegacyCatalogue" : ""}`} id="top" data-public-section={legacyScope || undefined} data-catalog-sport={catalogSport === "darts" || catalogSport === "tossit" ? catalogSport : undefined}>
    <header className="mssNav">
      <button className="mssBrand" onClick={() => window.scrollTo({top:0,behavior:"smooth"})} aria-label="MULTISPORTS SCORING accueil"><img src={logo} alt=""/><span translate="no" data-i18n-skip="true">MULTISPORTS <b>SCORING</b></span></button>
      <nav>{(legacyCatalogueOnly || legacyScope) && <a href={lang === "fr" ? "/fr/" : "/en/"}>{lang === "fr" ? "Site public" : "Public website"}</a>}{(legacyCatalogueOnly || legacyScope) && <a href={catalogSport === "tossit" ? `/${lang === "en" ? "en" : "fr"}/tossit/modes/` : lang === "en" ? "/en/darts/" : "/fr/flechettes/"}>{catalogSport === "tossit" ? "TOSSIT" : lang === "en" ? "Darts" : "Fléchettes"}</a>}<a href="#darts-modes" onClick={legacyCatalogueOnly ? (event) => { event.preventDefault(); document.getElementById("darts-modes")?.scrollIntoView(); } : undefined}>{tr("nav.darts", "Fléchettes")}</a><a href="#tossit-modes" onClick={legacyCatalogueOnly ? (event) => { event.preventDefault(); document.getElementById("tossit-modes")?.scrollIntoView(); } : undefined}>TOSSIT</a><a href="#disciplines">{tr("nav.disciplines", "Disciplines")}</a><a href="#features">{tr("nav.features", "Fonctionnalités")}</a><a href="#languages">{tr("nav.languages", "Langues")}</a><a href="#awena">Awena</a><a href="#download">{tr("nav.download", "Télécharger")}</a></nav>
      <label className="mssLanguageSelect" title="Choisir la langue">
        <span aria-hidden="true">{currentPublicLanguage.flag}</span>
        <select value={lang} onChange={(event) => changePublicLanguage(event.target.value as Lang)} aria-label="Choisir la langue de la page">
          {PUBLIC_LANGUAGES.map((item) => <option key={item.code} value={item.code}>{item.flag} {item.label}</option>)}
        </select>
      </label>
      <button className="mssOpen" onClick={onOpenApp}>{tr("actions.openApp", "OUVRIR L’APPLICATION")}</button>
    </header>

    <section className="mssHero">
      <div className="mssHeroCopy">
        <div className="mssPill">{tr("hero.pill", "✦ APPLICATION GRATUITE • MULTISPORTS")}</div>
        <h1>{tr("hero.title1", "UNE APPLICATION.")}<br/><em>{tr("hero.title2", "TOUS VOS SPORTS.")}</em></h1>
        <p className="mssLead">{tr("hero.lead", "Jouez, scorez, entraînez-vous et suivez vos performances dans un seul univers. MULTISPORTS SCORING réunit le jeu local et online, les statistiques, les équipes, les bots et les outils pour clubs.")}</p>
        <div className="mssCtas"><button onClick={onOpenApp}>{tr("actions.startFree", "COMMENCER GRATUITEMENT")}</button><a href="https://play.google.com/store/apps/details?id=com.multisportsscoring.app" target="_blank" rel="noreferrer">GOOGLE PLAY</a></div>
        <div className="mssStoreLine"><span>{tr("meta.free", "✓ Gratuit")}</span><span>✓ Google Play</span><span>{tr("meta.web", "✓ Version Web")}</span><span>{tr("meta.languages", "✓ 22 langues")}</span></div>
      </div>
      <div className="mssHeroVisual" aria-label="Les disciplines MULTISPORTS SCORING">
        <div className="mssVisualKicker">{tr("hero.ecosystem", "UN ÉCOSYSTÈME • 23 DISCIPLINES")}</div>
        <div className="mssGlow"/>
        <div className="mssOrbit mssOrbitOuter">{sports.slice(0,12).map(([src,n],i)=><div className="mssOrbitSport" style={{"--i":i} as React.CSSProperties} key={n}><img src={src} alt={n} loading="lazy" decoding="async"/></div>)}</div>
        <div className="mssOrbit mssOrbitInner">{sports.slice(12,23).map(([src,n],i)=><div className="mssOrbitSport" style={{"--i":i} as React.CSSProperties} key={n}><img src={src} alt={n} loading="lazy" decoding="async"/></div>)}</div>
        <div className="mssHeroCore"><img src={logo} alt="MULTISPORTS SCORING"/><strong>23</strong><span>{tr("common.disciplines", "DISCIPLINES")}</span></div>
        <div className="mssHeroFeatureRail" aria-label="Fonctionnalités principales"><span><b>ONLINE</b><small>{tr("hero.community", "Communauté")}</small></span><span><b>BOTS IA</b><small>{tr("hero.opponents", "Adversaires")}</small></span><span><b>STATS</b><small>{tr("hero.progress", "Progression")}</small></span></div>
      </div>
    </section>

    <section className="mssStrip" id="features">{features.map(([big,small])=><article key={big}><strong>{big}</strong><span>{small}</span></article>)}</section>

    <section className="mssLanguagesBanner" id="languages">
      {(lang === "fr" ? languages22Fr : languages22En) && <img src={lang === "fr" ? languages22Fr : languages22En} alt={tr("languages.imageAlt", "MULTISPORTS SCORING est disponible en 22 langues")} loading="lazy" decoding="async"/>}
      <div className="mssLanguagesBannerOverlay">
        <div>
          <div className="mssEyebrow">{tr("languages.eyebrow", "MULTILINGUE • 22 LANGUES DISPONIBLES")}</div>
          <h2>{tr("languages.title", "L’application est disponible dans 22 langues.")}</h2>
          <p>{tr("languages.body", "Choisissez votre langue depuis le sélecteur. MULTISPORTS SCORING conserve votre choix dans l’application.")}</p>
        </div>
        <label className="mssLanguageHeroSelect">
          <span aria-hidden="true">{currentPublicLanguage.flag}</span>
          <select value={lang} onChange={(event) => changePublicLanguage(event.target.value as Lang)} aria-label={tr("languages.select", "Choisir la langue")}>
            {PUBLIC_LANGUAGES.map((item) => <option key={item.code} value={item.code}>{item.flag} {item.label}</option>)}
          </select>
        </label>
      </div>
    </section>

    <section id="preview" className="mssAppPreview" aria-label="Aperçu de MULTISPORTS SCORING">
      <div className="mssPreviewHead"><div className="mssEyebrow">{tr("preview.eyebrow", "L’APPLICATION EN ACTION")}</div><h2>{tr("preview.title", "Un seul univers. Des écrans pensés pour chaque usage.")}</h2><p>{tr("preview.body", "Choisissez une discipline, jouez immédiatement puis retrouvez vos performances dans le même environnement.")}</p></div>
      {!screenSports && !screenX01 && !screenStats && <p>{lang === "en" ? "The original screenshots are not included in this version. Explore the application to view its screens." : "Les captures d’origine ne figurent pas dans cette version. Ouvrez l’application pour consulter les écrans."}</p>}
      <div className="mssDevices">
        {screenSports && <article className="mssDevice mssDeviceLeft"><div className="mssPhone mssPhoneReal"><img src={screenSports} alt="Écran réel Choix du sport de MULTISPORTS SCORING"/></div><strong>{tr("preview.sport", "CHOIX DU SPORT")}</strong><span>Votre véritable écran de sélection MULTISPORTS SCORING.</span></article>}
        {screenX01 && <article className="mssDevice mssDeviceMain"><div className="mssPhone mssPhoneReal"><img src={screenX01} alt="Écran réel de scoring X01 501 de MULTISPORTS SCORING"/></div><strong>{tr("preview.x01", "SCORING X01 EN DIRECT")}</strong><span>Le véritable moteur de saisie et de suivi d’une partie 501.</span></article>}
        {screenStats && <article className="mssDevice mssDeviceRight"><div className="mssPhone mssPhoneReal"><img src={screenStats} alt="Écran réel Statistiques X01 de MULTISPORTS SCORING"/></div><strong>{tr("preview.stats", "STATS & PROGRESSION")}</strong><span>Les véritables graphiques de performance de l’application.</span></article>}
      </div>
    </section>

    <section className="mssTrainingLandingFeature" aria-label="Centre d'entraînement des fléchettes" id="centre-entrainement">
      <div className="mssTrainingLandingVisual"><img src={lang === "fr" ? trainingTickerFr : trainingTickerEn} alt={tr("trainingCenter.imageAlt", lang === "fr" ? "Centre d'entraînement de MULTISPORTS SCORING" : "MULTISPORTS SCORING Training Center")} loading="lazy" decoding="async"/></div>
      <div className="mssTrainingLandingCopy">
        <span className="mssEyebrow">{tr("trainingCenter.kicker", lang === "fr" ? "CENTRE D'ENTRAÎNEMENT • COACH AWENA" : "TRAINING CENTER • AWENA COACH")}</span>
        <h2>{tr("trainingCenter.title", lang === "fr" ? "Progressez à chaque fléchette." : "Get better with every dart.")}</h2>
        <p>{tr("trainingCenter.body", lang === "fr" ? "Bien plus qu'un compteur : des séances personnalisées, des exercices ciblés, des objectifs clairs et un suivi de vos performances. Préparez votre plan du jour, travaillez votre précision, vos doubles et vos finishes puis mesurez vos progrès." : "More than a scorekeeper: personal training sessions, focused exercises, clear goals and performance tracking. Follow your daily plan, practice accuracy, doubles and checkouts, and see how you improve.")}</p>
        <div className="mssTrainingLandingPoints"><span>◎ {tr("trainingCenter.plan", lang === "fr" ? "PLANS GUIDÉS" : "GUIDED PLANS")}</span><span>◉ {tr("trainingCenter.exercise", lang === "fr" ? "EXERCICES CIBLÉS" : "TARGETED EXERCISES")}</span><span>▥ {tr("trainingCenter.statistics", lang === "fr" ? "STATISTIQUES DÉTAILLÉES" : "DETAILED STATISTICS")}</span><span>✧ {tr("trainingCenter.coach", lang === "fr" ? "COACH PERSONNALISÉ" : "PERSONAL COACH")}</span></div>
        <div className="mssTrainingLandingJourney" aria-label={tr("trainingCenter.journeyAria", lang === "fr" ? "Les trois étapes de l’entraînement" : "Three steps of your training") }>
          <div><b>01</b><span>{tr("trainingCenter.step1", lang === "fr" ? "ÉVALUER SON NIVEAU" : "ASSESS YOUR LEVEL")}</span></div>
          <div><b>02</b><span>{tr("trainingCenter.step2", lang === "fr" ? "SUIVRE SON PLAN" : "FOLLOW YOUR PLAN")}</span></div>
          <div><b>03</b><span>{tr("trainingCenter.step3", lang === "fr" ? "MESURER SES PROGRÈS" : "TRACK YOUR PROGRESS")}</span></div>
        </div>
        <div className="mssTrainingLandingActions"><button type="button" onClick={onOpenApp}>{tr("trainingCenter.cta", lang === "fr" ? "OUVRIR L’APPLICATION" : "OPEN THE APP")}</button><button type="button" className="isSecondary" onClick={() => { setDartsFilter("training"); setDartsSearch(""); document.getElementById("darts-modes")?.scrollIntoView({ behavior: "smooth" }); }}>{tr("trainingCenter.catalog", lang === "fr" ? "VOIR LES MODES TRAINING" : "EXPLORE TRAINING MODES")}</button></div>
      </div>
    </section>

    <section className="mssDartsUniverse" id="darts-modes">
      <div className="mssDartsIntro">
        <div><div className="mssEyebrow">{tr("darts.eyebrow", "L’UNIVERS FLÉCHETTES MULTISPORTS SCORING")}</div><h2><em>{allDartsGames.length}</em> {tr("darts.referencedModes", "modes référencés.")}<br/><span>{readyDartsGames.length} {tr("darts.availableToday", "disponibles aujourd’hui.")}</span></h2><p>{tr("darts.intro", "Les grands classiques des fléchettes côtoient les variantes, défis, modes fun et créations exclusives MULTISPORTS SCORING. Les modes encore en préparation restent visibles et clairement marqués « EN DÉVELOPPEMENT ».")}</p></div>
        <div className="mssDartsPromises"><span><strong>CLASSIQUES</strong><small>X01 • Cricket • Killer • Shanghai • Golf…</small></span><span><strong>EXCLUSIFS MSS</strong><small>DARTS FIREFIGHTER • CRADOS • ATTRAPE-MOI SI TU PEUX ! • P’TIT 1 • LOTERIE • MENTEUR • PRÉSIDENT • LE PENDU • CARGO</small></span><span><strong>CATALOGUE COMPLET</strong><small>{readyDartsGames.length} disponibles • {developmentDartsGames.length} en développement</small></span><span><strong>RÈGLES DÉTAILLÉES</strong><small>Objectif • déroulement • configuration • fin de partie</small></span></div>
      </div>
      <section className="mssPtit1Spotlight" aria-label="Présentation du mode P’TIT 1">
        <a className="mssPtit1SpotlightArt" href={publicDartsUrl("ptit_hun")} onClick={(event) => openPublicDartsRule(event, "ptit_hun")}>
          {landingTickerFor("ptit_hun", lang) ? <img src={landingTickerFor("ptit_hun", lang)!} alt="P’TIT 1, mode de fléchettes exclusif MULTISPORTS SCORING" loading="lazy" decoding="async"/> : null}
          <span>{tr("status.new", "NOUVEAU")} • {tr("status.exclusive", "EXCLUSIF MSS")}</span>
        </a>
        <div className="mssPtit1SpotlightCopy">
          <div className="mssEyebrow">{tr("ptit1.eyebrow", "NOUVEAU MODE • PRÉCISION INVERSÉE")}</div>
          <h3>{ptit1LandingCopy.spotlightTitle}</h3>
          <p>{ptit1LandingCopy.spotlightBody}</p>
          <div className="mssPtit1Mechanics">
            <span><b>1</b><small>{ptit1LandingCopy.smallLabel} · +1</small></span>
            <span><b>0</b><small>{ptit1LandingCopy.tripleNulLabel}</small></span>
            <span><b>÷2</b><small>{ptit1LandingCopy.dbullLabel}</small></span>
            <span><b>✦</b><small>{ptit1LandingCopy.jackpotLabel}</small></span>
          </div>
          <a className="mssPtit1SpotlightCta" href={publicDartsUrl("ptit_hun")} onClick={(event) => openPublicDartsRule(event, "ptit_hun")}>{tr("darts.fullSheet", "VOIR LA FICHE COMPLÈTE →")}</a>
        </div>
      </section>
      <div className="mssDartsCategoryGrid">
        {catalogueCards.map(([id,label,description]) => {
          const count = catalogueGroups[id].length;
          return <button key={id} className={`mssDartsCategoryCard${dartsFilter === id ? " isActive" : ""}`} onClick={() => { setDartsFilter(id); setDartsSearch(""); }}>
            <span>{String(count).padStart(2,"0")}</span><strong>{tr(`category.${id}`, label)}</strong><p>{tr(`category.${id}.description`, description)}</p><small>{tr("darts.seeModes", "VOIR LES MODES →")}</small>
          </button>;
        })}
      </div>
      <div className="mssDartsToolbar"><label><span>{tr("darts.searchMode", "RECHERCHER UN MODE")}</span><input value={dartsSearch} onChange={(e) => setDartsSearch(e.target.value)} placeholder="X01, Killer, Challenge, Firefighter…" /></label><div className="mssDartsQuickFilters">{catalogueCards.map(([id,label]) => <button key={id} className={dartsFilter===id ? "isActive" : ""} onClick={() => {setDartsFilter(id);setDartsSearch("");}}>{label}<b>{catalogueGroups[id].length}</b></button>)}</div></div>
      <div className="mssDartsListHeader"><div><span>{tr("rules.category", "CATÉGORIE")}</span><h3>{tr(`category.${dartsFilter}`, catalogueCards.find(([id]) => id === dartsFilter)?.[1] || "")}</h3></div><b>{filteredDartsGames.length} {filteredDartsGames.length > 1 ? tr("darts.modes", "MODES") : tr("darts.mode", "MODE")}</b></div>
      <div className="mssDartsModeGrid">
        {filteredDartsGames.map((game, index) => {
          const ticker = landingTickerFor(game.id, lang);
          const exclusive = MSS_EXCLUSIVE_DARTS.has(game.id);
          const development = isPublicDartsDevelopment(game);
          const publicLabel = game.id === "kilo_de_merde" && lang !== "fr" ? "The Kilo of Shit" : tr(`game.${game.id}.label`, game.label);
          return <a className={`mssDartsModeCard${exclusive ? " isExclusive" : ""}${development ? " isDevelopment" : ""}`} href={publicDartsUrl(game.id)} key={game.id} onClick={(event) => openPublicDartsRule(event, game.id)}>
            <div className="mssDartsModeVisual">{ticker ? <img src={ticker} alt={`Visuel ${publicLabel}`} loading="lazy" decoding="async"/> : <div className="mssDartsMiniFallback"><img src={darts} alt=""/><b>{String(index+1).padStart(2,"0")}</b></div>}<span>{development ? tr("status.development", "EN DÉVELOPPEMENT") : exclusive ? tr("status.exclusive", "EXCLUSIF MSS") : tr(`category.${game.category}`, DARTS_CATEGORY_LABEL[game.category])}</span>{NEW_PUBLIC_DARTS.has(game.id) && <i className="mssNewModeCorner">{tr("status.new", "NOUVEAU")}</i>}{exclusive && development && <i className="mssExclusiveCorner">{tr("status.exclusive", "EXCLUSIF MSS")}</i>}</div>
            <div className="mssDartsModeText"><div className="mssModeTitleRow"><strong>{publicLabel}</strong></div><p>{development ? tr("darts.developmentCard", "Mode référencé dans le catalogue MSS. Développement du moteur en cours.") : (game.id === "kilo_de_merde" ? (lang === "fr" ? "Jeu indépendant mêlant cartes et fléchettes : échangez vos cartes pour former un carré, puis lancez trois fléchettes au BULL. Le plus faible score reçoit une carte de pénalité ; un 7 efface ses kilos." : "A standalone darts-and-cards game: exchange cards to collect four of a kind, then shoot three darts at the bull. The lowest scorer draws the penalty card; a 7 flushes their kilos.") : tr(`game.${game.id}.info`, game.infoBody))}</p><small>{development ? tr("darts.discoverConcept", "DÉCOUVRIR LE CONCEPT →") : tr("darts.fullSheet", "VOIR LA FICHE COMPLÈTE →")}</small></div>
          </a>;
        })}
      </div>
    </section>

    <section className="mssSection" id="tossit-modes" aria-label="Catalogue des modes TOSSIT">
      <div className="mssEyebrow">NOUVEAU SPORT • TOSSIT SCORING</div>
      <img src={tossit} alt="Logo TOSSIT SCORING" width={114} height={114} loading="lazy" decoding="async" style={{ display: "block", width: "clamp(88px, 14vw, 114px)", height: "auto", margin: "12px auto 6px", objectFit: "contain" }} />
      <h2>TOSSIT SCORING : {TOSSIT_MODES.length + TOSSIT_PLANNED.length} modes référencés</h2>
      <p>Le TOSSIT possède son propre système de points et ses modes de jeu dans MULTISPORTS SCORING. Découvrez les variantes jouables et celles en développement, avec historique et statistiques dédiés.</p>
      <div className="mssDartsModeGrid">
        {TOSSIT_MODES.map((mode) => <article className="mssDartsModeCard" key={mode.id}>
          <div className="mssDartsModeVisual"><img src={publicTossitTickerFor(mode.id, lang)} alt="" loading="lazy"/><span>DISPONIBLE • {mode.category.toUpperCase()}</span></div>
          <div className="mssDartsModeText"><strong>{mode.title}</strong><p>{publicTossitDescription(mode.id, mode.description, lang)}</p><small>{tossitObjectiveForPublic(mode.id, mode.target, lang)} • {String(lang).startsWith("fr") ? "Saisie manuelle • Historique TOSSIT" : "Manual scoring • TOSSIT history"}</small></div>
        </article>)}
        {TOSSIT_PLANNED.map((mode) => <article className="mssDartsModeCard isDevelopment" key={mode.title}>
          <div className="mssDartsModeVisual"><div className="mssDartsMiniFallback"><img src={tossit} alt="" /></div><span>EN DÉVELOPPEMENT • {mode.category.toUpperCase()}</span></div>
          <div className="mssDartsModeText"><strong>{mode.title}</strong><p>{mode.description}</p><small>Mode référencé • À venir</small></div>
        </article>)}
      </div>
      <p><a href="https://tossit.game/pages/how-to-play" target="_blank" rel="noreferrer">Consulter les règles TOSSIT officielles</a></p>
    </section>

    <section className="mssSection" id="disciplines"><div className="mssEyebrow">TOUT VOTRE SPORT. UNE SEULE APPLICATION.</div><h2>23 disciplines, une identité commune</h2><p>Chaque discipline conserve son univers tout en profitant du même compte, des mêmes profils, de l’historique et de l’écosystème MULTISPORTS SCORING.</p><div className="mssSports">{sports.map(([src,n],i)=><article key={n}><span className="mssSportNo">{String(i+1).padStart(2,"0")}</span><img src={src} alt={n} loading="lazy" decoding="async"/><strong>{n}</strong></article>)}</div></section>

    <section className="mssSection mssDarkCards"><div className="mssEyebrow">BIEN PLUS QU’UN COMPTEUR DE SCORE</div><h2>Jouez. Analysez. Progressez.</h2><div className="mssCards"><article><b>◎</b><h3>Jeu libre & multijoueur</h3><p>Solo, duo, équipes, local ou online : choisissez votre façon de jouer et retrouvez vos parties dans votre historique.</p></article><article><b>◈</b><h3>Bots & adversaires IA</h3><p>Affrontez des adversaires de niveaux différents et personnalisez vos propres bots dans les modes compatibles.</p></article><article><b>↗</b><h3>Statistiques détaillées</h3><p>Performances, records, tendances, classements et progression : vos résultats deviennent enfin exploitables.</p></article><article><b>⌂</b><h3>Clubs & organisations</h3><p>Membres, équipes, calendrier, compétitions, classements et vie collective dans un espace dédié.</p></article></div></section>

    <section className="mssShowcase" id="stats">
      <div className="mssShowcaseCopy"><div className="mssEyebrow">{lang === "en" ? "MAKE YOUR PERFORMANCE CLEAR" : "VOS PERFORMANCES DEVIENNENT LISIBLES"}</div><h2>{lang === "en" ? "Statistics that show your progress." : "Des statistiques qui racontent vraiment votre progression."}</h2><p>{lang === "en" ? "Keep matches, training, records and trends in one profile. Compare results and revisit your history without leaving MSS." : "Centralisez parties, entraînements, records et tendances dans un même profil. Comparez vos résultats et retrouvez votre historique sans changer d’écosystème."}</p><div className="mssMiniTags"><span>Historique</span><span>Records</span><span>Progression</span><span>Classements</span></div></div>
      <div className="mssDash"><small>{lang === "en" ? "Illustrative example — not player data" : "Exemple illustratif — pas des données joueur"}</small><div className="mssDashTop"><span>TABLEAU DE BORD</span><b>STATISTIQUES</b></div><div className="mssKpis"><article><small>PARTIES</small><strong>128</strong><i>+12 ce mois</i></article><article><small>VICTOIRES</small><strong>74%</strong><i>meilleure série 8</i></article><article><small>FORME</small><strong>↗ 9.4</strong><i>progression récente</i></article></div><div className="mssChart"><span style={{height:'38%'}}/><span style={{height:'52%'}}/><span style={{height:'47%'}}/><span style={{height:'68%'}}/><span style={{height:'61%'}}/><span style={{height:'79%'}}/><span style={{height:'91%'}}/></div><div className="mssDashLegend"><span>7 derniers résultats</span><b>PROGRESSION +18%</b></div></div>
    </section>

    <section className="mssOrg" id="organisations"><div className="mssOrgPanel"><div className="mssEyebrow">{lang === "en" ? "CLUBS • TEAMS • ASSOCIATIONS • BUSINESSES" : "CLUBS • ÉQUIPES • ASSOCIATIONS • ENTREPRISES"}</div><h2>{lang === "en" ? "Your sports organisation, right in the app." : "Votre organisation sportive, directement dans l’application."}</h2><p>{lang === "en" ? "Manage members, teams, schedules, competitions and rankings in a shared space connected to player results." : "Gérez membres, équipes, calendrier, compétitions et classements dans un espace collectif connecté aux résultats de vos joueurs."}</p><div className="mssOrgGrid"><span>👥 <b>Membres</b></span><span>▦ <b>Calendrier</b></span><span>🏆 <b>Compétitions</b></span><span>↗ <b>Classements</b></span></div></div><div className="mssOrgMock"><header><b>MULTISPORTS CLUB</b><span>SAISON 2026</span></header><div className="mssOrgScore"><small>PROCHAIN ÉVÉNEMENT</small><strong>Tournoi interclubs</strong><span>12 OCT. • 18:30</span></div><div className="mssOrgRows"><span><i>01</i> Équipe Alpha <b>42 pts</b></span><span><i>02</i> Les Challengers <b>38 pts</b></span><span><i>03</i> Team Horizon <b>31 pts</b></span></div></div></section>

    <section className="mssOnlineShowcase" id="online">
      <div className="mssOnlineCopy"><div className="mssEyebrow">{lang === "en" ? "ONLINE • BOTS • AI OPPONENTS" : "ONLINE • BOTS • ADVERSAIRES IA"}</div><h2>{lang === "en" ? "There is always someone to play." : "Il y a toujours quelqu’un à affronter."}</h2><p>Retrouvez vos amis et la communauté en ligne, ou lancez immédiatement une partie contre les adversaires IA disponibles dans les modes compatibles. Chaque personnage possède son identité et son niveau.</p><div className="mssOnlineFacts"><span><b>LOCAL + ONLINE</b><small>Jouez selon vos envies</small></span><span><b>NIVEAUX VARIÉS</b><small>Des adversaires pour progresser</small></span><span><b>UNIVERS UNIQUES</b><small>Des personnages propres aux modes</small></span></div></div>
      <div className="mssBotStage" aria-label="Exemples d’adversaires IA MULTISPORTS SCORING"><div className="mssBotHalo"/><article className="mssBotCard mssBotCard1"><img loading="lazy" decoding="async" src={kael} alt="Kaël"/><strong>KAËL</strong><span>DARTS FIREFIGHTER</span><i>IA</i></article><article className="mssBotCard mssBotCard2"><img loading="lazy" decoding="async" src={greenMachine} alt="Green Machine"/><strong>GREEN MACHINE</strong><span>BOT IA PRO</span><i>PRO</i></article><article className="mssBotCard mssBotCard3"><img loading="lazy" decoding="async" src={gegeDeglingue} alt="Gégé Déglingué"/><strong>GÉGÉ DÉGLINGUÉ</strong><span>CRADOS</span><i>IA</i></article><article className="mssBotCard mssBotCard4"><img loading="lazy" decoding="async" src={eliaz} alt="Eliaz"/><strong>ELIAZ</strong><span>ATTRAPE-MOI SI TU PEUX</span><i>IA</i></article><article className="mssBotCard mssBotCard5"><img loading="lazy" decoding="async" src={zeno} alt="Zeno"/><strong>ZENO</strong><span>KILLER</span><i>IA</i></article><article className="mssBotCard mssBotCard6"><img loading="lazy" decoding="async" src={lucky} alt="Lucky"/><strong>LUCKY</strong><span>LOTERIE</span><i>IA</i></article><div className="mssOnlineCenter"><b>ONLINE</b><strong>+</strong><b>BOTS IA</b><span>Plusieurs univers</span></div></div>
    </section>

    <section className="mssAwenaSection" id="awena">
      <div className="mssAwenaVisual"><div className="mssAwenaGlow"/><img src={awena} alt="Awena, assistante MULTISPORTS SCORING"/><span className="mssAwenaBubble mssAwenaBubbleA">« Je vous explique la règle. »</span><span className="mssAwenaBubble mssAwenaBubbleB">« À vous de jouer ! »</span></div>
      <div><div className="mssEyebrow">{lang === "en" ? "YOUR INTEGRATED ASSISTANT" : "L’ASSISTANTE INTÉGRÉE À VOTRE EXPÉRIENCE"}</div><h2>{lang === "en" ? "AWENA helps you without interrupting play." : "AWENA vous accompagne, sans interrompre le jeu."}</h2><p>{lang === "en" ? "Rules, configuration, advice and guidance: Awena helps directly in MULTISPORTS SCORING when you need her." : "Règles, configuration, conseils et guidage : Awena intervient directement dans MULTISPORTS SCORING lorsque vous en avez besoin."}</p><div className="mssAwenaSkills"><span><b>01</b> Explique les règles</span><span><b>02</b> Guide votre partie</span><span><b>03</b> Aide à configurer</span><span><b>04</b> Accompagne l’entraînement</span></div><button onClick={onOpenApp}>DÉCOUVRIR AWENA DANS L’APPLICATION</button></div>
    </section>

    <section className="mssDownload" id="download">
      <div className="mssDownloadCopy"><div className="mssEyebrow">{tr("download.eyebrow", "PRÊT À JOUER ?")}</div><h2>{tr("download.title", "Votre univers sportif commence ici.")}</h2><p>Accédez à MULTISPORTS SCORING depuis le Web ou installez l’application Android. Vos disciplines, vos profils et vos performances restent réunis dans la même expérience.</p><div className="mssDownloadActions"><a className="mssPlayCta" href="https://play.google.com/store/apps/details?id=com.multisportsscoring.app" target="_blank" rel="noreferrer"><small>{tr("download.availableOn", "DISPONIBLE SUR")}</small><strong>Google Play</strong></a><button className="mssWebCta" onClick={onOpenApp}><small>{tr("download.useNow", "UTILISER MAINTENANT")}</small><strong>{tr("actions.openAppMixed", "Ouvrir l’application")}</strong></button></div><div className="mssDownloadMeta"><span>{tr("meta.freeApp", "✓ Application gratuite")}</span><span>{tr("meta.22disciplines", "✓ 22 disciplines")}</span><span>{tr("meta.languages", "✓ 22 langues")}</span><span>✓ Local + Online</span><span>{tr("meta.stats", "✓ Statistiques")}</span></div></div>
      <div className="mssDownloadMark"><div className="mssDownloadRing"><img src={logo} alt="MULTISPORTS SCORING"/><strong>MULTISPORTS</strong><b>SCORING</b><span>JOUEZ • SCOREZ • PROGRESSEZ</span></div></div>
    </section>

    <section className="mssCommunity" id="community"><div><div className="mssEyebrow">{lang === "en" ? "ONE PROFILE • ALL YOUR SPORTS" : "UN SEUL PROFIL • TOUT VOTRE SPORT"}</div><h2>{lang === "en" ? "Your performance follows you everywhere." : "Vos performances vous suivent partout."}</h2><p>{lang === "en" ? "Find your sports, teams, matches, training and progress in the same ecosystem." : "Retrouvez vos disciplines, vos équipes, vos parties, vos entraînements et votre progression dans le même écosystème."}</p></div><div className="mssCommunityBtns"><button onClick={onOpenApp}>{tr("actions.startFree", "COMMENCER GRATUITEMENT")}</button><span>Web • Android • MULTISPORTS SCORING</span></div></section>

    <footer className="mssFooter">
      <div className="mssFooterBrand"><img src={logo} alt=""/><div><strong translate="no" data-i18n-skip="true">MULTISPORTS <b>SCORING</b></strong><span>22 disciplines • 22 langues • Une seule application</span></div></div>
      <div className="mssFooterLinks"><a href="https://x.com/multisportsscor" target="_blank" rel="noopener noreferrer" aria-label="X (Twitter) officiel MULTISPORTS SCORING">X (Twitter)</a><a href="https://www.youtube.com/@MultisportsScoring" target="_blank" rel="noopener noreferrer" aria-label="YouTube officiel MULTISPORTS SCORING">YouTube</a><a href="https://multisports-scoring.pages.dev/privacy-policy/" target="_blank" rel="noreferrer">{tr("footer.privacy", "Politique de confidentialité")}</a><a href="https://multisports-scoring.pages.dev/terms-of-service/" target="_blank" rel="noreferrer">{tr("footer.terms", "Conditions d’utilisation")}</a><a href="#disciplines">{tr("nav.disciplines", "Disciplines")}</a><a href="#awena">Awena</a><a href="#download">{tr("nav.download", "Télécharger")}</a><a href="#top">{tr("footer.backTop", "Retour en haut ↑")}</a></div>
      <span className="mssCopyright">© 2026 MULTISPORTS SCORING</span>
    </footer>
  </main>;
}
