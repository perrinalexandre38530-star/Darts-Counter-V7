import type { ArcadeHit, ArcadeObjective, ArcadePlayConfig, ArcadeProgress, ArcadeVariant, ArcadeZone } from './challengeArcadeEngine';

export type ArcadeInputKey = Pick<ArcadeHit, 'zone' | 'segment'>;
const numbered = (zone: ArcadeZone, segment: number | null): ArcadeInputKey[] =>
  segment == null ? Array.from({length:20},(_,i)=>({zone,segment:i+1})) : [{zone,segment}];
const miss: ArcadeInputKey = {zone:'MISS',segment:null};
const ring = (choice: ArcadeVariant): ArcadeObjective['zone'] => choice==='doubles'?'D':choice==='triples'?'T':'S';
function keysFor(zone: ArcadeObjective['zone'], segment: number|null): ArcadeInputKey[] {
  if (zone==='BULL'||zone==='DBULL'||zone==='MISS') return [{zone,segment:null}];
  if (zone==='ANY') return [];
  if (zone==='S'||zone==='NUMBER') return (zone==='S'?['G','P']:['G','P','D','T']).flatMap(z=>numbered(z as ArcadeZone,segment));
  return numbered(zone,segment);
}
/** Shortcuts only: exact entry remains available and never converts a real impact to MISS.
 * Null means the full exact keypad is necessary. Preserve the G/P distinction. */
export function arcadeUsefulInputs(config: ArcadePlayConfig, progress: ArcadeProgress, ownHits: readonly ArcadeHit[], choice: ArcadeVariant, kind: 'path'|'team'|'score'|'streak'): ArcadeInputKey[]|null {
  if (progress.complete) return [];
  const id=config.catalogChallengeId;
  if(id==='triple-impact'){if(progress.impact?.phase===3)return null;if(progress.impact?.phase===1&&progress.current?.zone==='ANY')return [{zone:'BULL',segment:null},{zone:'DBULL',segment:null},miss];}
  const current=progress.current;
  let keys: ArcadeInputKey[];
  if (id==='collector') {
    const seen=new Set(ownHits.map(h=>h.zone));
    keys=(['G','P','D','T','BULL','DBULL'] as const).filter(z=>!seen.has(z)).flatMap(z=>keysFor(z,null));
  } else if (id==='rescue') {
    keys=progress.attempts%3===2 && current ? keysFor('S',current.segment) : [];
  } else if (id==='forbidden-zone' && current) {
    // G/P/D on this sector are penalties, not equivalent to MISS.
    keys=keysFor('NUMBER',current.segment);
  } else if (id==='armored-streak' && current) {
    keys=keysFor('NUMBER',current.segment);
  } else if (id==='kings-choice') {
    keys=keysFor(ring(choice),null);
  } else if (id==='controlled-roulette' && current) {
    keys=keysFor(ring(choice),current.segment);
  } else if (current && (kind==='path'||kind==='team'||['triple-precision','winning-trio','double-impact','three-kings','all-or-nothing','no-safety-net','three-lives','ping-pong'].includes(id))) {
    keys=keysFor(current.zone,current.segment);
  } else return null;
  return [...keys,miss];
}
