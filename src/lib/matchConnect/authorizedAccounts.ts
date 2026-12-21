import { supabase } from '../supabaseClient';
import type { MatchProvider } from './normalize';
export type LinkStatus = {provider:MatchProvider;available:boolean;historyAvailable?:boolean;historySelection?:boolean;historyDateFilter?:boolean;status:'disconnected'|'pending'|'exchanging'|'connected'|'failed';externalUserId:string|null;displayName:string|null;expiresAt:string|null};
export type ExternalHistoryMatch={schema:'mss.match.v1';provider:MatchProvider;externalMatchId:string;players:{name:string;externalUserId:string;score:number}[];[key:string]:unknown};
export type HistoryPage={matches:ExternalHistoryMatch[];nextCursor:string|null;skipped:number};
export async function matchConnectRequest(ownerId:string,action:'status'|'start'|'disconnect'|'history'|'history_selected',provider?:MatchProvider,filter?:{cursor?:string;since?:string;archive?:boolean;selectedIds?:string[]}):Promise<{items?:LinkStatus[];authorizationUrl?:string;matches?:ExternalHistoryMatch[];nextCursor?:string|null;skipped?:number;archived?:number;archivedSelectionCount?:number}>{
 const {data,error}=await supabase.auth.getSession();
 const session=data?.session;
 if(error||!session?.access_token||session.user.id!==ownerId)throw new Error('Une session publique MSS correspondant à ce compte est nécessaire.');
 const result=await supabase.functions.invoke('match-connect',{body:{ownerId,action,...(provider?{provider}:{}),...(filter||{})},headers:{Authorization:`Bearer ${session.access_token}`}});
 if(result.error||result.data?.ok!==true||result.data?.ownerId!==ownerId){
  let code=result.data?.code;try{if(result.error?.context instanceof Response)code=(await result.error.context.clone().json()).code;}catch{}
  if(code==='reauthorization_required')throw Error('Autorisation expirée : déconnecte puis autorise à nouveau ce compte.');
  if(code==='history_busy_or_disconnected')throw Error('Synchronisation déjà en cours ou compte déconnecté. Réessaie après actualisation.');
  if(code==='history_selection_changed')throw Error('La page du fournisseur a changé. Recharge-la et sélectionne à nouveau. Aucun match de cette demande n’a été archivé.');
  if(code==='invalid_history_selection')throw Error('Sélection invalide.');
  if(code==='archive_unavailable')throw Error('Archivage indisponible : vérifie la migration P5 puis réessaie.');
  if(code==='history_unavailable')throw Error('Historique partenaire non configuré.');
  throw new Error('Service MATCH CONNECT indisponible ou autorisation non finalisée. Vérifie la connexion MSS et le déploiement serveur.');
 }
 return result.data;
}
