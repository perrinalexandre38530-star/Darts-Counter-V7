import {parseHistoryBundle,historyReportComplete,playerSectorHits,HISTORY_PACKAGE,type HistoryBundle} from './historyBridge';
import {bridgeScope,historyWorkspaceProjection} from './historyReadModel';
import {historyScanRequest} from './historyScanPlan';
import {prepareAccountHistoryReview,accountHistoryReviewOutcome} from './historyWorkQueue';
import {bridgeProfileStats} from './historyProfileLinks';
import {combineBridgeX01} from './historyCombinedStats';
import {makeBridgeArchive,parseBridgeArchive} from './historyArchiveTransfer';
import type {BridgeHistoryStorage} from './historyBridgeStore';

/** Anonymized transcription of the reported X01 example, with synthetic impact
 * values explicitly confined to the test. No production data is read. */
export function historyChainFixture(){
 const card=['28.03.2026 20:03','FINISHED','X01 (301, Straight Out, First to 1 Set 1 Leg)','1.','Témoin A','Sets:','1','Legs:','0','0','2.','Témoin B','Sets:','0','Legs:','0','29'];
 const header=['20.12.2026 18:19',...card.slice(1)];
 const table=(cols:string[],a:string[],b:string[])=>['Joueurs',...cols,'1.','Témoin A',...a,'2.','Témoin B',...b];
 const pages=[[['Statistiques'],header,table(['Legs','Legs Won','Legs Win %'],['1','1','100,00%'],['1','0','0,00%']),table(['Flèches','Double %','Triple %'],['26','3,85%','3,85%'],['24','0,00%','0,00%']),table(['Moyenne ∅','Première-9 ∅','Points Max'],['34,73','33,67','72'],['34,00','35,67','42'])],[table(['60+','100+','140+','180'],['1','0','0','0'],['0','0','0','0']),table(['Max Checkout','Min Darts','Checkout %'],['16','26','50,00%'],['0','0','0,00%'])]];
 const basic:HistoryBundle={schema:'mss.history.bridge.v1',package:HISTORY_PACKAGE,history:[card],details:[]};
 const enriched:HistoryBundle={...basic,details:[{card,pages,sectors:[{player:'Témoin A',rank:1,hits:{S7:2,D16:0},method:'chart-visual-v1'}]}]};
 return {basic,enriched};
}
export const HISTORY_CHAIN_STEPS=['Lecture du résultat et date d’origine','Enregistrement et relecture','Anti-doublon et sélection','Enrichissement entre deux profils','Association et statistiques externes','Bilan X01 combiné et impacts','Transfert JSON et isolation'] as const;
export type HistoryChainStep={label:typeof HISTORY_CHAIN_STEPS[number];ok:boolean};
type Store=Pick<BridgeHistoryStorage,'saveBridgeHistory'|'listBridgeHistory'|'listBridgePartitions'|'resolveBridgeAccountLink'|'saveBridgeLinks'>;
/** Same pipeline for the in-app temporary IndexedDB and automated contract test.
 * Only call with isolated storage. Stop immediately on failure. */
export async function runHistoryChainValidation(store:Store,onStep:(step:HistoryChainStep)=>void=()=>{}){
 const owner='h15-test-account',profile='h15-profile-a',other='h15-profile-b';
 const a=bridgeScope(owner,profile),b=bridgeScope(owner,other),foreign=bridgeScope('h15-other-account',profile),offline=bridgeScope(null,profile);
 const steps:HistoryChainStep[]=[];let index=0;
 const check=(condition:unknown)=>{if(!condition)throw Error('Écart détecté dans le test local.');};
 const step=async(fn:()=>Promise<void>|void)=>{
  const label=HISTORY_CHAIN_STEPS[index++]!;
  try{await fn();const result={label,ok:true};steps.push(result);onStep(result);return true;}
  catch{const result={label,ok:false};steps.push(result);onStep(result);return false;}
 };
 const {basic,enriched}=historyChainFixture();
 const summary=parseHistoryBundle(basic).matches[0]!,full=parseHistoryBundle(enriched).matches[0]!;
 const view=async(scope=a)=>historyWorkspaceProjection(await store.listBridgePartitions(owner,profile),scope);
 if(!await step(()=>{check(summary?.date==='28.03.2026 20:03'&&!summary.detail&&summary.players[1]?.remaining===29);check(full?.id===summary.id&&historyReportComplete(full)&&full.detailDate==='20.12.2026 18:19');}))return steps;
 if(!await step(async()=>{check((await store.saveBridgeHistory(a,[summary])).added===1);const rows=await store.listBridgeHistory(a);check(rows.length===1&&rows[0]?.id===summary.id&&!rows[0].detail);}))return steps;
 if(!await step(async()=>{check((await store.saveBridgeHistory(a,[summary])).skipped===1);const rows=(await view()).matches;check(rows.length===1&&prepareAccountHistoryReview([summary],rows).length===0);const plan=historyScanRequest(rows,[summary],1);check(plan.known.length===1&&plan.targets.length===1);}))return steps;
 if(!await step(async()=>{const before=(await view(b)).matches;const ready=prepareAccountHistoryReview([full],before);check(ready.length===1);await store.saveBridgeHistory(b,ready);const after=(await view(b)).matches;const result=accountHistoryReviewOutcome([full],before,after);check(result.added===0&&result.updated===1&&after.length===1);check(after[0]?.players[0]?.stats.avg3===34.73&&prepareAccountHistoryReview([full],after).length===0);}))return steps;
 if(!await step(async()=>{await store.resolveBridgeAccountLink(owner,profile,'Témoin A',profile);const next=await view();const stats=bridgeProfileStats(next.matches,next.links,profile);check(stats.played===1&&stats.wins===1&&stats.reportedDarts===26&&stats.avg3===34.73&&stats.bestCheckout===16);check(next.conflicts.length===0);}))return steps;
 if(!await step(async()=>{const next=await view();const totals=combineBridgeX01([],next.matches,next.links,profile);check(totals.externalCount===1&&totals.nativeCount===0&&totals.avg3===34.73&&totals.sectorHits.S7===2&&totals.sectorHits.D16===0&&!Object.hasOwn(totals.sectorHits,'T20'));check(Object.keys(playerSectorHits(next.matches[0]!.players[1]!)).length===0);}))return steps;
 await step(async()=>{const next=await view();const exported=parseBridgeArchive(JSON.parse(JSON.stringify(makeBridgeArchive(next.matches,next.links))));check(exported.matches.length===1&&exported.links['Témoin A']===profile&&exported.matches[0]?.id===summary.id);await store.saveBridgeHistory(foreign,exported.matches);await store.saveBridgeHistory(offline,exported.matches);await store.saveBridgeLinks(foreign,{'Témoin A':'autre-profil'});check((await view()).matches.length===1&&(await view()).links['Témoin A']===profile);const foreignParts=await store.listBridgePartitions('h15-other-account',profile),offlineParts=await store.listBridgePartitions(null,profile);check(foreignParts.length===1&&foreignParts[0]?.scope===foreign&&foreignParts[0].matches.length===1);check(offlineParts.length===1&&offlineParts[0]?.scope===offline&&offlineParts[0].matches.length===1);});
 return steps;
}
