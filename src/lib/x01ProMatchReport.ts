import { x01ReportFormat } from "./x01ReportComparison";
import { achievementsFromLegs, countAchievementEvents } from './x01v3/x01Achievements';
import { buildX01FinishPressure, type FinishCounts } from "./x01FinishPressure";
import type { X01ConfigV3, X01MatchStateV3 } from '../types/x01v3';
import { isX01OnlineRecord } from './x01OnlinePro';
import type { ChallengeExportReport, ChallengeExportSection, ChallengeExportPlayer } from './challengeResultsExport';
import { supportsX01ProEntry, isEstimatedX01Visit, buildFloatingStats, summarizeFloatingVisits, summarizeOpeningNine, summarizeDoubleAttempts, summarizeAimedDoubles, summarizeHoldBreak, summarizeProPerformance, type StatsDart, type StatsLeg, type StatsVisit } from './x01FloatingStats';

type Model = ReturnType<typeof buildFloatingStats>;
export type X01ProMatchReportV1 = { version: 1; incomplete: boolean; estimated: boolean; report: ChallengeExportReport };
const fmt = (value: number | null | undefined, decimal = false) => value == null || !Number.isFinite(value) ? '—' : decimal ? value.toFixed(2).replace('.', ',') : String(value);
const pct = (value: number | null) => value == null ? '—' : `${value.toFixed(1).replace('.', ',')} %`;
const metric = (label: string, value: string) => ({label, value});
const hitLabel = (d: StatsDart) => !d.segment || !d.multiplier ? 'MISS' : d.segment === 25 ? (d.multiplier === 2 ? 'BULL50' : 'BULL25') : `${['','S','D','T'][d.multiplier]}${d.segment}`;

/** Exact winning-leg milestones only. A score-total replay cannot establish a dart-count record. */
export function exactWinningLegRecords(legs: StatsLeg[], sideId: string, incomplete: boolean, uncertain: (v: StatsVisit)=>boolean = isEstimatedX01Visit) {
  if (incomplete) return null;
  const won = legs.filter(l => l.visits.find(v=>v.finish)?.sideId === sideId);
  const exact = won.filter(l => !l.visits.some(v=>v.sideId===sideId && uncertain(v)))
    .map(l=>l.visits.filter(v=>v.sideId===sideId).reduce((sum,v)=>sum+v.darts.length,0));
  return {best: exact.length ? Math.min(...exact) : null, exact: [9,12,15,18].map(n=>exact.filter(d=>d===n).length), excluded: won.length-exact.length};
}

