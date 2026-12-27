// Conservative opt-in: no ad request without an explicit CMP decision.
export function allowsWebAds(tc: any): boolean {
  return tc?.cmpStatus === 'loaded' &&
    ['tcloaded', 'useractioncomplete'].includes(tc?.eventStatus) &&
    tc?.gdprApplies === true && typeof tc?.tcString === 'string' && tc.tcString.length > 0 &&
    tc?.vendor?.consents?.[755] === true &&
    [1, 3, 4].every(p => tc?.purpose?.consents?.[p] === true) &&
    [2, 7, 9, 10].every(p => tc?.purpose?.consents?.[p] === true ||
      (tc?.purpose?.legitimateInterests?.[p] === true && tc?.vendor?.legitimateInterests?.[755] === true));
}
export function validWebAdConfig(client: string, slot: string, host: string, currentHost: string): boolean {
  return /^ca-pub-\d{16}$/.test(client) && /^\d{10}$/.test(slot) && !!host && host === currentHost;
}
