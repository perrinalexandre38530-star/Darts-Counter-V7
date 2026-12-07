import React from 'react';
import { supabase } from '../../lib/supabaseClient';
import { PROVIDER_LABELS } from '../../lib/matchConnect/normalize';
import { archiveCandidate, type ArchiveCandidateRow, type ReconcileTarget } from '../../lib/matchConnect/reconcile';
const PAGE=20;
export default function ArchiveMatchPicker({target,disabled,onSelect}:{target:ReconcileTarget;disabled:boolean;onSelect:(raw:string)=>void}){
 const [rows,setRows]=React.useState<ArchiveCandidateRow[]>([]),[page,setPage]=React.useState(0),[more,setMore]=React.useState(false),[busy,setBusy]=React.useState(false),[loaded,setLoaded]=React.useState(false),[notice,setNotice]=React.useState('');
 const alive=React.useRef(true),lock=React.useRef(false),owner=React.useRef('');
 React.useEffect(()=>{alive.current=true;const {data}=supabase.auth.onAuthStateChange((_event,session)=>{if(owner.current&&session?.user.id!==owner.current){owner.current='';setRows([]);setLoaded(false);setMore(false);setNotice('Session modifiée. Actualise la recherche.');}});return()=>{alive.current=false;data.subscription.unsubscribe();};},[]);
 async function load(n:number){if(lock.current||disabled)return;lock.current=true;setBusy(true);setNotice('');setRows([]);setLoaded(false);setMore(false);
 try{const {data,error}=await supabase.auth.getSession();const id=data?.session?.user.id;if(error||!id)throw Error('Connecte-toi à ton compte MSS public pour accéder à ton archive privée.');owner.current=id;
 const r=await supabase.from('mss_match_connect_archive').select('provider,external_match_id,external_user_id,imported_at,payload').eq('owner_id',id).order('imported_at',{ascending:false}).order('provider').order('external_match_id').range(n*PAGE,n*PAGE+PAGE);
 if(r.error)throw Error('Archive indisponible : vérifie la migration P5 et ta connexion.');if(!alive.current||owner.current!==id)return;
 const list=(r.data||[]) as ArchiveCandidateRow[];setRows(list.slice(0,PAGE));setMore(list.length>PAGE);setPage(n);setLoaded(true);
 }catch(e){if(alive.current)setNotice(e instanceof Error?e.message:'Recherche indisponible.');}finally{lock.current=false;if(alive.current)setBusy(false);}}
 async function select(raw:string){if(disabled||busy)return;const {data,error}=await supabase.auth.getSession();if(!alive.current)return;if(error||!owner.current||data?.session?.user.id!==owner.current){setRows([]);setNotice('Session modifiée. Actualise la recherche.');return;}onSelect(raw);}
 const candidates=rows.flatMap(row=>{const c=archiveCandidate(row,target);return c?[{row,c}]:[];}).sort((a,b)=>Number(b.c.byIds)-Number(a.c.byIds));
 return <div style={{border:'1px solid rgba(239,112,181,.25)',borderRadius:10,padding:8,display:'grid',gap:6}}>
 <strong style={{color:'#ef70b5',fontSize:12}}>RECHERCHER DANS MON ARCHIVE</strong>
 <small>Recherche les deux adversaires et le BO dans les pages de ton archive privée. La date de jeu et les règles de départ/sortie ne sont pas fournies : vérification obligatoire.</small>
 <button type="button" disabled={disabled||busy} onClick={()=>void load(0)}>{busy?'Recherche…':'Chercher les matchs compatibles'}</button>
 {loaded&&<small>Page {page+1} · {candidates.length} résultat(s) compatible(s) sur {rows.length} parcouru(s).</small>}
 {candidates.map(({row,c})=><button type="button" key={JSON.stringify([row.provider,row.external_match_id])} disabled={disabled||busy} onClick={()=>void select(c.raw)} style={{textAlign:'left',whiteSpace:'normal'}}><b>{PROVIDER_LABELS[row.provider]} · {c.draft.scoreA} – {c.draft.scoreB}</b><br/><small>{c.byIds?'Deux identifiants concordants':'Correspondance nom / identifiant à contrôler'} · importé le {new Date(row.imported_at).toLocaleDateString('fr-FR')} · {row.external_match_id}</small></button>)}
 {loaded&&<div style={{display:'flex',gap:6}}><button type="button" disabled={disabled||busy||page===0} onClick={()=>void load(page-1)}>Précédent</button><button type="button" disabled={disabled||busy||!more} onClick={()=>void load(page+1)}>Suivant</button></div>}
 {notice&&<small role="status">{notice}</small>}
 </div>;
}
