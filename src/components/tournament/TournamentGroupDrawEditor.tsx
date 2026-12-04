import React from "react";
import { createCompetitionPots, drawCompetitionGroups, validateGroupAssignments, type GroupDrawMode, type CompetitionPot } from "../../lib/tournaments/groupDraw";
import type { TournamentPlayer } from "../../lib/tournaments/types";

type Props = {
  players: TournamentPlayer[];
  groupCount: number;
  mode: GroupDrawMode;
  onModeChange: (mode: GroupDrawMode) => void;
  assignments: string[][] | null;
  onAssignmentsChange: (groups: string[][] | null) => void;
  pots: CompetitionPot[] | null;
  onPotsChange: (pots: CompetitionPot[] | null) => void;
};

const shell: React.CSSProperties = { padding: "clamp(12px, 2vw, 20px)", borderRadius: 18, border: "1px solid rgba(227,183,95,.32)", background: "linear-gradient(180deg,rgba(18,30,45,.97),rgba(7,15,27,.98))", display: "grid", gap: 14, minWidth: 0 };
const button: React.CSSProperties = { minHeight: 39, borderRadius: 10, border: "1px solid rgba(255,255,255,.23)", color: "#f1f5fa", background: "#142238", padding: "8px 12px", cursor: "pointer", fontWeight: 750, fontSize: 13 };
const chip: React.CSSProperties = { ...button, textAlign: "left", width: "100%", background: "#0f1b2b" };

