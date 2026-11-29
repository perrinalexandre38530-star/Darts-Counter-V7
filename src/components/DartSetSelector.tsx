// =============================================================
// src/components/DartSetSelector.tsx
// Sélecteur de jeu de fléchettes pour un joueur
// - Liste les sets du profil
// - Permet de choisir un set (ou "auto : préféré")
// - Compact, pour X01ConfigV3 & autres écrans de config
// - Affiche une vignette si le set possède une image (preset / photo)
// =============================================================

import { pickLegacyLocalizedTextWithOverrides } from "../i18n/legacyLocalizedText";
import React from "react";
import { useTheme } from "../contexts/ThemeContext";
import { useLang } from "../contexts/LangContext";
import DartSetImage from "./DartSetImage";
import {
  getDartSetsForProfile,
  getFavoriteDartSetForProfile,
  type DartSet,
} from "../lib/dartSetsStore";

type Props = {
  profileId: string;
  value: string | null | undefined; // dartSetId sélectionné
  onChange: (dartSetId: string | null) => void;
};

function sortDartSetsForDisplay(list: DartSet[]): DartSet[] {
  return (Array.isArray(list) ? list : [])
    .slice()
    .sort((a: any, b: any) => {
      const favA = a?.isFavorite ? 1 : 0;
      const favB = b?.isFavorite ? 1 : 0;
      if (favA !== favB) return favB - favA;
      const usageA = Number(a?.usageCount || 0);
      const usageB = Number(b?.usageCount || 0);
      if (usageA !== usageB) return usageB - usageA;
      return String(a?.name || "").localeCompare(String(b?.name || ""), undefined, {
        sensitivity: "base",
        numeric: true,
      });
    });
}

