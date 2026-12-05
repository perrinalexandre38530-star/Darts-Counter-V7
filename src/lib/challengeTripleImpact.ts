import type {ArcadeHit,ArcadeObjective,ArcadeVariant} from './challengeArcadeEngine.ts';
export const IMPACT_ID='triple-impact';
export const impactVariant=(v:unknown):ArcadeVariant=>v==='doubles'||v==='triples'?v:'classic';
// A portable, canonical custom rule: precision / doubles / finishes / hits / darts.
export const DEFAULT_IMPACT_CUSTOM='0.20.19.18_20.10.16.8_32.40.48.50.60.64_2_12';
export function parseImpactCustom(value:unknown){
 if(typeof value!=='string'||value.length>145||!/^\d+(?:\.\d+)*_\d+(?:\.\d+)*_\d+(?:\.\d+)*_\d+_\d+$/.test(value))return null;
 const [a,b,c,t,d]=value.split('_');if(a===undefined||b===undefined||c===undefined||t===undefined||d===undefined)return null;const precision=a.split('.').map(Number),doubles=b.split('.').map(Number),finishes=c.split('.').map(Number),threshold=Number(t),block=Number(d);
 const valid=(xs:number[],min:number,max:number)=>xs.length>=1&&xs.length<=10&&new Set(xs).size===xs.length&&xs.every(n=>Number.isInteger(n)&&n>=min&&n<=max);
 if(!valid(precision,0,20)||!valid(doubles,1,20)||!valid(finishes,2,170)||finishes.some(n=>[159,162,163,165,166,168,169].includes(n))||![3,6,9,12,15,18,21,24].includes(block)||threshold<1||threshold>Math.min(10,block))return null;
 if([precision.join('.'),doubles.join('.'),finishes.join('.'),threshold,block].join('_')!==value)return null;
 return {precision,doubles,finishes,threshold,block};
}
export function impactConfigLabel(v:unknown,custom?:unknown){const r=parseImpactCustom(custom);return r?`PERSONNALISÉ · ${r.precision.map(n=>n?'T'+n:'CENTRE').join(' / ')} · ${r.doubles.map(n=>'D'+n).join(' / ')} · ${r.finishes.join(' / ')} · ${r.threshold} touches / ${r.block} FL.`:impactName(v);}
export const impactName=(v:unknown,custom?:unknown)=>parseImpactCustom(custom)?'PERSONNALISÉ':impactVariant(v)==='doubles'?'EXPRESS':impactVariant(v)==='triples'?'EXPERT':'CLASSIQUE';
export const impactKey=(v:unknown,custom?:unknown)=>parseImpactCustom(custom)?`arcade-triple-impact-v2-custom-${custom}`:`arcade-triple-impact-v1-${impactVariant(v)}`;
export const impactVariantFromKey=(key:string)=>/^arcade-triple-impact-v1-(classic|doubles|triples)$/.exec(key)?.[1] as ArcadeVariant|undefined;
export function impactConfigFromKey(key:string){const variant=impactVariantFromKey(key);if(variant)return {catalogVariant:variant,impactCustom:undefined as string|undefined};const custom=key.startsWith('arcade-triple-impact-v2-custom-')?key.slice('arcade-triple-impact-v2-custom-'.length):'';return parseImpactCustom(custom)?{catalogVariant:'classic' as const,impactCustom:custom}:null;}
export function impactRules(v:unknown,custom?:unknown){const customRules=parseImpactCustom(custom);if(customRules)return customRules;const variant=impactVariant(v);return {precision:variant==='doubles'?[0,20]:variant==='triples'?[0,20,19,18,17]:[0,20,19,18],doubles:variant==='doubles'?[20,16]:variant==='triples'?[20,10,16,8,12,6]:[20,10,16,8],finishes:variant==='doubles'?[32,40]:variant==='triples'?[62,76,82,96,110,121]:[32,40,48,50,60,64],threshold:variant==='doubles'?1:variant==='triples'?3:2,block:variant==='doubles'?6:12};}
export function impactObjectives(v:unknown,custom?:unknown):ArcadeObjective[]{const r=impactRules(v,custom);return [...r.precision.map(n=>({zone:n?'T':'ANY',segment:n||null,label:n?`T${n}`:'CENTRE 25 / 50'} as ArcadeObjective)),...r.doubles.map(n=>({zone:'D' as const,segment:n,label:`D${n}`})),...r.finishes.map(n=>({zone:'ANY' as const,segment:null,label:`FINISH ${n}`}))];}
export function evaluateImpact(hits:readonly ArcadeHit[],v:unknown,custom?:unknown){const r=impactRules(v,custom),objectives=impactObjectives(v,custom),hitResults:boolean[]=[],scoreHistory:number[]=[],visitScores:number[]=[];let phase=1,index=0,cursor=0,slot=0,remaining=r.finishes[0]!,counts=r.precision.map(()=>0),round=0,blockDarts=0,successes=0,visitHits=0,streak=0,bestStreak=0;const phaseDarts=[0,0,0];const targetStats:Record<string,{attempts:number;successes:number}>={};
 for(const h of hits){if(phase===4)break;phaseDarts[phase-1]=(phaseDarts[phase-1]??0)+1;const targetKey=phase===1?`P${r.precision[cursor]}`:phase===2?`D${r.doubles[cursor]}`:`F${r.finishes[cursor]}`;const targetStat=targetStats[targetKey]??(targetStats[targetKey]={attempts:0,successes:0});targetStat.attempts++;let valid=false;slot++;
 if(phase===1){const n=r.precision[cursor];valid=n===0?h.zone==='BULL'||h.zone==='DBULL':h.zone==='T'&&h.segment===n;if(valid)counts[cursor]=(counts[cursor]??0)+1;if(slot===3){cursor++;if(cursor===r.precision.length){cursor=0;round++;blockDarts+=3;if(round===r.block/3){if(counts.every(n=>n>=r.threshold)){phase=2;index=r.precision.length;cursor=0;blockDarts=0;}else{counts=counts.map(n=>n>=r.threshold?n:0);round=0;blockDarts=0;}}}}}
 else if(phase===2){valid=h.zone==='D'&&h.segment===r.doubles[cursor];if(valid)blockDarts++;if(blockDarts>=r.threshold){cursor++;index++;blockDarts=0;if(cursor===r.doubles.length){phase=3;cursor=0;remaining=r.finishes[0]!;slot=3;}}}
 else {const value=h.zone==='MISS'?0:h.zone==='DBULL'?50:h.zone==='BULL'?25:(h.segment||0)*(h.zone==='D'?2:h.zone==='T'?3:1);const next=remaining-value;const finish=next===0&&(h.zone==='D'||h.zone==='DBULL');const bust=next<0||next===1||(next===0&&!finish);valid=value>0&&!bust;if(finish){targetStat.successes++;index++;cursor++;slot=3;if(cursor===r.finishes.length)phase=4;else remaining=r.finishes[cursor]!;}else if(bust||slot===3){remaining=r.finishes[cursor]!;slot=3;}else remaining=next;}
 if(!targetKey.startsWith('F')&&valid)targetStat.successes++;hitResults.push(valid);if(valid){successes++;visitHits++;streak++;bestStreak=Math.max(streak,bestStreak);}else streak=0;if(slot===3){visitScores.push(visitHits);visitHits=0;slot=0;}scoreHistory.push(index);}
 const complete=phase===4;const attempts=hitResults.length;const current=complete?null:phase===1?objectives[cursor]!:phase===2?objectives[r.precision.length+cursor]!:({...objectives[r.precision.length+r.doubles.length+cursor]!,label:`FINISH ${remaining}`});
 return {phase,phaseDarts,targetStats,attempts,successes,index:phase===1?counts.filter(n=>n>=r.threshold).length:index,score:phase===1?counts.filter(n=>n>=r.threshold).length:index,complete,current,hitResults,scoreHistory,visitScores,streak,bestStreak,slot,totalObjectives:objectives.length,message:phase===1?`PRÉCISION · ${Math.min(counts[cursor]||0,r.threshold)}/${r.threshold} touches · volée ${round+1}/${r.block/3}`:phase===2?`MAÎTRISE · ${blockDarts}/${r.threshold} touches`:phase===3?`FINITION · ${3-slot} fléchette(s) restante(s) · Double Out`:'PARCOURS TERMINÉ'};}

