import React from "react";
import { useTheme } from "../contexts/ThemeContext";
import { useCurrentProfile } from "../hooks/useCurrentProfile";
import NativeStartOrderConfig from "../components/NativeStartOrderConfig";
import TrainingHeader from "../training/ui/TrainingHeader";
import { TrainingConfigPanels, useFreeConfigSettings } from "../training/ui/TrainingFreeConfig";
import TrainingParticipantsSelector, { buildTrainingParticipantConfig, createDefaultTrainingParticipantSelection, resolveTrainingParticipants, type TrainingParticipantSelection } from "../training/ui/TrainingParticipantsSelector";
import { FREE_SETTINGS, freeConfigScope, saveFreeSettings } from "../training/preferences/trainingFreeSettings";

type Props = { store?: any; go?: (tab:any,params?:any)=>void };
const MODE='training_x01';
export default function TrainingX01Config({store,go}:Props){
 const {theme}=useTheme();
 const currentProfile=useCurrentProfile();
 const profiles=React.useMemo(()=>Array.isArray(store?.profiles)?store.profiles:currentProfile?[currentProfile]:[],[store?.profiles,currentProfile]);
 const activeProfileId=String(store?.activeProfileId||currentProfile?.id||'').trim();
 const [participants,setParticipants]=React.useState<TrainingParticipantSelection>(()=>{
  const base=createDefaultTrainingParticipantSelection(profiles);
  return activeProfileId&&profiles.some((p:any)=>String(p.id)===activeProfileId)?{...base,selectedPlayerIds:[activeProfileId]}:base;
 });
 React.useEffect(()=>{
  if(participants.participantMode!=='players'||participants.selectedPlayerIds.length)return;
  const fallback=profiles.find((p:any)=>String(p.id)===activeProfileId)?.id||profiles[0]?.id;
  if(fallback)setParticipants(p=>({...p,selectedPlayerIds:[String(fallback)]}));
 },[profiles,activeProfileId,participants.participantMode,participants.selectedPlayerIds.length]);
 React.useLayoutEffect(()=>{try{window.scrollTo(0,0);}catch{}},[]);
 const resolved=resolveTrainingParticipants(participants,profiles);
 const scope=freeConfigScope(MODE,resolved.map(p=>p.id),participants.participantMode==='teams');
 const [values,update]=useFreeConfigSettings(MODE,scope,scope||JSON.stringify([MODE,participants.participantMode,resolved.map(p=>p.id)]));
 const [order,setOrder]=React.useState<import('../components/NativeStartOrderConfig').NativeStartOrderMode>('alternate');
 const canLaunch=!!go&&resolved.length>0;
 function launch(){
  if(!canLaunch||!go)return;
  saveFreeSettings(MODE,scope,values);
  const now=Date.now();
  go('training_x01_play',{config:{...values,startOrderMode:order,locked:true,training:true,modeId:MODE,groupSessionId:`training-group-training_x01-${now}-${Math.random().toString(36).slice(2,8)}`,groupStartedAt:now,...buildTrainingParticipantConfig(participants,profiles)}});
 }
 return <TrainingConfigPanels title="Training X01" accent={theme.primary} header={<TrainingHeader title="Training X01" tickerId="training_x01" onBack={()=>go?.('training')} rules={<><p>Même score de départ et même règle de sortie pour tous. Les joueurs s’entraînent à tour de rôle.</p><p>La saisie vocale permet de dicter trois fléchettes puis de confirmer la volée.</p></>}/>} participantCount={resolved.length} participantLabel={resolved.length===1?resolved[0].name:undefined} summary={`${values.startScore} · ${String(values.outMode).toUpperCase()} OUT`} canStart={canLaunch} onStart={launch} participants={<TrainingParticipantsSelector profiles={profiles} value={participants} onChange={setParticipants} maxPlayers={12}/>} settings={<>
  {FREE_SETTINGS[MODE].filter(field=>field.key!=='voiceScoreInputEnabled').map(field=><section className="mssTrainingConfigGroupP20" key={field.key}><h3>{field.label}</h3><div className="mssTrainingConfigChoicesP20">{field.choices.map(c=><button type="button" key={String(c.value)} aria-pressed={values[field.key]===c.value} onClick={()=>update({[field.key]:c.value})}>{c.label}</button>)}</div></section>)}
  <details className="mssTrainingConfigHintP20"><summary>OPTIONS · VOIX & ORDRE DE DÉPART</summary>{FREE_SETTINGS[MODE].filter(field=>field.key==='voiceScoreInputEnabled').map(field=><section className="mssTrainingConfigGroupP20" key={field.key}><h3>{field.label}</h3><div className="mssTrainingConfigChoicesP20">{field.choices.map(c=><button type="button" key={String(c.value)} aria-pressed={values[field.key]===c.value} onClick={()=>update({[field.key]:c.value})}>{c.label}</button>)}</div></section>)}<NativeStartOrderConfig initialMode={order} onModeChange={setOrder}/></details>
 </>}/>;
}
