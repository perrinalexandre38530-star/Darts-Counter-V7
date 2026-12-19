import { RECENT_RULES } from "./AwenaRecentVariantsP2B";
import { dartsGameRegistry } from "../games/dartsGameRegistry";

export type AwenaModeConfigDetail = {
  options: string[];
  victory: string;
  variants?: string[];
  notes?: string[];
};

const DETAILS: Record<string, AwenaModeConfigDetail> = {
  bss_king: {
    options: [
      "2 à 10 participants ; en Arcade, les 16 BOTS BSS KING officiels peuvent être affrontés",
      "quota avant le Trône : 3, 5 ou 7 écussons",
      "Défis BSS / Chaos activé ou désactivé ; les objectifs sont tirés aléatoirement et le Chaos ajoute couleurs, suites, plafonds, scores exacts, contraintes d’ordre, combinaisons Simple/Double/Triple, secteurs interdits, voisins, zéro MISS, Bull+Double et autres contrats spéciaux",
      "couronnement : Bull ou DBull, ou DBull uniquement",
      "saisie keypad ou cible interactive ; le keypad BSS propose GROS/PETIT et une rangée ROUGE/NOIR/VERT/BLANC combinables avec la valeur du secteur, ainsi qu'avec DOUBLE/TRIPLE pour les couleurs",
      "Partie Rapide : les personnages BSS peuvent être choisis comme joueurs contrôlés manuellement",
    ],
    victory: "gagner seul des tournées pour obtenir des écussons ; une fois le quota atteint, toucher le Bull final configuré pendant une tentative de Trône pour devenir immédiatement BSS KING",
    variants: ["3 / 5 / 7 écussons", "Défis classiques", "BSS Chaos", "Bull ou DBull final", "DBull final uniquement", "Partie Rapide", "Arcade + BOTS IA"],
    notes: ["Tous les joueurs tentent le même objectif pendant une tournée. Le meilleur score de la tournée gagne un écusson ; une égalité en tête ne distribue aucun écusson.", "Les points BSS sont le total cumulé des points marqués sur les tournées. Ils servent de départage si deux joueurs ont le même nombre d’écussons.", "Le barème exact du défi actif et les explications règles / points / classement sont accessibles directement dans l’écran de jeu via des blocs flottants."],
  },
  fifty_one_by_five: {
    options: [
      "1 à 12 participants, avec bots IA possibles",
      "objectif : 31, 51, 71 ou 101",
      "diviseur fixe 5",
      "obligation ou non de faire scorer les 3 fléchettes",
      "bust au dépassement : score conservé ou retour à zéro",
      "arrivée exacte obligatoire",
      "BO1, BO3 ou BO5",
      "saisie keypad ou cible interactive ; le keypad BSS propose GROS/PETIT et une rangée ROUGE/NOIR/VERT/BLANC combinables avec la valeur du secteur, ainsi qu'avec DOUBLE/TRIPLE pour les couleurs",
    ],
    victory: "atteindre exactement l’objectif configuré en ajoutant uniquement les quotients de volées valides divisibles par 5",
    variants: ["31 BY 5", "51 BY 5", "71 BY 5", "101 BY 5", "3 fléchettes scorantes ON/OFF", "bust maintien / retour à 0"],
  },
  looper: {
    options: [
      "2 à 12 participants, avec bots IA possibles",
      "3, 4 ou 5 vies",
      "cible de départ au lancer ou aléatoire",
      "cible exacte avec distinction des lits lorsque la cible interactive fournit la zone",
      "boucles numériques activées ou désactivées",
      "bouclier du poseur activé ou désactivé",
      "BO1, BO3 ou BO5",
      "saisie keypad ou cible interactive ; le keypad BSS propose GROS/PETIT et une rangée ROUGE/NOIR/VERT/BLANC combinables avec la valeur du secteur, ainsi qu'avec DOUBLE/TRIPLE pour les couleurs",
    ],
    victory: "être le dernier joueur encore en vie dans la manche ; le premier à atteindre le nombre de manches configuré gagne le match",
    variants: ["cible exacte", "bouclier du poseur", "boucles numériques", "3 / 4 / 5 vies"],
    notes: ["La cible interactive permet de distinguer simple intérieur et simple extérieur ; au keypad, la précision de zone dépend des informations fournies par la saisie."],
  },
  call_three: {
    options: [
      "1 à 12 participants, avec bots IA possibles",
      "5, 10 ou 15 rounds",
      "caller = joueur suivant ou caller aléatoire",
      "ordre des trois appels strict ou libre",
      "Bull autorisé ou non",
      "multiplicateurs scorés : Simple 1, Double 2, Triple 3",
      "BO1, BO3 ou BO5",
      "saisie keypad ou cible interactive ; le keypad BSS propose GROS/PETIT et une rangée ROUGE/NOIR/VERT/BLANC combinables avec la valeur du secteur, ainsi qu'avec DOUBLE/TRIPLE pour les couleurs",
    ],
    victory: "terminer les rounds avec le meilleur total de points ; en cas d’égalité en tête, un round supplémentaire départage les joueurs",
    variants: ["ordre strict", "ordre libre", "caller suivant", "caller aléatoire", "Bull ON/OFF"],
    notes: ["Le jeu possède une vraie phase CALLER avant chaque volée : les trois cibles sont fixées avant que le tireur ne joue."],
  },
  steeplechase: {
    options: [
      "1 à 12 participants, avec bots IA possibles",
      "sens horaire ou anti-horaire",
      "petit simple intérieur obligatoire ou simple libre sur les étapes normales",
      "haies T13, T17, T8 et T5 activées ou désactivées",
      "arrivée au Bull quelconque ou DBull uniquement",
      "BO1, BO3 ou BO5",
      "saisie keypad ou cible interactive ; le keypad BSS propose GROS/PETIT et une rangée ROUGE/NOIR/VERT/BLANC combinables avec la valeur du secteur, ainsi qu'avec DOUBLE/TRIPLE pour les couleurs",
    ],
    victory: "être le premier à parcourir tous les secteurs dans l’ordre, franchir les haies configurées et valider le Bull final",
    variants: ["horaire", "anti-horaire", "petit simple", "haies ON/OFF", "Bull", "DBull final"],
  },
  ptit_hun: {
    options: [
      "1 à 12 participants, avec bots IA possibles",
      "3 / 5 / 7 / 10 / 15 / 20 / 30 volées",
      "score de départ 10 / 20 / 30 / 50 / 100",
      "petit simple = valeur du secteur",
      "gros simple configurable ×5 / ×10 / ×15 / ×20",
      "Double configurable : valeur normale du Double puis pénalité × facteur (ex. D20 = 40 ×2 = 80)",
      "Triple configurable : valeur normale du Triple puis pénalité × facteur (ex. T5 = 15 ×3 = 45)",
      "Bull25 configurable : 25 × facteur",
      "MISS configurable en multiplicateur ou pénalité fixe",
      "DBULL activable et division configurable",
      "Zéro Absolu activable avec seuil DBULL configurable",
      "Triple Nul activable : 3 mêmes petits simples = volée à 0",
      "Bouclier du Hun activable : seuil de volées propres et puissance configurables",
      "Jackpot activable : uniquement Doubles / Triples / aléatoire D-T",
      "1 ou 2 zones Jackpot, renouvelées à chaque volée ou chaque tour",
      "une zone Jackpot touchée = volée entière à 0",
      "saisie keypad ou cible interactive ; le keypad BSS propose GROS/PETIT et une rangée ROUGE/NOIR/VERT/BLANC combinables avec la valeur du secteur, ainsi qu'avec DOUBLE/TRIPLE pour les couleurs",
    ],
    victory: "terminer le nombre de volées configuré avec le score le plus bas",
    variants: ["anti-score classique", "Jackpot Doubles", "Jackpot Triples", "Jackpot aléatoire D/T", "Triple Nul", "Bouclier", "Zéro Absolu"],
    notes: ["Le petit simple du 1 est la zone naturellement la plus rentable. La mascotte reste le P’tit Hun, mais le nom officiel du mode est P’TIT 1."],
  },
  crados: {
    options: [
      "mode Joueurs ou Équipes, jusqu'à 10 participants au total",
      "profils locaux, bots CPU et familles de bots CRADOS",
      "ordre de jeu fixe ou aléatoire",
      "jauge de crasse maximale : 10, 15 ou 20",
      "2, 3 ou 4 couches nécessaires pour salir et posséder un secteur",
      "Douche / nettoyage activé ou désactivé",
      "action sur secteur adverse : Blocage ou Vol",
      "format de match en nombre de manches à gagner",
      "méthode de saisie, notamment keypad ou cible lorsqu'elle est proposée",
    ],
    victory: "être le dernier joueur ou la dernière équipe non éliminé dans une manche ; le camp qui atteint le nombre de manches configuré gagne le match",
    variants: ["Joueurs", "Équipes", "Blocage", "Vol", "2 / 3 / 4 couches", "jauge 10 / 15 / 20", "Douche ON / OFF"],
    notes: ["En équipes, la crasse, les secteurs et les manches sont partagés par l'équipe, tandis que ses membres alternent leurs volées."],
  },
  x01: {
    options: [
      "participants en joueurs ou équipes, avec bots IA si souhaité",
      "score de départ 301, 501, 701 ou 901",
      "mode d’entrée Simple, Double ou Master",
      "mode de sortie Simple, Double ou Master",
      "format du match en legs et, lorsqu’il est disponible, en sets",
      "ordre de départ et options audio / voix",
      "comptage classique ou comptage externe lorsqu’un appareil compatible est configuré",
    ],
    victory: "atteindre exactement zéro en respectant le mode de sortie choisi ; une finition invalide provoque un bust et annule la volée concernée",
    variants: ["301", "501", "701", "901", "Simple In", "Double In", "Master In", "Simple Out", "Double Out", "Master Out"],
  },
  cricket: {
    options: [
      "sélection des joueurs",
      "mode de jeu Cricket",
      "mode de score avec points ou sans points selon la variante",
      "ordre de départ",
    ],
    victory: "fermer les cibles du Cricket selon les règles du mode et respecter la condition de score choisie",
    variants: ["Cricket standard", "Cricket sans points", "Enculette / Vache", "Cut-Throat selon le mode sélectionné"],
  },
  killer: {
    options: [
      "sélection des joueurs et des bots IA",
      "attribution des numéros : manuel, aléatoire ou 1er lancer",
      "1 à 6 vies de départ en Killer classique",
      "activation Killer : toucher son numéro ou double sur son numéro",
      "dégâts : -1 par hit ou multiplicateur Simple / Double / Triple",
      "auto-pénalité et multiplicateur d’auto-pénalité",
      "vol de vies (Life Steal)",
      "Blind Killer",
      "BULL dégâts à tous, BULL soins +1/+2/+3 et Rotation BULL",
      "DBULL dégâts à tous, bouclier 1 à 5 tours, désarmement et Rotation DBULL",
      "bonus bouclier au choix du numéro quand l’attribution se fait au 1er lancer",
      "MISS = auto-hit",
      "résurrection OFF / 1 Joueur (1×) / All (1×) / All illimité avec 1 à 6 vies rendues",
    ],
    victory: "être le dernier joueur encore en vie après avoir utilisé son statut Killer pour retirer les vies adverses",
    variants: ["Killer classique", "Killer Progressif", "Life Steal", "BULL dégâts", "BULL soins", "Rotation BULL", "DBULL bouclier", "DBULL désarmement", "Rotation DBULL", "Résurrections"],
    notes: ["Certaines variantes sont incompatibles et sont automatiquement grisées selon les choix actifs."],
  },
  shanghai: {
    options: [
      "participants",
      "nombre de tours",
      "ordre des cibles chronologique ou aléatoire",
      "condition de victoire Shanghai immédiat ou classement aux points",
    ],
    victory: "réaliser la condition Shanghai prévue ou terminer avec le meilleur total de points selon le réglage choisi",
    variants: ["Shanghai ou points", "points uniquement", "ordre chronologique", "ordre aléatoire"],
  },
  battle_royale: {
    options: [
      "au moins deux joueurs et bots IA possibles",
      "système d’élimination",
      "nombre de vies lorsque ce système est utilisé",
      "nombre de fléchettes par tour",
      "voix IA",
    ],
    victory: "survivre : le dernier joueur encore en jeu remporte la partie",
    variants: ["0 point = éliminé", "nombre de ratés = éliminé", "système de vies"],
  },
  warfare: {
    options: [
      "répartition des joueurs dans deux armées",
      "bots IA",
      "disposition des armées",
      "règle de touche Simple / Double ou Double uniquement selon la variante",
      "friendly fire lorsqu’il est activé",
      "variantes Bull",
    ],
    victory: "éliminer tous les soldats de l’armée adverse",
    variants: ["Single + Double", "Double only", "Top / Bottom", "friendly fire", "variantes Bull"],
  },
  five_lives: {
    options: ["joueurs et bots IA", "vies de départ", "ordre de départ", "mode de saisie"],
    victory: "être le dernier joueur encore en vie",
    variants: ["nombre de vies configurable", "keypad ou saisie selon les options proposées"],
  },
  golf: {
    options: ["participants / équipes selon le format proposé", "bots IA", "paramètres du parcours et de la partie affichés dans la configuration"],
    victory: "terminer le parcours avec le meilleur résultat selon le barème Golf du mode",
  },
  gros_6: {
    options: [
      "joueurs seuls ou mode équipes",
      "bots IA possibles",
      "vies individuelles ou réserve commune d'équipe",
      "cible de départ fixée sur Gros 6 ou cible aléatoire",
      "règle stricte avec gros simple, petit simple, double et triple distincts, ou règle par valeur",
      "activation Bull et Double Bull",
      "activation des zones spéciales hors cible et du contour extérieur",
      "politique de sélection libre ou PRO (doubles / triples et Bulls)",
      "bonus de sélection lorsque la cible est validée sur la 3e fléchette",
      "saisie keypad, score volée, cible interactive, presets ou voice selon les réglages",
    ],
    victory: "survivre plus longtemps que les autres : un joueur ou une équipe perd une vie à chaque fois qu'il ne valide pas la cible courante dans sa volée ; le dernier encore en vie gagne. Quand un joueur impose la nouvelle cible, il est sauté tant qu'un autre joueur n'a pas validé une autre cible.",
    variants: ["Gros 6 MSS", "Classique", "Facile", "PRO", "Sudden Death", "Endurance", "mode Équipes", "réserve commune"],
    notes: ["Les zones hors cible jouables incluent le contour extérieur ainsi que plusieurs zones fermées autour des numéros 4, 6, 8, 9, 10, 14, 16, 18, 19 et 20 lorsque l'option est activée."],
  },
  scram: {
    options: [
      "mode Joueurs ou Équipes",
      "répartition en deux camps",
      "mode de saisie keypad ou cible interactive",
    ],
    victory: "remporter le duel de camps selon les objectifs offensifs / défensifs du Scram",
    variants: ["Joueurs", "Équipes", "keypad", "cible interactive"],
  },
  halve_it: {
    options: [
      "joueurs ou équipes",
      "bots IA",
      "mode de départ : 0, score fixe ou volée d’ouverture selon les options",
      "séquence de cibles / contrats",
    ],
    victory: "après la dernière cible, le joueur ou l’équipe avec le total le plus élevé gagne",
    variants: ["score de départ configurable", "équipes"],
  },
  bobs_27: {
    options: ["participants / équipes", "bots IA", "score de départ", "parcours des doubles"],
    victory: "obtenir le meilleur résultat sur l’exercice des doubles en partant de 27 points selon les règles Bob’s 27",
    variants: ["solo / multi", "équipes"],
  },
  bowling: {
    options: ["participants", "bots IA", "paramètres proposés pour les 10 frames"],
    victory: "obtenir le meilleur score après 10 frames ; 300 est le score parfait",
  },
  knockout: {
    options: ["participants", "bots IA", "paramètres d’élimination et de score visibles dans la configuration"],
    victory: "rester en jeu jusqu’à la fin de la mécanique d’élimination du mode",
  },
  shooter: {
    options: ["participants", "bots IA", "paramètres de cible / précision proposés par le mode"],
    victory: "obtenir le meilleur résultat selon les objectifs de tir du mode Shooter",
  },
  mario_kart: {
    options: ["participants", "bots IA", "paramètres de course et d’avancement proposés sur l’écran Darts Racer"],
    victory: "être le premier à terminer la course / atteindre l’objectif du Darts Racer",
    variants: ["Darts Racer"],
  },
  baseball: {
    options: ["participants", "bots IA", "paramètres de manches / attaque-défense disponibles dans la configuration"],
    victory: "terminer la partie avec le meilleur score après les manches prévues",
  },
  attrape_moi: {
    options: ["participants / rôles Chasseur et Fuyard", "bots IA", "format de confrontation et rounds disponibles"],
    victory: "le Chasseur doit rattraper le Fuyard ; le Fuyard doit conserver son avance jusqu’à la fin",
    variants: ["Chasseur", "Fuyard", "formats en plusieurs manches selon la configuration"],
  },
  president: {
    options: ["participants", "bots IA", "paramètres de hiérarchie / manches proposés dans la configuration"],
    victory: "respecter l’objectif du mode Président et terminer en tête selon son classement spécifique",
  },
  football: {
    options: ["participants", "variante de football", "paramètres du match proposés dans la configuration"],
    victory: "marquer selon la règle de la variante et finir avec le meilleur score",
    variants: ["Classic : Bull pour prendre la possession puis Double pour marquer", "autres variantes affichées dans la configuration"],
  },
  rugby: {
    options: ["participants", "bots IA lorsqu’ils sont proposés", "paramètres de match et de score disponibles dans la configuration"],
    victory: "terminer avec le meilleur score selon le barème Rugby du mode",
  },
  capital: {
    options: ["participants", "bots IA", "objectifs / tours proposés dans la configuration"],
    victory: "obtenir le meilleur total en respectant les contrats successifs du mode Capital",
  },
  loterie: {
    options: [
      "joueurs ou équipes",
      "bots IA",
      "mode Loterie ou Express",
      "volée stricte de 3 fléchettes ou volée libre lorsqu’elle est proposée",
      "cible / nombre d’essais en Express",
    ],
    victory: "le premier joueur ou la première équipe qui complète entièrement un de ses cartons gagne immédiatement",
    variants: ["Loterie", "Express", "1 essai", "jusqu’à 3 essais"],
  },
  departements: {
    options: [
      "participants / camps",
      "bots IA",
      "mode Conquête ou Forteresses",
      "sélection de cible libre ou par score",
      "durée",
      "condition de victoire",
      "option Bull / Double Bull pour rejouer lorsqu’elle est activée",
    ],
    victory: "remplir la condition de contrôle territorial choisie ; certaines variantes classent aussi les camps par valeur totale des territoires possédés",
    variants: ["Conquête", "Forteresses", "cible libre", "volée directe"],
  },
  darts_firefighter: {
    options: [
      "mission préconfigurée ou personnalisée",
      "joueurs et bots IA",
      "intensité initiale des foyers",
      "zones en alerte au départ",
      "protections initiales",
      "durée maximale en rounds",
      "rythme d’évolution du moteur incendie",
      "nouveaux départs programmés",
      "vent dynamique",
      "réglages de résistance / destruction et puissance d’eau",
    ],
    victory: "réussir l’objectif de mission avant que la condition d’échec ou la limite de rounds soit atteinte",
    variants: ["Express", "Wildfire", "Protection civile", "Inferno", "Custom"],
  },
  darts_poker: {
    options: [
      "joueurs et bots IA",
      "niveau des bots",
      "nombre de manches",
      "nombre de fléchettes par main",
      "visibilité des mains adverses",
      "effets spéciaux Doubles / Triples",
      "Double Bull = Joker",
      "contrat bonus par manche",
      "mode de saisie keypad ou cible interactive",
    ],
    victory: "la meilleure main gagne la manche ; le classement final se joue au total de points puis aux victoires",
    variants: ["contrats ON / OFF", "mains adverses visibles ou masquées", "clavier", "cible interactive"],
  },
  cargo: {
    options: [
      "mission",
      "joueurs et bots IA",
      "niveau des bots",
      "mode équipes / convoi",
      "variante",
      "nombre de tours",
      "nombre de contrats visibles",
      "conservation partielle entre les tours",
      "charge cible",
      "règles Bull / Joker",
    ],
    victory: "compléter les contrats et atteindre l’objectif logistique prévu par la mission avant les adversaires",
    variants: ["charge libre", "capacité exacte", "fragile", "urgence", "convoi", "long trajet", "livraison / bonus selon la variante"],
  },
  ocean_control: {
    options: ["participants / flottes", "ordre de mission", "nombre de manches", "paramètres tactiques proposés"],
    victory: "détruire tous les navires adverses ; la première flotte à remporter le nombre de manches choisi gagne",
    variants: ["Simple = une zone", "Double = deux zones adjacentes", "Triple = ligne de trois zones"],
  },
  prisoner: {
    options: [
      "joueurs ou équipes",
      "bots IA et difficulté",
      "parcours",
      "nombre de fléchettes de départ",
      "pénalité MISS",
      "mode de saisie keypad ou cible",
    ],
    victory: "être le premier à terminer le parcours du cadran ; en équipes, une équipe gagne lorsqu’un de ses membres termine ou que les autres équipes sont éliminées",
    variants: ["Joueurs", "Équipes", "MISS avec ou sans pénalité", "keypad", "cible"],
  },
  tic_tac_toe: {
    options: ["participants", "paramètres de grille / validation proposés par le mode"],
    victory: "réaliser la condition gagnante du morpion avant l’adversaire",
  },
  bastard: {
    options: ["participants", "bots IA", "variante et paramètres spéciaux affichés dans la configuration"],
    victory: "remporter la partie selon les objectifs et pénalités du mode Batard",
  },
  count_up: {
    options: ["participants", "nombre de tours / limite définie dans la configuration"],
    victory: "obtenir le meilleur total à la fin du nombre de tours prévu",
  },
  super_bull: {
    options: ["participants", "paramètres de Bull / Double Bull et objectifs proposés"],
    victory: "obtenir le meilleur résultat en visant les Bulls selon le barème du mode",
  },
  jdc: {
    options: ["DUEL 2 joueurs", "MULTI 3–4 joueurs", "TEAMS 2 contre 2", "profils et BOTS IA", "19 volées fixes"],
    victory: "meilleur score après 19 volées par joueur ; en équipes, cumul des deux scores individuels",
  },
  happy_mille: {
    options: ["participants", "objectif et paramètres de score affichés dans la configuration"],
    victory: "atteindre l’objectif du mode Happy Mille avant les adversaires",
  },
  v170: {
    options: ["participants", "paramètres de tentative / rounds proposés"],
    victory: "réussir ou optimiser la finition 170 selon le format du mode",
  },
};

