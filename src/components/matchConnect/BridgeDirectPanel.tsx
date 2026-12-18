import React from 'react';
import {parseBridgeInvite,readBridgeInfo,readBridgeRelay,bridgePublishRequest,type BridgeInvite,type BridgeInfo,type BridgeRelayState} from '../../lib/matchConnect/bridgeDirect';
import {bridgeGuestRequest} from '../../lib/matchConnect/nativeBridge';
import type {AutoRelayPair} from '../../lib/matchConnect/bridgeAutoRelay';
import {readBridgeQr} from '../../lib/matchConnect/bridgeQr';

type Props={review:boolean;disabled:boolean;getPayload:()=>unknown;onFixture:(names:[string,string],bestOf:number)=>void;onReviewReset:()=>void;onPair?:(pair:AutoRelayPair|null)=>void;onBusy?:(busy:boolean)=>void;invalidateVersion?:number};
export default function BridgeDirectPanel({review,disabled,getPayload,onFixture,onReviewReset,onPair,onBusy,invalidateVersion}:Props){
 const [link,setLink]=React.useState(''),[info,setInfo]=React.useState<BridgeInfo|null>(null),[relay,setRelay]=React.useState<BridgeRelayState|null>(null),[busy,setBusy]=React.useState(false),[message,setMessage]=React.useState('');
 const invite=React.useRef<BridgeInvite|null>(null),alive=React.useRef(true),lock=React.useRef(false);
 React.useEffect(()=>{alive.current=true;return()=>{alive.current=false;invite.current=null;};},[]);
 React.useEffect(()=>{if(invalidateVersion)setRelay(null);},[invalidateVersion]);
 function clear(){onPair?.(null);invite.current=null;setLink('');setInfo(null);setRelay(null);onReviewReset();}
 async function pair(raw:string){
  clear();const parsed=parseBridgeInvite(raw);const next=readBridgeInfo(await bridgeGuestRequest(parsed,{action:'info'}));
  const state=readBridgeRelay(await bridgeGuestRequest(parsed,{action:'live-state'}));
  if(!alive.current)return;invite.current=parsed;setInfo(next);setRelay(state);onPair?.({invite:parsed,info:next,relay:state});setMessage(state.blocked?String(state.blocked):'Rencontre liée. Vérifie l’ordre des joueurs et les scores avant publication.');
 }
 async function run(action:()=>Promise<void>){if(lock.current||disabled)return;lock.current=true;onBusy?.(true);setBusy(true);setMessage('');try{await action();}catch(e){if(alive.current)setMessage(String((e as Error)?.message||'Relais indisponible.'));}finally{lock.current=false;if(alive.current){setBusy(false);onBusy?.(false);}}}
 async function refresh(){const current=invite.current;if(!current)return;onPair?.(null);setRelay(null);onReviewReset();const next=readBridgeInfo(await bridgeGuestRequest(current,{action:'info'}));const state=readBridgeRelay(await bridgeGuestRequest(current,{action:'live-state'}));if(!alive.current)return;setInfo(next);setRelay(state);onPair?.({invite:current,info:next,relay:state});setMessage(state.blocked?String(state.blocked):'Version LIVE actualisée. Vérifie les scores avant de publier.');}
 async function publish(){const current=invite.current;if(!current||!info||!relay||!review)return;const req=bridgePublishRequest(getPayload(),info,relay);if(req.action!=='live-publish')return;const d=req.draft;
  if(!window.confirm(`${info.names[0]} — ${info.names[1]}\nLegs : ${d.legs.join(' – ')}\nRestant : ${d.remaining?.join(' – ')||'non renseigné'}\nPublier ce score provisoire ?`))return;
  // Invalidate revision before network request; never retry a potentially accepted write automatically.
  onPair?.(null);setRelay(null);onReviewReset();const state=readBridgeRelay(await bridgeGuestRequest(current,req));if(!alive.current)return;setRelay(state);onPair?.({invite:current,info,relay:state});setMessage('Score provisoire publié. Le résultat officiel reste à transmettre et à valider séparément.');
 }
 return <section style={{border:'1px solid #3c617b',borderRadius:10,padding:9,display:'grid',gap:7,margin:'10px 0'}}>
 <strong style={{color:'#75c5ff'}}>RELAIS DIRECT · QR PRIVÉ</strong><small>Relie une rencontre publiée sur MSS, puis publie depuis ce panneau sans presse-papiers. Le QR reste en mémoire pendant l’ouverture de ce panneau. Uniquement les scores vérifiés sont transmis, jamais les images ni le texte OCR.</small>
 {!info?<><label>Photographier ou sélectionner le QR privé<input type="file" accept="image/*" disabled={busy||disabled} onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)void run(async()=>pair(await readBridgeQr(file)));}}/></label><label>Ou lien privé MSS<input type="password" autoComplete="off" spellCheck={false} value={link} maxLength={2048} disabled={busy||disabled} onChange={e=>setLink(e.target.value)}/></label><button type="button" disabled={busy||disabled||!link.trim()} onClick={()=>void run(()=>pair(link))}>LIER LA RENCONTRE</button></>:<><b>{info.names.join(' — ')} · BO{info.bestOf}</b><small>Invitation joueur {info.side.toUpperCase()} · {relay?`Version ${relay.revision}`:'Actualisation requise'}</small><button type="button" disabled={busy||disabled} onClick={()=>{onFixture(info.names,info.bestOf);setMessage('Noms et BO chargés. Saisis ou analyse les scores dans cet ordre.');}}>CHARGER LES NOMS ET LE BO (EFFACE LES SCORES)</button><button type="button" disabled={busy||disabled} onClick={()=>void run(refresh)}>ACTUALISER LA RENCONTRE</button><button type="button" disabled={busy||disabled||!review||!relay||!!relay.blocked} onClick={()=>void run(publish)}>PUBLIER DIRECTEMENT LE LIVE</button><button type="button" disabled={busy||disabled} onClick={()=>{clear();setMessage('Lien privé oublié. Les scores provisoires déjà publiés restent sur le LIVE.');}}>DÉLIER</button></>}
 {message?<small role="status">{message}</small>:null}</section>;
}
