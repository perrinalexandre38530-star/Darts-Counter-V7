import type {PreviewCampaign} from './x01PreviewCampaigns';
export type CampaignMetrics = { impressions:number; clicks:number };
const KEY='mss.x01.preview.metrics.v1';
export const METRICS_EVENT='mss:x01:campaign-metrics';
// Separate edited campaigns by slot, brand and destination, without storing player identifiers.
export function campaignMetricKey(c:PreviewCampaign):string {return JSON.stringify([c.slot,c.id,c.brand,c.href]);}
export function readCampaignMetrics():Record<string,CampaignMetrics>{
 try {const raw=JSON.parse(localStorage.getItem(KEY)||'{}');return Object.fromEntries(Object.entries(raw).filter(([,v])=>{const x=v as CampaignMetrics;return x&&Number.isSafeInteger(x.impressions)&&x.impressions>=0&&Number.isSafeInteger(x.clicks)&&x.clicks>=0;})) as Record<string,CampaignMetrics>;}catch{return {};}
}
export function recordCampaignMetric(c:PreviewCampaign,kind:keyof CampaignMetrics):boolean {
 try {const all=readCampaignMetrics(),key=campaignMetricKey(c),row=all[key]||{impressions:0,clicks:0};all[key]={...row,[kind]:row[kind]+1};localStorage.setItem(KEY,JSON.stringify(all));window.dispatchEvent(new Event(METRICS_EVENT));return true;}catch{return false;}
}
