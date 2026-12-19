// =============================================================
// src/games/dartsGameRegistry.ts
// Registry central des modes de jeu Flechettes
//
// - Onglets Games par categories
// - Tri par popularite
// - Ne casse pas les routes existantes (tab App.tsx)
// - Tous les boutons "i" doivent afficher des regles (infoTitle/infoBody)
// =============================================================

import { DARTS_WAVE_61 } from "./dartsWave61";

export type GameCategory = "classic" | "variant" | "training" | "challenge" | "fun";

export type DartsGameTab =
  | "x01_config_v3"
  | "cricket"
  | "killer_config"
  | "shanghai"
  | "battle_royale"
  | "warfare_config"
  | "five_lives_config"
  | "gros_6_config"
  | "golf_config"
  | "scram_config"
  | "enculette_config"
  | "super_bull_config"
  | "jdc_config"
  | "happy_mille_config"
  | "game_170_config"
  | "halve_it_config"
  | "bobs_27_config"
  | "bowling_config"
  | "knockout_config"
  | "shooter_config"
  | "darts_racer_config"
  | "baseball_config"
  | "attrape_moi_config"
  | "president_config"
  | "kilo_de_merde_config"
  | "football_config"
  | "rugby_config"
  | "capital_config"
  | "loterie_config"
  | "departements_config"
  | "spider_config"
  | "darts_firefighter_config"
  | "darts_poker_config"
  | "cargo_config"
  | "ocean_control_config"
  | "prisoner_config"
  | "top_10_config"
  | "tic_tac_toe_config"
  | "batard_config"
  | "castle_config"
  | "gotcha_config"
  | "hare_hounds_config"
  | "pendu_config"
  | "menteur_config"
  | "crados_config"
  | "bss_king_config"
  | "fifty_one_by_five_config"
  | "looper_config"
  | "call_three_config"
  | "steeplechase_config"
  | "ptit_hun_config"
  | "closest_center_config"
  | "training"
  | "tournaments"
  | "darts_mode"
  | "darts_mode_config"
  | "count_up_config"
  | "mode_not_ready"
  | "wave61_config"
  | "challenge_config";

export type DartsGameDef = {
  id: string;
  // Sous-categorie d'affichage (groupes a l'interieur d'un onglet Games)
  subCategory?: string;
  label: string;
  category: GameCategory;

  // entry sert a distinguer l'affichage "Games" vs "Training hub" si besoin,
  // mais Games.tsx liste par category/tab/entry (selon ton patch).
  entry: "games" | "training";

  tab: DartsGameTab;

  baseGame?: "x01" | "cricket";
  variantId?: string;
  presetVariantId?: string;

  maxPlayers: number;
  supportsTeams: boolean;
  supportsBots: boolean;

  statsKey: string;
  ready: boolean;
  isNew?: boolean;
  popularityRank?: number;

  infoTitle: string;
  infoBody: string;
};

