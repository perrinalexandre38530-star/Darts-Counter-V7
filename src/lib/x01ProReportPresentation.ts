import type { ChallengeExportReport, ChallengeExportMetric } from './challengeResultsExport';

// Translate authored labels at presentation time, never participant names or persisted data.
// Historic French snapshots remain readable; the same projection is used for preview and export.
const EN: Record<string,string> = {
  '9-DARTER manqués':'9-DARTER MISSED',
  'FLÉCHETTES DÉCISIVES':'DECISIVE DARTS','ENJEU':'STAKE','VOLÉES NON OBSERVÉES':'UNOBSERVED VISITS','FINITION SOUS PRESSION':'FINISHING UNDER PRESSURE','PRÉCISION DE FINITION':'FINISHING ACCURACY','1RE FL. %':'FIRST DART %','ADVERSAIRE SUR FINISH %':'OPPONENT ON CHECKOUT %','FIN. 1 FL.':'1-DART FIN.','FIN. 2 FL.':'2-DART FIN.','FIN. 3 FL.':'3-DART FIN.','BUST FIN.':'CHECKOUT BUST','MAX FIN.':'BEST FIN.',
  '+ = minimum confirmé ; catégories imbriquées ; taux absent en cas de données inconnues.':'+ = confirmed minimum; nested categories; no rate when data is unknown.','Pression : un adversaire peut finir en une fléchette.':'Pressure: an opponent can finish in one dart.',
  'ORIGINE':'ORIGIN','Volées historiques vérifiées':'Verified historical visits','Replay historique vérifié':'Verified historical replay',
  'PÉRIMÈTRE ET QUALITÉ DES DONNÉES':'SCOPE AND DATA QUALITY', 'PARAMÈTRE':'PARAMETER', 'VALEUR':'VALUE',
  'RECORDS DU MATCH · MANCHES GAGNÉES':'MATCH RECORDS · WON LEGS', 'CAMP':'SIDE', 'MIN. FL.':'MIN. DARTS', '9 FL.':'9 DARTS', '12 FL.':'12 DARTS', '15 FL.':'15 DARTS', '18 FL.':'18 DARTS', 'ESTIMÉES':'ESTIMATED',
  'BILAN PRO · MATCH':'PRO MATCH SUMMARY', 'PARTICIPANT':'PARTICIPANT', 'FLÉCHETTES':'DARTS', 'BEST VOLÉE':'BEST VISIT',
  'SCORING / FINITION / RÉGULARITÉ':'SCORING / FINISHING / CONSISTENCY', 'ÉCART-TYPE':'STD. DEV.', 'VOLÉES SCORING':'SCORING VISITS','VOLÉES FINISH':'FINISHING VISITS',
  'SORTIES':'CHECKOUTS','SORTIE':'OUT','MOY.':'AVG.','OCCASIONS':'OPPORTUNITIES','TAUX / VOLÉE':'RATE / VISIT',
  'DOUBLES VISÉS — TOUS':'AIMED DOUBLES — ALL','PRÉP. R/T':'SETUP H/A','PRÉP. %':'SETUP %','FIN. R/T':'FINISH H/A','FIN. %':'FINISH %','R/T':'H/A','DOUBLES DE FINITION CONFIRMÉS':'CONFIRMED FINISHING DOUBLES','TENT.':'ATTEMPTS','RÉUSSIS':'HITS','INCONNUS':'UNKNOWN','SCORE TOTAL':'TOTAL SCORE','TAUX':'RATE',
  'DISTRIBUTION DES VOLÉES':'VISIT DISTRIBUTION','RÉPARTITION DES IMPACTS':'HIT DISTRIBUTION','COUVERTURE':'COVERAGE','SECTEUR':'SECTOR',
  'COMPARATIF PAR SET':'SET COMPARISON','COMPARATIF PAR MANCHE':'LEG COMPARISON','RÉSULTATS DES MANCHES':'LEG RESULTS','1ER LANCEUR':'FIRST THROWER','1ER FINISH':'FIRST FINISH','ÉTAT':'STATUS',
  'HISTORIQUE DES CHECKOUTS':'CHECKOUT HISTORY','JOUEUR':'PLAYER','SETS REMPORTÉS':'SETS WON','LEGS REMPORTÉS':'LEGS WON','PTS MARQUÉS':'POINTS SCORED',
  'DÉPART':'START','ENTRÉE':'IN','STATUT':'STATUS','QUALITÉ':'QUALITY','manches enregistrées':'recorded legs',
  'Replay incomplet':'Incomplete replay','Match terminé':'Completed match','Instantané en cours':'Live snapshot','Finish enregistré':'Checkout recorded','En cours':'In progress','Sans finish enregistré':'No checkout recorded','Score total':'Total score',
  'Impacts réellement enregistrés uniquement.':'Recorded hits only.',
  'Phase définie par la possibilité de finir au début de la volée.':'Phase determined by checkout availability at the start of the visit.',
  'Taux par volée avec sortie possible, pas par tentative au double.':'Rate per visit with a possible checkout, not per double attempt.',
  'Taux indisponible si tentatives inconnues ou volées en score total.':'Rate unavailable with unknown attempts or total-score visits.',
  'Nombre exact de fléchettes par manche gagnée ; score total et lancers complétés automatiquement exclus.':'Exact darts per won leg; total-score and automatically padded visits excluded.',
  '* Score total / fléchettes complétées automatiquement : précision limitée':'* Total-score / automatically padded darts: limited accuracy',
};
const label=(v:string)=>Object.prototype.hasOwnProperty.call(EN,v)?EN[v]:v;
function title(v:string){return v.startsWith('DOUBLES VISÉS · ')?'AIMED DOUBLES · '+v.slice('DOUBLES VISÉS · '.length):v.startsWith('IMPACTS PAR SECTEUR · ')?'HITS BY SECTOR · '+v.slice('IMPACTS PAR SECTEUR · '.length):v.startsWith('DOUBLES · ')?'DOUBLES · '+v.slice('DOUBLES · '.length):label(v);}
const decimal=(v:string)=>/^[-+]?\d+,\d+(?:\s*%|\*)?$/.test(v)?v.replace(',','.'):v;
const configMetric=(m:ChallengeExportMetric)=>({...m,label:label(m.label),value:label(m.value)});
export function presentX01ProReport(report:ChallengeExportReport,lang:string):ChallengeExportReport {
  if(lang.toLowerCase().startsWith('fr'))return report;
  // Non-French locales use deterministic English until a dedicated translated export is available.
  const metric=(m:ChallengeExportMetric)=>({...m,label:label(m.label),value:decimal(m.value)});
  return {...report,title:report.title.replace(/ · RAPPORT PRO$/, ' · PRO REPORT'),unit:label(report.unit),
    configSummary:report.configSummary?.map(configMetric),
    players:report.players.map(p=>({...p,metrics:p.metrics.map(metric),headlineMetrics:p.headlineMetrics?.map(metric)})),
    details:report.details?.map(d=>({...d,title:title(d.title),columns:d.columns.map(label),note:d.note?label(d.note):undefined,
      rows:d.rows.map(row=>row.map((v,i)=>{
        if(d.title==='PÉRIMÈTRE ET QUALITÉ DES DONNÉES')return label(v);
        if(d.title==='RÉSULTATS DES MANCHES')return i===3?label(v):v;
        if(d.title==='HISTORIQUE DES CHECKOUTS')return i===3?label(v):v;
        // Only numeric columns; preserve identities, even if a player's name resembles a UI label or number.
        const column=d.columns[i];
        if(column==='PARTICIPANT'||column==='CAMP'||column==='JOUEUR')return v;
        return decimal(v);
      }))})),
  };
}
