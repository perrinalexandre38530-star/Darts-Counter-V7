/** H18: separate the review decision from asynchronous native calls. */
export function supportsBoundedReports(patch?:string):boolean {
 const parsed=/^H(\d+)$/.exec(patch||'');
 return !!parsed&&Number(parsed[1])>=18;
}
export function shouldAutoReview(status:{pending?:boolean;running?:boolean;resumable?:boolean;otherSession?:boolean;sessionToken?:string}|null,section:string,busy:boolean,visibility:string,reviewed:string,scope:string):boolean{
 return !!(status?.pending&&!status.running&&!status.resumable&&!status.otherSession&&status.sessionToken&&section==='scan'&&!busy&&visibility==='visible'&&reviewed!==scope+'|'+status.sessionToken);
}

/** H19: default selection respects the requested level; incomplete data remains
 * visible and manually selectable. Legacy or file imports keep their previous behavior. */
export function reviewDefaultSelection<T extends {id:string}>(rows:T[],mode:string|undefined,hasReport:(m:T)=>boolean,hasImpacts:(m:T)=>boolean){
 if(mode!=='stats'&&mode!=='impacts')return {ids:rows.map(m=>m.id),needsReview:0};
 const ids=rows.filter(m=>hasReport(m)&&(mode!=='impacts'||hasImpacts(m))).map(m=>m.id);
 return {ids,needsReview:rows.length-ids.length};
}
export function canReadCompletedSession(status:{sessionToken?:string;running?:boolean;resumable?:boolean;pending?:boolean;otherSession?:boolean},expected:string){
 return !!expected&&status.sessionToken===expected&&!!status.pending&&!status.running&&!status.resumable&&!status.otherSession;
}
export function supportsAutomaticReturn(patch?:string):boolean{
 const parsed=/^H(\d+)$/.exec(patch||'');
 return !!parsed&&Number(parsed[1])>=19;
}