const DartSetSelector: React.FC<Props> = ({ profileId, value, onChange }) => {
  const { palette } = useTheme();
  const { lang } = useLang();
  const primary = palette?.primary || "#f5c35b";

  const [sets, setSets] = React.useState<DartSet[]>([]);
  const [favorite, setFavorite] = React.useState<DartSet | null>(null);

  const reloadSets = React.useCallback(() => {
    if (!profileId) {
      setSets([]);
      setFavorite(null);
      return;
    }
    const all = getDartSetsForProfile(profileId);
    setSets(sortDartSetsForDisplay(all));
    const fav = getFavoriteDartSetForProfile(profileId) || null;
    setFavorite(fav);
  }, [profileId]);

  React.useEffect(() => {
    reloadSets();
  }, [reloadSets]);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const onUpdated = () => reloadSets();
    const eventNames = [
      "dc-dartsets-updated",
      "dc-profiles-updated",
      "dc-user-media-restored",
      "dc-background-restore-finished",
      "storage",
      "focus",
      "pageshow",
    ] as const;
    eventNames.forEach((eventName) => window.addEventListener(eventName, onUpdated));
    return () => eventNames.forEach((eventName) => window.removeEventListener(eventName, onUpdated));
  }, [reloadSets]);

  if (!profileId) return null;

  const hasSets = sets.length > 0;

  const label =
    pickLegacyLocalizedTextWithOverrides(lang, "Jeu de fléchettes", "Dart set", "Juego de dardos", { de: "Dart-Set" });

  if (!hasSets) {
    return (
      <div
        style={{
          marginTop: 8,
          padding: "6px 8px",
          borderRadius: 10,
          background: "rgba(0,0,0,.4)",
          border: "1px dashed rgba(255,255,255,.14)",
        }}
      >
        <div
          style={{
            fontSize: 11,
            textTransform: "uppercase",
            letterSpacing: 1.2,
            color: "rgba(255,255,255,.6)",
            marginBottom: 2,
          }}
        >
          {label}
        </div>
        <div
          style={{
            fontSize: 11,
            color: "rgba(255,255,255,.5)",
          }}
        >
          {pickLegacyLocalizedTextWithOverrides(lang, "Aucun jeu enregistré pour ce profil.", "No dart set saved for this profile.", "Ningún juego registrado para este perfil.", { de: "Kein Dart-Set für dieses Profil gespeichert." })}
        </div>
      </div>
    );
  }

  const currentIsAuto = !value && favorite;
  const current =
    value && sets.find((s) => s.id === value)
      ? sets.find((s) => s.id === value)
      : currentIsAuto
      ? favorite
      : null;

  const autoLabel =
    pickLegacyLocalizedTextWithOverrides(lang, "Auto : préféré", "Auto: favorite", "Auto: favorito", { de: "Auto: Favorit" });

  return (
    <div
      style={{
        marginTop: 8,
        padding: "6px 8px",
        borderRadius: 12,
        background:
          "linear-gradient(135deg, rgba(6,6,14,.96), rgba(10,10,24,.96))",
        border: "1px solid rgba(255,255,255,.08)",
        display: "flex",
        flexDirection: "column",
        gap: 6,
      }}
    >
      {/* Header */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          gap: 8,
          alignItems: "center",
        }}
      >
        <div
          style={{
            fontSize: 11,
            textTransform: "uppercase",
            letterSpacing: 1.5,
            color: "rgba(255,255,255,.7)",
          }}
        >
          {label}
        </div>

        {current && (
          <div
            style={{
              fontSize: 10,
              color: "rgba(180,255,210,.9)",
              textTransform: "uppercase",
              letterSpacing: 1.2,
            }}
          >
            {pickLegacyLocalizedTextWithOverrides(lang, "Sélectionné", "Selected", "Seleccionado", { de: "Ausgewählt" })}
          </div>
        )}
      </div>

      {/* Liste horizontale */}
      <div
        style={{
          display: "flex",
          gap: 6,
          overflowX: "auto",
          paddingBottom: 2,
        }}
      >
        {/* Bouton AUTO (utilise le set préféré du profil) */}
        {favorite && (
          <button
            type="button"
            onClick={() => onChange(null)}
            style={{
              flexShrink: 0,
              padding: "4px 8px",
              borderRadius: 999,
              border: currentIsAuto
                ? `1px solid ${primary}`
                : "1px solid rgba(255,255,255,.18)",
              background: currentIsAuto
                ? "radial-gradient(circle at 0% 0%, rgba(245,195,91,.35), rgba(16,16,32,.95))"
                : "rgba(0,0,0,.3)",
              color: currentIsAuto ? "#fff" : "rgba(255,255,255,.85)",
              fontSize: 10,
              textTransform: "uppercase",
              letterSpacing: 1.2,
              display: "flex",
              alignItems: "center",
              gap: 4,
            }}
          >
            <span>🎯</span>
            <span>{autoLabel}</span>
          </button>
        )}

        {/* Boutons pour chaque set */}
        {sets.map((set) => {
          const isSelected = value === set.id;

          const kind: string | undefined = (set as any).kind; // "preset" | "photo" | ...

          let kindLabel: string | null = null;
          if (kind === "preset") {
            kindLabel =
              pickLegacyLocalizedTextWithOverrides(lang, "Preset", "Preset", "Preset", { de: "Preset" });
          } else if (kind === "photo") {
            kindLabel =
              pickLegacyLocalizedTextWithOverrides(lang, "Photo perso", "Custom photo", "Foto propia", { de: "Eigenes Foto" });
          }

          return (
            <button
              key={set.id}
              type="button"
              onClick={() => onChange(set.id)}
              style={{
                flexShrink: 0,
                padding: "4px 8px",
                borderRadius: 999,
                border: isSelected
                  ? `1px solid ${primary}`
                  : "1px solid rgba(255,255,255,.18)",
                background: isSelected
                  ? "radial-gradient(circle at 0% 0%, rgba(127,226,169,.38), rgba(8,30,18,.96))"
                  : "rgba(4,4,10,.8)",
                color: isSelected ? "#fff" : "rgba(255,255,255,.85)",
                fontSize: 10,
                display: "flex",
                alignItems: "center",
                gap: 6,
                minWidth: 120,
                maxWidth: 190,
              }}
            >
              {/* Vignette ronde avec fléchette orientée */}
              <div
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: "50%",
                  overflow: "hidden",
                  flexShrink: 0,
                  background:
                    "radial-gradient(circle at 30% 20%, #ffffff, #bbbbbb 40%, #333333 70%, #000000 100%)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <DartSetImage
                  set={set}
                  preferThumb
                  alt=""
                  loading="lazy"
                  fallback={
                    <span
                      style={{
                        fontSize: 12,
                        color: "rgba(0,0,0,.55)",
                      }}
                    >
                      🎯
                    </span>
                  }
                  style={{
                    width: 26,
                    height: 26,
                    objectFit: kind === "photo" ? "cover" : "contain",
                    transform: kind === "photo" ? undefined : "rotate(55deg)",
                    transformOrigin: "center center",
                  }}
                />
              </div>

              {/* Texte */}
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "flex-start",
                  gap: 1,
                  overflow: "hidden",
                }}
              >
                <span
                  style={{
                    fontWeight: 700,
                    whiteSpace: "nowrap",
                    textOverflow: "ellipsis",
                    overflow: "hidden",
                    maxWidth: 130,
                  }}
                >
                  {set.name}
                </span>

                <div
                  style={{
                    display: "flex",
                    gap: 4,
                    alignItems: "center",
                    fontSize: 9,
                    opacity: 0.8,
                  }}
                >
                  {set.weightGrams && <span>{`${set.weightGrams} g`}</span>}
                  {!set.weightGrams && set.brand && <span>{set.brand}</span>}
                  {kindLabel && (
                    <span
                      style={{
                        padding: "1px 4px",
                        borderRadius: 999,
                        border: "1px solid rgba(255,255,255,.25)",
                        fontSize: 8,
                        textTransform: "uppercase",
                        letterSpacing: 0.8,
                      }}
                    >
                      {kindLabel}
                    </span>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default DartSetSelector;
