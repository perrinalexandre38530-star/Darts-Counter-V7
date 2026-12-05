import React from "react";
import { createPortal } from "react-dom";
import {
  createCompetitionPots, competitionPotCapacities, drawCompetitionGroups,
  validateGroupAssignments, type GroupDrawMode, type CompetitionPot,
} from "../../lib/tournaments/groupDraw";
import { addPotPlayer, removePotPlayer, replacePotPlayer } from "../../lib/tournaments/potAssignments";
import { editCompetitionGroup } from "../../lib/tournaments/groupEdits";
import type { TournamentPlayer } from "../../lib/tournaments/types";
import "./TournamentGroupDrawEditor.css";

type Props = {
  players: TournamentPlayer[];
  groupCount: number;
  accent?: string;
  phase?: "all" | "setup" | "hats" | "groups";
  levelPotsEnabled: boolean | null;
  ratingsLoading?: boolean;
  onLevelPotsEnabledChange: (enabled: boolean) => void;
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

function Medal({ player, size = 39 }: { player: TournamentPlayer; size?: number }) {
  const avatar = player.avatarDataUrl || player.avatarUrl || player.avatar || null;
  const initials = String(player.name || "?").trim().split(/\s+/).slice(0, 2).map(p => p[0]).join("").toUpperCase();
  return <span className="mss-pot-medal" style={{ width: size, height: size }} aria-hidden="true">
    {avatar ? <img src={avatar} alt="" loading="lazy" /> : <span className="mss-pot-medal-fallback">{initials}</span>}
  </span>;
}

/** Simple seed draw: card actions + a single-step player picker. */
export default function TournamentGroupDrawEditor({
  players, groupCount, accent = "#ff7fe2", phase = "all", levelPotsEnabled, ratingsLoading = false, onLevelPotsEnabledChange,
  groupCountMode, onGroupCountModeChange,
  manualGroupCount, onManualGroupCountChange, autoPlayersPerGroup, onAutoPlayersPerGroupChange,
  mode, onModeChange, assignments, onAssignmentsChange, pots, onPotsChange,
}: Props) {
  const count = Math.max(1, Math.min(players.length || 1, groupCount));
  const ratings = React.useMemo(
    () => Object.fromEntries(players.map(p => [p.id, p.rating ?? Number.NaN])),
    [players],
  );
  const capacities = React.useMemo(() => competitionPotCapacities(players.length, count), [players.length, count]);
  const defaultPots = React.useMemo(() => createCompetitionPots(players, count, ratings), [players, count, ratings]);
  const emptyPots = React.useMemo(() => defaultPots.map(p => ({ ...p, playerIds: [] as string[] })), [defaultPots]);
  const currentPots = pots?.length === count ? pots : mode === "manual" ? emptyPots : defaultPots;
  const roster = React.useMemo(() => new Map(players.map(p => [p.id, p])), [players]);
  const assignedTo = React.useMemo(() => {
    const map = new Map<string, number>();
    currentPots.forEach((pot, index) => pot.playerIds.forEach(id => {
      if (roster.has(id)) map.set(id, index);
    }));
    return map;
  }, [currentPots, roster]);
  const available = players.filter(p => !assignedTo.has(p.id));
  const selected = players.length - available.length;
  const groups = assignments && assignments.length === count ? assignments : null;
  const invalid = groups ? validateGroupAssignments(players.map(p => p.id), groups, count, levelPotsEnabled ? currentPots : null) : [];
  const incompatiblePots = levelPotsEnabled && capacities.some(size => size > count);
  const [panel, setPanel] = React.useState<"setup" | "hats" | "groups">("setup");
  const activePanel = phase === "all" ? panel : phase;

  const [dialog, setDialog] = React.useState<{ potIndex: number; replaceId: string | null } | null>(null);
  const [expandedPot, setExpandedPot] = React.useState<number | null>(null);
  const [expandedGroup, setExpandedGroup] = React.useState<number | null>(null);
  const [groupDialog, setGroupDialog] = React.useState<{ groupIndex: number; replaceId: string | null } | null>(null);
  const [search, setSearch] = React.useState("");
  const [notice, setNotice] = React.useState("");
  const [dialogError, setDialogError] = React.useState("");

  const dialogRef = React.useRef<HTMLDivElement | null>(null);
  const previousFocus = React.useRef<HTMLElement | null>(null);
  const targetPot = dialog ? currentPots[dialog.potIndex] : null;
  const activePot = expandedPot !== null ? currentPots[expandedPot] : null;
  const activeGroup = expandedGroup !== null && groups ? groups[expandedGroup] : null;
  const potPalette = { "--mss-pot-accent": accent, "--mss-pot-accent-light": accent + "44", "--mss-pot-accent-soft": accent + "15" } as React.CSSProperties;
  const targetGroup = groupDialog && groups ? groups[groupDialog.groupIndex] : null;
  const groupReplacing = groupDialog?.replaceId ? roster.get(groupDialog.replaceId) : null;
  const availableForGroups = groups ? players.filter(p => !groups.some(group => group.includes(p.id))) : [];
  const replacing = dialog?.replaceId ? roster.get(dialog.replaceId) : null;
  const candidates = React.useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return players.filter(p => {
      if (p.id === dialog?.replaceId) return false;
      if (!dialog?.replaceId && assignedTo.has(p.id)) return false;
      if (dialog?.replaceId && assignedTo.get(p.id) === dialog.potIndex) return false;
      return !query || p.name.toLocaleLowerCase().includes(query);
    });
  }, [players, search, dialog, assignedTo]);

  React.useEffect(() => {
    if ((!dialog && !groupDialog && expandedPot === null && expandedGroup === null) || typeof document === "undefined") return;
    previousFocus.current = document.activeElement as HTMLElement;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.focus();
    function keyHandler(ev: KeyboardEvent) {
      if (ev.key === "Escape") { setDialog(null); setGroupDialog(null); setExpandedPot(null); setExpandedGroup(null); }
      if (ev.key !== "Tab" || !dialogRef.current) return;
      const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ));
      if (!focusable.length) return;
      if (ev.shiftKey && document.activeElement === focusable[0]) {
        ev.preventDefault(); focusable[focusable.length - 1].focus();
      } else if (!ev.shiftKey && document.activeElement === focusable[focusable.length - 1]) {
        ev.preventDefault(); focusable[0].focus();
      }
    }
    document.addEventListener("keydown", keyHandler);
    return () => {
      document.removeEventListener("keydown", keyHandler);
      document.body.style.overflow = oldOverflow;
      previousFocus.current?.focus();
    };
  }, [dialog !== null, groupDialog !== null, expandedPot !== null, expandedGroup !== null]);

  function openPicker(potIndex: number, replaceId: string | null = null) {
    setExpandedPot(null);
    setDialog({ potIndex, replaceId });
    setSearch("");
    setDialogError("");
  }

  function commitPots(next: CompetitionPot[]) {
    onPotsChange(next);
    // Once an organizer edits the default seeded/random allocation, honor their custom hats.
    if (mode !== "manual") onModeChange("manual");
    onAssignmentsChange(null); // Draw must be recalculated after any roster change.
    setNotice("");
  }

  function removePlayer(id: string) {
    try {
      commitPots(removePotPlayer(currentPots, id));
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Impossible de retirer le joueur.");
    }
  }

  function selectCandidate(candidateId: string) {
    if (!dialog) return;
    try {
      const updated = dialog.replaceId
        ? replacePotPlayer(currentPots, dialog.replaceId, candidateId)
        : addPotPlayer(currentPots, candidateId, dialog.potIndex, capacities[dialog.potIndex]);
      commitPots(updated);
      setDialog(null);
    } catch (error) {
      setDialogError(error instanceof Error ? error.message : "Modification impossible.");
    }
  }

  function clearPots() {
    if (!window.confirm("Vider tous les chapeaux ?")) return;
    commitPots(currentPots.map(p => ({ ...p, playerIds: [] })));
  }

  function createDraw() {
    if (levelPotsEnabled === null) {
      setNotice("Choisis d'abord si tu souhaites utiliser des chapeaux de niveau.");
      return;
    }
    if (levelPotsEnabled && incompatiblePots) {
      setNotice(`Un chapeau comporte plus de joueurs que le nombre de poules. Choisis au moins ${Math.ceil(Math.sqrt(players.length))} poules, ou désactive les chapeaux de niveau.`);
      return;
    }
    if (levelPotsEnabled && (available.length || currentPots.some((p, index) => p.playerIds.length !== capacities[index]))) {
      setNotice("Tous les joueurs doivent être répartis dans les chapeaux, sans dépasser leur capacité.");
      return;
    }
    try {
      const result = drawCompetitionGroups(players, count, levelPotsEnabled ? "by_level" : "random", {
        ratings, pots: levelPotsEnabled ? currentPots : undefined,
      });
      if (levelPotsEnabled) onPotsChange(currentPots);
      else onPotsChange(null);
      onAssignmentsChange(result.groups);
      setNotice("");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Tirage impossible.");
    }
  }

  function createManualGroups() {
    if (groups && !window.confirm("Recommencer la composition manuelle ? Les poules déjà créées seront vidées.")) return;
    if (levelPotsEnabled === null) {
      setNotice("Choisis d’abord si tu veux utiliser les chapeaux.");
      return;
    }
    if (levelPotsEnabled && (incompatiblePots || available.length ||
        currentPots.some((pot, index) => pot.playerIds.length !== capacities[index]))) {
      setNotice("Les chapeaux doivent être complets et compatibles avant de composer manuellement les poules.");
      return;
    }
    if (levelPotsEnabled) onPotsChange(currentPots);
    onAssignmentsChange(Array.from({ length: count }, () => [] as string[]));
    onModeChange("manual");
    setExpandedGroup(null);
    setNotice("Choisis une poule pour y ajouter les joueurs. Les chapeaux restent respectés.");
  }

  function applyGroupEdit(action: { kind: "remove"; playerId: string } |
                            { kind: "add"; playerId: string; groupIndex: number } |
                            { kind: "replace"; incumbentId: string; candidateId: string }) {
    if (!groups) return;
    try {
      const updated = editCompetitionGroup(groups, action, {
        playerIds: players.map(p => p.id), pots: levelPotsEnabled ? currentPots : null,
      });
      onAssignmentsChange(updated);
      onModeChange("manual");
      setGroupDialog(null);
      setNotice("");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Modification de poule refusée.");
    }
  }

  function openGroupPicker(groupIndex: number, replaceId: string | null = null) {
    setExpandedGroup(null);
    setGroupDialog({ groupIndex, replaceId });
    setSearch("");
    setDialogError("");
  }

  const groupCandidates = groupDialog && groups
    ? players.filter(p => {
      if (p.id === groupDialog.replaceId) return false;
      if (!groupDialog.replaceId && groups.some(g => g.includes(p.id))) return false;
      if (groupDialog.replaceId && groups[groupDialog.groupIndex].includes(p.id)) return false;
      if (search.trim() && !p.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())) return false;
      try {
        editCompetitionGroup(groups, groupDialog.replaceId
          ? { kind: "replace", incumbentId: groupDialog.replaceId, candidateId: p.id }
          : { kind: "add", playerId: p.id, groupIndex: groupDialog.groupIndex },
          { playerIds: players.map(item => item.id), pots: levelPotsEnabled ? currentPots : null });
        return true;
      } catch { return false; }
    })
    : [];

  if (players.length < 2) return <section className="mss-pot-editor mss-pot-editor-empty">Sélectionne au moins deux participants pour préparer les chapeaux.</section>;

  return <>

    <section className="mss-pot-editor mss-pot-editor-simple mss-pot-editor-stepped" style={potPalette}
      aria-label="Configuration des chapeaux et des poules">
      {phase === "all" && <nav className="mss-pot-step-tabs" aria-label="Étapes du tirage">
        <button type="button" className={activePanel === "setup" ? "active" : ""}
          onClick={() => setPanel("setup")}><span>◫</span> Configuration</button>
        {levelPotsEnabled && <button type="button" className={activePanel === "hats" ? "active" : ""}
          onClick={() => setPanel("hats")}><span>♙</span> Chapeaux</button>}
        <button type="button" className={activePanel === "groups" ? "active" : ""}
          onClick={() => setPanel("groups")}><span>⊞</span> Poules</button>
      </nav>}

      {activePanel === "setup" && <>
        <header className="mss-pot-header mss-pot-compact-header">
          <div><div className="mss-pot-eyebrow">ORGANISATION · ÉTAPE 1</div>
            <h3>Créer les poules</h3></div>
          <span className="mss-pot-summary">{players.length} joueurs · {count} poules</span>
        </header>
        <div className="mss-pot-group-settings" aria-label="Choisir le nombre de poules">
          <div className="mss-pot-group-settings-top"><strong>Combien de poules ?</strong>
            <span className="mss-pot-group-count">{count} poules</span></div>
          <div className="mss-pot-modes" role="group" aria-label="Mode de calcul du nombre de poules">
            <button type="button" className={groupCountMode === "auto" ? "active" : ""}
              aria-pressed={groupCountMode === "auto"} onClick={() => onGroupCountModeChange("auto")}>◈ Automatique</button>
            <button type="button" className={groupCountMode === "manual" ? "active" : ""}
              aria-pressed={groupCountMode === "manual"} onClick={() => onGroupCountModeChange("manual")}>☷ Manuel</button>
          </div>
          <label className="mss-pot-group-setting-input">
            <span>{groupCountMode === "auto" ? "Joueurs par poule" : "Nombre de poules"}</span>
            {groupCountMode === "auto"
              ? <select value={autoPlayersPerGroup} onChange={ev => onAutoPlayersPerGroupChange(Number(ev.target.value))}>
                  {[2,3,4,5,6,7,8,10,12,16].map(n => <option value={n} key={n}>{n}</option>)}
                </select>
              : <select value={count} onChange={ev => onManualGroupCountChange(Number(ev.target.value))}>
                  {Array.from({ length: Math.max(1, Math.floor(players.length / 2)) }, (_, i) => i + 1).map(n =>
                    <option value={n} key={n}>{n} poule{n > 1 ? "s" : ""}</option>)}
                </select>}
          </label>
        </div>
        <div className="mss-pot-seeding-choice">
          <strong>Souhaites-tu utiliser des chapeaux de niveau ?</strong>
          <p>Oui : répartition des têtes de série, avec au maximum un joueur de chaque chapeau par poule. Non : tirage libre.</p>
          <div className="mss-pot-modes" role="group" aria-label="Utiliser des chapeaux de niveau">
            <button type="button" aria-pressed={levelPotsEnabled === true}
              className={levelPotsEnabled === true ? "active" : ""}
              onClick={() => onLevelPotsEnabledChange(true)}>✓ Oui, chapeaux de niveau</button>
            <button type="button" aria-pressed={levelPotsEnabled === false}
              className={levelPotsEnabled === false ? "active" : ""}
              onClick={() => onLevelPotsEnabledChange(false)}>Non, tirage libre</button>
          </div>
          {incompatiblePots && <p className="mss-pot-warning" role="alert">
            Ce nombre de poules ne permet pas un joueur maximum par chapeau dans chaque poule.
            Passe à au moins {Math.ceil(Math.sqrt(players.length))} poules, ou choisis un tirage libre.
          </p>}
        </div>
        {phase === "all" && <button type="button" className="mss-pot-stage-next"
          disabled={levelPotsEnabled === null || !!incompatiblePots}
          onClick={() => setPanel(levelPotsEnabled ? "hats" : "groups")}>Étape suivante <span aria-hidden>→</span></button>}
      </>}

      {activePanel === "hats" && levelPotsEnabled && <>
        <header className="mss-pot-header mss-pot-compact-header">
          <div><div className="mss-pot-eyebrow">TÊTES DE SÉRIE · ÉTAPE 2</div>
            <h3>Chapeaux</h3></div>
          <span className="mss-pot-summary">{selected}/{players.length} affectés · {count} chapeaux</span>
        </header>
        <div className="mss-pot-modes mss-pot-seeding-modes" role="group" aria-label="Répartition des chapeaux">
          <button type="button" aria-pressed={mode === "by_level"}
            className={mode === "by_level" ? "active" : ""}
            onClick={() => { onPotsChange(null); onModeChange("by_level"); onAssignmentsChange(null); }}>
            Par niveau
          </button>
          <button type="button" aria-pressed={mode === "manual"}
            className={mode === "manual" ? "active" : ""}
            onClick={() => { onPotsChange(currentPots.map(p => ({ ...p, playerIds: [...p.playerIds] }))); onModeChange("manual"); }}>
            Ajuster manuellement
          </button>
        </div>
        <p className="mss-pot-ratings-note" role="status">{ratingsLoading ? "Chargement des statistiques X01 réelles… La répartition définitive se mettra à jour après le calcul." : "Par niveau : moyenne X01 sur 3 fléchettes issue des parties enregistrées ; bots classés selon leur difficulté. Les profils sans historique X01 restent non classés et passent après les joueurs évalués."}</p>
        <div className="mss-pot-grid">
          {currentPots.map((pot, index) => (
            <article key={pot.id} className="mss-pot-card mss-pot-card-openable"
              role="button" tabIndex={0} aria-label={`Ouvrir ${pot.name}`}
              onClick={() => setExpandedPot(index)}
              onKeyDown={event => {
                if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
                  event.preventDefault(); setExpandedPot(index);
                }
              }}>
              <div className="mss-pot-card-head">
                <div><h4>{pot.name}</h4><span>{pot.playerIds.length}/{capacities[index]} joueurs</span></div>
                <button type="button" className="mss-pot-edit-button"
                  aria-label={`Modifier ${pot.name} dans une fenêtre`}
                  onClick={event => {event.stopPropagation();setExpandedPot(index);}}>✎</button>
              </div>
              <div className="mss-pot-avatar-strip">
                {pot.playerIds.filter(id => roster.has(id)).map(id => <span title={`${roster.get(id)?.name} · ${Number(roster.get(id)?.rating) > 0 ? `Moyenne ${Number(roster.get(id)?.rating).toFixed(1)}` : "Non classé (aucune performance connue)"}`} key={id}>
                  <Medal player={roster.get(id)!} size={34} />
                </span>)}
                {pot.playerIds.length === 0 && <span className="mss-pot-strip-empty">Chapeau vide</span>}
              </div>
            </article>
          ))}
        </div>
        <div className="mss-pot-helper">
          <span>{available.length ? `${available.length} joueur(s) disponibles` : "Tous les chapeaux sont remplis"}</span>
          {mode === "manual" && <button type="button" onClick={clearPots}>Vider les chapeaux</button>}
        </div>
        {phase === "all" && <button type="button" className="mss-pot-stage-next"
          onClick={() => setPanel("groups")}>Voir les poules <span aria-hidden>→</span></button>}
      </>}

      {activePanel === "groups" && <>
        <header className="mss-pot-header mss-pot-compact-header">
          <div><div className="mss-pot-eyebrow">TIRAGE · ÉTAPE {levelPotsEnabled ? "3" : "2"}</div>
            <h3>Composition des poules</h3>
            <p>{levelPotsEnabled
              ? "Un seul joueur par chapeau dans chaque poule, y compris après un échange."
              : "Tirage libre, modifiable joueur par joueur."}</p>
          </div>
          <span className="mss-pot-summary">{count} poules · {players.length} joueurs</span>
        </header>
        {!groups && <div className="mss-pot-no-draw">
          <span aria-hidden>⊞</span>
          <strong>Choisis comment composer les poules</strong>
          <p>Les chapeaux seront respectés si tu les as activés.</p>
        </div>}
        <div className="mss-pot-draw-choices">
          <button type="button" className="mss-pot-draw-button" onClick={createDraw}>
            {groups ? "↻ Refaire le tirage automatique" : "Tirage automatique"}
          </button>
          <button type="button" className="mss-pot-manual-button" onClick={createManualGroups}>
            {groups ? "✎ Recommencer manuellement" : "✎ Composer manuellement"}
          </button>
        </div>
        {groups && <div className="mss-pot-drawn-groups">
          <div className="mss-pot-section-bar">
            <strong>Composition des poules</strong>
            <span>{availableForGroups.length ? `${availableForGroups.length} joueur(s) à placer` : "Tous les joueurs sont placés"}</span>
          </div>
          <div className="mss-pot-groups-grid">{groups.map((group,index) => (
            <article className="mss-pot-group-card mss-pot-card-openable" key={index}
              role="button" tabIndex={0} aria-label={`Ouvrir la poule ${String.fromCharCode(65+index)}`}
              onClick={() => setExpandedGroup(index)}
              onKeyDown={event => {
                if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
                  event.preventDefault(); setExpandedGroup(index);
                }
              }}>
              <div className="mss-pot-group-head">
                <strong>POULE {String.fromCharCode(65+index)} <small>· {group.length}</small></strong>
                <button type="button" aria-label={`Modifier la poule ${String.fromCharCode(65+index)}`}
                  onClick={event => {event.stopPropagation();setExpandedGroup(index);}}>✎</button>
              </div>
              <div className="mss-pot-avatar-strip">
                {group.map(id => roster.get(id) ? <span key={id} title={roster.get(id)?.name}>
                  <Medal player={roster.get(id)!} size={34}/>
                </span> : null)}
                {group.length === 0 && <span className="mss-pot-strip-empty">Sélectionne pour ajouter des joueurs</span>}
              </div>
            </article>
          ))}</div>
        </div>}
        {groups && invalid.length === 0 && <div className="mss-pot-draw-valid">✓ Poules équilibrées et valides</div>}
        {groups && invalid.length > 0 && <div className="mss-pot-draw-info" role="status">
          Composition incomplète ou incorrecte : {invalid[0]}
        </div>}
      </>}

      {notice && <p role="alert" className="mss-pot-warning">{notice}</p>}
    </section>

    {activePot && expandedPot !== null && typeof document !== "undefined" && createPortal(
      <div className="mss-pot-modal-backdrop" style={potPalette} onMouseDown={event => {
        if (event.target === event.currentTarget) setExpandedPot(null);
      }}>
        <div ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true"
          className="mss-pot-modal mss-pot-edit-dialog" aria-label={`Modifier ${activePot.name}`}>
          <div className="mss-pot-modal-head">
            <div><div className="mss-pot-eyebrow">CHAPEAU DE NIVEAU</div>
              <h3>{activePot.name}</h3>
              <p>{activePot.playerIds.length}/{capacities[expandedPot]} joueurs</p></div>
            <button type="button" className="mss-pot-modal-close" onClick={() => setExpandedPot(null)} aria-label="Fermer">✕</button>
          </div>
          <div className="mss-pot-edit-members">
            {activePot.playerIds.filter(id => roster.has(id)).map(id => {
              const player = roster.get(id)!;
              return <div key={id} className="mss-pot-member mss-pot-member-editable">
                <Medal player={player} size={39}/>
                <span className="mss-pot-member-name">{player.name}</span>
                <button type="button" className="mss-pot-replace-button" title="Remplacer"
                  aria-label={`Remplacer ${player.name}`} onClick={() => openPicker(expandedPot,id)}>✎</button>
                <button type="button" className="mss-pot-remove-button" title="Retirer"
                  aria-label={`Retirer ${player.name}`} onClick={() => removePlayer(id)}>×</button>
              </div>;
            })}
            {activePot.playerIds.length < capacities[expandedPot] &&
              <button type="button" className="mss-pot-card-add" onClick={() => openPicker(expandedPot)}>
                ＋ Ajouter un joueur
              </button>}
          </div>
          <div className="mss-pot-modal-footer">
            <span>Les autres chapeaux restent visibles et ne bougent pas.</span>
            <button type="button" onClick={() => setExpandedPot(null)}>Terminé</button>
          </div>
        </div>
      </div>, document.body,
    )}

    {activeGroup && expandedGroup !== null && groups && typeof document !== "undefined" && createPortal(
      <div className="mss-pot-modal-backdrop" style={potPalette} onMouseDown={event => {
        if (event.target === event.currentTarget) setExpandedGroup(null);
      }}>
        <div ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true"
          className="mss-pot-modal mss-pot-edit-dialog" aria-label={`Modifier la poule ${String.fromCharCode(65+expandedGroup)}`}>
          <div className="mss-pot-modal-head">
            <div><div className="mss-pot-eyebrow">COMPOSITION MANUELLE</div>
              <h3>Poule {String.fromCharCode(65+expandedGroup)}</h3>
              <p>{activeGroup.length} joueur(s) · {levelPotsEnabled ? "Un par chapeau maximum" : "Répartition libre"}</p></div>
            <button type="button" className="mss-pot-modal-close" onClick={() => setExpandedGroup(null)} aria-label="Fermer">✕</button>
          </div>
          <div className="mss-pot-edit-members">
            {activeGroup.map(id => {
              const player=roster.get(id);
              return <div className="mss-pot-member mss-pot-member-editable" key={id}>
                {player && <Medal player={player} size={39}/>}
                <span className="mss-pot-member-name">{player?.name || id}</span>
                <button type="button" className="mss-pot-replace-button" title="Remplacer"
                  aria-label={`Remplacer ${player?.name || id}`} onClick={() => openGroupPicker(expandedGroup,id)}>✎</button>
                <button type="button" className="mss-pot-remove-button" title="Retirer"
                  aria-label={`Retirer ${player?.name || id}`}
                  onClick={() => applyGroupEdit({kind:"remove",playerId:id})}>×</button>
              </div>;
            })}
            {activeGroup.length < Math.ceil(players.length/count) &&
              <button type="button" className="mss-pot-card-add" onClick={() => openGroupPicker(expandedGroup)}>
                ＋ Ajouter un joueur disponible
              </button>}
            {availableForGroups.length === 0 && activeGroup.length === 0 &&
              <p className="mss-pot-no-results">Tous les joueurs sont dans d'autres poules. Remplace un joueur pour l'échanger.</p>}
          </div>
          <div className="mss-pot-modal-footer">
            <span>{availableForGroups.length} joueur(s) encore disponibles.</span>
            <button type="button" onClick={() => setExpandedGroup(null)}>Terminé</button>
          </div>
        </div>
      </div>, document.body,
    )}

    {dialog && targetPot && typeof document !== "undefined" && createPortal(
      <div className="mss-pot-modal-backdrop" style={potPalette} onMouseDown={ev => { if (ev.target === ev.currentTarget) setDialog(null); }}>
        <div className="mss-pot-modal mss-pot-picker" role="dialog" aria-modal="true"
          aria-label={replacing ? `Remplacer ${replacing.name}` : `Ajouter dans ${targetPot.name}`}
          ref={dialogRef} tabIndex={-1}>
          <div className="mss-pot-modal-head">
            <div>
              <div className="mss-pot-eyebrow">{replacing ? "REMPLACER UN JOUEUR" : "AJOUTER UN JOUEUR"}</div>
              <h3>{replacing ? replacing.name : targetPot.name}</h3>
              <p>{replacing
                ? "Choisis son remplaçant : disponible ou dans un autre chapeau."
                : `Choisis un joueur disponible pour ${targetPot.name}.`}</p>
            </div>
            <button type="button" className="mss-pot-modal-close" onClick={() => setDialog(null)} aria-label="Fermer">✕</button>
          </div>
          <div className="mss-pot-modal-search">
            <input type="search" value={search} onChange={ev => setSearch(ev.target.value)}
              placeholder="Rechercher un joueur…" aria-label="Rechercher un joueur" />
            <span>{candidates.length} joueurs</span>
          </div>
          {dialogError && <p className="mss-pot-warning" role="alert" style={{ margin: "0 20px 10px" }}>{dialogError}</p>}
          <div className="mss-pot-modal-list" role="list">
            {candidates.length === 0 && <p className="mss-pot-no-results">{replacing
              ? "Aucun autre joueur n'est disponible."
              : "Aucun joueur disponible. Utilise « Remplacer » sur un joueur du chapeau."}</p>}
            {candidates.map(player => {
              const assignedIndex = assignedTo.get(player.id);
              return <button key={player.id} type="button" className="mss-pot-simple-option"
                onClick={() => selectCandidate(player.id)}
                aria-label={`${replacing ? "Remplacer par" : "Ajouter"} ${player.name}${assignedIndex !== undefined ? `, actuellement dans ${currentPots[assignedIndex].name}` : ""}`}>
                <Medal player={player} size={44} />
                <span className="mss-pot-simple-option-name"><strong>{player.name}</strong>
                  <small>{assignedIndex !== undefined ? `${currentPots[assignedIndex].name} · échange` : "Disponible"}</small></span>
                <span className="mss-pot-simple-option-action">{assignedIndex !== undefined ? "↔ Échanger" : replacing ? "Remplacer" : "＋ Ajouter"}</span>
              </button>;
            })}
          </div>
          <div className="mss-pot-modal-footer">
            <div>{replacing ? "Le joueur remplacé sera disponible, ou échangé s’il est déjà dans un autre chapeau." : `${targetPot.playerIds.length}/${capacities[dialog.potIndex]} joueurs`}</div>
            <button type="button" onClick={() => setDialog(null)}>Fermer</button>
          </div>
        </div>
      </div>, document.body,
    )}

    {groupDialog && targetGroup && groups && typeof document !== "undefined" && createPortal(
      <div className="mss-pot-modal-backdrop" style={potPalette} onMouseDown={ev => {
        if (ev.target === ev.currentTarget) setGroupDialog(null);
      }}>
        <div className="mss-pot-modal mss-pot-picker" role="dialog" aria-modal="true" tabIndex={-1}
          ref={dialogRef} aria-label={groupReplacing ? `Remplacer ${groupReplacing.name}` : "Ajouter un joueur à la poule"}>
          <div className="mss-pot-modal-head">
            <div><div className="mss-pot-eyebrow">POULE ${String.fromCharCode(65 + groupDialog.groupIndex)}</div>
              <h3>{groupReplacing ? `Remplacer ${groupReplacing.name}` : "Ajouter un joueur"}</h3>
              <p>{levelPotsEnabled
                ? "Seuls les échanges respectant un joueur maximum par chapeau sont proposés."
                : "Choisis un joueur : le remplacement ou l'échange est immédiat."}</p>
            </div>
            <button type="button" className="mss-pot-modal-close" onClick={() => setGroupDialog(null)}
              aria-label="Fermer">✕</button>
          </div>
          <div className="mss-pot-modal-search">
            <input type="search" value={search} onChange={ev => setSearch(ev.target.value)}
              placeholder="Rechercher un joueur…" aria-label="Rechercher un joueur" />
            <span>{groupCandidates.length} choix</span>
          </div>
          <div className="mss-pot-modal-list" role="list">
            {groupCandidates.length === 0 && <p className="mss-pot-no-results">
              Aucun échange compatible. {levelPotsEnabled
                ? "Deux joueurs d'un même chapeau ne peuvent jamais être placés dans la même poule."
                : "Tous les joueurs sont déjà dans cette poule, ou aucune place n'est disponible."}
            </p>}
            {groupCandidates.map(player => {
              const from = groups.findIndex(g => g.includes(player.id));
              const seed = levelPotsEnabled ? currentPots.find(pot => pot.playerIds.includes(player.id))?.name : null;
              return <button type="button" key={player.id} className="mss-pot-simple-option"
                onClick={() => applyGroupEdit(groupDialog.replaceId
                  ? {kind:"replace",incumbentId:groupDialog.replaceId,candidateId:player.id}
                  : {kind:"add",playerId:player.id,groupIndex:groupDialog.groupIndex})}>
                <Medal player={player} size={42}/>
                <span className="mss-pot-simple-option-name"><strong>{player.name}</strong>
                  <small>{from >= 0 ? `Poule ${String.fromCharCode(65+from)}` : "Disponible"}
                    {seed ? ` · ${seed}` : ""}</small>
                </span>
                <span className="mss-pot-simple-option-action">{from >= 0 ? "↔ Échanger" : groupReplacing ? "Remplacer" : "＋ Ajouter"}</span>
              </button>;
            })}
          </div>
          <div className="mss-pot-modal-footer">
            <div>Un clic suffit pour effectuer la modification.</div>
            <button type="button" onClick={() => setGroupDialog(null)}>Fermer</button>
          </div>
        </div>
      </div>, document.body,
    )}
  </>;
}
