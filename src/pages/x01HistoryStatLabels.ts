// X01 history labels: display-only aliases. Do not use these as metric identifiers.
type StatLabelEntry = readonly [string, string, string, string];
const labels: Record<string, StatLabelEntry> = {
  "Sets remportés": ["Sets gagnés", "Sets won", "Nombre de sets remportés.", "Number of sets won."],
  "Legs remportées": ["Legs gagnés", "Legs won", "Nombre total de legs remportés, tous sets confondus.", "Total legs won across all sets."],
  "Score restant moyen": ["Reste moy.", "Avg left", "Moyenne des scores restants au premier checkout de chaque leg, zéro compris pour le vainqueur.", "Average remaining score at the first checkout of each leg, including zero for the winner."],
  "Score restant": ["Reste", "Left", "Score restant à la fin du leg.", "Score remaining at the end of the leg."],
  "Legs gagnés %": ["Legs %", "Legs %", "Pourcentage de legs gagnés parmi les legs terminés et exploitables.", "Percentage of won legs among usable completed legs."],
  "Legs gagnés · équipe %": ["Équipe %", "Team win %", "Pourcentage de legs gagnés par l’équipe.", "Percentage of legs won by the team."],
  "Meilleure série de legs gagnés": ["Série max", "Win streak", "Plus grand nombre de legs remportés consécutivement.", "Longest consecutive run of legs won."],
  "Hold · départ gagné": ["Hold", "Hold", "Legs gagnés en ayant commencé la manche.", "Legs won when throwing first."],
  "Hold %": ["Hold %", "Hold %", "Legs gagnés en commençant, rapportés aux legs commencés.", "Legs won throwing first divided by legs started."],
  "Break · départ adverse gagné": ["Break", "Break", "Legs gagnés alors que l’adversaire a commencé.", "Legs won when the opponent threw first."],
  "Break %": ["Break %", "Break %", "Legs gagnés sur départ adverse, rapportés aux legs commencés par l’adversaire.", "Legs won against the throw divided by legs started by the opponent."],
  "AVG3D": ["AVG3D", "AVG3D", "Moyenne de points par trois fléchettes.", "Points per three darts."],
  "Avg/1D": ["AVG1D", "AVG1D", "Moyenne de points par fléchette.", "Points per dart."],
  "First 9 · AVG3D": ["First 9", "First 9", "Moyenne par trois fléchettes sur les neuf premières fléchettes. * : volées en score total estimées à trois fléchettes. Pour les anciennes archives, la valeur disponible peut être reprise.", "Three-dart average over the first nine darts. *: score-only visits estimated at three darts. Older archives may use the available recorded value."],
  "Best First 9 · points": ["Best 9", "Best 9", "Meilleur total de points sur les neuf premières fléchettes d’un leg. * : estimation à partir de volées en score total.", "Highest nine-dart opening total in a leg. *: estimated from score-only visits."],
  "First 9 archivé · 3 volées": ["First 9 hist.", "First 9 hist.", "Valeur historique conservée sans recalcul.", "Historical value retained without recalculation."],
  "Legs avec First 9": ["Legs First 9", "First 9 legs", "Nombre de legs dont les neuf premières fléchettes sont exploitables.", "Number of legs with usable first nine darts."],
  "Meilleur AVG3D · leg confirmé": ["Best AVG3D", "Best AVG3D", "Meilleure moyenne à trois fléchettes sur un leg dont les lancers sont confirmés.", "Highest three-dart average in a leg with confirmed throws."],
  "AVG3D · legs perdus": ["AVG perdus", "AVG lost", "Moyenne à trois fléchettes sur les legs perdus.", "Three-dart average across lost legs."],
  "AVG3D · scoring": ["AVG scoring", "AVG scoring", "Moyenne à trois fléchettes des volées hors situation de sortie possible.", "Three-dart average on visits without a possible checkout."],
  "AVG3D · finition": ["AVG finish", "AVG finish", "Moyenne à trois fléchettes des volées de finition (sortie possible au début de la volée ou sortie réussie).", "Three-dart average on finishing visits (checkout possible at the start or completed)."],
  "Meilleure descente · fl.": ["Best leg", "Best leg", "Plus petit nombre de fléchettes confirmées pour gagner un leg.", "Fewest confirmed darts used to win a leg."],
  "Moy. fl. / leg gagné": ["Fl./leg gagné", "Darts/win", "Nombre moyen de fléchettes dans les legs gagnés dont les lancers sont confirmés.", "Mean darts used in won legs with confirmed throws."],
  "Legs gagnés · fl. confirmées": ["Gains vérifiés", "Verified wins", "Nombre de legs gagnés avec un nombre de fléchettes confirmé.", "Number of won legs with a confirmed dart count."],
  "Best score": ["Best score", "Best score", "Meilleur score crédité sur une saisie.", "Highest credited score in one entry."],
  "Best visit": ["Best volée", "Best visit", "Plus grand nombre de points crédités en une volée.", "Highest credited points in one visit."],
  "Best CO": ["Best CO", "Best CO", "Plus haute sortie réussie (points).", "Highest successful checkout in points."],
  "Darts": ["Fléchettes", "Darts", "Nombre de fléchettes comptabilisées.", "Number of darts recorded."],
  "Scores saisis": ["Saisies", "Entries", "Nombre de volées enregistrées en saisie de score.", "Number of recorded score entries."],
  "Visits": ["Volées", "Visits", "Nombre de volées comptabilisées.", "Number of visits recorded."],
  "Points": ["Points", "Points", "Total des points crédités.", "Total credited points."],
  "Score/visit": ["Moy. volée", "Avg visit", "Points crédités divisés par le nombre de volées.", "Credited points divided by the number of visits."],
  "Darts→CO": ["Fl. → CO", "Darts → CO", "Nombre de fléchettes jusqu’à la sortie, selon la donnée disponible.", "Darts to finish, as available in the record."],
  "Hi non-CO": ["Best hors CO", "Best non-CO", "Meilleur score enregistré sur une volée sans checkout.", "Highest recorded score on a non-checkout visit."],
  "60–99": ["60–99", "60–99", "Volées de 60 à 99 points.", "Visits scoring 60 to 99 points."],
  "100–139 · Tons": ["100–139", "100–139", "Volées de 100 à 139 points, sans les catégories supérieures.", "Visits scoring 100 to 139, excluding higher bands."],
  "140–179": ["140–179", "140–179", "Volées de 140 à 179 points.", "Visits scoring 140 to 179 points."],
  "180": ["180", "180", "Volées de 180 points.", "Visits scoring 180 points."],
  "Total 100+ (inclusif)": ["100+ total", "100+ total", "Toutes les volées d’au moins 100 points, 140+ et 180 inclus.", "All visits scoring at least 100, including 140+ and 180."],
  "Régularité · écart-type (3 fl. confirmées)": ["Régularité", "Consistency", "Écart-type des scores des volées confirmées de trois fléchettes. Plus bas = plus régulier.", "Standard deviation of confirmed three-dart visit scores. Lower means more consistent."],
  "Bust": ["Bust", "Bust", "Nombre de volées annulées par un dépassement ou une sortie invalide selon les règles.", "Number of visits voided by an overshoot or invalid finish under the rules."],
  "Bust %": ["Bust %", "Bust %", "Nombre de volées annulées (busts) divisé par le nombre total de volées.", "Bust visits divided by the total number of visits."],
  "Miss hits": ["Miss", "Miss", "Nombre de fléchettes manquées.", "Number of missed darts."],
  "Miss %": ["Miss %", "Miss %", "Part des fléchettes manquées.", "Share of missed darts."],
  "Singles hits": ["Simples", "Singles", "Nombre d’impacts dans les simples.", "Number of single hits."],
  "Singles %": ["Simples %", "Singles %", "Part des fléchettes touchant un simple.", "Share of darts hitting a single."],
  "Double hits": ["Doubles", "Doubles", "Nombre d’impacts dans les doubles, pas uniquement en finition.", "Number of double hits, not just finishing doubles."],
  "Dbl %": ["Doubles %", "Doubles %", "Part des fléchettes touchant un double, distincte du taux de checkout au double.", "Share of darts hitting a double, distinct from double checkout success."],
  "Triples hits": ["Triples", "Triples", "Nombre d’impacts dans les triples.", "Number of triple hits."],
  "Trpl %": ["Triples %", "Triples %", "Part des fléchettes touchant un triple.", "Share of darts hitting a triple."],
  "Bull 25 hits": ["BULL25", "BULL25", "Nombre d’impacts dans le bull extérieur (25 points).", "Number of outer bull hits (25 points)."],
  "Bull 25 %": ["BULL25 %", "BULL25 %", "Part des fléchettes dans le bull extérieur.", "Share of darts hitting the outer bull."],
  "DBull 50 hits": ["BULL50", "BULL50", "Nombre d’impacts dans le bull intérieur (50 points).", "Number of inner bull hits (50 points)."],
  "DBull 50 %": ["BULL50 %", "BULL50 %", "Part des fléchettes dans le bull intérieur.", "Share of darts hitting the inner bull."],
  "Tentatives doubles": ["Tent. D", "D attempts", "Tentatives de doubles de finition confirmées.", "Confirmed finishing-double attempts."],
  "Doubles réussis": ["D réussis", "D hits", "Doubles de finition réussis parmi les tentatives confirmées.", "Successful finishing doubles among confirmed attempts."],
  "Tentatives non qualifiées": ["D inconnus", "D unknown", "Lancers de finition dont l’intention de viser un double n’est pas confirmée.", "Finishing throws without confirmed double-target intent."],
  "Volées score total / saisie": ["Score seul", "Score only", "Volées saisies en score total, sans détail des impacts.", "Score-only visits without individual dart hits."],
  "Réussite doubles": ["Réussite D %", "D success %", "Doubles de finition réussis rapportés aux tentatives confirmées ; indisponible si le taux ne peut pas être établi.", "Successful finishing doubles divided by confirmed attempts; unavailable when the rate cannot be established."],
  "Checkout moyen": ["CO moyen", "Avg CO", "Moyenne des points des sorties réussies.", "Average points of successful checkouts."],
  "Checkouts 100+": ["CO 100+", "CO 100+", "Nombre de sorties réussies d’au moins 100 points.", "Number of successful checkouts of at least 100 points."],
  "Sorties / occasions": ["CO / occ.", "CO / chances", "Sorties réussies sur les volées avec une possibilité de sortie.", "Successful checkouts out of visits with a checkout opportunity."],
  "Réussite · volées de sortie": ["CO volées %", "Visit CO %", "Pourcentage de réussite des volées de sortie exploitables.", "Success rate of usable checkout visits."],
  "Sorties sous pression": ["CO pression", "Pressure CO", "Sorties réussies / occasions lorsque l’adversaire peut également sortir.", "Successful checkouts / opportunities when an opponent can also finish."],
  "Réussite sous pression %": ["Pression %", "Pressure %", "Taux de réussite des volées de sortie sous pression.", "Checkout visit success rate under pressure."],
  "CO": ["Tent. CO", "CO attempts", "Tentatives de checkout comptabilisées par les statistiques existantes (volées avec sortie possible dans le replay).", "Checkout attempts in the existing stats (visits with a possible finish in replay)."],
  "CO hits": ["CO réussis", "CO hits", "Nombre de checkouts réussis comptabilisés.", "Number of recorded successful checkouts."],
  "CO %": ["CO %", "CO %", "Taux de réussite des checkouts selon les compteurs historiques. Ne mesure pas forcément les lancers individuels au double.", "Checkout success rate from historical counters. Does not necessarily measure individual double attempts."],
  "Darts CO": ["Fl. CO", "CO darts", "Total des fléchettes jouées dans les volées de finition (sortie possible ou réussie), distinct des lancers intentionnels au double.", "All darts thrown in finishing visits (possible or successful checkout), distinct from intentional attempts at doubles."],
  "Miss": ["Miss", "Miss", "Nombre de fléchettes manquées.", "Number of missed darts."],
  "Singles": ["Simples", "Singles", "Nombre d’impacts dans les simples.", "Number of single hits."],
  "Doubles": ["Doubles", "Doubles", "Nombre d’impacts dans les doubles, pas uniquement en finition.", "Number of double hits, not just finishing doubles."],
  "Triples": ["Triples", "Triples", "Nombre d’impacts dans les triples.", "Number of triple hits."],
  "1/2 BULL": ["BULL25", "BULL25", "Nombre d’impacts dans le bull extérieur (25 points).", "Number of outer bull hits (25 points)."],
  "1/2 BULL %": ["BULL25 %", "BULL25 %", "Part des fléchettes dans le bull extérieur.", "Share of darts hitting the outer bull."],
  "BULL": ["BULL50", "BULL50", "Nombre d’impacts dans le bull intérieur (50 points).", "Number of inner bull hits (50 points)."],
  "BULL %": ["BULL50 %", "BULL50 %", "Part des fléchettes dans le bull intérieur.", "Share of darts hitting the inner bull."],
};

