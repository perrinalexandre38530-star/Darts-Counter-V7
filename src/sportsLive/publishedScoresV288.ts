/** Explicit, dated results checked on 2026-12-07. Small offline archive, NOT a live feed.
 * Shared by client and worker so an old Pages deployment cannot hide the known results.
 * Only factual scores, match identities and original provenance are retained. */
import type {DartsLiveResult,DartsCompetitionMeta} from '../dartsLive/types';
import {sourceMatches,sourceTextKey} from './sourceResultsKey';
import {belongsToSport} from './sportIsolation';
import {hasCompleteResult,isEditorialRecord} from './liveDataQuality';
export const VERIFIED_ON='2026-12-07';
export type PublishedFilters={q?:string;year?:string;competition?:string;country?:string;level?:string;source?:string;playerId?:string};
export type ScoreTuple=readonly [string,number,number,string];
const PDC_FINAL='https://store.pdc.tv/news/2026/november/29/Schindler-wins-landmark-Players-Championship-Finals-title/';
const PDC_DAY2='https://store.pdc.tv/news/2026/november/28/Clayton-dumps-out-Humphries-to-set-up-Van-Gerwen-clash/';
const PDC_SLAM='https://store.pdc.tv/news/2026/november/22/Price-powers-fourth-grand-slam-title-wolverhampton/';
const FFP='https://prono-petanque.com/competition/championnat-du-monde-2026-a-khon-kaen-thailande';
const OISE='https://www.petanqueland.fr/ca/cdc-open-oise-2026-quarts-finale-resultats-beauvais/';
const FFTT='https://www.fftt.com/actualites/pro-a-pro-b/hennebont-stoppe-roanne-rouen-reste-imbattable/';
const CLUB='https://pontarlierping.fr/phase-1/';
const flags:Record<string,string>={'Madagascar':'MG','France':'FR','Thaïlande':'TH','Burkina Faso':'BF','Comores':'KM','Sénégal':'SN','Côte d’Ivoire':'CI','Belgique':'BE','Algérie':'DZ','Tunisie':'TN','Luxembourg':'LU','Mauritanie':'MR','Espagne':'ES','Bénin':'BJ','Indonésie':'ID','Italie':'IT'};
const norm=sourceTextKey;
export function publishedKey(row:DartsLiveResult):string {
 const participants=[`${norm(row.winner?.name)}:${row.winner?.score}`,`${norm(row.loser?.name)}:${row.loser?.score}`].sort();
 return JSON.stringify([norm(row.competition),String(row.playedOn||'').slice(0,10),norm(row.round),...participants]);
}
function hash(s:string){let n=2166136261;for(let i=0;i<s.length;i++)n=Math.imul(n^s.charCodeAt(i),16777619);return (n>>>0).toString(36);}
export function publishedRow(sport:string,competition:string,playedOn:string|null,round:string,sourceName:string,sourceUrl:string,meta:DartsCompetitionMeta,score:ScoreTuple,snapshot=false):DartsLiveResult{
 const [a,x,y,b]=score;const sides=[{name:a,score:x,...(sport==='petanque'&&flags[a]?{countryCode:flags[a]}:{})},{name:b,score:y,...(sport==='petanque'&&flags[b]?{countryCode:flags[b]}:{})}];
 const row:DartsLiveResult={id:'',competition,playedOn,round,sourceName,sourceUrl,competitionMeta:meta,winner:sides[y>x?1:0],loser:sides[y>x?0:1],raw:{sport},...(snapshot?{verifiedArchiveOn:VERIFIED_ON}:{})};
 row.id=`published-${sport}-${hash(publishedKey(row))}`;return row;
}
const PRO:DartsCompetitionMeta={countryCode:'GB',level:'pro',family:'continental'};
const WORLD:DartsCompetitionMeta={countryCode:'TH',level:'elite',family:'world',regionLabel:'Khon Kaen'};
const FRPRO:DartsCompetitionMeta={countryCode:'FR',level:'pro',family:'domestic_league',tier:'Pro A'};
const LOCAL:DartsCompetitionMeta={countryCode:'FR',level:'amateur',family:'regional',regionLabel:'Oise'};
const CLUBMETA:DartsCompetitionMeta={countryCode:'FR',level:'grassroots',family:'youth',regionLabel:'Doubs'};
function make(sport:string,competition:string,day:string,round:string,sourceName:string,url:string,meta:DartsCompetitionMeta,rows:ScoreTuple[]){return rows.map(r=>publishedRow(sport,competition,day,round,sourceName,url,meta,r,true));}
const pc='PDC Players Championship Finals 2026',gs='PDC Grand Slam of Darts 2026',world='Championnat du monde de pétanque · Triplettes messieurs 2026';
const archived:Record<string,DartsLiveResult[]>={
 darts:[
  ...make('darts',pc,'2026-11-29','Finale','PDC',PDC_FINAL,PRO,[['Martin Schindler',11,8,'Kevin Doets']]),
  ...make('darts',pc,'2026-11-29','Demi-finales','PDC',PDC_FINAL,PRO,[['Martin Schindler',11,8,'Tommy Morris'],['Kevin Doets',11,9,'Michael van Gerwen']]),
  ...make('darts',pc,'2026-11-29','Quarts de finale','PDC',PDC_FINAL,PRO,[['Martin Schindler',10,7,'Niels Zonneveld'],['Tommy Morris',10,6,'Stephen Bunting'],['Michael van Gerwen',10,8,'Jonny Clayton'],['Kevin Doets',10,5,'Mickey Mansell']]),
  ...make('darts',pc,'2026-11-28','2e tour','PDC',PDC_DAY2,PRO,[['Niels Zonneveld',6,3,'Michael Smith'],['Gabriel Clemens',6,3,'Henry Coates'],['Beau Greaves',6,4,'Rob Owen'],['Chris Dobey',6,2,'Joe Cullen'],['Michael van Gerwen',6,2,'Darius Labanauskas'],['Luke Humphries',6,3,'Damon Heta'],['Stephen Bunting',6,2,'Luke Woodhouse'],['Jonny Clayton',6,4,'Danny Noppert'],['Kim Huybrechts',6,3,'Bradley Brooks'],['Mickey Mansell',6,5,'Karel Sedlacek'],['Kevin Doets',6,3,'Justin Hood'],['Martin Schindler',6,5,'Cameron Menzies'],['Tommy Morris',6,5,'James Hurrell'],['Sebastian Bialecki',6,4,'Jeffrey de Graaf'],['Maik Kuivenhoven',6,4,'Dirk van Duijvenbode'],['Ryan Searle',6,3,'Jermaine Wattimena']]),
  ...make('darts',pc,'2026-11-28','3e tour','PDC',PDC_DAY2,PRO,[['Niels Zonneveld',10,6,'Beau Greaves'],['Michael van Gerwen',10,3,'Chris Dobey'],['Jonny Clayton',10,9,'Luke Humphries'],['Tommy Morris',10,7,'Ryan Searle'],['Mickey Mansell',10,7,'Kim Huybrechts'],['Martin Schindler',10,9,'Gabriel Clemens'],['Stephen Bunting',10,9,'Sebastian Bialecki'],['Kevin Doets',10,7,'Maik Kuivenhoven']]),
  ...make('darts','PDC World Youth Championship 2026','2026-11-29','Finale','PDC',PDC_FINAL,{countryCode:'GB',family:'youth',age:'Jeunes'},[['Cam Crabtree',6,4,'Jan Schmidt']]),
  ...make('darts',gs,'2026-11-22','Finale','PDC',PDC_SLAM,PRO,[['Gerwyn Price',16,11,'Gian van Veen']]),
  ...make('darts',gs,'2026-11-22','Demi-finales','PDC',PDC_SLAM,PRO,[['Gerwyn Price',16,13,'Kevin Doets'],['Gian van Veen',16,11,'Michael van Gerwen']]),
 ],
 petanque:[
  ...make('petanque',world,'2026-11-24','Finale','Prono Pétanque',FFP,WORLD,[['Madagascar',13,9,'France']]),
  ...make('petanque',world,'2026-11-24','Demi-finales','Prono Pétanque',FFP,WORLD,[['France',13,12,'Thaïlande'],['Madagascar',13,6,'Burkina Faso']]),
  ...make('petanque',world,'2026-11-23','Quarts de finale','Prono Pétanque',FFP,WORLD,[['Thaïlande',13,7,'Comores'],['Madagascar',13,12,'Sénégal'],['Burkina Faso',13,10,'Côte d’Ivoire'],['France',13,6,'Belgique']]),
  ...make('petanque',world,'2026-11-23','Huitièmes de finale','Prono Pétanque',FFP,WORLD,[['Madagascar',13,0,'Algérie'],['Côte d’Ivoire',13,10,'Tunisie'],['Thaïlande',13,1,'Luxembourg'],['Burkina Faso',13,8,'Mauritanie'],['Sénégal',13,4,'Espagne'],['Comores',13,8,'Bénin'],['France',13,2,'Indonésie'],['Belgique',13,9,'Italie']]),
  ...make('petanque','CDC Open de l’Oise · D1 2026','2026-11-07','Quarts de finale · score clubs','PétanqueLand',OISE,{...LOCAL,tier:'D1'},[['Chambly 1',22,2,'Pétanque Nanteuillaise 3010 1'],['Breuil le Vert 1',26,10,'Saint Leu d’Esserent 1'],['Pont Sainte Maxence 2',22,14,'Noailles 1'],['Entente Beauvaisienne 2',26,10,'Formerie 1']]),
  ...make('petanque','CDC Open de l’Oise · D2 2026','2026-11-07','Quarts de finale · score clubs','PétanqueLand',OISE,{...LOCAL,tier:'D2'},[['Verberie 1',22,14,'Plessis Lagny 1'],['Lamorlaye',22,2,'Entente Beauvaisienne 4'],['Grandvilliers',22,14,'M&M Pétanque 1'],['Breuil le Vert 5',24,12,'Hermes 1']]),
  ...make('petanque','CDC Open de l’Oise · D3 2026','2026-11-07','Quarts de finale · score clubs','PétanqueLand',OISE,{...LOCAL,tier:'D3'},[['Feuquières',22,14,'Villers Sous Saint Leu 2'],['Noailles 2',30,6,'M&M Pétanque 2'],['Milly sur Thérain',36,0,'Andeville'],['Saint Maximin 2',30,6,'Entente Beauvaisienne 5']]),
 ],
 pingpong:[
  ...make('pingpong','Pro A Messieurs · France 2026-2027','2026-11-10','Journée 5','FFTT',FFTT,FRPRO,[['Hennebont',3,0,'Roanne'],['SPO Rouen',3,1,'Thorigné-Fouillard'],['Bruille',3,1,'Nîmes-Montpellier'],['Saint-Denis',3,1,'La Romagne'],['Angers',3,1,'Chartres']]),
  ...make('pingpong','Championnat jeunes du Doubs · Cadets 2026-2027','2026-12-05','Tour 5','CA Pontarlier Tennis de Table',CLUB,CLUBMETA,[['Roche-Besançon 2',8,2,'CAPTT 2']]),
  ...make('pingpong','Championnat jeunes du Doubs · Cadets 2026-2027','2026-11-28','Tour 4','CA Pontarlier Tennis de Table',CLUB,CLUBMETA,[['Ornans 1',9,1,'CAPTT 2']]),
  ...make('pingpong','Championnat jeunes du Doubs · Cadets 2026-2027','2026-11-21','Tour 3','CA Pontarlier Tennis de Table',CLUB,CLUBMETA,[['CAPTT 2',8,2,'Ornans 2']]),
  ...make('pingpong','Championnat jeunes du Doubs · Cadets 2026-2027','2026-11-07','Tour 2','CA Pontarlier Tennis de Table',CLUB,CLUBMETA,[['CAPTT 2',7,3,'Pouilley-les-Vignes 2']]),
  ...make('pingpong','Championnat jeunes du Doubs · Juniors 2026-2027','2026-12-05','Tour 3 reporté','CA Pontarlier Tennis de Table',CLUB,CLUBMETA,[['Roche-Besançon 1',9,1,'CAPTT 1']]),
  ...make('pingpong','Championnat jeunes du Doubs · Juniors 2026-2027','2026-11-21','Tour 4','CA Pontarlier Tennis de Table',CLUB,CLUBMETA,[['CAPTT 1',10,0,'Thise 1']]),
  ...make('pingpong','Championnat jeunes du Doubs · Juniors 2026-2027','2026-11-28','Tour 5','CA Pontarlier Tennis de Table',CLUB,CLUBMETA,[['ATT Thise 1',6,4,'CAPTT 1']]),
  ...make('pingpong','Championnat jeunes du Doubs · Juniors 2026-2027','2026-10-17','Tour 1','CA Pontarlier Tennis de Table',CLUB,CLUBMETA,[['CAPTT 1',5,5,'Montferrand 1']]),
 ]
};
export function matchesPublished(row:DartsLiveResult,filters:PublishedFilters){
 if(filters.playerId)return false;
 const meta=row.competitionMeta;
 return sourceMatches(row.sourceName,filters.source)&&(!filters.year||String(row.playedOn||'').startsWith(filters.year))&&(!filters.competition||norm(row.competition).includes(norm(filters.competition)))&&(!filters.q||norm([row.competition,row.round,row.winner.name,row.loser.name,row.sourceName].join(' ')).includes(norm(filters.q)))&&(!filters.country||meta?.countryCode===filters.country)&&(!filters.level||meta?.level===filters.level);
}
export function verifiedPublishedScores(sport:string,filters:PublishedFilters={},now=Date.now()):DartsLiveResult[]{
 return (archived[sport]||[]).filter(r=>!!r.playedOn&&Date.parse(r.playedOn)<=now&&matchesPublished(r,filters)).map(r=>({...r,winner:{...r.winner},loser:{...r.loser},competitionMeta:{...r.competitionMeta}}));
}
/** Prefer an actual fresh row to a bundled archive entry; preserve every distinct match. */
export function mergePublishedScores(sport:string,primary:DartsLiveResult[],extra:DartsLiveResult[]=[]):DartsLiveResult[]{
 const seen=new Set<string>(),ids=new Set<string>();const out:DartsLiveResult[]=[];
 for(const row of [...primary,...extra].sort((a,b)=>Number(!!a.verifiedArchiveOn)-Number(!!b.verifiedArchiveOn))){
  if(!belongsToSport(row,sport)||!hasCompleteResult(row)||isEditorialRecord(row))continue;
  const id=`${row.sourceName}:${row.id}`,key=publishedKey(row);
  if(ids.has(id)||(row.verifiedArchiveOn&&seen.has(key)))continue;ids.add(id);seen.add(key);out.push(row);
 }
 return out;
}
