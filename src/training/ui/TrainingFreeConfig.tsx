import React from 'react';
import type { Profile } from '../../lib/types';
import TrainingShell from '../shell/TrainingShell';
import TrainingHeader from './TrainingHeader';
import TrainingParticipantsSelector,{buildTrainingParticipantConfig,resolveTrainingParticipants,useTrainingParticipantSelection} from './TrainingParticipantsSelector';
import HubGlyph from './TrainingHubGlyph';
import {FREE_SETTINGS,PRECISION_TARGETS,freeConfigScope,loadFreeSettings,saveFreeSettings,freeLaunchRules,type FreeSettings} from '../preferences/trainingFreeSettings';
import './trainingResponsive.css';

// One page per task. Keep selectors in their existing components and never reset a
// selection simply because the user switches between the two views.
export function TrainingConfigPanels({title,header,participants,settings,participantCount,participantLabel,summary,canStart,onStart,accent='#27dcff'}:{title:string;header:React.ReactNode;participants:React.ReactNode;settings:React.ReactNode;participantCount:number;participantLabel?:string;summary:string;canStart:boolean;onStart:()=>void;accent?:string}){
 const [tab,setTab]=React.useState<'settings'|'players'>('settings');
 return <TrainingShell header={header} body={<main className="mssTrainingConfigP20" style={{'--free-accent':accent} as React.CSSProperties}>
  <nav className="mssTrainingConfigNavP20" aria-label={`${title} · configuration`}>
   <button type="button" aria-pressed={tab==='settings'} onClick={()=>setTab('settings')}><HubGlyph name="precision" size={26}/><b>RÉGLAGES</b></button>
   <button type="button" aria-pressed={tab==='players'} onClick={()=>setTab('players')}><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="9" cy="8" r="3"/><path d="M3 20v-3a6 6 0 0 1 12 0v3M16 5a3 3 0 0 1 0 6M18 14a5 5 0 0 1 3 5"/></svg><b>PARTICIPANTS <span>{participantCount}</span></b></button>
  </nav>
  <div className="mssTrainingConfigContentP20" hidden={tab!=='settings'}>{settings}</div><div className="mssTrainingConfigContentP20" hidden={tab!=='players'}>{participants}</div>
  <footer className="mssTrainingConfigActionP20"><span>{participantCount?`${participantLabel||`${participantCount} joueur${participantCount>1?'s':''}`} · ${summary}`:'Sélectionne un joueur ou une équipe'}</span><button type="button" disabled={!canStart} onClick={onStart}>LANCER L’ENTRAÎNEMENT <span aria-hidden="true">›</span></button>{!participantCount&&tab==='settings'&&<button type="button" className="mssTrainingConfigSecondaryP20" onClick={()=>setTab('players')}>CHOISIR LES PARTICIPANTS</button>}</footer>
 </main>}/>;
}
const modeInfo:Record<string,{title:string;ticker:string;rules:string;hint?:(s:FreeSettings)=>string}> = {
 training_repeat_master:{title:'Repeat Master',ticker:'training_repeat_master',rules:'Construis une série sur une cible exacte. Soft : une erreur remet la série à zéro. Hardcore : la première erreur termine la séance.'},
 training_doubleio:{title:'Double In / Double Out',ticker:'training_doubleio',rules:'Double In : D1 à D20. Double Out : doubles de finition. In + Out : deux objectifs par round.'},
 training_precision_gauntlet:{title:'Precision Gauntlet',ticker:'training_precision_gauntlet',rules:'Touche les cibles dans l’ordre. Le nombre d’erreurs tolérées détermine quand la séance s’arrête.',hint:s=>PRECISION_TARGETS[s.preset as keyof typeof PRECISION_TARGETS].join(' · ')},
 training_ghost:{title:'Ghost Mode',ticker:'training_ghost',rules:'Affronte un Ghost à moyenne constante. Tous les participants jouent le même nombre de volées.'},
 training_time_attack:{title:'Time Attack',ticker:'training_time_attack',rules:'Marque le maximum de points dans le temps imparti.'},
 training_evolution:{title:'Evolution',ticker:'training_evolution',rules:'Quatre niveaux : S20, T20, D20 et BULL25. Une erreur ou la fin du chrono termine la session.'},
 training_super_bull:{title:'Super Bull',ticker:'training_super_bull',rules:'BULL25 = 25 points, BULL50 = 50 points. Atteins l’objectif avant la limite.'},
};
const bullPresets=[{label:'SPRINT',target:50,maxDarts:15},{label:'STANDARD',target:100,maxDarts:30},{label:'ENDURANCE',target:200,maxDarts:45},{label:'EXPERT',target:300,maxDarts:60}];
export function useFreeConfigSettings(mode:string,scope:string,editKey=scope){
 const [edited,setEdited]=React.useState<{key:string;values:FreeSettings}|null>(null);
 const saved=React.useMemo(()=>loadFreeSettings(mode,scope),[mode,scope]);
 const values=edited?.key===editKey?edited.values:saved;
 const update=(patch:FreeSettings)=>{const next={...values,...patch};setEdited({key:editKey,values:next});if(scope)saveFreeSettings(mode,scope,next);};
 return [values,update] as const;
}
export default function TrainingFreeConfig({mode,profiles,onStart,onExit}:{mode:string;profiles?:Profile[];onStart:(cfg:any)=>void;onExit:()=>void}){
 const [selection,setSelection]=useTrainingParticipantSelection(profiles);
 const resolved=resolveTrainingParticipants(selection,profiles);
 const scope=freeConfigScope(mode,resolved.map(p=>p.id),selection.participantMode==='teams');
 const editKey=scope||JSON.stringify([mode,selection.participantMode,resolved.map(p=>p.id)]);
 const [values,update]=useFreeConfigSettings(mode,scope,editKey);
 const info=modeInfo[mode];const fields=FREE_SETTINGS[mode];
 const summary=fields.map(f=>f.choices.find(c=>c.value===values[f.key])?.label).join(' · ');
 return <TrainingConfigPanels title={info.title} header={<TrainingHeader title={info.title} tickerId={info.ticker} onBack={onExit} rules={<p>{info.rules}</p>}/>} participantCount={resolved.length} participantLabel={resolved.length===1?resolved[0].name:undefined} summary={summary} canStart={resolved.length>0} onStart={()=>{saveFreeSettings(mode,scope,values);onStart({...freeLaunchRules(mode,values),...buildTrainingParticipantConfig(selection,profiles)});}} participants={<TrainingParticipantsSelector profiles={profiles} value={selection} onChange={setSelection}/>} settings={<>
  {mode==='training_super_bull'&&<section className="mssTrainingConfigGroupP20"><h3>PRÉRÉGLAGES</h3><div className="mssTrainingConfigChoicesP20">{bullPresets.map(p=><button type="button" key={p.label} aria-pressed={p.target===values.target&&p.maxDarts===values.maxDarts} onClick={()=>update({target:p.target,maxDarts:p.maxDarts})}><b>{p.label}</b><small>{p.target} pts · {p.maxDarts} fl.</small></button>)}</div></section>}
  {fields.map(f=><section className="mssTrainingConfigGroupP20" key={f.key}><h3>{f.label}</h3><div className="mssTrainingConfigChoicesP20">{f.choices.map(c=><button type="button" key={String(c.value)} aria-pressed={values[f.key]===c.value} onClick={()=>update({[f.key]:c.value})}><b>{c.label}</b></button>)}</div></section>)}
  {info.hint&&<div className="mssTrainingConfigHintP20"><HubGlyph name="precision" size={24}/><strong>{info.hint(values)}</strong></div>}
 </>}/>;
}
