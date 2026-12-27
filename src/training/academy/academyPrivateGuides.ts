/** Public code contains only the navigation index; published, authorized files are delivered by the AWENA guide gateway. */
export type GuideAction =
 | { kind: "technique"; tab: "stance"|"grip"|"aim"|"throw"|"release"|"follow" }
 | { kind: "exercise"; id: string }
 | { kind: "finish"|"perfect"|"challenges"|"program"|"progress"|"sessions"|"dartset"|"diagnosis" };
export type GuideSection = { page: number; label: string };
export type PrivateGuide = { id: string; title: string; pages: number; sections: GuideSection[] };
const section = (page:number,label:string):GuideSection=>({page,label});
export const PRIVATE_GUIDES:PrivateGuide[]=[
 {id:"exercices",title:"150 exercices illustrés",pages:167,sections:[section(1,"Introduction"),section(5,"Posture, prise et lancer"),section(32,"Groupement et régularité"),section(59,"Triples et scoring"),section(86,"Doubles et précision"),section(113,"Finitions et stratégie"),section(140,"Mental et compétition")]},
 {id:"materiel",title:"Guide du matériel",pages:60,sections:[section(1,"Introduction"),section(5,"Mesures et types de cible"),section(11,"Poids et fût"),section(17,"Grip"),section(19,"Tiges et plumes"),section(29,"Pointes"),section(35,"Installation"),section(47,"Entretien et accessoires"),section(55,"Choisir son jeu")]},
 {id:"installation",title:"Installer sa cible",pages:12,sections:[section(1,"Installation"),section(5,"Hauteur et distance"),section(9,"Comptage des scores"),section(12,"Vérifications")]},
 {id:"steel-soft",title:"Steel ou électronique",pages:12,sections:[section(1,"Comparer les cibles"),section(6,"Comptage"),section(7,"Distances"),section(9,"Jeu et compétitions")]},
 {id:"entretien",title:"Entretien des fléchettes et de la cible",pages:12,sections:[section(1,"Entretien"),section(2,"Fûts et accessoires"),section(7,"Cible sisal"),section(10,"Cible électronique")]},
 {id:"corps",title:"Le corps du joueur",pages:12,sections:[section(1,"Préparation"),section(2,"Posture"),section(3,"Bras et articulations"),section(8,"Respiration et récupération"),section(12,"Résumé interactif")]},
 {id:"doubles",title:"30 exercices de doubles et check-out",pages:10,sections:[section(1,"Introduction"),section(2,"Exercices 1–4"),section(3,"Exercices 5–8"),section(4,"Exercices 9–12"),section(5,"Exercices 13–16"),section(6,"Exercices 17–20"),section(7,"Exercices 21–24"),section(8,"Exercices 25–27"),section(9,"Exercices 28–30")]},
 {id:"defis",title:"20 jeux et défis",pages:10,sections:[section(1,"Introduction"),section(2,"Jeux et défis"),section(8,"Défis de précision"),section(9,"Relais et défi hebdomadaire")]},
 {id:"suivi",title:"Fiches de suivi et feuilles de score",pages:10,sections:[section(1,"Introduction"),section(2,"Suivi des séances"),section(3,"Scores"),section(5,"Moyennes"),section(6,"Doubles"),section(7,"Finitions"),section(8,"Corrections et bilan")]},
 {id:"programme",title:"Programme de précision sur 14 jours",pages:10,sections:[section(1,"Introduction"),section(3,"Jours 1–2 : geste"),section(4,"Jours 3–4 : groupement"),section(5,"Jours 5–6 : triples"),section(6,"Jours 7–8 : doubles"),section(7,"Jours 9–10 : finitions"),section(8,"Jours 11–12 : mental"),section(9,"Jours 13–14 : bilan")]}
];
const tech=(tab:Extract<GuideAction,{kind:"technique"}>["tab"]):GuideAction=>({kind:"technique",tab});
const exercise=(id:string):GuideAction=>({kind:"exercise",id});
const finish:GuideAction={kind:"finish"}, perfect:GuideAction={kind:"perfect"}, progress:GuideAction={kind:"progress"}, program:GuideAction={kind:"program"}, challenges:GuideAction={kind:"challenges"}, dartset:GuideAction={kind:"dartset"}, diagnosis:GuideAction={kind:"diagnosis"}, sessions:GuideAction={kind:"sessions"};
// Exact page-specific matches first; the other links are explicitly complementary training.
const specific:Record<number,GuideAction[]> = {
 6:[tech("stance")],7:[tech("stance")],8:[tech("grip")],9:[tech("aim")],10:[tech("throw")],11:[tech("throw")],12:[tech("follow")],13:[tech("release")],14:[tech("throw")],15:[tech("stance")],16:[tech("aim")],17:[tech("throw")],18:[tech("throw")],19:[tech("stance")],20:[tech("stance")],21:[tech("release")],22:[dartset],23:[dartset],24:[dartset],25:[],26:[tech("stance")],27:[tech("release")],28:[tech("aim")],29:[tech("throw")],30:[exercise("s20_12_hits"),tech("throw")],
 33:[exercise("s20_12_hits"),perfect],34:[exercise("bull_10_hits"),perfect],38:[exercise("clock_singles")],42:[exercise("s20_12_hits")],44:[exercise("lab_99_20"),perfect],46:[exercise("s19_10_hits"),perfect],
 60:[exercise("t20_10_hits")],61:[exercise("t19_10_hits")],62:[exercise("t18_8_hits")],64:[perfect],65:[exercise("score_300_18")],66:[exercise("score_600_30")],67:[exercise("t20_10_hits")],69:[exercise("switch_20_19_18")],73:[exercise("repeat_t20_6")],76:[exercise("lab_501_premium")],82:[exercise("lab_cricket_count"),challenges],83:[challenges],
 87:[exercise("d20_8_hits")],88:[exercise("d16_8_hits")],89:[exercise("d8_6_hits")],90:[exercise("d10_6_hits")],92:[exercise("d12_6_hits")],94:[exercise("double_clock")],95:[exercise("bull_dbull_chain")],99:[exercise("checkout_do_recovery_32")],107:[exercise("d16_8_hits")],
 114:[exercise("checkout_40")],115:[exercise("checkout_32")],116:[exercise("checkout_do_recovery_50")],118:[exercise("checkout_81")],119:[exercise("checkout_100")],120:[exercise("checkout_121")],121:[exercise("checkout_do_170")],124:[finish],129:[finish],134:[finish],154:[sessions],155:[program],159:[challenges],160:[challenges],164:[program,progress],165:[progress,diagnosis],
};
export function guideActions(id:string,page:number):GuideAction[]{
 if(id==="exercices"){
  if(specific[page])return specific[page]!;
  if(page===3)return[dartset];
  if(page>=6&&page<=30)return[tech("throw")];
  if(page>=33&&page<=57)return[perfect,diagnosis];
  if(page>=60&&page<=84)return[perfect,exercise("score_600_30")];
  if(page>=87&&page<=111)return[perfect,finish];
  if(page>=114&&page<=138)return[finish];
  if(page>=141&&page<=165)return[program,progress];
 }
 if(id==="materiel"&&(page>=7&&page<=34||page>=49&&page<=59))return[dartset];
 if(id==="installation"&&page===9)return[exercise("lab_501_premium")];
 if(id==="steel-soft"&&page===6)return[exercise("lab_501_premium")];
 if(id==="steel-soft"&&page===9)return[challenges];
 if(id==="entretien"&&page>=2&&page<=6)return[dartset];
 if(id==="corps"&&page>=2&&page<=7)return[tech(page===2||page===7?"stance":page===5?"release":"throw")];
 if(id==="doubles"&&page>=2&&page<=9)return[finish,perfect];
 if(id==="defis"&&page>=2&&page<=9)return page===2?[exercise("clock_singles"),challenges]:[challenges];
 if(id==="suivi"&&page>=2&&page<=9)return page===6||page===7?[finish,progress]:[sessions,progress];
 if(id==="programme"){
  if(page===3)return[tech("stance"),tech("follow")];
  if(page===4)return[exercise("s20_12_hits"),exercise("bull_10_hits")];
  if(page===5)return[exercise("t20_10_hits"),exercise("t19_10_hits")];
  if(page===6)return[exercise("d20_8_hits"),exercise("d16_8_hits")];
  if(page===7)return[finish];
  if(page===8)return[program];
  if(page===9)return[diagnosis,progress];
 }
 return [];
}
export function exerciseNumber(page:number):number|null{
 for(const [first,last,start] of [[6,30,1],[33,57,26],[60,84,51],[87,111,76],[114,138,101],[141,165,126]]) if(page>=first!&&page<=last!)return start!+page-first!;
 return null;
}
export function guideAwenaIllustration(action:GuideAction|undefined):string|null{
 if(action?.kind!=="technique")return null;
 return ({stance:"stance/01.webp",grip:"grip/01.webp",aim:"aim/eye.webp",throw:"throw/forearm.webp",release:"release/advance.webp",follow:"release/follow.webp"})[action.tab];
}

/** Only these explicitly validated local editions take priority over a remote copy. */
export function isApprovedGuideEdition(id:string,edition:unknown):boolean{
 if(id==="corps")return edition==="mss-awena-corps-v4"||edition==="mss-awena-corps-v5";
 return ["defis","doubles","programme","suivi"].includes(id)&&edition==="mss-awena-"+id+"-approved-v1";
}