/** Adaptive presets use actual attempted targets, not the distribution of accidental hits.
 * The rule is frozen as a custom key: no adaptation takes place during the scored run. */
export function adaptiveImpactRules(sessions:readonly {config?:any;telemetry?:any;telemetryCoverage?:string}[]){
 const total:Record<string,{attempts:number;successes:number}>={};let samples=0;
 for(const row of sessions){if(row.config?.catalogChallengeId!==IMPACT_ID||row.telemetryCoverage!=='exact'||!Array.isArray(row.telemetry?.hits)||!row.telemetry.hits.length)continue;
  if(row.config.impactCustom!==undefined&&!parseImpactCustom(row.config.impactCustom))continue;
  const result=evaluateImpact(row.telemetry.hits,row.config.catalogVariant,row.config.impactCustom);if(!result.complete||result.attempts!==row.telemetry.hits.length)continue;
  samples++;for(const [k,v] of Object.entries(result.targetStats)){const t=total[k]??(total[k]={attempts:0,successes:0});t.attempts+=v.attempts;t.successes+=v.successes;}
 }
 if(!samples)return null;
 const base=impactRules('classic');
 const select=(prefix:string,fallback:number[],minSamples:number)=>{const ranked=Object.entries(total).filter(([k,v])=>k.startsWith(prefix)&&v.attempts>=minSamples).sort((a,b)=>a[1].successes/a[1].attempts-b[1].successes/b[1].attempts||b[1].attempts-a[1].attempts||Number(a[0].slice(1))-Number(b[0].slice(1))).map(([k])=>Number(k.slice(1)));return [...new Set([...ranked,...fallback])].slice(0,fallback.length);};
 const custom=[select('P',base.precision,3).join('.'),select('D',base.doubles,2).join('.'),select('F',base.finishes,2).join('.'),base.threshold,base.block].join('_');
 return parseImpactCustom(custom)?{custom,samples}:null;
}
