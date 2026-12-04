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

const shell: React.CSSProperties = { padding: 14, borderRadius: 16, border: "1px solid rgba(255,255,255,.13)", background: "rgba(8,15,26,.84)", display: "grid", gap: 12 };
const button: React.CSSProperties = { minHeight: 34, borderRadius: 10, border: "1px solid rgba(255,255,255,.2)", color: "#f1f5fa", background: "#142238", padding: "7px 12px", cursor: "pointer", fontWeight: 700, fontSize: 12 };
const chip: React.CSSProperties = { ...button, textAlign: "left", width: "100%", background: "#0f1b2b" };

export default function TournamentGroupDrawEditor({ players, groupCount, mode, onModeChange, assignments, onAssignmentsChange, pots, onPotsChange }: Props) {
  const [picked, setPicked] = React.useState<string | null>(null);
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

  function shiftPot(playerId: string, destination: number) {
    const next = currentPots.map(pot => ({ ...pot, playerIds: pot.playerIds.filter(id => id !== playerId) }));
    next[destination].playerIds.push(playerId);
    onPotsChange(next);
    onAssignmentsChange(null);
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
          onClick={() => { onModeChange(value); if (value !== mode) onAssignmentsChange(null); setNotice(""); }}>{label}</button>)}
    </div>
    {mode !== "random" && <div style={{ display: "grid", gap: 8 }}>
      <strong style={{ color: "#e1b45a", fontSize: 12 }}>CHAPEAUX MODIFIABLES</strong>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 8 }}>
        {currentPots.map((pot,i)=><div key={pot.id} style={{ padding: 10, borderRadius: 12, background: "#101e30", border: "1px solid rgba(255,255,255,.1)" }}>
          <strong style={{ fontSize: 12 }}>{pot.name}</strong>
          {pot.playerIds.map(id=><div key={id} style={{ display: "flex", gap: 4, alignItems: "center", marginTop: 6 }}>
            <span style={{ flex: 1, fontSize: 11 }}>{roster.get(id)?.name || id}</span>
            <select aria-label={`Changer le chapeau de ${roster.get(id)?.name || id}`} value={i} onChange={event => shiftPot(id, Number(event.target.value))} style={{ maxWidth: 48, background: "#1d3148", color: "white", borderRadius: 6 }}>
              {currentPots.map((_,j)=><option key={j} value={j}>{j+1}</option>)}
            </select>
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
