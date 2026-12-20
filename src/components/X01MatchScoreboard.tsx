import * as React from "react";
import { makeAvatarPlaceholderDataUrl } from "../lib/avatarSafe";
import "./X01MatchScoreboard.css";

import type { X01BoardRow } from "../lib/x01v3/x01MatchScoreboard";

type Props = {
  rows: X01BoardRow[];
  teams?: boolean;
  activeRowId?: string | null;
  activePlayerId?: string | null;
  showSets: boolean;
  lang?: string;
};

/** Read-only scoreboard: receives committed scores from the match engine. */
export function X01MatchScoreboard({ rows, teams = false, activeRowId, activePlayerId, showSets, lang }: Props) {
  const fr = !lang || lang.toLowerCase().startsWith("fr");
  return (
    <table className="x01-match-board" data-sets={showSets ? "1" : "0"} data-teams={teams ? "1" : "0"}
      aria-label={fr ? "Score du match X01" : "X01 match scoreboard"}>
      <colgroup>
        <col className="x01-match-board__player-col" />
        {showSets && <col className="x01-match-board__counter-col" />}
        <col className="x01-match-board__counter-col" />
        <col className="x01-match-board__remaining-col" />
      </colgroup>
      <thead>
        <tr>
          <th scope="col">{teams ? (fr ? "ÉQUIPES" : "TEAMS") : (fr ? "JOUEURS" : "PLAYERS")}</th>
          {showSets && <th scope="col">SETS</th>}
          <th scope="col">LEGS</th>
          <th scope="col">{fr ? "RESTE" : "LEFT"}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => {
          const active = row.id === (activeRowId === undefined ? activePlayerId : activeRowId);
          const members = row.members?.length === 2 ? row.members : [{ id: row.id, name: row.name, avatarUrl: row.avatarUrl }];
          const fallback = makeAvatarPlaceholderDataUrl(row.name, row.id);
          return (
            <tr key={row.id} data-active={active ? "1" : "0"} data-side={index === 0 ? "gold" : "cyan"} style={row.color ? { "--row-accent": row.color } as React.CSSProperties : undefined}>
              <th scope="row">
                <div className="x01-match-board__identity">
                  <span className="x01-match-board__turn" aria-label={active ? (fr ? "Au tir" : "Throwing") : undefined}>{active ? "▸" : ""}</span>
                  <span className="x01-match-board__avatars">
                    {members.map(member => {
                      const avatarFallback = member.id === row.id ? fallback : makeAvatarPlaceholderDataUrl(member.name, member.id);
                      return <img key={member.id} src={member.avatarUrl || avatarFallback} alt="" title={member.name}
                        data-throwing={active && member.id === String(activePlayerId ?? "") ? "1" : undefined} draggable={false}
                        onError={(event) => { if (event.currentTarget.getAttribute("src") !== avatarFallback) event.currentTarget.src = avatarFallback; }} />;
                    })}
                  </span>
                  <span className="x01-match-board__name" title={row.members?.length ? row.name + " — " + row.members.map(p => p.name).join(" / ") : row.name}>{row.name}</span>
                </div>
              </th>
              {showSets && <td className="x01-match-board__sets">{row.sets}</td>}
              <td className="x01-match-board__legs">{row.legs}</td>
              <td className="x01-match-board__remaining">{row.remaining}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
