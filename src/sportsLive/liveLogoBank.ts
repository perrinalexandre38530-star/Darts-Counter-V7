import { liveEndpoint } from "./liveEndpoint";
/** P10 — verified brand references are NOT competition logos or broadcast rights. */
export const LIVE_LOGO_BANK = [
 {id:'dartconnect',kind:'source',logoUrl:'https://www.dartconnect.com/wp-content/uploads/DC-Logo-Official-Use.png',pageUrl:'https://www.dartconnect.com/assets/'},
 {id:'dartconnect-tv',kind:'source',logoUrl:'https://www.dartconnect.com/wp-content/uploads/DCTV-Logo-Official-Use-Border.png',pageUrl:'https://www.dartconnect.com/assets/'},
] as const;
export function safeLiveLogoUrl(value:unknown):string|undefined {
 if(typeof value!=='string'||value.length>1600)return;
 try{const u=new URL(value);const host=u.hostname.toLowerCase();
 // No literal IPs, internal names, non-default ports or credentials.
 if(u.protocol!=='https:'||u.username||u.password||u.port||!host.includes('.')||!/[a-z]$/.test(host)||!/^([a-z0-9-]+\.)+[a-z0-9-]+$/.test(host)||/\.(local|localhost|internal|test|invalid|onion|home|lan)$/.test(host))return;
 u.hash='';return u.href;
 }catch{return;}
}
export function liveLogoProxy(sport:string,value:unknown):string|undefined {
 const url=safeLiveLogoUrl(value);return url?(/\.svg$/i.test(new URL(url).pathname)?url:liveEndpoint(`/api/sports-live/${encodeURIComponent(sport)}/logo?url=${encodeURIComponent(url)}`)):undefined;
}
export function sourceBrandLogo(id?:string|null,url?:string|null):string|undefined {
 if(id==='dartconnect'||id==='dartconnect_api')return LIVE_LOGO_BANK[1].logoUrl;
 try{const h=new URL(url||'').hostname.toLowerCase();if(h==='tv.dartconnect.com')return LIVE_LOGO_BANK[1].logoUrl;if(h==='dartconnect.com'||h==='www.dartconnect.com'||h==='public-api.dartconnect.com')return LIVE_LOGO_BANK[0].logoUrl;}catch{}
 return;
}
const normalized=(v:unknown)=>typeof v==='string'?v.trim().normalize('NFC').toLowerCase().replace(/\s+/g,' '):'';
// Only share a declared logo within an exact provider + name + country + region + year.
// A row without enough identity metadata cannot borrow another row's logo.
type LogoMeta={logoUrl?:string|null;logoPageUrl?:string|null;countryCode?:string|null;regionLabel?:string|null};
type LogoRow={competition?:string|null;title?:string|null;sourceName?:string|null;playedOn?:string|null;startsAt?:string|null;date?:string|null;competitionMeta?:LogoMeta|null};
function scope(row:LogoRow):string|undefined {
 const name=normalized(row.competition||row.title),source=normalized(row.sourceName),country=normalized(row.competitionMeta?.countryCode),region=normalized(row.competitionMeta?.regionLabel),year=(row.playedOn||row.startsAt||row.date||'').slice(0,4);
 return name&&source&&/^[a-z]{2}$/.test(country)&&/^\d{4}$/.test(year)?JSON.stringify([name,source,country,region,year]):undefined;
}
export function shareCompetitionLogos<T extends LogoRow>(rows:readonly T[]):T[]{
 const logos=new Map<string,{logoUrl:string;logoPageUrl?:string}|null>();
 for(const row of rows){const key=scope(row),logoUrl=safeLiveLogoUrl(row.competitionMeta?.logoUrl);if(!key||!logoUrl)continue;const previous=logos.get(key);if(previous===null||previous&&previous.logoUrl!==logoUrl){logos.set(key,null);continue;}logos.set(key,{logoUrl,logoPageUrl:safeLiveLogoUrl(row.competitionMeta?.logoPageUrl)});}
 return rows.map(row=>{if(safeLiveLogoUrl(row.competitionMeta?.logoUrl))return row;const key=scope(row),logo=key?logos.get(key):null;return logo?{...row,competitionMeta:{...row.competitionMeta,...logo}}:row;});
}
