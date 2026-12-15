import React from 'react';
type Download={url:string;version:string;pilot:boolean};
export function isNewerDesktopVersion(candidate:string,current:string){
  if(!/^\d+\.\d+\.\d+$/.test(candidate)||!/^\d+\.\d+\.\d+$/.test(current))return false;
  const a=candidate.split('.').map(Number),b=current.split('.').map(Number);
  for(let i=0;i<3;i++){if(a[i]!==b[i])return a[i]>b[i];}
  return false;
}
export default function DesktopDownload({L,currentVersion}:{L:(fr:string,en:string,es:string)=>string;currentVersion?:string}){
  const [info,setInfo]=React.useState<Download|null>(null);
  React.useEffect(()=>{const c=new AbortController();void fetch('/api/music/desktop-download',{signal:c.signal}).then(r=>r.ok?r.json():null).then(v=>{if(c.signal.aborted)return;if(v?.available===true&&typeof v.version==='string'&&/^\d+\.\d+\.\d+$/.test(v.version)&&typeof v.url==='string'&&/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/releases\/download\/mss-desktop-v\d+\.\d+\.\d+\/MSS-Desktop-Windows-x64\.exe$/.test(v.url))setInfo({url:v.url,version:v.version,pilot:v.pilot===true});}).catch(()=>{});return()=>c.abort();},[]);
  if(currentVersion&&(!info||!isNewerDesktopVersion(info.version,currentVersion)))return null;
  return <div style={{display:'grid',gap:4}}>{info?<><a href={info.url} style={{display:'block',textAlign:'center',padding:8,borderRadius:9,border:'1px solid currentColor',color:'inherit',textDecoration:'none'}}>{currentVersion?L('Mettre à jour MSS Windows','Update MSS Windows','Actualizar MSS Windows'):L('Télécharger MSS pour Windows','Download MSS for Windows','Descargar MSS para Windows')} · {info.version}</a>{info.pilot&&<small>{L('Version pilote non signée, réservée aux tests.','Unsigned pilot for testing.','Versión piloto sin firma para pruebas.')}</small>}</>:<small>{L('MSS Windows : installateur en attente de publication.','MSS Windows: installer not published yet.','MSS Windows: instalador pendiente de publicación.')}</small>}</div>;
}
