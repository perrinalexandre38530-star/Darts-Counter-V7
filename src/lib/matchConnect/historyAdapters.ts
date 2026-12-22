import {HISTORY_PACKAGE,parseHistoryBundle,type HistoryBundle} from './historyBridge';

/** Only adapters verified against real captures become visible in Applications. */
export const HISTORY_ADAPTERS = Object.freeze([{package:HISTORY_PACKAGE,provider:'darts_assistant',label:'Compteur de fléchettes',driverRevision:'H8',format:'mss.history.bridge.v1',parse:parseHistoryBundle}] as const);
export function historyAdapter(packageName:string){return HISTORY_ADAPTERS.find(a=>a.package===packageName);}
export function parseInstalledHistoryBundle(value:unknown){
 if(!value||typeof value!=='object')throw Error('Lot historique invalide.');
 const r=value as Partial<HistoryBundle>;
 const adapter=typeof r.package==='string'?historyAdapter(r.package):undefined;
 if(!adapter||r.schema!==adapter.format)throw Error('Format non compatible avec la récupération automatique. Utilise Fichiers → Tester une autre application.');
 return adapter.parse(value as HistoryBundle);
}
