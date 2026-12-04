import React from "react";
import { createPortal } from "react-dom";
import {
  createCompetitionPots, competitionPotCapacities, drawCompetitionGroups,
  validateGroupAssignments, type GroupDrawMode, type CompetitionPot,
} from "../../lib/tournaments/groupDraw";
import { addPotPlayer, removePotPlayer, replacePotPlayer } from "../../lib/tournaments/potAssignments";
import type { TournamentPlayer } from "../../lib/tournaments/types";
import "./TournamentGroupDrawEditor.css";

type Props = {
  players: TournamentPlayer[];
  groupCount: number;
  groupCountMode: "auto" | "manual";
  onGroupCountModeChange: (value: "auto" | "manual") => void;
  manualGroupCount: number;
  onManualGroupCountChange: (value: number) => void;
  autoPlayersPerGroup: number;
  onAutoPlayersPerGroupChange: (value: number) => void;
  mode: GroupDrawMode;
  onModeChange: (mode: GroupDrawMode) => void;
  assignments: string[][] | null;
  onAssignmentsChange: (groups: string[][] | null) => void;
  pots: CompetitionPot[] | null;
  onPotsChange: (pots: CompetitionPot[] | null) => void;
};

type Picker = { potIndex: number; replaceId?: string };
const groupLetter = (index: number) => String.fromCharCode(65 + index);

function Medal({ player, size = 40 }: { player: TournamentPlayer; size?: number }) {
  const avatar = player.avatarDataUrl || player.avatarUrl || player.avatar || null;
  const initials = String(player.name || "?").trim().split(/\s+/).slice(0, 2).map(p => p[0]).join("").toUpperCase();
  return <span className="mss-pot-medal" style={{ width: size, height: size }} aria-hidden="true">
    {avatar ? <img src={avatar} alt="" loading="lazy" /> : <span className="mss-pot-medal-fallback">{initials}</span>}
  </span>;
}

/**
 * One action on each card: add, remove or replace. Replacements can use either
 * available players or a player from another pot (atomic swap).
 */
