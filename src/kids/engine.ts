import { cleanAcademy, type Academy } from './academy.js';
import { GAMES, finished, type GameRun, type GameId } from './games.js';
export type Level = 'discovery' | 'numbers' | 'precision';
export type Junior = { id: string; nickname: string; level: Level; attempts: number; hits: number; sessions: number; academy?: Academy; games?: Partial<Record<GameId, GameStats>> };
export type Session = { level: Level; attempts: number; hits: number; target: number; limit: number };
export function start(level: Level): Session { return { level, attempts: 0, hits: 0, target: 1, limit: 9 }; }
export function throwResult(s: Session, hit: boolean): Session {
  if (s.attempts >= s.limit) return s;
  return { ...s, attempts: s.attempts + 1, hits: s.hits + Number(hit), target: s.level === 'discovery' ? 1 : (s.target % 5) + 1 };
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
export function load(): Junior[] {
  try { const data: unknown = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(data) ? data.filter((p): p is Junior => !!p && typeof p.id === 'string' && typeof p.nickname === 'string' && ['discovery','numbers','precision'].includes(p.level) && [p.attempts,p.hits,p.sessions].every(n => Number.isSafeInteger(n) && n >= 0) && p.hits <= p.attempts).map(p=>({...p,...(p.games===undefined?{}:{games:cleanGames(p.games)}),...(p.academy===undefined?{}:{academy:cleanAcademy(p.academy)})})) : [];
  } catch { return []; }
}
export function save(profiles: Junior[]) { localStorage.setItem(KEY, JSON.stringify(profiles)); }
