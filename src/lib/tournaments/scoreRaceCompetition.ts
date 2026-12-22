import {normalizeRaceFormat, type RaceMode, type RacePlayer} from "../scoreRace/engine";
export const isScoreRaceCompetition=(mode:unknown):mode is RaceMode=>mode==="game_170"||mode==="happy_mille";
export function scoreRaceCompetitionConfig(mode:RaceMode,rules:any,players:RacePlayer[],competition:{tournamentId:string;matchId:string;name:string;aId:string;bId:string}){
 const bestOf=Number(rules?.bestOf||1);
 if(![1,3,5,7,9,11,13,15].includes(bestOf))throw Error("Best-of incompatible.");
 const options=rules?.scoreRaceConfig||{};
 const checkout=mode==="game_170"&&options.variant170==="checkout";
 const teamsEnabled=players.length===4;
 return {mode,players,playersCount:players.length,teamsEnabled,requireWinner:true,partyMode:"arcade",quickParty:false,startOrderMode:"manual",startOrderApplied:true,
  rounds:[5,8,10,12,15].includes(Number(options.rounds))?Number(options.rounds):10,
  objective:mode==="game_170"?170:[0,300,500,700,1000,1200].includes(Number(options.objective))?Number(options.objective):1000,
  variant170:checkout?"checkout":"exact",checkout170:{target:(bestOf+1)/2,carry:options.carry!==false,teamsEnabled},
  format:normalizeRaceFormat({legsMode:"BO",legsTarget:bestOf,setsEnabled:false}),competition};
}
export function scoreRaceFixturePlayers(a:any,b:any,profiles:any[]):RacePlayer[]{
 const lookup=new Map(profiles.map(p=>[String(p.id),p]));
 if(!a?.id||!b?.id||String(a.id)===String(b.id))throw Error("Participants incomplets.");
 if(a.isTeam||b.isTeam||a.memberIds?.length||b.memberIds?.length){
  if(!Array.isArray(a.memberIds)||!Array.isArray(b.memberIds)||a.memberIds.length!==2||b.memberIds.length!==2)throw Error("Deux joueurs par équipe sont nécessaires.");
  const players=[...a.memberIds.map((id:any)=>({id:String(id),teamId:"A"})),...b.memberIds.map((id:any)=>({id:String(id),teamId:"B"}))];
  if(new Set(players.map(p=>p.id)).size!==4)throw Error("Les quatre tireurs doivent être différents.");
  return players.map(({id,teamId})=>{const p=lookup.get(id);if(!p)throw Error("Profil d’un membre introuvable : "+id);return {...p,id,name:String(p.name||"Joueur"),teamId,isBot:!!(p.isBot||p.bot||p.source==="bot")};});
 }
 return [a,b].map(p=>({...p,id:String(p.id),name:String(p.name||"Joueur"),isBot:!!(p.isBot||p.bot||p.source==="bot")}));
}
export function scoreRaceFixtureResult(record:any,context:{aId:string;bId:string}){
 const summary=record?.summary||record?.payload?.summary;
 if(record?.status!=="finished"||!summary||summary.draw)throw Error("Résultat incomplet ou nul.");
 const players=record.players||record.payload?.players||[];
 const teams=summary.teamsEnabled===true;
 const a=teams?summary.teamStandings?.find((x:any)=>x.teamId==="A"):summary.perPlayer?.find((x:any)=>String(x.id||x.playerId)===context.aId);
 const b=teams?summary.teamStandings?.find((x:any)=>x.teamId==="B"):summary.perPlayer?.find((x:any)=>String(x.id||x.playerId)===context.bId);
 const side=teams?summary.winnerTeamId:(summary.winnerIds?.length===1?(String(summary.winnerIds[0])===context.aId?"A":String(summary.winnerIds[0])===context.bId?"B":null):null);
 if(!a||!b||!["A","B"].includes(side))throw Error("Vainqueur non reconnu.");
 if(teams&&(!Array.isArray(summary.winnerIds)||summary.winnerIds.length!==2||!(side==="A"?a:b).playerIds.every((id:string)=>summary.winnerIds.includes(id))))throw Error("Équipe gagnante incohérente.");
 const checkout=summary.variant170==="checkout";
 const series=!checkout&&Number(summary.format?.legsTarget)>1;
 const score=(r:any)=>Number(checkout?r.closed:series?r.legsWon:teams?r.totalScore:r.score);
 const scoreA=score(a),scoreB=score(b);
 if(!Number.isFinite(scoreA)||!Number.isFinite(scoreB)||scoreA===scoreB||(side==="A")!==(scoreA>scoreB))throw Error("Scores de compétition incohérents.");
 return {winnerId:side==="A"?context.aId:context.bId,scoreA,scoreB,legsA:series?scoreA:undefined,legsB:series?scoreB:undefined};
}
