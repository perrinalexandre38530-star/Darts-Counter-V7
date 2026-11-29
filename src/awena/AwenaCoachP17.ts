import type { CoachSnapshot } from './AwenaCoachP16';
type Advice = Pick<CoachSnapshot,'title'|'situation'|'advice'|'detail'>;
type CricketPlayer = {id:string; marks:Record<number,number>; score:number};
const label = (n:number) => ({25:'BULL',26:'DOUBLE',27:'TRIPLE',28:'BED'} as Record<number,string>)[n] ?? String(n);
export function cricketTactics(player:CricketPlayer, players:CricketPlayer[], targets:number[], options:{hidden:boolean; team:boolean; withPoints:boolean; cutThroat:boolean; doubleOnly:boolean; tripleAllowed:boolean; remaining:number; variant:string; excluded:string[]}):Advice {
  const open=targets.filter(t=>(player.marks[t]??0)<3);
  const visible=open.filter(t=>!options.hidden || t===25 || players.some(p=>(p.marks[t]??0)>0));
  const ordered=[...visible].sort((a,b)=>(player.marks[b]??0)-(player.marks[a]??0)||b-a);
  const opponents=players.filter(p=>p.id!==player.id&&!options.excluded.includes(p.id));
  const scoreTargets=targets.filter(t=>t<=25 && (player.marks[t]??0)>=3 && opponents.some(p=>(p.marks[t]??0)<3));
  const standard=options.variant!=='enculette';
  const scoreBehind=!options.team && options.withPoints && opponents.some(p=>options.cutThroat?player.score>p.score:player.score<p.score);
  const advice=!standard?'Suis l’objectif de score propre à cette variante.':scoreBehind&&scoreTargets.length?`Tu es en retard au score : examine ${scoreTargets.map(label).join(', ')} pour le scoring avant la dernière fermeture.`:ordered.length?`Priorité de fermeture possible : ${label(ordered[0])}. Il reste ${3-(player.marks[ordered[0]]??0)} marque(s).`:open.length?'Explore les secteurs encore inconnus, sans révéler les cibles cachées.':'Tous tes objectifs sont fermés : vérifie la condition de score.';
  return {title:'CRICKET — Conseil tactique',situation:`Score : ${player.score}. Objectifs fermés : ${targets.length-open.length}/${targets.length}. Fléchettes restantes : ${options.remaining}.`,advice,detail:[`Objectifs ouverts visibles : ${ordered.map(t=>`${label(t)} (${3-(player.marks[t]??0)} marque(s))`).join(', ')||'aucun'}.`,options.hidden?'Les cibles non découvertes restent secrètes.':'',options.team?'Le conseil ne suppose pas de classement individuel en équipes.':'',options.doubleOnly?`Fermeture : doubles${options.tripleAllowed?' ou triples':''} selon la règle active.`:'',options.withPoints?(options.cutThroat?'Cut-Throat : limiter son propre score.':'Scoring : vérifier le score des adversaires.'):'Sans points : privilégier les fermetures.','Une marque manquante ne correspond pas forcément à une fléchette ; les objectifs spéciaux et la variante peuvent modifier les effets.'].filter(Boolean).join('\n')};
}
type KillerPlayer={id:string;name:string;number:number;lives:number;killerPhase:string;eliminated:boolean;teamId?:string;protected:boolean};
export function killerTactics(me:KillerPlayer, players:KillerPlayer[], options:{blind:boolean;assign:boolean;remaining:number;double:boolean;progressive:boolean}):Advice {
  const situation=`Secteur : ${options.blind?'masqué':me.number||'à attribuer'}. Vies : ${me.lives}. Fléchettes restantes : ${options.remaining}.`;
  const base={title:'KILLER — Conseil tactique',situation};
  if(options.assign||me.killerPhase==='SELECT')return {...base,advice:'Termine l’attribution des secteurs.',detail:'Respecte le mode d’attribution sélectionné.'};
  if(me.killerPhase!=='ACTIVE')return {...base,advice:options.progressive?'Suis la condition d’activation du Killer progressif.':`Active ton Killer sur ton secteur${options.double?' avec un double':''}.`,detail:'Les attaques deviennent possibles après activation selon les règles de la partie.'};
  if(options.blind)return {...base,advice:'Utilise les secteurs adverses dont tu te souviens.',detail:'Blind Killer : AWENA ne révèle aucun numéro masqué.'};
  if(options.progressive)return {...base,advice:'Respecte la cible et la progression imposées par cette variante.',detail:'Le classement des adversaires par vies ne suffit pas à déterminer une cible légale en Killer progressif.'};
  const enemies=players.filter(p=>p.id!==me.id&&!p.eliminated&&p.number>=1&&p.number<=20&&p.number!==me.number&&(!me.teamId||p.teamId!==me.teamId));
  const vulnerable=enemies.filter(p=>!p.protected).sort((a,b)=>a.lives-b.lives);
  return {...base,advice:vulnerable.length?`Cible possible : ${vulnerable[0].name}, secteur ${vulnerable[0].number}, ${vulnerable[0].lives} vie(s).`:enemies.length?'Les adversaires identifiés sont protégés : vérifie les règles de bouclier.':'Aucune cible adverse valide identifiée.',detail:[...vulnerable.map(p=>`${p.name} : secteur ${p.number}, ${p.lives} vie(s).`),...enemies.filter(p=>p.protected).map(p=>`${p.name} : protégé.`),'Priorité indicative aux adversaires non protégés ayant le moins de vies. Le nombre de dégâts dépend des options actives.'].join('\n')};
}
