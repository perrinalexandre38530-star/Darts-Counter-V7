import type { Junior, GameStats } from './engine.js';
import type { Entry } from './journal.js';
import { GAMES } from './games.js';
import { MISSIONS, type Skill } from './academy.js';
import { decodeJournal } from './journal.js';

type Counts = {sessions:number; attempts:number; hits:number};
const zero = {sessions:0,attempts:0,hits:0};
function sum(entries:Entry[]):Counts {return entries.reduce((a,e)=>({sessions:a.sessions+1,attempts:a.attempts+e.attempts,hits:a.hits+e.hits}),zero);}
function counts(a:Counts,b:Counts,aj:Entry[],bj:Entry[],union:Entry[]):Counts {
 const x=sum(aj), y=sum(bj), u=sum(union);
 const out={...zero};
 for(const k of ['sessions','attempts','hits'] as const){const base=a[k]-x[k];if(base<0||base!==b[k]-y[k]||!Number.isSafeInteger(base+u[k]))throw Error('Legacy totals conflict');out[k]=base+u[k];}
 if(out.hits>out.attempts)throw Error('Invalid totals');return out;
}
const same=(a:Entry,b:Entry)=>a.kind===b.kind&&a.activity===b.activity&&a.attempts===b.attempts&&a.hits===b.hits&&a.at===b.at;
export function mergeProfile(a:Junior,b:Junior):Junior {
 if(a.id!==b.id)throw Error('Different profiles');
 const aj=a.journal??[],bj=b.journal??[];
 const map=new Map(aj.map(e=>[e.id,e]));
 for(const e of bj){const old=map.get(e.id);if(old&&!same(old,e))throw Error('Session conflict');map.set(e.id,e);}
 const union=decodeJournal([...map.values()].sort((x,y)=>x.at-y.at||x.id.localeCompare(y.id)));
 const totals=counts(a,b,aj,bj,union);
 const games:NonNullable<Junior['games']>={};
 const academy:NonNullable<Junior['academy']>={};
 const select=(list:Entry[],kind:Entry['kind'],id:string)=>list.filter(e=>e.kind===kind&&e.activity===id);
 for(const e of union){if(e.kind==='game'&&!GAMES.some(g=>g.id===e.activity)||e.kind==='academy'&&!MISSIONS.some(m=>m.id===e.activity))throw Error('Unknown activity');}
 for(const g of GAMES){
  const x:GameStats=a.games?.[g.id]??{...zero,wins:0,best:0};const y:GameStats=b.games?.[g.id]??{...zero,wins:0,best:0};
  const l=select(aj,'game',g.id),r=select(bj,'game',g.id),u=select(union,'game',g.id);
  const c=counts(x,y,l,r,u);const wins=(es:Entry[])=>es.filter(e=>e.hits>=g.goal).length;
  const base=x.wins-wins(l);if(base<0||base!==y.wins-wins(r))throw Error('Legacy wins conflict');
  if(c.sessions||a.games?.[g.id]||b.games?.[g.id])games[g.id]={...c,wins:base+wins(u),best:Math.max(x.best,y.best,...u.map(e=>e.hits))};
 }
 for(const m of MISSIONS){
  const x:Skill=a.academy?.[m.id]??{...zero,best:0,recent:[],mastered:false};const y:Skill=b.academy?.[m.id]??{...zero,best:0,recent:[],mastered:false};
  const l=select(aj,'academy',m.id),r=select(bj,'academy',m.id),u=select(union,'academy',m.id);
  const c=counts(x,y,l,r,u);
  // P13 does not store whether a mission was assisted. Never infer mastery from raw hits.
  const recent=l.length===u.length?x.recent:r.length===u.length?y.recent:[];
  if(c.sessions||a.academy?.[m.id]||b.academy?.[m.id])academy[m.id]={...c,best:Math.max(x.best,y.best,...u.map(e=>e.hits)),recent,mastered:x.mastered||y.mastered};
 }
 return {...a,...totals,...(union.length||a.journal||b.journal?{journal:union}:{}),...(Object.keys(games).length||a.games||b.games?{games}:{}),...(Object.keys(academy).length||a.academy||b.academy?{academy}:{})};
}
export function mergeJunior(local:Junior[],incoming:Junior[]){
 const profiles=[...local];let added=0,merged=0,sessions=0;const conflicts:string[]=[];
 for(const p of incoming){const i=profiles.findIndex(x=>x.id===p.id);if(i<0){if(profiles.length>=500){conflicts.push(p.nickname);continue;}profiles.push(p);added++;continue;}
  const old=profiles[i]!;try{const next=mergeProfile(old,p);if(JSON.stringify(next)!==JSON.stringify(old)){profiles[i]=next;merged++;sessions+=next.sessions-old.sessions;}}catch{conflicts.push(old.nickname);}
 }
 return {profiles,added,merged,sessions,conflicts};
}
