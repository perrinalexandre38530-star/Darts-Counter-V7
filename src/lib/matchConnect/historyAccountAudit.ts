import {historyReportComplete,historySectorComplete} from './historyBridge';
import {projectBridgePartitions,type BridgePartition} from './historyReadModel';
import type {BridgeLinks} from './historyProfileLinks';

/** One account, one match identity, independent of the number of local partitions. */
export function auditBridgeAccount(parts:BridgePartition[],cloudLinks:Iterable<[string,string]>=[],validIds?:Set<string>){
 const projection=projectBridgePartitions(parts);
 const names=new Set(projection.matches.flatMap(m=>m.players.map(p=>p.name)));
 const local=new Map<string,Set<string>>(),remote=new Map<string,Set<string>>();
 const add=(map:Map<string,Set<string>>,name:string,id:string)=>{if(!name||!id||!names.has(name))return;const ids=map.get(name)||new Set<string>();ids.add(id);map.set(name,ids);};
 for(const p of parts)for(const [name,id] of Object.entries(p.links))add(local,name,id);
 for(const [name,id] of cloudLinks)add(remote,name,id);
 const identities=[...names].sort((a,b)=>a.localeCompare(b,'fr')).map(name=>{
  const localIds=[...(local.get(name)||[])].sort(),cloudIds=[...(remote.get(name)||[])].sort();
  const candidates=[...new Set([...localIds,...cloudIds])].sort();
  const missingProfile=localIds.length===1&&!!validIds&&!validIds.has(localIds[0]!);
  return {name,localIds,cloudIds,candidates,localConflict:localIds.length>1,cloudConflict:candidates.length>1,missingProfile,linked:localIds.length===1&&!missingProfile};
 });
 const copies=parts.reduce((n,p)=>n+p.matches.length,0);
 return {unique:projection.matches.length,copies,duplicates:copies-projection.matches.length,partitions:parts.length,
  statsComplete:projection.matches.filter(historyReportComplete).length,
  impactsComplete:projection.matches.filter(m=>historyReportComplete(m)&&historySectorComplete(m)).length,
  linked:identities.filter(x=>x.linked).length,unlinked:identities.filter(x=>!x.localIds.length||x.missingProfile).length,
  localConflicts:identities.filter(x=>x.localConflict).length,identities};
}

/** Apply only the differences explicitly edited. Reject concurrent changes to the same name. */
export function mergeBridgeLinkEdits(current:BridgeLinks,before:BridgeLinks,draft:BridgeLinks){
 const next=new Map(Object.entries(current)), conflicts:string[]=[];
 for(const name of new Set([...Object.keys(before),...Object.keys(draft)])){
  const old=Object.hasOwn(before,name)?before[name]:undefined;
  const wanted=Object.hasOwn(draft,name)?draft[name]:undefined;
  if(old===wanted)continue;
  const actual=next.get(name);
  if(actual!==old&&actual!==wanted){conflicts.push(name);continue;}
  if(wanted)next.set(name,wanted);else next.delete(name);
 }
 return {links:Object.fromEntries(next),conflicts};
}