/** Compact, read-only archive projection. No media or replay duplication. */
export function buildX01ProMatchReport(config: X01ConfigV3, state: X01MatchStateV3, model: Model, date = new Date().toISOString(), raw: any[] = []): X01ProMatchReportV1 | undefined {
  // Restricted-entry replays are only supported for versioned engine rules.
  // Do not publish a derived report from a replay with unsupported entry rules.
  if (!supportsX01ProEntry(config.inMode, config.entryRulesVersion) || !model.sides.length) return undefined;
  const {legs, sides} = model;
  // A gap in a replay can leave the current score correct but invalidate earlier records.
  const gap = legs.some((l,i)=>i===0 ? l.set!==1||l.leg!==1 : l.set===legs[i-1].set ? l.leg!==legs[i-1].leg+1 : l.set!==legs[i-1].set+1||l.leg!==1)
    || legs.some(l=>!l.current&&!l.visits.some(v=>v.finish));
  const incomplete = model.incomplete || gap;
  const uncertain=(v:StatsVisit)=>isEstimatedX01Visit(v) || (v.rawIndices||[]).some(i=>raw[i]?.autoFilled||raw[i]?.missingAsMiss||raw[i]?.source==='missing_dart_miss');
  const visits = legs.flatMap(l=>l.visits);
  if (!visits.length) return undefined;
  const estimated = visits.some(uncertain);
  const names = new Map(config.players.map(p=>[p.id,p.name]));
  const sideNames = new Map(sides.map(s=>[s.id,s.name]));
  const teams = config.gameMode === 'teams';
  const subjects = [...sides.map(s=>({id:s.id,name:s.name,side:true,accept:(v:StatsVisit)=>v.sideId===s.id})),
    ...(teams ? config.players.map(p=>({id:p.id,name:p.name,side:false,accept:(v:StatsVisit)=>v.playerId===p.id})) : [])];
  const estimate = (s: ReturnType<typeof summarizeFloatingVisits>, value: number|null, decimal=false) => fmt(value,decimal)+(value!=null&&s.estimated?'*':'');
  const known = (s: ReturnType<typeof summarizeFloatingVisits>, value:number) => s.knownDarts ? String(value) : '—';
  const scopeRow = (scope: StatsLeg[], accept:(v:StatsVisit)=>boolean) => {
    const list = scope.flatMap(l=>l.visits).filter(accept);
    const s = summarizeFloatingVisits(list,config.outMode), f9 = summarizeOpeningNine(scope,accept);
    return [fmt(s.points),estimate(s,s.darts),estimate(s,s.avg,true),fmt(f9.avg,true)+(f9.avg!=null&&f9.estimated?'*':''),fmt(s.finishes),s.finishes?fmt(s.bestFinish):'—'];
  };
  const details: ChallengeExportSection[] = [];
  const summaryRows: string[][] = [], phaseRows:string[][]=[], finishRows:string[][]=[], doubleRows:string[][]=[], hitRows:string[][]=[], distributionRows:string[][]=[],aimedRows:string[][]=[];
  for (const subject of subjects) {
    const own=visits.filter(subject.accept);
    const s=summarizeFloatingVisits(own,config.outMode), pro=summarizeProPerformance(own,config.outMode);
    const f9=summarizeOpeningNine(legs,subject.accept), doubles=summarizeDoubleAttempts(own,config.outMode);
    const name=teams?`${subject.side?'ÉQ.':'J.'} ${subject.name}`:subject.name;
    summaryRows.push([name,fmt(s.points),estimate(s,s.darts),estimate(s,s.avg,true),fmt(f9.avg,true)+(f9.avg!=null&&f9.estimated?'*':''),s.visits?fmt(s.best):'—']);
    phaseRows.push([name,estimate(pro.scoring,pro.scoring.avg,true),estimate(pro.finishing,pro.finishing.avg,true),estimate(s,pro.deviation,true),fmt(pro.scoring.visits),fmt(pro.finishing.visits)]);
    finishRows.push([name,fmt(s.finishes),s.finishes?fmt(s.bestFinish):'—',fmt(s.avgFinish,true),fmt(s.finish100),fmt(s.opportunities),pct(incomplete||!s.opportunities?null:100*s.finishes/s.opportunities)]);
    distributionRows.push([name,...s.buckets.map(String),fmt(s.busts)]);
    hitRows.push([name,`${s.knownDarts}/${estimate(s,s.darts)}`,...s.hits.map(h=>known(s,h))]);
    const aimed=summarizeAimedDoubles(own,config.outMode);
    const ratio=(r:{successes:number;attempts:number;unknown:number})=>`${r.successes}/${r.attempts}${r.unknown||aimed.scoreOnly||aimed.syntheticDarts||incomplete?'+':''}`;
    aimedRows.push([name,ratio(aimed),pct(incomplete?null:aimed.rate),ratio(aimed.preparation),pct(incomplete?null:aimed.preparation.rate),ratio(aimed.finishing),pct(incomplete?null:aimed.finishing.rate),String(aimed.unknown)]);
    if(aimed.targets.some(t=>t.attempts))details.push({title:`DOUBLES VISÉS · ${name}`,columns:['DOUBLE','TENT.','RÉUSSIS','TAUX'],rows:aimed.targets.filter(t=>t.attempts).map(t=>[t.target===25?'BULL50':`D${t.target}`,fmt(t.attempts),fmt(t.successes),pct(incomplete?null:t.rate)])});
    if (config.outMode==='double'||config.outMode==='master') {
      doubleRows.push([name,fmt(doubles.attempts),fmt(doubles.successes),fmt(doubles.unknown),fmt(doubles.scoreOnly),pct(incomplete?null:doubles.rate)]);
      const targets=doubles.targets.filter(t=>t.attempts||t.unknown);
      if(targets.length) details.push({title:`DOUBLES · ${name}`,columns:['DOUBLE','TENT.','RÉUSSIS','INCONNUS','TAUX'],rows:targets.map(t=>[t.target===25?'BULL50':`D${t.target}`,fmt(t.attempts),fmt(t.successes),fmt(t.unknown),pct(incomplete||doubles.scoreOnly?null:t.rate)])});
    }
    if(s.knownDarts) details.push({title:`IMPACTS PAR SECTEUR · ${name}`,columns:['SECTEUR','S','D','T'],rows:s.segments.map((row,i)=>[String(i+1),...row.map(String)]),note:'Impacts réellement enregistrés uniquement.'});
  }
  details.unshift(
    {title:'BILAN PRO · MATCH',columns:['PARTICIPANT','POINTS','FLÉCHETTES','AVG3','FIRST 9','BEST VOLÉE'],rows:summaryRows},
    {title:'SCORING / FINITION / RÉGULARITÉ',columns:['PARTICIPANT','AVG SCORING','AVG FINISH','ÉCART-TYPE','VOLÉES SCORING','VOLÉES FINISH'],rows:phaseRows,note:'Phase définie par la possibilité de finir au début de la volée.'},
    {title:'CHECKOUTS',columns:['PARTICIPANT','SORTIES','BEST','MOY.','100+','OCCASIONS','TAUX / VOLÉE'],rows:finishRows,note:'Taux par volée avec sortie possible, pas par tentative au double.'},
    {title:'DISTRIBUTION DES VOLÉES',columns:['PARTICIPANT','0–59','60–99','100–139','140–179','180','BUST'],rows:distributionRows},
    {title:'RÉPARTITION DES IMPACTS',columns:['PARTICIPANT','COUVERTURE','MISS','S','D','T','B25','B50'],rows:hitRows});
  if(doubleRows.length) details.splice(3,0,{title:'DOUBLES DE FINITION CONFIRMÉS',columns:['PARTICIPANT','TENT.','RÉUSSIS','INCONNUS','SCORE TOTAL','TAUX'],rows:doubleRows,note:'Taux indisponible si tentatives inconnues ou volées en score total.'});
  details.splice(3,0,{title:'DOUBLES VISÉS — TOUS',columns:['PARTICIPANT','R/T','TAUX','PRÉP. R/T','PRÉP. %','FIN. R/T','FIN. %','INCONNUS'],rows:aimedRows,note:'+ = minimum confirmé ; aucune intention historique inventée.'});
  const pressure=buildX01FinishPressure(config,state,model);
  const pressureCells=(c:FinishCounts)=>pressure.complete?[`${c.attempts}${c.unknown||c.unobservedVisits?'+':''}`,String(c.successes),String(c.unknown),String(c.unobservedVisits),pct(c.rate)]:['—','—','—','—','—'];
  const decisionRows=pressure.rows.flatMap(r=>(['leg','set','match'] as const).map(k=>[r.name,k.toUpperCase(),...pressureCells(r.level[k])]));
  details.push({title:'FLÉCHETTES DÉCISIVES',columns:['PARTICIPANT','ENJEU','TENT.','RÉUSSIS','INCONNUS','VOLÉES NON OBSERVÉES','TAUX'],rows:decisionRows,note:'+ = minimum confirmé ; catégories imbriquées ; taux absent en cas de données inconnues.'});
  details.push({title:'FINITION SOUS PRESSION',columns:['PARTICIPANT','TENT.','RÉUSSIS','INCONNUS','VOLÉES NON OBSERVÉES','TAUX','MAX FIN.'],rows:pressure.rows.map(r=>[r.name,...pressureCells(r.pressure),pressure.complete?fmt(r.maxPressureCheckout):'—']),note:'Pression : un adversaire peut finir en une fléchette.'});
  details.push({title:'PRÉCISION DE FINITION',columns:['PARTICIPANT','1RE FL. %','ADVERSAIRE SUR FINISH %','FIN. 1 FL.','FIN. 2 FL.','FIN. 3 FL.','BUST FIN.'],rows:pressure.rows.map(r=>[r.name,pressure.complete?pct(r.firstDart.rate):'—',pressure.complete?pct(r.againstCheckout.rate):'—',...(pressure.complete?r.finishLengths.map(String):['—','—','—']),pressure.complete?String(r.checkoutBusts):'—'])});
  const recordRows=sides.map(side=>{
    const r=exactWinningLegRecords(legs,side.id,incomplete,uncertain);
    const h=summarizeHoldBreak(legs,side.id,sides.length,incomplete);
    return [side.name,fmt(r?.best),...(r?r.exact.map(String):['—','—','—','—']),fmt(r?.excluded),h?`${h.holds}/${h.started}`:'—',h?`${h.breaks}/${h.receiving}`:'—'];
  });
  details.splice(1,0,{title:'RECORDS DU MATCH · MANCHES GAGNÉES',columns:['CAMP','MIN. FL.','9 FL.','12 FL.','15 FL.','18 FL.','ESTIMÉES','HOLDS','BREAKS'],rows:recordRows,note:'Nombre exact de fléchettes par manche gagnée ; score total et lancers complétés automatiquement exclus.'});
  const usedLegs=legs.filter(l=>l.visits.length);
  const sets=[...new Set(usedLegs.map(l=>l.set))];
  const setRows=sets.flatMap(set=>{const subset=usedLegs.filter(l=>l.set===set);return subjects.map(s=>[String(set),teams?`${s.side?'ÉQ.':'J.'} ${s.name}`:s.name,...scopeRow(subset,s.accept)]);});
  details.push({title:'COMPARATIF PAR SET',columns:['SET','PARTICIPANT','POINTS','FLÉCHETTES','AVG3','FIRST 9','SORTIES','BEST FINISH'],rows:setRows});
  details.push({title:'COMPARATIF PAR MANCHE',columns:['SET / LEG','PARTICIPANT','POINTS','FLÉCHETTES','AVG3','FIRST 9','SORTIES','BEST FINISH'],rows:usedLegs.flatMap(l=>subjects.map(s=>[`${l.set}/${l.leg}`,teams?`${s.side?'ÉQ.':'J.'} ${s.name}`:s.name,...scopeRow([l],s.accept)]))});
  details.push({title:'RÉSULTATS DES MANCHES',columns:['SET / LEG','1ER LANCEUR','1ER FINISH','ÉTAT'],rows:usedLegs.map(l=>[`${l.set}/${l.leg}`,incomplete?'—':sideNames.get(l.visits[0]?.sideId)||'—',incomplete?'—':sideNames.get(l.visits.find(v=>v.finish)?.sideId||'')||'—',l.visits.some(v=>v.finish)?'Finish enregistré':l.current?'En cours':'Sans finish enregistré'])});
  details.push({title:'HISTORIQUE DES CHECKOUTS',columns:['SET / LEG','JOUEUR','SORTIE','FLÉCHETTES'],rows:usedLegs.flatMap(l=>l.visits.filter(v=>v.finish).map(v=>[`${l.set}/${l.leg}`,names.get(v.playerId)||v.playerId,fmt(v.score),v.scoreOnly?'Score total':v.darts.map(hitLabel).join(' · ')]))});
  const achievementCounts=countAchievementEvents(achievementsFromLegs(legs,config));
  const players:ChallengeExportPlayer[]=sides.map(side=>{
    const list=visits.filter(v=>v.sideId===side.id), s=summarizeFloatingVisits(list,config.outMode), f9=summarizeOpeningNine(legs,v=>v.sideId===side.id);
    const id=side.id.slice(side.id.indexOf(':')+1);
    const setsWon=incomplete?undefined:(teams?state.teamSetsWon:state.setsWon)?.[id];
    const wins=incomplete?null:usedLegs.filter(l=>l.visits.find(v=>v.finish)?.sideId===side.id).length;
    const metrics=[metric('SETS REMPORTÉS',fmt(setsWon)),metric('LEGS REMPORTÉS',fmt(wins)),metric('AVG3',estimate(s,s.avg,true)),metric('FIRST 9',fmt(f9.avg,true)+(f9.avg!=null&&f9.estimated?'*':'')),metric('PTS MARQUÉS',fmt(s.points)),metric('BEST VOLÉE',s.visits?fmt(s.best):'—'),metric('CHECKOUT',s.finishes?fmt(s.bestFinish):'—'),metric('FLÉCHETTES',estimate(s,s.darts)),metric('180',fmt(s.buckets[4])),metric('140+',fmt(s.buckets[3]+s.buckets[4]))];
    const bigFish=list.filter(v=>v.finish&&!v.bust&&v.before===170&&v.after===0).length;
    const nine=side.members.reduce((n,pid)=>n+(achievementCounts[pid]?.nine??0),0);
    const missed=side.members.reduce((n,pid)=>n+(achievementCounts[pid]?.nineMiss??0),0);
    const nineEligible=!teams&&config.startScore===501&&config.outMode==='double';
    const value=(n:number,known:boolean)=>known?String(n):n?`${n}+`:'—';
    metrics.push(metric('BIG FISH · 170',value(bigFish,!incomplete)));
    if(nineEligible)metrics.push(metric('9-DARTER',value(nine,!incomplete&&!list.some(uncertain))),metric('9-DARTER manqués',value(missed,!incomplete&&!list.some(uncertain))));
    return {name:side.name,participantId:id,score:setsWon??Number.NaN,scoreDisplay:`${fmt(setsWon)} SETS · ${fmt(wins)} LEGS`,accuracy:null,darts:s.estimated?null:s.darts,bestStreak:null,avgVisit:s.avg,metrics,headlineMetrics:metrics.slice(2,6),visits:[]};
  });
  const configSummary=[metric('SOURCE',isX01OnlineRecord(config)?'ONLINE':'LOCAL'),metric('DÉPART',String(config.startScore)),metric('ENTRÉE',String(config.inMode).toUpperCase()),metric('SORTIE',String(config.outMode).toUpperCase()),metric('FORMAT',`${x01ReportFormat(config,"legs")} legs / ${x01ReportFormat(config,"sets")} sets`),metric('STATUT',incomplete?'Replay incomplet':state.status==='match_end'?'Match terminé':'Instantané en cours')];
  if(estimated) configSummary.push(metric('QUALITÉ','* Score total / fléchettes complétées automatiquement : précision limitée'));
  details.unshift({title:'PÉRIMÈTRE ET QUALITÉ DES DONNÉES',columns:['PARAMÈTRE','VALEUR'],rows:configSummary.map(m=>[m.label,m.value])});
  const matchBreakdown=incomplete?undefined:{headers:['SET',...sides.map(s=>s.name)],rows:sets.map(set=>[String(set),...sides.map(s=>String(usedLegs.filter(l=>l.set===set&&(l.visits.find(v=>v.finish)?.sideId??l.timedWinnerSideId)===s.id).length))])};
  return {version:1,incomplete,estimated,report:{matchBreakdown,title:`X01 ${config.startScore} · RAPPORT PRO`,date:new Date(date).toLocaleString('fr-FR'),rounds:usedLegs.length,unit:'manches enregistrées',highlight:players.slice(0,3).map(p=>metric(p.name,p.scoreDisplay||'—')),players,configSummary,details,headerAccent:'#f6c256',sportLabel:'DARTS',matchType:'x01'}};
}