const rawDartsGameRegistry: DartsGameDef[] = [
  // ===========================================================
  // CLASSIQUES (routes existantes)
  // ===========================================================
  {
    id: "x01",
    label: "X01",
    category: "classic",
    entry: "games",
    tab: "x01_config_v3",
    popularityRank: 1,
    ready: true,
    maxPlayers: 8,
    supportsTeams: true,
    supportsBots: true,
    statsKey: "game:x01",
    infoTitle: "X01",
    infoBody:
      "But: descendre a 0. Chaque flechette marque (S/D/T) sur son segment. Regles selon config: double-in (option), double-out (souvent), bust si tu depasses 0 ou finis sans respecter le double-out. Le vainqueur est celui qui finit en premier.",
  },
  {
    id: "challenge",
    label: "CHALLENGE",
    category: "challenge",
    subCategory: "scoring",
    entry: "games",
    tab: "challenge_config",
    popularityRank: 2,
    ready: true,
    supportsTeams: true,
    supportsBots: false,
    statsKey: "game:challenge",
    infoTitle: "CHALLENGE",
    infoBody:
      "Choisis une cible de 1 à 20 ou le BULL, puis un nombre de volées. Sur une cible numérique, Simple = 1 point, Double = 2 et Triple = 3. Sur le BULL, 25 = 1 point et DBULL 50 = 2. Toute touche hors objectif vaut 0. La partie s'arrête après le nombre de volées configuré et conserve le score, le taux de touches et le détail S/D/T/25/50/MISS.",
  },
  {
    id: "cricket",
    label: "Cricket",
    category: "classic",
    entry: "games",
    tab: "cricket",
    popularityRank: 2,
    ready: true,
    maxPlayers: 8,
    supportsTeams: true,
    supportsBots: true,
    statsKey: "game:cricket",
    infoTitle: "Cricket",
    infoBody:
      "Cibles: 15-16-17-18-19-20 + Bull. Il faut fermer chaque cible (3 marques) avant l'adversaire. Une fois une cible fermee par toi, tu peux marquer des points dessus tant que l'adversaire ne l'a pas fermee. Victoire selon regle: fermer tout et etre devant aux points (ou simple fermeture selon config).",
  },
  {
    id: "darts_poker",
    label: "Darts Poker",
    category: "fun",
    subCategory: "strategie",
    entry: "games",
    tab: "darts_poker_config",
    popularityRank: 3,
    ready: true,
    isNew: true,
    maxPlayers: 8,
    supportsTeams: false,
    supportsBots: true,
    statsKey: "game:darts_poker",
    infoTitle: "Darts Poker",
    infoBody:
      "Un marché dynamique associe une carte visible à chacun des secteurs 1 à 20. Une touche récupère la carte et la remplace. En 6 fléchettes, construis la meilleure main de 5 cartes. Double = jeton Échange, Triple et Bull = jeton Choix, Double Bull = Joker. La meilleure combinaison de poker gagne la manche.",
  },
  {
    id: "cargo",
    label: "CARGO",
    category: "challenge",
    subCategory: "strategie",
    entry: "games",
    tab: "cargo_config",
    popularityRank: 4,
    ready: true,
    isNew: true,
    maxPlayers: 12,
    supportsTeams: true,
    supportsBots: true,
    statsKey: "game:cargo",
    infoTitle: "CARGO",
    infoBody:
      "Complète des contrats de séries pour charger des palettes dans ton camion. Les variantes ajoutent charge libre, capacité exacte, marchandises fragiles, urgence, convoi, long trajet et livraison de colis avec bonus jusqu’à 5 touches.",
  },
  {
    id: "killer",
    label: "Killer",
    category: "classic",
    entry: "games",
    tab: "killer_config",
    popularityRank: 3,
    ready: true,
    maxPlayers: 12,
    supportsTeams: false,
    supportsBots: true,
    statsKey: "game:killer",
    infoTitle: "Killer",
    infoBody:
      "Chaque joueur a un numero. Phase 1: devenir Killer en touchant son numero (souvent double/selon config). Phase 2: une fois Killer, tu elimines les autres en touchant leur numero. Un joueur meurt quand ses vies/points tombent a 0 (selon les regles). Dernier survivant = victoire. Mode apparenté : LE MEXICAIN (survie par cibles communes).",
  },
  {
    id: "shanghai",
    label: "Shanghai",
    category: "classic",
    entry: "games",
    tab: "shanghai",
    popularityRank: 4,
    ready: true,
    maxPlayers: 8,
    supportsTeams: true,
    supportsBots: true,
    statsKey: "game:shanghai",
    infoTitle: "Shanghai",
    infoBody:
      "La cible change a chaque manche (souvent 1 puis 2 puis 3... jusqu'a 20). Tu marques uniquement sur la cible du round. Shanghai = faire Simple + Double + Triple de la cible dans la meme volee (3 fleches). Selon config: victoire immediate au Shanghai ou meilleur total a la fin.",
  },
  {
    id: "battle_royale",
    label: "Battle Royale",
    category: "classic",
    entry: "games",
    tab: "battle_royale",
    popularityRank: 5,
    ready: true,
    maxPlayers: 12,
    supportsTeams: false,
    supportsBots: true,
    statsKey: "game:battle_royale",
    infoTitle: "Battle Royale",
    infoBody:
      "Mode elimination. Les joueurs s'affrontent en tours; selon regles de la partie, un joueur peut etre elimine sur echec/objectif rate/points a 0. Le jeu continue jusqu'au dernier joueur restant. Variante fun: pression croissante, objectifs rapides, ou penalites.",
  },
  {
    id: "warfare",
    label: "Warfare",
    category: "classic",
    entry: "games",
    tab: "warfare_config",
    popularityRank: 6,
    ready: true,
    maxPlayers: 12,
    supportsTeams: true,
    supportsBots: true,
    statsKey: "game:warfare",
    infoTitle: "Warfare",
    infoBody:
      "Jeu par camps. Chaque camp a des soldats (cibles) a proteger. Toucher une cible ennemie blesse ou elimine un soldat selon regle (S/D/T). Certaines variantes autorisent le friendly fire, la resurrection, ou le soin. Le camp qui elimine tous les soldats adverses gagne.",
  },
  {
    id: "five_lives",
    label: "Les 5 vies",
    category: "classic",
    entry: "games",
    tab: "five_lives_config",
    popularityRank: 7,
    ready: true,
    maxPlayers: 12,
    supportsTeams: false,
    supportsBots: true,
    statsKey: "game:five_lives",
    infoTitle: "Les 5 vies",
    infoBody:
      "5 vies par joueur et 3 fléchettes par volée. CLASSIQUE : dépasser strictement le score précédent. RELAIS (variante Killer) : score égal ou supérieur accepté. En cas d’échec, perte d’une vie ; la volée jouée devient toujours la nouvelle référence. Dernier survivant gagnant.",
  },
  {
    id: "chase",
    label: "CHASE",
    category: "variant",
    subCategory: "other",
    entry: "games",
    tab: "five_lives_config",
    variantId: "chase",
    popularityRank: 7,
    ready: true,
    isNew: true,
    maxPlayers: 12,
    supportsTeams: false,
    supportsBots: true,
    statsKey: "game:five_lives",
    infoTitle: "CHASE — Variante des 5 vies",
    infoBody:
      "Variante des 5 vies : tous commencent avec 5 vies (réglables). Après la première volée de 3 fléchettes, chaque joueur doit égaler ou dépasser le score précédent. En cas d'échec, il perd 1 vie, mais son score devient la nouvelle référence. Ordre initial au choix : aléatoire, sélection ou Bull ; l’ordre des survivants est ensuite mélangé après chaque cycle complet. Dernier survivant gagnant. Statistiques communes au mode Les 5 vies, parties identifiées CHASE.",
  },
  {
    id: "gros_6",
    label: "Gros 6",
    category: "classic",
    entry: "games",
    tab: "gros_6_config",
    popularityRank: 8,
    ready: true,
    maxPlayers: 12,
    supportsTeams: true,
    supportsBots: true,
    statsKey: "game:gros_6",
    infoTitle: "Gros 6",
    infoBody:
      "Depart sur S6. 3 fleches pour toucher la cible courante, sinon perte d'une vie. Une cible validee permet d'imposer la suivante. Mode complet: individuel ou equipes, vies individuelles ou reserve commune, bots, configuration guidee/complete, Bull/DBull, zones exterieures/fermees (cercle des chiffres et ronds des numeros 1 a 20), variantes Facile/PRO/Sudden Death/Endurance et bonus de selection si la validation arrive sur la 3e flechette.",
  },

  // ✅ (12) GOLF en Classique (placeholder engine)
  {
    id: "golf",
    label: "Golf",
    category: "classic",
    entry: "games",
    tab: "golf_config",
    popularityRank: 8,
    ready: true,
    maxPlayers: 8,
    supportsTeams: true,
    supportsBots: true,
    statsKey: "game:golf",
    infoTitle: "Golf",
    infoBody:
      "Jeu en manches (9/18). A la manche N, la cible est le numero N (ou une liste). Scoring selon variante (S/D/T). Objectif courant: score le plus bas. A implementer.",
  },

  // ✅ (7) SCRAM en Classique (placeholder engine)
  {
    id: "scram",
    label: "Scram",
    category: "variant",
    entry: "games",
    tab: "scram_config",
    popularityRank: 9,
    ready: true,
    maxPlayers: 8,
    supportsTeams: true,
    supportsBots: true,
    statsKey: "game:scram",
    infoTitle: "Scram",
    infoBody:
      "Variante type Cricket a roles (closer/scorer). Une equipe ferme des cibles, l'autre marque sur celles non fermee. Puis inversion. Total points gagne. A implementer.",
  },

  // ===========================================================
  // VARIANTES
  // ===========================================================
  // P’TIT 1 — anti-score de précision. Classé en VARIANTES : le jeu détourne
  // volontairement la valeur des zones et récompense la précision au centre.
  {
    id: "closest_center",
    label: "PETANQUE",
    category: "challenge",
    subCategory: "precision",
    entry: "games",
    tab: "closest_center_config",
    popularityRank: 18,
    ready: true,
    isNew: true,
    maxPlayers: 8,
    supportsTeams: true,
    supportsBots: false,
    statsKey: "game:closest_center",
    infoTitle: "PETANQUE",
    infoBody:
      "Mode de précision exclusivement caméra. En début de partie, l’IA enrôle les 3 fléchettes de chaque joueur et vérifie qu’elles sont visuellement différenciables. Pendant la manche, la caméra détecte les nouveaux impacts, les attribue au joueur ou à l’équipe, mesure leur distance au centre et classe toutes les fléchettes. Pour une reconnaissance fiable, utilisez des sets aux couleurs, ailettes, shafts ou motifs bien distincts.",
  },

  {
    id: "ptit_hun",
    label: "P’TIT 1",
    category: "variant",
    subCategory: "other",
    entry: "games",
    tab: "ptit_hun_config",
    popularityRank: 19,
    ready: true,
    isNew: true,
    maxPlayers: 12,
    supportsTeams: false,
    supportsBots: true,
    statsKey: "game:ptit_hun",
    infoTitle: "P’TIT 1",
    infoBody:
      "Le plus petit score gagne. Par défaut : petit simple = valeur normale ; gros simple = valeur ×10 ; Double = valeur du Double ×2 ; Triple = valeur du Triple ×3 ; Bull25 = 25 ×4 ; MISS = total ×5 ; DBULL = total ÷2. Triple Nul, Bouclier du Hun et Zéro Absolu peuvent être activés ou réglés. Le Jackpot ajoute une ou deux zones spéciales uniquement sur des Doubles/Triples : une touche annule toute la volée et lui donne 0 point. Tous les paramètres principaux sont configurables.",
  },

  {
    id: "enculette",
    label: "Enculette / Vache",
    category: "variant",
    entry: "games",
    tab: "enculette_config",
    baseGame: "cricket",
    variantId: "enculette",
    presetVariantId: "enculette",
    popularityRank: 20,
    ready: true,
    maxPlayers: 4,
    supportsTeams: false,
    supportsBots: true,
    statsKey: "game:cricket:enculette",
    infoTitle: "Enculette / Vache",
    infoBody:
      "Mode score sur X rounds. Chaque volée ajoute ses points. Si tu fais 0 : pénalité -50. Objectif optionnel : premier à l'atteindre gagne. Si objectif = 0 : meilleur total en fin de rounds.",
  },

  // Configurations jouables du moteur Cricket commun (chacune possède son preset).
  {
    id: "cricket_tactics", label: "Tactics", category: "variant", entry: "games", tab: "cricket",
    baseGame: "cricket", variantId: "tactics", presetVariantId: "tactics",
    popularityRank: 19, ready: true, maxPlayers: 999, supportsTeams: true, supportsBots: true,
    statsKey: "game:cricket:tactics", infoTitle: "TACTICS", infoBody: "Ferme 15 à 20, DOUBLE, TRIPLE et BULL : trois impacts par objectif. DBULL50 peut être affecté à BULL (+2) ou à DOUBLE (+1).",
  },
  {
    id: "cricket_master", label: "Master Cricket", category: "variant", entry: "games", tab: "cricket",
    baseGame: "cricket", variantId: "double_only", presetVariantId: "double_only",
    popularityRank: 20, ready: true, maxPlayers: 999, supportsTeams: true, supportsBots: true,
    statsKey: "game:cricket:double_only", infoTitle: "MASTER CRICKET", infoBody: "Ferme 15 à 20 et BULL uniquement avec des impacts en DOUBLE. Option Arcade : autoriser aussi les TRIPLES.",
  },
  {
    id: "cricket_low_ball", label: "Low-Ball Cricket", category: "variant", entry: "games", tab: "cricket",
    baseGame: "cricket", variantId: "low_ball", presetVariantId: "low_ball",
    popularityRank: 21, ready: true, maxPlayers: 999, supportsTeams: true, supportsBots: true,
    statsKey: "game:cricket:low_ball", infoTitle: "LOW-BALL CRICKET", infoBody: "Ferme les petits chiffres 1 à 6 et BULL en trois marques par objectif.",
  },
  {
    id: "cricket_spanish", label: "Spanish Cricket", category: "variant", entry: "games", tab: "cricket",
    baseGame: "cricket", variantId: "spanish", presetVariantId: "spanish",
    popularityRank: 22, ready: true, maxPlayers: 999, supportsTeams: true, supportsBots: true,
    statsKey: "game:cricket:spanish", infoTitle: "SPANISH CRICKET", infoBody: "Ferme 11 à 20 et BULL. Nombreuses cibles, partie plus longue.",
  },
  {
    id: "cricket_random", label: "Random Cricket", category: "variant", entry: "games", tab: "cricket",
    baseGame: "cricket", variantId: "random", presetVariantId: "random",
    popularityRank: 23, ready: true, maxPlayers: 999, supportsTeams: true, supportsBots: true,
    statsKey: "game:cricket:random", infoTitle: "RANDOM CRICKET", infoBody: "Six numéros parmi 1 à 20 sont tirés au sort au départ ; BULL est obligatoire.",
  },
  {
    id: "cricket_pick_it", label: "Pick-It Cricket", category: "variant", entry: "games", tab: "cricket",
    baseGame: "cricket", variantId: "pick_it", presetVariantId: "pick_it",
    popularityRank: 24, ready: true, maxPlayers: 999, supportsTeams: true, supportsBots: true,
    statsKey: "game:cricket:pick_it", infoTitle: "PICK-IT CRICKET", infoBody: "Sélectionne six numéros de 1 à 20 avant de lancer ; BULL reste obligatoire.",
  },
  {
    id: "cricket_hidden", label: "Hidden Cricket", category: "variant", entry: "games", tab: "cricket",
    baseGame: "cricket", variantId: "hidden", presetVariantId: "hidden",
    popularityRank: 25, ready: true, maxPlayers: 999, supportsTeams: true, supportsBots: true,
    statsKey: "game:cricket:hidden", infoTitle: "HIDDEN CRICKET", infoBody: "Six cibles secrètes sont tirées avant le match : les joueurs doivent les découvrir.",
  },
  {
    id: "cricket_quickie", label: "Quickie Cricket", category: "variant", entry: "games", tab: "cricket",
    baseGame: "cricket", variantId: "quickie", presetVariantId: "quickie",
    popularityRank: 26, ready: true, maxPlayers: 999, supportsTeams: true, supportsBots: true,
    statsKey: "game:cricket:quickie", infoTitle: "QUICKIE CRICKET", infoBody: "Partie limitée à dix manches ; classement selon points, cibles fermées et marques.",
  },
  { id: "cricket_mickey_mouse", label: "Mickey Mouse", category: "variant", entry: "games", tab: "cricket", baseGame: "cricket", variantId: "mickey_mouse", presetVariantId: "mickey_mouse", popularityRank: 27, ready: true, maxPlayers: 999, supportsTeams: true, supportsBots: true, statsKey: "game:cricket:mickey_mouse", infoTitle: "MICKEY MOUSE", infoBody: "Ferme 15 à 20, BULL, DOUBLE, TRIPLE et trois-dans-un-lit. Trois fléchettes dans le même lit pendant une volée ajoutent une marque à BED ; trois marques sont nécessaires." },
  { id: "cricket_wild_mouse", label: "Wild Mouse", category: "variant", entry: "games", tab: "cricket", baseGame: "cricket", variantId: "wild_mouse", presetVariantId: "wild_mouse", popularityRank: 28, ready: true, maxPlayers: 999, supportsTeams: false, supportsBots: true, statsKey: "game:cricket:wild_mouse", infoTitle: "WILD MOUSE (MINNESOTA CRICKET)", infoBody: "Même grille que Mickey Mouse, mais chaque fléchette doit être affectée à une seule condition. Les fléchettes BED doivent former une série de trois impacts identiques sur une volée." },
  { id: "cricket_wild_card", label: "Wild Card Cricket", category: "variant", entry: "games", tab: "cricket", baseGame: "cricket", variantId: "wild_card", presetVariantId: "wild_card", popularityRank: 28, ready: true, maxPlayers: 999, supportsTeams: true, supportsBots: true, statsKey: "game:cricket:wild_card", infoTitle: "WILD CARD CRICKET", infoBody: "Un numéro joker change aléatoirement à chaque manche. Le toucher ajoute une marque supplémentaire à sa fermeture." },
  { id: "cricket_sudden_death", label: "Sudden Death Cricket", category: "variant", entry: "games", tab: "cricket", baseGame: "cricket", variantId: "sudden_death", presetVariantId: "sudden_death", popularityRank: 29, ready: true, maxPlayers: 999, supportsTeams: false, supportsBots: true, statsKey: "game:cricket:sudden_death", infoTitle: "SUDDEN DEATH CRICKET", infoBody: "Elimination immédiate lorsqu'un joueur est distancé d'au moins 100 points. Le dernier joueur restant gagne. Mode avec points obligatoire." },
  { id: "cricket_english", label: "English Cricket", category: "variant", entry: "games", tab: "cricket", baseGame: "cricket", variantId: "english", presetVariantId: "english", popularityRank: 30, ready: true, maxPlayers: 2, supportsTeams: false, supportsBots: false, statsKey: "game:cricket:english", infoTitle: "ENGLISH CRICKET", infoBody: "Deux participants s'échangent les rôles de batteur et de lanceur. Le batteur marque les points au-delà de 40 par volée ; le lanceur retire 1 guichet sur BULL25, 2 sur DBULL50. Après dix guichets, les rôles s'inversent." },
  // ✅ (4) CUT-THROAT CRICKET (variante)
  {
    id: "cricket_cut_throat",
    label: "Cricket Cut-Throat",
    category: "variant",
    entry: "games",
    tab: "cricket",
    baseGame: "cricket",
    variantId: "cut_throat",
    presetVariantId: "cut_throat",
    popularityRank: 21,
    ready: true,
    maxPlayers: 8,
    supportsTeams: true,
    supportsBots: true,
    statsKey: "game:cricket:cut_throat",
    infoTitle: "Cut-Throat Cricket",
    infoBody:
      "Quand tu marques sur une cible fermee par TOI (et pas fermee par l'adversaire), les points sont AJOUTES au score des adversaires (au lieu du tien). Variante activee : points attribues aux adversaires encore ouverts sur la cible.",
  },

  {
    id: "killer_progressive",
    label: "Killer Progressif",
    category: "variant",
    entry: "games",
    tab: "killer_config",
    variantId: "progressive",
    popularityRank: 22,
    ready: true,
    maxPlayers: 12,
    supportsTeams: false,
    supportsBots: true,
    statsKey: "game:killer_progressive",
    infoTitle: "Killer Progressif",
    infoBody:
      "Chaque joueur obtient un numéro avec un lancer de la main opposée. Touchez votre propre numéro pour monter de 0 à 5 cœurs : simple = 1, double = 2, triple = 3. À 5, le logo KILLER apparaît et vous pouvez retirer des cœurs aux adversaires. Sous 5, le statut KILLER est perdu. À 0 le joueur reste vivant ; il est éliminé seulement sous 0.",
  },

  {
    id: "super_bull",
    label: "Super Bull",
    category: "variant",
    entry: "games",
    tab: "super_bull_config",
    popularityRank: 23,
    ready: true,
    maxPlayers: 4,
    supportsTeams: true,
    supportsBots: true,
    statsKey: "game:super_bull",
    infoTitle: "Super Bull",
    infoBody:
      "Mode centre de cible : BULL25 = 25 points, BULL50 = 50 points, toute autre zone = MISS (0). Trois fléchettes par volée. En Arcade, joue avec des profils, des BOTS ou des équipes enregistrées ; une équipe est un participant de score collectif avec son logo et ses membres conservés dans l’historique. Le meilleur total après les rounds gagne, ou le premier à atteindre l’objectif configuré.",
  },
  {
    id:"jdc",label:"JDC",category:"challenge",entry:"games",tab:"jdc_config",
    popularityRank:26,ready:true,maxPlayers:4,supportsTeams:true,supportsBots:true,
    statsKey:"game:jdc",infoTitle:"JDC",
    infoBody:"19 volées par joueur : Shanghai 10–15, D1–D20 + Bull 50, Shanghai 15–20. Bonus Shanghai 100 points, doubles ciblés 50 points, Bull ciblé 100 points. Duel, multi ou deux équipes de deux : meilleur total après toutes les volées."
  },
  {
    id: "happy_mille",
    label: "Happy Mille",
    category: "variant",
    entry: "games",
    tab: "happy_mille_config",
    baseGame: "x01",
    variantId: "happy_mille",
    popularityRank: 24,
    ready: true,
    maxPlayers: 4,
    supportsTeams: false,
    supportsBots: true,
    statsKey: "game:happy_mille",
    infoTitle: "Happy Mille",
    infoBody:
      "Course au score sur X rounds. Objectif par défaut 1000 (modifiable). Premier à atteindre l'objectif gagne, sinon meilleur total en fin de rounds.",
  },
  {
    id: "v170",
    label: "170",
    category: "variant",
    entry: "games",
    tab: "game_170_config",
    baseGame: "x01",
    variantId: "170",
    popularityRank: 25,
    ready: true,
    maxPlayers: 4,
    supportsTeams: false,
    supportsBots: true,
    statsKey: "game:v170",
    infoTitle: "170",
    infoBody:
      "Deux variantes : 170 exact en trois fléchettes, ou course aux fermetures de 170 en Double Out sur plusieurs volées. Chaque joueur conserve son propre reste.",
  },

  // ===========================================================
  // CHALLENGE / OBJECTIFS
  // ===========================================================
  {
    id: "count_up",
    label: "Count-Up",
    category: "challenge",
    entry: "games",
    tab: "count_up_config",
    popularityRank: 30,
    ready: true,
    maxPlayers: 4,
    supportsTeams: false,
    supportsBots: true,
    statsKey: "game:count_up",
    infoTitle: "Count-Up",
    infoBody:
      "Additionne tes points sur X rounds. Objectif optionnel : premier à l'atteindre gagne. Sinon meilleur total en fin de rounds.",
  },
  {
    id: "split_score",
    label: "SPLIT SCORE",
    category: "variant",
    subCategory: "other",
    entry: "games",
    tab: "halve_it_config",
    variantId: "split_score",
    popularityRank: 30,
    ready: true,
    isNew: true,
    maxPlayers: 12,
    supportsTeams: true,
    supportsBots: true,
    statsKey: "game:split_score",
    infoTitle: "SPLIT SCORE — 9 rounds",
    infoBody:
      "40 points au départ. Neuf manches de 3 fléchettes : 15, 16, DOUBLE libre, 17, 18, TRIPLE libre, 19, 20, BULL. Les impacts sur la cible imposée ajoutent leur valeur réelle ; zéro touche valide dans la volée divise le score par 2 (arrondi inférieur). Le meilleur score final gagne. Joueurs, équipes et bots IA disponibles.",
  },
  {
    id: "halve_it",
    label: "Halve-It",
    category: "challenge",
    entry: "games",
    tab: "halve_it_config",
    popularityRank: 31,
    ready: true,
    isNew: true,
    maxPlayers: 12,
    supportsTeams: true,
    supportsBots: true,
    statsKey: "game:halve_it",
    infoTitle: "HALVE-IT",
    infoBody:
      "Chaque manche impose une cible. Seules les touches valides ajoutent leur valeur au score ; une volée sans aucune touche valide divise le total courant par deux. Après la dernière cible, le meilleur score gagne. Jouable en solo, multi, équipes et avec bots.",
  },
  {
    id: "bobs_27",
    label: "Bob's 27",
    category: "challenge",
    entry: "games",
    tab: "bobs_27_config",
    popularityRank: 32,
    ready: true,
    maxPlayers: 12,
    supportsTeams: true,
    supportsBots: true,
    statsKey: "game:bobs_27",
    infoTitle: "Bob's 27",
    infoBody:
      "Défi doubles complet : 27 points, D1 à D20 puis DBULL. Chaque double cible touché ajoute sa valeur ; 0/3 retire sa valeur. Joueurs, équipes, bots, historique et statistiques.",
  },
  {
    id: "knockout",
    label: "Knockout",
    category: "challenge",
    entry: "games",
    tab: "knockout_config",
    popularityRank: 33,
    ready: true,
    maxPlayers: 12,
    supportsTeams: false,
    supportsBots: true,
    statsKey: "game:knockout",
    infoTitle: "Knockout",
    infoBody:
      "Jeu elimination par score. Variante proche des 5 vies mais configurable. A implementer.",
  },
  {
    id: "shooter",
    label: "Shooter",
    category: "challenge",
    entry: "games",
    tab: "shooter_config",
    popularityRank: 34,
    ready: true,
    maxPlayers: 12,
    supportsTeams: true,
    supportsBots: true,
    statsKey: "game:shooter",
    infoTitle: "Shooter",
    infoBody:
      "Course de précision sur une séquence de cibles. Marks configurables, zones S/D/T, pénalités, joueurs, équipes, bots, historique et statistiques.",
  },
  {
    id: "baseball",
    label: "Baseball",
    category: "challenge",
    entry: "games",
    tab: "baseball_config",
    popularityRank: 35,
    ready: true,
    maxPlayers: 4,
    supportsTeams: true,
    supportsBots: true,
    statsKey: "game:baseball",
    infoTitle: "Baseball",
    infoBody:
      "9 manches. Manche N : cible N. Simple = 1 run, Double = 2, Triple = 3. Égalités départagées en manches supplémentaires. Joueurs, équipes et BOTS IA disponibles.",
  },
  {
    id: "attrape_moi",
    label: "Attrape-moi si tu peux !",
    category: "challenge",
    subCategory: "scoring",
    entry: "games",
    tab: "attrape_moi_config",
    popularityRank: 35.5,
    ready: true,
    isNew: true,
    maxPlayers: 8,
    supportsTeams: true,
    supportsBots: true,
    statsKey: "game:attrape_moi",
    infoTitle: "ATTRAPE-MOI SI TU PEUX !",
    infoBody:
      "Jeu de poursuite original. Le Fuyard démarre avec une avance configurable et marque en premier. Le Chasseur doit atteindre ou dépasser son score cumulé avant la fin des rounds. Capture = manche au Chasseur ; survie jusqu'au dernier round = manche au Fuyard. Les rôles s'inversent après chaque manche. Formats BO3 / BO5 / BO7, sets, joueurs, équipes et BOTS IA.",
  },
  {
    id: "president",
    label: "Président",
    category: "fun",
    subCategory: "strategie",
    entry: "games",
    tab: "president_config",
    popularityRank: 35.7,
    ready: true,
    isNew: true,
    maxPlayers: 8,
    supportsTeams: false,
    supportsBots: true,
    statsKey: "game:president",
    infoTitle: "PRÉSIDENT",
    infoBody:
      "Le jeu de cartes adapté aux fléchettes. Chaque joueur reçoit une main virtuelle : S joue une carte, D une paire, T un brelan. Il faut battre la combinaison précédente avec une valeur supérieure, avec 3 fléchettes maximum pour réussir. Le premier sans carte devient Président, le dernier Trou du cul. Les manches suivantes appliquent les taxes Président/Trou du cul. Variante Chaos : BULL joker, DBULL Coup d’État et T20 Révolution.",
  },
  {
    id: "kilo_de_merde",
    label: "Kilo de merde",
    category: "fun",
    subCategory: "strategie",
    entry: "games",
    tab: "kilo_de_merde_config",
    popularityRank: 35.8,
    ready: true,
    isNew: true,
    maxPlayers: 10,
    supportsTeams: false,
    supportsBots: false,
    statsKey: "game:kilo_de_merde",
    infoTitle: "KILO DE MERDE",
    infoBody: "Jeu de cartes indépendant : 3 à 10 joueurs, quatre cartes par main, échange simultané vers le voisin de gauche. Dès qu'un joueur possède quatre cartes identiques, tous tapent sur le tas : le dernier prend une pénalité. Le 7 tiré du tas déclenche la chasse d'eau et efface ses kilos. Le moins de kilos gagne. Adaptation MSS à arbitrage manuel sur appareil partagé.",
  },
  {
    id: "football",
    label: "Football (Foot)",
    category: "challenge",
    entry: "games",
    tab: "football_config",
    popularityRank: 36,
    ready: true,
    maxPlayers: 4,
    supportsTeams: true,
    supportsBots: true,
    statsKey: "game:football",
    infoTitle: "DARTS FOOTBALL",
    infoBody:
      "Un véritable match de football aux fléchettes : terrain, possession, attaque, défense, tirs, gardien, buts, prolongation et tirs au but. Simple fait progresser ou repousse le ballon, Double intercepte ou accélère, Triple déclenche une contre-attaque ou une frappe directe. Variantes Match, Golden Goal, Penalties et Classic, en duel, équipes et avec BOTS IA.",
  },
  {
    id: "rugby",
    label: "Rugby",
    category: "challenge",
    entry: "games",
    tab: "rugby_config",
    popularityRank: 37,
    ready: true,
    maxPlayers: 4,
    supportsTeams: true,
    supportsBots: true,
    statsKey: "game:rugby",
    infoTitle: "Rugby",
    infoBody:
      "Jeu de territoires/essais. Progression par zones puis essai (Bull) et transformation (double). A implementer.",
  },
  {
    id: "capital",
    label: "Capital",
    category: "classic",
    entry: "games",
    tab: "capital_config",
    popularityRank: 38,
    ready: true,
    maxPlayers: 8,
    supportsTeams: true,
    supportsBots: true,
    statsKey: "game:capital",
    infoTitle: "Capital",
    infoBody:
      "Objectifs par round (doubles seulement, triples seulement, pairs/impairs...). Points valides uniquement. A implementer.",
  },
  {
    id: "departements",
    label: "TERRITORIES",
    category: "challenge",
    entry: "games",
    tab: "departements_config",
    popularityRank: 39,
    ready: true,
    maxPlayers: 12,
    supportsTeams: true,
    supportsBots: true,
    statsKey: "game:departements",
    infoTitle: "TERRITORIES",
    infoBody:
      "Mode TERRITORIES : cartes (FR/EN/WORLD) + variantes de zones (IT/DE/ES). Objectifs territoriaux a implementer.",
  },
  {
    id: "darts_firefighter",
    label: "DARTS FIREFIGHTER",
    category: "challenge",
    entry: "games",
    tab: "darts_firefighter_config",
    popularityRank: 40,
    ready: true,
    isNew: true,
    maxPlayers: 8,
    supportsTeams: false,
    supportsBots: true,
    statsKey: "game:darts_firefighter",
    infoTitle: "DARTS FIREFIGHTER",
    infoBody:
      "Une brigade coopérative lutte contre un incendie qui évolue sur une carte de territoires. Simple, Double et Triple délivrent 1, 2 ou 3 unités d’eau ; le surplus protège la zone. Le vent oriente la propagation, les territoires critiques doivent être sauvés et le Double Bull déclenche un largage Canadair.",
  },

  // ===========================================================
  // FUN / APERO
  // ===========================================================
  {
    id: "loterie",
    label: "Loterie",
    category: "fun",
    subCategory: "party",
    entry: "games",
    tab: "loterie_config",
    popularityRank: 49,
    ready: true,
    isNew: true,
    maxPlayers: 12,
    supportsTeams: true,
    supportsBots: true,
    statsKey: "game:loterie",
    infoTitle: "LOTERIE",
    infoBody:
      "Chaque joueur reçoit 1 à 4 cartons. LOTERIE : une volée de 1 à 3 fléchettes produit un total à retrouver sur les cartons, avec une plage adaptée au niveau (10 à 120 max). EXPRESS : vise un simple, un double exact ou un triple exact avec 1 essai ou jusqu’à 3 essais ; le tour s’arrête dès que la cible demandée est touchée et l’option MISS peut faire passer immédiatement le tour. Toutes les occurrences correspondantes sont révélées. Le premier joueur qui complète entièrement un carton gagne.",
  },
  {
    id: "fifty_one_by_five",
    label: "51 BY 5",
    category: "fun",
    subCategory: "party",
    entry: "games",
    tab: "fifty_one_by_five_config",
    popularityRank: 47.61,
    ready: true,
    isNew: true,
    maxPlayers: 12,
    supportsTeams: false,
    supportsBots: true,
    statsKey: "game:fifty_one_by_five",
    infoTitle: "51 BY 5",
    infoBody:
      "Chaque joueur lance 3 fléchettes. La somme de la volée ne marque que si elle est divisible par 5 ; le quotient est ajouté au score. Le premier à atteindre exactement 51 gagne, avec variantes 31, 71 ou 101 et règle de bust configurable.",
  },
  {
    id: "looper",
    label: "LOOPER",
    category: "fun",
    subCategory: "survie",
    entry: "games",
    tab: "looper_config",
    popularityRank: 47.62,
    ready: true,
    isNew: true,
    maxPlayers: 12,
    supportsTeams: false,
    supportsBots: true,
    statsKey: "game:looper",
    infoTitle: "LOOPER",
    infoBody:
      "Jeu de suivi du meneur à vies : il faut toucher exactement la cible posée, y compris la distinction entre simple intérieur et extérieur. Une réussite permet de poser la cible suivante ; les boucles fermées des chiffres peuvent aussi être jouées. Dernier survivant = victoire.",
  },
  {
    id: "call_three",
    label: "CALL THREE",
    category: "fun",
    subCategory: "party",
    entry: "games",
    tab: "call_three_config",
    popularityRank: 47.63,
    ready: true,
    isNew: true,
    maxPlayers: 12,
    supportsTeams: false,
    supportsBots: true,
    statsKey: "game:call_three",
    infoTitle: "CALL THREE",
    infoBody:
      "Trois cibles sont appelées avant la volée et doivent être visées dans l'ordre, une par fléchette. Simple = 1 point, Double = 2, Triple = 3. Après les rounds prévus, le meilleur total gagne.",
  },
  {
    id: "steeplechase",
    label: "STEEPLECHASE",
    category: "fun",
    subCategory: "arcade",
    entry: "games",
    tab: "steeplechase_config",
    popularityRank: 47.64,
    ready: true,
    isNew: true,
    maxPlayers: 12,
    supportsTeams: false,
    supportsBots: true,
    statsKey: "game:steeplechase",
    infoTitle: "STEEPLECHASE",
    infoBody:
      "Course autour de la cible : départ 20 puis progression horaire par les petits simples jusqu'au 5, avec haies T13, T17, T8 et T5, puis arrivée au Bull. Le premier à boucler le parcours gagne.",
  },
  {
    id: "pendu",
    label: "PENDU",
    category: "fun",
    subCategory: "party",
    entry: "games",
    tab: "pendu_config",
    popularityRank: 48.01,
    ready: true,
    isNew: true,
    maxPlayers: 12,
    supportsTeams: false,
    supportsBots: true,
    statsKey: "game:pendu",
    infoTitle: "PENDU",
    infoBody:
      "Le joueur actif annonce ou tire un défi et doit le réussir. Tous les autres doivent ensuite le reproduire. Chaque échec ajoute une partie au pendu ; quand le corps est complet, le joueur est éliminé. Le dernier survivant gagne.",
  },
  {
    id: "menteur",
    label: "MENTEUR",
    category: "fun",
    subCategory: "battle",
    entry: "games",
    tab: "menteur_config",
    popularityRank: 48.02,
    ready: true,
    isNew: true,
    maxPlayers: 12,
    supportsTeams: false,
    supportsBots: true,
    statsKey: "game:menteur",
    infoTitle: "MENTEUR",
    infoBody:
      "Les joueurs enchaînent des annonces de plus en plus ambitieuses. À ton tour, tu surenchéris ou tu cries MENTEUR ! Le joueur défié doit alors réussir son contrat avec sa volée ; s'il échoue, il perd une vie, sinon c'est le challenger qui la perd.",
  },
  {
    id: "crados",
    label: "CRADOS",
    category: "fun",
    subCategory: "survie",
    entry: "games",
    tab: "crados_config",
    popularityRank: 48.03,
    ready: true,
    isNew: true,
    maxPlayers: 10,
    supportsTeams: true,
    supportsBots: true,
    statsKey: "game:crados",
    infoTitle: "CRADOS",
    infoBody:
      "Les secteurs de la cible se salissent progressivement à ta couleur. Marcher dans la crasse des autres te contamine, tandis que le Bull peut te nettoyer. Le dernier joueur ou la dernière équipe non éliminé remporte la manche ; le premier camp qui atteint le nombre de manches configuré gagne le match.",
  },
  {
    id: "bss_king",
    label: "BSS KING",
    category: "fun",
    subCategory: "party",
    entry: "games",
    tab: "bss_king_config",
    popularityRank: 48.04,
    ready: true,
    isNew: true,
    maxPlayers: 10,
    supportsTeams: false,
    supportsBots: true,
    statsKey: "game:bss_king",
    infoTitle: "BSS KING",
    infoBody:
      "BSS KING est un jeu de défis très simple : tous les joueurs tentent le même objectif avec jusqu’à 3 fléchettes, puis le meilleur score de la tournée gagne 1 écusson BSS. Une égalité en tête ne distribue rien. Dès qu’un joueur atteint le quota d’écussons, il passe au Trône : toucher le Bull final configuré lui donne immédiatement la victoire et le titre de BSS KING. L’objectif exact et son barème sont affichés à chaque tour.",
  },
  {
    id: "castle",
    label: "CASTLE",
    category: "fun",
    subCategory: "strategie",
    entry: "games",
    tab: "castle_config",
    popularityRank: 48.1,
    ready: true,
    isNew: true,
    maxPlayers: 12,
    supportsTeams: false,
    supportsBots: true,
    statsKey: "game:castle",
    infoTitle: "CASTLE",
    infoBody:
      "Chaque joueur possède un numéro unique et construit un château. Simple = 1 brique, Double = 2, Triple = 3. Toucher le numéro d’un adversaire détruit autant de briques chez lui. La règle classique se joue à 15 briques : le premier château terminé gagne.",
  },
  {
    id: "gotcha",
    label: "GOTCHA",
    category: "fun",
    subCategory: "battle",
    entry: "games",
    tab: "gotcha_config",
    popularityRank: 48.2,
    ready: true,
    isNew: true,
    maxPlayers: 12,
    supportsTeams: false,
    supportsBots: true,
    statsKey: "game:gotcha",
    infoTitle: "GOTCHA",
    infoBody:
      "Course depuis 0 jusqu’à un total exact, classiquement 301. Si ton score cumulé devient exactement égal à celui d’un adversaire, GOTCHA : son score est remis à 0. Sortie Straight, Double ou Master et règle de bust configurables.",
  },
  {
    id: "hare_hounds",
    label: "HARE & HOUNDS",
    category: "fun",
    subCategory: "battle",
    entry: "games",
    tab: "hare_hounds_config",
    popularityRank: 48.3,
    ready: true,
    isNew: true,
    maxPlayers: 8,
    supportsTeams: false,
    supportsBots: true,
    statsKey: "game:hare_hounds",
    infoTitle: "HARE & HOUNDS",
    infoBody:
      "Jeu de poursuite autour de la cible. Le Lièvre part sur 20 et tente de boucler un tour complet ; le ou les Limiers partent derrière, généralement sur 5 ou 12, et cherchent à le rattraper. Chaque touche valide fait avancer d’une position dans l’ordre physique des secteurs.",
  },

  {
    id: "prisoner",
    label: "Prisoner",
    category: "fun",
    entry: "games",
    tab: "prisoner_config",
    popularityRank: 50,
    ready: true,
    maxPlayers: 12,
    supportsTeams: true,
    supportsBots: true,
    statsKey: "game:prisoner",
    infoTitle: "Prisoner",
    infoBody:
      "Course autour du cadran avec fléchettes prisonnières, captures, transferts de fléchettes, éliminations, joueurs/équipes, bots, historique et statistiques.",
  },
  {
    id: "tic_tac_toe",
    label: "MORPION",
    category: "fun",
    entry: "games",
    tab: "tic_tac_toe_config",
    popularityRank: 51,
    ready: true,
    maxPlayers: 4,
    supportsTeams: false,
    supportsBots: true,
    statsKey: "game:tic_tac_toe",
    infoTitle: "MORPION – 4 touches",
    infoBody:
      "Grille 3×3 : huit numéros distincts sont tirés au sort, Bull toujours au centre. Quatre touches (S/D/T = 1 touche) sont nécessaires pour conquérir une case. Aligner trois cases remporte la manche.",
  },
  {
    id: "top_10",
    label: "TOP 10",
    category: "challenge",
    entry: "games",
    tab: "top_10_config",
    popularityRank: 52,
    ready: true,
    maxPlayers: 4,
    supportsTeams: false,
    supportsBots: true,
    statsKey: "game:top_10",
    infoTitle: "TOP 10 – Score maximum",
    infoBody: "Dix volées de trois fléchettes. Chaque score compte : le plus gros cumul gagne. En solo, battre son record ; en groupe, comparer les scores et la régularité. Disponible aussi dans Entraînement.",
  },
  {
    id: "top_10_training",
    label: "TOP 10 – Entraînement",
    category: "training",
    entry: "training",
    tab: "top_10_config",
    popularityRank: 53,
    ready: true,
    maxPlayers: 1,
    supportsTeams: false,
    supportsBots: false,
    statsKey: "game:top_10",
    infoTitle: "TOP 10 – Exercice de régularité",
    infoBody: "Réaliser le plus haut total possible sur dix volées de trois fléchettes. Mesure du total, du meilleur passage, de la moyenne et de la régularité.",
  },
  {
    id: "bastard",
    label: "Batard",
    category: "fun",
    entry: "games",
    tab: "batard_config",
    popularityRank: 52,
    ready: true,
    maxPlayers: 12,
    supportsTeams: true,
    supportsBots: true,
    statsKey: "game:batard",
    infoTitle: "Batard",
    infoBody:
      "Jeu fun type apero avec regles maison. Donne la regle exacte et je l'encode (sinon placeholder).",
  },

  // (13) mode fun global (placeholder)
  {
    id: "fun_gages",
    label: "Gages / Mode Fun",
    category: "fun",
    entry: "games",
    tab: "mode_not_ready",
    popularityRank: 53,
    ready: true,
    maxPlayers: 12,
    supportsTeams: true,
    supportsBots: true,
    statsKey: "game:fun_gages",
    infoTitle: "Gages / Mode Fun",
    infoBody:
      "Mode fun transversal (gages) declenche sur des evenements (bust, 180, bull...). A brancher via un toggle Settings + overlay gage. A implementer.",
  },



  // ===========================================================
  // FUN / ARCADE / STRATEGIE / SURVIE (nouveaux modes a developper)
  // - Tous ces modes sont declares pour apparaitre dans Games
  // - Ils ouvrent pour l'instant l'ecran 'mode_not_ready'
  // ===========================================================

  // 🎳 BOWLING
  {
    id: "bowling",
    label: "Bowling",
    category: "fun",
    subCategory: "arcade",
    entry: "games",
    tab: "bowling_config",
    popularityRank: 54,
    ready: true,
    maxPlayers: 8,
    supportsTeams: true,
    supportsBots: true,
    statsKey: "game:bowling",
    infoTitle: "Bowling",
    infoBody:
      "Bowling Darts complet sur 10 frames. Une volée de 3 fléchettes correspond à un lancer : BULL/DBULL peut donner STRIKE, un DOUBLE au second lancer peut donner SPARE, sinon les impacts sont convertis en quilles. Scoring bowling officiel, 10e frame bonus, BO1/BO3/BO5, joueurs, équipes et BOTS IA.",
  },

  // 🔢 BINGO
  {
    id: "bingo",
    label: "Bingo",
    category: "fun",
    subCategory: "party",
    entry: "games",
    tab: "mode_not_ready",
    popularityRank: 55,
    ready: true,
    maxPlayers: 8,
    supportsTeams: true,
    supportsBots: true,
    statsKey: "game:bingo",
    infoTitle: "Bingo",
    infoBody:
      "Chaque joueur a une grille (3x3 ou 5x5) de cibles (ex: 20, D16, Bull...). Une case est validee si la cible est touchee. Objectif: ligne/colonne/diagonale ou full card selon regle. Grilles aleatoires ou communes. A implementer.",
  },

  // 🏁 FOLLOW THE LEADER
  {
    id: "follow_the_leader",
    label: "Follow the Leader",
    category: "fun",
    subCategory: "battle",
    entry: "games",
    tab: "mode_not_ready",
    popularityRank: 56,
    ready: true,
    maxPlayers: 8,
    supportsTeams: false,
    supportsBots: true,
    statsKey: "game:follow_the_leader",
    infoTitle: "Follow the Leader",
    infoBody:
      "Le leader lance une vollee. Les suivants doivent reproduire exactement (numero + multiplicateur) ou partiellement (numero seulement) selon config. Echec = penalite (vie, points, elimination). Variante 'Chase/Copycat'. A implementer.",
  },

  // 🕷 SPIDER — adaptation GRAN DARTS / MSS autonome
  {
    id: "spider",
    label: "SPIDER",
    category: "challenge",
    subCategory: "precision",
    entry: "games",
    tab: "spider_config",
    popularityRank: 4,
    ready: true,
    isNew: true,
    maxPlayers: 8,
    supportsTeams: true,
    supportsBots: true,
    statsKey: "game:spider",
    infoTitle: "SPIDER — 8 araignées",
    infoBody: "Élimine 8 araignées en descendant leurs objectifs exactement à zéro, avant la fin des 15 tours. Choisis Straight, Double ou Master Out, le Bull 25/50 ou 50/50 et la difficulté HARD. Combo, arrange et bonus de 500 points par tour non utilisé en cas de clear. Le score de base et les nombres sont adaptés pour MSS.",
  },

  // 🏎️ DARTS RACER
  {
    id: "mario_kart",
    label: "Darts Racer",
    category: "fun",
    subCategory: "arcade",
    entry: "games",
    tab: "darts_racer_config",
    popularityRank: 57,
    ready: true,
    maxPlayers: 12,
    supportsTeams: true,
    supportsBots: true,
    statsKey: "game:darts_racer",
    infoTitle: "DARTS RACER",
    infoBody:
      "Course arcade de fléchettes sur une piste à plusieurs tours. Simple = +1 case, Double = +2, Triple = +3, BULL = +4 et DBULL = +5. En ARCADE/CHAOS, des cases déclenchent boosts, attaques, boucliers et pièges. Jouable en solo ou en équipes, avec joueurs locaux et bots.",
  },

  // ⚓ OCEAN CONTROL — bataille navale stratégique
  {
    id: "ocean_control",
    label: "OCEAN CONTROL",
    category: "challenge",
    subCategory: "strategie",
    entry: "games",
    tab: "ocean_control_config",
    popularityRank: 5,
    ready: true,
    isNew: true,
    maxPlayers: 12,
    supportsTeams: true,
    supportsBots: true,
    statsKey: "game:ocean_control",
    infoTitle: "OCEAN CONTROL",
    infoBody:
      "Prends le contrôle des océans en détruisant la flotte adverse sur une grille de 20 zones reliées aux secteurs de la cible. Simple = tir standard, Double et Triple = frappes tactiques, Bull = sonar et Double Bull = frappe de précision. Jouable en duel, équipes, contre des bots, avec placement automatique ou manuel et matchs en plusieurs manches.",
  },

  // ♟️ TERRITORY / CONQUEST
  {
    id: "conquest",
    label: "Territory / Conquest",
    category: "fun",
    subCategory: "strategie",
    entry: "games",
    tab: "mode_not_ready",
    popularityRank: 59,
    ready: true,
    maxPlayers: 8,
    supportsTeams: true,
    supportsBots: true,
    statsKey: "game:conquest",
    infoTitle: "Territory / Conquest",
    infoBody:
      "Controle de zones. Chaque segment (ou groupe) est une zone. Toucher une zone la capture (ou ajoute de l'influence). Les adversaires peuvent reprendre. Victoire: majorite de zones ou objectif de domination (Bull central). A implementer.",
  },

  // 🧩 DOMINATION
  {
    id: "domination",
    label: "Domination",
    category: "fun",
    subCategory: "strategie",
    entry: "games",
    tab: "mode_not_ready",
    popularityRank: 60,
    ready: true,
    maxPlayers: 8,
    supportsTeams: true,
    supportsBots: true,
    statsKey: "game:domination",
    infoTitle: "Domination",
    infoBody:
      "Chaque round impose une contrainte (doubles uniquement, impairs, bull obligatoire, etc.). Les points/effets ne comptent que si la contrainte est respectee. Variante duel ou equipe. A implementer.",
  },

  // 💣 MINES & TRAPS
  {
    id: "mines_traps",
    label: "Mines & Traps",
    category: "fun",
    subCategory: "strategie",
    entry: "games",
    tab: "mode_not_ready",
    popularityRank: 61,
    ready: true,
    maxPlayers: 8,
    supportsTeams: true,
    supportsBots: true,
    statsKey: "game:mines_traps",
    infoTitle: "Mines & Traps",
    infoBody:
      "Chaque joueur place des pieges (segments) de facon cachee. Toucher un piege declenche un malus (perte de points/vie, blocage de tour, etc.). Bull peut servir a scanner ou desamorcer. A implementer.",
  },

  // ☠️ LAST MAN STANDING
  {
    id: "last_man_standing",
    label: "Last Man Standing",
    category: "fun",
    subCategory: "survie",
    entry: "games",
    tab: "mode_not_ready",
    popularityRank: 62,
    ready: true,
    maxPlayers: 12,
    supportsTeams: false,
    supportsBots: true,
    statsKey: "game:last_man_standing",
    infoTitle: "Last Man Standing",
    infoBody:
      "Chaque joueur a X vies. Chaque tour, une cible (ou objectif) est imposee. Si tu ne reussis pas, tu perds une vie. A 0 vie: elimine. Dernier survivant gagne. A implementer.",
  },

  // 💣 BOMB / COUNTDOWN
  {
    id: "bomb_countdown",
    label: "Bomb / Countdown",
    category: "fun",
    subCategory: "survie",
    entry: "games",
    tab: "mode_not_ready",
    popularityRank: 63,
    ready: true,
    maxPlayers: 12,
    supportsTeams: true,
    supportsBots: true,
    statsKey: "game:bomb_countdown",
    infoTitle: "Bomb / Countdown",
    infoBody:
      "Un compteur descend. Les hits le font baisser (plus tu touches fort, plus ca baisse). Les ratés accelerent la chute. Perdant: celui qui provoque l'explosion (arrive a 0) selon regle. A implementer.",
  },

  // 🧟 INFECTION
  {
    id: "infection",
    label: "Infection",
    category: "fun",
    subCategory: "survie",
    entry: "games",
    tab: "mode_not_ready",
    popularityRank: 64,
    ready: true,
    maxPlayers: 12,
    supportsTeams: false,
    supportsBots: true,
    statsKey: "game:infection",
    infoTitle: "Infection",
    infoBody:
      "Un joueur est infecte au depart. Toucher un adversaire propage l'infection (selon cible/condition). Objectif: etre le dernier non infecte ou survivre le plus longtemps. A implementer.",
  },

  // 🎲 RANDOMIZER
  {
    id: "randomizer",
    label: "Randomizer",
    category: "fun",
    subCategory: "party",
    entry: "games",
    tab: "mode_not_ready",
    popularityRank: 65,
    ready: true,
    maxPlayers: 12,
    supportsTeams: true,
    supportsBots: true,
    statsKey: "game:randomizer",
    infoTitle: "Randomizer",
    infoBody:
      "A chaque vollee: cible + regle + bonus/malus tires au sort (ex: doubles only, -10 si miss, +turbo si bull). Mode chaos tres rejouable. A implementer.",
  },

  // 🎰 CASINO
  {
    id: "casino",
    label: "Casino",
    category: "fun",
    subCategory: "party",
    entry: "games",
    tab: "mode_not_ready",
    popularityRank: 66,
    ready: true,
    maxPlayers: 12,
    supportsTeams: true,
    supportsBots: true,
    statsKey: "game:casino",
    infoTitle: "Casino",
    infoBody:
      "Chaque segment declenche un effet (gain, vol, inversion, banqueroute...). Bull = jackpot. Objectif: atteindre un score cible ou finir meilleur total. A implementer.",
  },

  // 🌀 CHAOS MODE
  {
    id: "chaos_mode",
    label: "Chaos Mode",
    category: "fun",
    subCategory: "party",
    entry: "games",
    tab: "mode_not_ready",
    popularityRank: 67,
    ready: true,
    maxPlayers: 12,
    supportsTeams: true,
    supportsBots: true,
    statsKey: "game:chaos_mode",
    infoTitle: "Chaos Mode",
    infoBody:
      "Les regles changent toutes les X fleches (contraintes, bonus, malus). Objectif: survivre ou maximiser le score selon config. A implementer.",
  },

  // 🤝 CO-OP MISSION
  {
    id: "coop_mission",
    label: "Co-op Mission",
    category: "fun",
    subCategory: "coop",
    entry: "games",
    tab: "mode_not_ready",
    popularityRank: 68,
    ready: true,
    maxPlayers: 8,
    supportsTeams: true,
    supportsBots: true,
    statsKey: "game:coop_mission",
    infoTitle: "Co-op Mission",
    infoBody:
      "Mode cooperatif: objectifs communs (score cible, liste de cibles, sequence). Roles possibles (attaquant/finisher). Victoire si l'equipe reussit la mission dans le temps/nb de tours. A implementer.",
  },

  // 👹 BOSS BATTLE
  {
    id: "boss_battle",
    label: "Boss Battle",
    category: "fun",
    subCategory: "coop",
    entry: "games",
    tab: "mode_not_ready",
    popularityRank: 69,
    ready: true,
    maxPlayers: 8,
    supportsTeams: true,
    supportsBots: true,
    statsKey: "game:boss_battle",
    infoTitle: "Boss Battle",
    infoBody:
      "Un boss a des points de vie et des phases. Certaines zones sont vulnerables selon le round. Les joueurs cooperent pour le battre avant la fin du timer/du nombre de tours. A implementer.",
  },


  // ===========================================================
  // VAGUE 61 — moteurs mutualisés, rangés dans les catégories métier.
  // IMPORTANT : aucun onglet artificiel "Vague 61". Chaque mode apparaît
  // directement dans Classiques / Défis / Fun et sa sous-catégorie logique.
  // Wave61Config/Wave61Play sont désormais des dispatchers lazy vers 61 paires Config/Play dédiées ; les moteurs métier restent mutualisés dessous.
  // ===========================================================
  ...DARTS_WAVE_61.map((g, index): DartsGameDef => ({
    ...g,
    category: g.category,
    subCategory: g.subCategory,
    entry: "games",
    tab: "wave61_config",
    popularityRank: 200 + index / 100,
    ready: true,
    isNew: true,
    statsKey: `game:${g.id}`,
    infoTitle: g.label,
  })),

  // ===========================================================
  // TRAINING (nouveaux drills a developper)
  // ===========================================================

  {
    id: "training_precision_gauntlet",
    label: "Precision Gauntlet",
    category: "training",
    subCategory: "precision",
    entry: "training",
    tab: "training",
    popularityRank: 120,
    ready: true,
    maxPlayers: 1,
    supportsTeams: false,
    supportsBots: false,
    statsKey: "training:precision_gauntlet",
    infoTitle: "Precision Gauntlet",
    infoBody:
      "Parcours de précision solo. Une cible exacte est imposée à chaque étape (S/D/T/BULL/DBULL). Une touche valide fait avancer ; les erreurs consomment la tolérance choisie. Objectif : terminer le parcours avec le moins de fléchettes possible.",
  },
  {
    id: "training_time_attack",
    label: "Time Attack",
    category: "training",
    subCategory: "performance",
    entry: "training",
    tab: "training",
    popularityRank: 121,
    ready: true,
    maxPlayers: 1,
    supportsTeams: false,
    supportsBots: false,
    statsKey: "training:time_attack",
    infoTitle: "Time Attack",
    infoBody:
      "Scoring solo sous chrono. Le temps démarre à la première volée : marque le plus de points possible en 30, 60 ou 120 secondes. Moyenne /3, meilleure volée et paliers 100+/140+/180 sont enregistrés.",
  },
  {
    id: "training_repeat_master",
    label: "Repeat Master",
    category: "training",
    subCategory: "precision",
    entry: "training",
    tab: "training",
    popularityRank: 122,
    ready: true,
    maxPlayers: 1,
    supportsTeams: false,
    supportsBots: false,
    statsKey: "training:repeat_master",
    infoTitle: "Repeat Master",
    infoBody:
      "Objectif : toucher N fois de suite la même cible exacte. En SOFT, un échec remet la série à zéro ; en HARDCORE, la première erreur termine la session. Meilleure série et précision sont enregistrées.",
  },
  {
    id: "training_ghost",
    label: "Ghost Mode",
    category: "training",
    subCategory: "performance",
    entry: "training",
    tab: "training",
    popularityRank: 123,
    ready: true,
    maxPlayers: 1,
    supportsTeams: false,
    supportsBots: false,
    statsKey: "training:ghost",
    infoTitle: "Ghost Mode",
    infoBody:
      "Affronte un fantôme de moyenne configurable sur un nombre de volées défini. Le score théorique du Ghost avance après chaque volée ; à la fin, ta moyenne /3 doit être au moins égale à la sienne.",
  },

  // ===========================================================
  // EXPERIMENTAL / SIGNATURE (placeholders)
  // ===========================================================

  {
    id: "rpg_darts",
    label: "RPG Darts",
    category: "fun",
    subCategory: "experimental",
    entry: "games",
    tab: "mode_not_ready",
    popularityRank: 70,
    ready: true,
    maxPlayers: 8,
    supportsTeams: true,
    supportsBots: true,
    statsKey: "game:rpg_darts",
    infoTitle: "RPG Darts",
    infoBody:
      "Meta-game avec progression: niveaux, competences, bonus passifs. Les matchs alimentent l'XP. Mode ultra addictif si persistance activee. A implementer.",
  },
  {
    id: "blind_darts",
    label: "Blind Darts",
    category: "fun",
    subCategory: "experimental",
    entry: "games",
    tab: "mode_not_ready",
    popularityRank: 71,
    ready: true,
    maxPlayers: 8,
    supportsTeams: false,
    supportsBots: false,
    statsKey: "game:blind_darts",
    infoTitle: "Blind Darts",
    infoBody:
      "Mode 'a l'aveugle': la cible peut etre cachee partiellement, et/ou les instructions sont minimales. Variante fun pour la concentration. A implementer.",
  },
  {
    id: "sound_darts",
    label: "Sound Darts",
    category: "fun",
    subCategory: "experimental",
    entry: "games",
    tab: "mode_not_ready",
    popularityRank: 72,
    ready: true,
    maxPlayers: 8,
    supportsTeams: false,
    supportsBots: false,
    statsKey: "game:sound_darts",
    infoTitle: "Sound Darts",
    infoBody:
      "Mode guide par l'audio: la consigne de cible est annoncee. Reaction rapide, timer possible. A implementer.",
  },

  // ===========================================================
  // TRAINING (hub existant + onglet Training dans Games)
  // ===========================================================
  {
    id: "training_x01",
    label: "Training X01",
    category: "training",
    entry: "training",
    tab: "training",
    popularityRank: 100,
    ready: true,
    maxPlayers: 1,
    supportsTeams: false,
    supportsBots: false,
    statsKey: "training:x01",
    infoTitle: "Training X01",
    infoBody:
      "Entrainement base sur X01. Drills de scoring, fins, routines. Stats via la carte Evolution (dans le hub Training).",
  },
  {
    id: "tour_horloge",
    label: "Tour de l'horloge",
    category: "training",
    entry: "training",
    tab: "training",
    popularityRank: 101,
    ready: true,
    maxPlayers: 1,
    supportsTeams: false,
    supportsBots: false,
    statsKey: "training:clock",
    infoTitle: "Tour de l'horloge",
    infoBody:
      "Toucher les numeros dans l'ordre (souvent 1 a 20). Variantes: simples, doubles, triples. Objectif: finir avec le moins de fleches possible.",
  },

  // ✅ AJOUT: ces 2 cartes doivent apparaitre dans Games > onglet Training
  {
    id: "training_doubleio",
    label: "Double In / Double Out",
    category: "training",
    entry: "training",
    tab: "training",
    popularityRank: 102,
    ready: true,
    maxPlayers: 1,
    supportsTeams: false,
    supportsBots: false,
    statsKey: "training:doubleio",
    infoTitle: "Double In / Double Out",
    infoBody:
      "Drill DI/DO solo. Chaque round impose un double exact à toucher en trois fléchettes maximum. DI travaille une séquence large de doubles, DO privilégie les doubles de checkout, DIDO alterne entrée et sortie.",
  },
  {
    id: "training_challenges",
    label: "Challenges",
    category: "training",
    entry: "training",
    tab: "training",
    popularityRank: 103,
    ready: true,
    maxPlayers: 1,
    supportsTeams: false,
    supportsBots: false,
    statsKey: "training:challenges",
    infoTitle: "Challenges (Training)",
    infoBody:
      "Pack de mini-défis solo : trois doubles en neuf fléchettes, séquence BULL → T20 → D20 et checkout 40. Chaque défi conserve réussite, précision et progression dans les stats Training.",
  },

  {
    id: "training_super_bull",
    label: "Super Bull (Training)",
    category: "training",
    entry: "training",
    tab: "training",
    popularityRank: 110,
    ready: true,
    maxPlayers: 10,
    supportsTeams: true,
    supportsBots: false,
    statsKey: "training:super_bull",
    infoTitle: "Super Bull (Training)",
    infoBody:
      "Training centre en solo, multi ou équipes : BULL25 = 25 points, BULL50 = 50 points, MISS = 0. Chaque participant joue le même objectif et la même limite de fléchettes ; les stats détaillent aussi D1, D2 et D3.",
  },
];

