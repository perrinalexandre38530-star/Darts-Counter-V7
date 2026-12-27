export type PreviewCampaign = {
 id: string; slot: 10 | 11; brand: string; href: string;
 image?: string; start?: string; end?: string; durationMs: number;
 enabled?: boolean; sponsored: boolean; color: string; description: {fr:string;en:string};
};
// Editorial links until a commercial agreement and approved artwork are supplied.
export const previewCampaigns: PreviewCampaign[] = [
 {id:'winmau-editorial',slot:10,brand:'WINMAU',href:'https://winmau.com/',durationMs:6000,sponsored:false,color:'#f2c65a',description:{fr:'Découvrez les équipements de fléchettes',en:'Explore darts equipment'}},
 {id:'target-editorial',slot:11,brand:'TARGET DARTS',href:'https://www.target-darts.co.uk/',durationMs:6000,sponsored:false,color:'#53cbe8',description:{fr:'Découvrez le matériel de fléchettes',en:'Explore darts equipment'}},
];
export function getPreviewCampaign(slot:number,now=Date.now()) {
 return readPreviewCampaigns().find(c=>c.enabled!==false && c.slot===slot && (!c.start || Date.parse(c.start)<=now) && (!c.end || Date.parse(c.end)>now) && /^https:\/\//i.test(c.href));
}

const KEY = 'mss.x01.preview.campaigns.v1';
export function readPreviewCampaigns(): PreviewCampaign[] {
 try { const raw=localStorage.getItem(KEY); if(raw){const parsed=JSON.parse(raw); if(Array.isArray(parsed)&&parsed.length===2&&parsed.every(validCampaign)&&new Set(parsed.map(c=>c.slot)).size===2)return parsed;} } catch {}
 return previewCampaigns.map(c=>({...c,description:{...c.description}}));
}
function validCampaign(c:any): c is PreviewCampaign {
 return !!c && [10,11].includes(c.slot) && typeof c.id==='string' && typeof c.brand==='string' && !!c.brand.trim() && typeof c.href==='string' && /^https:\/\//i.test(c.href) && Number.isFinite(c.durationMs) && c.durationMs>=3000 && c.durationMs<=15000 && /^#[0-9a-f]{6}$/i.test(c.color) && typeof c.description?.fr==='string' && typeof c.description?.en==='string' && (!c.start||Number.isFinite(Date.parse(c.start))) && (!c.end||Number.isFinite(Date.parse(c.end))) && (!c.start||!c.end||Date.parse(c.start)<Date.parse(c.end)) && (!c.image||/^data:image\/(png|jpeg|webp);base64,/i.test(c.image)||/^https:\/\//i.test(c.image)||/^assets\//.test(c.image));
}
export function savePreviewCampaigns(campaigns:PreviewCampaign[]) {
 if(campaigns.length!==2||new Set(campaigns.map(c=>c.slot)).size!==2||!campaigns.every(validCampaign)) throw new Error('Invalid campaign');
 localStorage.setItem(KEY,JSON.stringify(campaigns));
}
