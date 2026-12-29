import { isTenpinRecord, restoreTenpinRecord, tenpinRecord, tenpinVariantOfRecord } from "../../engine/bowling/bowlingHistory";
import type { BowlingVariant } from "../../engine/bowling/bowlingEngine";

export type BowlingPeriod = "all"|"30"|"90"|"365";
export type BowlingSubject = "player"|"team"|"member";
export type BowlingSample = {
  id:string; name:string; subject:BowlingSubject; matchId:string; date:number; variant:BowlingVariant;
  score:number|null; adjusted:number|null; competitive:boolean; won:boolean;
  frames:number; rolls:number; pins:number; strikes:number; actual:number|null; awarded:number|null;
  chances:number|null; strikeFrames:number|null; spares:number; spareChances:number|null; opens:number|null;
  firstPins:number|null; firstCount:number|null; fouls:number; gutters:number|null; streak:number|null;
};
export type BowlingStatsMatch={id:string;date:number;variant:BowlingVariant;scoreLine:string;samples:BowlingSample[]};
const int=(v:unknown,min=0,max=Number.MAX_SAFE_INTEGER):number|null=>typeof v==="number"&&Number.isInteger(v)&&v>=min&&v<=max?v:null;
const n=(v:unknown)=>int(v)??0;
const date=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)&&v>0?v:0;
const text=(v:unknown,fallback:string)=>typeof v==="string"&&v.trim()?v:fallback;
const ids=(v:unknown)=>new Set<string>(Array.isArray(v)?v.filter(x=>typeof x==="string"):[]);
const optional=(v:unknown)=>int(v);
const rate=(a:number,b:number)=>b>0?100*a/b:null;
const sum=(values:number[])=>values.reduce((a,b)=>a+b,0);
const noTapVariant=(variant:BowlingVariant)=>variant==="no-tap-9"||variant==="no-tap-8";
const valid=(s:any)=>s&&typeof s.id==="string"&&s.id&&int(s.finalScore,0,300)!==null&&s.framesCompleted===10&&int(s.rolls,1,21)!==null&&int(s.creditedPinfall,0,210)!==null&&int(s.strikes,0,12)!==null&&int(s.spareFrames,0,10)!==null&&int(s.fouls,0,21)!==null;
function savedSummary(row:any){
  return row.summary?.tenpinStats?row.summary:row.payload?.summary?.tenpinStats?row.payload.summary:row.compact?.d?.tp?.summary??row.payload?.compact?.d?.tp?.summary;
}
export function bowlingStatsNeedsHydration(row:any){
  const summary=savedSummary(row);
  if(!Array.isArray(summary?.tenpinStats)||!summary.tenpinStats.length||!summary.tenpinStats.every(valid))return true;
  const variant=tenpinVariantOfRecord({...row,summary});
  return (variant==="baker"&&!Array.isArray(summary.bakerMemberStats))||
    (noTapVariant(variant)&&summary.tenpinStats.some((s:any)=>int(s.actualStrikes,0,12)===null||int(s.awardedStrikes,0,12)===null))||
    (variant==="handicap"&&summary.tenpinStats.some((s:any)=>int(s.adjustedScore,0,600)===null));
}
function summaryOf(row:any){
  const summary=savedSummary(row);
  if(!bowlingStatsNeedsHydration(row)&&Array.isArray(summary?.tenpinStats)&&summary.tenpinStats.length&&summary.tenpinStats.every(valid))return summary;
  // Older/light records may carry only a canonical state. Never invent statistics.
  try{return tenpinRecord(restoreTenpinRecord(row),true).summary;}catch{return Array.isArray(summary?.tenpinStats)&&summary.tenpinStats.length&&summary.tenpinStats.every(valid)?summary:null;}
}

