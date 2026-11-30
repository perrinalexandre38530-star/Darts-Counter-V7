import React from 'react';
import {supabase} from '../lib/supabaseClient';
import type {IdentityClaim} from './sportIdentityModel';

type State={status:'idle'|'loading'|'signed-out'|'ready'|'error';claims:IdentityClaim[]};
const empty:State={status:'idle',claims:[]};
/** No account claims in local storage. Fail closed on account switch or failed refresh. */
export function useVerifiedSportIdentities(enabled:boolean):State {
 const [state,setState]=React.useState<State>(empty);
 React.useEffect(()=>{
   if(!enabled){setState(empty);return;}
   let active=true, generation=0, authSeen=false;
   let account:string|null|undefined;
   const load=async(id:string|null)=>{
     if(!active)return;
     account=id;const g=++generation;
     setState({status:id?'loading':'signed-out',claims:[]});
     if(!id)return;
     try{
       const {data,error}=await supabase.rpc('mss_sport_identity_list');
       const {data:session,error:sessionError}=await supabase.auth.getSession();
       if(!active||g!==generation)return;
       if(error||sessionError||session.session?.user?.id!==id||!Array.isArray(data)){setState({status:'error',claims:[]});return;}
       setState({status:'ready',claims:(data as IdentityClaim[]).filter(c=>c.status==='verified')});
     }catch{if(active&&g===generation)setState({status:'error',claims:[]});}
   };
   // Defer the RPC outside Supabase's auth callback, which may hold the auth lock.
   const {data:sub}=supabase.auth.onAuthStateChange((event,session)=>{
     authSeen=true;const id=session?.user?.id||null;
     if(id===account&&event!=='SIGNED_OUT')return;
     account=id;++generation;setState({status:id?'loading':'signed-out',claims:[]});
     const g=generation;queueMicrotask(()=>{if(active&&g===generation)void load(id);});
   });
   const refresh=()=>{const g=++generation;setState({status:'loading',claims:[]});void supabase.auth.getSession().then(({data,error})=>{if(!active||g!==generation)return;if(error)setState({status:'error',claims:[]});else void load(data.session?.user?.id||null);}).catch(()=>{if(active&&g===generation)setState({status:'error',claims:[]});});};
   if(!authSeen)refresh();
   const onVisible=()=>{if(document.visibilityState==='visible')refresh();};
   window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',onVisible);
   // A decision or revocation on another device must not remain displayed indefinitely.
   const timer=window.setInterval(()=>{if(document.visibilityState==='visible')refresh();},120_000);
   return()=>{active=false;++generation;sub?.subscription?.unsubscribe();window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',onVisible);window.clearInterval(timer);};
 },[enabled]);
 return enabled?state:empty;
}
