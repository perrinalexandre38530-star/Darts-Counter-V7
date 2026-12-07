export const providers = ["dartcounter", "dartsmind", "dartconnect", "nakka", "autodarts", "scolia", "mydarttraining", "dartson", "compteur_flechettes", "dartz", "darts_scorer_180", "darts_scoreboard", "darts_scoreboard_gilman", "russ_bray", "darts_atlas", "countdarts", "smartdart", "score_darts", "dart_eye", "dartist", "easy_darts_scorer", "darteer", "darts_scorekeeper_2026", "my_darts_180", "darts_scorer_501", "dartz_x01", "mobile_darts_scorer", "bougnat_darts", "darts_assistant", "scorenow_darts", "darts_scorer_tournament", "darts_scorer_501_ios", "180_darts"] as const;
export type Provider = typeof providers[number];
export type Config = { authorizeUrl:string; tokenUrl:string; identityUrl:string; clientId:string; clientSecret:string; scope:string; identityIdField:string; identityNameField?:string; tokenAuth:'basic'|'body' };
const encoder = new TextEncoder();
const decoder = new TextDecoder();
export function b64url(bytes: Uint8Array): string { return btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''); }
function unb64(value:string): Uint8Array<ArrayBuffer> { return Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0)); }
export function randomSecret(){return b64url(crypto.getRandomValues(new Uint8Array(32)));}
export async function digest(value:string){return b64url(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(value))));}
export function httpsUrl(value:unknown):string {
 if(typeof value!=='string')throw Error('Missing HTTPS URL');
 const url=new URL(value); if(url.protocol!=='https:'||url.username||url.password||url.hash)throw Error('Invalid HTTPS URL');
 return url.toString();
}
export function loadConfig(raw:string|undefined):Config|null {
 try {
  const c=JSON.parse(raw||'null');
  if(!c||c.partnerApproved!==true||c.readOnly!==true||!['basic','body'].includes(c.tokenAuth))return null;
  for(const key of ['clientId','clientSecret','scope','identityIdField']) if(typeof c[key]!=='string'||!c[key].trim())return null;
  const field=/^[A-Za-z0-9_]+(?:\.[A-Za-z0-9_]+)*$/;
  if(!field.test(c.identityIdField)||(c.identityNameField!=null&&!field.test(c.identityNameField)))return null;
  return {authorizeUrl:httpsUrl(c.authorizeUrl),tokenUrl:httpsUrl(c.tokenUrl),identityUrl:httpsUrl(c.identityUrl),clientId:c.clientId,clientSecret:c.clientSecret,scope:c.scope,identityIdField:c.identityIdField,identityNameField:c.identityNameField,tokenAuth:c.tokenAuth};
 } catch{return null;}
}
export async function keyFromSecret(secret:string){const bytes=unb64(secret);if(bytes.length!==32)throw Error('Expected 32 byte key');return crypto.subtle.importKey('raw',bytes,{name:'AES-GCM'},false,['encrypt','decrypt']);}
export async function seal(key:CryptoKey,value:string,aad:string){const iv=crypto.getRandomValues(new Uint8Array(12));const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:encoder.encode(aad)},key,encoder.encode(value));return `${b64url(iv)}.${b64url(new Uint8Array(data))}`;}
export async function open(key:CryptoKey,box:string,aad:string){const parts=box.split('.');if(parts.length!==2)throw Error('Invalid encrypted box');return decoder.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(parts[0]!),additionalData:encoder.encode(aad)},key,unb64(parts[1]!)));}
export function context(owner:string,provider:string,attempt:string,kind:'verifier'|'token'){return `mss-match-connect:v1:${owner}:${provider}:${attempt}:${kind}`;}
export async function authorizeUrl(c:Config,callback:string,state:string,verifier:string){const url=new URL(c.authorizeUrl);for(const [k,v] of Object.entries({response_type:'code',client_id:c.clientId,redirect_uri:callback,scope:c.scope,state,code_challenge:await digest(verifier),code_challenge_method:'S256'}))url.searchParams.set(k,v);return url.toString();}
export function identity(data:unknown,field:string){let value:unknown=data;for(const part of field.split('.')){if(!value||typeof value!=='object'||!Object.hasOwn(value,part))return '';value=(value as Record<string,unknown>)[part];}const result=(typeof value==='string'||(typeof value==='number'&&Number.isSafeInteger(value)))?String(value).trim():'';return result.length<=200?result:'';}
