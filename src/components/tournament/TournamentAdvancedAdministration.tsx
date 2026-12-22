import React from 'react';
import {previewAdminChanges} from '../../lib/tournaments/adminChangePreview';
import type { Tournament, TournamentMatch } from '../../lib/tournaments/types';
import {
  defaultQualifiedSeedCodes, effectiveMatchRules, roundRuleFor, withRoundVictoryRules, withPlacementVictoryRules, withBracketMatchRules,
  swapQualifiedSeedCodes, swapOpeningParticipants, swapBracketFeeders, eligibleConsolationPlayers,
  canReseedConsolation, assertExemptionEditSafe, type BracketPhase, type RoundVictoryRules,
} from '../../lib/tournaments/adminStructure';
import { reseedConsolation, recalculateUnplayedBracket } from '../../lib/tournaments/engine';
import { compactConsolation } from "../../lib/tournaments/compactConsolation";
import { canSupplyLoser, createManualPlacementMatch, removeManualPlacementMatch, defaultThirdPlaceSources, type PlacementOrigin } from '../../lib/tournaments/manualPlacement';
import '../../styles/tournament-admin-advanced.css';

type Props = {
  tournament: Tournament;
  matches: TournamentMatch[];
  groupStandings: Array<Array<{id:string}>>;
  canChangeRules: boolean;
  canChangeDraw: boolean;
  canEditResults?: boolean;
  onEditMatch?: (match:TournamentMatch)=>void;
  onSave: (tour:Tournament, matches:TournamentMatch[]) => Promise<void>;
  onNotice: (message:string)=>void;
};

const phaseName = (phase: BracketPhase) => phase === 'ko' ? 'Phase finale' : 'Consolante';
const manualMatch = (m:TournamentMatch) => ['playing','running'].includes(String(m.status)) || (String(m.status)==='done' &&
  ![m.aPlayerId,m.bPlayerId,m.winnerId].some(v=>String(v)==='__BYE__') && Boolean(m.winnerId));
function isSeedReady(groups:Array<Array<{id:string}>>, tour:Tournament){
  return tour.viewKind==='groups_ko' && groups.length>0 && groups.every(row=>Array.isArray(row));
}
function phaseMatches(matches:TournamentMatch[],phase:BracketPhase){return matches.filter(m=>String(m.phase)===phase);}
function buttonLabel(row:TournamentMatch, position:number){return `M${position+1}`;}

