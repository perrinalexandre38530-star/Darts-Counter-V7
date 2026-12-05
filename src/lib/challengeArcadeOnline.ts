import {parseLegacyOnlineKey} from './challengeLegacyOnline.ts';
/** Canonical online rules for independent arcade performances. The journal is replayed on the server. */
import {CHALLENGE_ARCADE_CATALOG,getArcadeChallenge} from './challengeArcadeCatalog.ts';
import {arcadeRuleDetails,evaluateArcadeProgress,type ArcadeHit,type ArcadePlayConfig,type ArcadeVariant} from './challengeArcadeEngine.ts';
import {IMPACT_ID,impactConfigFromKey} from './challengeTripleImpact.ts';
import {CHAIN_ID} from './challengeChains.ts';
import {FISH_ID} from './challengeFishTheFish.ts';
const PREFIX='arcade-v1-';
const SPECIAL=new Set([IMPACT_ID,CHAIN_ID,FISH_ID]);
// Opponent-dependent objectives require a common match/contract protocol, not an individual score.
const CONTEXTUAL=new Set(['architects-duel','exact-copy','perfect-relay','territory-war','revenge']);
const validVariant=(v:unknown):v is ArcadeVariant=>v==='classic'||v==='doubles'||v==='triples';
const integer=(v:unknown,def:number,min:number,max:number)=>Math.max(min,Math.min(max,Number.isFinite(Number(v))&&v!=null?Math.round(Number(v)):def));
export const arcadeOnlineEligible=(id:string)=>!SPECIAL.has(id)&&!CONTEXTUAL.has(id)&&CHALLENGE_ARCADE_CATALOG.some(c=>c.id===id&&c.status==='ready');
export function arcadeOnlineConfig(c:Partial<ArcadePlayConfig>):ArcadePlayConfig {
 const id=String(c.catalogChallengeId||'');if(!arcadeOnlineEligible(id))throw new Error('Ce défi nécessite un protocole ONLINE spécifique.');
 // Keep only parameters affecting the deterministic result; discard unrelated settings and transient state.
 const usesLine=['perfect-line','opposites','sniper','razor-edge','four-in-row','lock','snake','zigzag','spiral','ping-pong','crazy-wheel','bull-sandwich','forbidden-zone','all-or-nothing','no-safety-net','three-lives','minefield','rescue','armored-streak','safe','bounty-hunt','controlled-roulette'].includes(id);
 const usesRounds=!['perfect-line','compass','collector','contracts','bounty-hunt'].includes(id);
 const usesVariant=['opposites','three-kings','kings-choice','controlled-roulette'].includes(id);
 const usesTarget=['exact-count','milestones','hundred-streak','upper-limit'].includes(id);
 const range=id==='green-zone'?[integer(c.catalogMin,60,1,180),integer(c.catalogMax,80,1,180)].sort((a,b)=>a-b):[60,80];
 const seed=['safe','controlled-roulette'].includes(id)?integer(c.catalogSeed,1,1,1000)%7||7:1;
 return {catalogChallengeId:id,catalogLine:usesLine?integer(c.catalogLine,20,1,20):20,catalogVariant:usesVariant&&validVariant(c.catalogVariant)?(id==='three-kings'&&c.catalogVariant==='doubles'?'classic':c.catalogVariant):'classic',catalogRounds:usesRounds?integer(c.catalogRounds,5,1,20):id==='contracts'?3:5,catalogTarget:usesTarget?integer(c.catalogTarget,100,1,180):100,catalogStep:id==='crazy-wheel'?integer(c.catalogStep,3,1,19):3,catalogMin:range[0],catalogMax:range[1],catalogLives:['three-lives','forbidden-zone'].includes(id)?integer(c.catalogLives,3,1,10):3,catalogSeed:seed};
}
export function arcadeOnlineKey(input:Partial<ArcadePlayConfig>):string{const c=arcadeOnlineConfig(input);return `${PREFIX}${c.catalogChallengeId}--${c.catalogLine}-${c.catalogVariant}-${c.catalogRounds}-${c.catalogTarget}-${c.catalogStep}-${c.catalogMin}-${c.catalogMax}-${c.catalogLives}-${c.catalogSeed}`;}
export function parseArcadeOnlineKey(key:string):ArcadePlayConfig|null{
 const m=/^arcade-v1-([a-z0-9-]+)--(\d+)-(classic|doubles|triples)-(\d+)-(\d+)-(\d+)-(\d+)-(\d+)-(\d+)-(\d+)$/.exec(key);if(!m||!arcadeOnlineEligible(m[1]!))return null;
 const c=arcadeOnlineConfig({catalogChallengeId:m[1],catalogLine:Number(m[2]),catalogVariant:m[3] as ArcadeVariant,catalogRounds:Number(m[4]),catalogTarget:Number(m[5]),catalogStep:Number(m[6]),catalogMin:Number(m[7]),catalogMax:Number(m[8]),catalogLives:Number(m[9]),catalogSeed:Number(m[10])});return arcadeOnlineKey(c)===key?c:null;
}
export const arcadeOnlineObjective=(c:Partial<ArcadePlayConfig>)=>({target:arcadeOnlineKey(c),rule:'arcade',visits:arcadeOnlineConfig(c).catalogRounds});
export const isReplayOnlineTarget=(key:string)=>Boolean(parseLegacyOnlineKey(key)||parseArcadeOnlineKey(key)||impactConfigFromKey(key));
export function arcadeOnlineMin(key:string){if(impactConfigFromKey(key))return true;const c=parseArcadeOnlineKey(key);return !!c&&arcadeRuleDetails(c).kind==='path';}
export function arcadeOnlineLabel(key:string){const c=parseArcadeOnlineKey(key);return c?getArcadeChallenge(c.catalogChallengeId).title:null;}
export function arcadeOnlineConfigLabel(c:ArcadePlayConfig){const r=arcadeRuleDetails(c);const labels=[r.usesLine?`N° ${c.catalogLine}`:'',r.usesVariant?(c.catalogVariant==='doubles'?'Doubles':c.catalogVariant==='triples'?'Triples':'Classique'):'',r.usesRounds?`${c.catalogRounds} ${r.roundUnit.toLowerCase()}`:'',r.usesTarget&&c.catalogChallengeId!=='controlled-roulette'&&c.catalogChallengeId!=='green-zone'?`Cible ${c.catalogTarget}`:'',r.usesStep?`Pas ${c.catalogStep}`:'',r.usesRange?`Plage ${c.catalogMin}–${c.catalogMax}`:'',r.usesLives?`${c.catalogLives} vies`:'',['safe','controlled-roulette'].includes(c.catalogChallengeId)?`Parcours ${c.catalogSeed}`:''];return labels.filter(Boolean).join(' · ')||'Règlement standard';}
export function arcadeOnlineSubmission(body:any){
 const bad=(message:string):never=>{throw Object.assign(new Error(message),{status:400,code:'arcade_invalid_evidence'});};
 const c=parseArcadeOnlineKey(String(body?.target||''));if(!c)return bad('Configuration ONLINE invalide.');
 if(!Array.isArray(body.entries)||body.entries.length<1||body.entries.length>20000)return bad('Journal absent ou trop long.');
 const needsChoice=['kings-choice','controlled-roulette'].includes(c.catalogChallengeId);
 const entries:ArcadeHit[]=body.entries.map((h:any,i:number)=>{
  if(!h||!['G','P','D','T','BULL','DBULL','MISS'].includes(h.zone)||(['G','P','D','T'].includes(h.zone)?!Number.isInteger(h.segment)||h.segment<1||h.segment>20:h.segment!==null))return bad('Impact invalide.');
  if(needsChoice&&(!validVariant(h.choice)||h.choice!==body.entries[i-i%3]?.choice))return bad('Le choix de zone doit rester identique pendant la volée.');
  return {pid:'online',zone:h.zone,segment:h.segment,...(needsChoice?{choice:h.choice}:{})};
 });
 // The first completed prefix is the end of the session. Some old scoring modes
 // only test completion after a replay; reject evidence that appends extra darts.
 const result=evaluateArcadeProgress(entries,c,entries,'online');
 if(!result.complete||result.attempts!==entries.length||(entries.length>1&&evaluateArcadeProgress(entries.slice(0,-1),c).complete))return bad('Parcours incomplet ou impacts après la fin.');
 const target=arcadeOnlineKey(c),min=arcadeOnlineMin(target);
 return {target,rule:'arcade',visits:c.catalogRounds,score:min?result.attempts:result.score,darts:result.attempts,bestStreak:result.bestStreak,accuracy:result.accuracy,stats:{arcadeEvidenceVersion:1,exerciseConfig:{...c,exerciseType:'arcade',rule:'arcade',visits:c.catalogRounds},entries:entries.map(h=>({...h,hit:h.zone==='G'||h.zone==='P'?'S':h.zone==='BULL'?'25':h.zone==='DBULL'?'50':h.zone})),visitScores:result.visitScores,hitResults:result.hitResults,scoreHistory:result.scoreHistory}};
}
