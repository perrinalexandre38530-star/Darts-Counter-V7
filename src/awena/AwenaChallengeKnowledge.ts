import { CHAIN_SUMMARY, CHAIN_DETAILS } from "./AwenaRecentVariantsP2B";
/** Les 51 défis partagent leur source de règles avec les fiches CHALLENGE.
 * Aucune copie de textes divergente n'est maintenue côté Awena.
 */
import { CHALLENGE_MODE_OPTIONS } from '../lib/challengeUnifiedCatalog';
import { buildChallengeGuide } from '../lib/challengeGuideContent';
import { DEFAULT_CUSTOM_SEQUENCE, DOUBLES_8_TARGETS } from '../lib/challengeExercises';
import type { AwenaReply } from './awena.types';

export const AWENA_CHALLENGE_ENTRIES = CHALLENGE_MODE_OPTIONS.map(choice=>({
 id:`challenge-${choice.id}`,label:choice.title,aliases:[choice.title,`challenge ${choice.title}`],
 summary:choice.description,howToPlayInApp:`Jeux > Fléchettes > CHALLENGE > ${choice.family} > ${choice.title}.`,
 configRoute:'challenge_config',
}));
const norm=(value:string)=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
const badge=(q:string,field:string)=>{
 const match=q.match(new RegExp(`${field}\\s*[·:]\\s*([^.;]+)`,'i'));
 return match?.[1]?.trim()||'';
};
export function answerAwenaChallengeQuestion(question:string):AwenaReply|null{
 const text=String(question||'');
 if(/\bspider\b/.test(norm(text)))return {text:'SPIDER : élimine huit araignées en ramenant chaque objectif exactement à zéro, en 15 tours maximum. Les défis solo MSS sont PRÉCISION (4/8, sortie libre), DOUBLE OUT (8/8, double obligatoire) et EXPERT (8/8, difficulté HARD, double obligatoire). En Double Out, prépare un reste pair et évite de laisser 1. Un BUST annule les effets de la volée. Dans la page des défis SPIDER, Awena propose un conseil fondé sur tes derniers résultats comparables. Le classement Online est volontaire et recalcule les scores depuis les volées déclarées.',knowledgeTopic:'challenge:spider:rules'};
 const chainQuestion = /ne brise pas la chaine|free hybride|dont break the chain/.test(norm(text));
 if(chainQuestion){
  const full = /detail|complet|exhaustif|variante|configuration|parametre/.test(norm(text));
  return full ? {text:CHAIN_DETAILS,knowledgeTopic:'challenge:dont-break-the-chain:rules'} : {text:`## NE BRISE PAS LA CHAÎNE ! — BUT DU JEU\n${CHAIN_SUMMARY}\n\nVeux-tu connaître les règles en détail ?`,knowledgeTopic:'challenge:dont-break-the-chain:rules-summary',actions:[{id:'chain-details',kind:'ask',label:'Oui, toutes les règles',prompt:'NE BRISE PAS LA CHAÎNE ! — règles détaillées'}]};
 }
 if(/fish the fish/.test(norm(text))){const full=/detail|configuration|parametre/.test(norm(text));return {text:full?'FISH THE FISH : pars de 170, termine en Double Out (DBULL inclus). T20 + T20 + DBULL = 170. Un BUST annule la volée ; recommence à 170 après chaque finish ou limite. 9 à 21 fléchettes par essai, durée libre ou 5 à 20 minutes, nombre d’essais libre ou fixé. Le meilleur finish est conservé : 170 pts en 3 fléchettes, puis -10 jusqu’à 10 fléchettes (100 pts), -5 ensuite jusqu’à 21 (45 pts). Aucun finish = 10 pts.':'FISH THE FISH : termine 170 en double avec le moins de fléchettes possible. La sortie parfaite est T20 → T20 → DBULL. Retrouve ce défi dans Jeux, Training et le Centre d’entraînement.\n\nVeux-tu connaître les règles en détail ?',knowledgeTopic:full?'challenge:fish-the-fish:rules':'challenge:fish-the-fish:rules-summary',actions:full?[]:[{id:'fish-details',kind:'ask',label:'Oui, toutes les règles',prompt:'FISH THE FISH — règles détaillées'}]};}
 if(!/challenge|defi|défi/i.test(text))return null;
 // La fiche envoie toujours « CHALLENGE » et un titre explicite.
 const marker=text.match(/challenge\s*[«"']([^»"']+)[»"']/i)?.[1];
 const found=marker?CHALLENGE_MODE_OPTIONS.find(c=>norm(c.title)===norm(marker)):
  [...CHALLENGE_MODE_OPTIONS].sort((a,b)=>b.title.length-a.title.length).find(c=>norm(text).includes(norm(c.title)));
 if(!found)return null;
 const targetRaw=badge(text,'CIBLE')||'20';
 const target=/\bdouble/i.test(targetRaw)?'any-double':/\btriple/i.test(targetRaw)?'any-triple':/bull/i.test(targetRaw)?'bull':targetRaw.match(/\d+/)?.[0]||'20';
 const firstNumber=(pattern:RegExp,fallback:number)=>Number(text.match(pattern)?.[1]||fallback);
 const rounds=firstNumber(/(\d+)\s*(?:TOURS?|OBJECTIFS?|PAIRES?|VOLÉES?)/i,5);
 const targetPoints=firstNumber(/(?:CIBLE|SCORE CIBLE)\s*[·:]\s*(\d+)\s*PTS/i,100);
 const guide=buildChallengeGuide(found,{
  target,rule:/SEULEMENT DOUBLE|DOUBLES UNIQUEMENT/i.test(text)?'double':/SEULEMENT TRIPLE|TRIPLES UNIQUEMENT/i.test(text)?'triple':'all',
  visits:rounds,clockIncludeBull:true,clockScoreMode:'challenge',halfItStartScore:40,
  sequenceObjectives:[...DEFAULT_CUSTOM_SEQUENCE],sequenceScoreMode:'real',
  groupingMin:15,groupingMax:20,groupingHits:2,doublesBonusTarget:20,
  doublesTargets:[...DOUBLES_8_TARGETS],doublesTargetMode:'official',
  arcadeConfig:{catalogChallengeId:found.arcadeId||'perfect-line',catalogLine:firstNumber(/(?:DÉPART|NUMÉRO INITIAL)\s*[·:]\s*(\d+)/i,20),catalogVariant:/DOUBLES/i.test(text)?'doubles':/TRIPLES/i.test(text)?'triples':'classic',catalogRounds:rounds,catalogTarget:targetPoints},
 });
 const full=/règles détaillées|regles detaillees|tous les détails/i.test(text);
 if(!full) return {text:`## ${found.title} — BUT DU JEU\n${found.description}\n\nVeux-tu connaître les règles en détail ?`,knowledgeTopic:`challenge:${found.id}:rules-summary`,actions:[{id:`challenge-details-${found.id}`,kind:"ask",label:"Oui, toutes les règles",prompt:`${text} — règles détaillées`}]};
 return {
  text:`## ${found.title}\n${guide.intro}\n\n${guide.badges.map(t=>`**${t}**`).join(' · ')}\n\n${guide.steps.map((step,i)=>`${i+1}. **${step.title}** — ${step.text}${step.bullets?.length?` (${step.bullets.join(' ; ')})`:''}`).join('\n\n')}\n\n**${guide.footer}**\n\nPour jouer : Jeux > Fléchettes > CHALLENGE > ${found.family} > ${found.title}.`,
  knowledgeTopic:`challenge:${found.id}:rules`,
 };
}
