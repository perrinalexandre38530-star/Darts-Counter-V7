import {historyCardGroup,historyReportComplete,historySectorComplete,type HistoryMatch,type TextGroup} from './historyBridge';
/** Only suppress reports already available at the requested level of detail. */
export function historyScanPlan(matches:HistoryMatch[],options:{quick:boolean;enrich:boolean;reread:boolean;sectors?:boolean}):TextGroup[]{
 if(options.reread)return [];
 const known=new Map<string,TextGroup>();
 for(const m of matches){if(options.quick||(options.enrich?(historyReportComplete(m)&&(!options.sectors||historySectorComplete(m))):m.detail))known.set(m.id,historyCardGroup(m));}
 if(known.size>15000)throw Error('Plus de 15 000 parties connues : limite du pilote atteinte.');
 return [...known.values()];
}

/** H6.3: new-only scans never reopen an archived match; enrichment is an explicit selection. */
export function historyScanRequest(matches:HistoryMatch[],selected:HistoryMatch[]=[],limit=0){
 const known=historyScanPlan(matches,{quick:true,enrich:false,reread:false});
 const targets=[...new Map(selected.map(m=>[m.id,historyCardGroup(m)])).values()];
 if(targets.length>100)throw Error('Sélectionne 100 parties maximum par lot.');
 if(![0,1,10,25].includes(limit))throw Error('Limite de scan invalide.');
 return {known,targets,limit};
}
