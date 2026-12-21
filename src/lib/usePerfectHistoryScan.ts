import * as React from 'react';
import { getCanonicalAccountScopeId } from './canonicalAccountScope';
import { perfectSegmentsSources } from './perfectSegmentsSources';
import { readPerfectHistory,PERFECT_HISTORY_EVENTS,type PerfectHistoryProgress } from './perfectSegmentsHistory';
import type { PerfectVisit } from './perfectSegments';
const emptyProgress:PerfectHistoryProgress={done:0,total:0,missing:0,unread:0};
type Snapshot={owner:string;visits:PerfectVisit[];loading:boolean;error:boolean;hasData:boolean;complete:boolean;progress:PerfectHistoryProgress};
const empty=(owner:string,loading=true):Snapshot=>({owner,visits:[],loading,error:false,hasData:false,complete:false,progress:emptyProgress});
/** Queue updates until the scan completes; account/profile changes cancel immediately. */
export function usePerfectHistoryScan(profiles:any[],signature:string,enabled=true){
  const scope=getCanonicalAccountScopeId();
  const owner=JSON.stringify([scope,signature]);
  const [snapshot,setSnapshot]=React.useState<Snapshot>(()=>empty(owner,enabled));
  const refreshRef=React.useRef<()=>void>(()=>{});
  const refresh=React.useCallback(()=>refreshRef.current(),[]);
  React.useEffect(()=>{
    let active=true,busy=false,dirty=false,completed=false;
    let timer:ReturnType<typeof setTimeout>|undefined;
    const current=()=>active&&getCanonicalAccountScopeId()===scope;
    setSnapshot(empty(owner,enabled));
    if(!enabled)return;
    const queue=()=>{
      if(!current())return;
      if(busy){dirty=true;return;}
      clearTimeout(timer);
      timer=setTimeout(()=>void run(),400);
    };
    async function run(){
      if(!current()||busy)return;
      busy=true;dirty=false;
      setSnapshot(s=>({...s,loading:true,error:false,progress:emptyProgress}));
      try{
        const result=await readPerfectHistory(perfectSegmentsSources,profiles,current,(progress,visits)=>{
          if(!current())return;
          setSnapshot(s=>({...s,progress,...(!completed&&progress.done>0?{visits,hasData:true}: {})}));
        });
        if(current()&&result){
          completed=true;
          setSnapshot(s=>({...s,visits:result.visits,hasData:true,complete:true,loading:false,error:false,progress:{...s.progress,unread:result.unread,missing:result.missing}}));
        }
      }catch{
        if(current())setSnapshot(s=>({...s,error:true,loading:false}));
      }finally{
        busy=false;
        if(current()&&dirty)queue();
      }
    }
    refreshRef.current=queue;
    PERFECT_HISTORY_EVENTS.forEach(e=>window.addEventListener(e,queue));
    void run();
    return()=>{active=false;clearTimeout(timer);refreshRef.current=()=>{};PERFECT_HISTORY_EVENTS.forEach(e=>window.removeEventListener(e,queue));};
  },[owner,enabled]);
  return {...(snapshot.owner===owner?snapshot:empty(owner,enabled)),refresh};
}