// ✅ Only expose the modes that are currently stable/functional.
// Everything else is shown as "À venir" (disabled) in the Games menu.
const READY_IDS = new Set<string>([
  "v170", // 170 : configurateur et moteur ScoreRace intégrés
  "jdc",
  "happy_mille", // Happy Mille : configurateur et moteur ScoreRace intégrés
  "x01",
  "challenge",
  "bss_king",
  "super_bull",
  "training_x01",
  "tour_horloge",
  "training_doubleio",
  "training_challenges",
  "training_ghost",
  "training_precision_gauntlet",
  "training_repeat_master",
  "training_super_bull",
  "training_time_attack",
  "cricket",
  "cricket_cut_throat", // preset actif du moteur Cricket
  "cricket_master", // Master Cricket : doubles obligatoires
  "cricket_tactics", // neuf objectifs du Cricket étendu
  "cricket_low_ball",
  "cricket_spanish",
  "cricket_random",
  "cricket_pick_it",
  "cricket_hidden",
  "cricket_quickie",
  "cricket_mickey_mouse",
  "cricket_wild_mouse",
  "cricket_wild_card",
  "cricket_sudden_death",
  "cricket_english",
  "enculette", // jeu associé avec sa propre configuration
  "darts_poker",
  "cargo",
  "ocean_control",
  "killer",
  "killer_progressive",
  "shanghai",
  "golf",
  "departements",
  "darts_firefighter",
  "spider",
  "bastard",
  "battle_royale",
  "warfare",
  "five_lives",
  "chase",
  "split_score",
  "halve_it", // moteur HALVE-IT opérationnel : activation de sa carte principale
  "top_10",
  "top_10_training",
  "tic_tac_toe",
  "gros_6", // GROS 6 / BIG 6 — mode disponible
  "ptit_hun", // P’TIT 1 — mode disponible depuis Games > Variantes
  "closest_center", // PETANQUE — mode caméra disponible pour test depuis Games > Défis
  "scram",
  "baseball",
  "football",
  "attrape_moi",
  "president",
  "kilo_de_merde",
  "bobs_27",
  "bowling",
  "shooter",
  "mario_kart", // DARTS RACER (identifiant technique historique conservé)
  "prisoner",
  "castle",
  "gotcha",
  "hare_hounds",
  "pendu",
  "menteur",
  "crados",
  "shove_a_penny",
  "mexicain",
  "double_down",
  "nine_dart_century",
  "green_vs_red",
  "black_vs_white",
  "three_colors",
  "la_suite",
  "color_call",
  "hi_score",

  // ✅ LOTERIE — mode PARTY disponible
  "loterie",

  // ✅ UNGRAY CAPITAL (Games > Defis)
  "capital",
]);

