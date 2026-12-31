import type {ChallengeExportReport,ChallengeExportSection} from './challengeResultsExport';
import type {X01ConfigV3,X01MatchStateV3} from '../types/x01v3';
import {summarizeFloatingVisits,summarizeOpeningNine,summarizeAimedDoubles,summarizeProPerformance,summarizeHoldBreak,type buildFloatingStats,type StatsVisit} from './x01FloatingStats';
import {buildX01FinishPressure} from './x01FinishPressure';
import {x01ReportFormat} from './x01ReportComparison';

const fmt=(n:number|null|undefined,d=0)=>n==null||!Number.isFinite(n)?'—':n.toFixed(d);
const hit=(v:StatsVisit)=>v.scoreOnly?'Score total':v.darts.flatMap((d,i)=>v.syntheticDartIndices?.includes(i)?[]:[!d.segment?'MISS':d.segment===25?(d.multiplier===2?'BULL':'25'):`${['','S','D','T'][d.multiplier]}${d.segment}`]).join(' · ');
const winner=(l:ReturnType<typeof buildFloatingStats>['legs'][number])=>l.visits.find(v=>v.finish)?.sideId??l.timedWinnerSideId;
export function extendX01ReplayReport(report:ChallengeExportReport,c:X01ConfigV3,state:X01MatchStateV3,model:ReturnType<typeof buildFloatingStats>):ChallengeExportReport{
 if(model.incomplete)return report;
 const legs=model.legs.filter(l=>l.visits.length);
 const subjects=[...model.sides.map(s=>({id:s.id,name:s.name,accept:(v:StatsVisit)=>v.sideId===s.id})),...(c.gameMode==='teams'?c.players.map(p=>({id:'player:'+p.id,name:p.name,accept:(v:StatsVisit)=>v.playerId===p.id})):[])];
 const details:ChallengeExportSection[]=[];
 // Split participants horizontally, not one page per person.
 for(let start=0;start<subjects.length;start+=4){
  const group=subjects.slice(start,start+4);
  const section=(title:string,rows:string[][],note?:string)=>details.push({title,columns:['STATISTIQUE',...group.map(s=>s.name)],rows,note,comparison:true,columnIds:group.map(s=>s.id.slice(s.id.indexOf(':')+1))});
  const scope=(ls:typeof legs,title:string,leg?:{set:number;leg:number})=>{
   const pr=buildX01FinishPressure(c,state,model,leg);
   const values=group.map(s=>{
    const visits=ls.flatMap(l=>l.visits).filter(s.accept),m=summarizeFloatingVisits(visits,c.outMode),f=summarizeOpeningNine(ls,s.accept),p=summarizeProPerformance(visits,c.outMode),a=summarizeAimedDoubles(visits,c.outMode),d=pr.rows.find(r=>r.id===s.id);
    const exact=m.knownDarts===m.darts&&m.knownDarts>0;
    const streak=(v:{best:number;uncertain:boolean}|undefined)=>v&&pr.complete?String(v.best)+(v.uncertain?'+':''):'—';
    const ratio=(r:{attempts:number;successes:number;unknown:number;unobservedVisits?:number;rate:number|null}|undefined,partial=false)=>r?`${r.successes}/${r.attempts}${partial||r.unknown||r.unobservedVisits?'+':''}`:'—';
    const rests=ls.map(l=>l.remaining[s.id]).filter((n):n is number=>typeof n==='number');
    const count=(n:number)=>m.knownDarts?String(n)+(exact?'':'+'):'—';
    return [fmt(m.points),fmt(m.darts)+(m.estimated?'*':''),fmt(m.avg,2),fmt(m.avg==null?null:m.avg/3,2),fmt(f.avg,2)+(f.estimated?'*':''),fmt(p.scoring.avg,2),fmt(p.finishing.avg,2),fmt(m.best),fmt(m.visits),fmt(rests.length===ls.length&&rests.length?rests.reduce((x,y)=>x+y,0)/rests.length:null,2),...m.buckets.map(String),fmt(m.busts),...m.hits.map(count),...m.hits.map(n=>exact?fmt(100*n/m.darts,1)+' %':'—'),fmt(m.finishes?m.bestFinish:null),fmt(m.avgFinish,2),fmt(m.finish100),ratio({attempts:m.opportunities,successes:m.finishes,unknown:0,rate:null}),m.opportunities?fmt(100*m.finishes/m.opportunities,1)+' %':'—',ratio(a,!!(a.scoreOnly||a.syntheticDarts)),fmt(a.rate,1),ratio(a.preparation,!!(a.scoreOnly||a.syntheticDarts)),fmt(a.preparation.rate,1),ratio(a.finishing,!!(a.scoreOnly||a.syntheticDarts)),fmt(a.finishing.rate,1),String(a.unknown),...(['leg','set','match'] as const).flatMap(k=>[pr.complete?ratio(d?.doubleFinishes?.[k]):'—',pr.complete?fmt(d?.doubleFinishes?.[k]?.rate,1):'—',streak(d?.streaks?.doubles[k])]),streak(d?.streaks?.legs)];
   });
   const labels=['Points','Fléchettes','AVG3D','AVG1D','First 9','AVG scoring','AVG finition','Best volée','Volées','Reste moyen','0–59','60–99','100–139','140–179','180','BUST','MISS','Singles','Doubles','Triples','Bull 25','Bull 50','MISS %','Singles %','Doubles %','Triples %','Bull 25 %','Bull 50 %','Best CO','CO moyen','CO 100+','CO / occasions','CO volées %','Doubles visés R/T','Doubles visés %','Préparation R/T','Préparation %','Finish R/T','Finish %','Intentions inconnues',...['Leg','Set','Match'].flatMap(k=>['Double '+k+' R/T','Double '+k+' %','Série doubles '+k]),'Série legs'];
   const additional=group.map(s=>{
     const side=model.sides.find(x=>x.id===s.id);
     const own=ls.flatMap(l=>l.visits).filter(s.accept);
     const summaries=ls.map(l=>({l,m:summarizeFloatingVisits(l.visits.filter(s.accept),c.outMode),f:summarizeOpeningNine([l],s.accept)}));
     const won=side? summaries.filter(x=>winner(x.l)===side.id):[];
     const exact=won.filter(x=>!x.m.estimated&&x.m.darts>0);
     const lost=side?summaries.filter(x=>winner(x.l)&&winner(x.l)!==side.id):[];
     const hold=side?summarizeHoldBreak(ls,side.id,model.sides.length,false):null;
     const lostDarts=lost.reduce((n,x)=>n+x.m.darts,0);
     const first=summaries.filter(x=>x.f.avg!=null&&!x.f.estimated);
     const avg=summaries.filter(x=>x.m.avg!=null&&!x.m.estimated);
     const d=pr.rows.find(r=>r.id===s.id);
     return [side?String(won.length):'—',side&&ls.some(l=>winner(l))?fmt(100*won.length/ls.filter(l=>winner(l)).length,1)+' %':'—',
       first.length?fmt(Math.max(...first.map(x=>x.f.avg!*3))):'—',String(first.length),
       avg.length?fmt(Math.max(...avg.map(x=>x.m.avg!)),2):'—',
       lostDarts&&!lost.some(x=>x.m.estimated)?fmt(lost.reduce((n,x)=>n+x.m.points,0)*3/lostDarts,2):'—',
       exact.length?fmt(Math.min(...exact.map(x=>x.m.darts))):'—',exact.length?fmt(exact.reduce((n,x)=>n+x.m.darts,0)/exact.length,2):'—',
       side?String(exact.length):'—',hold?String(hold.holds):'—',fmt(hold?.holdRate,1),hold?String(hold.breaks):'—',fmt(hold?.breakRate,1),
       own.length?fmt(Math.max(...own.filter(v=>!v.finish).map(v=>v.score))):'—',
       fmt(own.filter(v=>v.finish&&!v.scoreOnly&&!v.syntheticDartIndices?.length).reduce((n,v)=>n+v.darts.length,0)),
       pr.complete?ratio(d?.pressure):'—',pr.complete?fmt(d?.pressure.rate,1):'—',
       ...(pr.complete&&d?d.finishLengths.map(String):['—','—','—'])];
   });
   const extraLabels=['Legs gagnés','Legs %','Best First 9 · pts','Legs First 9 confirmés','Best AVG3D leg','AVG legs perdus','Best leg · fl.','Moy. fl./leg gagné','Legs gagnés confirmés','Hold','Hold %','Break','Break %','Best hors CO','Fl. sur finish confirmé','Finition sous pression R/T','Pression %','Finish 1 fl.','Finish 2 fl.','Finish 3 fl.'];
   section(title,[...labels.map((label,i)=>[label,...values.map(v=>v[i]??'—')]),...extraLabels.map((label,i)=>[label,...additional.map(v=>v[i]??'—')])],'* = estimé ; + = minimum confirmé ; — = inconnu.');
   if(leg){
     const stats=group.map(s=>summarizeFloatingVisits(ls.flatMap(l=>l.visits).filter(s.accept),c.outMode));
     section(title.replace('STATISTIQUES','IMPACTS · S/D/T'),Array.from({length:20},(_,i)=>[String(i+1),...stats.map(m=>m.knownDarts?m.segments[i].join('/')+(m.knownDarts<m.darts?'+':''):'—')]));
     const aims=group.map(s=>summarizeAimedDoubles(ls.flatMap(l=>l.visits).filter(s.accept),c.outMode));
     section(title.replace('STATISTIQUES','DOUBLES VISÉS · R/T'),aims[0].targets.filter((_,i)=>aims.some(a=>a.targets[i].attempts)).map(t=>[t.target===25?'BULL':`D${t.target}`,...aims.map(a=>{const x=a.targets.find(y=>y.target===t.target)!;return `${x.successes}/${x.attempts}${a.unknown||a.scoreOnly||a.syntheticDarts?'+':''}`;})]));
   }
  };
  scope(legs,'STATISTIQUES CUMULÉES · X01');
  for(const l of legs){
   scope([l],`SET ${l.set} · LEG ${l.leg} · STATISTIQUES`,{set:l.set,leg:l.leg});
   const lists=group.map(s=>l.visits.filter(s.accept));
   section(`SET ${l.set} · LEG ${l.leg} · ROUNDS`,Array.from({length:Math.max(...lists.map(v=>v.length))},(_,i)=>[String(i+1),...lists.map(v=>v[i]?`${v[i].bust?'BUST':v[i].score} → ${v[i].after}${v[i].finish?' FIN':''}`:'—')]));
  }
 }
 for(const l of legs)details.push({title:`SET ${l.set} · LEG ${l.leg} · VOLÉES`,columns:['JOUEUR','AVANT','SCORE','APRÈS','FLÉCHETTES'],rows:l.visits.map(v=>[c.players.find(p=>p.id===v.playerId)?.name??v.playerId,String(v.before),v.bust?'BUST':String(v.score),String(v.after),hit(v)])});
 const setNumbers=[...new Set(legs.map(l=>l.set))];
 const matchBreakdown={headers:['SET',...model.sides.map(s=>s.name)],rows:setNumbers.map(set=>[String(set),...model.sides.map(s=>String(legs.filter(l=>l.set===set&&winner(l)===s.id).length))])};
 const chart={title:'ÉVOLUTION AVG3D PAR LEG',labels:legs.map(l=>`S${l.set}/L${l.leg}`),series:subjects.map(s=>({id:s.id.slice(s.id.indexOf(':')+1),name:s.name,values:legs.map(l=>{const m=summarizeFloatingVisits(l.visits.filter(s.accept),c.outMode);return m.estimated?null:m.avg;})}))};
 const order=[20,1,18,4,13,6,10,15,2,17,3,19,7,16,8,11,14,9,12,5];
 const radar={title:'RADAR · IMPACTS CONFIRMÉS',kind:'radar' as const,labels:order.map(String),series:subjects.map(s=>{const m=summarizeFloatingVisits(legs.flatMap(l=>l.visits).filter(s.accept),c.outMode);return {id:s.id.slice(s.id.indexOf(':')+1),name:s.name,values:order.map(n=>m.knownDarts?m.segments[n-1].reduce((sum,h,i)=>sum+h*(i+1),0):null)};})};
 return {...report,matchBreakdown,charts:[chart,radar],details:[...(report.details||[]),...details],configSummary:report.configSummary?.map(m=>m.label==='FORMAT'?{...m,value:`${x01ReportFormat(c,'legs')} legs / ${x01ReportFormat(c,'sets')} sets`}:m)};
}
