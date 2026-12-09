import {mergeScanStats} from "./scanStats";
import type {ScoreCaptureDraft, CaptureLeg} from '../tournaments/scoreCapture';
export const MAX_SCAN_PAGES = 6;
export type ScanPage = {label:string; draft:ScoreCaptureDraft};
/** Conservative merge: never concatenate visits from overlapping/unnumbered screenshots. */
export function mergeScanPages(pages: readonly ScanPage[]): ScoreCaptureDraft {
 if (!pages.length || pages.length>MAX_SCAN_PAGES) throw Error(`Sélectionne 1 à ${MAX_SCAN_PAGES} captures.`);
 if(pages.length===1)return pages[0]!.draft;
 const warnings:string[]=['Confirme que toutes les captures décrivent le même match et le même ordre de joueurs. Les volées ne sont jamais additionnées automatiquement.'];
 const pairs=new Map<string,[number,number]>();
 const legs=new Map<number,CaptureLeg>(), conflicts=new Set<number>();let unnumbered=false;
 for(const {draft} of pages){
  const candidates=draft.scoreCandidates ?? (draft.scoreA!==null&&draft.scoreB!==null?[[draft.scoreA,draft.scoreB] as [number,number]]:[]);
  for(const pair of candidates)pairs.set(pair.join(':'),pair);
  draft.legs.forEach((leg,i)=>{
   if(!leg.visitsA.length&&!leg.visitsB.length&&!leg.winner)return;
   const n=draft.legNumbers?.[i];if(n==null||!Number.isInteger(n)||n<1||n>50){unnumbered=true;return;}
   const prev=legs.get(n);if(prev&&JSON.stringify(prev)!==JSON.stringify(leg))conflicts.add(n);else if(!prev)legs.set(n,leg);
  });
 }
 const candidates=[...pairs.values()];const score=candidates.length===1?candidates[0]!:null;
 if(candidates.length!==1)warnings.push(candidates.length?'Scores incompatibles entre captures : sélection manuelle obligatoire.':'Aucun score final identifié.');
 if(unnumbered)warnings.push('Volées non numérotées écartées du regroupement. Ouvre la capture individuelle pour les relire.');
 if(conflicts.size)warnings.push('Legs contradictoires : '+[...conflicts].join(', ')+' — exclus du regroupement.');
 const ordered:CaptureLeg[]=[];const numbers:number[]=[];
 for(let n=1;n<=50;n++){if(conflicts.has(n)||!legs.has(n))break;ordered.push(legs.get(n)!);numbers.push(n);}
 if(ordered.length!==legs.size)warnings.push('Seuls les legs consécutifs depuis le leg 1 sont préremplis. Les autres restent consultables page par page.');
 return {reportedStats:mergeScanStats(pages.flatMap(p=>p.draft.reportedStats?[p.draft.reportedStats]:[])),source:'photo',scoreA:score?.[0]??null,scoreB:score?.[1]??null,legs:ordered,legNumbers:numbers,scoreCandidates:candidates,rawText:pages.map((p,i)=>`--- Capture ${i+1} : ${p.label} ---\n${p.draft.rawText}`).join('\n\n').slice(0,180000),confidence:null,warnings:[...warnings,...new Set(pages.flatMap(p=>p.draft.warnings))]};
}
