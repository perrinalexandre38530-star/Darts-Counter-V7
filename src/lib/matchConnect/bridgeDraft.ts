import {validateLiveDraft,type LiveDraft} from './live';

export type BridgeFields={legs:[string,string];remaining:[string,string];lastVisit:[string,string];startScore:string};
/** Only explicit two-column label rows. Bare large numbers and averages are never guessed. */
export function recognizeBridgeRows(text:string):BridgeFields {
 const result:BridgeFields={legs:['',''],remaining:['',''],lastVisit:['',''],startScore:''};
 const clean=text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const rows=clean.split(/\r?\n/).map(x=>x.trim());
 const specs=[['legs','(?:legs(?: gagn[ée]s| won)?|manches gagnees)',99],['remaining','(?:score(?:s)? restant(?:s)?|remaining(?: score)?|points restants)',1501],['lastVisit','(?:derniere(?:s)? volee(?:s)?|last visit(?:s)?|last throw)',180]] as const;
 for(const [key,label,max] of specs){
  const match=new RegExp('^(?:'+label+'\\s*[:=]?\\s*(\\d{1,4})\\s*(?:[|–—/:;-]|\\s)\\s*(\\d{1,4})|(\\d{1,4})\\s+'+label+'\\s+(\\d{1,4}))$');
  const values=rows.map(row=>match.exec(row)).filter((m):m is RegExpExecArray=>!!m).map(m=>[Number(m[1]??m[3]),Number(m[2]??m[4])]).filter(v=>v.every(n=>n>=0&&n<=max));
  const first=values[0];if(first&&values.every(v=>v[0]===first[0]&&v[1]===first[1]))result[key]=[String(first[0]),String(first[1])];
 }
 const starts=rows.map(r=>/^(?:x01|score de depart|start(?:ing)? score)\s*[:=]?\s*(\d{3,4})$/.exec(r)).filter((m):m is RegExpExecArray=>!!m).map(m=>Number(m[1])).filter(n=>n>=101&&n<=1501);
 if(starts.length&&starts.every(v=>v===starts[0]))result.startScore=String(starts[0]);
 return result;
}
/** Suggestions are explicitly selected by the player, never automatically assigned. */
export function bridgeNumberCandidates(text:string):number[]{
 return [...new Set(text.split(/\s+/).filter(v=>/^\d{1,4}$/.test(v)).map(Number).filter(n=>n>=0&&n<=1501))].slice(0,40);
}
export function makeBridgePayload(names:[string,string],input:unknown,now=Date.now()){
 const clean=names.map(n=>n.trim());const key=(n:string)=>n.normalize('NFC').toLowerCase().replace(/\s+/g,' ');
 if(clean.some(n=>!n||n.length>120)||key(clean[0]!)===key(clean[1]!))throw Error('Renseigne deux noms MSS distincts.');
 const draft:LiveDraft=validateLiveDraft(input);
 return {schema:'mss.live.bridge.v1',createdAt:now,names:clean,draft};
}
