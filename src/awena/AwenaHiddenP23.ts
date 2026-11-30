// Public rules only. Never accept a game state, target, history or secret payload.
const RULES: Record<string, readonly [string,string]> = {
  codebreaker: ['Déduis le code à partir des retours exacts et déplacés.', 'Un secteur exact est à la bonne position (100 points) ; un secteur déplacé est présent ailleurs (30 points). Le code est déverrouillé lorsque toutes les positions sont exactes. Les répétitions dépendent de la configuration.'],
  demineur: ['Ouvre les cases sûres en utilisant les indices voisins.', 'La grille comporte 20 secteurs. Une mine retire des PV ; une case sûre rapporte 10 points. Le scanner Bull ouvre des cases sûres si activé ; le DBULL ajoute une case à la capacité du scanner. À zéro PV, le joueur est éliminé.'],
  face_mystere: ['Identifie le suspect en croisant les indices affichés.', 'Une accusation incorrecte écarte le suspect et peut révéler de nouveaux critères : parité, moitié, nombre premier, multiples de 3 ou 5, zone. Une accusation correcte termine la partie.'],
  colin_maillard: ['Mémorise la séquence affichée puis reproduis-la dans l’ordre.', 'Chaque secteur correct avance une étape et rapporte 25 points. Une erreur conserve la progression en facile, recule d’une étape en normal et ramène au début en difficile. La séquence complète donne la victoire.'],
  luciole: ['Mémorise le secteur pendant son flash puis touche-le sans aide.', 'Un impact numéroté conforme capture une luciole : simple 60 points, double 80, triple 100. Une seule capture par volée. Une erreur peut faire reculer selon la configuration. Atteins le nombre de captures demandé.'],
  golden_dart: ['Trouve la cible dorée en utilisant les indices déjà affichés.', 'Une erreur sur un secteur numéroté peut donner des indices de plage, parité, direction ou divisibilité par 5. Une capture vaut 120/200/300 points en S/D/T. Une seule capture par volée ; les indices repartent à zéro à la capture suivante.'],
  mafia: ['Respecte la phase Nuit/Jour et les indications publiques de ton plateau.', 'La nuit, les rôles ont des actions différentes : attaque, enquête, protection ou vigilance. Le jour, les impacts deviennent des votes pondérés. Les citoyens cherchent à éliminer la Mafia ; la Mafia cherche à atteindre la parité avec les citoyens. Les rôles et résultats privés restent secrets.'],
};
export function hiddenGuide(id: string) { return Object.prototype.hasOwnProperty.call(RULES,id) ? RULES[id] : undefined; }
export function hiddenSettings(id:string, options: Record<string,unknown> = {}, difficulty?:string): string {
  const fields: Record<string, readonly [string,string,number,number][]> = {
    codebreaker:[['codeLength','Longueur du code',2,3]], demineur:[['mineCount','Nombre de mines',2,9],['scannerStrength','Force du scanner',0,3],['mineDamage','Dégâts par mine',10,100]], face_mystere:[['cluesPerMiss','Indices par erreur',1,2]], colin_maillard:[['sequenceLength','Longueur de la séquence',3,10]], luciole:[['wrongPenalty','Recul par erreur',0,2]], golden_dart:[['cluesPerMiss','Indices par erreur',1,3]], mafia:[['nightDamage','Dégâts nocturnes par touche',20,90],['medicShield','Protection médicale',1,3],['dayVoteMultiplier','Multiplicateur des votes',1,3]]
  };
  const lines = (fields[id] || []).flatMap(([key,label,min,max]) => { const v=options[key]; return typeof v==='number' && Number.isFinite(v) && v>=min && v<=max ? [`${label} : ${v}.`] : []; });
  if(id==='codebreaker' && typeof options.allowRepeats==='boolean') lines.push(`Répétitions : ${options.allowRepeats?'autorisées':'interdites'}.`);
  if(id==='colin_maillard' && (difficulty==='easy'||difficulty==='normal'||difficulty==='hard')) lines.push(`Difficulté : ${difficulty==='easy'?'facile':difficulty==='normal'?'normale':'difficile'}.`);
  return lines.join(' ');
}
