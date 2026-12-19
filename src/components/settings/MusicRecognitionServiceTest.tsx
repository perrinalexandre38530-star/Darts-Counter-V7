import * as React from 'react';
import {normalizeRecognition, RECOGNITION_PATH} from '../../lib/webMusicRecognition';
type Props={available:boolean;revision?:string;checking:boolean;onQuota?:()=>void;L:(fr:string,en:string,es:string)=>string};
type Result={kind:'matched'|'not-found'|'error';title?:string;artist?:string;http?:number;code?:number;stage?:string;revision?:string;ray?:string};
// Only sanitized, bounded diagnostics are displayed. No provider message, token or URL.
export function readSampleResult(http:number,body:any,revision?:string|null,ray?:string|null):Result{
  const safeRevision=typeof revision==='string'&&/^P[0-9]+(?:[.-][A-Za-z0-9]+)*$/.test(revision)&&revision.length<=40?revision:undefined;
  const safeRay=typeof ray==='string'&&/^[a-fA-F0-9]{8,32}(?:-[A-Z]{3})?$/.test(ray)?ray:undefined;
  const code=body?.providerCode,stage=body?.providerStage;
  if(http===200&&body?.sampleTest===true){const track=normalizeRecognition(body.track);return track?{kind:'matched',title:track.title,artist:track.artist,revision:safeRevision}:body.track===null?{kind:'not-found',revision:safeRevision}:{kind:'error',http,stage:'response',revision:safeRevision};}
  return {kind:'error',http,code:Number.isInteger(code)&&code>0&&code<=99999?code:undefined,stage:['api','response','timeout','transport','redirect'].includes(stage)?stage:undefined,revision:safeRevision,ray:safeRay};
}
export default function MusicRecognitionServiceTest({available,revision,checking,onQuota,L}:Props){
  const [busy,setBusy]=React.useState(false),[result,setResult]=React.useState<Result|null>(null);
  const request=React.useRef<AbortController|null>(null);
  React.useEffect(()=>()=>{request.current?.abort();request.current=null;},[]);
  const run=async()=>{
    if(request.current||!available||!['P20-V42','P21-V45','P22-V46'].includes(revision||''))return;
    const c=new AbortController();request.current=c;setBusy(true);setResult(null);
    const timer=setTimeout(()=>c.abort(),25000);
    try{
      const r=await fetch(`${RECOGNITION_PATH}?test=sample`,{method:'POST',headers:{'content-type':'application/x-mss-audd-test'},body:'sample',cache:'no-store',signal:c.signal});
      let body:any=null;try{body=await r.json();}catch{}
      if(request.current===c&&!c.signal.aborted){setResult(readSampleResult(r.status,body,r.headers.get('x-mss-music-revision'),r.headers.get('cf-ray')));if(body?.providerCode===902)onQuota?.();}
      else if(request.current===c)setResult({kind:'error',stage:'timeout'});
    }catch{if(request.current===c)setResult({kind:'error',stage:c.signal.aborted?'timeout':'transport'});}
    finally{clearTimeout(timer);if(request.current===c){request.current=null;setBusy(false);}}
  };
  if(checking)return null;
  if(!['P20-V42','P21-V45','P22-V46'].includes(revision||''))return <small role="status" style={{color:'#ffad87'}}>{L('Le serveur ne signale pas une révision compatible (P20-V42 / P21-V45 / P22-V46). Vérifie le déploiement des Pages Functions avant de relancer les tests.','The server does not report a compatible revision (P20-V42 / P21-V45 / P22-V46). Check the Pages Functions deployment before retrying.','El servidor no indica una revisión compatible (P20-V42 / P21-V45 / P22-V46). Comprueba el despliegue de Pages Functions antes de reintentar.')}</small>;
  if(!available)return null;
  return <details style={{border:'1px solid #ffffff20',borderRadius:9,padding:7}}>
    <summary style={{cursor:'pointer',fontSize:12}}>{L('Diagnostic réel AudD','Live AudD diagnostic','Diagnóstico real AudD')}</summary>
    <div style={{display:'grid',gap:6,marginTop:6}}>
      <small>{L('Teste un morceau de référence fourni par AudD, sans partager ton écran ni ton micro. Utilise une seule reconnaissance du quota MSS.','Test an AudD reference track without sharing your screen or microphone. Uses one MSS recognition.','Prueba una canción de referencia de AudD sin compartir pantalla ni micrófono. Consume un reconocimiento MSS.')}</small>
      <button type="button" disabled={busy} onClick={()=>void run()} style={{padding:7,borderRadius:9,border:'1px solid currentColor',background:'transparent',color:'inherit'}}>{busy?L('Test en cours…','Testing…','Probando…'):L('Tester AudD · 1 analyse','Test AudD · 1 check','Probar AudD · 1 análisis')}</button>
      {result&&<small role="status" style={{overflowWrap:'anywhere',color:result.kind==='matched'?'#65d8a2':'#ffad87'}}>{result.kind==='matched'?`${L('Serveur AudD opérationnel sur le morceau de référence','AudD recognized the reference track','AudD reconoció la canción de referencia')} : ${[result.artist,result.title].filter(Boolean).join(' — ')}`:result.kind==='not-found'?L('AudD a répondu sans identifier le morceau de référence.','AudD replied but did not identify the reference track.','AudD respondió sin identificar la canción de referencia.'): [L('Échec du test serveur','Server test failed','Falló la prueba del servidor'),result.http?`MSS HTTP ${result.http}`:null,result.code?`AudD #${result.code}`:null,result.stage,result.revision,result.ray?`CF-Ray ${result.ray}`:null].filter(Boolean).join(' · ')}</small>}
      <small>{L('Le morceau de référence ne sera jamais affiché comme ta musique en cours.','The reference track is never displayed as your current music.','La canción de referencia nunca se muestra como tu música actual.')}</small>
    </div>
  </details>;
}
