import * as React from "react";
import { makeAvatarPlaceholderDataUrl } from "../lib/avatarSafe";
import "./X01MatchScoreboard.css";

type ScoreRow = {
  id: string;
  name: string;
  avatarUrl?: string | null;
  sets: number;
  legs: number;
  remaining: number;
};

type Props = {
  rows: ScoreRow[];
  activePlayerId?: string | null;
  showSets: boolean;
  lang?: string;
};

/** Read-only scoreboard: receives committed scores from the match engine. */
export function X01MatchScoreboard({ rows, activePlayerId, showSets, lang }: Props) {
  const fr = !lang || lang.toLowerCase().startsWith("fr");
  return (
    <table className="x01-match-board" data-sets={showSets ? "1" : "0"}
      aria-label={fr ? "Score du match X01" : "X01 match scoreboard"}>
      <colgroup>
        <col className="x01-match-board__player-col" />
        {showSets && <col className="x01-match-board__counter-col" />}
        <col className="x01-match-board__counter-col" />
        <col className="x01-match-board__remaining-col" />
      </colgroup>
      <thead>
        <tr>
          <th scope="col">{fr ? "JOUEURS" : "PLAYERS"}</th>
          {showSets && <th scope="col">SETS</th>}
          <th scope="col">LEGS</th>
          <th scope="col">{fr ? "RESTE" : "LEFT"}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => {
          const active = row.id === activePlayerId;
          const fallback = makeAvatarPlaceholderDataUrl(row.name, row.id);
          return (
            <tr key={row.id} data-active={active ? "1" : "0"} data-side={index === 0 ? "gold" : "cyan"}>
              <th scope="row">
                <div className="x01-match-board__identity">
                  <span className="x01-match-board__turn" aria-label={active ? (fr ? "Au tir" : "Throwing") : undefined}>{active ? "▸" : ""}</span>
                  <img src={row.avatarUrl || fallback} alt="" draggable={false}
                    onError={(event) => { if (event.currentTarget.getAttribute("src") !== fallback) event.currentTarget.src = fallback; }} />
                  <span className="x01-match-board__name" title={row.name}>{row.name}</span>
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
