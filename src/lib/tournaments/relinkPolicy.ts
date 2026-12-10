import { legacyLinkedOriginalId } from './competitionHistoryPolicy';
const idOf = (m:any) => String(m?.historyMatchId || m?.matchId || m?.id || '');
export function canLinkFixture(m:any):boolean {
  return !!m && ['pending','done'].includes(String(m.status)) && !m.resultData?.meta?.matchConnectSharedClaim && !m.resultData?.meta?.matchConnect;
}
export function blockedHistoryIds(fixtures:any[], links:any[], target?:any):Set<string> {
  const others=fixtures.filter(m=>String(m.id)!==String(target?.id||''));
  const ids=new Set<string>();
  const add=(id:string)=>{if(id){ids.add(id);const original=legacyLinkedOriginalId(id);if(original)ids.add(original);}};
  others.forEach(m=>add(String(m.historyMatchId||'')));
  const own=String(target?.historyMatchId||'');
  const original=legacyLinkedOriginalId(own);
  links.forEach(l=>{const id=idOf(l);if(!target||!id||(id!==own&&id!==original))add(id);});
  return ids;
}
export function assertRelinkScore(target:any, score:{winnerId:string;scoreA:number;scoreB:number}) {
  if(!canLinkFixture(target))throw Error('Rencontre en cours ou résultat Match Connect réservé. Liaison impossible.');
  if(String(target.status)==='done' && (String(target.winnerId)!==score.winnerId || Number(target.scoreA)!==score.scoreA || Number(target.scoreB)!==score.scoreB))throw Error('La partie ne correspond pas au résultat enregistré. Corrige le score dans Administration avant de la lier, afin de protéger les qualifications.');
}
export function replaceFixtureHistoryLinks(links:any[],fixtures:any[],target:any,entry:any):any[] {
  const old=String(target?.historyMatchId||'');
  const original=legacyLinkedOriginalId(old);
  const hid=idOf(entry);
  const usedElsewhere=blockedHistoryIds(fixtures,[],target);
  return [...links.filter(l=>{const id=idOf(l);return id!==hid && (!(id===old||id===original)||usedElsewhere.has(id));}),entry];
}