export function buildArchivedX01ProMatchReport(config:X01ConfigV3,state:X01MatchStateV3,raw:any[],parse:(d:any)=>StatsDart,date?:string) {
  if (!raw?.length) return undefined;
  return buildX01ProMatchReport(config,state,buildFloatingStats(config,state,raw,parse),date,raw);
}

export function readX01ProMatchReport(value: unknown): X01ProMatchReportV1 | undefined {
  const v = value as X01ProMatchReportV1|undefined;
  const strings=(a:unknown):a is string[]=>Array.isArray(a)&&a.every(x=>typeof x==='string');
  const metrics=(a:unknown)=>Array.isArray(a)&&a.every(m=>m&&typeof m.label==='string'&&typeof m.value==='string');
  const r=v?.report;
  if(v?.version!==1||typeof v.incomplete!=='boolean'||typeof v.estimated!=='boolean'||!r||typeof r.title!=='string'||typeof r.date!=='string'||typeof r.unit!=='string'||!Number.isSafeInteger(r.rounds)||r.rounds<0||!metrics(r.highlight)||!Array.isArray(r.players)||!r.players.length||!Array.isArray(r.details)||(r.configSummary!==undefined&&!metrics(r.configSummary)))return undefined;
  if(!r.players.every(p=>p&&typeof p.name==='string'&&metrics(p.metrics)&&(p.headlineMetrics===undefined||metrics(p.headlineMetrics))&&Array.isArray(p.visits)&&p.visits.every(n=>typeof n==='number'&&Number.isFinite(n))))return undefined;
  if(!r.details.every(d=>d&&typeof d.title==='string'&&strings(d.columns)&&d.columns.length>0&&Array.isArray(d.rows)&&d.rows.every(row=>strings(row)&&row.length===d.columns.length)&&(d.note===undefined||typeof d.note==='string')))return undefined;
  if(r.matchBreakdown!==undefined&&(!strings(r.matchBreakdown.headers)||!Array.isArray(r.matchBreakdown.rows)||!r.matchBreakdown.rows.every(row=>strings(row)&&row.length>=r.players.length+1)))return undefined;
  if(r.charts!==undefined&&(!Array.isArray(r.charts)||!r.charts.every(c=>c&&typeof c.title==="string"&&strings(c.labels)&&Array.isArray(c.series)&&c.series.every(s=>s&&typeof s.id==="string"&&typeof s.name==="string"&&Array.isArray(s.values)&&s.values.length===c.labels.length&&s.values.every(v=>v===null||(typeof v==="number"&&Number.isFinite(v)))))))return undefined;
  return v;
}
