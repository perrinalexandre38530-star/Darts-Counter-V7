import { answerCoachP19 } from "./AwenaCoachP19";
import { answerTrainingCoach } from "./AwenaCoachP18";
import type { PerformancePlan } from "../lib/x01PerformanceCoach";
import { answerCoachP16 } from "./AwenaCoachP16";
import { answerCoach } from "./AwenaCoachP15";
import { answerActiveDarts } from "./AwenaActiveDartsP14";
import { answerAwenaLiveStats } from "./AwenaLiveStatsP5P6";
import { answerAwenaTrainingP4 } from "./AwenaTrainingP4";
import { RECENT_RULES } from "./AwenaRecentVariantsP2B";
import { verifiedRuleSummary } from "./AwenaVerifiedRulesP2";
import { getAdaptiveCheckoutSuggestionV3, type X01OutModeV3 } from "../lib/x01v3/x01CheckoutV3";
import { actionsForAwenaMode, allAwenaModes, awenaModesByCategory, findAwenaMode, findAwenaModeById } from "./AwenaKnowledge";
import { actionForNavigation, actionForSport, actionForSportMode, findAwenaNavigationTopic, findAwenaSport, findAwenaSportMode } from "./AwenaAppKnowledge";
import type { AwenaReply, AwenaRuntimeContext } from "./awena.types";
import { answerAwenaChallengeQuestion } from "./AwenaChallengeKnowledge";
import { detailedConfigurationText, detailedRulesText } from "./AwenaDetailedKnowledge";
import { answerAwenaGeneralQuestion } from "./AwenaGeneralKnowledge";
import { answerAwenaEncyclopedia } from "./AwenaEncyclopedia";
import { answerAwenaScreenQuestion } from "./AwenaScreenKnowledge";
import { answerAwenaAppAtlas } from "./AwenaAppAtlas";
import { answerAwenaLiveScreenQuestion } from "./AwenaLiveScreen";
import { answerAwenaRegisteredHelp } from "./AwenaHelpRegistry";
import { answerAwenaSportsKnowledge } from "./AwenaSportsKnowledge";
import { answerAwenaDeepKnowledge } from "./AwenaDeepKnowledge";
import { answerAwenaRouteAtlas } from "./AwenaRouteAtlas";
import { answerAwenaAdvancedEncyclopedia } from "./AwenaAdvancedEncyclopedia";
import { answerAwenaMasterEncyclopedia } from "./AwenaMasterEncyclopedia";
import { answerAwenaSourceAtlas } from "./AwenaSourceAtlas";
import { answerAwenaExpertReference } from "./AwenaExpertReference";
import { answerAwenaOmniKnowledge } from "./AwenaOmniKnowledge";
import { answerAwenaUltraLexicon } from "./AwenaUltraLexicon";
import { answerAwenaProceduralAcademy } from "./AwenaProceduralAcademy";
import { answerAwenaUserGuideV92, awenaUserGuideV92Count, awenaUserGuideV92StepCount } from "./AwenaUserGuideV92";
import { answerAwenaUniversalGuide } from "./AwenaUniversalGuide";
import { answerAwenaKnowledgeTool } from "./AwenaKnowledgeTools";
import { PTIT1_RULES_MARKDOWN_BY_LANG, ptit1RulesMarkdown } from "../games/ptit1/ptit1LocalizedRules";
import ptit1ExampleVisual from "../assets/ptit1/ptit1_config_classique.webp";
import ptit1RulesRecapPortrait from "../assets/ptit1/ptit1_rules_recap_vertical.webp";
import ptit1RulesRecapLandscape from "../assets/ptit1/ptit1_rules_recap_horizontal.webp";
import ptit1RulesRecapPortraitEn from "../assets/ptit1/ptit1_rules_recap_vertical_en.webp";
import ptit1RulesRecapLandscapeEn from "../assets/ptit1/ptit1_rules_recap_horizontal_en.webp";
import smallSingleZoneVisual from "../assets/rules/darts-single-zones/zone_petit_simple.webp";
import bigSingleZoneVisual from "../assets/rules/darts-single-zones/zone_gros_simple.webp";
import smallSingleZoneVisualEn from "../assets/rules/darts-single-zones/zone_petit_simple_en.webp";
import bigSingleZoneVisualEn from "../assets/rules/darts-single-zones/zone_gros_simple_en.webp";

