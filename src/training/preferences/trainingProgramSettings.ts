import type { TrainingProgramBuildOptions } from '../catalog/trainingProgramCatalog';
export type ProgramSettings = Pick<TrainingProgramBuildOptions,'durationMin'|'focusFamily'|'intensity'> & {dartSetId:string};
const defaults:ProgramSettings={durationMin:30,focusFamily:'balanced',intensity:'standard',dartSetId:''};
const families=['balanced','scoring','doubles','checkout','precision','bull','regularity'];
export function cleanProgramSettings(raw: any):ProgramSettings {
 return {durationMin:raw?.durationMin===15||raw?.durationMin===45?raw.durationMin:30,focusFamily:families.includes(raw?.focusFamily)?raw.focusFamily:defaults.focusFamily,intensity:['accessible','standard','intense'].includes(raw?.intensity)?raw.intensity:defaults.intensity,dartSetId:typeof raw?.dartSetId==='string'?raw.dartSetId.slice(0,512):''};
}
const key=(id:string)=>`dc_training_program_settings_p18:${encodeURIComponent(id)}`;
export function loadProgramSettings(id:string):ProgramSettings {
 if(id)try{return cleanProgramSettings(JSON.parse(localStorage.getItem(key(id))||'{}'));}catch{}
 return {...defaults};
}
export function saveProgramSettings(id:string,patch:Partial<ProgramSettings>, current?:ProgramSettings):ProgramSettings {
 const next=cleanProgramSettings({...(current||loadProgramSettings(id)),...patch});
 if(id)try{localStorage.setItem(key(id),JSON.stringify(next));}catch{}
 return next;
}
