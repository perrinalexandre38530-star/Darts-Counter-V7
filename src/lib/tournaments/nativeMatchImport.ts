import type { SavedMatch } from '../history';
export function parseNativeMatchPack(raw:string):SavedMatch {
  if(raw.length>25*1024*1024) throw Error('Fichier supérieur à 25 Mio.');
  const value=JSON.parse(raw.replace(/^\uFEFF/,''));
  const exported = value?.version===1 && value?.app==='multisports-scoring' && value?.matchId && value?.payload?.summary;
  const match=exported ? {...value.payload, id:String(value.matchId), kind:value.kind, status:value.summary?.status, players:value.summary?.players, winnerId:value.payload.summary.winnerId, game:value.payload.summary.game, summary:value.payload.summary, payload:value.payload, updatedAt:Number(value.summary?.finishedAt)||undefined} : value?.version===1 && value?.match ? value.match : value;
  if (/^manual-tour[_-]/i.test(String(match?.id||''))) throw Error('Ce fichier est un résultat administratif, pas la partie originale.');
  if(!match || typeof match.id!=='string' || !match.id.trim() || match.kind!=='x01' || match.status!=='finished' || !Array.isArray(match.players) || match.players.length!==2) throw Error('Export MSS X01 terminé à deux joueurs attendu.');
  return match;
}
export function readSavedX01Score(record:any,a:string,b:string,unit:'legs'|'sets',bestOf:number) {
  if(!a||!b||a===b||record?.kind!=='x01'||record?.status!=='finished') throw Error('Partie X01 terminée attendue.');
  const players=record.players;
  if(!Array.isArray(players)||players.length!==2||!players.some(p=>String(p.id)===a)||!players.some(p=>String(p.id)===b)) throw Error('Identifiants des deux joueurs incompatibles.');
  const summaries=[record.payload?.summary,record.summary,record.payload,record];
  const read=(id:string,kind:'legs'|'sets'):number|undefined=>{
    for(const s of summaries) for(const key of [`${kind}Won`,`${kind}ByPlayer`,`${kind}Score`]) {
      const n=s?.[key]?.[id];if(typeof n==='number'&&Number.isSafeInteger(n)&&n>=0) return n;
    }
    return undefined;
  };
  const legsA=read(a,'legs'),legsB=read(b,'legs'),setsA=read(a,'sets'),setsB=read(b,'sets');
  const scoreA=unit==='sets'?setsA:legsA,scoreB=unit==='sets'?setsB:legsB;
  if(scoreA===undefined||scoreB===undefined||scoreA===scoreB||Math.max(scoreA,scoreB)!==Math.ceil(bestOf/2)) throw Error('Score réel absent ou incompatible avec le BO et le format du tournoi.');
  const winnerId=scoreA>scoreB?a:b;
  if(String(record.winnerId||record.summary?.winnerId||record.payload?.summary?.winnerId||'')!==winnerId) throw Error('Vainqueur incohérent avec le score enregistré.');
  const sourceUnit=record.matchFormat?.unit||record.payload?.config?.matchFormat?.unit||record.summary?.matchFormat?.unit;
  if(sourceUnit && sourceUnit!==unit && sourceUnit!==(unit==='sets'?'set':'leg')) throw Error('Format de la partie incompatible (sets/legs).');
  return {winnerId,scoreA,scoreB,legsA,legsB,setsA,setsB};
}
