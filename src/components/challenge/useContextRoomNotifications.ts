import React from 'react';
import {fetchContextNotificationsCloud,type ContextRoomNotification} from '../../lib/challengeCloudflareApi';
export type ContextRoomNotifications={events:ContextRoomNotification[];unread:number;error:boolean;refresh:()=>void};
export function useContextRoomNotifications(uid:string|null):ContextRoomNotifications{
 const [inbox,setInbox]=React.useState<{uid:string;events:ContextRoomNotification[];unread:number;error:boolean}|null>(null),[revision,setRevision]=React.useState(0);
 const refresh=React.useCallback(()=>setRevision(n=>n+1),[]);
 React.useEffect(()=>{if(!uid){setInbox(null);return;}let alive=true,running=false;
  const load=async()=>{if(!alive||running||document.hidden)return;running=true;
   try{const r=await fetchContextNotificationsCloud();if(!r.available||!r.data?.ok||r.data.userId!==uid)throw new Error('Inbox unavailable');if(alive)setInbox({uid,events:r.data.events,unread:r.data.unread,error:false});}
   catch{if(alive)setInbox(old=>old?.uid===uid?{...old,error:true}:{uid,events:[],unread:0,error:true});}finally{running=false;}};
  void load();const timer=window.setInterval(load,30000);window.addEventListener('focus',load);document.addEventListener('visibilitychange',load);
  return()=>{alive=false;window.clearInterval(timer);window.removeEventListener('focus',load);document.removeEventListener('visibilitychange',load)};
 },[uid,revision]);
 return {events:inbox?.uid===uid?inbox.events:[],unread:inbox?.uid===uid?inbox.unread:0,error:inbox?.uid===uid?inbox.error:false,refresh};
}
