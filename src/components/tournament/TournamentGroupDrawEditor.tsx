import React from "react";
import { createPortal } from "react-dom";
import { createCompetitionPots, competitionPotCapacities, drawCompetitionGroups, validateGroupAssignments, type GroupDrawMode, type CompetitionPot } from "../../lib/tournaments/groupDraw";
import type { TournamentPlayer } from "../../lib/tournaments/types";
import { reassignPotPlayer } from "../../lib/tournaments/potAssignments";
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

type ModalTab = "available" | "selected";
const action: React.CSSProperties = {
  minHeight: 38, borderRadius: 10, border: "1px solid rgba(255,255,255,.22)",
  padding: "8px 13px", color: "#f6f7fa", background: "#1a2c41", fontSize: 12, fontWeight: 800, cursor: "pointer",
};
const capLabel = (index: number) => String.fromCharCode(65 + index);

function Medal({ player, size = 40 }: { player: TournamentPlayer; size?: number }) {
  const avatar = player.avatarDataUrl || player.avatarUrl || player.avatar || null;
  const initials = String(player.name || "?").trim().split(/\s+/).slice(0, 2).map(part => part.charAt(0)).join("").toUpperCase();
  return <span className="mss-pot-medal" style={{ width: size, height: size }} aria-hidden="true">
    {avatar ? <img src={avatar} alt="" loading="lazy" /> : <span className="mss-pot-medal-fallback">{initials}</span>}
  </span>;
}

/**
 * Chapeaux = seeding pools, not the group draw itself.
 * Cards have a single edit button; all assignment actions live in one floating editor.
 */
