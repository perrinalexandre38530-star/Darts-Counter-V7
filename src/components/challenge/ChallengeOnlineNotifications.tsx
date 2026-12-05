import React from 'react';
import {supabase} from '../../lib/supabaseClient';
import {fetchOnlineNotificationsCloud,readOnlineNotificationsCloud} from '../../lib/challengeCloudflareApi';
export type ChallengeNotification={duel_id:string;target:string;sender_name:string;recipient_name:string;outcome:string|null;event_kind:'invitation'|'completed'|'declined'|'cancelled';event_at:string;incoming:number};
type Inbox={userId:string;unread:number;events:ChallengeNotification[]};
export function useChallengeNotifications(){
 const [uid,setUid]=React.useState(''),[inbox,setInbox]=React.useState<Inbox|null>(null),[error,setError]=React.useState(false),[revision,setRevision]=React.useState(0);
 const refresh=React.useCallback(()=>setRevision(n=>n+1),[]);
 React.useEffect(()=>{
  let alive=true,authEvent=false;
  const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>{authEvent=true;if(alive)setUid(session?.user?.id||'')});
  void supabase.auth.getSession().then(({data})=>{if(alive&&!authEvent)setUid(data.session?.user?.id||'')}).catch(()=>{});
  return()=>{alive=false;subscription.unsubscribe()};
 },[]);
 React.useEffect(()=>{
  let alive=true,busy=false;
  if(!uid){setInbox(null);setError(false);return;}
  async function load(){if(!alive||busy||document.visibilityState==='hidden')return;busy=true;
   try{const r=await fetchOnlineNotificationsCloud();if(!alive)return;if(!r.available||!r.data?.ok||r.data.userId!==uid)throw new Error('Inbox unavailable');setInbox({userId:uid,unread:Number(r.data.unread)||0,events:Array.isArray(r.data.events)?r.data.events:[]});setError(false)}catch{if(alive){setInbox(null);setError(true)}}finally{busy=false}
  }
  void load();const timer=window.setInterval(load,45000);window.addEventListener('focus',load);document.addEventListener('visibilitychange',load);
  return()=>{alive=false;window.clearInterval(timer);window.removeEventListener('focus',load);document.removeEventListener('visibilitychange',load)};
 },[uid,revision]);
 return {inbox:inbox?.userId===uid?inbox:null,error,refresh,uid};
}
export function ChallengeNotificationInbox({inbox,error,refresh,uid,targetLabel,onOpen}:{inbox:Inbox|null;error:boolean;refresh:()=>void;uid:string;targetLabel:(key:string)=>string;onOpen:(id:string)=>void}){
 const [busy,setBusy]=React.useState(false),[status,setStatus]=React.useState(''),[expanded,setExpanded]=React.useState(false);
 React.useEffect(()=>{setStatus('')},[uid]);
 async function mark(items:ChallengeNotification[]){if(!inbox||busy||!items.length)return;setBusy(true);setStatus('');try{const r=await readOnlineNotificationsCloud(inbox.userId,items.map(({duel_id,event_kind})=>({duel_id,event_kind})));if(!r.available||!r.data?.ok)throw new Error();refresh()}catch{setStatus('Lecture non synchronisée. Réessayez.')}finally{setBusy(false)}}
 if(!uid)return null;
 const labels={invitation:'NOUVEAU DÉFI',completed:'DÉFI TERMINÉ',declined:'DÉFI REFUSÉ',cancelled:'DÉFI ANNULÉ'};
 return <section className="mss-online-notifications" aria-label="Notifications de défis"><header><button type="button" className="mss-online-notification-toggle" aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>NOTIFICATIONS {inbox?.unread?`· ${inbox.unread}`:''} {expanded?'⌃':'⌄'}</button><button type="button" onClick={refresh} aria-label="Actualiser les notifications">↻</button></header>
 {expanded&&(error?<small>Notifications indisponibles.</small>:!inbox?<small>Chargement…</small>:!inbox.events.length?<small>Aucune nouvelle notification.</small>:<><div className="mss-online-notification-list">{inbox.events.map(e=><article key={`${e.duel_id}:${e.event_kind}`}><button type="button" className="mss-online-notification-open" onClick={()=>onOpen(e.duel_id)}><strong>{labels[e.event_kind]}</strong><b>{e.incoming?e.sender_name:e.recipient_name}</b><small>{targetLabel(e.target)} · {new Date(e.event_at).toLocaleDateString()}</small>{e.event_kind==='completed'&&<small>{e.outcome==='draw'?'ÉGALITÉ':(e.outcome==='recipient')===!!e.incoming?'VICTOIRE':'DÉFAITE'}</small>}</button><button type="button" aria-label={`Marquer comme lu : ${labels[e.event_kind]}`} disabled={busy} onClick={()=>void mark([e])}>✓</button></article>)}</div><button type="button" disabled={busy} onClick={()=>void mark(inbox.events)}>MARQUER CETTE PAGE COMME LUE</button>{inbox.unread>inbox.events.length&&<small>Les notifications suivantes apparaîtront après lecture de cette page.</small>}</>)}{status&&<small role="alert">{status}</small>}</section>;
}
