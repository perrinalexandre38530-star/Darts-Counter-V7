import React from 'react';
import { PlayerDartBadge, x01GetCachedPickerDartSets } from '../../pages/X01ConfigV3';
import { getFavoriteDartSetForProfile } from '../../lib/dartSetsStore';
export type TrainingSetSnapshot = { id: string; name: string; weightGrams?: number };
export function trainingSetSnapshot(profileId: string, id: string, profiles: any[] = []): TrainingSetSnapshot | null {
  const visible=x01GetCachedPickerDartSets(profileId,profiles);
  const preferred=getFavoriteDartSetForProfile(profileId);
  const set = id === "__none__" ? undefined : id ? visible.find(s => s.id === id || s.aliasIds?.includes(id) || s.duplicateIds?.includes(id)) : visible.find(s=>s.id===preferred?.id)||visible.find(s=>s.isFavorite)||visible[0];
  return set ? {id: set.id, name: set.name, weightGrams: set.weightGrams} : null;
}
const EMPTY_PROFILES: any[] = [];
export default function TrainingDartSetChoice({profileId, value, onChange, name, profiles = EMPTY_PROFILES}: {profileId:string; value:string; onChange:(id:string)=>void; name?:string; profiles?:any[]}) {
  const [,refresh] = React.useReducer(n=>n+1,0);
  React.useEffect(()=>{const f=()=>refresh();const events=["dc-dartsets-updated","dc-background-restore-finished","dc-profiles-updated","storage","focus"];events.forEach(e=>window.addEventListener(e,f));return()=>events.forEach(e=>window.removeEventListener(e,f));},[]);
  const selected = trainingSetSnapshot(profileId,value,profiles);
  return <div className="mssTrainingDartsetChoice">{name && <strong>{name}</strong>}<span className="mssTrainingDartsetLabelP13">{selected?`${selected.name}${selected.weightGrams?` · ${selected.weightGrams} g`:""}`:value&&value!=="__none__"?"Set indisponible":"Aucun set"}</span><PlayerDartBadge trainingButton profileId={profileId} dartSetId={selected?.id ?? null} allProfiles={profiles} onChange={id=>onChange(id || "__none__")} /></div>;
}
