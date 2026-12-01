import { adventureGuide } from "./AwenaAdventureP24";
import { hiddenGuide } from "./AwenaHiddenP23";
import { RECENT_RULES } from "./AwenaRecentVariantsP2B";
import { CRICKET_RULE_VARIANT_BY_GAME, CRICKET_VARIANT_RULES } from '../lib/cricketVariantRules';
import { ptit1RulesMarkdown, ptit1RulesCopy } from '../games/ptit1/ptit1LocalizedRules';

type RuleSheet = { summary: string; sections: [string, string][] };
const sheets: Record<string, RuleSheet> = {
  cricket_english: { summary: 'Marque davantage de points que ton adversaire pendant ton passage de batteur. Le lanceur vise le Bull pour retirer les dix guichets et provoquer le changement de rôle.', sections: [
    ['PARTICIPANTS', 'Deux joueurs exactement, chacun joue une manche comme batteur et une comme lanceur.'],
    ['BATTEUR', 'Trois fléchettes par volée. Additionne les valeurs réelles puis retire 40, sans jamais obtenir un résultat négatif. Exemple : 60 + 20 + 5 = 85, soit 45 points inscrits.'],
    ['LANCEUR', 'BULL25 retire un guichet ; DBULL50 en retire deux. Les autres impacts ne retirent rien. La manche commence avec dix guichets.'],
    ['ALTERNANCE', 'Après une volée du batteur, le lanceur joue. Dès que le dernier guichet tombe, la manche se termine immédiatement et les rôles sont inversés.'],
    ['VICTOIRE', 'Après les deux manches, le plus grand total du batteur gagne. Une égalité reste une égalité.'],
  ]},
  kilo_de_merde: { summary: 'Forme un carré en échangeant tes cartes. Dès qu’un carré apparaît, tous les joueurs disputent un défi BULL : le moins précis reçoit des kilos de pénalité. Termine avec le moins de kilos possible.', sections: [
    ['DISTRIBUTION', 'De 3 à 10 joueurs, quatre cartes chacun. Les cartes restantes composent le tas de pénalités.'],
    ['ÉCHANGES', 'Chaque joueur choisit secrètement une carte. Quand tous ont choisi, les cartes sont passées simultanément au voisin de gauche. Recommence jusqu’à ce qu’un carré apparaisse. Un carré dès la distribution déclenche aussi le défi.'],
    ['DÉFI BULL', 'Tous lancent trois fléchettes : MISS = 0, BULL25 = 25, DBULL50 = 50. Le plus petit score reçoit la pénalité. En cas d’égalité au plus petit score, seuls les ex æquo rejouent trois fléchettes, jusqu’au départage.'],
    ['KILOS ET CHASSE D’EAU', 'Le perdant tire une carte du tas. Sa valeur devient une pénalité (valet 11, dame 12, roi 13, as 100). Un 7 efface ses kilos et remet ses cartes de pénalité ainsi que le 7 dans le tas. Ce n’est pas le Bull lui-même qui efface les kilos.'],
    ['MANCHE SUIVANTE', 'Les cartes des mains sont redistribuées, les kilos sont conservés.'],
    ['VICTOIRE', 'La partie se termine au nombre de manches choisi ou lorsque le tas est vide. Le plus petit total de kilos gagne ; pas de gagnant unique en cas d’égalité en tête.'],
  ]},
};
const variantSummaries: Record<string,string> = {
 classic: 'Ferme les secteurs 15 à 20 et le Bull avec trois marques chacun. Avec points, termine avec au moins autant de points que tes adversaires ; sans points, ferme tout avant eux.',
 cut_throat: 'Ferme 15 à 20 et le Bull tout en gardant le score le plus bas. Tes marques excédentaires pénalisent les adversaires qui n’ont pas fermé la cible.',
 tactics: 'Ferme neuf objectifs : 15 à 20, Bull, Double et Triple. Chaque secteur exige trois impacts distincts ; les doubles et triples alimentent aussi leur objectif dédié.',
 double_only: 'Ferme 15 à 20 et le Bull uniquement avec des doubles, trois impacts par cible. Les triples peuvent être autorisés en option.',
};
for (const [id, variant] of Object.entries(CRICKET_RULE_VARIANT_BY_GAME)) {
 const rule = CRICKET_VARIANT_RULES[variant];
 const sections: RuleSheet['sections'] = [
  ['CIBLES', rule.random ? 'Six secteurs parmi 1 à 20 tirés au sort, plus BULL.' : rule.pick ? 'Six secteurs choisis avant la partie, plus BULL.' : `${rule.numbers.join(', ')} et BULL${rule.extended ? ', DOUBLE, TRIPLE' : ''}${rule.sameBed ? ', BED (trois-dans-un-lit)' : ''}.`],
  ['VOLÉE', 'Chaque joueur dispose de trois fléchettes. Les impacts hors objectifs ne donnent pas de marque, sauf lorsqu’ils alimentent un objectif spécial autorisé. MISS ne donne pas de marque.'],
  ['FERMETURE', rule.doubleOnly ? 'Trois impacts valides par objectif. Un double numéroté vaut une marque, un triple également si autorisé. Le clavier propose DBULL, qui vaut une marque dans ce mode.' : rule.extended ? 'Trois impacts distincts par objectif numérique : S20, D20 et T20 valent chacun une marque au 20, et non 1, 2 et 3. BULL25 vaut une marque, DBULL50 deux si affecté au Bull.' : 'Trois marques par cible : simple = 1, double = 2, triple = 3 ; BULL25 = 1, DBULL50 = 2. Un T20 ferme donc directement le 20 si celui-ci est un objectif.'],
 ];
 if (rule.hidden) sections.push(['OBJECTIFS SECRETS', 'Les six numéros sont masqués au départ et révélés au fil des impacts.']);
 if (rule.extended) sections.push(['DOUBLE ET TRIPLE', 'Chaque double ou triple numéroté de 1 à 20 ajoute une marque à son objectif spécial, y compris hors des six secteurs numériques. DBULL50 peut être affecté à DOUBLE (+1) ou BULL (+2) ; si BULL est déjà fermé, il est automatiquement affecté à DOUBLE.']);
 if (rule.exclusiveSpecial) sections.push(['AFFECTATION EXCLUSIVE', 'Sur une cible numérique, choisis si la fléchette sert au numéro, à DOUBLE/TRIPLE ou à BED selon les choix proposés. Elle ne valide pas simultanément plusieurs objectifs.']);
 if (rule.sameBed) sections.push(['BED', `Trois impacts identiques (même secteur numéroté et même multiplicateur) pendant une volée complète donnent une marque BED. Trois marques BED ferment cet objectif.${rule.exclusiveSpecial ? ' Les trois impacts doivent être affectés à BED.' : ''}`]);
 if (rule.wildCard) sections.push(['JOKER', 'Un secteur numérique joker est tiré au début puis à chaque changement de manche. Il donne une marque supplémentaire : un simple joker vaut deux marques.']);
 sections.push(['POINTS', variant === 'cut_throat' ? 'Les marques excédentaires donnent des points aux adversaires dont cette cible est encore ouverte. Exemple : T20 sur un 20 déjà fermé ajoute 60 à chaque adversaire encore ouvert.' : 'Avec points, les marques excédentaires d’une cible numérique ou du Bull valent la valeur du secteur par marque tant qu’au moins un adversaire est ouvert. Sans points, seules les fermetures comptent.']);
 if (rule.suddenDeath) sections.push(['ÉLIMINATION', `Avec points obligatoires, un retard d’au moins ${rule.suddenDeath} points sur le leader élimine immédiatement le joueur. Le dernier survivant gagne.`]);
 sections.push(['VICTOIRE', variant === 'cut_throat' ? 'Ferme toutes les cibles avec un score inférieur ou égal à celui de tous les autres joueurs.' : 'Ferme toutes les cibles avec un score supérieur ou égal à celui des autres en mode points ; sans points, la première fermeture complète gagne.']);
 sections.push(['LIMITE DE MANCHES', `${rule.maxRounds ? `Maximum ${rule.maxRounds} manches. ` : 'Si une limite de manches est configurée, '}À la limite, le moteur classe selon les points (si activés), puis le nombre de cibles fermées, puis le total des marques, puis le nom.`]);
 sheets[id] = {summary: variantSummaries[variant] || `${rule.description} ${rule.suddenDeath ? "Survis aux éliminations ou ferme les objectifs en tête." : rule.maxRounds ? "Ferme les objectifs en tête ou termine premier au classement final." : "Ferme tous les objectifs avant les autres, en respectant le classement des points si activés."}`, sections};
}
export function verifiedRuleSummary(id: string): string | undefined {
 if (id === 'ptit_hun') { const copy = ptit1RulesCopy('fr'); return `${copy.principle} ${copy.victory}`; }
 return adventureGuide(id)?.[0] || hiddenGuide(id)?.[0] || RECENT_RULES[id]?.summary || sheets[id]?.summary;
}
export function verifiedRuleDetails(id: string): string | undefined {
 if (id === 'ptit_hun') return ptit1RulesMarkdown('fr');
 const guide = adventureGuide(id) || hiddenGuide(id);
 if (guide) return `## BUT DU JEU\n${guide[0]}\n\n## RÈGLES ET BARÈMES\n${guide[1]}`;
 return (RECENT_RULES[id] || sheets[id])?.sections.map(([title, body]) => `## ${title}\n${body}`).join('\n\n');
}