export default function TournamentAdvancedAdministration({tournament,matches,groupStandings,canChangeRules,canChangeDraw,canEditResults,onEditMatch,onSave,onNotice}:Props) {
  const [tool,setTool]=React.useState<'draw'|'admission'|'placement'|'journal'>('draw');
  const [phase,setPhase] = React.useState<BracketPhase>('ko');
  const [round,setRound] = React.useState(0);
  const [busy,setBusy] = React.useState(false);
  const journal: Array<{label:string;at:number;changed:number;added:number;removed:number}> = Array.isArray(tournament.meta?.adminJournal) ? tournament.meta.adminJournal : [];
  React.useEffect(()=>{setReview(null);},[tournament.id]);
  const [review,setReview]=React.useState<{label:string; base:TournamentMatch[]; baseTour:Tournament; tournament:Tournament;matches:TournamentMatch[]}|null>(null);
  const diff=review?previewAdminChanges(review.base,review.matches):null;
  const reviewRef=React.useRef<HTMLDivElement>(null);
  React.useEffect(()=>{if(review)reviewRef.current?.focus();},[review]);
  const [draft,setDraft] = React.useState<RoundVictoryRules|null>(null);
  const [entryMode,setEntryMode] = React.useState<string>('all');
  const [bottomCount,setBottomCount] = React.useState(1);
  const [ranks,setRanks] = React.useState<number[]>([]);
  const [extra,setExtra] = React.useState<string[]>([]);
  const [excluded,setExcluded] = React.useState<string[]>([]);
  const [draw,setDraw] = React.useState('by_group');
  const [consolationFormat,setConsolationFormat]=React.useState<'single_elim'|'round_robin'>('single_elim');
  const [consolationRounds,setConsolationRounds]=React.useState<1|2>(1);
  const [placementFormat,setPlacementFormat] = React.useState<{bestOf:number;unit:'legs'|'sets'}>({bestOf:3,unit:'legs'});
  const [placementRank,setPlacementRank] = React.useState(3);
  const [placementMode,setPlacementMode] = React.useState<'loser'|'player'>('loser');
  const [placementA,setPlacementA] = React.useState('');
  const [placementB,setPlacementB] = React.useState('');

  React.useEffect(()=>{if(phase==='ko'&&tournament.meta?.replacedClassificationPhases?.ko&&tournament.repechage?.enabled)setPhase('repechage');},[phase,tournament.meta?.replacedClassificationPhases?.ko,tournament.repechage?.enabled]);
  const relevant=React.useMemo(()=>phaseMatches(matches,phase),[matches,phase]);
  const roundNumbers:number[]=React.useMemo(()=>Array.from(new Set<number>(relevant.map(m=>Number(m.roundIndex||0)))).sort((a:number,b:number)=>a-b),[relevant]);
  const roundMatches=React.useMemo(()=>relevant.filter(m=>Number(m.roundIndex)===round).sort((a,b)=>Number(a.orderIndex||0)-Number(b.orderIndex||0)),[relevant,round]);
  const priorMatches=React.useMemo(()=>relevant.filter(m=>Number(m.roundIndex)===round-1).sort((a,b)=>Number(a.orderIndex||0)-Number(b.orderIndex||0)),[relevant,round]);
  const winnersPlayed=roundMatches.some(manualMatch);
  const rule=effectiveMatchRules(tournament,{phase,roundIndex:round});
  React.useEffect(()=>{setDraft(null);},[phase,round,tournament.id]);
  React.useEffect(()=>{if(!roundNumbers.includes(round))setRound(roundNumbers[0]??0);},[phase,roundNumbers.join(',')]);
  React.useEffect(()=>{
    const rep:any=tournament.repechage||{};
    setEntryMode(String(rep.entryMode||'all'));
    setBottomCount(Math.max(1,Number(rep.bottomPerGroup||1)));
    setRanks(Array.isArray(rep.rankSelection)?rep.rankSelection.map(Number):[]);
    setExtra(Array.isArray(rep.extraPlayerIds)?rep.extraPlayerIds:[]);
    setExcluded(Array.isArray(rep.excludedPlayerIds)?rep.excludedPlayerIds:[]);
    setDraw(String(rep.draw||'by_group'));
    setConsolationFormat(rep.format==='round_robin'?'round_robin':'single_elim');
    setConsolationRounds(rep.rounds===2?2:1);
  },[tournament.repechage]);
  const apply = async (label:string, task:()=>{tournament:Tournament,matches:TournamentMatch[]})=>{
    if(busy||review)return;
    try{const data=task();setReview({label,base:matches,baseTour:tournament,...data});}
    catch(e:any){onNotice(`Modification refusée : ${String(e?.message||e)}`);}
  };
  const confirmReview=async()=>{
    if(!review||busy)return;
    if(review.base!==matches||review.baseTour!==tournament){setReview(null);onNotice('Le tournoi a changé. Prépare de nouveau la modification.');return;}
    setBusy(true);
    try{const summary=previewAdminChanges(review.base,review.matches);
      const entry={label:review.label,at:Date.now(),changed:summary.changed.length,added:summary.added.length,removed:summary.removed.length};
      await onSave({...review.tournament,meta:{...review.tournament.meta,adminJournal:[entry,...journal].slice(0,100)}},review.matches);
      onNotice(review.label+' enregistré.');setReview(null);}
    catch(e:any){onNotice(`Modification refusée : ${String(e?.message||e)}`);setReview(null);}
    finally{setBusy(false);}
  };
  const phasePlaying=relevant.some(manualMatch);
  const entryGroups=groupStandings.filter(Boolean);
  const groupsDone=matches.some(m=>m.phase==='groups') && matches.filter(m=>m.phase==='groups').every(m=>m.status==='done');
  const qualified=Math.max(1,Number(tournament.stages?.[0]?.qualifiersPerGroup||1));
  const selection=eligibleConsolationPlayers(entryGroups,qualified,{entryMode,bottomPerGroup:bottomCount,rankSelection:ranks,extraPlayerIds:extra,excludedPlayerIds:excluded});
  const nameOf=(id:string)=>id==='__TBD__'?'À déterminer':id==='__BYE__'?'Exempt':tournament.players.find(p=>String(p.id)===id)?.name||id;
  const memberCount=entryGroups.reduce((max,g)=>Math.max(max,g.length),0);
  const mainKoMatches=React.useMemo(()=>matches.filter(m=>m.phase===phase).slice()
    .sort((a,b)=>a.roundIndex-b.roundIndex||a.orderIndex-b.orderIndex),[matches,phase]);
  const defaultThird=React.useMemo(()=>defaultThirdPlaceSources(matches,phase),[matches,phase]);
  const existingPlacements=React.useMemo(()=>matches.filter(m=>m.phase==='placement' && (m.placementPhase||'ko')===phase)
    .sort((a,b)=>Number(a.placementRank||0)-Number(b.placementRank||0)||a.orderIndex-b.orderIndex),[matches,phase]);
  const originItems=placementMode==='loser'
    ? mainKoMatches.filter(canSupplyLoser).map((m,i)=>({id:String(m.id),label:`Perdant · Tour ${Number(m.roundIndex)+1} / M${i+1} · ${nameOf(String(m.aPlayerId))} - ${nameOf(String(m.bPlayerId))}`}))
    : (tournament.players||[]).filter(p=>phase==='ko' || mainKoMatches.some(m=>[m.aPlayerId,m.bPlayerId].includes(p.id))).map(p=>({id:String(p.id),label:String(p.name||p.id)}));
  const selectedPlacementA=placementA&&originItems.some(x=>x.id===placementA)?placementA:
    (placementMode==='loser'&&defaultThird.length===2?String(defaultThird[0].id):placementMode==='loser'&&placementRank===3?'':originItems[0]?.id||'');
  const selectedPlacementB=placementB&&originItems.some(x=>x.id===placementB)?placementB:
    (placementMode==='loser'&&defaultThird.length===2?String(defaultThird[1].id):placementMode==='loser'&&placementRank===3?'':originItems.find(x=>x.id!==selectedPlacementA)?.id||'');


  const getOpeningSeeds=()=>{
    const groupCount=Math.max(1,Number(tournament.stages?.[0]?.groups||1));
    const original=defaultQualifiedSeedCodes(groupCount,qualified);
    const saved=(tournament.meta as any)?.openingDraw?.ko;
    return Array.isArray(saved) && saved.length===original.length ? saved as string[] : original;
  };
  const matchSourceLabel=(row:TournamentMatch)=>{
    const p=tournament.players.find(p=>p.id===row.aPlayerId);
    const q=tournament.players.find(p=>p.id===row.bPlayerId);
    return `${p?.name||'À déterminer'} / ${q?.name||'À déterminer'}`;
  };
  const renderSide = (match:TournamentMatch, side:'a'|'b', index:number) => {
    const key=side==='a'?'aPlayerId':'bPlayerId';
    const currentPlayer=String(match[key]||'__TBD__');
    if(round===0 && phase==='ko' && tournament.viewKind==='groups_ko'){
      const codes=getOpeningSeeds();
      const current=codes[index*2+(side==='b'?1:0)]||'BYE';
      return <select value={current} disabled={!canChangeDraw||busy||phasePlaying} aria-label={`Place ${side.toUpperCase()} rencontre ${index+1}`}
        onChange={event=>void apply('Tirage de phase finale',()=>{if(current==='BYE'||event.target.value==='BYE')assertExemptionEditSafe(tournament,matches,'ko');const swapped=swapQualifiedSeedCodes(tournament,matches,String(match.id),side,event.target.value);if(event.target.value==='BYE'){const nextCodes=swapped.tournament.meta?.openingDraw?.ko||[];if(nextCodes.some((code,i)=>i%2===0&&code==='BYE'&&nextCodes[i+1]==='BYE'))throw new Error('Deux exempts ne peuvent pas former une rencontre.');}return {...swapped,matches:recalculateUnplayedBracket(swapped.tournament,swapped.matches,'ko')};})}>
        {codes.map((code:string,i:number)=><option key={`${code}-${i}`} value={code}>{code==='BYE'?'Exempt':`${code} · ${groupStandings[code.charCodeAt(0)-65]?.[Number(code.slice(1))-1]?.id ? nameOf(groupStandings[code.charCodeAt(0)-65][Number(code.slice(1))-1].id) : 'à qualifier'}`}</option>)}
      </select>;
    }
    if(round===0){
      const rows=relevant.filter(row=>Number(row.roundIndex)===0);
      const ids:string[]=Array.from(new Set<string>(rows.flatMap(row=>[String(row.aPlayerId||''),String(row.bPlayerId||'')]))).filter(id=>id && id!=='__TBD__');
      return <select value={currentPlayer} disabled={!canChangeDraw||busy||phasePlaying||tournament.repechage?.format==='round_robin' && phase==='repechage'} aria-label={`Joueur ${side.toUpperCase()} rencontre ${index+1}`}
        onChange={event=>void apply('Tirage du premier tour',()=>{if(currentPlayer==='__BYE__'||event.target.value==='__BYE__')assertExemptionEditSafe(tournament,matches,phase);return {tournament,matches:recalculateUnplayedBracket(tournament,swapOpeningParticipants(matches,phase,String(match.id),side,event.target.value),phase)};})}>
        {currentPlayer==='__TBD__'?<option value="__TBD__">À déterminer</option>:null}
        {ids.map(id=><option key={id} value={id}>{id==='__BYE__'?'Exempt':nameOf(id)}</option>)}
      </select>;
    }
    const sourceId=String((match as any)[side==='a'?'aFromMatchId':'bFromMatchId']||'');
    return <select value={sourceId} disabled={!canChangeDraw||busy||manualMatch(match)||tournament.repechage?.format==='round_robin' && phase==='repechage'} aria-label={`Provenance du joueur ${side.toUpperCase()} rencontre ${index+1}`}
      onChange={event=>void apply('Croisement des tours',()=>({tournament,matches:swapBracketFeeders(matches,phase,round,String(match.id),side,event.target.value)}))}>
      {!priorMatches.some(m=>String(m.id)===sourceId)?<option value={sourceId}>Source automatique</option>:null}
      {priorMatches.map((m,i)=><option key={m.id} value={m.id}>Vainqueur M{i+1} ({matchSourceLabel(m)})</option>)}
    </select>;
  };
  const field=<K extends keyof RoundVictoryRules>(key:K,value:RoundVictoryRules[K])=>setDraft(p=>({...rule,...(p||{}),[key]:value}));
  const values=draft||rule;

  return <section className="mss-admin-advanced" aria-label="Configuration avancée du tournoi">
    {review&&diff&&<div ref={reviewRef} tabIndex={-1} className="mss-admin-p49-review" role="region" aria-label="Prévisualisation de modification">
      <h3>Vérifier avant enregistrement</h3><strong>{review.label}</strong>
      <div className="mss-admin-p49-summary"><div><small>INCHANGÉS</small><strong>{diff.unchanged}</strong></div><div><small>MODIFIÉS</small><strong>{diff.changed.length}</strong></div><div><small>AJOUTÉS</small><strong>{diff.added.length}</strong></div><div><small>RETIRÉS</small><strong>{diff.removed.length}</strong></div></div>
      {!diff.changed.length&&!diff.added.length&&!diff.removed.length&&<p>Modification des paramètres du tournoi, sans changement des rencontres.</p>}
      <div className="mss-admin-p49-review-list">{([['Modifié',diff.changed],['Ajouté',diff.added],['Retiré',diff.removed]] as const).flatMap(([label,rows])=>rows.map(m=><div key={`${label}-${m.id}`}><small>{label} · Tour {m.roundIndex+1}</small><span>{nameOf(m.aPlayerId)} — {nameOf(m.bPlayerId)}</span>{label==='Modifié'&&(()=>{const old=review.base.find(x=>x.id===m.id);return old?<small>Avant : {nameOf(old.aPlayerId)} — {nameOf(old.bPlayerId)} · Tour {old.roundIndex+1}</small>:null;})()}</div>))}</div>
      <div className="mss-admin-p49-review-actions"><button type="button" disabled={busy} onClick={()=>setReview(null)}>ANNULER</button><button type="button" disabled={busy} className="mss-admin-advanced-save" onClick={()=>void confirmReview()}>CONFIRMER ET ENREGISTRER</button></div>
    </div>}
    <fieldset className="mss-admin-p49-edit-fields" disabled={!!review||busy}>
    <div className="mss-admin-advanced-heading"><strong>CONFIGURATION AVANCÉE DES PHASES</strong><span>Règles par tour · tirages manuels · admissions en consolante</span></div>
    <div className="mss-admin-phase-switch" aria-label="Outils du tableau">{([['draw','Tours & rencontres'],['admission','Admissions & réparation'],['placement','Matchs de classement'],['journal','Journal des opérations']] as const).map(([key,label])=><button type="button" key={key} className={tool===key?'active':''} onClick={()=>{setTool(key);if(key==='admission')setPhase('repechage');}} disabled={key==='admission'&&!tournament.repechage?.enabled}>{label}</button>)}</div>
    <div className="mss-admin-phase-switch" role="group" aria-label="Choix de la phase">
      {tool!=='admission'&&!tournament.meta?.replacedClassificationPhases?.ko&&<button type="button" className={phase==='ko'?'active':''} onClick={()=>{setPhase('ko');setRound(0);setPlacementA('');setPlacementB('');}}>PHASE FINALE</button>}
      {tournament.repechage?.enabled?<button type="button" className={phase==='repechage'?'active':''} onClick={()=>{setPhase('repechage');setRound(0);setPlacementA('');setPlacementB('');}}>CONSOLANTE</button>:null}
    </div>
    {tool==='admission'&&tournament.repechage?.enabled&&phase==='repechage'?<section className="mss-admin-advanced-panel">
      <h3>Qui participe à la consolante ?</h3>
      <p>Admet les non-qualifiés des poules. Une poule à 5 joueurs peut envoyer son 5e en consolante, même si les autres poules n'en comptent que 4.</p>
      <div className="mss-admin-advanced-field"><label>Critère d'admission</label><select value={entryMode} onChange={e=>setEntryMode(e.target.value)}>
        <option value="all">Tous les non-qualifiés (recommandé)</option><option value="last_per_group">Les derniers de chaque poule</option><option value="ranks">Rangs spécifiques (3e, 4e, 5e…)</option>
      </select></div>
      {entryMode==='last_per_group'?<div className="mss-admin-advanced-field"><label>Nombre de derniers de chaque poule</label><input min={1} max={Math.max(1,memberCount-qualified)} type="number" value={bottomCount} onChange={e=>setBottomCount(Math.max(1,Number(e.target.value)||1))}/></div>:null}
      {entryMode==='ranks'?<div className="mss-admin-rank-choices">{Array.from({length:Math.max(0,memberCount-qualified)},(_,i)=>i+qualified+1).map(rank=><label key={rank}><input type="checkbox" checked={ranks.includes(rank)} onChange={e=>setRanks(prev=>e.target.checked?[...prev,rank]:prev.filter(n=>n!==rank))}/>{rank}e de poule</label>)}</div>:null}
      {entryGroups.length && groupsDone ? <div className="mss-admin-consolation-eligible"><b>Participants calculés ({selection.length})</b>{entryGroups.map((group,index)=><div key={index}><strong>Poule {String.fromCharCode(65+index)}</strong><div>{group.map((row,i)=>i<qualified?null:<label key={row.id}><input type="checkbox" checked={selection.includes(row.id)} onChange={e=>{
        const selected=e.target.checked;
        setExtra(old=>selected?[...new Set([...old,row.id])]:old.filter(id=>id!==row.id));
        setExcluded(old=>selected?old.filter(id=>id!==row.id):[...new Set([...old,row.id])]);
      }}/>{i+1}e · {nameOf(row.id)}</label>)}</div></div>)}</div>
        :<p>Le classement réel de chaque poule s'affichera ici après la dernière rencontre. Tu peux déjà définir les rangs admissibles.</p>}
      <div className="mss-admin-advanced-field"><label>Répartition des rencontres</label><select value={draw} onChange={e=>setDraw(e.target.value)}>
        <option value="by_group">Croisement entre poules</option><option value="by_rank">Par classement (fort contre faible)</option><option value="same_group">Même poule en priorité</option><option value="random">Aléatoire</option>
      </select></div>
      <div className="mss-admin-advanced-field"><label>Format de consolante</label><select value={consolationFormat} disabled={!canChangeRules||busy||!canReseedConsolation(matches)||tournament.repechage?.reentryFromMain==='first_round'} onChange={e=>setConsolationFormat(e.target.value as 'single_elim'|'round_robin')}><option value="single_elim">Élimination directe</option><option value="round_robin">Ligue de classement</option></select></div>
      {consolationFormat==='round_robin'?<div className="mss-admin-advanced-field"><label>Confrontations</label><select value={consolationRounds} disabled={!canChangeRules||busy||!canReseedConsolation(matches)} onChange={e=>setConsolationRounds(e.target.value==='2'?2:1)}><option value={1}>Aller simple</option><option value={2}>Aller / retour</option></select></div>:null}
      {groupsDone && consolationFormat !== 'round_robin' && tournament.repechage?.reentryFromMain !== 'first_round' ? <p><strong>Tableau recalculé : {selection.length} joueurs · {selection.length<2?'aucun match':selection.length<=2?'finale':selection.length<=4?'demi-finales':selection.length<=8?'quarts de finale':selection.length<=16?'huitièmes de finale':`${2**Math.ceil(Math.log2(selection.length))} places`}</strong>. Les anciennes rencontres non jouées seront remplacées.</p>:null}
      <button type="button" className="mss-admin-advanced-save" disabled={!canChangeRules||busy||!canReseedConsolation(matches)} onClick={()=>void apply('Participants et tirage de consolante',()=>{
        const updated={...tournament,repechage:{...(tournament.repechage||{}),entryMode:entryMode as any,bottomPerGroup:bottomCount,rankSelection:ranks,extraPlayerIds:extra,excludedPlayerIds:excluded,draw:draw as any,format:consolationFormat,rounds:consolationRounds},updatedAt:Date.now()};
        return {tournament:updated,matches:groupsDone?reseedConsolation(updated,matches):matches};
      })}>{groupsDone?"ENREGISTRER ET RECONSTRUIRE LE TABLEAU":"ENREGISTRER LA CONSOLANTE"}</button>
      {groupsDone && tournament.repechage?.format!=="round_robin" && tournament.repechage?.reentryFromMain!=="first_round" ? <button type="button" className="mss-admin-advanced-save" disabled={!canChangeDraw||busy} onClick={()=>{if(window.confirm("Supprimer uniquement les passages automatiques sans modifier les scores ?"))void apply("Nettoyage des exempts",()=>compactConsolation(tournament,matches));}}>NETTOYER LES EXEMPTS — CONSERVER LES SCORES</button>:null}
      {!canReseedConsolation(matches)?<div className="mss-admin-advanced-warning">Des matchs de consolante sont déjà joués : l'admission ne peut pas être modifiée sans traiter ces résultats.</div>:null}
    </section>:null}
    {tool==='journal'&&<section className="mss-admin-advanced-panel">
      <h3>Journal des opérations · P51</h3>
      <p>Les 100 dernières modifications confirmées dans cet éditeur, enregistrées avec le tournoi. Ce journal ne permet pas encore de restaurer un résultat.</p>
      {journal.length===0?<p>Aucune modification confirmée.</p>:journal.map((entry,index)=><div className="mss-admin-advanced-fixture" key={`${entry.at}-${index}`}><strong>{entry.label}</strong><small>{new Date(entry.at).toLocaleString()} · {entry.changed} modifié(s) · {entry.added} ajouté(s) · {entry.removed} retiré(s)</small></div>)}
    </section>}
    {tool==='draw'&&<section className="mss-admin-advanced-panel">
      <div className="mss-admin-p51-overview">
        <strong>STRUCTURE DU TABLEAU · P51</strong>
        <div className="mss-admin-p51-rounds">{roundNumbers.map(n=>{const rows=relevant.filter(m=>m.roundIndex===n);const exempt=rows.filter(m=>m.aPlayerId==='__BYE__'||m.bPlayerId==='__BYE__'||(m as any).aSeedLabel==='Exempt'||(m as any).bSeedLabel==='Exempt').length;return <button type="button" key={n} className={round===n?'active':''} onClick={()=>setRound(n)}><b>Tour {n+1}</b><small>{rows.length} rencontre(s)</small><small>{exempt} avec exempt</small></button>;})}</div>
        <p>Pour déplacer un exempt existant, sélectionne « Exempt » à la place d'un joueur au premier tour : les deux places sont échangées. Aucun joueur n'est ajouté ni retiré. La modification est soumise à confirmation et protégée si le tableau a commencé.</p>
      </div>
      <h3>{phaseName(phase)} — tirages et conditions de victoire</h3>
      {!roundNumbers.length?<p>Aucun tour dans cette phase pour ce tournoi.</p>:<>
        <div className="mss-admin-phase-switch mss-admin-round-switch">{roundNumbers.map(value=><button type="button" key={value} className={round===value?'active':''} onClick={()=>setRound(value)}>TOUR {value+1}</button>)}</div>
        <div className="mss-admin-advanced-rules">
          <label>Format<select disabled={!canChangeRules||busy||winnersPlayed} value={values.bestOf} onChange={e=>field('bestOf',Number(e.target.value))}>{[1,3,5,7,9,11,13,15].map(n=><option key={n} value={n}>BO{n}</option>)}</select></label>
          <label>Unité<select disabled={!canChangeRules||busy||winnersPlayed} value={values.unit} onChange={e=>field('unit',e.target.value as 'legs'|'sets')}><option value="legs">Legs</option><option value="sets">Sets</option></select></label>
          <label>Condition de sortie<select disabled={!canChangeRules||busy||winnersPlayed} value={values.finishMode} onChange={e=>field('finishMode',e.target.value as any)}><option value="inherit">Identique au tournoi</option><option value="simple">Simple OUT</option><option value="double">Double OUT</option></select></label>
          <label>Chrono<select disabled={!canChangeRules||busy||winnersPlayed} value={values.timerMode} onChange={e=>field('timerMode',e.target.value as any)}><option value="inherit">Chrono du tournoi</option><option value="off">Sans chrono</option><option value="custom" disabled={values.bestOf!==1&&values.timerUnit==="match"}>Personnalisé (BO1)</option></select></label>
          {values.timerMode==='custom'?<><label>Minutes<input disabled={!canChangeRules||busy||winnersPlayed} type="number" min="1" max="120" value={Math.round(values.timerSeconds/60)} onChange={e=>field('timerSeconds',Math.max(60,Number(e.target.value)*60||60))}/></label>
            <label>Chrono par<select disabled={!canChangeRules||busy||winnersPlayed} value={values.timerUnit} onChange={e=>field('timerUnit',e.target.value as any)}><option value="match">Match complet</option>{values.timerUnit==="leg"&&<option value="leg">Leg (ancien mode)</option>}{values.timerUnit==="set"&&<option value="set">Set (ancien mode)</option>}</select></label></>:null}
        </div>
        <button type="button" className="mss-admin-advanced-save" disabled={!canChangeRules||busy||winnersPlayed||!draft} onClick={()=>void apply(`Règles ${phaseName(phase)} / tour ${round+1}`,()=>({tournament:withRoundVictoryRules(tournament,phase,round,values),matches}))}>APPLIQUER AU TOUR {round+1}</button>
        {winnersPlayed?<div className="mss-admin-advanced-warning">Ce tour contient des matchs joués : les conditions existantes sont protégées. Les autres tours restent configurables.</div>:null}
        <div className="mss-admin-advanced-match-list">
          {phase==='repechage' && tournament.repechage?.format==='round_robin' ? <p>Consolante en championnat : l’ordre des rencontres est généré avec tous les participants retenus. Pour changer les adversaires d’une rencontre précise, utilise le calendrier.</p> : null}
          {roundMatches.map((match,index)=><div className="mss-admin-advanced-fixture" key={String(match.id)}>
            <div className="mss-admin-p49-fixture-title"><strong>Match {index+1} {manualMatch(match)?'· joué':''}</strong>{canEditResults&&onEditMatch&&[match.aPlayerId,match.bPlayerId].every(id=>id&&id!=='__BYE__'&&id!=='__TBD__')&&<button type="button" onClick={()=>onEditMatch(match)}>{match.status==='done'?'Corriger le score':'Saisir le score'}</button>}</div>
            <div className="mss-admin-advanced-fixture-sides">{renderSide(match,'a',index)}<span>VS</span>{renderSide(match,'b',index)}</div>
            <div className="mss-admin-advanced-rules"><label>BO individuel<select disabled={!canChangeRules||busy||match.status!=='pending'} value={effectiveMatchRules(tournament,match).bestOf} onChange={e=>void apply('Format individuel',()=>({tournament:withBracketMatchRules(tournament,match,{bestOf:Number(e.target.value)}),matches}))}>{[1,3,5,7,9,11,13,15].map(n=><option key={n} value={n}>BO{n}</option>)}</select></label><label>Unité<select disabled={!canChangeRules||busy||match.status!=='pending'} value={effectiveMatchRules(tournament,match).unit} onChange={e=>void apply('Unité individuelle',()=>({tournament:withBracketMatchRules(tournament,match,{unit:e.target.value as 'legs'|'sets'}),matches}))}><option value="legs">Legs</option><option value="sets">Sets</option></select></label>{tournament.meta?.bracketMatchVictoryRules?.[match.id]&&<button type="button" disabled={!canChangeRules||busy||match.status!=='pending'} onClick={()=>void apply('Format du tour restauré',()=>({tournament:withBracketMatchRules(tournament,match,null),matches}))}>Rétablir les règles du tour</button>}</div>
          </div>)}
        </div>
      </>}
    </section>}
    {tool==='placement'&&!mainKoMatches.length&&<p>Aucun tableau disponible pour cette phase.</p>}
    {tool==='placement' && mainKoMatches.length ? <section className="mss-admin-advanced-panel mss-admin-manual-placement" aria-label="Matchs de classement manuels">
      <h3>AJOUTER UN MATCH DE CLASSEMENT — {phaseName(phase)}</h3>
      <p>Crée un match pour la <b>3e place</b>, la 5e, la 7e ou toute autre place, même si le tournoi a déjà commencé. Les résultats des autres rencontres ne sont pas modifiés.</p>
      <div className="mss-admin-placement-fields">
        <label>Place disputée
          <input type="number" min="3" max="128" step="1" value={placementRank} onChange={e=>setPlacementRank(Number(e.target.value))} disabled={!canChangeDraw||busy}/>
        </label>
        <label>Format<select value={placementFormat.bestOf} onChange={e=>setPlacementFormat(f=>({...f,bestOf:Number(e.target.value)}))}>{[1,3,5,7,9,11,13,15].map(n=><option key={n} value={n}>BO{n}</option>)}</select></label>
        <label>Unité<select value={placementFormat.unit} onChange={e=>setPlacementFormat(f=>({...f,unit:e.target.value as 'legs'|'sets'}))}><option value="legs">Legs</option><option value="sets">Sets</option></select></label>
        <label>Choix des adversaires
          <select value={placementMode} onChange={e=>{setPlacementMode(e.target.value as 'loser'|'player');setPlacementA('');setPlacementB('');}} disabled={!canChangeDraw||busy}>
            <option value="loser">Perdants de rencontres (automatique)</option>
            <option value="player">Joueurs désignés manuellement</option>
          </select>
        </label>
        <label>Participant A
          <select value={selectedPlacementA} onChange={e=>setPlacementA(e.target.value)} disabled={!canChangeDraw||busy}>
            {originItems.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </label>
        <label>Participant B
          <select value={selectedPlacementB} onChange={e=>setPlacementB(e.target.value)} disabled={!canChangeDraw||busy}>
            {originItems.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </label>
      </div>
      {phase==='repechage'&&tournament.repechage?.format==='round_robin'?<p>Une ligue de classement ne comporte pas de demi-finales : sélectionne les joueurs manuellement.</p>:null}
      {placementMode==='loser'?<p>Pour la 3e place, les deux demi-finalistes éliminés sont présélectionnés. Le match affichera leurs noms dès que les demi-finales seront terminées. Pour la 5e place, choisis les sources souhaitées.</p>:<p>Le mode manuel fixe les deux adversaires, sans modifier la qualification au tableau principal.</p>}
      <button type="button" className="mss-admin-advanced-save" disabled={!canChangeDraw||busy||!selectedPlacementA||!selectedPlacementB||selectedPlacementA===selectedPlacementB}
        onClick={()=>void apply(`Match pour la ${placementRank}e place`,()=>{const next=createManualPlacementMatch(tournament,matches,placementRank,
          {type:placementMode,id:selectedPlacementA} as PlacementOrigin,{type:placementMode,id:selectedPlacementB} as PlacementOrigin,Date.now(),phase);return {tournament:canChangeRules?withPlacementVictoryRules(tournament,next[next.length-1],placementFormat):tournament,matches:next};})}>
        ＋ AJOUTER LE MATCH POUR LA {placementRank}e PLACE
      </button>
      {existingPlacements.length?<div className="mss-admin-placement-list">
        <strong>MATCHS DE CLASSEMENT EXISTANTS ({existingPlacements.length})</strong>
        {existingPlacements.map(match=><div key={match.id} className="mss-admin-placement-row">
          <div><b>{Number(match.placementRank||3)}e place</b><span>{nameOf(String(match.aPlayerId))} · VS · {nameOf(String(match.bPlayerId))}{match.status==='done'?' · TERMINÉ':' · À JOUER'}</span></div>
          <div className="mss-admin-placement-actions">
          <label>Format<select value={effectiveMatchRules(tournament,match).bestOf} disabled={!canChangeRules||busy||match.status!=='pending'} onChange={e=>void apply('Format du match',()=>({tournament:withPlacementVictoryRules(tournament,match,{bestOf:Number(e.target.value)}),matches}))}>{[1,3,5,7,9,11,13,15].map(n=><option key={n} value={n}>BO{n}</option>)}</select></label>
          <label>Unité<select value={effectiveMatchRules(tournament,match).unit} disabled={!canChangeRules||busy||match.status!=='pending'} onChange={e=>void apply('Unité du match',()=>({tournament:withPlacementVictoryRules(tournament,match,{unit:e.target.value as 'legs'|'sets'}),matches}))}><option value="legs">Legs</option><option value="sets">Sets</option></select></label>
          {canEditResults && onEditMatch && match.aPlayerId!=='__TBD__' && match.bPlayerId!=='__TBD__' ?
            <button type="button" className="mss-admin-placement-edit" onClick={()=>onEditMatch(match)}>{match.status==='done'?'Corriger le score':'Saisir le score'}</button> : null}
          {(match as any).manuallyAdded && canChangeDraw ? <button type="button" disabled={busy||match.status!=='pending'}
            onClick={()=>{if(window.confirm('Supprimer ce match de classement non joué ?')) void apply('Suppression du match de classement',()=>({tournament,matches:removeManualPlacementMatch(matches,String(match.id))}));}}>
            Supprimer
          </button>:null}
          </div>
        </div>)}
      </div>:null}
    </section> : null}
    </fieldset>
  </section>;
}
