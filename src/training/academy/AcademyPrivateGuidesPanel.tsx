import { androidOptionalMedia } from "../../lib/androidOptionalMedia";
import * as React from "react";
import {useLang} from "../../contexts/LangContext";
import {bodyGuideLocale,bodyGuideAsset,bodyGuideLabels} from "./academyBodyGuideLocale";
import { BottomNavIcon } from "../../components/BottomNav";
import { PRIVATE_GUIDES, isApprovedGuideEdition, guideActions, exerciseNumber, guideAwenaIllustration, type GuideAction } from "./academyPrivateGuides";
import { importGuidePack, importLocalGuideFile, installedPrivateGuides, getGuidePage, getGuidePdf, removeGuide, remoteGuideVersion, localGuideEdition } from "./academyPrivateGuideStore";
import { cachedRemoteGuides, fetchRemoteGuides, fetchRemotePage, fetchRemotePdf, fetchRemotePack, type RemoteGuide } from "./academyRemoteGuideCatalog";
import { TRAINING_EXERCISE_CATALOG } from "../catalog/trainingExerciseCatalog";
import "./academyPrivateGuides.css";
import AcademyBodyChecklist,{AcademyBodyChecklistPage} from "./AcademyBodyChecklistView";
import AcademyMssEdition from "./AcademyMssEdition";
const titles={stance:"Posture",grip:"Grip",aim:"Visée",throw:"Lancer",release:"Lâcher",follow:"Suivi"};
const otherTitles={finish:"FINISH DO",perfect:"Perfect Segments",challenges:"Challenges",program:"Programme d’entraînement",progress:"Bilan & progression",sessions:"Historique des séances",dartset:"Mes fléchettes · Dartset",diagnosis:"Diagnostic"};
function actionLabel(a:GuideAction){
 if(a.kind==="technique")return "Technique · "+titles[a.tab];
 if(a.kind==="exercise")return TRAINING_EXERCISE_CATALOG.find(e=>e.id===a.id)?.title||"";
 return otherTitles[a.kind];
}
function loadPosition(id:string){
 try{return Number(localStorage.getItem("mss-private-guide-page:"+id))||1;}catch{return 1;}
}
export default function AcademyPrivateGuides({onAction,participantId,onBack}:{onAction:(a:GuideAction)=>void;participantId?:string|null;onBack?:()=>void}){
 const {lang}=useLang();
 const bodyLang=bodyGuideLocale(lang), bodyLabels=bodyGuideLabels[bodyLang];
 const [view,setView]=React.useState<"exercises"|"library"|"manage">("library");
 const [reader,setReader]=React.useState<"page"|"practice"|"manage">("page");
 const [libraryPage,setLibraryPage]=React.useState(0);
 const [remote,setRemote]=React.useState<RemoteGuide[]>(cachedRemoteGuides);
 const [remoteVersions,setRemoteVersions]=React.useState<Record<string,string|undefined>>({});
 const [catalogState,setCatalogState]=React.useState<"loading"|"online"|"offline">("loading");
 const [catalogRefresh,setCatalogRefresh]=React.useState(0);
 const [installed,setInstalled]=React.useState<string[]>([]);
 const [selected,setSelected]=React.useState<string|null>(null);
 const [page,setPage]=React.useState(()=>selected?Math.min(PRIVATE_GUIDES.find(g=>g.id===selected)!.pages,Math.max(1,Math.floor(loadPosition(selected)))):1);
 const [image,setImage]=React.useState("");
 const [pdf,setPdf]=React.useState<Blob|null>(null);
 const [notice,setNotice]=React.useState("");
 const [busy,setBusy]=React.useState(false);
 const [zoom,setZoom]=React.useState(false);
 const [available,setAvailable]=React.useState(false);
 const input=React.useRef<HTMLInputElement>(null);
 const guide=PRIVATE_GUIDES.find(g=>g.id===selected);
 const [localEditions,setLocalEditions]=React.useState<Record<string,string|undefined>>({});
 const approvedLocal=!!guide&&installed.includes(guide.id)&&isApprovedGuideEdition(guide.id,localEditions[guide.id]);
 const bundledBody=guide?.id==="corps";
 const localBody=bundledBody;
 const onlineGuide=(approvedLocal||bundledBody)?undefined:remote.find(g=>g.id===guide?.id);
 const remoteInstalled=!!guide&&!!remoteVersions[guide.id]&&(!onlineGuide||remoteVersions[guide.id]===onlineGuide.version);
 const privateInstalled=!!guide&&installed.includes(guide.id);
 const ready=!!guide&&(bundledBody||!!onlineGuide||privateInstalled||remoteInstalled);
 const [pageError,setPageError]=React.useState("");
 const [privateFallback,setPrivateFallback]=React.useState(false);
 const [pageRetry,setPageRetry]=React.useState(0);
 React.useEffect(()=>{
  let stale=false;const controller=new AbortController();setCatalogState("loading");
  fetchRemoteGuides(controller.signal).then(rows=>{if(!stale){setRemote(rows);setCatalogState("online");}}).catch(()=>{if(!stale)setCatalogState("offline");});
  const refresh=()=>setCatalogRefresh(n=>n+1);window.addEventListener("online",refresh);
  return()=>{stale=true;controller.abort();window.removeEventListener("online",refresh);};
 },[catalogRefresh]);
 React.useEffect(()=>{let stale=false;Promise.all(PRIVATE_GUIDES.map(async g=>[g.id,await remoteGuideVersion(g.id)] as const)).then(rows=>{if(!stale)setRemoteVersions(Object.fromEntries(rows));}).catch(()=>{});return()=>{stale=true;};},[]);

 const actions=guide?guideActions(guide.id,page):[];
 const illustration=guideAwenaIllustration(actions[0]);
 React.useEffect(()=>{let stale=false;installedPrivateGuides().then(async ids=>{const editions=await Promise.all(ids.map(async id=>[id,await localGuideEdition(id)] as const));if(!stale){setInstalled(ids);setLocalEditions(Object.fromEntries(editions));setAvailable(true);}}).catch(()=>{if(!stale)setNotice("Stockage des guides indisponible sur cet appareil.");});return()=>{stale=true;};},[]);
 React.useEffect(()=>{
  let stale=false,url="";const controller=new AbortController();setImage("");setZoom(false);setPageError("");setPrivateFallback(false);
  if(guide&&ready){
   const load=async()=>{
    if(bundledBody){
     const response=await fetch(bodyGuideAsset(bodyLang,page),{signal:controller.signal});
     if(!response.ok)throw new Error("Guide unavailable");
     return response.blob();
    }
    if(onlineGuide){
     if(remoteInstalled){const local=await getGuidePage(guide.id,page,true).catch(()=>undefined);if(local)return local;}
     try{return await fetchRemotePage(onlineGuide,page,controller.signal);}
     catch(error){if(!privateInstalled)throw error;const local=await getGuidePage(guide.id,page);if(local){if(!stale)setPrivateFallback(true);return local;}throw error;}
    }
    return getGuidePage(guide.id,page,remoteInstalled);
   };
   load().then(blob=>{
    if(stale)return;if(!blob){setPageError("Page absente. Réessaie ou télécharge le guide.");return;}
    url=URL.createObjectURL(blob);setImage(url);
   }).catch(()=>{if(!stale)setPageError("Impossible de lire la page. Vérifie la connexion puis réessaie.");});
  }
  return()=>{stale=true;controller.abort();if(url)URL.revokeObjectURL(url);};
 },[guide?.id,ready,page,onlineGuide?.version,remoteInstalled,privateInstalled,approvedLocal,pageRetry,bundledBody,bodyLang]);
 React.useEffect(()=>{
  let stale=false;setPdf(null);
  // Do not fetch a large PDF just to open a page.
  if(guide&&!bundledBody&&(remoteInstalled||(!onlineGuide&&privateInstalled)))getGuidePdf(guide.id,remoteInstalled).then(blob=>{if(!stale)setPdf(blob||null);}).catch(()=>{});
  return()=>{stale=true;};
 },[guide?.id,remoteInstalled,privateInstalled,onlineGuide?.version,approvedLocal,pageRetry,bundledBody,bodyLang]);
 function choose(id:string){setReader("page");const g=PRIVATE_GUIDES.find(row=>row.id===id)!;setPdf(null);setSelected(id);try{localStorage.setItem("mss-private-guide-current",id);}catch{}setPage(Math.min(g.pages,Math.max(1,Math.floor(loadPosition(id)))));setNotice("");}
 function move(p:number){if(!guide)return;const next=Math.max(1,Math.min(guide.pages,Math.floor(p)||1));setPage(next);try{localStorage.setItem("mss-private-guide-page:"+guide.id,String(next));}catch{}}
 async function importPacks(files:FileList|null){
  if(!files?.length||busy)return;setBusy(true);let ok=0;const failures:string[]=[];
  for(const file of Array.from(files)){
   try{setNotice("Import : "+file.name);const ids=await importLocalGuideFile(file);const editions=await Promise.all(ids.map(async id=>[id,await localGuideEdition(id)] as const));setInstalled(prev=>[...new Set([...prev,...ids])]);setLocalEditions(prev=>({...prev,...Object.fromEntries(editions)}));setPageRetry(n=>n+1);ok+=ids.length;}
   catch(e){failures.push(file.name+" : "+(e instanceof Error?e.message:"Stockage insuffisant ou fichier invalide."));}
  }
  setNotice(ok+" guide(s) importé(s). "+failures.join(" • "));setBusy(false);if(input.current)input.current.value="";
 }
 async function installRemote(){
  if(!onlineGuide||busy)return;setBusy(true);setNotice("Téléchargement de "+Math.ceil(onlineGuide.bytes/1024/1024)+" Mo…");
  try{
   const file=await fetchRemotePack(onlineGuide);await importGuidePack(file,{id:onlineGuide.id,version:onlineGuide.version});
   setRemoteVersions(prev=>({...prev,[onlineGuide.id]:onlineGuide.version}));setNotice("Guide disponible hors connexion.");
  }catch(e){setNotice(e instanceof Error?e.message:"Téléchargement impossible.");}finally{setBusy(false);}
 }
 async function download(){
  if(!guide||busy)return;
  setBusy(true);
  try{
   const blob=bundledBody?await fetch(bodyGuideAsset(bodyLang,"guide.pdf")).then(r=>{if(!r.ok)throw new Error("PDF unavailable");return r.blob();}):remoteInstalled?await getGuidePdf(guide.id,true):onlineGuide?await fetchRemotePdf(onlineGuide):await getGuidePdf(guide.id);
   if(!blob)throw new Error("PDF indisponible.");
   const name=bundledBody?"MSS_AWENA_CORPS_DU_JOUEUR_V5_"+bodyLang.toUpperCase()+".pdf":"MSS_guide_"+guide.id+".pdf";const url=URL.createObjectURL(blob);
   const a=document.createElement("a");a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();
   setTimeout(()=>URL.revokeObjectURL(url),60000);setNotice("Téléchargement PDF demandé.");
  }catch(e){setNotice(e instanceof Error?e.message:"Téléchargement impossible.");}finally{setBusy(false);}
 }
 async function share(){
  if(!guide)return;
  let blob=pdf;
  if(bundledBody){try{const r=await fetch(bodyGuideAsset(bodyLang,"guide.pdf"));if(!r.ok)throw new Error();blob=await r.blob();}catch{setNotice("PDF unavailable");return;}}
  if(!blob)return;
  const file=new File([blob],bundledBody?"MSS_AWENA_CORPS_DU_JOUEUR_V5_"+bodyLang.toUpperCase()+".pdf":"MSS_guide_"+guide.id+".pdf",{type:"application/pdf"});
  if(typeof navigator.share!=="function"||(typeof navigator.canShare==="function"&&!navigator.canShare({files:[file]}))){setNotice("Partage non pris en charge : utilise Télécharger le PDF.");return;}
  void navigator.share({files:[file],title:guide.title}).catch(e=>{if(e?.name!=="AbortError")setNotice("Partage indisponible : utilise Télécharger le PDF.");});
 }
 async function forget(){
  if(!guide||!window.confirm("Retirer la copie hors ligne de cet appareil ?"))return;
  setBusy(true);try{
   if(remoteInstalled){await removeGuide(guide.id,true);setRemoteVersions(prev=>({...prev,[guide.id]:undefined}));}
   else{await removeGuide(guide.id);setInstalled(prev=>prev.filter(id=>id!==guide.id));setLocalEditions(prev=>({...prev,[guide.id]:undefined}));setPageRetry(n=>n+1);}
   setNotice("Copie locale retirée.");
  }catch{setNotice("Suppression impossible.");}finally{setBusy(false);}
 }
 return <div className="mssPrivateGuides" data-guide-view={guide?"reader":view}>
  <input ref={input} hidden type="file" accept=".zip,application/zip" multiple onChange={e=>void importPacks(e.target.files)}/>
  {notice&&<p role="status" className="mssGuideNotice">{notice}</p>}
  <div className="mssGuideUnifiedHeader"><div className="mssGuideBackRow"><button type="button" onClick={onBack}>‹ ACADEMY</button>{(guide||view!=="library")&&<button type="button" onClick={()=>{setSelected(null);setView("library");setNotice("");}}>‹ GUIDES</button>}</div>{!guide&&view!=="exercises"&&<div className="mssGuideAcademyTitle"><img src="/awena/awena-bot-medallion.webp" alt="Awena"/><h2>ACADÉMIE AWENA</h2></div>}</div>
  {!guide?<>{view!=="exercises"&&<nav className="mssGuideRail mssAcademyProgressIconRail mssAcademyP22ProgressNav" aria-label="Guides">{([["library","GUIDES","home"],["exercises","EXERCICES","games"],["manage","GESTION","settings"]] as const).map(([id,label,icon])=><button key={id} type="button" aria-label={label} title={label} aria-pressed={view===id} onClick={()=>setView(id)}><BottomNavIcon name={icon} size={24}/><span>{label}</span></button>)}</nav>}
  
  {view==="exercises"&&<AcademyMssEdition onAction={onAction}/>}
  {view==="manage"&&<div className="mssGuideTop"><img src="/awena/awena-bot-medallion.webp" alt="Awena"/><div><strong>MES GUIDES</strong><small>{installed.length} locaux · {remote.length}/10 en ligne · {catalogState}</small></div><button disabled={busy||!available} type="button" onClick={()=>input.current?.click()}>IMPORT LOCAL</button><button type="button" disabled={busy||catalogState==="loading"} onClick={()=>setCatalogRefresh(n=>n+1)}>ACTUALISER</button></div>}
  {view==="library"&&<>   <div className="mssGuideList mssAcademyLessonGrid">{PRIVATE_GUIDES.slice(libraryPage*4,libraryPage*4+4).map(g=><button key={g.id} type="button" className="mssAcademyLessonTile" onClick={()=>choose(g.id)}><span className="mssAcademyLessonRail"><span className="mssAcademyLessonIcon"><BottomNavIcon name="home" size={22}/></span></span><span className="mssAcademyLessonInfo"><strong>{g.id==="corps"?bodyLabels.title:g.title}</strong><small>{`${g.pages} pages · `}{g.id==="corps"?"V5 · "+bodyLang.toUpperCase():installed.includes(g.id)&&isApprovedGuideEdition(g.id,localEditions[g.id])?(g.id==="corps"?(localEditions[g.id]==="mss-awena-corps-v5"?"Édition V5 locale":"Édition V4 locale"):"Validé · hors ligne"):remoteVersions[g.id]?"Hors connexion":remote.some(r=>r.id===g.id)?remote.some(r=>r.id===g.id&&remoteVersions[g.id]===r.version)?"En ligne + hors connexion":"En ligne":installed.includes(g.id)?"Copie locale":"À paraître"}</small></span><span className="mssAcademyLessonArrow">›</span></button>)}</div><div className="mssGuideToolbar"><button disabled={libraryPage===0} onClick={()=>setLibraryPage(v=>v-1)}>‹</button><small>{libraryPage+1} / {Math.ceil(PRIVATE_GUIDES.length/4)}</small><button disabled={(libraryPage+1)*4>=PRIVATE_GUIDES.length} onClick={()=>setLibraryPage(v=>v+1)}>›</button></div></>}</>:<>
   <div className="mssGuideToolbar"><strong>{bundledBody?bodyLabels.title:guide.title}</strong>{ready&&<button type="button" disabled={busy} onClick={()=>void download()}>PDF ↓</button>}{guide.id==="exercices"&&<button type="button" onClick={()=>{setSelected(null);setView("exercises");}}>150 FICHES MSS</button>}</div>
   {!ready?<div className="mssGuideActions"><p>PDF non disponible sur cet appareil. Importe ton archive personnelle MSS (ZIP) ou actualise le catalogue distant.</p><button type="button" disabled={busy||!available} onClick={()=>input.current?.click()}>IMPORTER MON GUIDE</button><button type="button" onClick={()=>setCatalogRefresh(n=>n+1)}>ACTUALISER</button></div>:<>
    <nav className="mssGuideRail mssAcademyProgressIconRail mssAcademyP22ProgressNav" aria-label="Lecture">{([["page","LECTURE","home"],["practice","PRATIQUE","games"],["manage","OPTIONS","settings"]] as const).map(([id,label,icon])=><button key={id} aria-label={label} title={label} aria-pressed={reader===id} onClick={()=>setReader(id)}><BottomNavIcon name={icon} size={24}/><span>{label}</span></button>)}</nav>
    {reader==="manage"&&onlineGuide&&<div className="mssGuideToolbar"><small>{remoteInstalled?"Disponible hors connexion":"Lecture en ligne · "+Math.ceil(onlineGuide.bytes/1024/1024)+" Mo pour la copie complète"}</small><button type="button" disabled={busy||!available||remoteInstalled} onClick={()=>void installRemote()}>{remoteInstalled?"HORS LIGNE ✓":"GARDER HORS LIGNE"}</button></div>}
    {reader==="page"&&<><div className="mssGuideToolbar"><button type="button" disabled={page<=1} onClick={()=>move(page-1)}>‹</button><label>Page <input type="number" min={1} max={guide.pages} value={page} onChange={e=>{if(e.target.value)move(Number(e.target.value));}}/> / {guide.pages}</label><button type="button" disabled={page>=guide.pages} onClick={()=>move(page+1)}>›</button></div>
    <select aria-label="Aller à un chapitre" value={[...guide.sections].reverse().find(s=>s.page<=page)?.page||1} onChange={e=>move(Number(e.target.value))}>{guide.sections.map((s,i)=><option key={s.page} value={s.page}>{bundledBody?bodyLabels.sections[i]:s.label} · p. {s.page}</option>)}</select>
    {guide.id==="exercices"&&<select aria-label="Aller à un exercice" value={exerciseNumber(page)||0} onChange={e=>{const n=Number(e.target.value);if(n>0){for(let p=1;p<=guide.pages;p++)if(exerciseNumber(p)===n){move(p);break;}}}}><option value={0}>Aller à un exercice (1–150)</option>{Array.from({length:150},(_,i)=><option key={i+1} value={i+1}>Exercice {i+1}</option>)}</select>}
    {image?(guide.id==="corps"&&page===12&&localBody?<AcademyBodyChecklistPage image={image} participantId={participantId}/>:<button className={"mssGuidePage"+(zoom?" zoom":"")} type="button" onClick={()=>setZoom(v=>!v)} aria-label={zoom?"Réduire la page":"Agrandir la page"}><img src={image} alt={guide.title+" — page "+page}/></button>):pageError?<div role="status"><p>{pageError}</p><button type="button" onClick={()=>setPageRetry(n=>n+1)}>RÉESSAYER</button></div>:<p>Chargement de la page…</p>}
    {guide.id==="corps"&&page===12&&!localBody&&<AcademyBodyChecklist participantId={participantId}/>}
    {privateFallback&&<p role="status" className="mssGuideNotice">Connexion indisponible : affichage de ta copie locale personnelle, pas de l’édition publiée.</p>}
    {guide.id==="exercices"&&page===8&&<p className="mssGuideNotice">Précision Awena : lors de ton lancer réel, oriente-toi vers la cible; le dessin de profil de cette page ne représente pas correctement sa direction.</p>}
    </>}
    {reader==="practice"&&!actions.length&&<p>Aucun exercice associé à cette page.</p>}
    {reader==="practice"&&!!actions.length&&<section className="mssGuideActions"><strong>AWENA · METTRE EN PRATIQUE</strong>{illustration&&<img src={androidOptionalMedia("/awena/academy/"+illustration)} alt="Illustration complémentaire d’Awena" loading="lazy"/>}<p>Outils MSS associés à cette page. Les règles et objectifs des exercices MSS peuvent différer du guide.</p>{actions.filter(a=>actionLabel(a)).map((a,i)=><button type="button" key={i} onClick={()=>onAction(a)}>{actionLabel(a)} ›</button>)}</section>}
    {reader==="manage"&&<div className="mssGuideToolbar"><button type="button" disabled={busy} onClick={()=>void download()}>TÉLÉCHARGER</button><button type="button" disabled={!pdf&&!bundledBody||busy} onClick={()=>void share()}>PARTAGER PDF</button>{!bundledBody&&(remoteInstalled||privateInstalled)&&<button type="button" disabled={busy} onClick={()=>void forget()}>RETIRER LA COPIE</button>}</div>}
   </>}
  </>}
 </div>;
}