// All decisive metrics use the same compact labels and glossary as existing rows.
for (const level of ["leg", "set", "match"]) {
  for (const [prefix, fr, en] of [["Fl.", "Fl.", "Darts"], ["Doubles", "D.", "Doubles"]]) {
    const subject = prefix === "Fl." ? "fléchettes de finition" : "doubles de finition";
    const subjectEn = prefix === "Fl." ? "finishing darts" : "finishing doubles";
    labels[`${prefix} ${level} tentées`] = [`${fr} ${level} tent.`, `${en} ${level} att.`, `Tentatives confirmées de ${subject} pour gagner le ${level}. + indique un minimum confirmé ; la couleur compare uniquement ces minima, pas les totaux réels. Une tentative peut compter à plusieurs niveaux.`, `Confirmed ${subjectEn} attempts to win the ${level}. + is a verified minimum; highlighting compares only these minimums, not actual totals. Levels may overlap.`];
    labels[`${prefix} ${level} réussies`] = [`${fr} ${level} réuss.`, `${en} ${level} hit`, `Nombre de ${subject} réussis pour gagner le ${level}.`, `Successful ${subjectEn} to win the ${level}.`];
    labels[`${prefix} ${level} %`] = [`${fr} ${level} %`, `${en} ${level} %`, "Réussites / tentatives confirmées. — si les données ne permettent pas un taux exact.", "Successes / attempts. — when an exact rate cannot be established."];
  }
  labels[`Série doubles ${level} max`] = [`Série D. ${level}`, `D streak ${level}`, "Meilleure série de doubles décisifs réussis. Une tentative ratée interrompt la série ; + indique un minimum confirmé ; la couleur compare uniquement les minima.", "Longest successful finishing-double streak. A failed attempt breaks it; + is a verified minimum; highlighting compares only minimums."];
}
labels["Série doubles actuelle"] = ["Série D. actuelle", "Current D streak", "Série actuelle de doubles de finition réussis sans échec.", "Current finishing-double streak without a failed attempt."];
labels["Série de legs actuelle · équipe"] = ["Série équipe actuelle", "Current team streak", "Legs gagnés consécutivement par l’équipe, indépendamment du finisseur.", "Consecutive team leg wins regardless of the finishing player."];
labels["Série de legs actuelle"] = ["Série legs actuelle", "Current leg streak", "Nombre de legs remportés consécutivement en fin de périmètre.", "Consecutive legs won at the end of the scope."];
for (const [key, fr, en, detail, detailEn] of [
  ["Fl. sous pression", "Fl. pression", "Pressure darts", "Fléchettes décisives sous pression.", "Decisive darts under pressure."],
  ["Adversaire sur finish", "Adv. sur finish", "Opponent on out", "Fléchettes de finition lorsque l’adversaire peut sortir.", "Finishing darts while an opponent is on a checkout."],
  ["Première fl. de finish", "1re fl. finish", "First finish dart", "Tentative décisive à la première fléchette de la volée.", "Decisive attempt at the first dart of a visit."],
]) {
  labels[key+" (R/T)"]=[fr+" R/T",en+" H/A",detail+" Réussies/tentées ; + = minimum confirmé.",detailEn+" Hits/attempts; + = verified minimum."];
  labels[key+" %"]=[fr+" %",en+" %",detail+" Taux exact uniquement.",detailEn+" Exact rate only."];
}
for (const n of [1,2,3]) labels[`Finish en ${n} fl.`]=[`Finish ${n} fl.`,`Finish ${n} d.`,`Sorties réussies en ${n} fléchette(s) dans la volée.`,`Checkouts completed in ${n} dart(s) in the visit.`];
labels["Bust sur finish possible"]=["Bust en finish","Checkout bust","Volées BUST alors qu'une sortie était possible.","Bust visits when a checkout was possible."];
labels["Max checkout sous pression"]=["Max CO pression","Max pressure CO","Plus haute sortie réussie sous pression.","Highest successful checkout under pressure."];

