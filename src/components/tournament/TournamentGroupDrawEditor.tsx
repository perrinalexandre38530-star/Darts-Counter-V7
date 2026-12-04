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

type Picker = { type: "add"; potIndex: number } | { type: "replace"; potIndex: number; playerId: string };
const groupLetter = (index: number) => String.fromCharCode(65 + index);

function Medal({ player, size = 40 }: { player: TournamentPlayer; size?: number }) {
  const avatar = player.avatarDataUrl || player.avatarUrl || player.avatar || null;
  const initials = String(player.name || "?").trim().split(/\s+/).slice(0, 2).map(part => part.charAt(0)).join("").toUpperCase();
  return <span className="mss-pot-medal" style={{ width: size, height: size }} aria-hidden="true">
    {avatar ? <img src={avatar} alt="" loading="lazy" /> : <span className="mss-pot-medal-fallback">{initials}</span>}
  </span>;
}

/**
 * Chapeaux: direct, one-action editing.
 * - Add a free player to an available slot.
 * - Remove a player to make a free slot.
 * - Replace a player by a free player, or instantly swap with someone in another chapeau.
 * Nothing requires first choosing a destination and then an incumbent.
 */
export default function TournamentGroupDrawEditor({
  players, groupCount, groupCountMode, onGroupCountModeChange, manualGroupCount,
  onManualGroupCountChange, autoPlayersPerGroup, onAutoPlayersPerGroupChange,
  mode, onModeChange, assignments, onAssignmentsChange, pots, onPotsChange,
}: Props) {
  const [pickedInGroup, setPickedInGroup] = React.useState<string | null>(null);
  const [picker, setPicker] = React.useState<Picker | null>(null);
  const [search, setSearch] = React.useState("");
  const [notice, setNotice] = React.useState("");
  const [pickerError, setPickerError] = React.useState("");
  const dialogRef = React.useRef<HTMLDivElement | null>(null);
  const previousFocusRef = React.useRef<HTMLElement | null>(null);

  const count = Math.max(1, Math.min(players.length || 1, groupCount));
  const ratings = React.useMemo(
    () => Object.fromEntries(players.map(p => [p.id, p.rating ?? Number.NaN])),
    [players],
  );
  const capacities = React.useMemo(() => competitionPotCapacities(players.length, count), [players.length, count]);
  const defaultPots = React.useMemo(
    () => createCompetitionPots(players, count, ratings), [players, count, ratings],
  );
  const emptyPots = React.useMemo(
    () => defaultPots.map(pot => ({ ...pot, playerIds: [] as string[] })), [defaultPots],
  );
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

  const availablePlayers = players.filter(player => !assignmentsByPlayer.has(player.id));
  const selectedCount = players.length - availablePlayers.length;
  const groups = assignments && assignments.length === count ? assignments : null;
  const invalid = groups ? validateGroupAssignments(players.map(p => p.id), groups, count) : [];
  const targetPot = picker ? currentPots[picker.potIndex] : null;
  const incumbent = picker?.type === "replace" ? roster.get(picker.playerId) : null;
  const normalizedSearch = search.trim().toLocaleLowerCase();
  const matchesSearch = (player: TournamentPlayer) =>
    !normalizedSearch || player.name.toLocaleLowerCase().includes(normalizedSearch);
  const filteredAvailable = availablePlayers.filter(matchesSearch);
  const filteredAssignedElsewhere = picker?.type === "replace"
    ? players.filter(player => {
      const assignedIndex = assignmentsByPlayer.get(player.id);
      return assignedIndex !== undefined && assignedIndex !== picker.potIndex && matchesSearch(player);
    })
    : [];

  React.useEffect(() => {
    if (!picker || picker.potIndex < currentPots.length) return;
    setPicker(null);
  }, [picker?.potIndex, currentPots.length]);

  React.useEffect(() => {
    if (!picker || typeof document === "undefined") return;
    previousFocusRef.current = document.activeElement as HTMLElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.focus();

    function keyHandler(event: KeyboardEvent) {
      if (event.key === "Escape") setPicker(null);
      if (event.key === "Tab" && dialogRef.current) {
        const tabbable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ));
        if (!tabbable.length) return;
        const first = tabbable[0];
        const last = tabbable[tabbable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault(); last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault(); first.focus();
        }
      }
    }
    document.addEventListener("keydown", keyHandler);
    return () => {
      document.removeEventListener("keydown", keyHandler);
      document.body.style.overflow = previousOverflow;
      previousFocusRef.current?.focus();
    };
  }, [picker !== null]);

  function savePots(next: CompetitionPot[], message?: string) {
    onPotsChange(next);
    onAssignmentsChange(null); // A change in the seeding invalidates the previously prepared draw.
    setPickedInGroup(null);
    setNotice(message || "");
  }

  function openPicker(next: Picker) {
    if (next.type === "add" && currentPots[next.potIndex].playerIds.length >= capacityFor(next.potIndex)) return;
    setPicker(next);
    setSearch("");
    setPickerError("");
  }

  function choosePlayer(candidateId: string) {
    if (!picker || !roster.has(candidateId)) return;
    try {
      const candidate = roster.get(candidateId)!;
      const potName = currentPots[picker.potIndex].name;
      if (picker.type === "add") {
        const next = addPotPlayer(currentPots, candidateId, picker.potIndex, capacityFor(picker.potIndex));
        savePots(next, candidate.name + " ajouté à " + potName + ".");
        setSearch("");
        if (next[picker.potIndex].playerIds.length >= capacityFor(picker.potIndex)) setPicker(null);
      } else {
        const replaced = roster.get(picker.playerId);
        const wasAssigned = assignmentsByPlayer.has(candidateId);
        const next = replacePotPlayer(currentPots, picker.playerId, candidateId);
        savePots(next, replaced?.name + (wasAssigned ? " échangé avec " : " remplacé par ") + candidate.name + ".");
        setPicker(null);
      }
      setPickerError("");
    } catch (error) {
      setPickerError(error instanceof Error ? error.message : "Modification impossible.");
    }
  }

  function removePlayer(playerId: string) {
    try {
      const next = removePotPlayer(currentPots, playerId);
      savePots(next, (roster.get(playerId)?.name || "Joueur") + " retiré du chapeau.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Retrait impossible.");
    }
  }

  function clearPots() {
    if (!window.confirm("Vider les chapeaux pour recommencer la répartition des joueurs ?")) return;
    savePots(currentPots.map(pot => ({ ...pot, playerIds: [] })));
    setPicker(null);
  }

  function draw() {
    if (mode !== "random" && availablePlayers.length > 0) {
      setNotice("Il reste " + availablePlayers.length + " joueur(s) sans chapeau. Attribue-les avant de préparer les poules.");
      return;
    }
    try {
      const result = drawCompetitionGroups(players, count, mode === "manual" ? "by_level" : mode, {
        ratings, pots: mode === "random" ? undefined : currentPots,
      });
      onAssignmentsChange(result.groups);
      setPickedInGroup(null);
      setNotice("");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Tirage impossible.");
    }
  }

  function switchDrawMode(nextMode: GroupDrawMode) {
    if (mode === nextMode) return;
    if (nextMode === "manual") {
      onPotsChange(currentPots.map(pot => ({
        ...pot, playerIds: mode === "random" ? [] : [...pot.playerIds],
      })));
    } else {
      onPotsChange(null);
    }
    onAssignmentsChange(null);
    onModeChange(nextMode);
    setNotice("");
    setPickedInGroup(null);
  }

  function swapInGroup(groupIndex: number, playerId: string) {
    if (!groups) return;
    if (!pickedInGroup || pickedInGroup === playerId) {
      setPickedInGroup(pickedInGroup === playerId ? null : playerId);
      return;
    }
    const source = groups.findIndex(g => g.includes(pickedInGroup));
    if (source < 0 || source === groupIndex) {
      setPickedInGroup(null);
      return;
    }
    const next = groups.map(group => [...group]);
    next[source][next[source].indexOf(pickedInGroup)] = playerId;
    next[groupIndex][next[groupIndex].indexOf(playerId)] = pickedInGroup;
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
          <h3>Chapeaux et composition des poules</h3>
          <p>Choisis les poules, puis ajoute ou remplace directement les joueurs dans les chapeaux.</p>
        </div>
        <span className="mss-pot-summary">{count} chapeaux · {players.length} joueurs</span>
      </header>

      <div className="mss-pot-group-settings" aria-label="Nombre de poules et chapeaux">
        <div className="mss-pot-group-settings-top">
          <div>
            <strong>1. Combien de poules ?</strong>
            <p>Le nombre de chapeaux sera identique au nombre de poules.</p>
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
            <small>{players.length} joueurs → {count} poule{count > 1 ? "s" : ""}</small>
          </label>
        ) : (
          <label className="mss-pot-group-setting-input">
            <span>Nombre de poules</span>
            <select value={count} onChange={event => onManualGroupCountChange(Number(event.target.value))}>
              {Array.from({ length: Math.max(1, Math.floor(players.length / 2)) }, (_, index) => index + 1).map(n =>
                <option key={n} value={n}>{n} poule{n > 1 ? "s" : ""}</option>)}
            </select>
          </label>
        )}
        <div className="mss-pot-capacity-hint">
          {capacities.map((capacity, index) => <span key={index}>Chapeau {index + 1} : {capacity} places</span>)}
        </div>
      </div>

      <div className="mss-pot-stage-heading"><strong>2. Préparer les chapeaux</strong><span>Trois actions : Ajouter · Remplacer · Retirer</span></div>
      <div className="mss-pot-modes" role="group" aria-label="Méthode de tirage">
        {([["random", "Aléatoire"], ["by_level", "Par niveau"], ["manual", "Manuel"]] as const).map(([value, label]) => (
          <button key={value} type="button" aria-pressed={mode === value}
            className={mode === value ? "active" : ""}
            onClick={() => switchDrawMode(value)}>{label}</button>
        ))}
      </div>

      {mode !== "random" && <>
        <div className="mss-pot-section-bar">
          <div>
            <strong>Chapeaux</strong>
            <span className="mss-pot-section-meta">{selectedCount}/{players.length} joueurs attribués</span>
          </div>
          {mode === "manual" && <button className="mss-pot-erase-button" type="button" onClick={clearPots}>Réinitialiser</button>}
        </div>

        <div className="mss-pot-grid">
          {currentPots.map((pot, index) => {
            const full = pot.playerIds.length >= capacityFor(index);
            return <article key={pot.id} className="mss-pot-card">
              <div className="mss-pot-card-head">
                <div>
                  <h4>{pot.name}</h4>
                  <span>{pot.playerIds.length}/{capacityFor(index)} joueur{capacityFor(index) > 1 ? "s" : ""}</span>
                </div>
                <span className={"mss-pot-capacity-state " + (full ? "full" : "")}>{full ? "Complet" : "À compléter"}</span>
              </div>

              <div className="mss-pot-members">
                {pot.playerIds.filter(id => roster.has(id)).map(id => {
                  const player = roster.get(id)!;
                  return <div key={id} className="mss-pot-member mss-pot-simple-member">
                    <Medal player={player} size={38} />
                    <span title={player.name}>{player.name}</span>
                    <div className="mss-pot-inline-actions">
                      <button type="button" onClick={() => openPicker({ type: "replace", potIndex: index, playerId: id })}
                        aria-label={"Remplacer " + player.name} title={"Remplacer " + player.name}>↔ <span>Remplacer</span></button>
                      <button type="button" className="mss-pot-remove-button" onClick={() => removePlayer(id)}
                        aria-label={"Retirer " + player.name} title={"Retirer " + player.name}>×</button>
                    </div>
                  </div>;
                })}
                {pot.playerIds.length === 0 && <div className="mss-pot-no-members">Chapeau vide. Ajoute des joueurs ci-dessous.</div>}
              </div>
              <button type="button" className="mss-pot-card-add" disabled={full || availablePlayers.length === 0}
                onClick={() => openPicker({ type: "add", potIndex: index })}
                aria-label={"Ajouter un joueur au " + pot.name}>
                {full ? "✓ Chapeau complet" : availablePlayers.length ? "＋ Ajouter un joueur" : "Tous les joueurs sont attribués"}
              </button>
            </article>;
          })}
        </div>
        <div className="mss-pot-helper">
          <span>{availablePlayers.length ? availablePlayers.length + " joueur(s) encore disponibles" : "Tous les joueurs sont répartis"}</span>
          <span>Pour échanger deux joueurs : « Remplacer » puis choisir l'autre joueur.</span>
        </div>
      </>}

      <button type="button" className="mss-pot-draw-button" onClick={draw}>
        {groups ? "Refaire le tirage des poules" : "Préparer les poules"}
      </button>

      {groups && <div className="mss-pot-drawn-groups">
        <div className="mss-pot-section-bar">
          <strong>Composition des poules</strong>
          <span>Choisis deux joueurs pour les échanger entre poules.</span>
        </div>
        <div className="mss-pot-groups-grid">
          {groups.map((group, index) => (
            <div className="mss-pot-group-card" key={index}>
              <strong>POULE {groupLetter(index)} <small>· {group.length}</small></strong>
              {group.map(id => (
                <button type="button" key={id} className={pickedInGroup === id ? "selected" : ""}
                  aria-pressed={pickedInGroup === id} onClick={() => swapInGroup(index, id)}>
                  {roster.get(id) ? <Medal player={roster.get(id)!} size={29} /> : null}
                  <span>{roster.get(id)?.name || id}</span>
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>}

      {invalid.length > 0 && <p role="alert" className="mss-pot-warning">{invalid.join(" ")}</p>}
      {notice && <p role="status" className="mss-pot-feedback">{notice}</p>}
    </section>

    {picker && targetPot && typeof document !== "undefined" && createPortal(
      <div className="mss-pot-modal-backdrop" onMouseDown={event => {
        if (event.target === event.currentTarget) setPicker(null);
      }}>
        <div className="mss-pot-modal" role="dialog" aria-modal="true"
          aria-label={picker.type === "add" ? "Ajouter au " + targetPot.name : "Remplacer dans " + targetPot.name}
          ref={dialogRef} tabIndex={-1}>
          <div className="mss-pot-modal-head">
            <div>
              <div className="mss-pot-eyebrow">{picker.type === "add" ? "AJOUTER UN JOUEUR" : "REMPLACER UN JOUEUR"}</div>
              <h3>{targetPot.name}</h3>
              <p>{targetPot.playerIds.length}/{capacityFor(picker.potIndex)} places occupées</p>
            </div>
            <button type="button" className="mss-pot-modal-close" onClick={() => setPicker(null)}
              aria-label="Fermer">✕</button>
          </div>

          {incumbent && <div className="mss-pot-picker-incumbent">
            <Medal player={incumbent} size={40} />
            <span>À remplacer : <strong>{incumbent.name}</strong></span>
          </div>}
          <div className="mss-pot-modal-search">
            <input type="search" value={search} onChange={event => setSearch(event.target.value)}
              placeholder="Rechercher un joueur…" aria-label="Rechercher un joueur" />
            <span>{filteredAvailable.length + filteredAssignedElsewhere.length} choix</span>
          </div>
          {pickerError && <p role="alert" className="mss-pot-warning">{pickerError}</p>}

          <div className="mss-pot-modal-list mss-pot-picker-list">
            <section aria-label="Joueurs disponibles">
              <div className="mss-pot-picker-list-title">
                <strong>Joueurs disponibles</strong>
                <span>{filteredAvailable.length}</span>
              </div>
              {filteredAvailable.length ? filteredAvailable.map(player => (
                <button key={player.id} type="button" className="mss-pot-picker-option"
                  onClick={() => choosePlayer(player.id)}>
                  <Medal player={player} size={39} />
                  <span><strong>{player.name}</strong><small>Sans chapeau</small></span>
                  <b>{picker.type === "add" ? "＋ Ajouter" : "↔ Remplacer"}</b>
                </button>
              )) : <p className="mss-pot-picker-empty">Aucun joueur disponible.</p>}
            </section>
            {picker.type === "replace" && <section aria-label="Joueurs sélectionnés">
              <div className="mss-pot-picker-list-title">
                <strong>Joueurs sélectionnés — autres chapeaux</strong>
                <span>{filteredAssignedElsewhere.length}</span>
              </div>
              {filteredAssignedElsewhere.length ? filteredAssignedElsewhere.map(player => (
                <button key={player.id} type="button" className="mss-pot-picker-option"
                  onClick={() => choosePlayer(player.id)}>
                  <Medal player={player} size={39} />
                  <span><strong>{player.name}</strong><small>{currentPots[assignmentsByPlayer.get(player.id)!]?.name}</small></span>
                  <b>↔ Échanger</b>
                </button>
              )) : <p className="mss-pot-picker-empty">Aucun autre joueur correspondant.</p>}
            </section>}
          </div>
          <div className="mss-pot-modal-footer">
            <div>{picker.type === "replace" ? "Choisir un joueur applique immédiatement le remplacement ou l'échange." : "Choisis les joueurs à ajouter ; la liste se met à jour."}</div>
            <button type="button" onClick={() => setPicker(null)}>Terminé</button>
          </div>
        </div>
      </div>,
      document.body,
    )}
  </>;
}