// Taxonomie DÉFIS volontairement compacte : aucun onglet ne doit exister pour
// un seul jeu. Les modes historiques et la vague 61 sont regroupés par logique
// de jeu afin que les filtres restent utiles et lisibles.
const CHALLENGE_SUBCATEGORY_BY_ID: Record<string, string> = {
  // SCORING — maximiser / construire un total
  challenge: "scoring",
  top_10: "scoring",
  count_up: "scoring",
  halve_it: "scoring",
  baseball: "scoring",

  // PRÉCISION — viser des zones/cibles imposées
  jdc: "precision",
  bobs_27: "precision",
  spider: "precision",
  shooter: "precision",
  departements: "precision",
  replicat: "precision",
  golden_dart: "precision",
  sniper: "precision",
  luciole: "precision",

  // PERFORMANCE — épreuve / rendement / progression sportive
  football: "performance",
  rugby: "performance",
  darts_firefighter: "performance",
  saut_a_la_corde: "performance",
  athletisme: "performance",

  // DUEL — confrontation directe, poursuite ou élimination
  knockout: "duel",
  attrape_moi: "duel",
  tug_rush: "duel",
  knockback: "duel",

  // STRATÉGIE — gestion, choix et contrôle
  cargo: "strategie",
  capital: "strategie",
  ocean_control: "strategie",
};