export default function TournamentGroupDrawEditor({
  players, groupCount, groupCountMode, onGroupCountModeChange, manualGroupCount, onManualGroupCountChange,
  autoPlayersPerGroup, onAutoPlayersPerGroupChange, mode, onModeChange,
  assignments, onAssignmentsChange, pots, onPotsChange,
}: Props) {
  const [picker, setPicker] = React.useState<Picker | null>(null);
  const [query, setQuery] = React.useState("");
  const [notice, setNotice] = React.useState("");
  const [pickedInGroup, setPickedInGroup] = React.useState<string | null>(null);
  const dialogRef = React.useRef<HTMLDivElement | null>(null);
  const previousFocusRef = React.useRef<HTMLElement | null>(null);

  const count = Math.max(1, Math.min(players.length || 1, groupCount));
  const ratings = React.useMemo(() =>
    Object.fromEntries(players.map(p => [p.id, p.rating ?? Number.NaN])), [players]);
  const capacities = React.useMemo(() => competitionPotCapacities(players.length, count), [players.length, count]);
  const defaultPots = React.useMemo(() => createCompetitionPots(players, count, ratings), [players, count, ratings]);
  const emptyPots = React.useMemo(() =>
    defaultPots.map(pot => ({ ...pot, playerIds: [] as string[] })), [defaultPots]);
  const currentPots = pots?.length === count ? pots : mode === "manual" ? emptyPots : defaultPots;
  const roster = React.useMemo(() => new Map(players.map(p => [p.id, p])), [players]);
  const assignedById = React.useMemo(() => {
    const map = new Map<string, number>();
    currentPots.forEach((pot, index) => pot.playerIds.forEach(id => {
      if (roster.has(id)) map.set(id, index);
    }));
    return map;
  }, [currentPots, roster]);
  const availablePlayers = React.useMemo(() => players.filter(p => !assignedById.has(p.id)),
    [players, assignedById]);
  const groups = assignments?.length === count ? assignments : null;
  const errors = groups ? validateGroupAssignments(players.map(p => p.id), groups, count) : [];
  const editingPot = picker ? currentPots[picker.potIndex] : null;
  const currentPlayer = picker?.replaceId ? roster.get(picker.replaceId) : undefined;
  const searchTerm = query.trim().toLocaleLowerCase();
  const matches = (player: TournamentPlayer) => !searchTerm || player.name.toLocaleLowerCase().includes(searchTerm);
  const visibleAvailable = availablePlayers.filter(matches);
  const visibleOther = picker?.replaceId
    ? players.filter(p => assignedById.has(p.id) && assignedById.get(p.id) !== picker.potIndex && matches(p))
    : [];
  const capacityFor = (index: number) => capacities[index] ?? 0;

  React.useEffect(() => {
    if (!picker || typeof document === "undefined") return;
    previousFocusRef.current = document.activeElement as HTMLElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setPicker(null);
      if (event.key === "Tab" && dialogRef.current) {
        const nodes = [...dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
        )];
        if (!nodes.length) return;
        const first = nodes[0], last = nodes[nodes.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocusRef.current?.focus();
    };
  }, [picker !== null]);

  function edit(potIndex: number, replaceId?: string) {
    setPicker({ potIndex, replaceId });
    setQuery("");
    setNotice("");
  }

  function save(next: CompetitionPot[], message: string) {
    onPotsChange(next);
    onAssignmentsChange(null); // The next group draw must use the changed hats.
    onModeChange("manual"); // Manual adjustments must never be silently overwritten.
    setPickedInGroup(null);
    setPicker(null);
    setNotice(message);
  }

  function add(player: TournamentPlayer) {
    if (!picker) return;
    try {
      const next = addPotPlayer(currentPots, player.id, picker.potIndex, capacityFor(picker.potIndex));
      save(next, `${player.name} ajouté à ${currentPots[picker.potIndex].name}.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Ajout impossible.");
    }
  }

  function remove(player: TournamentPlayer) {
    try {
      const next = removePotPlayer(currentPots, player.id);
      save(next, `${player.name} retiré du chapeau. Il est à nouveau disponible.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Retrait impossible.");
    }
  }

  function replaceWith(candidate: TournamentPlayer) {
    if (!picker?.replaceId) return;
    const previous = roster.get(picker.replaceId);
    try {
      const next = replacePotPlayer(currentPots, picker.replaceId, candidate.id);
      const oldPotIndex = assignedById.get(candidate.id);
      save(next, oldPotIndex === undefined
        ? `${candidate.name} remplace ${previous?.name || "le joueur"}. ${previous?.name || "Ce joueur"} est disponible.`
        : `${candidate.name} et ${previous?.name || "le joueur"} ont échangé leurs chapeaux.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Remplacement impossible.");
    }
  }

  function changeDrawMode(nextMode: GroupDrawMode) {
    if (mode === nextMode) return;
    if (nextMode === "manual") {
      // Retain already-seeded hats for quick manual editing.
      onPotsChange(currentPots.map(pot => ({ ...pot, playerIds: [...pot.playerIds] })));
    } else {
      onPotsChange(null);
    }
    onAssignmentsChange(null);
    onModeChange(nextMode);
    setNotice("");
  }

  function restart() {
    if (!window.confirm("Vider les chapeaux pour recommencer la répartition des joueurs ?")) return;
    onPotsChange(emptyPots);
    onAssignmentsChange(null);
    onModeChange("manual");
    setPickedInGroup(null);
    setNotice("");
  }

  function draw() {
    if (mode !== "random" && availablePlayers.length) {
      setNotice(`Il reste ${availablePlayers.length} joueur(s) sans chapeau. Ajoute-les avant de préparer les poules.`);
      return;
    }
    try {
      const result = drawCompetitionGroups(players, count, mode === "manual" ? "by_level" : mode, {
        ratings, pots: mode === "random" ? undefined : currentPots,
      });
      onAssignmentsChange(result.groups);
      setPickedInGroup(null);
      setNotice("Composition des poules prête.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Tirage impossible.");
    }
  }

  function changeGroupMember(groupIndex: number, targetId: string) {
    if (!pickedInGroup || !groups || pickedInGroup === targetId) {
      setPickedInGroup(pickedInGroup === targetId ? null : targetId); return;
    }
    const sourceIndex = groups.findIndex(g => g.includes(pickedInGroup));
    if (sourceIndex === -1 || sourceIndex === groupIndex) {
      setPickedInGroup(targetId);
      return;
    }
    const next = groups.map(g => [...g]);
    next[sourceIndex] = next[sourceIndex].map(id => id === pickedInGroup ? targetId : id);
    next[groupIndex] = next[groupIndex].map(id => id === targetId ? pickedInGroup : id);
    onAssignmentsChange(next);
    onModeChange("manual");
    setPickedInGroup(null);
  }

  if (players.length < 2) {
    return <section className="mss-pot-editor mss-pot-editor-empty">Sélectionne au moins deux participants pour préparer les chapeaux.</section>;
  }

  return <>
    <section className="mss-pot-editor" aria-label="Configuration des chapeaux et des poules">
      <header className="mss-pot-header">
        <div>
          <div className="mss-pot-eyebrow">TIRAGE DU TOURNOI</div>
          <h3>Chapeaux et poules</h3>
        </div>
        <span className="mss-pot-summary">{players.length} joueurs · {count} poules</span>
      </header>

      <div className="mss-pot-group-settings">
        <div className="mss-pot-group-settings-top">
          <strong>Nombre de poules</strong>
          <span className="mss-pot-group-count">{count} poule{count > 1 ? "s" : ""} = {count} chapeau{count > 1 ? "x" : ""}</span>
        </div>
        <div className="mss-pot-group-controls">
          <div className="mss-pot-modes" role="group" aria-label="Choix du nombre de poules">
            <button type="button" className={groupCountMode === "auto" ? "active" : ""}
              aria-pressed={groupCountMode === "auto"} onClick={() => onGroupCountModeChange("auto")}>Auto</button>
            <button type="button" className={groupCountMode === "manual" ? "active" : ""}
              aria-pressed={groupCountMode === "manual"} onClick={() => onGroupCountModeChange("manual")}>Manuel</button>
          </div>
          {groupCountMode === "auto" ? (
            <label className="mss-pot-group-setting-input">Joueurs / poule
              <select value={autoPlayersPerGroup} onChange={event => onAutoPlayersPerGroupChange(Number(event.target.value))}>
                {[2,3,4,5,6,7,8,10,12,16].map(n => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
          ) : (
            <label className="mss-pot-group-setting-input">Poules
              <select value={count} onChange={event => onManualGroupCountChange(Number(event.target.value))}>
                {Array.from({ length: Math.max(1, Math.floor(players.length / 2)) }, (_, i) => i + 1).map(n =>
                  <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
          )}
        </div>
      </div>

      <div className="mss-pot-toolbar">
        <div className="mss-pot-modes" role="group" aria-label="Méthode de tirage">
          {([["random","Aléatoire"],["by_level","Par niveau"],["manual","Manuel"]] as const).map(([value,label]) =>
            <button type="button" key={value} className={mode === value ? "active" : ""}
              aria-pressed={mode === value} onClick={() => changeDrawMode(value)}>{label}</button>)}
        </div>
        <span>{availablePlayers.length ? `${availablePlayers.length} joueur(s) disponibles` : "Tous les joueurs sont attribués"}</span>
      </div>

      <div className="mss-pot-grid">
        {currentPots.map((pot, index) => (
          <article key={pot.id} className="mss-pot-card">
            <div className="mss-pot-card-head">
              <div><h4>{pot.name}</h4><span>{pot.playerIds.length}/{capacityFor(index)} joueurs</span></div>
              <button type="button" className="mss-pot-add" disabled={pot.playerIds.length >= capacityFor(index)}
                onClick={() => edit(index)}>＋ Ajouter</button>
            </div>
            <div className="mss-pot-members">
              {pot.playerIds.filter(id => roster.has(id)).map(id => {
                const player = roster.get(id)!;
                return <div key={id} className="mss-pot-member">
                  <Medal player={player} />
                  <span className="mss-pot-member-name">{player.name}</span>
                  <button type="button" className="mss-pot-replace"
                    aria-label={`Remplacer ${player.name} dans ${pot.name}`} onClick={() => edit(index, id)}>
                    Remplacer
                  </button>
                  <button type="button" className="mss-pot-remove"
                    aria-label={`Retirer ${player.name} de ${pot.name}`} title="Retirer ce joueur"
                    onClick={() => remove(player)}>×</button>
                </div>;
              })}
              {pot.playerIds.length === 0 && <div className="mss-pot-no-members">Chapeau vide · Ajoute un joueur</div>}
            </div>
          </article>
        ))}
      </div>

      {notice && <p className="mss-pot-feedback" role="status">{notice}</p>}
      <div className="mss-pot-bottom">
        <button type="button" className="mss-pot-reset" onClick={restart}>Réinitialiser les chapeaux</button>
        <button type="button" className="mss-pot-draw-button" onClick={draw}>
          {groups ? "Refaire le tirage" : "Préparer les poules"}
        </button>
      </div>

      {groups && <div className="mss-pot-drawn-groups">
        <div className="mss-pot-section-bar"><strong>Poules préparées</strong><span>Appuie sur deux joueurs de poules différentes pour les échanger.</span></div>
        <div className="mss-pot-groups-grid">
          {groups.map((group, index) => <div key={index} className="mss-pot-group-card">
            <strong>POULE {groupLetter(index)} · {group.length}</strong>
            {group.map(id => <button key={id} type="button"
              className={pickedInGroup === id ? "selected" : ""}
              onClick={() => changeGroupMember(index, id)}>
              {roster.get(id) && <Medal player={roster.get(id)!} size={29} />}
              <span>{roster.get(id)?.name || id}</span>
            </button>)}
          </div>)}
        </div>
      </div>}
      {errors.length > 0 && <p role="alert" className="mss-pot-warning">{errors.join(" ")}</p>}
    </section>

    {picker && editingPot && typeof document !== "undefined" && createPortal(
      <div className="mss-pot-modal-backdrop" onMouseDown={event => {
        if (event.target === event.currentTarget) setPicker(null);
      }}>
        <div className="mss-pot-modal" role="dialog" aria-modal="true" tabIndex={-1}
          aria-label={picker.replaceId ? `Remplacer un joueur dans ${editingPot.name}` : `Ajouter dans ${editingPot.name}`}
          ref={dialogRef}>
          <div className="mss-pot-modal-head">
            <div>
              <div className="mss-pot-eyebrow">{picker.replaceId ? "REMPLACER UN JOUEUR" : "AJOUTER UN JOUEUR"}</div>
              <h3>{editingPot.name}</h3>
              {currentPlayer && <p>À remplacer : <strong>{currentPlayer.name}</strong></p>}
            </div>
            <button type="button" className="mss-pot-modal-close" onClick={() => setPicker(null)} aria-label="Fermer">×</button>
          </div>
          <div className="mss-pot-modal-search">
            <input type="search" value={query} onChange={event => setQuery(event.target.value)}
              placeholder="Rechercher un joueur…" aria-label="Rechercher un joueur" />
          </div>
          <div className="mss-pot-modal-list">
            <div className="mss-pot-picker-heading">Joueurs disponibles <small>{visibleAvailable.length}</small></div>
            {visibleAvailable.length === 0 && <p className="mss-pot-picker-empty">Aucun joueur disponible</p>}
            {visibleAvailable.map(player => <button type="button" key={player.id}
              className="mss-pot-picker-player" onClick={() => picker.replaceId ? replaceWith(player) : add(player)}>
              <Medal player={player} size={38} />
              <span>{player.name}</span>
              <strong>{picker.replaceId ? "Remplacer" : "Ajouter"}</strong>
            </button>)}
            {!!picker.replaceId && <>
              <div className="mss-pot-picker-heading">Joueurs des autres chapeaux <small>{visibleOther.length}</small></div>
              {visibleOther.length === 0 && <p className="mss-pot-picker-empty">Aucun autre joueur</p>}
              {visibleOther.map(player => <button type="button" key={player.id}
                className="mss-pot-picker-player" onClick={() => replaceWith(player)}>
                <Medal player={player} size={38} />
                <span>{player.name}<small>{currentPots[assignedById.get(player.id)!]?.name}</small></span>
                <strong>Échanger</strong>
              </button>)}
            </>}
          </div>
          <div className="mss-pot-modal-footer">
            <span>{picker.replaceId ? "Un clic remplace ou échange les deux joueurs." : `${editingPot.playerIds.length}/${capacityFor(picker.potIndex)} places utilisées`}</span>
            <button type="button" onClick={() => setPicker(null)}>Fermer</button>
          </div>
        </div>
      </div>, document.body,
    )}
  </>;
}
