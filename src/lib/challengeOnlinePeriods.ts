/** Rankings by calendar period in UTC, using server publication time (not claimed play time). */
export const ONLINE_PERIODS=['all','week','month','year'] as const;
export type OnlinePeriod=typeof ONLINE_PERIODS[number];
export function onlinePeriodBounds(period:Exclude<OnlinePeriod,'all'>, now=new Date()){
 const year=now.getUTCFullYear(),month=now.getUTCMonth(),day=now.getUTCDate();
 const start=period==='year'?new Date(Date.UTC(year,0,1)):period==='month'?new Date(Date.UTC(year,month,1)):new Date(Date.UTC(year,month,day-(now.getUTCDay()+6)%7));
 return {start:start.toISOString(),end:now.toISOString()};
}
