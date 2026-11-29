// A claim is NOT proof. Only a server-side privileged review can mark it verified.
export const SPORT_IDENTITY_PROVIDERS = [
  ['darts','dartconnect','DartConnect'],['darts','dartup','DartUP'],['darts','dartsapi','DartsAPI'],['darts','ffd','FFD'],['darts','wdf','WDF'],
  ['petanque','ffpjp','FFPJP'],['pingpong','fftt','FFTT'],['pingpong','ittf','ITTF'],['babyfoot','itsf','ITSF'],['babyfoot','ffft','FFFT'],
  ['foot','fff','FFF'],['tennis','fft','FFT'],['rugby','ffr','FFR'],['basket','ffbb','FFBB'],['volleyball','ffvolley','FFVolley'],['badminton','ffbad','FFBaD'],['archery','ffta','FFTA'],['billiards','ffb','FFB'],['chess','fide','FIDE'],['molkky','imo','IMO'],
] as const;
export const SPORT_IDENTITY_NAMES: Record<string,string> = {darts:'Fléchettes',petanque:'Pétanque',pingpong:'Ping-pong',babyfoot:'Baby-foot',foot:'Football',tennis:'Tennis',rugby:'Rugby',basket:'Basketball',volleyball:'Volleyball',badminton:'Badminton',archery:'Tir à l’arc',billiards:'Billard',chess:'Échecs',molkky:'Mölkky'};
export type IdentityCandidate = {sport:string;provider:string;externalId:string;name:string};
export type IdentityClaim = {id:string;sport:string;provider:string;external_id:string;player_name:string;status:'pending'|'verified'|'rejected'|'revoked';created_at:string;changed_at:string};
export function validIdentityCandidate(c:IdentityCandidate) {
  return SPORT_IDENTITY_PROVIDERS.some(([s,p])=>s===c.sport&&p===c.provider) && /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,119}$/.test(c.externalId.trim()) && c.name.trim().length>0 && c.name.trim().length<=120 && !/[\x00-\x1f\x7f]/.test(c.name);
}
// Read only source IDs from the directory key, never a name-derived identity.
export function dartsIdentityCandidate(p:{key:string;name:string;source:string;verifiedId:boolean}):IdentityCandidate|null {
  if (!p.verifiedId) return null;
  try {
    const k=JSON.parse(p.key);
    if (!Array.isArray(k)||k.length!==4||k[1]!=='id'||typeof k[2]!=='string') return null;
    const provider=p.source.trim().toLowerCase();
    if (k[0]!==provider || !['dartconnect','dartup','dartsapi'].includes(provider)) return null;
    const c={sport:'darts',provider,externalId:k[2],name:p.name};
    return validIdentityCandidate(c)?c:null;
  } catch {return null;}
}
export function isVerifiedIdentity(claim:IdentityClaim) {return claim.status==='verified';}
