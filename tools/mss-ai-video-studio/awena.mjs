import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
const defaultRoot=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
export const AWENA_ID='awena/portrait';
export function awenaAsset(root=defaultRoot){
 const path=join(root,'public','awena','awena-voice-face.webp');
 const bytes=readFileSync(path);return {id:AWENA_ID,path,bytes,sha:createHash('sha256').update(bytes).digest('hex')};
}
export function awenaCatalog(root=defaultRoot){try{const {id,sha}=awenaAsset(root);return {id,sha,valid:true};}catch{return {id:AWENA_ID,valid:false};}}
function field(s,key,max,required=false){const v=s[key]??'';if(typeof v!=='string'||v.length>max||/[\x00-\x1f\x7f]/.test(v)||(required&&!v.trim()))throw Error('Awena : '+key+' invalide (maximum '+max+' caractères, une ligne).');return v.trim();}
export function awenaScene(s,root=defaultRoot){const a=awenaAsset(root);if(s.sha!==a.sha)throw Error('Portrait Awena modifié : actualiser.');return {id:a.id,path:a.path,sha:a.sha,kind:'awena',title:field(s,'title',32,true),caption:field(s,'caption',100),script:field(s,'script',360)};}
export function narrationPlan(scenes,transition){let offset=0;const overlap=transition==='dissolve'?12:0;const cues=[];scenes.forEach((s,i)=>{const frames=Math.round(s.seconds*30);if(['awena','poster'].includes(s.kind)&&s.script){const start=offset+(i?overlap:0),end=offset+frames-(i<scenes.length-1?overlap:0);cues.push({scene:i+1,startFrame:start,endFrame:end,text:s.script,estimatedWords:s.script.trim().split(/\s+/).length,shortSlot:s.script.trim().split(/\s+/).length>(end-start)/30*2.5});}offset+=frames-(i<scenes.length-1?overlap:0);});return {version:1,fps:30,status:'SCRIPT_ONLY_NOT_SYNTHESIZED',cues};}
