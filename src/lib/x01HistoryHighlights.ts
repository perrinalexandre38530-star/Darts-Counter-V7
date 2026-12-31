import { readX01RecordedVisits, parseRecordedX01Impact } from './x01HistoryTvStats';
import { detectLegAchievements, countAchievementEvents, readX01Achievements, type AchievementEvent } from './x01v3/x01Achievements';

export type X01HistoryHighlight = 'bigFish'|'nine'|'nineMiss';
/** Read-only events tied to the same chronological visit indices as the history view. */
export function projectX01HistoryHighlights(record:any) {
  const cfg=record?.payload?.config??record?.resume?.config??record?.config??{};
  const summary=record?.payload?.summary??record?.summary??{};
  const rules={startScore:cfg.startScore??summary.game?.startScore??summary.startScore??record?.payload?.startScore??record?.x01StartScore??record?.startScore,
    outMode:cfg.outMode??summary.game?.outMode??summary.outMode??record?.payload?.outMode??record?.x01OutMode??record?.outMode,
    gameMode:cfg.gameMode??record?.x01Variant,teams:cfg.teams??record?.teams};
  const groups=new Map<string,any[]>();
  const raw=readX01RecordedVisits(record);
  const globallyScoreOnly=!!(record?.isVisitScoreInput||record?.statsDetailAvailable===false||summary.isVisitScoreInput||summary.statsDetailAvailable===false)&&
    !raw.some(v=>v.scoreOnly||v.source==='visit_score'||v.scoreInputMode==='visit_score'||v.visitScoreInput!=null||(v.darts??[]).some?.((d:any)=>d?.source==='visit_score'));
  for(const [i,v] of raw.entries()){
    if(v.reconstructedRound||v.source==='estimated')continue;
    const set=Number(v.setNo??v.setIndex??v.currentSet),leg=Number(v.legInSet??v.currentLeg);
    if(!Number.isInteger(set)||set<1||!Number.isInteger(leg)||leg<1)continue;
    const darts=(v.darts??v.segments??v.hits??v.throws??[]);
    const mapped=Array.isArray(darts)?darts.map((d:any)=>{
      const hit=parseRecordedX01Impact(d);
      return hit?{...(typeof d==='object'?d:{}),segment:hit.seg,multiplier:hit.mult,...(d?.source==="estimated"?{autoFilled:true}:{})}: {segment:-1,multiplier:-1};
    }):[];
    const before=Number(v.scoreBefore??v.before??v.remainingBefore),after=Number(v.scoreAfter??v.after??v.remainingAfter);
    if(!Number.isFinite(before)||!Number.isFinite(after))continue;
    const bust=!!(v.bust??v.isBust), finish=!bust&&after===0&&before>0;
    const key=`${set}:${leg}`, group=groups.get(key)??[];
    group.push({...v,id:i+1,playerId:String(v.playerId??v.pid??v.profileId??v.p??''),before,after,score:before-after,
      bust,finish,scoreOnly:globallyScoreOnly||v.scoreOnly||v.source==='visit_score'||v.scoreInputMode==='visit_score',darts:mapped});
    groups.set(key,group);
  }
  const events:AchievementEvent[]=[];
  for(const [key,visits] of groups){
    const [set,leg]=key.split(':').map(Number);
    const detected=detectLegAchievements(visits,rules,set,leg);
    events.push(...detected);
    // A recorded 170-point checkout is itself evidence of the finish, even
    // when the archived impact detail was not saved. Never infer nine darts.
    for(const v of visits)if(v.playerId&&v.finish&&!v.bust&&v.before===170&&v.after===0&&
      !detected.some(e=>e.id==='bigFish'&&e.visitId===v.id))
      events.push({id:'bigFish',score:170,playerId:v.playerId,set,leg,visitId:v.id});
  }
  const saved=readX01Achievements(record)?.byPlayer;
  const covered=raw.length>0&&[...groups.values()].reduce((n,v)=>n+v.length,0)===raw.length;
  return {events,saved,rules,covered};
}
export function historyHighlightValue(projection:ReturnType<typeof projectX01HistoryHighlights>,pid:string,id:X01HistoryHighlight,complete:boolean,scope?:{set:number;leg:number}):string {
  // Nine-darter is a 501 double-out individual record, not a 9-dart 301 or team leg.
  if(id!=='bigFish'&&(Number(projection.rules.startScore)!==501||projection.rules.outMode!=='double'||['teams','team'].includes(String(projection.rules.gameMode))||Array.isArray(projection.rules.teams)&&projection.rules.teams.length))return '—';
  const events=scope?projection.events.filter(e=>e.set===scope.set&&e.leg===scope.leg):projection.events;
  const observed=countAchievementEvents(events)[pid]?.[id]??0;
  const saved=scope?0:projection.saved?.[pid]?.[id]??0;
  const value=Math.max(observed,saved);
  return complete&&projection.covered?String(value):value?value+'+':'—';
}