function normalize(text: string) {
  return String(text || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function x01OutMode(context: AwenaRuntimeContext): X01OutModeV3 {
  const raw = String(context.outMode || context.extra?.outMode || "double").toLowerCase();
  if (raw === "simple" || raw === "single") return "simple";
  if (raw === "master") return "master";
  return "double";
}

function formatDart(segment: number, multiplier: number) {
  if (segment === 25 && multiplier === 2) return "DBULL";
  if (segment === 25) return "BULL";
  if (multiplier === 3) return `T${segment}`;
  if (multiplier === 2) return `D${segment}`;
  return `S${segment}`;
}

function buildCheckoutReply(context: AwenaRuntimeContext): string | null {
  const remaining = Number(context.remaining);
  if (!Number.isFinite(remaining) || remaining <= 0) return null;
  const dartsLeftRaw = Number(context.dartsLeft ?? context.extra?.dartsLeft ?? 3);
  const dartsLeft = Math.max(1, Math.min(3, Number.isFinite(dartsLeftRaw) ? dartsLeftRaw : 3));
  const outMode = x01OutMode(context);
  const suggestion = getAdaptiveCheckoutSuggestionV3({ score: remaining, dartsLeft, outMode });

  if (!suggestion) {
    if (remaining > 170) {
      return `Il te reste ${remaining}. Ce n'est pas un checkout direct en ${dartsLeft} fléchette${dartsLeft > 1 ? "s" : ""}. L'objectif est donc de scorer tout en préparant une sortie confortable pour la prochaine volée.`;
    }
    return `Il te reste ${remaining}. Je ne trouve pas de sortie valide avec ${dartsLeft} fléchette${dartsLeft > 1 ? "s" : ""} dans le mode de sortie actuel. Joue la sécurité pour laisser un double ou une finition simple au prochain passage.`;
  }

  const route = suggestion.darts.map((dart) => formatDart(dart.segment, dart.multiplier)).join(" → ");
  const player = context.playerName ? `${context.playerName}, ` : "";
  return `${player}il te reste ${remaining}. Avec ${dartsLeft} fléchette${dartsLeft > 1 ? "s" : ""}, tu peux tenter ${route}.`;
}


function ptit1AwenaVisualIsPortrait() {
  if (typeof window === "undefined") return false;
  try {
    return window.matchMedia?.("(orientation: portrait)")?.matches || window.innerHeight > window.innerWidth;
  } catch {
    return false;
  }
}

function awenaCurrentVisualLang() {
  if (typeof window === "undefined") return "en";
  try {
    const raw = window.localStorage.getItem("dc_lang_v1");
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        const stored = String(parsed?.lang || "").trim().toLowerCase().split("-")[0];
        if (stored) return stored;
      } catch {
        const stored = String(raw).trim().toLowerCase().split("-")[0];
        if (stored) return stored;
      }
    }
    return String(window.navigator?.language || "en").toLowerCase().split("-")[0] || "en";
  } catch { return "en"; }
}

function ptit1RulesResponsiveVisual() {
  const isFr = awenaCurrentVisualLang() === "fr";
  if (ptit1AwenaVisualIsPortrait()) return isFr ? ptit1RulesRecapPortrait : ptit1RulesRecapPortraitEn;
  return isFr ? ptit1RulesRecapLandscape : ptit1RulesRecapLandscapeEn;
}

function ptit1SingleZoneVisual(kind: "small" | "big") {
  const isFr = awenaCurrentVisualLang() === "fr";
  if (kind === "small") return isFr ? smallSingleZoneVisual : smallSingleZoneVisualEn;
  return isFr ? bigSingleZoneVisual : bigSingleZoneVisualEn;
}

function ptit1RulesResponsiveAspectRatio() {
  return ptit1AwenaVisualIsPortrait() ? "941 / 1672" : "1672 / 941";
}

function listDartsModesText() {
  const groups = awenaModesByCategory();
  const order = ["Classiques", "Variantes", "Défis", "Fun", "Training"];
  return order
    .filter((category) => groups[category]?.length)
    .map((category) => `${category} : ${groups[category].map((mode) => mode.label).join(", ")}`)
    .join(". ");
}

function routeLooksLikeMode(route: string | undefined, modeId: string) {
  const r = normalize(route || "").replace(/-/g, " ");
  const id = normalize(modeId).replace(/-/g, " ");
  return !!r && !!id && r.includes(id);
}

