import type {AxePlayer} from "./axeEngine";
export type CompetitionSport="bowling"|"axethrowing";
export type Fixture={id:string;round:number;a:string;b:string;attempts:string[];result?:{a:number;b:number;winner:string|null}};
export type PrecisionCompetition={id:string;sport:CompetitionSport;name:string;format:"league"|"knockout";variant:"classic"|"no-tap-9"|"no-tap-8";players:AxePlayer[];fixtures:Fixture[];createdAt:number};
const uid=()=>globalThis.crypto?.randomUUID?.()??Date.now()+"-"+Math.random().toString(36).slice(2);
export function createCompetition(sport:CompetitionSport,name:string,format:PrecisionCompetition["format"],players:AxePlayer[],variant:PrecisionCompetition["variant"]="classic"):PrecisionCompetition{
 if(!name.trim()||players.length<2||players.length>16||new Set(players.map(p=>p.id)).size!==players.length||players.some(p=>!p.id||!p.name)||format==="knockout"&&![2,4,8,16].includes(players.length)||sport==="axethrowing"&&variant!=="classic")throw Error("INVALID_COMPETITION");
 const id="precision-"+uid(),fixtures:Fixture[]=[];
 const add=(a:string,b:string,round:number)=>fixtures.push({id:id+"-"+fixtures.length,round,a,b,attempts:[]});
 if(format==="league"){for(let i=0;i<players.length;i++)for(let j=i+1;j<players.length;j++)add(players[i]!.id,players[j]!.id,1);}
 else for(let i=0;i<players.length;i+=2)add(players[i]!.id,players[i+1]!.id,1);
 return {id,sport,name:name.trim(),format,variant,players,fixtures,createdAt:Date.now()};
}
export function competitionFinished(c:PrecisionCompetition){return c.fixtures.every(f=>!!f.result)&&(c.format==="league"||c.fixtures.filter(f=>f.round===Math.max(...c.fixtures.map(f=>f.round))).length===1);}
export function reserveAttempt(c:PrecisionCompetition,id:string,matchId:string):PrecisionCompetition{
 if(!c.fixtures.some(f=>f.id===id&&!f.result)||c.fixtures.some(f=>f.attempts.includes(matchId)))throw Error("INVALID_FIXTURE");
 return {...c,fixtures:c.fixtures.map(f=>f.id===id?{...f,attempts:[...f.attempts,matchId]}:f)};
}
export function scoreFixture(c:PrecisionCompetition,id:string,matchId:string,a:number,b:number):PrecisionCompetition{
 const f=c.fixtures.find(f=>f.id===id);if(!f||f.result||f.attempts.at(-1)!==matchId||![a,b].every(n=>Number.isInteger(n)&&n>=0&&n<=(c.sport==="bowling"?300:60)))throw Error("INVALID_RESULT");
 if(a===b&&c.format==="knockout")return c;
 const fixtures=c.fixtures.map(f=>f.id===id?{...f,result:{a,b,winner:a===b?null:a>b?f.a:f.b}}:f);
 if(c.format==="knockout"){
  const round=Math.max(...fixtures.map(f=>f.round)),stage=fixtures.filter(f=>f.round===round);
  if(stage.length>1&&stage.every(f=>f.result?.winner))for(let i=0;i<stage.length;i+=2)fixtures.push({id:c.id+"-"+fixtures.length,round:round+1,a:stage[i]!.result!.winner!,b:stage[i+1]!.result!.winner!,attempts:[]});
 }
 return {...c,fixtures};
}
export function competitionStandings(c:PrecisionCompetition){
 const rows=c.players.map(p=>({...p,played:0,wins:0,draws:0,losses:0,points:0,for:0,against:0}));
 for(const f of c.fixtures){if(!f.result)continue;const a=rows.find(p=>p.id===f.a)!,b=rows.find(p=>p.id===f.b)!;for(const [p,sc,opp] of [[a,f.result.a,f.result.b],[b,f.result.b,f.result.a]] as const){p.played++;p.for+=sc;p.against+=opp;if(sc>opp){p.wins++;p.points+=2;}else if(sc===opp){p.draws++;p.points++;}else p.losses++;}}
 return rows.sort((a,b)=>b.points-a.points||(b.for-b.against)-(a.for-a.against)||b.for-a.for||a.name.localeCompare(b.name));
}
