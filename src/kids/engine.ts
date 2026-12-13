import { decodeJournal, type Journal } from './journal.js';
import { cleanAcademy, type Academy } from './academy.js';
import { GAMES, finished, type GameRun, type GameId } from './games.js';
export type Level = 'discovery' | 'numbers' | 'precision';
export type Junior = { id: string; nickname: string; level: Level; attempts: number; hits: number; sessions: number; journal?: Journal; academy?: Academy; games?: Partial<Record<GameId, GameStats>> };
export type Session = { level: Level; attempts: number; hits: number; target: number; limit: number };
export function start(level: Level, seed = 0): Session { return { level, attempts: 0, hits: 0, target: level === 'precision' ? 1 + (Math.max(0, Math.floor(seed)) % 20) : 1, limit: 9 }; }
export function throwResult(s: Session, hit: boolean): Session {
  if (s.attempts >= s.limit) return s;
  return { ...s, attempts: s.attempts + 1, hits: s.hits + Number(hit), target: s.level === 'discovery' ? 1 : s.level === 'precision' ? ((s.target + 6) % 20) + 1 : (s.target % 5) + 1 };
}
export function record(j: Junior, s: Session): Junior {
  if (s.attempts !== s.limit || j.level !== s.level) return j;
  return { ...j, attempts: j.attempts + s.attempts, hits: j.hits + s.hits, sessions: j.sessions + 1 };
}
export type GameStats = { sessions:number; attempts:number; hits:number; wins:number; best:number };
export function recordGame(j:Junior,s:GameRun):Junior {
  if(!finished(s)||j.level!==s.level)return j;
  const prev=j.games?.[s.id] ?? {sessions:0,attempts:0,hits:0,wins:0,best:0};
  return {...j,sessions:j.sessions+1,attempts:j.attempts+s.attempts,hits:j.hits+s.hits,games:{...j.games,[s.id]:{sessions:prev.sessions+1,attempts:prev.attempts+s.attempts,hits:prev.hits+s.hits,wins:prev.wins+Number(s.hits>=s.goal),best:Math.max(prev.best,s.hits)}}};
}
function cleanGames(value:unknown):Junior['games'] {
  if(!value||typeof value!=='object')return undefined;
  const out:NonNullable<Junior['games']>={};
  for(const g of GAMES){const x=(value as Record<string,GameStats>)[g.id];if(x&&[x.sessions,x.attempts,x.hits,x.wins,x.best].every(n=>Number.isSafeInteger(n)&&n>=0)&&x.hits<=x.attempts&&x.wins<=x.sessions&&x.best<=9)out[g.id]=x;}
  return out;
}
export const KEY = 'mss.kids.local.v1';
export function decodeProfiles(data:unknown):Junior[] {
 if(!Array.isArray(data)||data.length>500)throw Error('Invalid profiles');
 const ids=new Set<string>();
 return data.map(p=>{
 if(!p||typeof p.id!=='string'||!p.id||p.id.length>128||ids.has(p.id)||typeof p.nickname!=='string'||!p.nickname.trim()||p.nickname.length>24||!['discovery','numbers','precision'].includes(p.level)||![p.attempts,p.hits,p.sessions].every(n=>Number.isSafeInteger(n)&&n>=0)||p.hits>p.attempts)throw Error('Invalid profile');
 ids.add(p.id);
 const journal=p.journal===undefined?undefined:decodeJournal(p.journal);
 if(journal&&(journal.length>p.sessions||journal.reduce((n,e)=>n+e.attempts,0)>p.attempts||journal.reduce((n,e)=>n+e.hits,0)>p.hits))throw Error('Invalid journal totals');
 return {id:p.id,nickname:p.nickname,level:p.level,attempts:p.attempts,hits:p.hits,sessions:p.sessions,...(journal===undefined?{}:{journal}),...(p.games===undefined?{}:{games:cleanGames(p.games)}),...(p.academy===undefined?{}:{academy:cleanAcademy(p.academy)})};
 });
}
export function load(): Junior[] {
 try {const data=JSON.parse(localStorage.getItem(KEY)||'[]');if(!Array.isArray(data))return [];const out:Junior[]=[];const ids=new Set<string>();for(const item of data){try{const p=decodeProfiles([item])[0]!;if(!ids.has(p.id)){ids.add(p.id);out.push(p);}}catch{}}return out;}catch{return [];}
}
export function exportJunior(profiles:Junior[]):string {return JSON.stringify({format:'mss-kids',version:1,profiles:decodeProfiles(profiles)},null,2);}
export function importJunior(raw:string):Junior[] {if(raw.length>2000000)throw Error('File too large');const v=JSON.parse(raw);if(v?.format!=='mss-kids'||v.version!==1)throw Error('Invalid backup');const result=decodeProfiles(v.profiles);for(let i=0;i<result.length;i++){for(const key of ['games','academy'] as const){const original=v.profiles[i][key];if(original!==undefined&&(!original||typeof original!=='object'||Array.isArray(original)||Object.keys(original).length!==Object.keys(result[i]![key]??{}).length))throw Error('Invalid stats');}}return result;}
export function save(profiles: Junior[]) { localStorage.setItem(KEY, JSON.stringify(profiles)); }