export const dartsGameRegistry: DartsGameDef[] = rawDartsGameRegistry.map((g) => ({
  ...g,
  subCategory:
    g.category === "challenge"
      ? (CHALLENGE_SUBCATEGORY_BY_ID[g.id] || g.subCategory || "scoring")
      : g.subCategory,
  ready: READY_IDS.has(g.id),
}));

export default dartsGameRegistry;
export const DARTS_GAMES = dartsGameRegistry;

export const GAME_CATEGORIES: { id: GameCategory; label: string }[] = [
  { id: "classic", label: "Classiques" },
  { id: "variant", label: "Variantes" },
  { id: "challenge", label: "Defis" },
  { id: "fun", label: "Fun" },
  { id: "training", label: "Training" },
];

// Sous-categories (groupage visuel dans Games.tsx).
// On reste tolerant: si subCategory absent => groupe 'Autres'.
export const GAME_SUBCATEGORIES: Record<GameCategory, { id: string; label: string }[]> = {
  classic: [
    { id: 'classic', label: 'Classiques' },
    { id: 'traditional', label: 'Jeux traditionnels' },
    { id: 'electronic', label: 'Classiques électroniques' },
  ],
  variant: [
    { id: 'x01', label: 'X01' },
    { id: 'cricket', label: 'Cricket' },
    { id: 'other', label: 'Autres variantes' },
  ],
  challenge: [
    { id: 'scoring', label: 'Scoring' },
    { id: 'precision', label: 'Précision' },
    { id: 'performance', label: 'Performance' },
    { id: 'duel', label: 'Duel' },
    { id: 'strategie', label: 'Stratégie' },
  ],
  fun: [
    { id: 'arcade', label: 'Arcade' },
    { id: 'party', label: 'Party & jeux de groupe' },
    { id: 'battle', label: 'Duel & combat' },
    { id: 'strategie', label: 'Stratégie' },
    { id: 'survie', label: 'Survie' },
    { id: 'reflexion', label: 'Réflexion & plateau' },
    { id: 'aventure', label: 'Aventure & exploration' },
    { id: 'histoire', label: 'Histoire & conquête' },
    { id: 'mythes', label: 'Mythes & fantasy' },
    { id: 'extreme', label: 'Sports extrêmes & montagne' },
    { id: 'science', label: 'Science & cosmos' },
    { id: 'nature', label: 'Nature' },
    { id: 'coop', label: 'Co-op' },
    { id: 'experimental', label: 'Expérimental' },
    { id: 'other', label: 'Autres' },
  ],
  training: [
    { id: 'precision', label: 'Precision' },
    { id: 'performance', label: 'Performance' },
    { id: 'other', label: 'Autres drills' },
  ],
};


export function sortByPopularity(a: DartsGameDef, b: DartsGameDef) {
  const ar = a.popularityRank ?? 9999;
  const br = b.popularityRank ?? 9999;
  if (ar !== br) return ar - br;
  return a.label.localeCompare(b.label, "fr");
}
