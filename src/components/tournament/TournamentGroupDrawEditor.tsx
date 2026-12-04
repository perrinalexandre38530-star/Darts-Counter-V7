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
  phase?: "all" | "setup" | "hats" | "groups";
  levelPotsEnabled: boolean | null;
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
  players, groupCount, phase = "all", levelPotsEnabled, onLevelPotsEnabledChange,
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
  const [expandedPot, setExpandedPot] = React.useState<number | null>(0);
  const [expandedGroup, setExpandedGroup] = React.useState<number | null>(0);
  const [groupDialog, setGroupDialog] = React.useState<{ groupIndex: number; replaceId: string | null } | null>(null);
  const [search, setSearch] = React.useState("");
  const [notice, setNotice] = React.useState("");
  const [dialogError, setDialogError] = React.useState("");

  const dialogRef = React.useRef<HTMLDivElement | null>(null);
  const previousFocus = React.useRef<HTMLElement | null>(null);
  const targetPot = dialog ? currentPots[dialog.potIndex] : null;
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
    if ((!dialog && !groupDialog) || typeof document === "undefined") return;
    previousFocus.current = document.activeElement as HTMLElement;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.focus();
    function keyHandler(ev: KeyboardEvent) {
      if (ev.key === "Escape") { setDialog(null); setGroupDialog(null); }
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
  }, [dialog !== null, groupDialog !== null]);

  function openPicker(potIndex: number, replaceId: string | null = null) {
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

    <section className="mss-pot-editor mss-pot-editor-simple mss-pot-editor-stepped"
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
        <div className="mss-pot-grid">
          {currentPots.map((pot, index) => (
            <article key={pot.id} className="mss-pot-card">
              <div className="mss-pot-card-head">
                <div><h4>{pot.name}</h4><span>{pot.playerIds.length}/{capacities[index]} joueurs</span></div>
                <button type="button" className="mss-pot-edit-button"
                  aria-expanded={expandedPot === index}
                  aria-label={`${expandedPot === index ? "Masquer" : "Modifier"} ${pot.name}`}
                  onClick={() => setExpandedPot(expandedPot === index ? null : index)}>
                  {expandedPot === index ? "✓" : "✎"}
                </button>
              </div>
              {expandedPot !== index && <div className="mss-pot-avatar-strip">
                {pot.playerIds.filter(id => roster.has(id)).map(id => <span title={roster.get(id)?.name} key={id}>
                  <Medal player={roster.get(id)!} size={34} />
                </span>)}
                {pot.playerIds.length === 0 && <span className="mss-pot-strip-empty">Vide</span>}
              </div>}
              {expandedPot === index && <div className="mss-pot-members">
                {pot.playerIds.filter(id => roster.has(id)).map(id => {
                  const player = roster.get(id)!;
                  return <div key={id} className="mss-pot-member mss-pot-member-editable">
                    <Medal player={player} />
                    <span className="mss-pot-member-name">{player.name}</span>
                    <button type="button" className="mss-pot-replace-button" aria-label={`Remplacer ${player.name}`}
                      title="Remplacer" onClick={() => openPicker(index, id)}>✎</button>
                    <button type="button" className="mss-pot-remove-button" aria-label={`Retirer ${player.name}`}
                      title="Retirer ce joueur" onClick={() => removePlayer(id)}>×</button>
                  </div>;
                })}
                {pot.playerIds.length === 0 && <div className="mss-pot-no-members">Chapeau vide.</div>}
                {pot.playerIds.length < capacities[index] && <button type="button" className="mss-pot-card-add"
                  onClick={() => openPicker(index)}>＋ Ajouter un joueur</button>}
              </div>}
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
          <strong>Prêt à répartir les joueurs</strong>
          <p>{levelPotsEnabled ? "Les chapeaux seront respectés." : "Répartition équilibrée et aléatoire."}</p>
        </div>}
        <button type="button" className="mss-pot-draw-button" onClick={createDraw}>
          {groups ? "↻ Refaire le tirage" : "Lancer le tirage"}
        </button>
        {groups && <div className="mss-pot-drawn-groups">
          <div className="mss-pot-section-bar">
            <strong>Modifier les poules</strong>
            <span>{availableForGroups.length ? `${availableForGroups.length} joueur(s) à placer` : "Tous les joueurs sont placés"}</span>
          </div>
          <div className="mss-pot-groups-grid">{groups.map((group,index) => (
            <article className="mss-pot-group-card" key={index}>
              <div className="mss-pot-group-head">
                <strong>POULE {String.fromCharCode(65+index)} <small>· {group.length}</small></strong>
                <button type="button" aria-expanded={expandedGroup === index}
                  onClick={() => setExpandedGroup(expandedGroup === index ? null : index)}>
                  {expandedGroup === index ? "✓" : "✎"}
                </button>
              </div>
              {expandedGroup !== index && <div className="mss-pot-avatar-strip">
                {group.map(id => roster.get(id) ? <span key={id} title={roster.get(id)?.name}>
                  <Medal player={roster.get(id)!} size={34}/>
                </span> : null)}
              </div>}
              {expandedGroup === index && <div className="mss-pot-group-members">
              {group.map(id => <div key={id} className="mss-pot-member mss-pot-member-editable">
                {roster.get(id) && <Medal player={roster.get(id)!} size={34} />}
                <span className="mss-pot-member-name">{roster.get(id)?.name || id}</span>
                <button type="button" className="mss-pot-replace-button" title="Remplacer"
                  aria-label={`Remplacer ${roster.get(id)?.name || id}`}
                  onClick={() => openGroupPicker(index,id)}>✎</button>
                <button type="button" className="mss-pot-remove-button"
                  onClick={() => applyGroupEdit({kind:"remove",playerId:id})} title="Retirer de la poule">×</button>
              </div>)}
              {group.length < Math.ceil(players.length/count) && availableForGroups.length > 0 &&
                <button type="button" className="mss-pot-card-add" onClick={() => openGroupPicker(index)}>
                  ＋ Ajouter un joueur
                </button>}
              </div>}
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

    {dialog && targetPot && typeof document !== "undefined" && createPortal(
      <div className="mss-pot-modal-backdrop" onMouseDown={ev => { if (ev.target === ev.currentTarget) setDialog(null); }}>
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
      <div className="mss-pot-modal-backdrop" onMouseDown={ev => {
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