export default function TournamentGroupDrawEditor({
  players, groupCount, groupCountMode, onGroupCountModeChange, manualGroupCount, onManualGroupCountChange,
  autoPlayersPerGroup, onAutoPlayersPerGroupChange,
  mode, onModeChange, assignments, onAssignmentsChange, pots, onPotsChange,
}: Props) {
  const [picked, setPicked] = React.useState<string | null>(null);
  const [editingIndex, setEditingIndex] = React.useState<number | null>(null);
  const [modalTab, setModalTab] = React.useState<ModalTab>("available");
  const [search, setSearch] = React.useState("");
  const [notice, setNotice] = React.useState("");
  const [movingPlayerId, setMovingPlayerId] = React.useState<string | null>(null);
  const [moveTargetIndex, setMoveTargetIndex] = React.useState<number | null>(null);
  const [modalNotice, setModalNotice] = React.useState("");
  const dialogRef = React.useRef<HTMLDivElement | null>(null);
  const previousFocusRef = React.useRef<HTMLElement | null>(null);
  const count = Math.max(1, Math.min(players.length || 1, groupCount));
  const signature = players.map(p => p.id).join("|");
  const ratings = React.useMemo(
    () => Object.fromEntries(players.map(p => [p.id, p.rating ?? Number.NaN])),
    [players],
  );
  const capacities = React.useMemo(() => competitionPotCapacities(players.length, count), [players.length, count]);
  const defaultPots = React.useMemo(
    () => createCompetitionPots(players, count, ratings), [players, count, ratings],
  );
  const emptyPots = React.useMemo(() => defaultPots.map(pot => ({ ...pot, playerIds: [] as string[] })), [defaultPots]);
  const currentPots = pots?.length === count ? pots : mode === "manual" ? emptyPots : defaultPots;
  const capacityFor = (index: number) => capacities[index] ?? 0;
  const roster = React.useMemo(() => new Map(players.map(p => [p.id, p])), [players]);
  const assignmentsByPlayer = React.useMemo(() => {
    const result = new Map<string, number>();
    currentPots.forEach((pot, index) => {
      pot.playerIds.forEach(id => { if (roster.has(id)) result.set(id, index); });
    });
    return result;
  }, [currentPots, roster]);
  const unassignedCount = players.filter(p => !assignmentsByPlayer.has(p.id)).length;
  const selectedCount = players.length - unassignedCount;
  const moveSourceIndex = movingPlayerId ? assignmentsByPlayer.get(movingPlayerId) : undefined;
  const movePlayer = movingPlayerId ? roster.get(movingPlayerId) : undefined;
  const moveTarget = moveTargetIndex !== null ? currentPots[moveTargetIndex] : undefined;
  const targetIsFull = !!moveTarget && moveTargetIndex !== null && moveTarget.playerIds.length >= capacityFor(moveTargetIndex);
  const groups = assignments && assignments.length === count ? assignments : null;
  const invalid = groups ? validateGroupAssignments(players.map(p => p.id), groups, count) : [];
  const editingPot = editingIndex !== null ? currentPots[editingIndex] : null;
  const filteredPlayers = React.useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return players.filter(p => {
      const isAssigned = assignmentsByPlayer.has(p.id);
      if (modalTab === "selected" ? !isAssigned : isAssigned) return false;
      return !query || p.name.toLocaleLowerCase().includes(query);
    });
  }, [players, search, modalTab, assignmentsByPlayer]);

  React.useEffect(() => {
    if (editingIndex === null) return;
    if (editingIndex >= currentPots.length) setEditingIndex(null);
  }, [editingIndex, currentPots.length]);

  React.useEffect(() => {
    if (editingIndex === null || typeof document === "undefined") return;
    previousFocusRef.current = document.activeElement as HTMLElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setEditingIndex(null);
      if (event.key === "Tab" && dialogRef.current) {
        const tabbable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ));
        if (!tabbable.length) return;
        const first = tabbable[0], last = tabbable[tabbable.length - 1];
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
  }, [editingIndex !== null]);

  function openEditor(index: number) {
    setEditingIndex(index);
    // When the automatic seeding already assigned everyone, show where to move them first.
    setModalTab(unassignedCount === 0 ? "selected" : "available");
    setSearch("");
    setMovingPlayerId(null);
    setMoveTargetIndex(null);
    setModalNotice("");
  }

  function savePots(next: CompetitionPot[]) {
    onPotsChange(next);
    onAssignmentsChange(null);
    setNotice("");
  }

  function assignPlayer(playerId: string, destination: number) {
    if (!roster.has(playerId) || assignmentsByPlayer.has(playerId) || !currentPots[destination]) return;
    if (currentPots[destination].playerIds.length >= capacityFor(destination)) {
      setModalNotice(`${currentPots[destination].name} est complet : choisis un autre chapeau, ou échange deux joueurs depuis « Joueurs sélectionnés ».`);
      return;
    }
    const next = currentPots.map(pot => ({ ...pot, playerIds: [...pot.playerIds] }));
    next[destination].playerIds.push(playerId);
    savePots(next);
    setModalNotice(`✓ ${roster.get(playerId)?.name || "Joueur"} ajouté à ${currentPots[destination].name}.`);
  }

  function beginMove(playerId: string) {
    if (!assignmentsByPlayer.has(playerId)) return;
    setMovingPlayerId(playerId);
    setMoveTargetIndex(null);
    setModalNotice("");
  }

  function cancelMove() {
    setMovingPlayerId(null);
    setMoveTargetIndex(null);
    setModalNotice("");
  }

  function chooseDestination(destination: number) {
    if (!movingPlayerId || !currentPots[destination]) return;
    if (assignmentsByPlayer.get(movingPlayerId) === destination) return;
    setMoveTargetIndex(destination);
    setModalNotice("");
  }

  function commitMove(swapWith?: string) {
    if (!movingPlayerId || moveTargetIndex === null) return;
    try {
      const next = reassignPotPlayer(currentPots, movingPlayerId, moveTargetIndex, {
        swapWith,
        maxTargetSize: capacityFor(moveTargetIndex),
      });
      const name = roster.get(movingPlayerId)?.name || "Le joueur";
      const other = swapWith ? roster.get(swapWith)?.name || "son remplaçant" : null;
      const destinationName = currentPots[moveTargetIndex].name;
      savePots(next);
      setModalNotice(other
        ? `✓ ${name} et ${other} ont échangé leurs chapeaux.`
        : `✓ ${name} a été déplacé vers ${destinationName}.`);
      setMovingPlayerId(null);
      setMoveTargetIndex(null);
      setModalTab("selected");
    } catch (error) {
      setModalNotice(error instanceof Error ? error.message : "Déplacement impossible.");
    }
  }

  function unassignPlayer(playerId: string) {
    const next = currentPots.map(pot => ({ ...pot, playerIds: pot.playerIds.filter(id => id !== playerId) }));
    savePots(next);
  }

  function clearPots() {
    if (!window.confirm("Retirer tous les joueurs des chapeaux pour recommencer la répartition manuelle ?")) return;
    savePots(currentPots.map(pot => ({ ...pot, playerIds: [] })));
    setModalTab("available");
    cancelMove();
  }

  function draw(nextMode: GroupDrawMode) {
    if (nextMode !== "random" && unassignedCount > 0) {
      setNotice(`Il reste ${unassignedCount} joueur(s) sans chapeau. Attribue-les avant de préparer les poules.`);
      return;
    }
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
    const origin = groups.findIndex(g => g.includes(picked));
    if (origin < 0 || origin === groupIndex) { setPicked(null); return; }
    const updated = groups.map(g => [...g]);
    updated[origin] = updated[origin].filter(id => id !== picked);
    updated[groupIndex] = updated[groupIndex].filter(id => id !== swapWith);
    updated[groupIndex].push(picked);
    if (swapWith) updated[origin].push(swapWith);
    onAssignmentsChange(updated);
    onModeChange("manual");
    setPicked(null);
  }

  if (players.length < 2) {
    return <section className="mss-pot-editor mss-pot-editor-empty">Sélectionne au moins deux participants pour préparer les chapeaux.</section>;
  }

  return <>
    <section className="mss-pot-editor" aria-label="Configuration des chapeaux et des poules">
      <header className="mss-pot-header">
        <div>
          <div className="mss-pot-eyebrow">TIRAGE DU TOURNOI</div>
          <h3>Chapeaux et composition des poules</h3>
          <p>Un chapeau regroupe les joueurs de même niveau. Prépare les chapeaux, puis lance la répartition dans les poules.</p>
        </div>
        <span className="mss-pot-summary">{currentPots.length} chapeaux · {players.length} joueurs</span>
      </header>

      <div className="mss-pot-group-settings" aria-label="Nombre de poules et chapeaux">
        <div className="mss-pot-group-settings-top">
          <div>
            <strong>1. Combien de poules ?</strong>
            <p>Un chapeau par poule, avec un nombre de joueurs limité et équilibré.</p>
          </div>
          <span className="mss-pot-group-count">{count} poule{count !== 1 ? "s" : ""} = {count} chapeau{count !== 1 ? "x" : ""}</span>
        </div>
        <div className="mss-pot-modes" role="group" aria-label="Déterminer le nombre de poules">
          <button type="button" className={groupCountMode === "auto" ? "active" : ""}
            aria-pressed={groupCountMode === "auto"}
            onClick={() => onGroupCountModeChange("auto")}>Automatique</button>
          <button type="button" className={groupCountMode === "manual" ? "active" : ""}
            aria-pressed={groupCountMode === "manual"}
            onClick={() => onGroupCountModeChange("manual")}>Manuel</button>
        </div>
        {groupCountMode === "auto" ? (
          <label className="mss-pot-group-setting-input">
            <span>Joueurs par poule (cible)</span>
            <select value={autoPlayersPerGroup} onChange={event => onAutoPlayersPerGroupChange(Number(event.target.value))}>
              {[2,3,4,5,6,7,8,10,12,16].map(n => <option key={n} value={n}>{n}</option>)}
            </select>
            <small>{players.length} joueurs → {count} poule{count > 1 ? "s" : ""} automatiquement</small>
          </label>
        ) : (
          <label className="mss-pot-group-setting-input">
            <span>Nombre de poules</span>
            <select value={count} onChange={event => onManualGroupCountChange(Number(event.target.value))}>
              {Array.from({ length: Math.max(1, Math.floor(players.length / 2)) }, (_, index) => index + 1).map(n =>
                <option key={n} value={n}>{n} poule{n > 1 ? "s" : ""}</option>)}
            </select>
            <small>Chaque poule contient au moins deux joueurs.</small>
          </label>
        )}
        <div className="mss-pot-capacity-hint">
          {capacities.map((capacity, index) => <span key={index}>{`Chapeau ${index + 1} : ${capacity} places`}</span>)}
        </div>
      </div>

      <div className="mss-pot-stage-heading"><strong>2. Répartition dans les chapeaux</strong><span>Choisis la méthode d'attribution puis ajuste les joueurs.</span></div>
      <div className="mss-pot-modes" role="group" aria-label="Méthode de tirage">
        {([["random", "Aléatoire"], ["by_level", "Par niveau"], ["manual", "Manuel"]] as const).map(([value, label]) => (
          <button key={value} type="button" aria-pressed={mode === value}
            className={mode === value ? "active" : ""}
            onClick={() => {
              if (value !== mode) {
                if (value === "manual") onPotsChange(currentPots.map(pot => ({ ...pot, playerIds: mode === "random" ? [] : [...pot.playerIds] })));
                else onPotsChange(null);
                onAssignmentsChange(null);
              }
              onModeChange(value);
              setNotice("");
            }}>{label}</button>
        ))}
      </div>

      {mode !== "random" && <>
        <div className="mss-pot-section-bar">
          <div>
            <strong>Chapeaux</strong>
            <span className="mss-pot-section-meta">{selectedCount}/{players.length} joueurs attribués</span>
          </div>
          <span className="mss-pot-section-meta">Nombre de chapeaux fixé par les poules</span>
        </div>
        <div className="mss-pot-grid">
          {currentPots.map((pot, index) => (
            <article key={pot.id} className="mss-pot-card">
              <div className="mss-pot-card-head">
                <div>
                  <h4>{pot.name}</h4>
                  <span>{pot.playerIds.length}/{capacityFor(index)} joueurs{pot.playerIds.length >= capacityFor(index) ? " · Complet" : ""}</span>
                </div>
                <button type="button" className="mss-pot-edit-button"
                  onClick={() => openEditor(index)} aria-label={`Modifier ${pot.name}`}>
                  <span aria-hidden="true">✎</span> Modifier
                </button>
              </div>
              <div className="mss-pot-members">
                {pot.playerIds.filter(id => roster.has(id)).map(id => {
                  const player = roster.get(id)!;
                  return <div key={id} className="mss-pot-member">
                    <Medal player={player} />
                    <span title={player.name}>{player.name}</span>
                  </div>;
                })}
                {pot.playerIds.every(id => !roster.has(id)) && (
                  <div className="mss-pot-no-members">Aucun joueur. Utilise « Modifier » pour en ajouter.</div>
                )}
              </div>
            </article>
          ))}
        </div>
        <div className="mss-pot-helper">
          <span>{unassignedCount ? `${unassignedCount} joueur(s) à attribuer` : "Tous les joueurs ont un chapeau"}</span>
          {mode === "manual" && <button type="button" onClick={clearPots}>Repartir de zéro</button>}
        </div>
      </>}

      <button type="button" className="mss-pot-draw-button" onClick={() => draw(mode)}>
        {groups ? "Refaire le tirage des poules" : "Préparer les poules"}
      </button>

      {groups && <div className="mss-pot-drawn-groups">
        <div className="mss-pot-section-bar"><strong>Composition des poules</strong><span>Cliquer sur deux joueurs pour les échanger</span></div>
        <div className="mss-pot-groups-grid">
          {groups.map((group, index) => (
            <div className="mss-pot-group-card" key={index}>
              <strong>POULE {capLabel(index)} <small>· {group.length}</small></strong>
              {group.map(id => (
                <button type="button" key={id} className={picked === id ? "selected" : ""}
                  aria-pressed={picked === id}
                  onClick={() => {
                    if (picked && picked !== id) moveTo(index, id);
                    else { onModeChange("manual"); setPicked(picked === id ? null : id); }
                  }}>{roster.get(id) ? <Medal player={roster.get(id)!} size={29} /> : null}<span>{roster.get(id)?.name || id}</span></button>
              ))}
              {picked && !group.includes(picked) && <button type="button" className="mss-pot-move" onClick={() => moveTo(index)}>Déplacer ici</button>}
            </div>
          ))}
        </div>
      </div>}

      {invalid.length > 0 && <p role="alert" className="mss-pot-warning">{invalid.join(" ")}</p>}
      {notice && <p role="alert" className="mss-pot-warning">{notice}</p>}
    </section>

    {editingPot && typeof document !== "undefined" && createPortal(
      <div className="mss-pot-modal-backdrop" onMouseDown={event => {
        if (event.target === event.currentTarget) setEditingIndex(null);
      }}>
        <div className="mss-pot-modal" role="dialog" aria-modal="true"
          aria-label={`Modifier ${editingPot.name}`} ref={dialogRef} tabIndex={-1}>
          <div className="mss-pot-modal-head">
            <div>
              <div className="mss-pot-eyebrow">ATTRIBUTION DES JOUEURS</div>
              <h3>{editingPot.name}</h3>
              <p>{editingPot.playerIds.length} joueurs dans ce chapeau · {unassignedCount} disponibles</p>
            </div>
            <button type="button" className="mss-pot-modal-close" onClick={() => { cancelMove(); setEditingIndex(null); }}
              aria-label="Fermer la fenêtre">✕</button>
          </div>
          <div className="mss-pot-modal-tabs" role="tablist" aria-label="Listes de joueurs">
            <button role="tab" type="button" aria-selected={modalTab === "available"} className={modalTab === "available" ? "active" : ""}
              onClick={() => { setModalTab("available"); cancelMove(); }}>Joueurs disponibles <small>{unassignedCount}</small></button>
            <button role="tab" type="button" aria-selected={modalTab === "selected"} className={modalTab === "selected" ? "active" : ""}
              onClick={() => { setModalTab("selected"); cancelMove(); }}>Joueurs sélectionnés <small>{selectedCount}</small></button>
          </div>
          <div className="mss-pot-modal-search">
            <input type="search" value={search} onChange={event => setSearch(event.target.value)}
              placeholder="Rechercher un joueur…" aria-label="Rechercher un joueur" />
            <span>{filteredPlayers.length} résultat{filteredPlayers.length !== 1 ? "s" : ""}</span>
          </div>
          {modalTab === "available" && selectedCount === players.length && !movingPlayerId && (
            <div className="mss-pot-modal-hint">Tous les joueurs ont un chapeau. Utilise « Déplacer » sur un joueur, puis choisis sa destination. Si elle est complète, échange avec un de ses joueurs.</div>
          )}
          {modalNotice && !movingPlayerId && <div className="mss-pot-modal-feedback" role="status">{modalNotice}</div>}

          {movingPlayerId && movePlayer && moveSourceIndex !== undefined && (
            <div className="mss-pot-move-panel" aria-live="polite">
              <div className="mss-pot-move-panel-top">
                <Medal player={movePlayer} size={44} />
                <div>
                  <strong>Déplacer {movePlayer.name}</strong>
                  <span>Actuellement : {currentPots[moveSourceIndex]?.name}</span>
                </div>
                <button type="button" className="mss-pot-move-cancel" onClick={cancelMove}>Annuler</button>
              </div>
              <div className="mss-pot-move-instruction">1. Choisis le chapeau de destination</div>
              <div className="mss-pot-destination-grid">
                {currentPots.map((pot, index) => (
                  <button type="button" key={pot.id} disabled={index === moveSourceIndex}
                    aria-pressed={moveTargetIndex === index}
                    className={moveTargetIndex === index ? "active" : ""}
                    onClick={() => chooseDestination(index)}>
                    <strong>{pot.name}</strong>
                    <span>{index === moveSourceIndex ? "Actuel" : `${pot.playerIds.length} joueurs`}</span>
                  </button>
                ))}
              </div>
              {moveTarget && moveTargetIndex !== null && (
                <div className="mss-pot-move-target">
                  <div className="mss-pot-move-instruction">
                    {targetIsFull
                      ? `2. ${moveTarget.name} est complet : choisis le joueur à échanger`
                      : `2. ${moveTarget.name} dispose d'une place : déplace le joueur ou échange-le`}
                  </div>
                  {!targetIsFull && (
                    <button type="button" className="mss-pot-move-direct" onClick={() => commitMove()}>
                      Déplacer vers {moveTarget.name}
                    </button>
                  )}
                  <div className="mss-pot-move-target-list">
                    {moveTarget.playerIds.filter(id => id !== movingPlayerId && roster.has(id)).map(id => (
                      <button type="button" key={id} onClick={() => commitMove(id)}
                        aria-label={`Échanger ${movePlayer.name} avec ${roster.get(id)?.name}`}>
                        <Medal player={roster.get(id)!} size={34} />
                        <span>{roster.get(id)?.name}</span>
                        <strong>Échanger</strong>
                      </button>
                    ))}
                  </div>
                  {moveTarget.playerIds.length === 0 && <span className="mss-pot-move-empty">Aucun joueur à échanger ; utilise « Déplacer ».</span>}
                </div>
              )}
              {modalNotice && <div role="alert" className="mss-pot-modal-feedback">{modalNotice}</div>}
            </div>
          )}
          <div className="mss-pot-modal-list" role="tabpanel" style={movingPlayerId ? { display: "none" } : undefined}>
            {filteredPlayers.length === 0 && <p className="mss-pot-no-results">{modalTab === "available" ? "Aucun joueur disponible : tous les participants ont déjà un chapeau." : "Aucun joueur sélectionné pour cette recherche."}</p>}
            {filteredPlayers.map(player => {
              const assignedIndex = assignmentsByPlayer.get(player.id);
              const assigned = assignedIndex !== undefined;
              return <div key={player.id} className={assigned ? "mss-pot-modal-player assigned" : "mss-pot-modal-player"}>
                <Medal player={player} size={44} />
                <div className="mss-pot-modal-player-name">
                  <strong>{player.name}</strong>
                  <span>{assigned ? currentPots[assignedIndex]?.name || "Chapeau attribué" : "Disponible"}</span>
                </div>
                {modalTab === "available" ? (
                  <button type="button" className={assigned ? "mss-pot-select-player mss-pot-player-move" : "mss-pot-select-player"}
                    aria-label={assigned ? `Déplacer ${player.name}, actuellement dans ${currentPots[assignedIndex]?.name}` : `Ajouter ${player.name} à ${editingPot.name}`}
                    disabled={editingPot.playerIds.length >= capacityFor(editingIndex!)}
                    onClick={() => assignPlayer(player.id, editingIndex!)}>
                    {editingPot.playerIds.length >= capacityFor(editingIndex!) ? "Complet" : "＋ Ajouter"}
                  </button>
                ) : (
                  <div className="mss-pot-modal-assigned-actions">
                    <button type="button" onClick={() => beginMove(player.id)}>↔ Déplacer</button>
                    <button type="button" className="remove" onClick={() => unassignPlayer(player.id)}>Retirer</button>
                  </div>
                )}
              </div>;
            })}
          </div>
          <div className="mss-pot-modal-footer">
            <div>{editingPot.playerIds.length}/{capacityFor(editingIndex!)} places utilisées dans {editingPot.name}</div>
            <button type="button" onClick={() => setEditingIndex(null)}>Terminé</button>
          </div>
        </div>
      </div>,
      document.body,
    )}
  </>;
}
