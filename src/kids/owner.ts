// Local ownership marker. Never infer ownership from a player or route parameter.
// This is not server-side authorization; no network operation is performed.
export const OWNER_KEY = 'mss.kids.owner.v1';
type StoragePort = Pick<Storage,'getItem'|'setItem'>;
export type OwnerState = {kind:'unbound'} | {kind:'bound';owner:string} | {kind:'unavailable'};
export function readOwner(storage:StoragePort):OwnerState {
  try { const raw=storage.getItem(OWNER_KEY); if(raw===null)return {kind:'unbound'};
    const v=JSON.parse(raw); if(v?.version!==1||typeof v.owner!=='string'||!v.owner.trim()||v.owner.length>256)return {kind:'unavailable'};
    return {kind:'bound',owner:v.owner};
  } catch{return {kind:'unavailable'};}
}
export function accountAccess(state:OwnerState,ready:boolean,account:string|null):boolean {
  return state.kind==='unbound'||(state.kind==='bound'&&ready&&!!account&&state.owner===account);
}
export function bindOwner(storage:StoragePort,account:string|null,authorized:boolean):OwnerState {
  if(!authorized||!account||!account.trim()||account.length>256)throw Error('Account and adult confirmation required');
  const state=readOwner(storage);
  if(state.kind==='unavailable'||(state.kind==='bound'&&state.owner!==account))throw Error('Existing ownership cannot be replaced');
  if(state.kind==='unbound')storage.setItem(OWNER_KEY,JSON.stringify({version:1,owner:account}));
  return {kind:'bound',owner:account};
}
