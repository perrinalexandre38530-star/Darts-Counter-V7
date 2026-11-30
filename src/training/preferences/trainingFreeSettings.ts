// Strict, portable preferences: no participant identity or data in the value.
export type FreeValue = string | number | boolean;
export type FreeSettings = Record<string, FreeValue>;
export type FreeField = { key: string; label: string; initial: FreeValue; choices: readonly { value: FreeValue; label: string; detail?: string }[] };
const choices = (values: readonly FreeValue[], label: (v: any) => string = String) => values.map(value => ({value, label:label(value)}));
const field = (key:string,label:string,initial:FreeValue,values:readonly FreeValue[],format?: (v:any)=>string):FreeField => ({key,label,initial,choices:choices(values,format)});
export const FREE_SETTINGS: Record<string, readonly FreeField[]> = {
 training_repeat_master:[field('target','CIBLE','T20',['S20','T20','D20','D16','BULL','DBULL'],v=>v==='BULL'?'BULL25':v==='DBULL'?'BULL50':v),field('goal','SÉRIE À ATTEINDRE',10,[5,10,15,20]),field('hardcore','RÈGLE D’ÉCHEC',false,[false,true],v=>v?'HARDCORE':'SOFT'),field('maxDarts','FLÉCHETTES MAX.',60,[30,60,90])],
 training_doubleio:[field('mode','PARCOURS','DO',['DI','DO','DIDO'],v=>({DI:'DOUBLE IN',DO:'DOUBLE OUT',DIDO:'IN + OUT'} as Record<string,string>)[v]),field('rounds','NOMBRE DE ROUNDS',20,[10,20,40])],
 training_precision_gauntlet:[field('preset','PARCOURS','pro',['standard','pro','finish'],v=>v.toUpperCase()),field('mistakesAllowed','ERREURS TOLÉRÉES',3,[0,3,6])],
 training_ghost:[field('avg','MOYENNE DU GHOST / 3',60,[45,60,75,90]),field('visits','VOLÉES',10,[10,20,30])],
 training_time_attack:[field('seconds','DURÉE',60,[30,60,120],v=>`${v} s`)],
 training_super_bull:[field('target','OBJECTIF BULL',100,[50,100,150,200,300,500],v=>`${v} pts`),field('maxDarts','FLÉCHETTES MAX.',30,[9,15,30,45,60,90])],
 training_x01:[field('startScore','SCORE DE DÉPART',501,[301,501,701,901]),field('outMode','SORTIE','double',['simple','double','master'],v=>v.toUpperCase()),field('voiceScoreInputEnabled','COMMANDE VOCALE',false,[false,true],v=>v?'ON':'OFF')],
 training_evolution:[field('seconds','DURÉE',180,[60,120,180,300],v=>`${v} s`),field('startLevel','NIVEAU DE DÉPART',1,[1,2,3,4])],
};
export const PRECISION_TARGETS = {standard:['S20','S19','S18','S17','S16','BULL'],pro:['T20','T19','D18','T17','D16','DBULL'],finish:['D20','D16','D10','D8','D4','DBULL']} as const;
export function cleanFreeSettings(mode:string, raw:unknown):FreeSettings {
 const source = raw && typeof raw==='object' ? raw as Record<string,unknown> : {};
 return Object.fromEntries((FREE_SETTINGS[mode]||[]).map(f=>[f.key,f.choices.some(c=>c.value===source[f.key])?source[f.key]:f.initial])) as FreeSettings;
}
export function freeConfigScope(mode:string, ids:readonly string[], teams:boolean){return !teams&&ids.length===1&&ids[0]&&FREE_SETTINGS[mode]?`${encodeURIComponent(mode)}:${encodeURIComponent(ids[0])}`:'';}
export const FREE_SETTINGS_PREFIX='dc_training_free_settings_p20:';
export function loadFreeSettings(mode:string, scope:string):FreeSettings {
 if(scope)try{return cleanFreeSettings(mode,JSON.parse(localStorage.getItem(FREE_SETTINGS_PREFIX+scope)||'{}'));}catch{}
 return cleanFreeSettings(mode,null);
}
export function saveFreeSettings(mode:string,scope:string,settings:FreeSettings){if(scope&&FREE_SETTINGS[mode])try{localStorage.setItem(FREE_SETTINGS_PREFIX+scope,JSON.stringify(cleanFreeSettings(mode,settings)));}catch{}}
export function freeLaunchRules(mode:string,settings:FreeSettings){const rules=cleanFreeSettings(mode,settings);return mode==='training_precision_gauntlet'?{...rules,targets:[...PRECISION_TARGETS[rules.preset as keyof typeof PRECISION_TARGETS]]}:rules;}
