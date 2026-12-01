// P7: derive all language variants from the existing verified Graphic Designer V2 catalog.
import {locate,approvals} from '../mss-social-content/graphic-designer/media-gate.mjs';
export const locales=['ar','cs','da','de','en','es','fr','hi','hr','is','it','ja','nl','no','pl','pt','ro','ru','sr','sv','tr','zh'];
const campaigns=['campaign_01','campaign_02','campaign_03'];
export function campaignOptions(p){
 if(!p||!Array.isArray(p.locales)||!p.locales.length||p.locales.length>22||new Set(p.locales).size!==p.locales.length||p.locales.some(l=>!locales.includes(l)))throw Error('Choisir 1 à 22 langues distinctes.');
 const campaign=p.campaign??'all',format=p.format??'9:16',seconds=p.seconds??6,voice=p.voice??'none',preset=p.preset??'dynamic';
 if(!['all',...campaigns].includes(campaign)||!['9:16','16:9','1:1'].includes(format)||!Number.isInteger(seconds)||seconds<1||seconds>15||!['none','espeak'].includes(voice)||!['simple','dynamic','premium'].includes(preset)||voice!=='none'&&seconds<6)throw Error('Paramètres de campagne invalides (voix : 6 à 15 s par affiche).');
 return {locales:p.locales,campaign,format,seconds,voice,preset};
}
export function localizedScript(e){const c=e.copy;if(!c||!Array.isArray(c.headline)||![...c.headline,c.subtitle,c.cta].every(x=>typeof x==='string'&&x.trim()))throw Error('Texte traduit indisponible : '+e.id);const s=[...c.headline,c.subtitle,c.cta].join(' ').replace(/\s+/gu,' ').trim();if(s.length>360||/[\x00-\x1f\x7f]/.test(s))throw Error('Texte traduit invalide : '+e.id);return s;}
export function campaignProjects(raw){
 const o=campaignOptions(raw),a=approvals();return o.locales.map(locale=>{
  const scenes=(o.campaign==='all'?campaigns:[o.campaign]).map((campaign,i)=>{const e=locate(locale+'/'+campaign);if(e.locale!==locale||e.campaign!==campaign)throw Error('Langue de l’affiche incohérente.');if(a[e.id]?.sha256===e.sha256&&a[e.id].decision==='rejected')throw Error('Affiche rejetée : '+e.id);return {id:e.id,sha:e.sha256,seconds:o.seconds,motion:o.preset==='simple'?'static':['zoom_in','pan_left','zoom_out'][i],script:localizedScript(e)};});
  return {locale,format:o.format,voice:o.voice,campaign:o.campaign,campaignNarration:true,transition:o.preset==='dynamic'?'dissolve':o.preset==='premium'?'fade_gold':'cut',intro:o.preset==='premium',outro:o.preset==='premium',scenes};
 });
}
