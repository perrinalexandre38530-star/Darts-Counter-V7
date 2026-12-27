import React from 'react';
import MusicProviderIcon from './MusicProviderIcon';
export const STREAMING_SERVICES = [
  {name:'Deezer',url:'https://www.deezer.com/',color:'#a238ff'},
  {name:'Qobuz',url:'https://play.qobuz.com/',color:'#3988ed'},
  {name:'Spotify',url:'https://open.spotify.com/',color:'#1ed760'},
  {name:'TIDAL',url:'https://listen.tidal.com/',color:'#ffffff'},
  {name:'Apple Music',url:'https://music.apple.com/',color:'#fa5268'},
  {name:'SoundCloud',url:'https://soundcloud.com/',color:'#ff7700'},
] as const;
type Props={L:(fr:string,en:string,es:string)=>string;onOpenDeezer?:()=>Promise<boolean>};
export default function StreamingServiceLinks({L,onOpenDeezer}:Props){
  const [failed,setFailed]=React.useState(false);
  return <section style={{display:'grid',gap:7,padding:8,border:'1px solid #ffffff25',borderRadius:12}}>
    <small>{L('Ouvrir un service musical','Open a music service','Abrir un servicio musical')}</small>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(85px,1fr))',gap:6}}>
      {STREAMING_SERVICES.map(service=><a key={service.name} href={service.url} target="_blank" rel="noopener noreferrer" style={{display:'grid',justifyItems:'center',gap:4,padding:8,border:'1px solid #ffffff25',borderRadius:9,color:'inherit',textDecoration:'none',fontSize:12}}>
        {service.name==='Deezer'?<MusicProviderIcon provider="deezer" size={26}/>:service.name==='TIDAL'?<MusicProviderIcon provider="tidal" size={26}/>:<span aria-hidden="true" style={{color:service.color,fontSize:23,lineHeight:'26px'}}>♫</span>}{service.name}</a>)}
    </div>
    {onOpenDeezer&&<button type="button" onClick={async()=>{setFailed(false);try{setFailed(!await onOpenDeezer());}catch{setFailed(true);}}}>{L('Ouvrir Deezer Android','Open Deezer Android','Abrir Deezer Android')}</button>}
    {failed&&<small role="status">{L('Utilise le lien Deezer ci-dessus.','Use the Deezer link above.','Usa el enlace Deezer de arriba.')}</small>}
    <small style={{opacity:.75}}>{L('Connecte-toi dans le service officiel. Active la détection automatique MSS pour afficher les titres compatibles.','Sign in to the official service. Enable MSS automatic detection to display compatible tracks.','Inicia sesión en el servicio oficial. Activa la detección automática MSS para mostrar títulos compatibles.')}</small>
  </section>;
}
