import type { Junior } from './engine.js';
import { MISSIONS } from './academy.js';
import { GAMES } from './games.js';
export function progression(p:Junior){
 const mastered=MISSIONS.filter(m=>p.academy?.[m.id]?.mastered).length;
 const wins=GAMES.reduce((n,g)=>n+(p.games?.[g.id]?.wins??0),0);
 const played=GAMES.filter(g=>(p.games?.[g.id]?.sessions??0)>0).length;
 const xp=p.attempts+2*p.hits+5*p.sessions+10*mastered+3*wins;
 const level=1+Math.floor(xp/100);
 const medals=[
 {id:'first',icon:'🌱',fr:'Premier pas',en:'First step',earned:p.sessions>=1},
 {id:'effort',icon:'⭐',fr:'Persévérance',en:'Perseverance',earned:p.attempts>=50},
 {id:'hits',icon:'🎯',fr:'Œil de lynx',en:'Sharp eye',earned:p.hits>=25},
 {id:'play',icon:'🎮',fr:'Explorateur',en:'Explorer',earned:played>=4},
 {id:'win',icon:'🏴‍☠️',fr:'Chasseur de trésors',en:'Treasure hunter',earned:wins>=5},
 {id:'skill',icon:'🦊',fr:'Apprenti champion',en:'Rising champion',earned:mastered>=1},
 {id:'all',icon:'🏆',fr:'Petit champion',en:'Little champion',earned:mastered===MISSIONS.length},
 ];
 return {xp,level,next:xp%100,mastered,wins,played,medals,accuracy:p.attempts?Math.round(100*p.hits/p.attempts):null};
}