export function buildAwenaReply(question: string, context: AwenaRuntimeContext): AwenaReply {
  if (normalize(question) === "explique mon programme x01 pro") {
    const plan = context.extra?.x01PerformancePlan as PerformancePlan | undefined;
    if (plan && plan.sampleCount >= 5 && plan.program?.exerciseIds?.length) return {text: `Sur ${plan.sampleCount} matchs exacts compatibles : ${plan.evidence}. ${plan.reason} ${plan.goal} Lance le programme proposé dans le Centre d’entraînement. Les seuils sont des objectifs de travail, pas des normes professionnelles. Compare ensuite des matchs de même format.`, knowledgeTopic:"x01:performance-coach"};
    return {text:"Ouvre ANALYSE PRO X01 > CONSEILS et utilise DEMANDER À AWENA après chargement des matchs compatibles."};
  }
  const coach = answerTrainingCoach(question, context) ?? answerCoachP19(question, context) ?? answerCoachP16(question, context) ?? answerCoach(question, context);
  if (coach) return coach;
  const q = normalize(question);
  const rememberedModeId = String(context.extra?.awenaRememberedMode || "");
  const remembered = context.mode || rememberedModeId || context.route;
  const mode = findAwenaMode(question, remembered);
  const sportMode = findAwenaSportMode(question, context.sport);
  const sport = findAwenaSport(question, context.sport);
  const navTopic = findAwenaNavigationTopic(question);
  const rememberedMode = findAwenaModeById(context.mode || rememberedModeId);
  const activeMode = mode || rememberedMode;
  const previousTopic = String(context.extra?.awenaKnowledgeTopic || "");
  const followup = /^(oui|oui merci|plus de details|details|detaille|explique davantage|vas y|je veux plus de details)$/.test(q);
  const activeDarts = answerActiveDarts(question, context, id => { const entry = findAwenaModeById(id); return entry ? detailedRulesText(entry) : undefined; });
  if (activeDarts) return activeDarts;
  const contextualSportsReply = answerAwenaSportsKnowledge(question, context, true);
  if (contextualSportsReply && !context.extra?.awenaModeTopic) return contextualSportsReply;
  const liveStatsGuide = answerAwenaLiveStats(question, context);
  if (liveStatsGuide) return liveStatsGuide;
  const detailId = question.match(/^MSS-REGLES-DETAIL:([a-z0-9_-]+)$/i)?.[1] || (followup ? previousTopic.match(/^mode:([^:]+):rules-summary$/)?.[1] : undefined);
  const detailedMode = detailId ? findAwenaModeById(detailId) : null;
  if (detailedMode) return { text: detailedRulesText(detailedMode), modeId: detailedMode.id, knowledgeTopic: `mode:${detailedMode.id}:rules`, actions: actionsForAwenaMode(detailedMode, context.route) };
  const rulesReply = (selected: NonNullable<typeof activeMode>): AwenaReply => {
    const full = /detail|complet|exhaustif/.test(q);
    const sentences = selected.summary.match(/[^.!?]+(?:[.!?]+|$)/g) || [selected.summary];
    const summary = verifiedRuleSummary(selected.id) || sentences.slice(0, 3).join("").trim();
    return { text: full ? detailedRulesText(selected) : `## ${selected.label} — BUT DU JEU\n${summary}\n\nVeux-tu connaître les règles en détail ?`, modeId: selected.id,
      knowledgeTopic: `mode:${selected.id}:${full ? "rules" : "rules-summary"}`,
      actions: [...(!full ? [{ id: `details-${selected.id}`, label: "Oui, toutes les règles", kind: "ask" as const, prompt: `MSS-REGLES-DETAIL:${selected.id}` }] : []), ...actionsForAwenaMode(selected, context.route)] };
  };

  if (!q) return { text: "Je suis là. Pose-moi une question sur l'application, un sport, un mode, sa configuration, ses règles ou ta partie.", modeId: mode?.id || context.mode || null };

  if (/qui es tu|qui est awena|ton role|que peux tu faire|a quoi sers tu/.test(q)) {
    return {
      text: `## QUI JE SUIS
Je suis **Awéna**, le guide IA intégré à MULTISPORTS SCORING.

## MON RÔLE
Je suis là pour t'expliquer **comment utiliser l'application**, du geste le plus simple jusqu'aux opérations les plus complexes.

Je peux notamment :
- t'indiquer **où aller et quoi appuyer** ;
- t'expliquer un écran, une option, un sport ou un mode ;
- te guider **étape par étape** pour X01, Cast, Viewer, caméra, sauvegardes, synchronisation, compétitions, profils, Stats, Online et Réglages ;
- te dire **ce que tu dois voir à l'écran** pour vérifier qu'une étape a réussi ;
- t'aider quand une fonction ne marche pas, en commençant par les vérifications les plus simples et les plus sûres ;
- répondre aux questions de règles, stratégie et statistiques des sports de l'application.

Ma couche Guide Utilisateur V9.2 ajoute **${awenaUserGuideV92Count()} sujets pratiques** et **${awenaUserGuideV92StepCount()} étapes utilisateur** dédiées au fonctionnement réel de l'application.

> Je ne suis pas un manuel de programmation : je t'explique l'application du point de vue de la personne qui l'utilise.`,
      modeId: mode?.id || context.mode || null,
    };
  }

  // Les relances du Training doivent conserver leur sujet même si un mode est mémorisé.
  if (/^MSS-TRAINING-DETAIL:/i.test(question) || (followup && previousTopic.startsWith("training:"))) {
    const trainingReply = answerAwenaTrainingP4(question, context);
    if (trainingReply) return trainingReply;
  }

  // Une question sur un défi CHALLENGE précis passe par le guide partagé avec l'UI.
  // Prioritaire sur la correspondance générique des autres modes Awena.
  const challengeReply=answerAwenaChallengeQuestion(followup && previousTopic === "challenge:dont-break-the-chain:rules-summary" ? "NE BRISE PAS LA CHAÎNE ! — règles détaillées" : followup && previousTopic === "challenge:fish-the-fish:rules-summary" ? "FISH THE FISH — règles détaillées" : question);
  if(challengeReply)return challengeReply;

  // V9.3 MODE PRECISION : les trois actions RÈGLES / CONFIGURATION / RECORDS
  // d'un mode sont des intentions strictes. Elles ne doivent jamais être
  // détournées par une encyclopédie générale, l'aide d'écran ou un tutoriel.
  const forcedModeTopic = String(context.extra?.awenaModeTopic || "").toLowerCase();
  const explicitRulesIntent = /\b(regle|regles|règle|règles|but du jeu|objectif du jeu|principe du jeu)\b/.test(q);
  const explicitConfigIntent = /\b(configuration|configurer|parametres?|paramètres?|options? de configuration|reglages? du mode|réglages? du mode)\b/.test(q);

  // Un clic sur un bouton de mode est prioritaire sur tous les mots de la phrase.
  if (activeMode && forcedModeTopic === "rules") {
    return rulesReply(activeMode);
  }
  if (activeMode && forcedModeTopic === "config") {
    return {
      text: detailedConfigurationText(activeMode),
      modeId: activeMode.id,
      actions: actionsForAwenaMode(activeMode, context.route),
      knowledgeTopic: `mode:${activeMode.id}:config`,
    };
  }

  if (!forcedModeTopic && !context.inGame) {
    const trainingReply = answerAwenaTrainingP4(question, context);
    if (trainingReply) return trainingReply;
  }

  // En langage libre, « configuration » est plus spécifique que « règles » :
  // « options/règles de configuration X01 » doit donc rester dans CONFIGURATION.
  if (activeMode && explicitConfigIntent) {
    return {
      text: detailedConfigurationText(activeMode),
      modeId: activeMode.id,
      actions: actionsForAwenaMode(activeMode, context.route),
      knowledgeTopic: `mode:${activeMode.id}:config`,
    };
  }
  if (activeMode && explicitRulesIntent) {
    return rulesReply(activeMode);
  }
  if (activeMode && RECENT_RULES[activeMode.id] && /\b(variante|variantes|comment fonctionne|explique|c est quoi|difference|quel bonus)\b/.test(q)) {
    const recent = RECENT_RULES[activeMode.id];
    const specific = recent.sections.filter(([title]) => title.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/[^a-z0-9]+/).some(word => word.length >= 5 && !["mariachi", "joueurs", "partie"].includes(word) && (` ${q} `).includes(` ${word} `)));
    return {text: (specific.length ? specific : recent.sections).map(([title, body]) => `## ${title}\n${body}`).join("\n\n"), modeId: activeMode.id, knowledgeTopic: `mode:${activeMode.id}:rules`, actions: actionsForAwenaMode(activeMode, context.route)};
  }

  // Compréhension de l'écran courant : « que puis-je faire ici ? »,
  // « à quoi sert cette page ? », « et maintenant ? ». Cette couche doit
  // rester prioritaire car elle dépend du contexte réel de navigation.
  const screenReply = answerAwenaScreenQuestion(question, context);
  if (screenReply) return screenReply;

  // Lecture des contrôles réellement visibles : Awena peut répondre à
  // « quelles options vois-tu ici ? » même si cet écran n'a pas encore une fiche
  // dédiée dans son catalogue statique.
  const liveScreenReply = answerAwenaLiveScreenQuestion(question, context);
  if (liveScreenReply) return liveScreenReply;

  // Navigation globale : si l'utilisateur demande où se trouve une fonction,
  // cherche dans l'Atlas complet avant de basculer vers une réponse générique.
  // Cela permet à Awena de guider depuis n'importe quelle page de l'application.
  const navigationIntent = /ou est|ou sont|ou se trouve|ou trouver|dans quel menu|comment acceder|comment accéder|comment ouvrir|comment aller|je cherche|trouve moi|emmene moi|amene moi|ouvre moi|ouvre le|ouvre la/.test(q);
  if (navigationIntent) {
    const routeAtlasReply = answerAwenaRouteAtlas(question);
    if (routeAtlasReply) return routeAtlasReply;
  }

  // V8.7 Procedural Academy : tutoriels contextuels des fonctions complexes
  // (Cast, Viewer, sauvegarde/restauration, Sync, NAS/R2, caméra, bridge,
  // périphériques externes, compétitions, profils, réglages, Online, etc.).
  // Cette couche garde le sujet en mémoire pour les relances courtes :
  // « étape 3 », « et ensuite ? », « ça ne marche pas », « prérequis ? ».
  const proceduralReply = answerAwenaProceduralAcademy(
    question,
    context,
    String(context.extra?.awenaKnowledgeTopic || ""),
  );
  if (proceduralReply) return proceduralReply;

  // V9.2 Guide Utilisateur : priorité aux explications du fonctionnement réel
  // de l'application, formulées depuis le point de vue de l'utilisateur.
  const userGuideV92Reply = answerAwenaUserGuideV92(
    question,
    context,
    String(context.extra?.awenaKnowledgeTopic || ""),
  );
  if (userGuideV92Reply) return userGuideV92Reply;

  // V8.8 Guide IA Pro : seconde couche procédurale universelle. Quand aucun
  // tutoriel spécialisé V8.7 ne correspond, elle construit un guide contextualisé
  // à partir de la famille de route et des libellés réellement extraits du code.
  const universalGuideReply = answerAwenaUniversalGuide(
    question,
    context,
    String(context.extra?.awenaKnowledgeTopic || ""),
  );
  if (universalGuideReply) return universalGuideReply;

  // Questions générales et vocabulaire de l'application.
  // Cette couche passe AVANT la configuration du mode actif pour éviter par
  // exemple que « Qu'est-ce qu'un bot ? » soit interprété comme
  // « Est-ce que X01 accepte les bots ? ».
  const rememberedKnowledgeTopic = String(context.extra?.awenaKnowledgeTopic || "");
  const generalReply = answerAwenaGeneralQuestion(question, rememberedKnowledgeTopic);
  if (generalReply) return generalReply;

  // Atlas de toute l'application : compte, sécurité, stockage, sauvegardes,
  // synchronisation, publicité, profils, Online, compétitions, Cast, caméra,
  // maintenance et autres fonctions transversales.
  const atlasReply = answerAwenaAppAtlas(question, rememberedKnowledgeTopic);
  if (atlasReply) return atlasReply;

  // V8.5 : outils déterministes. Ils calculent localement les questions qui
  // ne doivent pas dépendre d'une fiche statique : score d'une volée, AVG3,
  // taux de victoire, Best Of, ratios et probabilités simples aux dés.
  const toolReply = answerAwenaKnowledgeTool(question, context);
  if (toolReply) return toolReply;

  // V8.4 : références expertes. Cette couche répond aux questions précises
  // de culture sportive, technique, stratégie, vocabulaire et statistiques.
  // Elle sépare volontairement les règles officielles de référence des presets
  // réellement configurés dans MULTISPORTS SCORING.
  const expertReply = answerAwenaExpertReference(question, context, rememberedKnowledgeTopic);
  if (expertReply) return expertReply;

  // Awéna est un guide d'utilisation, pas un assistant de développement.
  // Les termes internes ne sont pas expliqués pour eux-mêmes ; on ramène la
  // discussion vers le symptôme ou la fonction visible par l'utilisateur.
  const developerOnlyQuestion = /\b(react|typescript|javascript|useeffect|hook|gradle|r8|proguard|capacitor|webview|indexeddb|localstorage|service worker|cors|tls|dns|stack trace|logcat|source code|code source|architecture logicielle)\b/.test(q);
  if (developerOnlyQuestion) {
    return {
      text: `Je suis conçue pour t'aider à **utiliser MULTISPORTS SCORING**, pas pour expliquer son code interne.\n\nDécris-moi plutôt ce que tu veux faire ou ce que tu vois à l'écran — par exemple **« mes profils sont lents »**, **« Viewer ne se met plus à jour »**, **« comment sauvegarder mes données ? »** ou **« la caméra ne détecte pas la cible »** — et je te guiderai étape par étape.`,
      modeId: context.mode || null,
    };
  }

  // V8.6 Ultra Lexicon : vocabulaire sportif, technique, statistiques, architecture
  // et nouvelles notions de commande vocale. Les termes très précis passent
  // avant la couche Omni générale, sans masquer les règles X01 plus prioritaires.
  const ultraReply = answerAwenaUltraLexicon(question, context, rememberedKnowledgeTopic);
  if (ultraReply) return ultraReply;

  // V8.5 Omni Knowledge : 320 fiches supplémentaires à correspondance stricte.
  // Cette couche complète V8.4 sans remplacer les règles spécifiques aux modes.
  const omniReply = answerAwenaOmniKnowledge(question, context, rememberedKnowledgeTopic);
  if (omniReply) return omniReply;

  // Encyclopédie maître. Elle croise le registre Fléchettes V74
  // (63 entrées actuellement déclarées READY, y compris les concepts encore
  // marqués à implémenter) avec des dossiers précis Pétanque, Ping-Pong,
  // Mölkky, Dés, FOOT et Baby-foot.
  const masterReply = answerAwenaMasterEncyclopedia(question, context);
  if (masterReply) return masterReply;

  // Les autres sports ont leur propre corpus détaillé. Cette couche connaît
  // les modes, formats et options réellement déclarés dans leurs menus/configs.
  const sportsReply = answerAwenaSportsKnowledge(question, context);
  if (sportsReply) return sportsReply;

  // Encyclopédie locale à correspondance pondérée. Elle couvre les paraphrases
  // et formulations moins prévisibles sans envoyer la question vers un service
  // externe. Le sujet retenu est mémorisé pour les relances courtes.
  const encyclopediaReply = answerAwenaEncyclopedia(question, rememberedKnowledgeTopic);
  if (encyclopediaReply) return encyclopediaReply;

  // Encyclopédie avancée : statistiques, Historique, définitions précises X01,
  // centres Stats multisports et méthode de calcul des records.
  const advancedReply = answerAwenaAdvancedEncyclopedia(question, context, rememberedKnowledgeTopic);
  if (advancedReply) return advancedReply;

  // Couche approfondie : stockage, profils, social, caméra, scoring,
  // trainings, autres sports, dépannage et fonctions transversales.
  const deepReply = answerAwenaDeepKnowledge(question, rememberedKnowledgeTopic);
  if (deepReply) return deepReply;

  // Atlas de source : dernier complément structuré avant les intentions de jeu.
  // Il utilise les libellés / aides réellement présents dans les composants de
  // la V74 pour répondre aux questions sur une option, un bouton ou un écran.
  const sourceReply = answerAwenaSourceAtlas(question, context);
  if (sourceReply) return sourceReply;

  if (/quels jeux|quels modes|liste des jeux|liste des modes|modes disponibles|jeux disponibles/.test(q)) {
    if (sport && sport.id !== "darts") {
      return { text: `${sport.description} Modes connus : ${sport.modes.map((item) => item.label).join(", ")}.`, actions: actionForSport(sport) };
    }
    return { text: `Pour les Fléchettes, je connais les modes actuellement déclarés disponibles dans le registre de l'application. ${listDartsModesText()}`, modeId: context.mode || null };
  }

  if (/ou suis je|quel mode|mode actuel|partie actuelle|quel ecran/.test(q)) {
    if (mode) return { text: `Tu es actuellement dans l'univers ${mode.label}${context.phase ? `, étape ${context.phase}` : ""}.`, modeId: mode.id, actions: actionsForAwenaMode(mode, context.route) };
    if (sport) return { text: `Tu es dans l'univers ${sport.label}${context.route ? `, écran ${context.route}` : ""}.`, actions: actionForSport(sport) };
    return { text: `Je vois l'écran actuel${context.route ? ` : ${context.route}` : ""}, mais aucun mode de jeu précis n'est actif.`, modeId: context.mode || null };
  }

  // "Comment jouer au X01 ?" est volontairement interprété comme une demande
  // pratique : chemin dans l'application + accès direct au mode. Une demande
  // explicite de "règles" reste traitée plus bas comme une explication de règles.
  const asksHowToStartMode =
    /comment (?:faire pour )?(?:jouer|demarrer|demarrer une partie|lancer une partie)(?: au| a| en| sur)?/.test(q) &&
    !/regle|regles|principe|objectif|but du jeu/.test(q);
  if (asksHowToStartMode) {
    if (sportMode) {
      return { text: `${sportMode.howToPlayInApp} Si tu veux, je peux ensuite t'expliquer les règles ou la configuration.`, actions: routeLooksLikeMode(context.route, sportMode.id) ? [] : actionForSportMode(sportMode) };
    }
    if (mode) {
      return {
        text: `## POUR JOUER À ${mode.label.toUpperCase()}\n${mode.howToPlayInApp}\n\n## RÈGLE RAPIDE\n${mode.summary}\n\n> Utilise le ticker ci-dessous pour ouvrir directement la configuration du mode.`,
        modeId: mode.id,
        actions: actionsForAwenaMode(mode, context.route),
      };
    }
  }

  const asksAppNavigation = /dans l application|dans l appli|dans appli|ou cliquer|ou aller|comment lancer|comment demarrer|comment ouvrir|comment faire pour y jouer|comment y jouer|ouvrir le mode|lancer le mode|trouver/.test(q);
  if (asksAppNavigation) {
    if (sportMode) return { text: sportMode.howToPlayInApp, actions: routeLooksLikeMode(context.route, sportMode.id) ? [] : actionForSportMode(sportMode) };
    if (mode) return { text: `## CHEMIN DANS L’APPLICATION\n${mode.howToPlayInApp}`, modeId: mode.id, actions: actionsForAwenaMode(mode, context.route) };
    if (sport) return { text: `${sport.description} Pour y accéder, ouvre Jeux puis ${sport.label}.`, actions: actionForSport(sport) };
    if (navTopic) return { text: `${navTopic.description} Tu peux l'ouvrir depuis la barre de navigation.`, actions: actionForNavigation(navTopic) };
    return { text: "Dis-moi le nom de l'écran, du sport ou du mode que tu cherches. Je connais notamment Accueil, Messages, Profils, Jeux, Compétitions, Online, Stats, Réglages et Écrans, ainsi que les menus des sports disponibles." };
  }

  if (/ouvre|lance|demarre|emmene moi|vas y/.test(q)) {
    if (sportMode) return { text: `D'accord. Je peux t'emmener vers ${sportMode.label}.`, actions: actionForSportMode(sportMode) };
    if (mode?.configRoute) return { text: `D'accord. Je peux t'emmener vers ${mode.label}.`, modeId: mode.id, actions: actionsForAwenaMode(mode, context.route) };
    if (navTopic) return { text: `D'accord. J'ouvre ${navTopic.label}.`, actions: actionForNavigation(navTopic) };
    if (sport) return { text: `D'accord. J'ouvre le menu ${sport.label}.`, actions: actionForSport(sport) };
  }

  // Configuration doit être prioritaire sur les mots génériques comme
  // "explique" ou "condition de victoire". Le bouton Configuration d'Awena
  // utilise volontairement une phrase détaillée qui contient ces termes.
  const asksConfig = /configuration|configurer|parametre|parametres|options|reglages du mode|réglages du mode|combien de joueurs|nombre de joueurs|equipes|equipe|bots|bot ia/.test(q);
  if (asksConfig && activeMode) {
    if (/combien de joueurs|nombre de joueurs|max joueurs|maximum/.test(q)) {
      return { text: `## PARTICIPANTS\n${activeMode.label} accepte ${activeMode.maxPlayers === 1 ? "un joueur en solo" : `jusqu'à ${activeMode.maxPlayers} joueurs`}.`, modeId: activeMode.id };
    }
    if (/equipes|equipe/.test(q) && !/configuration|options|parametre|reglage/.test(q)) {
      return { text: `## ÉQUIPES\n${activeMode.supportsTeams ? `${activeMode.label} prend en charge les équipes.` : `${activeMode.label} est déclaré sans gestion d'équipes dans le registre actuel.`}`, modeId: activeMode.id };
    }
    if (/bots|bot ia|ia/.test(q) && !/configuration|options|parametre|reglage/.test(q)) {
      return { text: `## BOTS IA\n${activeMode.supportsBots ? `${activeMode.label} prend en charge les bots IA.` : `${activeMode.label} est déclaré sans bots IA dans le registre actuel.`}`, modeId: activeMode.id };
    }
    return {
      text: detailedConfigurationText(activeMode),
      modeId: activeMode.id,
      actions: actionsForAwenaMode(activeMode, context.route),
    };
  }

  const asksSpecialZones = /zones speciales|zone speciale|zones hors cible|zone hors cible|off board|offboard|special zones|outer ring|anneau exterieur|contour exterieur/.test(q);
  if (asksSpecialZones && activeMode && ["gros_6", "ptit_hun"].includes(activeMode.id)) {
    const isPtit1 = activeMode.id === "ptit_hun";
    const frText = isPtit1
      ? `## ZONES SPÉCIALES
P’TIT 1 reprend les mêmes zones spéciales hors cible que GROS 6 : **le contour extérieur** et les **12 zones fermées** des chiffres 4, 6, 8 haut, 8 bas, 9, 10, 14, 16, 18 haut, 18 bas, 19 et 20.

## COMMENT LES SAISIR
Dans le keypad, ouvre **ZONE**, puis sélectionne exactement la forme touchée. Pour 8 et 18, HAUT et BAS sont deux cibles différentes. La pointe doit entrer dans l’espace fermé indiqué.

## EFFET DANS P’TIT 1
Une zone spéciale est enregistrée comme un **MISS spécial**. Elle applique donc la pénalité MISS configurée dans la partie : ajout fixe ou multiplication du score total selon tes réglages.`
      : `## ZONES HORS CIBLE
GROS 6 peut utiliser **le contour extérieur** et les **12 zones fermées** des chiffres 4, 6, 8 haut, 8 bas, 9, 10, 14, 16, 18 haut, 18 bas, 19 et 20 comme cibles à part entière.

## COMMENT LES SAISIR
Dans le keypad, ouvre **ZONE**, puis sélectionne exactement la forme touchée. Pour 8 et 18, HAUT et BAS sont deux cibles différentes.

## EN JEU
Si un joueur impose l’une de ces zones, le joueur suivant doit toucher **exactement cette même zone** dans sa volée pour valider la cible et éviter de perdre une vie.`;
    const enText = isPtit1
      ? `## SPECIAL ZONES
P’TIT 1 uses the same off-board special zones as BIG 6: the **outer ring** and the **12 enclosed number areas** for 4, 6, 8 top, 8 bottom, 9, 10, 14, 16, 18 top, 18 bottom, 19 and 20.

## HOW TO ENTER THEM
Open **ZONE** on the keypad, then select the exact shape that was hit. For 8 and 18, TOP and BOTTOM are separate targets. The dart tip must actually enter the enclosed area.

## EFFECT IN P’TIT 1
A special zone is recorded as a **special MISS**, so it applies the configured MISS penalty: either a fixed addition or a total-score multiplier, depending on your settings.`
      : `## OFF-BOARD ZONES
BIG 6 can use the **outer ring** and the **12 enclosed number areas** for 4, 6, 8 top, 8 bottom, 9, 10, 14, 16, 18 top, 18 bottom, 19 and 20 as full targets.

## HOW TO ENTER THEM
Open **ZONE** on the keypad, then select the exact shape that was hit. For 8 and 18, TOP and BOTTOM are separate targets.

## IN PLAY
If a player sets one of these zones, the next player must hit **that exact same zone** during the visit to clear the target and avoid losing a life.`;
    return {
      text: frText,
      localizedTextByLang: { fr: frText, en: enText },
      modeId: activeMode.id,
      actions: actionsForAwenaMode(activeMode, context.route),
    };
  }

  const asksRules =
    /regle|regles|règle|règles|objectif|but du jeu|principe/.test(q) ||
    (/explique(?: moi)?(?: clairement)?/.test(q) && !asksConfig);
  if (asksRules) {
    if (sportMode) return { text: sportMode.summary, actions: actionForSportMode(sportMode) };
    if (activeMode) {
      if (activeMode.id === "ptit_hun") {
        return {
          text: ptit1RulesMarkdown("fr"),
          localizedTextByLang: PTIT1_RULES_MARKDOWN_BY_LANG,
          modeId: activeMode.id,
          actions: [
            { id: "ptit1-rules-recap", label: awenaCurrentVisualLang() === "fr" ? "Récapitulatif visuel P’TIT 1" : "P’TIT 1 visual rules summary", kind: "navigate", route: "ptit_hun_config", modeId: "ptit_hun", imageSrc: ptit1RulesResponsiveVisual(), imageAlt: awenaCurrentVisualLang() === "fr" ? "Récapitulatif visuel de P’TIT 1 avec règles, exemple de tour et écran de jeu" : "P’TIT 1 visual rules summary with sample round and in-game screen", imageAspectRatio: ptit1RulesResponsiveAspectRatio() },
            { id: "ptit1-zone-small", label: awenaCurrentVisualLang() === "fr" ? "Zone de petit simple" : "Small single zone", kind: "navigate", route: "ptit_hun_config", modeId: "ptit_hun", imageSrc: ptit1SingleZoneVisual("small"), imageAlt: awenaCurrentVisualLang() === "fr" ? "Cible expliquant la zone de petit simple" : "Dartboard showing the small single zone", imageAspectRatio: "1 / 1" },
            { id: "ptit1-zone-big", label: awenaCurrentVisualLang() === "fr" ? "Zone de gros simple" : "Large single zone", kind: "navigate", route: "ptit_hun_config", modeId: "ptit_hun", imageSrc: ptit1SingleZoneVisual("big"), imageAlt: awenaCurrentVisualLang() === "fr" ? "Cible expliquant la zone de gros simple" : "Dartboard showing the large single zone", imageAspectRatio: "1 / 1" },
            { id: "ptit1-rules-example", label: awenaCurrentVisualLang() === "fr" ? "Exemple visuel P’TIT 1" : "P’TIT 1 visual example", kind: "navigate", route: "ptit_hun_config", modeId: "ptit_hun", imageSrc: ptit1ExampleVisual, imageAlt: awenaCurrentVisualLang() === "fr" ? "Illustration sans texte de P’TIT 1 en situation de jeu" : "Text-free P’TIT 1 gameplay illustration", imageAspectRatio: "2 / 1" },
            ...actionsForAwenaMode(activeMode, context.route),
          ],
        };
      }
      return rulesReply(activeMode);
    }
    if (sport) return { text: `${sport.description} Demande-moi le nom d'un mode précis pour sa règle détaillée. Modes connus : ${sport.modes.map((item) => item.label).join(", ")}.`, actions: actionForSport(sport) };
    return { text: `Dis-moi le mode que tu veux comprendre. Côté Fléchettes, ma base couvre maintenant les ${allAwenaModes().length} modes déclarés disponibles ; je connais aussi les principaux modes Pétanque, Baby-foot, Ping-pong, Mölkky, Dés et Football.` };
  }

  if (/condition de victoire|comment gagner|qui gagne|quand gagne|victoire/.test(q) && activeMode) {
    return { text: `## CONDITION DE VICTOIRE\n${activeMode.victoryCondition}`, modeId: activeMode.id };
  }

  if (/variante|variantes|quels modes|quelles variantes|choix possibles/.test(q) && activeMode && activeMode.variants.length) {
    return { text: `## VARIANTES / CHOIX\n${activeMode.variants.map((item) => `- ${item}`).join("\n")}`, modeId: activeMode.id };
  }

  if (/historique/.test(q) && activeMode) {
    return { text: `Pour ${activeMode.label}, tu peux consulter l'historique et les statistiques enregistrées depuis Stats. Tu peux aussi me demander directement un top, le meilleur joueur, le pourcentage de victoire ou une période précise.`, modeId: activeMode.id, actions: actionForNavigation(findAwenaNavigationTopic("stats")!) };
  }

  const asksCheckout = /checkout|sortie|finir|fermer|que viser|quoi viser|me conseille|conseil|strategie|que faire/.test(q);
  if (activeMode?.id === "x01" && asksCheckout && typeof context.remaining === "number") {
    const checkout = buildCheckoutReply(context);
    if (checkout) return { text: checkout, modeId: "x01" };
  }

  if (/score|reste|restant|combien me reste|mon score/.test(q) && typeof context.remaining === "number") {
    const player = context.playerName ? `${context.playerName}, ` : "";
    return { text: `${player}il te reste ${context.remaining} points.`, modeId: activeMode?.id || context.mode || null };
  }

  if (/conseil|astuce|aide|strategie|strategique|que faire/.test(q)) {
    if (activeMode) return { text: activeMode.tip, modeId: activeMode.id, actions: actionsForAwenaMode(activeMode, context.route) };
    if (sportMode) return { text: `Pour ${sportMode.label}, commence par respecter l'objectif du mode et adapte la prise de risque à l'état de la partie. ${sportMode.summary}` };
    return { text: "Je peux te conseiller plus précisément dès que je connais le mode et l'état de la partie. Indique-moi son nom ou ouvre-le." };
  }

  if (/voix|parle|audio|son|prononce|prononciation|anglais|francais|espagnol|allemand|langue/.test(q)) {
    return {
      text: `## LANGUE ET VOIX D'AWENA
Je suis liée à la **langue choisie dans l'application**.

## FRANÇAIS
J'utilise ma **voix neuronale locale stable**.

## AUTRES LANGUES
Sur Android, ta question peut être traduite localement vers ma base de connaissances puis ma réponse est retraduite vers la langue choisie. Pour la lecture, j'utilise alors une **voix Android de cette langue** afin d'éviter une prononciation française artificielle.

> Le premier usage d'une langue peut nécessiter le téléchargement de son modèle de traduction. Ensuite, la traduction peut fonctionner localement sur l'appareil.`,
      knowledgeTopic: "atlas:language",
    };
  }

  // Réutilise les aides InfoDot réellement rencontrées. Cette couche est
  // volontairement placée après les règles/configurations structurées afin de
  // compléter les trous sans remplacer les réponses plus précises.
  const registeredHelpReply = answerAwenaRegisteredHelp(question, context.route);
  if (registeredHelpReply) return registeredHelpReply;

  // Dernier filet de navigation : index de toutes les routes déclarées dans App.
  const routeAtlasReply = answerAwenaRouteAtlas(question);
  if (routeAtlasReply) return routeAtlasReply;

  if (navTopic) return { text: navTopic.description, actions: actionForNavigation(navTopic) };
  if (sportMode) return { text: `${sportMode.summary} ${sportMode.howToPlayInApp}`, actions: actionForSportMode(sportMode) };
  if (sport && !activeMode) return { text: `${sport.description} Tu peux me demander les règles d'un mode précis, comment le lancer ou où trouver ses statistiques.`, actions: actionForSport(sport) };

  if (activeMode) {
    const live = context.phase === "play" && typeof context.remaining === "number"
      ? ` Je vois aussi la partie en direct${context.playerName ? ` : ${context.playerName}` : ""}, score restant ${context.remaining}.`
      : "";
    return { text: `Je garde ${activeMode.label} en mémoire pour cette conversation.${live} Tu peux me demander ses règles, sa configuration, ses variantes, sa condition de victoire, comment le lancer, ses records, un top 3, le meilleur ou le plus mauvais joueur, ou un conseil.`, modeId: activeMode.id, actions: actionsForAwenaMode(activeMode, context.route) };
  }

  return {
    text: `## JE N'AI PAS ENCORE CETTE INFORMATION
Je n'ai pas trouvé une réponse suffisamment fiable dans ma base locale.

## TU PEUX ESSAYER
- préciser le **nom du mode** ou de l'écran ;
- me demander **« que puis-je faire sur cet écran ? »** ;
- employer le nom exact d'une option ou d'une statistique ;
- me demander une définition : **« c'est quoi… ? »**.

> Je préfère signaler une limite plutôt que d'inventer une règle ou une donnée.`,
    modeId: context.mode || null,
    actions: [
      { id: "awena-help-capabilities", label: "Ce que tu sais faire", kind: "ask", prompt: "Que peux-tu faire exactement dans l'application ?" },
      { id: "awena-help-screen", label: "Aide sur cet écran", kind: "ask", prompt: "Que puis-je faire sur cet écran ?" },
    ],
  };
}

export function buildAwenaAnswer(question: string, context: AwenaRuntimeContext): string {
  return buildAwenaReply(question, context).text;
}
