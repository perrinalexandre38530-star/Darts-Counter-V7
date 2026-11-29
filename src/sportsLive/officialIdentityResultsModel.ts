import type {DartsLiveResult} from '../dartsLive/types';
import type {IdentityClaim} from './sportIdentityModel';
import {buildPlayerDirectory,summarizePlayer} from './dartsPlayerDirectoryModel';
// No result may be assigned by name.
export function verifiedDartsMatches(claim:IdentityClaim,rows:readonly DartsLiveResult[]) {
 if(claim.status!=='verified'||claim.sport!=='darts'||!['dartconnect','dartup','dartsapi'].includes(claim.provider))return [];
 const key=JSON.stringify([claim.provider,'id',claim.external_id,'']);
 const complete=rows.filter(r=>[r.winner?.score,r.loser?.score].every(s=>typeof s==='number'&&Number.isInteger(s)&&s>=0)&&Number(r.winner.score)>Number(r.loser.score));
 return buildPlayerDirectory(complete).find(p=>p.key===key)?.matches||[];
}
export function verifiedDartsSummary(claim:IdentityClaim,rows:readonly DartsLiveResult[]) {return summarizePlayer(verifiedDartsMatches(claim,rows));}