function fallbackDetailFromRegistry(modeId: string): AwenaModeConfigDetail | null {
  const game = dartsGameRegistry.find((item) => item.id === modeId);
  if (!game) return null;

  const participants = game.maxPlayers === 1 ? "mode solo" : `jusqu'à ${game.maxPlayers} joueurs`;
  const options = [
    participants,
    game.supportsTeams ? "équipes prises en charge" : "pas d'équipes dans le registre actuel",
    game.supportsBots ? "BOTS IA pris en charge" : "pas de BOTS IA dans le registre actuel",
    `catégorie ${game.category}`,
  ];

  const variants = Array.from(new Set([
    game.variantId,
    game.presetVariantId,
    game.baseGame ? `famille ${game.baseGame}` : undefined,
  ].filter(Boolean) as string[]));

  const sentences = String(game.infoBody || "")
    .split(/(?<=[.!?])\s+/)
    .map((item) => item.trim())
    .filter(Boolean);
  const victory = sentences.find((sentence) => /gagne|victoire|vainqueur|dernier survivant|premier a|premier à|meilleur total/i.test(sentence))
    || game.infoBody
    || `respecter l'objectif du mode ${game.label}`;

  const notes: string[] = [];
  if (game.tab === "mode_not_ready") {
    notes.push("État actuel : concept présent dans le registre mais sans écran de configuration / Play dédié ; la source le marque encore à implémenter.");
  } else if (/a implementer|à implementer/i.test(game.infoBody)) {
    notes.push("État actuel : une entrée / configuration existe, mais le registre indique encore À implémenter pour une partie de la mécanique.");
  } else if (/sera consolidee|sera consolidée|a venir|à venir/i.test(game.infoBody)) {
    notes.push("État actuel : le registre signale encore une mécanique à consolider / compléter.");
  }

  return { options, victory, variants: variants.length ? variants : undefined, notes: notes.length ? notes : undefined };
}

export function getAwenaModeConfigDetail(modeId?: string | null): AwenaModeConfigDetail | null {
  if (!modeId) return null;
  const id = String(modeId);
  const recent = RECENT_RULES[id];
  if (recent) return { options: recent.options, variants: recent.variants, victory: recent.sections[recent.sections.length - 1][1] };
  return DETAILS[id] || fallbackDetailFromRegistry(id);
}

export function formatAwenaConfiguration(modeLabel: string, base: string, detail: AwenaModeConfigDetail | null) {
  if (!detail) return base;
  const options = detail.options.length ? `Options principales : ${detail.options.join(" ; ")}.` : "";
  const variants = detail.variants?.length ? ` Variantes / choix : ${detail.variants.join(" ; ")}.` : "";
  const notes = detail.notes?.length ? ` ${detail.notes.join(" ")}` : "";
  return `${base} ${options} Condition de victoire : ${detail.victory}.${variants}${notes}`.replace(/\s+/g, " ").trim();
}
