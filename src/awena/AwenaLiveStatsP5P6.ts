import { supportGuides } from "./AwenaSupportP8";
import { socialGuides } from "./AwenaSocialP7";
import type {AwenaReply,AwenaRuntimeContext} from './awena.types';
const norm=(s:string)=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const guides=[
 ...socialGuides,
 ...supportGuides,
 {id:'archives',names:['archives live','resultats sportifs','resultats live','archives sportives','competition live'],title:'LIVE — RÉSULTATS ET ARCHIVES',summary:'Retrouve les résultats sportifs par compétition, pays et saison dans le sport sélectionné.',detail:'Sélectionne le sport, ouvre Résultats, puis utilise la recherche et les filtres de pays, compétition et saison. Ouvre la fiche de la compétition pour consulter les résultats et rencontres programmées disponibles. Les archives sont chargées à la demande ; une absence de résultat ne prouve pas que le match n’a pas eu lieu.'},
 {id:'sources',names:['dartconnect','dartup','dartsapi','sources live'],title:'LIVE — SOURCES DARTS',summary:'MSS rassemble les données disponibles de plusieurs sources, dont DartConnect, DartUp et DartsAPI.',detail:'DartConnect et DartUp complètent les résultats des compétitions et tournois de fléchettes. Consulte les fiches et filtres du LIVE. La couverture dépend des données effectivement reçues ; je ne peux pas garantir la présence de chaque tournoi ni annoncer un résultat non chargé.'},
 {id:'avg',names:['moyenne x01','moyenne 3d','moy 3d','moyenne par volee','first 9','first9'],title:'X01 — MOYENNES LIVE',summary:'La moyenne par volée du moteur X01 Live divise les points validés par le nombre de volées.',detail:'Exemple : 60, 100 et 41 donnent 201/3 = 67. Un BUST compte pour zéro dans ce calcul. First 9 utilise les trois premières volées. Cette convention par volée peut différer d’une moyenne normalisée par fléchette lorsque la dernière volée est incomplète ; elle ne décrit pas nécessairement tous les écrans historiques.'},
 {id:'checkout',names:['statistiques checkout','taux checkout','pourcentage checkout','tentative checkout','meilleur checkout'],title:'X01 — CHECKOUT',summary:'Une tentative de checkout Live est une volée commencée avec une sortie mathématiquement possible selon la règle de sortie.',detail:'Le moteur tient compte du Double Out, Master Out ou Straight Out ; être sous 170 ne suffit pas. Un checkout réussi termine la manche sans BUST. Le meilleur checkout est le plus grand score validé lors d’une volée gagnante. Ne confonds pas les tentatives de volée et le nombre de doubles touchés.'},
 {id:'bust',names:['taux bust','taux miss','pourcentage miss','pourcentage bust','tranches x01','tranches de score'],title:'X01 — TAUX ET TRANCHES LIVE',summary:'Le taux de BUST est calculé par volée ; le taux de MISS par fléchette.',detail:'BUST : volées annulées / volées × 100. MISS : fléchettes ratées / fléchettes lancées × 100. Les tranches du moteur Live sont exclusives : 60–99, 100–139, 140–179 et 180 exact. Une volée à 140 ne compte pas également dans 60 ou 100 ; un BUST vaut zéro.'},
 {id:'history',names:['historique des parties','historique mss','stats hub','statistiques locales'],title:'STATISTIQUES — HISTORIQUE',summary:'Retrouve les parties enregistrées et leurs statistiques dans le hub Stats.',detail:'Le hub distingue Historique, Stats et Training. Les données dépendent des parties enregistrées et du joueur ou mode sélectionné. Une statistique absente ne doit pas être interprétée comme un record à zéro ; vérifie les filtres et l’existence de la partie dans l’historique.'}
];
export function answerAwenaLiveStats(question:string,context:AwenaRuntimeContext):AwenaReply|undefined{
 const q=norm(question), previous=String(context.extra?.awenaKnowledgeTopic||'');
 const token=question.match(/^MSS-GUIDE-DETAIL:([a-z]+)$/i)?.[1];
 const follow=/^(oui|oui merci|details|plus de details|detaille|explique davantage|vas y|je veux plus de details)$/.test(q);
 const prior=follow?previous.match(/^guide:([a-z]+):summary$/)?.[1]:undefined;
 const selected=token||prior;
 // Do not intercept explicit mode commands or questions about the current live score.
 if(!selected&&(/^joue\b|^jouer\s+(au|a|un|une)\b/.test(q)||/\b(score actuel|score en direct|qui gagne|quel resultat|resultat de|ouvre|ouvrir|lance)\b/.test(q)||/^MSS-/i.test(question)))return;
 const g=selected?guides.find(x=>x.id===selected):guides.flatMap(x=>x.names.filter(n=>` ${q} `.includes(` ${n} `)).map(n=>({x,length:n.length}))).sort((a,b)=>b.length-a.length)[0]?.x;
 if(!g)return;
 const full=!!selected||/\b(detail|details|complet|exhaustif)\b/.test(q);
 return {text:`## ${g.title}\n${g.summary}${full?'\n\n'+g.detail:'\n\nVeux-tu davantage de détails ?'}`,knowledgeTopic:`guide:${g.id}:${full?'details':'summary'}`,actions:full?[]:[{id:'guide-details',label:'Oui, plus de détails',kind:'ask',prompt:`MSS-GUIDE-DETAIL:${g.id}`}]};
}
