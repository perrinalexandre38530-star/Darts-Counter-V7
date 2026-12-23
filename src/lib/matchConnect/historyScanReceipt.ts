import {prepareAccountHistoryReview} from './historyWorkQueue';
import {historyReportComplete,historySectorComplete,type HistoryMatch} from './historyBridge';

type ScanStatus={patch?:string;scanActiveMs?:number;scanRuns?:number;scanTimingComplete?:boolean;scanMode?:string;scanLimit?:number;knownSkipped?:number;scanScrolls?:number;rewindSteps?:number;historyCount?:number;count?:number;targetCount?:number;targetRemaining?:number;failureCount?:number;resumable?:boolean};
const number=(v:unknown)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0?v:null;
export function scanMetrics(s:ScanStatus|null|undefined){
 return {patch:typeof s?.patch==='string'&&/^H\d{1,3}$/.test(s.patch)?s.patch:null,
  activeMs:number(s?.scanActiveMs),runs:number(s?.scanRuns),timingComplete:typeof s?.scanTimingComplete==='boolean'?s.scanTimingComplete:null,
  mode:s?.scanMode==='express'||s?.scanMode==='stats'||s?.scanMode==='impacts'?s.scanMode:null,limit:number(s?.scanLimit),
  skippedLastRun:number(s?.knownSkipped),scrollsLastRun:number(s?.scanScrolls),rewindLastRun:number(s?.rewindSteps),
  summaries:number(s?.historyCount),reports:number(s?.count),targets:number(s?.targetCount),remainingTargets:number(s?.targetRemaining),failures:number(s?.failureCount),resumable:typeof s?.resumable==='boolean'?s.resumable:null};
}
export function formatScanDuration(ms:number|null){if(ms===null)return '—';const seconds=Math.floor(ms/1000);return `${Math.floor(seconds/60)} min ${String(seconds%60).padStart(2,'0')} s`;}
/** Counts only, never store source IDs, names, bundle, token, or screen content. */
export function createHistoryScanReceipt(status:ScanStatus,parsed:{matches:HistoryMatch[];ignored:number;warnings:string[]},existing:HistoryMatch[]){
 const candidates=prepareAccountHistoryReview(parsed.matches,existing);
 const ids=new Set(existing.map(m=>m.id));
 return {schema:'mss.history.scan-receipt.v1',revision:'H16',metrics:scanMetrics(status),review:{parsed:parsed.matches.length,ignored:parsed.ignored,warnings:parsed.warnings.length,newCandidates:candidates.filter(m=>!ids.has(m.id)).length,enrichmentCandidates:candidates.filter(m=>ids.has(m.id)).length,alreadyKnown:parsed.matches.length-candidates.length,completeReports:parsed.matches.filter(historyReportComplete).length,completeImpacts:parsed.matches.filter(historySectorComplete).length},saved:{added:0,updated:0,skipped:0,remaining:candidates.length},archiveBefore:existing.length,archiveAfter:existing.length};
}
export type HistoryScanReceipt=ReturnType<typeof createHistoryScanReceipt>;
export function recordHistoryScanSave(receipt:HistoryScanReceipt,result:{added:number;updated:number;skipped:number},remaining:number,archiveAfter:number):HistoryScanReceipt{
 return {...receipt,saved:{added:receipt.saved.added+result.added,updated:receipt.saved.updated+result.updated,skipped:receipt.saved.skipped+result.skipped,remaining},archiveAfter};
}
