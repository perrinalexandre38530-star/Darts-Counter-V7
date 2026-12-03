/** Saisons astronomiques pour l'hémisphère nord (équinoxes et solstices).
 * Les instants sont stockés en UTC pour fonctionner dans tous les fuseaux.
 * Les saisons ne changent pas le 1er du mois. */
export type AppSeason = "winter" | "spring" | "summer" | "autumn";
const TRANSITIONS: Record<number, readonly [string,string,string,string]> = {
  2020:["2020-03-20T03:49:37Z","2020-06-20T21:43:41Z","2020-09-22T13:30:38Z","2020-12-21T10:02:19Z"],
  2021:["2021-03-20T09:37:28Z","2021-06-21T03:32:09Z","2021-09-22T19:21:04Z","2021-12-21T15:59:18Z"],
  2022:["2022-03-20T15:33:24Z","2022-06-21T09:13:51Z","2022-09-23T01:03:42Z","2022-12-21T21:48:12Z"],
  2023:["2023-03-20T21:24:25Z","2023-06-21T14:57:50Z","2023-09-23T06:49:59Z","2023-12-22T03:27:22Z"],
  2024:["2024-03-20T03:06:24Z","2024-06-20T20:51:00Z","2024-09-22T12:43:39Z","2024-12-21T09:20:34Z"],
  2025:["2025-03-20T09:01:29Z","2025-06-21T02:42:16Z","2025-09-22T18:19:20Z","2025-12-21T15:03:05Z"],
  2026:["2026-03-20T14:45:58Z","2026-06-21T08:24:30Z","2026-09-23T00:05:13Z","2026-12-21T20:50:14Z"],
  2027:["2027-03-20T20:24:42Z","2027-06-21T14:10:50Z","2027-09-23T06:01:42Z","2027-12-22T02:42:09Z"],
  2028:["2028-03-20T02:17:09Z","2028-06-20T20:02:01Z","2028-09-22T11:45:19Z","2028-12-21T08:19:40Z"],
  2029:["2029-03-20T08:01:59Z","2029-06-21T01:48:18Z","2029-09-22T17:38:30Z","2029-12-21T14:14:07Z"],
  2030:["2030-03-20T13:52:06Z","2030-06-21T07:31:19Z","2030-09-22T23:26:53Z","2030-12-21T20:09:37Z"],
};
const ORDER: readonly AppSeason[] = ["spring","summer","autumn","winter"];
function previewSeason(): AppSeason | null {
  if (typeof window === "undefined") return null;
  try {
    const value = new URLSearchParams(window.location.search).get("seasonPreview");
    return ORDER.includes(value as AppSeason) ? value as AppSeason : null;
  } catch { return null; }
}
export function getAppSeason(date: Date = new Date()): AppSeason {
  const preview=previewSeason();
  if (preview) return preview;
  const year=date.getUTCFullYear();
  const timestamps=TRANSITIONS[year];
  const instant=date.getTime();
  if (timestamps) {
    for(let i=3;i>=0;i--) if (instant>=Date.parse(timestamps[i])) return ORDER[i];
    return "winter";
  }
  // Fallback hors plage des éphémérides : dates proches des équinoxes/solstices,
  // sans revenir aux débuts des saisons météorologiques.
  const month=date.getUTCMonth(),day=date.getUTCDate();
  if(month<2 || month===2 && day<20) return "winter";
  if(month<5 || month===5 && day<21) return "spring";
  if(month<8 || month===8 && day<22) return "summer";
  if(month<11 || month===11 && day<21) return "autumn";
  return "winter";
}
export const SEASON_THEMES: Record<AppSeason,{color:string;glow:string;label:string;emoji:string}>={
  winter:{color:"#a9dcff",glow:"rgba(93,177,245,.27)",label:"Hiver",emoji:"❄"},
  spring:{color:"#b8f2a1",glow:"rgba(101,208,123,.22)",label:"Printemps",emoji:"✿"},
  summer:{color:"#ffda82",glow:"rgba(255,184,75,.25)",label:"Été",emoji:"☀"},
  autumn:{color:"#f4b780",glow:"rgba(224,114,55,.26)",label:"Automne",emoji:"❧"},
};
export function getSeasonHeaderBackground(date: Date = new Date()): string {
  const theme=SEASON_THEMES[getAppSeason(date)];
  return `radial-gradient(ellipse at 90% 0%,${theme.glow},transparent 52%),linear-gradient(135deg,rgba(8,10,20,.98),rgba(14,18,34,.98))`;
}