/** History V4 is read-only here: only finished Ten-pin records; never Darts' Bowling game. */
export function bowlingStatsMatches(records:readonly any[]):BowlingStatsMatch[]{
  const matches=new Map<string,{match:BowlingStatsMatch;updated:number}>();
  for(const row of records){
    if(!isTenpinRecord(row)||row.status!=="finished"||!row.id||row.sport==="darts"||row.game?.sport==="darts")continue;
    const summary=summaryOf(row);if(!summary)continue;
    const variant=tenpinVariantOfRecord({...row,summary});
    const id=String(row.id),key=text(row.matchId,id),played=date(row.createdAt),updated=date(row.updatedAt);
    const prev=matches.get(key);if(prev&&prev.updated>=updated)continue;
    const stats:any[]=summary.tenpinStats,winners=ids(summary.winnerIds),teamWinners=ids(summary.teamWinnerIds);
    for(const entry of Array.isArray(summary.teamScores)?summary.teamScores:[])if(teamWinners.has(entry?.team?.id))for(const pid of ids(entry.team.playerIds))winners.add(pid);
    const competitive=new Set(stats.filter(valid).map(s=>s.id)).size>1;
    const samples:BowlingSample[]=[],seen=new Set<string>();
    for(const s of stats){
      if(!valid(s)||seen.has(s.id))continue;seen.add(s.id);
      const adjusted=variant==="handicap"?int(s.adjustedScore,0,600):s.finalScore;
      // No Tap older records without actual/awarded breakdown must not claim real strikes.
      const actual=variant==="no-tap-9"||variant==="no-tap-8"?int(s.actualStrikes):int(s.actualStrikes??s.strikes);
      const awarded=int(s.awardedStrikes);
      samples.push({id:s.id,name:text(s.name,s.id),subject:variant==="baker"?"team":"player",matchId:id,date:played,variant,
        score:s.finalScore,adjusted,competitive,won:competitive&&winners.has(s.id),
        frames:10,rolls:n(s.rolls),pins:n(s.creditedPinfall),strikes:n(s.strikes),actual,awarded:noTapVariant(variant)?awarded:(awarded??0),
        chances:optional(s.strikeOpportunities),strikeFrames:optional(s.strikeFrames),spares:n(s.spareFrames),spareChances:optional(s.spareChances),opens:optional(s.openFrames),
        firstPins:optional(s.firstBallPins),firstCount:optional(s.firstBallCount),fouls:n(s.fouls),gutters:optional(s.gutters),streak:optional(s.longestStrikeStreak)});
    }
    if(variant==="baker"){
      const members=Array.isArray(summary.bakerMemberStats)?summary.bakerMemberStats:[];
      const memberIds=new Set<string>();
      for(const m of members){
        if(!m||typeof m.id!=="string"||memberIds.has(m.id)||!seen.has(m.teamId)||int(m.frames,0,10)===null||int(m.rolls,0,21)===null)continue;
        memberIds.add(m.id);
        samples.push({id:m.id,name:text(m.name,m.id),subject:"member",matchId:id,date:played,variant,
          score:null,adjusted:null,competitive,won:competitive&&winners.has(m.teamId),frames:m.frames,rolls:m.rolls,pins:n(m.pins),strikes:n(m.strikes),actual:n(m.strikes),awarded:0,
          chances:null,strikeFrames:null,spares:n(m.spares),spareChances:null,opens:null,firstPins:null,firstCount:null,fouls:n(m.fouls),gutters:null,streak:null});
      }
    }
    if(samples.length)matches.set(key,{updated,match:{id,date:played,variant,scoreLine:text(summary.scoreLine,stats.map(s=>s.name+" "+s.finalScore).join(" · ")),samples}});
  }
  return [...matches.values()].map(x=>x.match).sort((a,b)=>a.date-b.date||a.id.localeCompare(b.id));
}
export function bowlingPeriodMatches(matches:readonly BowlingStatsMatch[],variant:BowlingVariant,period:BowlingPeriod="all",now=Date.now()){
  const start=period==="all"?0:now-Number(period)*86400000;
  return matches.filter(m=>m.variant===variant&&(period==="all"||(m.date>=start&&m.date<=now)));
}
const totalOptional=(samples:BowlingSample[],key:"chances"|"strikeFrames"|"spareChances"|"opens"|"firstPins"|"firstCount"|"gutters"|"actual"|"awarded")=>samples.every(s=>s[key]!==null)?sum(samples.map(s=>s[key]!)):null;
const maxOptional=(values:(number|null)[])=>values.every(v=>v!==null)&&values.length?Math.max(...values as number[]):null;
export function bowlingProfileStats(matches:readonly BowlingStatsMatch[],subject:BowlingSubject){
  const groups=new Map<string,BowlingSample[]>();
  for(const m of matches)for(const s of m.samples)if(s.subject===subject){const list=groups.get(s.id)??[];list.push(s);groups.set(s.id,list);}
  return [...groups].map(([id,input])=>{
    const samples=[...input].sort((a,b)=>a.date-b.date||a.matchId.localeCompare(b.matchId)),latest=samples.at(-1)!;
    const values=samples.flatMap(s=>s.score===null?[]:[s.score]),adjusted=samples.flatMap(s=>s.adjusted===null?[]:[s.adjusted]);
    const games=samples.length,competitive=samples.filter(s=>s.competitive).length,wins=samples.filter(s=>s.won).length;
    const average=values.length?sum(values)/values.length:null,adjustedAverage=adjusted.length===games?sum(adjusted)/games:null;
    const frames=sum(samples.map(s=>s.frames)),rolls=sum(samples.map(s=>s.rolls)),pins=sum(samples.map(s=>s.pins)),strikes=sum(samples.map(s=>s.strikes)),spares=sum(samples.map(s=>s.spares));
    const chances=totalOptional(samples,"chances"),spareChances=totalOptional(samples,"spareChances"),firstPins=totalOptional(samples,"firstPins"),firstCount=totalOptional(samples,"firstCount"),opens=totalOptional(samples,"opens");
    return {id,name:latest.name,subject,samples,games,competitive,wins,winRate:rate(wins,competitive),average,adjustedAverage,high:values.length?Math.max(...values):null,adjustedHigh:adjusted.length===games?Math.max(...adjusted):null,low:values.length?Math.min(...values):null,
      frames,rolls,pins,pinAverage:rolls?pins/rolls:null,strikes,actual:totalOptional(samples,"actual"),awarded:totalOptional(samples,"awarded"),strikeFrames:totalOptional(samples,"strikeFrames"),opens,spares,strikeRate:chances===null?null:rate(strikes,chances),spareRate:spareChances===null?null:rate(spares,spareChances),
      firstAverage:firstPins===null||firstCount===null||!firstCount?null:firstPins/firstCount,streak:maxOptional(samples.map(s=>s.streak)),fouls:sum(samples.map(s=>s.fouls)),gutters:totalOptional(samples,"gutters"),
      perfect:values.length?values.filter(v=>v===300).length:null,clean:opens===null?null:samples.filter(s=>s.opens===0).length,
      regularity:average===null?null:Math.sqrt(sum(values.map(v=>(v-average)**2))/values.length),
      recent:values.length?sum(values.slice(-5))/Math.min(values.length,5):null};
  });
}
export type BowlingProfileStats=ReturnType<typeof bowlingProfileStats>[number];
export type BowlingRankingMetric="average"|"high"|"adjustedAverage"|"adjustedHigh"|"winRate"|"games"|"pinAverage"|"streak";
export function bowlingRank(rows:readonly BowlingProfileStats[],metric:BowlingRankingMetric){
  const sorted=rows.filter(r=>r[metric]!==null).sort((a,b)=>b[metric]!-a[metric]!||a.name.localeCompare(b.name));
  return sorted.map((row,i)=>({...row,rank:i===0?1:sorted.findIndex(r=>r[metric]===row[metric])+1}));
}
export function bowlingProgress(profile:BowlingProfileStats,limit=20){
  const samples=profile.samples;
  return samples.map((s,i)=>{
    const value=s.subject==="member"?(s.rolls?s.pins/s.rolls:null):s.score;
    const window=samples.slice(Math.max(0,i-4),i+1).flatMap(x=>x.subject==="member"?(x.rolls?[x.pins/x.rolls]:[]):x.score===null?[]:[x.score]);
    return {id:s.matchId,date:s.date,game:i+1,value,moving:window.length?sum(window)/window.length:null,adjusted:s.variant==="handicap"?s.adjusted:null};
  }).slice(-limit);
}
export function bowlingScoreBands(row:BowlingProfileStats){
  return [{name:"0–99",min:0,max:99},{name:"100–149",min:100,max:149},{name:"150–199",min:150,max:199},{name:"200–249",min:200,max:249},{name:"250–300",min:250,max:300}].map(b=>({...b,value:row.samples.filter(s=>s.score!==null&&s.score>=b.min&&s.score<=b.max).length}));
}
/** All variant participations, but never mix their scores or records. */
export function bowlingHomeKpis(matches:readonly BowlingStatsMatch[],profileId?:string|null){
  const personal=profileId?matches.filter(m=>m.samples.some(s=>s.id===profileId&&s.subject!=="team")):[];
  const classic=bowlingProfileStats(personal.filter(m=>m.variant==="classic"),"player").find(r=>r.id===profileId);
  return {games:personal.length,classicGames:classic?.games??0,high:classic?.high??null,average:classic?.average??null,wins:personal.filter(m=>m.samples.some(s=>s.id===profileId&&s.won)).length};
}
