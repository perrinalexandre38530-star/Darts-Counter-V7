import { TRAINING_EXERCISE_CATALOG } from '../training/catalog/trainingExerciseCatalog';
import { buildTrainingExerciseDetail } from '../training/catalog/trainingExerciseDetails';
import { MSS_ACADEMY_CATALOGUE } from '../training/academy/academyCatalogue';
import type { AwenaReply, AwenaRuntimeContext } from './awena.types';
const norm=(s:string)=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const entries=[...TRAINING_EXERCISE_CATALOG.map(e=>({id:e.id,title:e.title,kind:'exercise' as const})),...MSS_ACADEMY_CATALOGUE.map(e=>({id:e.id,title:e.title,kind:'lesson' as const}))].map(e=>({...e,key:norm(e.title)})).sort((a,b)=>b.key.length-a.key.length);
const menus=[
 {key:'finish',names:['finish do','finishs do','finishes do'],title:'FINISH DO',summary:'Travaille les sorties Double Out : atteindre exactement zéro sur un double ou BULL50, puis recalculer après chaque erreur.',detail:'À 32, D16 termine. Si S16 est touché, il reste 16 : D8. À 50, BULL25 laisse 25 : S9 puis D8 avec deux fléchettes. À 170 : T20 + T20 + BULL50. Un restant de 1 est un BUST en DO. Les exercices et leçons du catalogue permettent de travailler ces plans B.',route:'training_mode',params:{modeId:'training_finish_do'}},
 {key:'center',names:['centre d entrainement','docteur mabull','mabull'],title:'CENTRE D’ENTRAÎNEMENT',summary:'Choisis des exercices de scoring, doubles, checkout, précision, Bull ou régularité. Tes résultats alimentent le diagnostic et les recommandations.',detail:'Ouvre le centre, sélectionne un exercice, consulte son objectif et ses règles, puis démarre la séance. Les formats varient : nombre de fléchettes, tours, chrono ou parcours. Les objectifs de progression sont propres à chaque exercice.',route:'training_mode',params:{modeId:'training_lab'}},
 {key:'academy',names:['academie','academy'],title:'ACADÉMIE AWENA',summary:'Apprends avec des leçons, des questions de compréhension et des missions pratiques.',detail:'Chaque leçon possède un niveau, une durée indicative, une explication, des questions corrigées et une mission. Les missions peuvent porter sur une cible, un checkout ou un score. Demande le titre exact d’une leçon pour obtenir son contenu.',route:'training_mode',params:{modeId:'training_lab'}},
 {key:'free',names:['entrainements libres','entrainement libre'],title:'ENTRAÎNEMENTS LIBRES',summary:'Pratique à ton rythme avec les modes de Training : X01, horloge, DI/DO et autres exercices disponibles.',detail:'Dans Training, ouvre Entraînements libres, choisis une carte, puis règle la séance. FINISH DO y est également accessible dans cette version.',route:'training',params:{section:'free'}},
 {key:'evolution',names:['evolution training','stats training','statistiques training'],title:'ÉVOLUTION',summary:'Consulte les statistiques détaillées des sessions Training X01.',detail:'La carte Évolution mène à la page de statistiques Training. Elle permet de consulter les résultats de tes séances ; les données affichées dépendent des sessions enregistrées.',route:'training_stats',params:{}},
];
export function answerAwenaTrainingP4(question:string,context:AwenaRuntimeContext):AwenaReply|undefined {
 const q=norm(question); const previous=String(context.extra?.awenaKnowledgeTopic||'');
 const follow=/^(oui|oui merci|details|plus de details|detaille|vas y)$/.test(q);
 const token=question.match(/^MSS-TRAINING-DETAIL:(exercise|lesson|menu):([\w-]+)$/i);
 const prior=follow?previous.match(/^training:(exercise|lesson|menu):([\w-]+):summary$/):null;
 const selected=token||prior;
 const full=!!selected||/\b(detail|details|detaillees|complet|completes|exhaustif)\b/.test(q);
 const trainingContext=/training|academy/.test(String(context.route||''))||/^training:/.test(previous)||/\b(training|entrainement|exercice|lecon|academie|academy|mabull)\b/.test(q);
 const match=(key:string)=>` ${q} `.includes(` ${key} `);
 const e=selected?entries.find(x=>x.kind===selected[1]&&x.id===selected[2]):trainingContext?entries.find(x=>x.key.length>=4&&match(x.key)):undefined;
 const m=selected?menus.find(x=>selected[1]==='menu'&&x.key===selected[2]):menus.find(x=>x.names.some(match));
 if(!e&&!m)return;
 let kind:string,id:string,title:string,summary:string,detail:string,route='training_mode',params:Record<string,unknown>={modeId:'training_lab'};
 if(e?.kind==='exercise') {const x=TRAINING_EXERCISE_CATALOG.find(x=>x.id===e.id)!;const d=buildTrainingExerciseDetail(x);kind=e.kind;id=e.id;title=e.title;summary=`${x.subtitle} ${d.objective}`;detail=`## OBJECTIF\n${d.objective}\n\n## FORMAT\n${d.format} · difficulté ${x.difficulty}/5\n\n## RÈGLES\n${d.rules.map(r=>'- '+r).join('\n')}\n\n## PROGRESSION\n${d.nextObjective}`;}
 else if(e?.kind==='lesson'){const x=MSS_ACADEMY_CATALOGUE.find(x=>x.id===e.id)!;kind=e.kind;id=e.id;title=e.title;summary=x.intro;detail=`## LEÇON\n${x.insight}\n\n## MISSION\n${x.mission}\n${x.practice.maxDarts} fléchettes maximum.\n\n## QUESTION ET CORRECTION\n${x.question}\n${x.answers[x.correct]} — ${x.explanation}\n${(x.questions||[]).map(y=>`${y.question}\n${y.answers[y.correct]} — ${y.explanation}`).join('\n\n')}`;}
 else if(m){kind='menu';id=m.key;title=m.title;summary=m.summary;detail=m.detail;route=m.route;params=m.params;}else return;
 return {text:`## ${title}\n${summary}${full?'\n\n'+detail:'\n\nVeux-tu davantage de détails ?'}`,knowledgeTopic:`training:${kind}:${id}:${full?'details':'summary'}`,actions:[...(!full?[{id:'training-details',label:'Oui, plus de détails',kind:'ask' as const,prompt:`MSS-TRAINING-DETAIL:${kind}:${id}`}]:[]),{id:'training-open',label:'Ouvrir le menu',kind:'navigate',route,params}]};
}
