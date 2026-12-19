import * as React from "react";
import { makeAvatarPlaceholderDataUrl } from "../lib/avatarSafe";

export function TeamsHeaderCompact({
  teams,
  teamLegsWon,
  teamSetsWon,
  setLegRows,
}: {
  teams: Array<{ id: string; name: string; color: string; players: Array<{ avatar: string | null }> }>;
  teamLegsWon: Record<string, number | "—">;
  teamSetsWon: Record<string, number | "—">;
  setLegRows?: Array<{setNo:number; legs:(number | "—")[]}>;
}) {
  const shown = (teams || []).slice(0, 4);

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 10,
        paddingInline: 8,
      }}
    >
      {shown.map((t, index) => {
        const avatar = (t as any)?.players?.[0]?.avatar ?? "";
        const compactAvatarFallback = makeAvatarPlaceholderDataUrl((t as any)?.players?.[0]?.name || t.name, String(t.id));
        const sets = teamSetsWon?.[String(t.id)] ?? 0;
        const legs = teamLegsWon?.[String(t.id)] ?? 0;
        return (
          <div
            key={String(t.id)}
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 4,
              minWidth: 44,
            }}
          >
            <div
              style={{
                width: 34,
                height: 34,
                borderRadius: 999,
                border: `2px solid ${t.color || "rgba(255,255,255,0.22)"}`,
                background: "rgba(0,0,0,0.35)",
                boxShadow: "0 10px 24px rgba(0,0,0,0.45)",
                overflow: "hidden",
              }}
            >
              <img
                src={avatar || compactAvatarFallback}
                alt={t.name}
                onError={(event) => { event.currentTarget.src = compactAvatarFallback; }}
                style={{ width: "100%", height: "100%", objectFit: "cover" }}
              />
            </div>

            <div
              style={{
                display: "flex",
                gap: 6,
                fontSize: 11,
                lineHeight: 1,
                color: "rgba(255,255,255,0.92)",
              }}
            >
              <span style={{ color: "rgba(255,255,255,0.72)" }}>{sets}S</span>
              {setLegRows?.length ? <div style={{display:"grid",gap:3}}>{setLegRows.map(row=><span key={row.setNo} title={`Set ${row.setNo}`} style={{color:"#ffd36a",background:"rgba(246,194,86,.18)",padding:"2px 6px",borderRadius:999,textAlign:"center"}}>{row.legs[index]}</span>)}</div> : <span style={{ color: "#ffd36a" }}>{legs}L</span>}
            </div>
          </div>
        );
      })}
    </div>
  );
}
