import type { Level } from './engine.js';
export const GAMES = [
 {id:'rainbow', icon:'🌈', fr:'Arc-en-ciel', en:'Rainbow', min:0, goal:5},
 {id:'treasure', icon:'🏴‍☠️', fr:'Chasse au trésor', en:'Treasure hunt', min:0, goal:5},
 {id:'balloons', icon:'🎈', fr:'Pop Ballons', en:'Pop Balloons', min:0, goal:6},
 {id:'dino', icon:'🦕', fr:'Dino a faim', en:'Hungry Dino', min:0, goal:5},
 {id:'numbers', icon:'🔢', fr:'Chiffres magiques', en:'Magic numbers', min:1, goal:5},
 {id:'space', icon:'🚀', fr:'Mission Espace', en:'Space mission', min:1, goal:6},
 {id:'monsters', icon:'👾', fr:'P’tits monstres', en:'Little monsters', min:2, goal:5},
 {id:'race', icon:'🏎️', fr:'Grande course', en:'Great race', min:0, goal:6},
] as const;
export type GameId = typeof GAMES[number]['id'];
export type GameRun = {id:GameId; level:Level; attempts:number; hits:number; limit:number; goal:number; target:number; round:number};
export const rank = (level:Level) => ['discovery','numbers','precision'].indexOf(level);
export function available(level:Level) {return GAMES.filter(g=>g.min<=rank(level));}
export function beginGame(id:GameId,level:Level,round=0):GameRun {
 const g=available(level).find(g=>g.id===id); if(!g) throw new Error('Unavailable game');
 const offset=Number.isSafeInteger(round)&&round>=0?round%20:0;
 return {id,level,attempts:0,hits:0,limit:9,goal:g.goal,target:1+offset%5,round:offset};
}
export function finished(s:GameRun){return s.hits>=s.goal||s.attempts>=s.limit;}
export function playThrow(s:GameRun,hit:boolean):GameRun {
 if(finished(s))return s;
 const hits=s.hits+Number(hit); const attempts=s.attempts+1;
 return {...s,hits,attempts,target:1+(s.round+hits)%(s.level==='precision'?20:5)};
}
export function objective(s:GameRun,fr:boolean,colors:boolean){
 if(s.id==='rainbow'&&colors){const palette=[['Rouge','Red'],['Bleu','Blue'],['Jaune','Yellow'],['Vert','Green']];return (fr?'Touche la zone : ':'Hit the zone: ')+palette[(s.round+s.hits)%4]![fr?0:1];}
 if(s.id==='rainbow')return fr?'Touche une zone choisie par l’adulte !':'Hit a zone chosen by the adult!';
 if(s.id==='numbers'||s.id==='space'||s.id==='monsters')return (fr?'Touche le numéro ':'Hit number ')+s.target;
 if(s.id==='treasure')return fr?'Touche la cible pour trouver une pièce !':'Hit the target to find a coin!';
 if(s.id==='balloons')return fr?'Touche la cible pour éclater un ballon !':'Hit the target to pop a balloon!';
 if(s.id==='dino')return fr?'Touche la cible pour nourrir Dino !':'Hit the target to feed Dino!';
 return fr?'Touche la cible pour avancer !':'Hit the target to move forward!';
}
export const rewardIcon:Record<GameId,string>={rainbow:'⭐',treasure:'🪙',balloons:'🎈',dino:'🍎',numbers:'✨',space:'⛽',monsters:'👾',race:'🏁'};
