/** Read-only precision collection. Never infer a bed from a total score. */
import { historyCanonicalKey, participantId } from './historyIdentityDedupe';
import { isDartsRecord } from './dartsTelemetry';

export const SEGMENTS = [...(['S','D','T'] as const).flatMap(r => Array.from({length:20}, (_,i) => `${r}${i+1}`)), 'B25','B50'];
export type PerfectVisit = { playerId:string; key:string; mode:string; date:number; matchId:string; segment:string|null; dartSetId:string; };
const str = (v:any) => String(v ?? '').trim();
const arr = (v:any):any[] => Array.isArray(v) ? v : [];
const pid = (v:any) => [v?.teamMemberId,v?.playerId,v?.participantId,v?.pid,v?.actorId,v?.by,v?.profileId,v?.entityId,v?.uid,v?.p,v?.player?.id,v?.participant?.id].map(str).find(Boolean)||'';
const stamp = (v:any) => {const n = typeof v === 'string' && !/^\d+$/.test(v) ? Date.parse(v) : Number(v); return Number.isFinite(n) && n>0 ? n : 0;};
const synthetic = (v:any) => Boolean(v && (v.scoreOnly || v.synthetic || v.isSynthetic || v.autoFilled || v.missingAsMiss || v.source === "missing_dart_miss" || v.visitScoreInput != null || /visit_score|score_only|aggregate_visit|synthetic|inferred|estimated/i.test(str(v.source)+' '+str(v.scoreInputMode)) || (v.meta && (v.meta.synthetic || v.meta.scoreOnly || v.meta.perfectEvidenceUnknown))));
/** MISS is a known dart, null means insufficient or contradictory evidence. */
export function exactSegment(d:any):string|null {
  if (d == null || synthetic(d)) return null;
  if (typeof d === 'string') {
    const s=d.trim().toUpperCase().replace(/\s+/g,'');
    if (['MISS','M','0'].includes(s)) return 'MISS';
    if (['25','BULL','BULL25','B25','SB','OB','S25'].includes(s)) return 'B25';
    if (['50','DBULL','BULL50','B50','DB','IB','D25'].includes(s)) return 'B50';
    return /^[SDT](?:[1-9]|1\d|20)$/.test(s) ? s : null;
  }
  if (typeof d !== 'object' || Array.isArray(d)) return null;
  if (d.isMiss === true) return 'MISS';
  const rawRing=str(d.bed ?? d.ring ?? d.hit ?? d.zone ?? d.type ?? d.kind).toUpperCase();
  const ring=({SINGLE:'S',DOUBLE:'D',TRIPLE:'T',G:'S',P:'S',B25:'BULL',B50:'DBULL'} as Record<string,string>)[rawRing]||rawRing;
  const n=Number(d.v ?? d.segment ?? d.number ?? d.value ?? d.n);
  const raw=d.mult ?? d.multiplier ?? d.m;
  const m=({'S':1,'D':2,'T':3} as Record<string,number>)[str(raw).toUpperCase()] ?? Number(raw);
  if (ring==='MISS' || n===0 || m===0) return 'MISS';
  if (['BULL','SB','OB','BULL25','25'].includes(ring)) return 'B25';
  if (['DBULL','DB','IB','BULL50','50'].includes(ring)) return 'B50';
  const r = ['S','D','T'].includes(ring) ? ring : ({1:'S',2:'D',3:'T'} as Record<number,string>)[m];
  if (r && raw != null && ({S:1,D:2,T:3} as Record<string,number>)[r] !== m) return null;
  if (r && n===25) return r==='S'?'B25':r==='D'?'B50':null;
  if (r && n===50 && (r==='S'||r==='D')) return 'B50';
  if (r && Number.isInteger(n) && n>=1 && n<=20) return `${r}${n}`;
  if (r || raw != null) return null;
  return typeof (d.label??d.dartLabel??d.code) === 'string' ? exactSegment(d.label??d.dartLabel??d.code) : null;
}
export function perfectSegment(darts:unknown[]):string|null {
  if (!Array.isArray(darts)||darts.length!==3) return null;
  const keys=darts.map(exactSegment);
  return keys[0] && keys[0]!=='MISS' && keys.every(k=>k===keys[0]) ? keys[0] : null;
}
function bot(p:any) {return Boolean(p?.isBot || p?.bot || p?.cpu || p?.botLevel || p?.type==='bot' || p?.kind==='bot' || /^(bot[_:-]|cpu[_:-])/i.test(participantId(p)));}
function players(rec:any) {
  const p=rec.payload || {};
  return [rec.players,p.players,rec.summary?.players,p.summary?.players,p.config?.players,p.cfg?.players,p.state?.players,p.stats?.players].flatMap(arr);
}
export function perfectProfileKey(profile:any):string {return historyCanonicalKey({},profile);}
function identity(rec:any,id:string,profiles:any[],resolve:(id:string)=>string) {
  const candidates=players(rec).filter(p=>[participantId(p),str(p.playerId),str(p.temporaryPlayerId),str(p.pid)].includes(id));
  const exact=profiles.find(p=>participantId(p)===id);
  const source=candidates.find(p=>p.name)||candidates[0]||exact||{id};
  if (bot({id}) || candidates.some(bot) || bot(exact)) return null;
  if (candidates.some(p=>p.isTeam || (arr(p.teamMembers).length>0 && !exact))) return null;
  const key=historyCanonicalKey(rec,source);
  const links=[rec.quickProfileLinks,rec.summary?.quickProfileLinks,rec.payload?.quickProfileLinks,rec.payload?.summary?.quickProfileLinks];
  const explicit=[...links.map(m=>str(m?.[id])),...candidates.map(p=>str(p.profileId)),id].filter(Boolean);
  const mapped=new Set(explicit.map(resolve).filter(Boolean));
  const matches=profiles.filter(p=>perfectProfileKey(p)===key || mapped.has(resolve(participantId(p))) || arr(p.aliases).some(a=>typeof a==='string' && explicit.includes(a)));
  const canonicals=profiles.filter(p=>mapped.has(participantId(p)));
  const canonical=canonicals.length===1?canonicals[0]:undefined;
  const linked=exact || (matches.length===1 ? matches[0] : canonical);
  if (bot(linked) || /^team[:_-]/i.test(id)) return null;
  return linked ? perfectProfileKey(linked) : key;
}
function derived(v:any) {return /^((record|payload)\.)/.test(str(v?.source));}
// Pick one authoritative representation only; never sum mirrored arrays or reconstruct flat score lists.
function rawVisits(rec:any):any[] {
  const p=rec.payload || {};
  const mode=str(rec.kind ?? rec.mode ?? p.mode ?? rec.game?.mode).toLowerCase();
  // Indexed per-dart logs (Cricket, Killer): exact positions and leg are required.
  const eventLists = [p.cricketEvents,p.cricketDartLog,p.visitHistory,p.events,p.dartLog,p.dartEvents,rec.cricketEvents,rec.visitHistory,rec.events,p.summary?.visitHistory];
  for(const rows of eventLists) {
    if (!Array.isArray(rows) || !rows.some(e=>pid(e)&&e.visitIndex!=null&&e.dartIndex!=null&&(e.ring||e.bed||e.hit||e.zone||e.throw||e.dart))) continue;
    const groups=new Map<string,any>();
    for (const e of rows) {
      if (!pid(e)||e.visitIndex==null||e.dartIndex==null||!(e.ring||e.bed||e.hit||e.zone||e.throw||e.dart)) continue;
      const slot=Number(e.dartIndex); if (!Number.isInteger(slot)||slot<0||slot>2) continue;
      const key=JSON.stringify([pid(e),e.legId??e.legIndex??e.legNo??'',e.setId??e.setIndex??'',e.visitIndex,e.roundIndex??'']);
      const g=groups.get(key)||{playerId:pid(e),darts:[null,null,null],slots:new Map<number,string|null>(),date:e.timestamp??e.at??e.t,invalid:false};
      const dart=e.throw??e.dart??e;
      const value=synthetic(e)?null:exactSegment(dart);
      if(g.slots.has(slot)&&g.slots.get(slot)!==value) g.invalid=true;
      g.slots.set(slot,value);g.darts[slot]=dart; if(value===null)g.invalid=true;
      groups.set(key,g);
    }
    const complete=[...groups.values()].filter(g=>!g.invalid&&g.slots.size===3);
    if(complete.length)return complete;
  }
  // Challenge records store a chronological 3-dart turn per participant. Only explicit segments are eligible.
  if (mode==='challenge' && Array.isArray(p.entries)) {
    const out=[]; for(let i=0;i+2<p.entries.length;i+=3){const darts=p.entries.slice(i,i+3);const id=pid(darts[0]);if(id&&darts.every((d:any)=>pid(d)===id))out.push({playerId:id,darts});}return out;
  }
  // Some engines store named arrays inside the payload or participant rows.
  // Never combine mirrors; prefer the first representation with real visit boundaries.
  const sourceKeys=['visitHistory','visitsHistory','visits','volleyHistory','volleys','turns','turnHistory','history','visitLog','events','dartLog'];
  const roots=[p,p.summary,rec,rec.summary,p.state,p.stateSnapshot,p.finalState,p.result,p.stats];
  const arrays=[p.visitHistory,p.visitsHistory,p.__legStats?.visits,rec.__legStats?.visits,p.summary?.__legStats?.visits,rec.summary?.__legStats?.visits,...roots.flatMap(root=>sourceKeys.map(k=>root?.[k]))];
  const normalize=(rows:any,owner='')=>arr(rows).flatMap(v=>{
    if(!v||derived(v))return [];
    const darts=[v.darts,v.throw,v.turnDarts,v.visitDarts,v.volley,v.hits,v.dartResults].find(Array.isArray);
    const playerId=pid(v)||owner;
    return playerId&&darts?.length ? [{...v,playerId,darts}] : [];
  });
  const usable=(rows:any[])=>rows.some(v=>!synthetic(v)&&v.darts.length===3&&v.darts.every((d:any)=>exactSegment(d)!==null));
  for(const rows of arrays){const normalized=normalize(rows);if(usable(normalized))return normalized;}
  for(const legs of [p.legs,p.legDetails,p.legSummaries,p.__legStats?.legs,rec.legs,rec.summary?.legs]){
    if(!Array.isArray(legs))continue;
    const grouped=legs.flatMap((leg,i)=>{for(const k of sourceKeys){const rows=normalize(leg?.[k]);if(usable(rows))return rows.map(v=>({...v,legId:v.legId??leg.id??leg.legNo??i}));}return [];});
    if(usable(grouped))return grouped;
  }
  // Player-scoped logs are authoritative only inside their own player row.
  for(const root of roots){
    for(const source of [root?.players,root?.perPlayer,root?.entities]){
      const entries=Array.isArray(source)?source.map(p=>[participantId(p),p]):Object.entries(source||{});
      const grouped=entries.flatMap(([id,player]:any)=>{for(const k of sourceKeys){const rows=normalize(player?.[k],id);if(usable(rows))return rows;}return [];});
      if(usable(grouped))return grouped;
    }
  }
  // Legacy X01 replay batches carry a common timestamp for the three exact
  // manual darts. Do not chunk a flat score/dart stream or cross a player/leg.
  if(mode==='x01'||mode.startsWith('x01_')){
    for(const replay of [p.replayDarts,rec.replayDarts,p.darts,rec.darts]){
      if(!Array.isArray(replay))continue;
      const groups:any[]=[];let previous='';let row:any=null;
      for(const dart of replay){
        const id=pid(dart),ts=dart?.ts??dart?.timestamp;
        const batch=id&&ts!=null&&['manual','keypad'].includes(str(dart?.source))?JSON.stringify([id,ts,dart.legNo??dart.legIndex??'',dart.setNo??dart.setIndex??'']):'';
        if(!batch){previous='';row=null;continue;}
        if(batch!==previous||!row){row={playerId:id,darts:[],timestamp:ts};groups.push(row);previous=batch;}
        row.darts.push(dart);
      }
      if(usable(groups))return groups;
    }
  }
  // Imported explicit telemetry without generated/score-only provenance is usable.
  for(const rows of [p.telemetry?.visits,p.dartTelemetry?.visits,rec.telemetry?.visits]){
    const normalized=normalize(rows);if(usable(normalized))return normalized;
  }
  return [];
}
/** A set is attributed only using recorded per-visit/per-player evidence; never the current favorite. */
export function recordedPerfectDartSet(rec:any,v:any,playerId:string):string {
  const p=rec.payload||{};
  const direct=str(v.dartSetId??v.dartsetId??v.dartPresetId); if(direct)return direct;
  const maps=[p.dartSetIdsByPlayer,p.meta?.dartSetIdsByPlayer,rec.dartSetIdsByPlayer,rec.meta?.dartSetIdsByPlayer,rec.summary?.dartSetIdsByPlayer,p.summary?.dartSetIdsByPlayer,p.summary?.meta?.dartSetIdsByPlayer];
  const ids=new Set(maps.map(m=>str(m?.[playerId])).filter(Boolean));
  if(ids.size>1)return '';
  if(ids.size===1)return [...ids][0]!;
  const recorded=players(rec).filter(q=>participantId(q)===playerId).map(q=>str(q.dartSetId??q.dartsetId??q.dartPresetId)).filter(Boolean);
  return new Set(recorded).size===1?recorded[0]! : '';
}
export function extractPerfectVisits(rec:any,profiles:any[]=[],resolve:(id:string)=>string=id=>id):PerfectVisit[] {
  if (!rec || rec.deleted || rec.conflictOf || rec.status!=='finished' || !isDartsRecord(rec,rec.payload)) return [];
  const p=rec.payload||{};
  const matchId=str(rec.matchId)||str(rec.sessionId)||str(rec.resumeId)||str(p.matchId)||str(p.sessionId)||str(rec.id); if(!matchId)return [];
  const mode=str(p.mode??rec.kind??rec.mode??rec.game?.mode)||'darts';
  const out:PerfectVisit[]=[]; const seen=new Set<string>();
  const identities=new Map<string,string|null>();
  const sets=new Map<string,string>();
  for(const [index,v] of rawVisits(rec).entries()) {
    if(synthetic(v)||v.darts.length!==3||v.darts.some((d:any)=>exactSegment(d)===null)) continue;
    const playerId=pid(v);
    if(!identities.has(playerId))identities.set(playerId,identity(rec,playerId,profiles,resolve));
    const key=identities.get(playerId);if(!key)continue;
    const id=str(v.id??v.visitId??v.idx); const unique=id?JSON.stringify([playerId,v.legId??v.legNo??v.legIndex??v.leg??'',v.setId??v.setNo??v.setIndex??v.set??'',id]):String(index);
    if(seen.has(unique))continue;seen.add(unique);
    const directSet=str(v.dartSetId??v.dartsetId??v.dartPresetId);
    if(!sets.has(playerId))sets.set(playerId,recordedPerfectDartSet(rec,{},playerId));
    const dartSetId=directSet||sets.get(playerId)||"";
    out.push({playerId,key,mode,date:stamp(v.endedAt??v.date??v.createdAt??v.timestamp??v.at)||stamp(rec.finishedAt??rec.updatedAt??rec.createdAt),matchId,segment:perfectSegment(v.darts),dartSetId});
  }
  return out;
}
export function summarizePerfectVisits(visits:PerfectVisit[]) {
  const segments=Object.fromEntries(SEGMENTS.map(s=>[s,{count:0,first:0,last:0}])) as Record<string,{count:number;first:number;last:number}>;
  let total=0;
  for(const v of visits)if(v.segment&&segments[v.segment]){const s=segments[v.segment]!;s.count++;total++;if(v.date){s.first=s.first?Math.min(s.first,v.date):v.date;s.last=Math.max(s.last,v.date);}}
  return {segments,total,closed:Object.values(segments).filter(s=>s.count>0).length,observed:visits.length};
}
