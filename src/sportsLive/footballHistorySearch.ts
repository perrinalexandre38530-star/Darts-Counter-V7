import {footballCompetitionCode} from './officialStandings';
const COUNTRIES:Record<string,string>={PL:'GB',ELC:'GB',FL1:'FR',BL1:'DE',SA:'IT',PD:'ES',DED:'NL',PPL:'PT',BSA:'BR'};
export type FootballSearchFilters={year:string;competition:string;country:string;source:string};
export function footballSearchPlan(filters:FootballSearchFilters,cursor:string,now=new Date()) {
  const code=filters.competition?footballCompetitionCode(filters.competition,filters.country):null;
  if(filters.competition&&!code)return null;
  if(!code){
    if(cursor||filters.year&&filters.year!==String(now.getUTCFullYear()))return null;
    const from=new Date(now);from.setUTCDate(from.getUTCDate()-6);
    const to=new Date(now);to.setUTCDate(to.getUTCDate()+1);
    return {path:`/matches?status=FINISHED&dateFrom=${from.toISOString().slice(0,10)}&dateTo=${to.toISOString().slice(0,10)}`,code:null,season:null,nextCursor:null};
  }
  if(!filters.year){if(cursor)return null;return {path:`/competitions/${code}/matches?status=FINISHED`,code,season:null,nextCursor:null};}
  const y=Number(filters.year);
  if(!Number.isInteger(y)||y<1970||y>now.getUTCFullYear())return null;
  if(cursor&&cursor!==`fd:${code}:${y}:previous`)return null;
  const season=cursor?y-1:y;
  return {path:`/competitions/${code}/matches?status=FINISHED&season=${season}`,code,season:String(season),nextCursor:cursor?null:`fd:${code}:${y}:previous`};
}
export function footballProviderCountry(row:any,code:string|null) {
  const c=String(row?.competition?.code||code||'').toUpperCase();
  // International competitions are not assigned to the host country.
  return COUNTRIES[c]||null;
}
export function footballFinalRows(raw:any,plan:NonNullable<ReturnType<typeof footballSearchPlan>>) {
  if(!raw||!Array.isArray(raw.matches))throw new Error('invalid_provider_response');
  if(plan.code&&raw.competition?.code&&raw.competition.code!==plan.code)throw new Error('wrong_competition');
  if(plan.season&&raw.filters?.season!=null&&String(raw.filters.season)!==plan.season)throw new Error('wrong_season');
  const seen=new Set<string>();
  return raw.matches.filter((row:any)=>{
    const id=String(row?.id??'');
    const score=row?.score?.fullTime;
    if(!/^\d+$/.test(id)||seen.has(id)||row?.status!=='FINISHED'||!row.homeTeam?.name||!row.awayTeam?.name||!row.utcDate||!Number.isFinite(Date.parse(row.utcDate))||!Number.isInteger(score?.home)||score.home<0||!Number.isInteger(score?.away)||score.away<0)return false;
    if(plan.code&&row.competition?.code&&row.competition.code!==plan.code)return false;
    seen.add(id);return true;
  });
}
