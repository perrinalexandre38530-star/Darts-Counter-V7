import React from "react";
import type { DartsDraftMode } from "../lib/dartsMatchDrafts";
import { clearDartsMatchDraft, readDartsMatchDraft, hasUnassignedLegacyDartsMatchDraft, claimLegacyDartsMatchDraft, DARTS_DRAFT_CHANGE_EVENT, DARTS_DRAFT_SYNC_EVENT } from "../lib/dartsMatchDrafts";
import { getDartsDraftSyncState, getDartsDraftConflict, chooseDartsDraftConflict } from "../lib/dartsDraftAccountSync";
import { History } from "../lib/history";
import { dartsDraftIdentity } from "../lib/dartsMatchDrafts";
import { getStorageUser } from "../lib/storage";

const TITLES: Record<DartsDraftMode, string> = {
  five_lives: "LES 5 VIES", chase: "CHASE", halve_it: "HALVE-IT", split_score: "SPLIT SCORE",
};

/** Reprise explicite : une nouvelle partie ne doit jamais écraser silencieusement un brouillon. */
export default function DartsResumeDraftCard({ mode, onResume, accent = "#f5c56b" }: {
  mode: DartsDraftMode;
  onResume: (config: Record<string, any>) => void;
  accent?: string;
}) {
  const scope = getStorageUser();
  const [draft, setDraft] = React.useState(() => readDartsMatchDraft(mode, scope));
  const [legacy, setLegacy] = React.useState(() => hasUnassignedLegacyDartsMatchDraft(mode, scope));
  const [syncState,setSyncState]=React.useState(()=>getDartsDraftSyncState(scope,mode));
  React.useEffect(() => {
    const refresh=()=>{setDraft(readDartsMatchDraft(mode,scope));setLegacy(hasUnassignedLegacyDartsMatchDraft(mode,scope));setSyncState(getDartsDraftSyncState(scope,mode));};
    const onEvent=(event:Event)=>{const d=(event as CustomEvent)?.detail;if(d?.scope===scope&&d?.mode===mode)refresh();};
    refresh();window.addEventListener(DARTS_DRAFT_CHANGE_EVENT,onEvent);window.addEventListener(DARTS_DRAFT_SYNC_EVENT,onEvent);
    window.addEventListener("storage",refresh);
    return ()=>{window.removeEventListener(DARTS_DRAFT_CHANGE_EVENT,onEvent);window.removeEventListener(DARTS_DRAFT_SYNC_EVENT,onEvent);window.removeEventListener("storage",refresh);};
  }, [mode, scope]);
  const conflict=scope?getDartsDraftConflict(scope,mode):null;
  const describe=(v:{time:number;deleted:boolean}|null|undefined)=>v?`${v.deleted?"Suppression":"Partie"} · ${new Date(v.time).toLocaleString()}`:"Aucune version disponible";
  if(syncState==="conflict" && scope) return <section role="status" style={{margin:"10px 8px",padding:12,borderRadius:14,border:"1px solid #e7a14a",background:"rgba(12,20,30,.96)",display:"grid",gap:9}}>
    <strong style={{color:"#e7a14a",fontSize:12}}>PARTIE {TITLES[mode]} · CONFLIT DE SYNCHRONISATION</strong>
    <span style={{color:"#d1d5db",fontSize:11}}>Deux versions différentes sont conservées. Choisis celle à garder avant de reprendre. Une suppression peut également être en conflit.</span>
    <span style={{fontSize:11}}>Cet appareil : {describe(conflict?.local)}<br/>Compte : {describe(conflict?.remote)}</span>
    <button type="button" disabled={!conflict?.local} onClick={()=>{if(window.confirm("Conserver la version de cet appareil et remplacer la version du compte ?"))chooseDartsDraftConflict(scope,mode,"local");}}>GARDER CET APPAREIL</button>
    <button type="button" disabled={!conflict?.remote} onClick={()=>{if(window.confirm("Récupérer la version du compte et remplacer la version de cet appareil ?"))chooseDartsDraftConflict(scope,mode,"remote");}}>GARDER LE COMPTE</button>
  </section>;
  if (!draft && !legacy) return null;
  if (!draft && legacy) return <section role="status" style={{ margin: "10px 8px", padding: 12, borderRadius: 14, border: `1px solid ${accent}88`, background: "rgba(12,20,30,.96)", display: "grid", gap: 9 }}>
    <strong style={{ color: accent, fontSize: 12 }}>ANCIENNE PARTIE {TITLES[mode]} DÉTECTÉE</strong>
    <span style={{ color: "#d1d5db", fontSize: 11 }}>Ce brouillon date d'avant la séparation des comptes. Il n'a pas de propriétaire enregistré. Récupère-le uniquement s'il t'appartient.</span>
    <button type="button" onClick={() => {
      if (!window.confirm("Ce brouillon n'est pas attribué à un compte. Confirmer qu'il t'appartient et le transférer à ce compte ?")) return;
      if (claimLegacyDartsMatchDraft(mode, scope)) { setDraft(readDartsMatchDraft(mode, scope)); setLegacy(false); }
      else window.alert("Impossible de récupérer le brouillon. L'original est conservé.");
    }} style={{ borderRadius: 12, padding: "10px 12px", border: `1px solid ${accent}`, color: "#090d14", background: accent, fontWeight: 900 }}>RÉCUPÉRER L'ANCIENNE PARTIE</button>
  </section>;
  if(!draft)return null;
  const date = new Date(draft.savedAt).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" });
  return <section style={{ margin: "10px 8px", padding: 12, borderRadius: 14, border: `1px solid ${accent}88`, background: "rgba(12,20,30,.96)", display: "grid", gap: 9 }}>
    <div style={{ color: accent, fontWeight: 950, fontSize: 12 }}>PARTIE {TITLES[mode]} À REPRENDRE</div>
    <div style={{ color: "#d1d5db", fontSize: 11 }}>Sauvegardée le {date}. {syncState==="synced"?"Synchronisée avec le compte.":syncState==="pending"?"Synchronisation en attente.":"Conservée sur cet appareil."} Reprends au même joueur, avec les scores et les fléchettes déjà saisis.</div>
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
      <button type="button" onClick={async () => {const latest=readDartsMatchDraft(mode,scope);if(!latest)return;const id=dartsDraftIdentity(latest);if(id){try{const saved=await History.getCanonicalV4(id);if(getStorageUser()!==scope||readDartsMatchDraft(mode,scope)?.savedAt!==latest.savedAt)return;if(saved?.status==="finished"){clearDartsMatchDraft(mode,scope);window.alert("Cette partie est déjà terminée dans ton historique.");return;}}catch{window.alert("Impossible de vérifier l’historique. Réessaie avant de reprendre.");return;}}if(getStorageUser()===scope)onResume(latest.config);}} style={{ flex: "1 1 150px", borderRadius: 12, padding: "10px 12px", border: `1px solid ${accent}`, color: "#090d14", background: accent, fontWeight: 1000, cursor: "pointer" }}>▶ REPRENDRE</button>
      <button type="button" onClick={() => { if (window.confirm(`Supprimer la partie ${TITLES[mode]} non terminée ?`)) { clearDartsMatchDraft(mode, scope); setDraft(readDartsMatchDraft(mode,scope)); } }} style={{ padding: "10px 12px", borderRadius: 12, border: "1px solid rgba(255,255,255,.20)", color: "#f4c4c8", background: "rgba(255,255,255,.05)", cursor: "pointer" }}>Abandonner</button>
    </div>
  </section>;
}
