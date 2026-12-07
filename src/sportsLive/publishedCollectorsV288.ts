/** Bounded public result-sheet readers. Never infer a score from a headline. */
import type {DartsLiveResult} from '../dartsLive/types';
import type {ScoreFetch,ScoreDiagnostic} from './publicScoreProviders';
import {cleanLiveText} from './liveDataQuality';
import {publishedRow,matchesPublished,mergePublishedScores,type PublishedFilters} from './publishedScoresV288';
import {sourceMatches} from './sourceResultsKey';
const PDC='https://store.pdc.tv';
const CDAM='https://www.cdamtt.com/index.php?n1=1&n2=5&n3=1';
const PDC_URLS=[`${PDC}/news/2026/november/29/Schindler-wins-landmark-Players-Championship-Finals-title/`,`${PDC}/news/2026/november/28/Clayton-dumps-out-Humphries-to-set-up-Van-Gerwen-clash/`,`${PDC}/news/2026/november/22/Price-powers-fourth-grand-slam-title-wolverhampton/`];
const months=['january','february','march','april','may','june','july','august','september','october','november','december'];
const names=['Players Championship Finals','Grand Slam of Darts','World Youth Championship','World Darts Championship','World Matchplay','World Grand Prix','UK Open','Premier League','European Championship','World Series of Darts Finals','Players Championship','European Tour'];
function competition(line:string,year:string){const name=names.find(n=>line.toLowerCase().includes(n.toLowerCase()));if(!name)return null;const explicit=line.match(/\b20\d{2}\b/)?.[0];return `PDC ${name} ${explicit||year}`;}
const roundOf=(s:string)=>/^(?:the )?final$/i.test(s)?'Finale':/^semi[- ]?finals?$/i.test(s)?'Demi-finales':/^quarter[- ]?finals?$/i.test(s)?'Quarts de finale':/^round (one|two|three|four|five|six|[1-6])$/i.test(s)?`${({one:1,two:2,three:3,four:4,five:5,six:6} as Record<string,number>)[s.split(' ').pop()!.toLowerCase()]||s.split(' ').pop()}e tour`:null;
function text(v:string){return cleanLiveText(v.replace(/&#(?:x([a-f0-9]+)|(\d+));/gi,(_,h,d)=>{const n=parseInt(h||d,h?16:10);return n>0&&n<=0x10ffff?String.fromCodePoint(n):'';}).replace(/&ndash;|&mdash;/gi,'–').replace(/&rsquo;/gi,'’'));}
export function pdcScoreSheet(html:string,url:string,now=Date.now()):DartsLiveResult[]{
 const u=new URL(url);if(!['store.pdc.tv','www.pdc.tv','pdc.tv'].includes(u.hostname))return [];
 const m=u.pathname.match(/^\/news\/(20\d{2})\/([a-z]+)\/(\d{1,2})\/[\w-]+\/?$/i);if(!m)return [];
 const year=m[1],pub=Date.UTC(+year,months.indexOf(m[2].toLowerCase()),+m[3]);if(!Number.isFinite(pub)||pub>now)return [];
 const marker=html.match(/click here for match stats\s*(?:&amp;|&)\s*results\.?/i);if(!marker||marker.index===undefined)return [];
 const block=html.slice(marker.index+marker[0].length).split(/<h[1-4][^>]*>\s*related news/i)[0].slice(0,32000);
 const lines=block.replace(/<\/(?:p|div|li|h[1-6])\s*>|<br\s*\/?\s*>|<\/?strong\s*>/gi,'\n').split(/\n+/).map(text).filter(Boolean);
 let comp='',day='',round='';const rows:DartsLiveResult[]=[];
 for(const line of lines){
  const date=line.match(/^(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\s+([A-Za-z]+)\s+(\d{1,2})\b/i);
  if(date){const mo=months.indexOf(date[1].toLowerCase());const d=Date.UTC(+year,mo,+date[2]);day=mo>=0&&Math.abs(d-pub)<=7*86400000&&d<=now&&new Date(d).getUTCDate()===+date[2]?new Date(d).toISOString().slice(0,10):'';round='';continue;}
  const candidate=competition(line,year);if(candidate&&(/\b20\d{2}\b/.test(line)||/world youth championship final/i.test(line))&&line.length<100){comp=candidate;round=/world youth championship final/i.test(line)?'Finale':'';continue;}
  const r=roundOf(line);if(r){round=r;continue;}
  const match=line.match(/^([\p{L}][\p{L}\p{M} .’'\-]{2,65})\s+(\d{1,2})\s*[-–—]\s*(\d{1,2})\s+([\p{L}][\p{L}\p{M} .’'\-]{2,65})$/u);
  if(!comp||!day||!round||!match)continue;
  const [,a,x,y,b]=match;if(+x<=+y||+x>35||a.trim()===b.trim())continue;
  rows.push(publishedRow('darts',comp,day,round,'PDC',url,{countryCode:'GB',...(comp.includes('Youth')?{family:'youth' as const,age:'Jeunes'}:{level:'pro' as const,family:'continental' as const})},[a.trim(),+x,+y,b.trim()]));
 }
 return mergePublishedScores('darts',rows);
}
export function cdamScoreSheet(html:string):DartsLiveResult[]{
 // The committee publishes standings followed by three-column match sheets.
 // Exact match dates are absent; retain null instead of the page's update date.
 const teams=new Set<string>();const tables=[...html.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/gi)];const parsed=tables.map(t=>[...t[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(r=>[...r[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(c=>text(c[1]))));
 const standings=parsed.find(rows=>rows.some(r=>r.length===10&&r[1].toLowerCase()==='equipe'&&r[2].toLowerCase()==='joué'));
 if(!standings)return [];
 for(const r of standings)if(r.length===10&&/^\d+$/.test(r[0])&&r[1])teams.add(r[1]);
 if(teams.size<4||teams.size>20)return [];
 const season=html.match(/(?:saison\s*|page modifi[ée]e? le\s*\d{1,2}\/\d{1,2}\/)(20\d{2})/i)?.[1];if(!season)return [];
 const out:DartsLiveResult[]=[];let n=0;
 for(const rows of parsed){if(!rows.length||!rows.every(r=>r.length===3&&teams.has(r[0])&&teams.has(r[2])))continue;n++;
  for(const [a,s,b] of rows){const m=s.match(/^(\d{1,2})\s*[-–]\s*(\d{1,2})$/);if(!m||+m[1]+ +m[2]!==14||a===b)continue;out.push(publishedRow('pingpong',`Championnat par équipes · Alpes-Maritimes · Phase 1 (${season})`,null,`Journée ${n}`,'CDAM Tennis de Table',CDAM,{countryCode:'FR',level:'grassroots',family:'regional',regionLabel:'Alpes-Maritimes'},[a,+m[1],+m[2],b]));}
 }
 return mergePublishedScores('pingpong',out);
}
const cache=new Map<string,{until:number;body:string}>();
async function read(get:ScoreFetch,url:string,now:number){const hit=cache.get(url);if(hit&&hit.until>now)return hit.body;const r=await get(url,{headers:{Accept:'text/html'},redirect:'error'});if(!r.ok)throw Error(`HTTP ${r.status}`);const body=await r.text();if(body.length>2000000)throw Error('Page trop volumineuse');if(cache.size>24)cache.delete(cache.keys().next().value!);cache.set(url,{until:now+180000,body});return body;}
export async function collectPublishedScores(sport:string,get:ScoreFetch,filters:PublishedFilters={},now=Date.now()):Promise<{results:DartsLiveResult[];diagnostics:ScoreDiagnostic[]}>{
 if(filters.playerId)return {results:[],diagnostics:[]};
 const id=sport==='darts'?'PDC':sport==='pingpong'?'CDAM Tennis de Table':'';
 if(!id||!sourceMatches(id,filters.source))return {results:[],diagnostics:[]};
 let urls=sport==='darts'?[...PDC_URLS]:[CDAM];
 if(sport==='darts'){try{const index=await read(get,`${PDC}/news`,now);const links=[...index.matchAll(/href\s*=\s*["']((?:https:\/\/(?:store\.|www\.)?pdc\.tv)?\/news\/20\d{2}\/[a-z]+\/\d{1,2}\/[\w-]+\/?)["']/gi)].map(m=>new URL(m[1],PDC).href).filter(s=>/wins|beats|defeats|powers|stuns|claims|triumph|finals|championship/i.test(s)&&!/preview|schedule|confirmed|qualifiers|rankings|field-confirmed/i.test(s));urls=[...new Set([...links.slice(0,3),...urls])].slice(0,5);}catch{}}
 const settled=await Promise.allSettled(urls.map(async url=>{const html=await read(get,url,now);return sport==='darts'?pdcScoreSheet(html,url,now):cdamScoreSheet(html);}));
 const valid=settled.filter(s=>s.status==='fulfilled'),rows=mergePublishedScores(sport,valid.flatMap(s=>s.status==='fulfilled'?s.value:[])).filter(r=>matchesPublished(r,filters));
 return {results:rows,diagnostics:[{id,state:rows.length?'connected':valid.length?'empty':'unavailable',count:rows.length,detail:`Feuilles de résultats : ${valid.length}/${urls.length} pages lues ; scores explicites uniquement.`}]};
}