export default function TournamentGroupDrawEditor({ players, groupCount, mode, onModeChange, assignments, onAssignmentsChange, pots, onPotsChange }: Props) {
  const [picked, setPicked] = React.useState<string | null>(null);
  const [potMenuFor, setPotMenuFor] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState("");
  const count = Math.max(1, Math.min(players.length || 1, groupCount));
  const signature = players.map(p => p.id).join("|");
  const ratings = React.useMemo(() => Object.fromEntries(players.map(p => [p.id, p.rating ?? Number.NaN])), [signature, players]);
  const defaultPots = React.useMemo(() => createCompetitionPots(players, count, ratings), [signature, count, ratings]);
  const currentPots = pots || defaultPots;
  const roster = React.useMemo(() => new Map(players.map(p => [p.id, p])), [players]);
  const groups = assignments && assignments.length === count ? assignments : null;
  const invalid = groups ? validateGroupAssignments(players.map(p => p.id), groups, count) : [];
  // Keep the draw when this panel unmounts between guided steps.
  // The parent validates stale rosters before creating any match.

  function draw(nextMode: GroupDrawMode) {
    try {
      const result = drawCompetitionGroups(players, count, nextMode === "manual" ? "by_level" : nextMode, {
        ratings, pots: nextMode === "random" ? undefined : currentPots,
      });
      onAssignmentsChange(result.groups);
      setNotice("");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Tirage impossible.");
    }
  }

  function moveTo(groupIndex: number, swapWith?: string) {
    if (!picked || !groups) return;
    const origin = groups.findIndex(group => group.includes(picked));
    if (origin === -1 || origin === groupIndex) { setPicked(null); return; }
    // A replacement keeps the roster balanced: useful for reproducing actual draw sheets.
    const updated = groups.map(group => group.slice());
    updated[origin] = updated[origin].filter(id => id !== picked);
    updated[groupIndex] = updated[groupIndex].filter(id => id !== swapWith);
    updated[groupIndex].push(picked);
    if (swapWith) updated[origin].push(swapWith);
    onAssignmentsChange(updated);
    onModeChange("manual");
    setPicked(null);
  }

  function changePotCount(delta: number) {
    if (delta > 0) {
      if (currentPots.length >= Math.min(12, players.length)) return;
      onPotsChange([...currentPots.map(pot => ({ ...pot, playerIds: [...pot.playerIds] })), {
        id: `pot-${currentPots.length + 1}`, name: `Chapeau ${currentPots.length + 1}`, playerIds: [],
      }]);
    } else {
      if (currentPots.length <= 1) return;
      const next = currentPots.slice(0, -1).map(pot => ({ ...pot, playerIds: [...pot.playerIds] }));
      next[next.length - 1].playerIds.push(...currentPots[currentPots.length - 1].playerIds);
      onPotsChange(next);
    }
    onAssignmentsChange(null);
    setPotMenuFor(null);
  }

  function shiftPot(playerId: string, destination: number) {
    const next = currentPots.map(pot => ({ ...pot, playerIds: pot.playerIds.filter(id => id !== playerId) }));
    next[destination].playerIds.push(playerId);
    onPotsChange(next);
    onAssignmentsChange(null);
    setPotMenuFor(null);
  }

  if (players.length < 2) return <div style={{ ...shell, fontSize: 12 }}>Sélectionne au moins deux participants pour préparer le tirage.</div>;
  return <section style={shell} aria-label="Éditeur des chapeaux et des poules">
    <div>
      <strong style={{ fontSize: 15, color: "#fff" }}>Chapeaux et composition des poules</strong>
      <p style={{ margin: "5px 0 0", color: "#a9b5c7", fontSize: 12 }}>Répartis les têtes de série, lance un tirage ou reproduis une composition manuelle.</p>
    </div>
    <div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
      {([["random","Aléatoire"],["by_level","Par niveau"],["manual","Manuel"]] as const).map(([value,label]) =>
        <button key={value} type="button" aria-pressed={mode===value} style={{ ...button, borderColor: mode===value ? "#e1b45a" : "rgba(255,255,255,.2)", background:mode===value?"#503b18":"#142238" }}
          onClick={() => { onModeChange(value); if (value !== mode && value !== "manual") onAssignmentsChange(null); setNotice(""); }}>{label}</button>)}
    </div>
    {mode !== "random" && <div style={{ display: "grid", gap: 8 }}>
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,flexWrap:"wrap"}}>
        <strong style={{ color: "#f0ca7a", fontSize: 13 }}>CHAPEAUX MODIFIABLES · {currentPots.length}</strong>
        <div style={{display:"flex",alignItems:"center",gap:7}}>
          <button type="button" aria-label="Retirer le dernier chapeau" disabled={currentPots.length<=1}
            onClick={()=>changePotCount(-1)}
            style={{...button,minWidth:42,padding:"7px 10px",opacity:currentPots.length <= 1 ? 0.4 : 1}}>−</button>
          <button type="button" aria-label="Ajouter un chapeau" disabled={currentPots.length>=Math.min(12,players.length)}
            onClick={()=>changePotCount(1)}
            style={{...button,minWidth:42,padding:"7px 10px",opacity:currentPots.length >= Math.min(12,players.length) ? 0.4 : 1}}>＋</button>
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 245px), 1fr))", gap: 12 }}>
        {currentPots.map((pot,i)=><div key={pot.id} style={{ padding: 13, minWidth: 0, borderRadius: 14, background: "#112137", border: "1px solid rgba(227,183,95,.25)" }}>
          <strong style={{ fontSize: 14, display: "block", color: "#efce87", marginBottom: 8 }}>{pot.name} <span style={{ fontWeight: 500, color: "#a9b5c7", fontSize: 12 }}>· {pot.playerIds.length} joueurs</span></strong>
          {pot.playerIds.map(id=><div key={id} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: 5, alignItems: "center", marginTop: 9, minWidth: 0 }}>
            <span style={{ minWidth: 0, fontSize: 13, fontWeight: 700, overflowWrap: "anywhere", whiteSpace: "normal", color: "#f6f7fa" }} title={roster.get(id)?.name || id}>{roster.get(id)?.name || id}</span>
            <button type="button" aria-expanded={potMenuFor === id}
              aria-label={`Chapeau de ${roster.get(id)?.name || id} : ${pot.name}. Modifier`}
              title={`Changer le chapeau de ${roster.get(id)?.name || id}`}
              onClick={() => setPotMenuFor(potMenuFor === id ? null : id)}
              style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:7,width:"100%",minWidth:0,minHeight:42,padding:"9px 10px",borderRadius:10,border:potMenuFor === id?"1px solid #ffd782":"1px solid #6889af",background:potMenuFor === id?"#38516a":"#22364e",color:"#fff",cursor:"pointer",fontSize:12,fontWeight:800,textAlign:"left"}}>
              <span style={{minWidth:0,overflow:"hidden",whiteSpace:"nowrap",textOverflow:"ellipsis"}}>{pot.name}</span>
              <span aria-hidden style={{fontSize:13,color:"#f3cb76"}}>{potMenuFor===id?"▴":"▾"}</span>
            </button>
            {potMenuFor === id ? <div role="group" aria-label={`Attribuer un chapeau à ${roster.get(id)?.name || id}`}
              style={{gridColumn:"1 / -1",display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(110px,1fr))",gap:7,padding:"10px",background:"#0b1725",border:"1px solid rgba(247,207,129,.3)",borderRadius:11}}>
              {currentPots.map((target,j)=><button type="button" key={target.id}
                aria-pressed={i===j} onClick={() => { if (i!==j) shiftPot(id,j); else setPotMenuFor(null); }}
                style={{minHeight:39,padding:"9px 10px",fontSize:12,fontWeight:750,background:i===j?"#5c441c":"#20364c",color:"#fff",border:i===j?"1px solid #f3cb76":"1px solid #536a83",borderRadius:9,cursor:"pointer"}}>
                {i===j?"✓ ":""}{target.name}
              </button>)}
            </div> : null}
          </div>)}
        </div>)}
      </div>
    </div>}
    <button type="button" style={{ ...button, background: "#194a56", borderColor: "#2b9fad" }} onClick={() => draw(mode)}>
      {groups ? "Refaire le tirage" : "Préparer les poules"}
    </button>
    {groups && <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))", gap: 9 }}>
      {groups.map((group,i)=><div key={i} style={{ background: "#101e30", borderRadius: 12, padding: 10, display: "grid", alignContent: "start", gap: 6 }}>
        <strong style={{ fontSize: 12, color: "#e1b45a" }}>POULE {String.fromCharCode(65+i)} · {group.length}</strong>
        {group.map(id=><button type="button" key={id} onClick={() => { if (picked && picked!==id) moveTo(i,id); else { onModeChange("manual"); setPicked(picked===id?null:id); } }}
          style={{ ...chip, borderColor: picked===id?"#48bad4":"rgba(255,255,255,.12)" }} aria-pressed={picked===id}>{roster.get(id)?.name || id}</button>)}
        {picked && !group.includes(picked) && <button type="button" style={{ ...button, color: "#9ce3ce" }} onClick={() => moveTo(i)}>Déplacer ici</button>}
      </div>)}
    </div>}
    {invalid.length>0 && <p role="alert" style={{ margin:0, fontSize: 11, color:"#ffb28e" }}>{invalid.join(" ")}</p>}
    {notice && <p role="alert" style={{ margin:0, fontSize:11,color:"#ffb28e" }}>{notice}</p>}
    <p style={{ margin:0, fontSize:11, color:"#a9b5c7" }}>Composition manuelle : sélectionne un joueur puis un autre pour les échanger entre poules. Tu peux aussi déplacer un joueur vers une autre poule. Tous les inscrits doivent être présents sans doublon et les poules équilibrées.</p>
  </section>;
}
