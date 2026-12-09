// Local convenience lock, not account authentication or OS parental controls.
export const PIN_KEY='mss.kids.pin.v1';
export const PREF_KEY='mss.kids.preferences.v1';
export type Preferences={voice:boolean;family:boolean;print:boolean};
export const defaults:Preferences={voice:false,family:true,print:true};
export function readPreferences():Preferences {try{const p=JSON.parse(localStorage.getItem(PREF_KEY)||'{}');return {voice:p.voice===true,family:p.family!==false,print:p.print!==false};}catch{return {...defaults};}}
export function writePreferences(p:Preferences){localStorage.setItem(PREF_KEY,JSON.stringify(p));}
export function validPin(pin:string){return /^\d{4,8}$/.test(pin);}
export function readPin(){return localStorage.getItem(PIN_KEY);}
const hex=(b:Uint8Array)=>Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');
async function derive(pin:string,salt:string){const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(pin),'PBKDF2',false,['deriveBits']);return hex(new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',salt:new TextEncoder().encode(salt),iterations:150000,hash:'SHA-256'},key,256)));}
export async function makePin(pin:string){if(!validPin(pin))throw Error('Invalid PIN');const salt=hex(crypto.getRandomValues(new Uint8Array(16)));return salt+':'+await derive(pin,salt);}
export async function verifyPin(pin:string,stored:string){if(!validPin(pin)||!/^([a-f0-9]{32}):([a-f0-9]{64})$/.test(stored))return false;const [salt,digest]=stored.split(':');return await derive(pin,salt!)===digest;}