labels["BIG FISH · 170"]=["Big Fish · 170","Big Fish · 170","Finish 170 confirmé ; + = minimum observé.","Confirmed 170 checkout; + = observed minimum."];
labels["9-DARTER"]=["9-darter","9-darter","501 Double Out gagné en neuf fléchettes réelles.","501 Double Out won in nine physical darts."];
labels["9-DARTER manqués"]=["9D manqués","9D missed","Tentatives réelles de 9-darter manquées.","Actual failed nine-darter attempts."];
export function x01HistoryStatLabel(key: string, lang: string = "fr") {
  const fr = lang.toLowerCase().startsWith("fr");
  const i = fr ? 0 : 1;
  const entry = Object.prototype.hasOwnProperty.call(labels, key) ? labels[key] : undefined;
  if (entry) return { short: entry[i], title: entry[i], detail: entry[i + 2], known: true };
  if(key.startsWith("Fl. · "))return {short:key,title:key,detail:fr?"Fléchettes jouées par le vainqueur de ce leg.":"Darts thrown by the winner of this leg.",known:true};
  const threshold = /^Legs gagnés ≤ (\d+) fl\.$/.exec(key);
  if (threshold) {
    const n = threshold[1];
    return { short: fr ? `Legs ≤${n} fl.` : `Legs ≤${n} d.`, title: fr ? `Legs gagnés en ${n} fléchettes ou moins` : `Legs won in ${n} darts or fewer`, detail: fr ? `Nombre de legs gagnés en ${n} fléchettes ou moins. Seuil cumulatif : les legs plus courts sont inclus.` : `Number of legs won in ${n} darts or fewer. Includes all shorter legs.`, known: true };
  }
  const set = /^Set (\d+) · First 9$/.exec(key);
  if (set) return { short: `S${set[1]} · First 9`, title: `Set ${set[1]} · First 9`, detail: fr ? `Moyenne à trois fléchettes des neuf premières fléchettes des legs confirmés du set ${set[1]}.` : `Three-dart average over the first nine darts of confirmed legs in set ${set[1]}.`, known: true };
  return { short: key, title: key, detail: "", known: false };
}

// One shared glossary, including dynamic labels used by this match.
export function x01HistoryStatLegend(lang: string = "fr", setNumbers: readonly number[] = []) {
  const keys = [
    ...Object.keys(labels),
    ...[9, 12, 15, 18].map(n => `Legs gagnés ≤ ${n} fl.`),
    ...setNumbers.map(n => `Set ${n} · First 9`),
  ];
  const unique = new Map<string, ReturnType<typeof x01HistoryStatLabel>>();
  for (const key of keys) {
    const info = x01HistoryStatLabel(key, lang);
    if (info.known) unique.set(JSON.stringify([info.short, info.detail]), info);
  }
  return [...unique.values()].sort((a, b) => a.short.localeCompare(b.short, lang.toLowerCase().startsWith("fr") ? "fr" : "en", { numeric: true }));
}
