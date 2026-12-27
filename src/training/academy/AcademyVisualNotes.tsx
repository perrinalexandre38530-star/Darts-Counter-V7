import * as React from "react";

/** Illustrative patterns only: never represents recorded player data. */
const groups = new Set([26,27,28,41,42,43,44,49,50,54,73,94]);
const comparisons: Record<number,string[]> = {
 44:["Série A","Série B"], 67:["Total des points","Nombre de volées"],
 70:["Volée minimale","Volée maximale"],71:["Secteur 20","Secteur 19"],
 96:["D16","D20"],97:["Avant la pause","Après la pause"],
 125:["Sortie A","Sortie B","Sortie C"],133:["Série 1","Série 2","Série 3"],
 135:["Seul","Observé"],138:["Joueur A","Joueur B"],149:["Séance 1","Séance 2","Séance 3"]
};
export default function AcademyVisualNotes({lesson}:{lesson:number}){
 const labels=comparisons[lesson];
 if(!groups.has(lesson)&&!labels)return null;
 return <section className="mssVisualNotes" aria-label="Repères pédagogiques complémentaires">
 {groups.has(lesson)&&<><h4>COMPRENDRE LE GROUPEMENT</h4><svg viewBox="0 0 320 142" role="img" aria-label="Exemple de trois impacts rapprochés et de trois impacts dispersés">
 {[0,1].map(i=><g key={i} transform={`translate(${i*160},0)`}><rect x="8" y="5" width="144" height="110" rx="8" fill="#10263e"/><path d="M 28 15 L 132 15 L 102 105 L 58 105 Z" fill="#e8dfcb" stroke="#b89a52"/>{(i===0?[[75,48],[85,55],[79,65]]:[[45,28],[111,43],[76,93]]).map(([x,y],j)=><circle key={j} cx={x} cy={y} r="5" fill="#a92d35" stroke="#fff"/>)}<text x="80" y="132" textAnchor="middle" fontSize="12" fill="currentColor">{i===0?"Rapprochés":"Dispersés"}</text></g>)}</svg><p>Trois impacts dans une même zone peuvent avoir des dispersions différentes. Schéma de principe, sans mesure réelle.</p></>}
 {labels&&<><h4>COMPARER TES RÉSULTATS</h4><div className="mssVisualCompare">{labels.map(label=><div key={label}><strong>{label}</strong><span>________</span></div>)}</div><p>Relève les valeurs prévues par le protocole. Compare des conditions et des unités identiques lorsque cela s’applique.</p></>}
 </section>;
}
