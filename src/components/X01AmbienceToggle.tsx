import StadiumIcon from "./StadiumIcon";
import React from 'react';
import {useLang} from '../contexts/LangContext';
import {getAccountLocalStorageItem,setAccountLocalStorageItem} from '../lib/accountScope';
const KEY='dc:x01:stadium-ambience:v1';
export function useX01AmbienceChoice(){
  const [value,setValue]=React.useState(()=>getAccountLocalStorageItem(KEY)==='on');
  const change=React.useCallback((next:boolean)=>{setValue(next);setAccountLocalStorageItem(KEY,next?'on':'off');},[]);
  return [value,change] as const;
}
export default function X01AmbienceToggle({enabled,onChange,accent}:{enabled:boolean;onChange:(v:boolean)=>void;accent:string}){
  const {lang}=useLang();const fr=lang==='fr';
  return <div style={{marginTop:10,padding:'10px 11px',border:'1px solid '+accent+'50',borderRadius:13,display:'flex',flexWrap:'wrap',gap:9,alignItems:'center',justifyContent:'space-between',background:'rgba(255,255,255,.025)'}}>
    <div style={{flex:'1 1 130px',minWidth:0}}>
      <div style={{color:accent,fontWeight:950,fontSize:12,display:"flex",alignItems:"center",gap:6}}><StadiumIcon size={22} muted={!enabled}/>{fr?'Ambiance tribunes':'Crowd ambience'}</div>
      <small style={{color:'#aeb8ca',fontSize:10.5}}>{fr?'Public en fond pendant le jeu':'Background crowd during play'}</small>
    </div>
    <div role="group" aria-label={fr?'Ambiance tribunes':'Crowd ambience'} style={{display:'flex',gap:5}}>
      {[true,false].map(on=><button type="button" key={String(on)} aria-pressed={enabled===on} onClick={()=>onChange(on)} style={{borderRadius:999,border:'1px solid '+(enabled===on?accent:'#ffffff28'),background:enabled===on?accent+'26':'transparent',color:enabled===on?accent:'#c8cbd7',fontSize:11,fontWeight:900,minHeight:36,minWidth:48,cursor:'pointer'}}>{on?'ON':'OFF'}</button>)}
    </div>
  </div>;
}
