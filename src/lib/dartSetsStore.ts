import { readCollectionDeletions, rememberCollectionDeletions } from "./accountCollectionDeletions";
import { safeLocalStorageGetJson, safeLocalStorageSetJson, unpackJsonFromStorage } from "./imageStorageCodec";
import { dartPresets } from "./dartPresets";
import { resolveRuntimeMediaUrl } from "./serverConfig";
import { captureUserMediaFallback, dartSetMainMediaKey, dartSetThumbMediaKey, readFirstLocalUserMediaFallback, resolveUserMediaFallback } from "./userMediaFallback";
import { deleteAccountR2Media, deleteDirectR2MediaFallback } from "./directR2BackupApi";

// =============================================================
// src/lib/dartSetsStore.ts
// Source officielle des jeux de fléchettes.
//
// Règle impérative :
// - dc_dart_sets_v1 = source de vérité UI.
// - appStore / anciennes clés / snapshots ONLINE = sources de récupération IMAGE seulement.
// - PUBLIC = visible/sélectionnable par tous.
// - PRIVÉ = visible/sélectionnable uniquement par le profil propriétaire.
// - ONLINE lié = visible uniquement pour linkedTargetLocalProfileId.
//
// Diagnostics mutations : [DartSetsDiag]
// =============================================================

export type DartSetId = string;

export interface DartSet {
  id: DartSetId;
  profileId: string;
  name: string;
  brand?: string;
  weightGrams?: number;
  notes?: string;

  mainImageUrl: string;
  thumbImageUrl?: string;
  bgColor?: string;
  mainImageAssetId?: string | null;
  thumbImageAssetId?: string | null;
  photoAssetId?: string | null;
  /** WAVE 3 : clés canoniques du coffre média, indépendantes des URL R2 legacy. */
  mainMediaKey?: string | null;
  thumbMediaKey?: string | null;
  r2MainMediaKey?: string | null;
  r2ThumbMediaKey?: string | null;

  photoDataUrl?: string;
  imageDataUrl?: string;
  mainImageDataUrl?: string;
  dartSetImageDataUrl?: string;
  photoThumbDataUrl?: string;
  thumbDataUrl?: string;
  thumbImageDataUrl?: string;

  kind?: "plain" | "preset" | "photo";
  presetId?: string;

  isFavorite?: boolean;
  // Favoris par profil. Un set public peut être favori pour Ninja sans le devenir pour tous.
  favoriteProfileIds?: string[];
  usageCount?: number;
  lastUsedAt?: number;

  scope: "private" | "public";

  duplicateIds?: string[];
  aliasIds?: string[];
  linkedSourceDartSetId?: string | null;
  linkedRemoteDartSet?: boolean;
  linkedSourceProfileId?: string | null;
  linkedTargetLocalProfileId?: string | null;
  linkedOwnerUserId?: string | null;
  ownerUserId?: string | null;
  userId?: string | null;
  accountId?: string | null;

  createdAt: number;
  updatedAt: number;
  /** Version du visuel uniquement : ne change pas pour un favori/usage/nom. */
  mediaUpdatedAt?: number;
}

const STORAGE_KEY = "dc_dart_sets_v1";
const META_KEY = "dc_dart_sets_v1_meta";
const IMAGE_BANK_KEY = "dc_dart_sets_image_bank_v1";
const r2BackfilledDartSetIds = new Set<string>();
const LEGACY_DARTSET_STORAGE_KEYS = [
  "dc-dartsets-v1",
  "dc-dartSets-v1",
  "dc_lite_dartsets_v1",
  "dc-lite-dartsets-v1",
];

// Les photos sont compressées côté panel. On accepte large pour ne plus remplacer
// des photos valides par le placeholder 🎯 au premier souci de quota.
const MAX_DARTSET_IMAGE_DATA_URL_CHARS = 480_000;

type DartSetMutationLock = {
  at: number;
  values: {
    scope?: "private" | "public";
    profileId?: string;
    isFavorite?: boolean;
    favoriteProfileIds?: string[];
    name?: string;
    brand?: string | undefined;
    weightGrams?: number | undefined;
    notes?: string | undefined;
    bgColor?: string | undefined;
    kind?: "plain" | "preset" | "photo" | undefined;
    presetId?: string | undefined;
  };
};

type DartSetsMeta = {
  initialized?: boolean;
  explicitlyEmpty?: boolean;
  updatedAt?: number;
  deletedKeys?: Record<string, number>;
  // Anti-réinjection : mémorise les derniers champs éditables modifiés par l'utilisateur.
  // Les snapshots IDB/NAS/appStore peuvent encore apporter des images, mais ils ne
  // doivent plus écraser scope/profileId/isFavorite juste après une modification.
  mutationLocks?: Record<string, DartSetMutationLock>;
  favoriteEditedProfiles?: Record<string, boolean>;
};

function s(value: any): string {
  return String(value ?? "").trim();
}

function n(value: any, fallback = 0): number {
  const v = Number(value);
  return Number.isFinite(v) ? v : fallback;
}

function diag(action: string, payload: any = {}) {
  try {
    // Diagnostics désactivés par défaut : les logs massifs ralentissaient les
    // modales X01. Pour réactiver : window.__DARTSETS_DEBUG = true
    if (typeof window !== "undefined" && (window as any).__DARTSETS_DEBUG === true) {
      console.info("[DartSetsDiag]", action, payload);
    }
  } catch {}
}

function uniqStrings(values: any[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const value of values || []) {
    const id = s(value);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

function normalizeText(value: any): string {
  return s(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function readFavoriteProfileIds(raw: any): string[] {
  if (!raw || typeof raw !== "object") return [];
  // An explicit empty canonical array is a removal, not a legacy migration.
  if (Array.isArray(raw.favoriteProfileIds)) return uniqStrings(raw.favoriteProfileIds).filter((id) => !isPublicOwnerProfileId(id));
  const direct = uniqStrings([
    ...(Array.isArray(raw.favouriteProfileIds) ? raw.favouriteProfileIds : []),
    ...(Array.isArray(raw.favoriteForProfileIds) ? raw.favoriteForProfileIds : []),
    ...(Array.isArray(raw.favoriteProfiles) ? raw.favoriteProfiles : []),
    raw.favoriteProfileId,
    raw.favouriteProfileId,
    raw.lastFavoriteProfileId,
    raw.favoritedByProfileId,
  ]).filter((id) => !isPublicOwnerProfileId(id));
  if (direct.length) return direct;

  // Migration legacy : l'ancien booléen global est fiable uniquement pour un
  // set privé (son propriétaire est connu). Pour un public, on ne peut pas savoir
  // quel profil l'avait mis en favori : on le remet donc neutre au lieu de créer
  // un favori automatique sur le profil actif.
  if (raw.isFavorite === true || raw.favorite === true || raw.fav === true || raw.starred === true) {
    const scope = effectiveDartSetScope(raw);
    const owner = readOwnerProfileId(raw);
    if (scope === "private" && owner && !isPublicOwnerProfileId(owner)) return [owner];
  }
  return [];
}


function isUrlishText(value: any): boolean {
  const raw = s(value).toLowerCase();
  return raw.startsWith("http://") || raw.startsWith("https://") || raw.startsWith("/media/") || raw.startsWith("/images/") || raw.startsWith("data:image/") || raw.includes("/assets/");
}

function isSyntheticRecoveredDartSet(raw: any): boolean {
  const id = s(raw?.id || raw?.dartSetId || raw?.setId || "").toLowerCase();
  // Ces IDs ont été créés par d'anciennes rustines de récupération/fallback.
  // Ils ne correspondent pas à des dartsets réellement créés dans MES FLÉCHETTES.
  return id.startsWith("builtin_public_") || id.startsWith("dartset_recovered_") || id.startsWith("recovered_dartset_");
}

function objectLooksLikeProfileOrTeam(raw: any): boolean {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return false;
  const keys = Object.keys(raw).join("|").toLowerCase();
  const type = normalizeText(raw.type || raw.kind || raw.category || raw.role || raw.entityType);
  if (/profile|profil|player|joueur|avatar|team|equipe|équipe|bot|league|ligue|tournament|tournoi/.test(type)) return true;
  if (/teamname|members|players|captain|avatarurl|avatardataurl|medallion|coverurl|coverdataurl|profileavatar|teamlogo|logoasset|botlevel|botdifficulty/.test(keys)) {
    // Un vrai dartset peut avoir profileId ou ownerProfileId, mais pas les champs structurels d'un profil/team.
    if (!/dartset|dartpreset|weightgrams|barrel|shaft|flight|mainimage|thumbimage|photoasset|presetid/.test(keys)) return true;
  }
  return false;
}

function valueLooksLikeAvatarOrProfileImage(value: any): boolean {
  const raw = s(value).toLowerCase();
  return raw.includes("avatar") || raw.includes("profile") || raw.includes("profil") || raw.includes("medallion") || raw.includes("logo-equipe") || raw.includes("team-logo") || raw.includes("league") || raw.includes("cover");
}

function collectStoreNameSet(): Set<string> {
  const names = new Set<string>();
  const add = (v: any) => {
    const name = normalizeText(v);
    if (name) names.add(name);
  };
  try {
    const store = appStoreSnapshot();
    const arrays = [
      store?.profiles,
      store?.localProfiles,
      store?.players,
      store?.bots,
      store?.teams,
      store?.localTeams,
      store?.leagueTeams,
      store?.babyfootTeams,
      store?.contacts,
    ];
    for (const arr of arrays) {
      if (!Array.isArray(arr)) continue;
      for (const obj of arr) {
        add(obj?.name);
        add(obj?.displayName);
        add(obj?.nickname);
        add(obj?.playerName);
        add(obj?.teamName);
        add(obj?.label);
        add(obj?.title);
      }
    }
    add(store?.currentProfile?.name);
    add(store?.currentProfile?.displayName);
    add(store?.activeProfile?.name);
    add(store?.activeProfile?.displayName);
  } catch {}
  return names;
}

function objectHasDartSpecificField(obj: any): boolean {
  if (!obj || typeof obj !== "object") return false;
  return Boolean(
    obj.dartSetId || obj.setId || obj.presetId || obj.dartPresetId || obj.basePresetId || obj.refPresetId ||
      obj.weightGrams || obj.weight || obj.brand || obj.grip || obj.barrel || obj.shaft || obj.flight ||
      obj.kind === "preset" || obj.kind === "photo" || obj.kind === "plain" ||
      obj.mainImageUrl || obj.thumbImageUrl || obj.photoDataUrl || obj.imageDataUrl || obj.mainImageDataUrl || obj.dartSetImageDataUrl ||
      obj.mainImageAssetId || obj.thumbImageAssetId || obj.photoAssetId || obj.dartSetImageAssetId || obj.imageAssetId
  );
}

function isKnownDartPresetName(value: any): boolean {
  const wanted = normalizeText(value);
  if (!wanted) return false;
  return (dartPresets || []).some((p: any) => normalizeText(p?.name) === wanted || wanted.includes(normalizeText(p?.name)) || normalizeText(p?.name).includes(wanted));
}

function isLikelyBadRecoveredDartSet(raw: any): boolean {
  if (!raw || typeof raw !== "object") return true;
  const rawIdForPollution = s(raw?.id || raw?.dartSetId || raw?.setId || "").toLowerCase();
  // Les presets publics inventés par une ancienne rustine restent interdits.
  // En revanche certains vrais sets utilisateur peuvent avoir reçu un id
  // dartset_recovered_* lors d'une migration : on les garde s'ils passent les
  // contrôles stricts ci-dessous.
  if (rawIdForPollution.startsWith("builtin_public_") || rawIdForPollution.startsWith("recovered_dartset_")) return true;

  const name = s(raw?.name || raw?.label || raw?.title || raw?.presetName || "");
  const normName = normalizeText(name);
  if (!normName) return true;

  // Jamais d'URL, jamais de profil/team/avatar transformé en jeu de fléchettes.
  if (isUrlishText(name)) return true;
  if (objectLooksLikeProfileOrTeam(raw)) return true;

  const storeNames = collectStoreNameSet();
  const id = s(raw?.id || raw?.dartSetId || raw?.setId || "");
  const lowerId = id.toLowerCase();
  const hasDartField = objectHasDartSpecificField(raw);
  const hasRealImage = Boolean(readMainImage(raw) || readThumbImage(raw));
  const hasPreset = Boolean(resolvePresetForSet(raw) || isKnownDartPresetName(name));
  const hasProductMeta = Boolean(s(raw?.brand) || Number.isFinite(Number(raw?.weightGrams ?? raw?.weight)));
  const profileOrTeamName = storeNames.has(normName);

  const canonicalCreatedSet = /^dartset_\d+_[a-f0-9]+$/i.test(id) && hasDartField && !objectLooksLikeProfileOrTeam(raw);
  if (profileOrTeamName && !hasProductMeta && !hasPreset && !canonicalCreatedSet) return true;
  if (/profile|profil|team|equipe|équipe|avatar|bot|league|ligue|tournament|tournoi/.test(lowerId) && !hasProductMeta && !hasPreset) return true;

  // Un objet doit avoir au moins un vrai indice dartset. Une simple image + nom
  // ne suffit pas : c'est précisément comme ça que les avatars/teams/URLs ont pollué la liste.
  if (!hasDartField && !hasPreset && !hasProductMeta) return true;

  // On accepte les sets créés par l'utilisateur même sans image, mais pas les
  // fragments récupérés sans donnée produit ni preset.
  if (!hasRealImage && !hasPreset && !hasProductMeta && !hasDartField) return true;

  return false;
}

function filterOutPollutedDartSets(rawList: any[]): any[] {
  const arr = Array.isArray(rawList) ? rawList : [];
  const kept = arr.filter((raw) => !isLikelyBadRecoveredDartSet(raw));
  const removed = arr.length - kept.length;
  if (removed > 0) {
    diag("pollution-filter:removed", { removed, kept: kept.length, removedNames: arr.filter((raw) => isLikelyBadRecoveredDartSet(raw)).map((x:any) => s(x?.name || x?.label || x?.title || x?.id)).slice(0, 20) });
  }
  return kept;
}

function hashString(value: string): string {
  let h = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

function isDataImageUrl(value: any): boolean {
  return typeof value === "string" && value.trim().startsWith("data:image/");
}

function isImageUrlLike(value: any): boolean {
  const v = s(value);
  if (!v) return false;
  return (
    v.startsWith("data:image/") ||
    v.startsWith("blob:") ||
    v.startsWith("http://") ||
    v.startsWith("https://") ||
    v.startsWith("/media/") ||
    v.startsWith("/images/") ||
    v.startsWith("/assets/") ||
    /\.(png|jpg|jpeg|webp|gif|svg)(\?.*)?$/i.test(v)
  );
}

function normalizeRuntimeImageUrl(value: any): string {
  const v = s(value);
  if (!v) return "";
  return resolveRuntimeMediaUrl(v);
}

function mediaUrlFromAssetId(assetId: any): string {
  const id = s(assetId);
  if (!id) return "";
  if (isImageUrlLike(id)) return normalizeRuntimeImageUrl(id);
  return resolveRuntimeMediaUrl(`/media/${encodeURIComponent(id)}`);
}

function sanitizeDartSetImageUrl(value: any): string | undefined {
  if (typeof value !== "string") return undefined;
  const v = normalizeRuntimeImageUrl(value.trim());
  if (!v) return undefined;
  // Ne jamais supprimer à la lecture runtime : la sauvegarde gère le quota.
  return v;
}

function pickImageLike(raw: any, ...keys: string[]): string {
  for (const key of keys) {
    const v = sanitizeDartSetImageUrl(raw?.[key]);
    if (v) return v;
  }
  return "";
}

function normalizeKind(value: any): "plain" | "preset" | "photo" | undefined {
  return value === "photo" || value === "preset" || value === "plain" ? value : undefined;
}

function readOwnerProfileId(raw: any): string {
  return s(raw?.profileId || raw?.profile_id || raw?.ownerProfileId || raw?.localProfileId || raw?.ownerId || raw?.userProfileId || "");
}

function isPublicOwnerProfileId(profileId: any): boolean {
  const id = normalizeText(profileId);
  // Vide ≠ public. Un set custom sans propriétaire clair doit rester privé/invisible
  // plutôt que réapparaître chez tous les joueurs.
  return !!id && ["global", "public", "shared", "all", "default", "library", "bibliotheque", "common", "commun", "device", "local device"].includes(id);
}

function hasConcreteOwnerProfileId(profileId: any): boolean {
  return s(profileId).length > 0;
}

function isExplicitPublicOwnerProfileId(profileId: any): boolean {
  return hasConcreteOwnerProfileId(profileId) && isPublicOwnerProfileId(profileId);
}

function readVisibilityFlag(raw: any): string {
  return normalizeText(raw?.scope || raw?.visibility || raw?.access || raw?.sharing || raw?.shareScope || "");
}

function isExplicitPublicDartSet(raw: any): boolean {
  const flag = readVisibilityFlag(raw);
  return flag === "public" || flag === "global" || flag === "shared" || flag === "all" || raw?.isPublic === true || raw?.public === true || raw?.shared === true;
}

function isExplicitPrivateDartSet(raw: any): boolean {
  const flag = readVisibilityFlag(raw);
  return flag === "private" || raw?.isPrivate === true || raw?.private === true;
}

function isLinkedRemoteLike(raw: any): boolean {
  return Boolean(
    raw?.linkedRemoteDartSet === true ||
      raw?.linkedRemote === true ||
      raw?.__linkedRemote === true ||
      raw?.remoteDartSet === true ||
      s(raw?.profileId).startsWith("__remote_dartsets_")
  );
}

function effectiveDartSetScope(raw: any): "private" | "public" {
  if (!raw || typeof raw !== "object") return "private";
  if (isLinkedRemoteLike(raw)) return "private";

  const ownerProfileId = readOwnerProfileId(raw);
  const hasExplicitPrivateTarget = Boolean(s(raw?.privateProfileId || raw?.linkedTargetLocalProfileId || raw?.targetLocalProfileId || raw?.targetProfileId));

  // PUBLIC explicite gagne toujours : c'est le cas normal des sets publics
  // créés/édités dans MES FLÉCHETTES.
  if (isExplicitPublicDartSet(raw)) return "public";

  // PRIVÉ explicite gagne ensuite : jamais de fallback global qui ouvrirait un
  // set privé sans propriétaire correct à tous les joueurs.
  if (isExplicitPrivateDartSet(raw) || hasExplicitPrivateTarget) return "private";

  // Owner global/public sans marqueur privé = ancien public légitime.
  if (isPublicOwnerProfileId(ownerProfileId)) return "public";
  return "private";
}

function presetById(id: any) {
  const sid = s(id);
  if (!sid) return null;
  return (dartPresets || []).find((p: any) => s(p?.id) === sid) || null;
}

function presetByName(name: any) {
  const wanted = normalizeText(name);
  if (!wanted) return null;
  return (
    (dartPresets || []).find((p: any) => normalizeText(p?.name) === wanted) ||
    (dartPresets || []).find((p: any) => {
      const pn = normalizeText(p?.name);
      return !!pn && (pn.includes(wanted) || wanted.includes(pn));
    }) ||
    null
  );
}

function resolvePresetForSet(raw: any) {
  return (
    presetById(raw?.presetId || raw?.dartPresetId || raw?.preset || raw?.basePresetId || raw?.refPresetId) ||
    presetByName(raw?.name || raw?.label || raw?.title)
  );
}

function readNestedImage(raw: any, ...paths: string[]): string {
  for (const path of paths || []) {
    const parts = String(path || "").split(".").filter(Boolean);
    let cur = raw;
    for (const part of parts) cur = cur?.[part];
    const v = sanitizeDartSetImageUrl(cur);
    if (v) return v;
  }
  return "";
}

function readMainImage(raw: any): string {
  // Pour une photo importée, la copie inline encore disponible est plus fiable qu'une
  // ancienne URL /media devenue invalide après migration/réinstallation.
  if (raw?.kind === "photo") {
    const inline = pickImageLike(raw, "photoDataUrl", "mainImageDataUrl", "imageDataUrl", "dartSetImageDataUrl", "dataUrl", "dataURL");
    if (/^data:image\//i.test(inline)) return inline;
  }
  const direct = pickImageLike(
    raw,
    "mainImageUrl",
    "mainImage",
    "photoUrl",
    "photo",
    "imageUrl",
    "image",
    "src",
    "url",
    "dataUrl",
    "dataURL",
    "imgUrlMain",
    "imgUrl",
    "photoDataUrl",
    "imageDataUrl",
    "mainImageDataUrl",
    "dartSetImageDataUrl",
    "visualUrl",
    "pictureUrl",
    "customImageUrl"
  );
  if (direct) return direct;

  const nested = readNestedImage(raw, "main.url", "main.src", "image.url", "image.src", "photo.url", "photo.src", "media.url", "media.publicUrl", "media.path", "asset.url", "asset.publicUrl");
  if (nested) return nested;

  const asset = mediaUrlFromAssetId(raw?.mainImageAssetId || raw?.photoAssetId || raw?.imageAssetId || raw?.dartSetImageAssetId || raw?.mediaAssetId || raw?.assetId || raw?.asset_id);
  if (asset) return asset;

  const preset = resolvePresetForSet(raw);
  return s(preset?.imgUrlMain || preset?.imgUrlThumb || "");
}

function readThumbImage(raw: any): string | undefined {
  if (raw?.kind === "photo") {
    const inline = pickImageLike(raw, "photoThumbDataUrl", "thumbDataUrl", "thumbImageDataUrl", "photoDataUrl", "mainImageDataUrl", "dataUrl");
    if (/^data:image\//i.test(inline)) return inline;
  }
  const direct = pickImageLike(
    raw,
    "thumbImageUrl",
    "thumbnailUrl",
    "thumb",
    "photoThumbUrl",
    "thumbUrl",
    "imgUrlThumb",
    "photoThumbDataUrl",
    "thumbDataUrl",
    "thumbImageDataUrl",
    "mainImageUrl",
    "mainImage",
    "photoDataUrl",
    "imageDataUrl",
    "imageUrl",
    "image",
    "src",
    "url",
    "dataUrl",
    "dataURL"
  );
  if (direct) return direct;

  const nested = readNestedImage(raw, "thumb.url", "thumb.src", "thumbnail.url", "thumbnail.src", "image.thumb", "photo.thumb", "media.thumbUrl", "media.url", "asset.thumbUrl", "asset.url");
  if (nested) return nested;

  const asset = mediaUrlFromAssetId(raw?.thumbImageAssetId || raw?.photoThumbAssetId || raw?.mainImageAssetId || raw?.photoAssetId || raw?.imageAssetId || raw?.dartSetImageAssetId || raw?.mediaAssetId || raw?.assetId || raw?.asset_id);
  if (asset) return asset;

  const preset = resolvePresetForSet(raw);
  return s(preset?.imgUrlThumb || preset?.imgUrlMain || "") || undefined;
}

function imageIdentity(set: any): string {
  const asset = s(set?.photoAssetId || set?.mainImageAssetId || set?.thumbImageAssetId || set?.imageAssetId || set?.dartSetImageAssetId);
  if (asset) return `asset:${asset}`;
  const preset = s(set?.presetId || set?.dartPresetId || set?.preset);
  if (preset) return `preset:${preset}`;
  const url = s(readMainImage(set) || readThumbImage(set) || "");
  if (!url) return "";
  if (url.startsWith("data:image/")) return `data:${url.length}:${url.slice(0, 42)}:${url.slice(-24)}`;
  return `url:${url.split("?")[0]}`;
}

function dartSetIdentityIds(set: any): string[] {
  return uniqStrings([
    set?.id,
    set?.linkedSourceDartSetId,
    ...(Array.isArray(set?.duplicateIds) ? set.duplicateIds : []),
    ...(Array.isArray(set?.aliasIds) ? set.aliasIds : []),
  ]);
}

function exactDuplicateKey(set: any): string {
  if (!set || typeof set !== "object") return "";
  const visual = imageIdentity(set);
  // Sans identité visuelle, deux sets portant le même nom peuvent être réellement différents.
  // On ne les fusionne donc jamais automatiquement.
  if (!visual) return "";
  const scope = effectiveDartSetScope(set);
  const owner = scope === "public" ? "public" : selectableOwnerKey(set);
  const name = normalizeText(set?.name || set?.label || set?.title || "");
  return `exact|${scope}|${owner}|name:${name}|visual:${visual}|weight:${s(set?.weightGrams ?? set?.weight)}|brand:${normalizeText(set?.brand)}`;
}

function normalizeDartSetArray(value: any): any[] {
  if (Array.isArray(value)) return value.filter((item) => item && typeof item === "object");
  if (!value) return [];
  if (typeof value === "string") {
    try {
      return normalizeDartSetArray(JSON.parse(value));
    } catch {
      return [];
    }
  }
  if (typeof value === "object") return Object.values(value).filter((item) => item && typeof item === "object");
  return [];
}

function hasLocalStorageKey(key: string): boolean {
  try {
    return typeof window !== "undefined" && !!window.localStorage && window.localStorage.getItem(key) != null;
  } catch {
    return false;
  }
}

function readDartSetArrayFromLocalStorageKey(key: string): any[] {
  try {
    if (typeof window === "undefined" || !window.localStorage) return [];
    return normalizeDartSetArray(safeLocalStorageGetJson<any>(key, []));
  } catch {
    return [];
  }
}

function appStoreSnapshot(): any {
  try {
    if (typeof window === "undefined") return null;
    const w: any = window as any;
    return w?.__appStore?.store || w?.__appStore?.getState?.() || w?.__APP_STORE__ || null;
  } catch {
    return null;
  }
}

function readMeta(): DartSetsMeta {
  try {
    if (typeof window === "undefined") return {};
    return safeLocalStorageGetJson<DartSetsMeta>(META_KEY, {}) || {};
  } catch {
    return {};
  }
}

function writeMeta(meta: DartSetsMeta) {
  try {
    safeLocalStorageSetJson(META_KEY, { ...(meta || {}), updatedAt: Date.now() }, { sanitizeImages: false });
  } catch {}
}

function cleanupDeletedKeys(meta: DartSetsMeta): DartSetsMeta {
  const now = Date.now();
  const keepMs = 1000 * 60 * 60 * 24 * 365;
  const next: Record<string, number> = {};
  for (const [key, ts] of Object.entries(meta.deletedKeys || {})) {
    if (now - Number(ts || 0) <= keepMs) next[key] = Number(ts || now);
  }

  const mutationLocks: Record<string, DartSetMutationLock> = {};
  for (const [key, lock] of Object.entries(meta.mutationLocks || {})) {
    const at = Number((lock as any)?.at || 0);
    if (at > 0 && now - at <= keepMs && (lock as any)?.values && typeof (lock as any).values === "object") {
      mutationLocks[key] = { at, values: { ...((lock as any).values || {}) } };
    }
  }

  return { ...(meta || {}), deletedKeys: next, mutationLocks };
}

function isDeletedByMeta(raw: any, meta: DartSetsMeta): boolean {
  const deleted = meta.deletedKeys || {};
  const normalized = normalizeDartSetForRuntime(raw, { allowDeleted: true });
  if (!normalized) return false;
  const keys = deletionKeysForSet(normalized);
  const accountDeleted = readCollectionDeletions("dart_sets") || {};
  return keys.some((key) => !!deleted[key]) || dartSetIdentityIds(normalized).some(id => !!accountDeleted[id]);
}

function readPrimaryRaw(): any[] {
  return readDartSetArrayFromLocalStorageKey(STORAGE_KEY);
}

let deepRecoveryCacheAt = 0;
let deepRecoveryCache: any[] = [];

function readLocalStorageJsonLoose(key: string): any {
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return unpackJsonFromStorage<any>(raw, null);
  } catch {
    return null;
  }
}

function objectHasImageCandidate(obj: any): boolean {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return false;
  if (readMainImage(obj) || readThumbImage(obj)) return true;
  return Boolean(
    obj.mainImageAssetId || obj.thumbImageAssetId || obj.photoAssetId || obj.imageAssetId || obj.dartSetImageAssetId || obj.mediaAssetId || obj.assetId ||
      obj.photoDataUrl || obj.imageDataUrl || obj.mainImageDataUrl || obj.dartSetImageDataUrl || obj.dataUrl || obj.dataURL
  );
}

function objectLooksLikeDartSetCandidate(obj: any, path = ""): boolean {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return false;
  const keys = Object.keys(obj).join("|").toLowerCase();
  const p = String(path || "").toLowerCase();
  const name = s(obj.name || obj.label || obj.title || obj.presetName);
  if (!name || isUrlishText(name)) return false;

  // STRICT : un objet avec juste un nom + une image peut être un profil/avatar/team.
  // On n'accepte comme dartset récupérable que les chemins/champs explicitement dartsets.
  const hasDartPath = /dartset|dartsets|dart_set|dart_sets/.test(p);
  const hasDartKeys = /dartset|dartpreset|presetid|mainimage|thumbimage|photoasset|dartsetimage|weightgrams|barrel|shaft|flight/.test(keys);
  const hasProductHint = Boolean(obj.brand || obj.weightGrams || obj.weight || obj.presetId || obj.dartPresetId || obj.kind === "photo" || obj.kind === "preset");
  if (!(hasDartPath || hasDartKeys || hasProductHint)) return false;
  return !isLikelyBadRecoveredDartSet(obj);
}

function collectDeepDartSetCandidates(root: any, sourceKey = ""): any[] {
  const out: any[] = [];
  const seen = new Set<any>();
  let nodes = 0;
  const maxNodes = 25000;

  const walk = (value: any, path = "") => {
    if (value == null || nodes >= maxNodes) return;
    if (typeof value !== "object") return;
    if (seen.has(value)) return;
    seen.add(value);
    nodes += 1;

    if (Array.isArray(value)) {
      if (/dartset|dartsets|dart_sets|flechette|fléchette/i.test(path)) {
        for (const item of value) if (item && typeof item === "object") out.push(item);
      }
      for (let i = 0; i < value.length && nodes < maxNodes; i += 1) walk(value[i], `${path}[${i}]`);
      return;
    }

    if (objectLooksLikeDartSetCandidate(value, path)) out.push(value);

    for (const [key, child] of Object.entries(value)) {
      if (nodes >= maxNodes) break;
      const nextPath = path ? `${path}.${key}` : key;
      if (/dartset|dartsets|dart_sets/i.test(String(key))) {
        out.push(...normalizeDartSetArray(child));
      }
      walk(child, nextPath);
    }
  };

  walk(root, sourceKey);
  const bySig = new Map<string, any>();
  for (const item of out) {
    const name = normalizeText(item?.name || item?.label || item?.title || "");
    const img = imageIdentity(item) || readMainImage(item) || readThumbImage(item) || s(item?.id || item?.presetId || "");
    const key = `${name}|${img}|${s(item?.profileId || item?.ownerProfileId || item?.localProfileId || "")}`;
    if (!bySig.has(key)) bySig.set(key, item);
  }
  return Array.from(bySig.values());
}

function readDeepRecoveryRaw(): any[] {
  // DÉSACTIVÉ pour les dartsets.
  // Le scan large localStorage a transformé des profils, équipes, avatars et URLs
  // en faux dartsets. On garde cette fonction pour compatibilité diagnostic, mais
  // elle ne doit plus alimenter la bibliothèque ni le sélecteur.
  try {
    const now = Date.now();
    if (now - deepRecoveryCacheAt < 1500) return deepRecoveryCache.slice();
    deepRecoveryCacheAt = now;
    deepRecoveryCache = [];
    return [];
  } catch {
    return [];
  }
}

function readImageBankRaw(): any[] {
  try {
    const bank = safeLocalStorageGetJson<Record<string, any>>(IMAGE_BANK_KEY, {}) || {};
    return Object.values(bank).filter((item) => item && typeof item === "object");
  } catch {
    return [];
  }
}

function readRecoveryRaw(): any[] {
  const store = appStoreSnapshot();
  const out: any[] = [];
  // Sources autorisées pour RECRÉER des dartsets : collections explicitement
  // nommées dartSets seulement. Surtout pas la banque d’images : elle contient
  // des fragments utilisés pour retrouver les photos, pas des fiches dartset fiables.
  out.push(...normalizeDartSetArray(store?.dartSets || store?.dartsets));
  for (const key of LEGACY_DARTSET_STORAGE_KEYS) out.push(...readDartSetArrayFromLocalStorageKey(key));
  return filterOutPollutedDartSets(out);
}

function mergeExplicitLibrarySources(primaryRaw: any[], recoveryRaw: any[]): any[] {
  const meta = cleanupDeletedKeys(readMeta());
  const out: DartSet[] = mergePrimaryDuplicates(filterOutPollutedDartSets(primaryRaw || []));
  const seenIds = new Set<string>();
  const seenVisible = new Set<string>();
  const addSeen = (set: any) => {
    for (const id of uniqStrings([set?.id, set?.linkedSourceDartSetId, ...(Array.isArray(set?.duplicateIds) ? set.duplicateIds : []), ...(Array.isArray(set?.aliasIds) ? set.aliasIds : [])])) seenIds.add(id);
    seenVisible.add(visibleDartSetKey(set));
  };
  out.forEach(addSeen);

  let restored = 0;
  for (const raw of recoveryRaw || []) {
    if (!raw || typeof raw !== "object") continue;
    if (isLikelyBadRecoveredDartSet(raw)) continue;
    if (isLinkedRemoteLike(raw)) continue;
    if (isDeletedByMeta(raw, meta)) continue;
    const ds = normalizeDartSetForRuntime(raw, { allowDeleted: true });
    if (!ds || isLikelyBadRecoveredDartSet(ds) || isLinkedRemoteLike(ds) || isDeletedByMeta(ds, meta)) continue;

    const ids = uniqStrings([ds.id, ds.linkedSourceDartSetId, ...(ds.duplicateIds || []), ...(ds.aliasIds || [])]);
    if (ids.some((id) => seenIds.has(id))) continue;

    // Même nom + même visuel = doublon. Même nom sans visuel peut être un vrai set différent, on le garde.
    const vk = visibleDartSetKey(ds);
    if (vk && seenVisible.has(vk) && imageIdentity(ds)) continue;

    out.push(ds);
    addSeen(ds);
    restored += 1;
  }

  if (restored > 0) {
    diag("library-explicit-merge:restored", { primary: primaryRaw?.length || 0, recovery: recoveryRaw?.length || 0, restored, result: out.length, names: out.map((x) => `${x.name}:${x.scope}:${x.profileId}`).slice(0, 16) });
  }
  return out;
}

function readImageRecoveryRaw(): any[] {
  // Sources autorisées pour les IMAGES uniquement. Ces objets ne doivent jamais
  // créer de nouveaux sets sélectionnables, sinon profils/teams/URLs reviennent
  // dans “Choisir un set”.
  //
  // Correctif V7(42) : lors d’une récupération de dartsets, les fiches peuvent
  // être réinjectées sans leurs photos si les références image sont encore dans
  // une ancienne clé locale / un ancien snapshot de compte. Pour la réparation
  // visuelle, on autorise donc TOUTES les sources explicites dartSets en lecture
  // seule, en plus de la banque d’images et du store React.
  const store = appStoreSnapshot();
  const out: any[] = [
    ...readImageBankRaw(),
    ...readDeepRecoveryRaw(),
    ...normalizeDartSetArray(store?.dartSets || store?.dartsets),
    ...readPrimaryRaw(),
  ];
  for (const key of LEGACY_DARTSET_STORAGE_KEYS) out.push(...readDartSetArrayFromLocalStorageKey(key));
  return out;
}

function selectableOwnerKey(set: any): string {
  if (effectiveDartSetScope(set) === "public") return "public";
  return normalizeText(set?.linkedTargetLocalProfileId || set?.ownerProfileId || set?.localProfileId || set?.profileId || set?.linkedSourceProfileId || set?.ownerUserId || set?.userId || "private");
}

function canonicalKeyForSet(set: any): string {
  const exact = exactDuplicateKey(set);
  if (exact) return exact;
  const id = s(set?.id || set?.linkedSourceDartSetId || "");
  return id ? `identity|${id}` : "";
}

function visibleDartSetKey(set: any): string {
  const scope = effectiveDartSetScope(set);
  const owner = scope === "public" ? "public" : selectableOwnerKey(set);
  const name = normalizeText(set?.name || set?.label || set?.title || "");
  const visual = imageIdentity(set);
  // Même nom ne signifie pas même set. Sans visuel commun, l'id reste distinct.
  if (name && visual) return `visible|${scope}|${owner}|name:${name}|visual:${visual}|weight:${s(set?.weightGrams ?? set?.weight)}|brand:${normalizeText(set?.brand)}`;
  const id = s(set?.id || set?.linkedSourceDartSetId || "");
  if (name) return `visible|${scope}|${owner}|name:${name}|id:${id}`;
  return `visible|${scope}|${owner}|visual:${visual || id}`;
}

function scoreDartSetForCanonical(set: any): number {
  const main = readMainImage(set);
  const thumb = readThumbImage(set);
  const hasImage = Boolean(main || thumb || set?.mainImageAssetId || set?.photoAssetId || set?.thumbImageAssetId);
  const hasDataImage = isDataImageUrl(main) || isDataImageUrl(thumb) || isDataImageUrl(set?.photoDataUrl) || isDataImageUrl(set?.imageDataUrl) || isDataImageUrl(set?.mainImageDataUrl);
  const hasAsset = Boolean(s(set?.mainImageAssetId || set?.photoAssetId || set?.thumbImageAssetId || set?.imageAssetId || set?.dartSetImageAssetId));
  return (
    (hasDataImage ? 100_000_000 : 0) +
    (hasAsset ? 50_000_000 : 0) +
    (hasImage ? 10_000_000 : 0) +
    n(set?.usageCount, 0) * 1_000 +
    n(set?.lastUsedAt, 0) / 1_000_000 +
    n(set?.updatedAt, 0) / 10_000_000
  );
}

function normalizeDartSetForRuntime(raw: any, opts?: { allowDeleted?: boolean }): DartSet | null {
  if (!raw || typeof raw !== "object") return null;

  const rawId = s(raw.id || raw.dartSetId || raw.setId || raw.uuid);
  const name = s(raw.name || raw.label || raw.title || raw.presetName || "Mes fléchettes") || "Mes fléchettes";
  const scope = effectiveDartSetScope(raw);
  const linkedRemote = isLinkedRemoteLike(raw);
  const linkedSourceProfileId = s(
    raw.linkedSourceProfileId ||
      raw.remoteProfileId ||
      raw.sourceProfileId ||
      raw.linkedSourceLocalProfileId ||
      raw.remoteLocalProfileId ||
      raw.ownerProfileId ||
      ""
  );
  const linkedTargetLocalProfileId = s(raw.linkedTargetLocalProfileId || raw.targetLocalProfileId || raw.targetProfileId || "") || null;

  let profileId = readOwnerProfileId(raw);
  if (!profileId) profileId = scope === "public" ? "global" : linkedTargetLocalProfileId || s(raw.userId || raw.ownerUserId || "global") || "global";

  const preset = resolvePresetForSet(raw);
  const presetId = s(raw.presetId || raw.dartPresetId || raw.preset || raw.basePresetId || raw.refPresetId || preset?.id || "") || undefined;
  const mainImageUrl = readMainImage({ ...raw, presetId });
  const thumbImageUrl = readThumbImage({ ...raw, presetId });
  const now = Date.now();

  const base: DartSet = {
    ...(raw as any),
    id: rawId || `dartset_recovered_${hashString(`${profileId}|${name}|${imageIdentity(raw)}`)}`,
    profileId,
    name,
    brand: s(raw.brand) || undefined,
    weightGrams: Number.isFinite(Number(raw.weightGrams ?? raw.weight)) ? Number(raw.weightGrams ?? raw.weight) : undefined,
    notes: s(raw.notes || raw.description) || undefined,
    mainImageUrl: sanitizeDartSetImageUrl(mainImageUrl) || "",
    thumbImageUrl: sanitizeDartSetImageUrl(thumbImageUrl),
    bgColor: s(raw.bgColor || raw.backgroundColor) || undefined,
    mainImageAssetId: raw.mainImageAssetId ?? raw.imageAssetId ?? raw.dartSetImageAssetId ?? null,
    thumbImageAssetId: raw.thumbImageAssetId ?? raw.photoThumbAssetId ?? null,
    photoAssetId: raw.photoAssetId ?? raw.mainImageAssetId ?? raw.imageAssetId ?? raw.dartSetImageAssetId ?? null,
    mainMediaKey: s(raw.mainMediaKey || raw.r2MainMediaKey) || (rawId ? dartSetMainMediaKey(rawId) : null),
    thumbMediaKey: s(raw.thumbMediaKey || raw.r2ThumbMediaKey) || (rawId ? dartSetThumbMediaKey(rawId) : null),
    r2MainMediaKey: s(raw.r2MainMediaKey || raw.mainMediaKey) || (rawId ? dartSetMainMediaKey(rawId) : null),
    r2ThumbMediaKey: s(raw.r2ThumbMediaKey || raw.thumbMediaKey) || (rawId ? dartSetThumbMediaKey(rawId) : null),
    kind: normalizeKind(raw.kind) || (presetId ? "preset" : mainImageUrl || thumbImageUrl ? "photo" : "plain"),
    presetId,
    isFavorite: Boolean(raw.isFavorite),
    favoriteProfileIds: readFavoriteProfileIds(raw),
    usageCount: n(raw.usageCount, 0),
    lastUsedAt: n(raw.lastUsedAt, 0),
    scope,
    duplicateIds: uniqStrings([...(Array.isArray(raw.duplicateIds) ? raw.duplicateIds : []), ...(Array.isArray(raw.aliasIds) ? raw.aliasIds : [])]),
    aliasIds: uniqStrings(Array.isArray(raw.aliasIds) ? raw.aliasIds : []),
    linkedSourceDartSetId: s(raw.linkedSourceDartSetId || raw.sourceDartSetId || (linkedRemote ? rawId : "")) || null,
    linkedRemoteDartSet: linkedRemote,
    linkedSourceProfileId: linkedSourceProfileId || (linkedRemote ? s(raw.profileId || raw.ownerProfileId || raw.localProfileId) || null : null),
    linkedTargetLocalProfileId,
    linkedOwnerUserId: s(raw.linkedOwnerUserId || raw.ownerUserId || "") || null,
    ownerUserId: s(raw.ownerUserId) || null,
    userId: s(raw.userId) || null,
    accountId: s(raw.accountId) || null,
    createdAt: n(raw.createdAt, n(raw.updatedAt, now)),
    updatedAt: n(raw.updatedAt, n(raw.createdAt, now)),
  };

  base.duplicateIds = uniqStrings([base.id, rawId, base.linkedSourceDartSetId, ...(base.duplicateIds || []), ...(base.aliasIds || [])]).filter((id) => id !== base.id);
  base.aliasIds = uniqStrings([...(base.duplicateIds || []), ...(base.aliasIds || [])]).filter((id) => id !== base.id);

  const sanitized = sanitizeDartSetForStorage(base) as DartSet;
  if (!opts?.allowDeleted && isDeletedByMeta(sanitized, cleanupDeletedKeys(readMeta()))) return null;
  return sanitized;
}

function sanitizeDartSetForStorage(raw: any): any {
  if (!raw || typeof raw !== "object") return raw;
  const next: any = { ...raw };

  const main = sanitizeDartSetImageUrl(next.mainImageUrl || readMainImage(next));
  const thumb = sanitizeDartSetImageUrl(next.thumbImageUrl || readThumbImage(next));
  next.mainImageUrl = main || "";
  next.thumbImageUrl = thumb || undefined;

  next.scope = effectiveDartSetScope(next);
  next.name = s(next.name) || "Mes fléchettes";
  if (s(next.id)) {
    next.mainMediaKey = s(next.mainMediaKey || next.r2MainMediaKey) || dartSetMainMediaKey(s(next.id));
    next.thumbMediaKey = s(next.thumbMediaKey || next.r2ThumbMediaKey) || dartSetThumbMediaKey(s(next.id));
    next.r2MainMediaKey = s(next.r2MainMediaKey || next.mainMediaKey) || next.mainMediaKey;
    next.r2ThumbMediaKey = s(next.r2ThumbMediaKey || next.thumbMediaKey) || next.thumbMediaKey;
  }

  const favoriteProfileIds = readFavoriteProfileIds(next);
  next.favoriteProfileIds = favoriteProfileIds;
  // Retire les anciens alias pour empêcher la réapparition d'un favori supprimé.
  for (const key of ["favouriteProfileIds", "favoriteForProfileIds", "favoriteProfiles", "favoriteProfileId", "favouriteProfileId", "lastFavoriteProfileId", "favoritedByProfileId", "favorite", "fav", "starred", "isFav", "favoriteDartSet", "favoriteSet", "pinned"]) delete next[key];

  // IMPORTANT : un set PUBLIC ne doit jamais rester rattaché à un profil local.
  // Sinon l'UI affiche l'avatar propriétaire et, à la prochaine édition, l'ancien
  // profil peut faire rebasculer le set en PRIVÉ via les vieux champs legacy.
  if (next.scope === "public") {
    next.profileId = "global";
    next.ownerProfileId = undefined;
    next.localProfileId = undefined;
    next.linkedTargetLocalProfileId = null;
    next.isPublic = true;
    next.public = true;
    next.shared = true;
    next.isPrivate = false;
    next.private = false;
    // Un public n'a plus de favori global : le statut vit dans favoriteProfileIds.
    next.isFavorite = false;
  } else {
    next.profileId = s(next.profileId || next.linkedTargetLocalProfileId || next.ownerProfileId || next.localProfileId || "global");
    next.isPublic = false;
    next.public = false;
    next.shared = false;
    next.isPrivate = true;
    next.private = true;
    const ownerId = s(next.profileId);
    next.isFavorite = !!ownerId && favoriteProfileIds.includes(ownerId);
  }

  next.id = s(next.id) || `dartset_recovered_${hashString(`${next.profileId}|${next.name}|${Date.now()}`)}`;
  next.duplicateIds = uniqStrings(Array.isArray(next.duplicateIds) ? next.duplicateIds : []).filter((id) => id !== next.id);
  next.aliasIds = uniqStrings([...(Array.isArray(next.aliasIds) ? next.aliasIds : []), ...next.duplicateIds]).filter((id) => id !== next.id);
  next.linkedTargetLocalProfileId = next.scope === "public" ? null : (s(next.linkedTargetLocalProfileId) || null);
  next.linkedOwnerUserId = s(next.linkedOwnerUserId) || null;
  next.linkedSourceProfileId = next.scope === "public" ? null : (s(next.linkedSourceProfileId) || null);
  next.linkedSourceDartSetId = s(next.linkedSourceDartSetId) || null;
  next.ownerUserId = s(next.ownerUserId) || null;
  next.userId = s(next.userId) || null;
  next.accountId = s(next.accountId) || null;
  next.createdAt = n(next.createdAt, Date.now());
  next.updatedAt = n(next.updatedAt, next.createdAt);

  if (next.kind === "photo" && !next.mainImageUrl && !next.photoDataUrl && !next.photoAssetId) next.kind = next.presetId ? "preset" : "plain";
  return next;
}

function mergePrimaryDuplicates(list: any[], preferIncomingOnTie = false): DartSet[] {
  const byKey = new Map<string, DartSet>();
  const order: string[] = [];
  const idToKey = new Map<string, string>();

  const pickMetadataWinner = (a: DartSet, b: DartSet): DartSet => {
    const au = n(a?.updatedAt, 0);
    const bu = n(b?.updatedAt, 0);
    if (au !== bu) return au > bu ? a : b;
    if (preferIncomingOnTie) return a;
    const ac = n(a?.createdAt, 0);
    const bc = n(b?.createdAt, 0);
    if (ac !== bc) return ac > bc ? a : b;
    return scoreDartSetForCanonical(a) >= scoreDartSetForCanonical(b) ? a : b;
  };

  const pickImageWinner = (a: DartSet, b: DartSet): DartSet =>
    scoreDartSetForCanonical(a) >= scoreDartSetForCanonical(b) ? a : b;

  for (const raw of Array.isArray(list) ? list : []) {
    const normalized = normalizeDartSetForRuntime(raw);
    if (!normalized) continue;

    const ids = dartSetIdentityIds(normalized);
    let key = ids.map((id) => idToKey.get(id)).find(Boolean) || "";
    if (!key) {
      const exact = exactDuplicateKey(normalized);
      key = exact || `id:${normalized.id}`;
    }

    const old = byKey.get(key);
    if (!old) {
      byKey.set(key, normalized);
      order.push(key);
      for (const id of ids) idToKey.set(id, key);
      continue;
    }

    const winner = pickMetadataWinner(normalized, old);
    const loser = winner === normalized ? old : normalized;
    const imageSource = pickImageWinner(normalized, old);
    const merged: DartSet = applyMutationLockToSet(sanitizeDartSetForStorage({
      ...winner,
      brand: winner.brand || loser.brand,
      weightGrams: winner.weightGrams ?? loser.weightGrams,
      notes: winner.notes || loser.notes,
      mainImageUrl: winner.mainImageUrl || imageSource.mainImageUrl || loser.mainImageUrl || "",
      thumbImageUrl: winner.thumbImageUrl || imageSource.thumbImageUrl || loser.thumbImageUrl,
      photoDataUrl: winner.photoDataUrl || imageSource.photoDataUrl || loser.photoDataUrl,
      imageDataUrl: winner.imageDataUrl || imageSource.imageDataUrl || loser.imageDataUrl,
      mainImageDataUrl: winner.mainImageDataUrl || imageSource.mainImageDataUrl || loser.mainImageDataUrl,
      dartSetImageDataUrl: winner.dartSetImageDataUrl || imageSource.dartSetImageDataUrl || loser.dartSetImageDataUrl,
      photoThumbDataUrl: winner.photoThumbDataUrl || imageSource.photoThumbDataUrl || loser.photoThumbDataUrl,
      thumbDataUrl: winner.thumbDataUrl || imageSource.thumbDataUrl || loser.thumbDataUrl,
      thumbImageDataUrl: winner.thumbImageDataUrl || imageSource.thumbImageDataUrl || loser.thumbImageDataUrl,
      mainImageAssetId: winner.mainImageAssetId || imageSource.mainImageAssetId || loser.mainImageAssetId || null,
      thumbImageAssetId: winner.thumbImageAssetId || imageSource.thumbImageAssetId || loser.thumbImageAssetId || null,
      photoAssetId: winner.photoAssetId || imageSource.photoAssetId || loser.photoAssetId || null,
      favoriteProfileIds: Array.isArray(winner.favoriteProfileIds) ? winner.favoriteProfileIds : [],
      usageCount: Math.max(n(winner.usageCount, 0), n(loser.usageCount, 0)),
      lastUsedAt: Math.max(n(winner.lastUsedAt, 0), n(loser.lastUsedAt, 0)),
      createdAt: Math.min(n(winner.createdAt, Date.now()), n(loser.createdAt, Date.now())),
      updatedAt: Math.max(n(winner.updatedAt, 0), n(loser.updatedAt, 0)),
      duplicateIds: uniqStrings([winner.id, loser.id, winner.linkedSourceDartSetId, loser.linkedSourceDartSetId, ...(winner.duplicateIds || []), ...(loser.duplicateIds || []), ...(winner.aliasIds || []), ...(loser.aliasIds || [])]).filter((id) => id !== winner.id),
      aliasIds: uniqStrings([...(winner.aliasIds || []), ...(loser.aliasIds || []), winner.id, loser.id]).filter((id) => id !== winner.id),
    }) as DartSet, [winner, loser, normalized, old]);

    byKey.set(key, merged);
    for (const id of dartSetIdentityIds(merged)) idToKey.set(id, key);
  }

  return order.map((key) => byKey.get(key)).filter(Boolean) as DartSet[];
}

function recoveryKeysStrict(set: any): string[] {
  const ids = dartSetIdentityIds(set).map((id) => `id:${id}`);
  const exact = exactDuplicateKey(set);
  return uniqStrings([...ids, exact ? `exact:${exact}` : ""]);
}

function imageBankKeysForSet(set: any): string[] {
  return uniqStrings([
    ...recoveryKeysStrict(set),
    imageIdentity(set) ? `visual:${imageIdentity(set)}` : "",
  ]);
}

function extractImageBankEntry(raw: any): any | null {
  if (!raw || typeof raw !== "object") return null;
  const main = readMainImage(raw);
  const thumb = readThumbImage(raw) || main;
  const mainAsset = s(raw?.mainImageAssetId || raw?.photoAssetId || raw?.imageAssetId || raw?.dartSetImageAssetId || raw?.mediaAssetId || raw?.assetId || "");
  const thumbAsset = s(raw?.thumbImageAssetId || raw?.photoThumbAssetId || raw?.mainImageAssetId || raw?.photoAssetId || raw?.imageAssetId || "");
  if (!main && !thumb && !mainAsset && !thumbAsset) return null;
  const normalized = normalizeDartSetForRuntime(raw, { allowDeleted: true });
  if (!normalized) return null;
  return sanitizeDartSetForStorage({
    ...normalized,
    mainImageUrl: main || normalized.mainImageUrl || "",
    thumbImageUrl: thumb || normalized.thumbImageUrl,
    mainImageAssetId: mainAsset || normalized.mainImageAssetId || null,
    thumbImageAssetId: thumbAsset || normalized.thumbImageAssetId || null,
    photoAssetId: mainAsset || normalized.photoAssetId || null,
    photoDataUrl: raw.photoDataUrl || normalized.photoDataUrl,
    imageDataUrl: raw.imageDataUrl || normalized.imageDataUrl,
    mainImageDataUrl: raw.mainImageDataUrl || normalized.mainImageDataUrl,
    dartSetImageDataUrl: raw.dartSetImageDataUrl || normalized.dartSetImageDataUrl,
    photoThumbDataUrl: raw.photoThumbDataUrl || normalized.photoThumbDataUrl,
    thumbDataUrl: raw.thumbDataUrl || normalized.thumbDataUrl,
    thumbImageDataUrl: raw.thumbImageDataUrl || normalized.thumbImageDataUrl,
    // P0 V10: ne jamais fabriquer un nouveau updatedAt pendant une simple LECTURE.
    // Date.now() ici rendait l'entrée "plus récente" à chaque loadAll(), donc
    // rememberImagesForSets() recompressait/réécrivait toute la banque d'images
    // à chaque navigation jusqu'au QuotaExceededError.
    updatedAt: Math.max(n(normalized.updatedAt, 0), n(raw?.updatedAt, 0)),
  });
}

function compactImageBankEntry(raw: any): any {
  const entry: any = { ...(raw || {}) };
  const hasDurableAsset = !!(entry.mainImageAssetId || entry.thumbImageAssetId || entry.photoAssetId || entry.mediaAssetId || entry.assetId);
  // Ne jamais dupliquer la même image base64 dans 6 champs de la banque de secours.
  for (const key of ["photoDataUrl", "imageDataUrl", "mainImageDataUrl", "dartSetImageDataUrl", "photoThumbDataUrl", "thumbDataUrl", "thumbImageDataUrl"]) delete entry[key];
  if (hasDurableAsset) {
    if (typeof entry.mainImageUrl === "string" && entry.mainImageUrl.startsWith("data:image/")) entry.mainImageUrl = "";
    if (typeof entry.thumbImageUrl === "string" && entry.thumbImageUrl.startsWith("data:image/")) delete entry.thumbImageUrl;
  } else {
    // Sans asset persistant, on garde au maximum une seule image inline raisonnable.
    const main = typeof entry.mainImageUrl === "string" ? entry.mainImageUrl : "";
    const thumb = typeof entry.thumbImageUrl === "string" ? entry.thumbImageUrl : "";
    if (main.startsWith("data:image/") && main.length > MAX_DARTSET_IMAGE_DATA_URL_CHARS) entry.mainImageUrl = "";
    if (thumb.startsWith("data:image/")) {
      if (entry.mainImageUrl && thumb === entry.mainImageUrl) delete entry.thumbImageUrl;
      else if (thumb.length > 220_000) delete entry.thumbImageUrl;
    }
  }
  return entry;
}

function pruneImageBank(bank: Record<string, any>, maxKeys = 72): Record<string, any> {
  const rows = Object.entries(bank || {}).map(([key, value]) => ({ key, value: compactImageBankEntry(value), updatedAt: n(value?.mediaUpdatedAt || value?.updatedAt, 0), score: scoreDartSetForCanonical(value) }));
  rows.sort((a, b) => b.updatedAt - a.updatedAt || b.score - a.score);
  return Object.fromEntries(rows.slice(0, Math.max(12, maxKeys)).map(row => [row.key, row.value]));
}

function rememberImagesForSets(_rawList: any[]) {
  // V63 PERF/QUOTA : la banque d'images localStorage est désormais LECTURE SEULE.
  // Les originaux sont déjà persistés dans IndexedDB/R2 par le pipeline média.
  // Réécrire cette banque (souvent plusieurs centaines de Ko/Mo) à chaque mutation
  // était la source des QuotaExceededError visibles dans DevTools et pouvait bloquer
  // le thread principal pendant JSON.stringify + LZString + setItem.
  //
  // On garde la lecture des anciennes banques pour récupérer une image legacy, mais
  // on ne les regonfle plus. Une prochaine sauvegarde du set consolide sa référence
  // durable dans la source de vérité.
  return;
}

function bestRecoveryCandidate(indexes: { strict: Map<string, DartSet[]> }, set: any): DartSet | null {
  const candidates: DartSet[] = [];
  for (const key of recoveryKeysStrict(set)) candidates.push(...(indexes.strict.get(key) || []));
  return candidates.sort((a, b) => scoreDartSetForCanonical(b) - scoreDartSetForCanonical(a))[0] || null;
}

function recoverImageForSet(set: any): DartSet | null {
  if (!set) return null;
  const candidates = readImageRecoveryRaw();
  if (!candidates.length) return null;
  return bestRecoveryCandidate(buildRecoveryIndexes(candidates), set);
}

function buildRecoveryIndexes(rawRecovery: any[]) {
  const strict = new Map<string, DartSet[]>();
  const meta = cleanupDeletedKeys(readMeta());

  for (const raw of rawRecovery || []) {
    if (isDeletedByMeta(raw, meta)) continue;
    const ds = normalizeDartSetForRuntime(raw, { allowDeleted: true });
    if (!ds) continue;
    for (const key of recoveryKeysStrict(ds)) strict.set(key, [...(strict.get(key) || []), ds]);
  }

  const sort = (arr: DartSet[]) => arr.slice().sort((a, b) => scoreDartSetForCanonical(b) - scoreDartSetForCanonical(a));
  for (const [k, v] of Array.from(strict.entries())) strict.set(k, sort(v));
  return { strict };
}

function enrichImagesFromRecovery(primary: DartSet[], recoveryRaw: any[]): DartSet[] {
  if (!primary.length || !recoveryRaw.length) return primary;
  const indexes = buildRecoveryIndexes(recoveryRaw);

  return primary.map((item) => {
    const candidate = bestRecoveryCandidate(indexes, item);
    if (!candidate) return item;

    const hasMain = !!readMainImage(item);
    const hasThumb = !!readThumbImage(item);
    const candidateMain = readMainImage(candidate);
    const candidateThumb = readThumbImage(candidate);
    const itemHasMediaRef = Boolean(
      s((item as any)?.mainMediaKey || (item as any)?.r2MainMediaKey || (item as any)?.thumbMediaKey || (item as any)?.r2ThumbMediaKey) ||
      (item as any)?.mainImageAssetId || (item as any)?.thumbImageAssetId || (item as any)?.photoAssetId
    );
    const candidateHasMediaRef = Boolean(
      s((candidate as any)?.mainMediaKey || (candidate as any)?.r2MainMediaKey || (candidate as any)?.thumbMediaKey || (candidate as any)?.r2ThumbMediaKey) ||
      (candidate as any)?.mainImageAssetId || (candidate as any)?.thumbImageAssetId || (candidate as any)?.photoAssetId ||
      candidateMain || candidateThumb
    );
    if (hasMain && hasThumb && itemHasMediaRef) return item;
    if (!candidateHasMediaRef) return item;

    const next: any = { ...item };
    if (!hasMain && candidateMain) next.mainImageUrl = candidateMain;
    if (!hasThumb && (candidateThumb || candidateMain)) next.thumbImageUrl = candidateThumb || candidateMain;

    for (const key of ["photoDataUrl", "imageDataUrl", "mainImageDataUrl", "dartSetImageDataUrl", "photoThumbDataUrl", "thumbDataUrl", "thumbImageDataUrl"]) {
      if (!next[key] && (candidate as any)[key]) next[key] = (candidate as any)[key];
    }
    for (const key of ["mainImageAssetId", "thumbImageAssetId", "photoAssetId", "mainMediaKey", "thumbMediaKey", "r2MainMediaKey", "r2ThumbMediaKey"]) {
      if (!next[key] && (candidate as any)[key]) next[key] = (candidate as any)[key];
    }
    next.duplicateIds = uniqStrings([next.id, candidate.id, next.linkedSourceDartSetId, candidate.linkedSourceDartSetId, ...(next.duplicateIds || []), ...(candidate.duplicateIds || []), ...(next.aliasIds || []), ...(candidate.aliasIds || [])]).filter((id) => id && id !== next.id);
    next.aliasIds = uniqStrings([...(next.aliasIds || []), ...(candidate.aliasIds || []), candidate.id, candidate.linkedSourceDartSetId]).filter((id) => id && id !== next.id);
    if ((!next.presetId || next.kind === "plain") && candidate.presetId) {
      next.presetId = candidate.presetId;
      if (!next.kind || next.kind === "plain") next.kind = "preset";
    }
    if ((!next.kind || next.kind === "plain") && (candidateMain || candidateThumb)) next.kind = candidate.kind || "photo";
    next.mediaUpdatedAt = Math.max(n(next.mediaUpdatedAt, 0), n((candidate as any).mediaUpdatedAt, 0), n(candidate.updatedAt, 0));

    return sanitizeDartSetForStorage(next) as DartSet;
  });
}

function recoverMissingPublicDartSetsForSelector(primary: DartSet[], recoveryRaw: any[]): DartSet[] {
  const meta = cleanupDeletedKeys(readMeta());
  const primaryKeys = new Set<string>();
  const primaryIds = new Set<string>();
  for (const item of primary || []) {
    primaryKeys.add(canonicalKeyForSet(item));
    primaryKeys.add(visibleDartSetKey(item));
    primaryIds.add(s(item.id));
    for (const alias of uniqStrings([item.linkedSourceDartSetId, ...(item.duplicateIds || []), ...(item.aliasIds || [])])) primaryIds.add(alias);
  }

  const recovered: DartSet[] = [];
  for (const raw of Array.isArray(recoveryRaw) ? recoveryRaw : []) {
    if (!raw || typeof raw !== "object") continue;
    if (isLikelyBadRecoveredDartSet(raw)) continue;
    if (isDeletedByMeta(raw, meta)) continue;

    // Les projections ONLINE / profils liés ne doivent jamais être ajoutées comme
    // sets publics globaux. Elles servent seulement à résoudre images/stats.
    if (isLinkedRemoteLike(raw)) continue;

    const ds = normalizeDartSetForRuntime(raw, { allowDeleted: true });
    if (!ds) continue;
    if (isDeletedByMeta(ds, meta)) continue;
    if (isLinkedRemoteLike(ds)) continue;

    const owner = readOwnerProfileId(raw) || readOwnerProfileId(ds);
    const explicitPublic = isExplicitPublicDartSet(raw) || isExplicitPublicDartSet(ds);
    const publicOwner = isPublicOwnerProfileId(owner) || isPublicOwnerProfileId(ds.profileId);
    const explicitPrivate = isExplicitPrivateDartSet(raw) || isExplicitPrivateDartSet(ds);
    const privateTarget = Boolean(s(
      raw.privateProfileId || raw.linkedTargetLocalProfileId || raw.targetLocalProfileId || raw.targetProfileId ||
      (ds as any).privateProfileId || ds.linkedTargetLocalProfileId
    ));

    // On ne récupère que les vrais sets bibliothèque/publics. Un set privé avec
    // propriétaire concret ne doit pas être proposé à tout le monde.
    const looksPublic = explicitPublic || publicOwner || effectiveDartSetScope(raw) === "public" || effectiveDartSetScope(ds) === "public";
    if (!looksPublic) continue;
    if (explicitPrivate && !explicitPublic && !publicOwner) continue;
    if (privateTarget && !explicitPublic && !publicOwner) continue;

    const publicSet = sanitizeDartSetForStorage({
      ...ds,
      scope: "public",
      profileId: "global",
      ownerProfileId: undefined,
      localProfileId: undefined,
      privateProfileId: undefined,
      linkedTargetLocalProfileId: null,
      linkedSourceProfileId: null,
      linkedRemoteDartSet: false,
      linkedRemote: false,
      __linkedRemote: false,
      remoteDartSet: false,
      isPublic: true,
      public: true,
      shared: true,
      isPrivate: false,
      private: false,
    }) as DartSet;

    if (!publicSet?.id) continue;
    if (primaryIds.has(publicSet.id) || primaryIds.has(s(publicSet.linkedSourceDartSetId))) continue;
    if (primaryKeys.has(canonicalKeyForSet(publicSet)) || primaryKeys.has(visibleDartSetKey(publicSet))) continue;
    recovered.push(publicSet);
    primaryKeys.add(canonicalKeyForSet(publicSet));
    primaryKeys.add(visibleDartSetKey(publicSet));
    primaryIds.add(publicSet.id);
  }

  if (recovered.length) {
    diag("public-recovery:selector", {
      recovered: recovered.length,
      names: recovered.map((x) => `${x.name}:${x.id}`).slice(0, 12),
    });
  }
  return recovered;
}

function loadPrimaryAuthoritative(): DartSet[] {
  try {
    const primaryExists = hasLocalStorageKey(STORAGE_KEY);
    const primaryRaw = readPrimaryRaw();
    const recovery = readRecoveryRaw();
    const imageRecovery = readImageRecoveryRaw();

    // Source de vérité stricte : si dc_dart_sets_v1 existe, on ne recrée plus
    // aucun set sélectionnable depuis appStore/legacy. Ces sources peuvent être
    // en retard et réinjectaient les anciens statuts public/privé après édition.
    const raw = primaryExists
      ? filterOutPollutedDartSets(primaryRaw)
      : filterOutPollutedDartSets(recovery);

    rememberImagesForSets([...raw, ...imageRecovery]);
    const primary = mergePrimaryDuplicates(raw);
    const finalList = enrichImagesFromRecovery(primary, imageRecovery).filter((set) => !isLikelyBadRecoveredDartSet(set));
    installDartSetsDiagnostics(finalList, primaryExists ? [] : recovery);
    return finalList;
  } catch (err) {
    console.warn("[dartSetsStore] load error", err);
    return [];
  }
}

function stripHeavyInlineImagesForFallback(list: DartSet[]): DartSet[] {
  return (Array.isArray(list) ? list : []).map((item: any) => {
    const next: any = { ...(item || {}) };
    const imageKeys = ["mainImageUrl", "thumbImageUrl", "photoDataUrl", "imageDataUrl", "mainImageDataUrl", "dartSetImageDataUrl", "photoThumbDataUrl", "thumbDataUrl", "thumbImageDataUrl"];
    const hasDurableAsset = !!(next.mainImageAssetId || next.thumbImageAssetId || next.photoAssetId || next.mediaAssetId || next.assetId);

    if (hasDurableAsset) {
      // Les octets sont déjà en IndexedDB/R2 : localStorage ne doit conserver que
      // les références. Même une dataURL de 100 Ko répétée sur 20 sets suffit à
      // saturer WebView/Chrome et déclencher les freezes observés.
      for (const key of imageKeys) {
        if (typeof next[key] === "string" && next[key].startsWith("data:image/")) {
          if (key === "mainImageUrl") next[key] = "";
          else delete next[key];
        }
      }
    } else {
      // Legacy sans asset : ne jamais dupliquer la même photo dans plusieurs champs.
      let keptInline = false;
      for (const key of imageKeys) {
        const value = next[key];
        if (typeof value !== "string" || !value.startsWith("data:image/")) continue;
        if (!keptInline && value.length <= MAX_DARTSET_IMAGE_DATA_URL_CHARS) {
          keptInline = true;
          continue;
        }
        if (key === "mainImageUrl") next[key] = "";
        else delete next[key];
      }
    }
    if (next.kind === "photo" && !next.mainImageUrl && !next.photoDataUrl && !next.photoAssetId && !next.mainImageAssetId) next.kind = next.presetId ? "preset" : "plain";
    return next;
  }) as DartSet[];
}

function releaseDisposableDartSetLocalStorageSpace(list: DartSet[]) {
  try {
    // La banque est un cache legacy. Si tous les visuels inline ont déjà un asset
    // durable, elle ne sert plus à rien et peut libérer plusieurs Mo de quota.
    const allInlineHaveDurableAsset = (Array.isArray(list) ? list : []).every((item: any) => {
      const hasInline = [
        item?.mainImageUrl, item?.thumbImageUrl, item?.photoDataUrl, item?.imageDataUrl,
        item?.mainImageDataUrl, item?.dartSetImageDataUrl, item?.photoThumbDataUrl,
        item?.thumbDataUrl, item?.thumbImageDataUrl,
      ].some((value) => typeof value === "string" && value.startsWith("data:image/"));
      if (!hasInline) return true;
      return !!(item?.mainImageAssetId || item?.thumbImageAssetId || item?.photoAssetId || item?.mediaAssetId || item?.assetId);
    });
    if (allInlineHaveDurableAsset) localStorage.removeItem(IMAGE_BANK_KEY);

    // Les anciennes clés sont des duplications de la source officielle.
    for (const key of LEGACY_DARTSET_STORAGE_KEYS) {
      if (key !== STORAGE_KEY) localStorage.removeItem(key);
    }
  } catch {}
}

function savePrimary(list: DartSet[], reason = "save", bootRecovery = false): boolean {
  const cleanInput = filterOutPollutedDartSets(Array.isArray(list) ? list : []);
  rememberImagesForSets(cleanInput);
  releaseDisposableDartSetLocalStorageSpace(cleanInput);
  const sanitized = mergePrimaryDuplicates(cleanInput).map((item) => sanitizeDartSetForStorage(item)) as DartSet[];
  // PERF/QUOTA V70 : localStorage n'est plus un dépôt média. On compacte AVANT
  // le premier setItem au lieu d'essayer d'abord la version lourde puis d'attendre
  // un QuotaExceededError. Les images durables restent dans IndexedDB/R2.
  const localStoragePayload = stripHeavyInlineImagesForFallback(sanitized);
  let saved = false;

  try {
    saved = !!safeLocalStorageSetJson(STORAGE_KEY, localStoragePayload, {
      sanitizeImages: true,
      imageMaxChars: MAX_DARTSET_IMAGE_DATA_URL_CHARS,
      compressAboveChars: 4_000,
    });
  } catch (err) {
    console.warn("[dartSetsStore] save compact error", err);
    saved = false;
  }

  if (!saved) {
    diag("save:failed", { reason, count: sanitized.length });
    return false;
  }

  const meta = cleanupDeletedKeys(readMeta());
  writeMeta({ ...meta, initialized: true, ...(reason === "delete" && sanitized.length === 0 ? { explicitlyEmpty: true } : sanitized.length ? { explicitlyEmpty: false } : {}) });
  invalidateLoadAllCache();
  // During boot, the persisted store has not yet been installed in React.
  // Do not write to the previous account or queue a flush of its store.
  if (bootRecovery) {
    try { window.dispatchEvent(new Event("dc-dartsets-updated")); } catch {}
    return true;
  }

  // IMPORTANT PERF : savePrimary() peut être appelé pour un simple favori, un
  // compteur d'utilisation ou une édition de texte. On ne doit surtout pas
  // reprogrammer les images de TOUS les dartsets à chaque écriture. Les créations
  // et modifications de photo appellent mirrorOneDartSetMediaToR2() ci-dessous ;
  // le backfill legacy reste asynchrone et non bloquant.

  try {
    if (typeof window !== "undefined") {
      const w: any = window as any;
      try {
        if (w?.__appStore?.update) {
          w.__appStore.update((st: any) => {
            const prev = Array.isArray((st || {}).dartSets) ? (st || {}).dartSets : [];
            try {
              if (JSON.stringify(prev) === JSON.stringify(sanitized)) return st;
            } catch {}
            return { ...(st || {}), dartSets: sanitized };
          });
        }
      } catch (e) {
        console.warn("[dartSetsStore] appStore update failed", e);
      }
      window.dispatchEvent(new Event("dc-dartsets-updated"));
      try {
        if (reason !== "accountSync" && typeof w?.__markNasSyncDirty === "function") w.__markNasSyncDirty(`dartsets_${reason}`);
      } catch {}
      // Évite le cas constaté : l'utilisateur modifie un set puis rafraîchit
      // immédiatement avant que l'auto-save React/IDB n'ait persisté le store.
      try {
        // replaceAll est un bridge interne de réconciliation/hydratation, pas une
        // mutation utilisateur. Forcer ici un flush du store global pouvait
        // persister un snapshot React capturé AVANT un changement d'avatar/stats.
        // Les vraies mutations (create/update/delete/...) gardent le flush immédiat.
        const forceGlobalFlush = !["replaceAll", "accountSync"].includes(String(reason || ""));
        if (forceGlobalFlush && typeof w?.__flushLocalStoreNow === "function") {
          setTimeout(() => {
            try { w.__flushLocalStoreNow(`dartsets_${reason}`); } catch {}
          }, 0);
        }
      } catch {}
    }
  } catch {}

  diag("save:ok", { reason, count: sanitized.length, ids: sanitized.map((x) => `${x.name}:${x.id}`).slice(0, 8) });
  return true;
}

let loadAllCache: DartSet[] | null = null;
let allSelectableCache: DartSet[] | null = null;
let publicSelectorCache: DartSet[] | null = null;
const profileSelectorCache = new Map<string, DartSet[]>();

function invalidateLoadAllCache() {
  loadAllCache = null;
  allSelectableCache = null;
  publicSelectorCache = null;
  profileSelectorCache.clear();
}

// PERF V71: dc_dart_sets_v1 peut contenir plusieurs photos base64 compressées.
// Le relire/décompresser toutes les 750 ms bloquait le thread principal à chaque
// changement de page. Le cache reste désormais valide jusqu'à une vraie mutation.
function loadAll(): DartSet[] {
  if (loadAllCache) return loadAllCache.slice();
  loadAllCache = loadPrimaryAuthoritative();
  return loadAllCache.slice();
}

try {
  if (typeof window !== "undefined" && !(window as any).__dcDartSetsStoreCacheV71) {
    (window as any).__dcDartSetsStoreCacheV71 = true;
    for (const event of ["dc-dartsets-updated", "dc-profiles-updated", "dc-background-restore-finished"]) window.addEventListener(event, invalidateLoadAllCache);
    window.addEventListener("storage", (event: StorageEvent) => {
      const key = String(event?.key || "");
      if (!key || key === STORAGE_KEY || key === META_KEY || key === IMAGE_BANK_KEY || LEGACY_DARTSET_STORAGE_KEYS.includes(key)) {
        invalidateLoadAllCache();
      }
    });
  }
} catch {}

function collectProfileAliasIds(profileId: string): Set<string> {
  const aliases = new Set<string>();
  const add = (v: any) => { const id = s(v); if (id) aliases.add(id); };
  const pid = s(profileId);
  add(pid);

  const store = appStoreSnapshot();
  if (!store) return aliases;

  const roots = [
    store.currentProfile,
    store.activeProfile,
    store.profile,
    ...(Array.isArray(store.profiles) ? store.profiles : []),
    ...(Array.isArray(store.localProfiles) ? store.localProfiles : []),
    ...(Array.isArray(store.players) ? store.players : []),
  ].filter(Boolean);

  const profileKeys = ["id", "profileId", "localProfileId", "playerId", "pid", "uid", "linkedSourceLocalProfileId", "linkedTargetLocalProfileId", "ownerProfileId"];

  for (const obj of roots) {
    const vals = uniqStrings(profileKeys.map((k) => obj?.[k]));
    if (!vals.includes(pid)) continue;
    vals.forEach(add);
  }

  // Ne pas mapper un compte utilisateur vers le profil actif : en X01, cela
  // rend les sets privés du profil actif visibles pour les autres profils.
  return aliases;
}

function collectSelectableOwnerIds(set: any): string[] {
  return uniqStrings([
    set?.profileId,
    set?.profile_id,
    set?.ownerId,
    set?.userProfileId,
    set?.ownerProfileId,
    set?.localProfileId,
    set?.linkedTargetLocalProfileId,
    set?.privateProfileId,
    set?.targetLocalProfileId,
    set?.targetProfileId,
  ]).filter((id) => !isPublicOwnerProfileId(id));
}

function collectStrictProfileIds(profileId: string): Set<string> {
  const ids = new Set<string>();
  const add = (v: any) => {
    const id = s(v);
    if (id && !isPublicOwnerProfileId(id)) ids.add(id);
  };
  const pid = s(profileId);
  add(pid);

  // Alias stricts seulement : on ne prend que les identifiants portés par
  // l'objet profil qui correspond déjà à profileId. On ne mappe plus
  // accountId -> activeProfile, car cela rendait les sets privés visibles
  // pour plusieurs joueurs dans X01.
  try {
    const store = appStoreSnapshot();
    const roots = [
      store?.currentProfile,
      store?.activeProfile,
      store?.profile,
      ...(Array.isArray(store?.profiles) ? store.profiles : []),
      ...(Array.isArray(store?.localProfiles) ? store.localProfiles : []),
      ...(Array.isArray(store?.players) ? store.players : []),
    ].filter(Boolean);
    // UID de compte et propriétaire distant ne sont pas des identités joueur.
    const profileKeys = ["id", "profileId", "localProfileId", "playerId", "pid", "uuid"];
    const matches = roots.filter(obj => s(obj?.id) === pid);
    const candidates = matches.length ? matches : roots.filter(obj => profileKeys.some(key => s(obj?.[key]) === pid));
    const canonicalIds = uniqStrings(candidates.map(obj => obj?.id || obj?.profileId || obj?.localProfileId));
    if (canonicalIds.length <= 1) {
      for (const obj of candidates) {
        for (const alias of uniqStrings(profileKeys.map(key => obj?.[key]))) {
          const shared = roots.some(other => {
            const otherId = s(other?.id || other?.profileId || other?.localProfileId);
            return otherId && !canonicalIds.includes(otherId) && profileKeys.some(key => s(other?.[key]) === alias);
          });
          if (!shared) add(alias);
        }
      }
    }
  } catch {}

  return ids;
}

function dartSetMatchesAnyId(set: any, id: any): boolean {
  const sid = s(id);
  if (!sid || !set) return false;
  if (s(set.id) === sid) return true;
  if (s(set.linkedSourceDartSetId) === sid) return true;
  const ids = uniqStrings([...(Array.isArray(set.duplicateIds) ? set.duplicateIds : []), ...(Array.isArray(set.aliasIds) ? set.aliasIds : [])]);
  return ids.includes(sid);
}

function profileCanSeeDartSet(set: DartSet, profileId: string): boolean {
  if (!set) return false;
  if (isSelectablePublicForEveryProfile(set)) return true;

  // PRIVÉ = exclusif au profil propriétaire.
  // On n'utilise plus les alias de compte larges : ils rendaient Romrom / Zen JuJi
  // visibles chez Ninja, Chevroute, Lehna, etc.
  const profileIds = collectStrictProfileIds(profileId);
  if (!profileIds.size) return false;
  const owners = collectSelectableOwnerIds(set);
  if (!owners.length) return false;
  return owners.some((id) => profileIds.has(id));
}

function dedupeVisibleDartSets(list: DartSet[]): DartSet[] {
  const byKey = new Map<string, DartSet>();
  const order: string[] = [];
  for (const set of Array.isArray(list) ? list : []) {
    if (!set) continue;
    const key = visibleDartSetKey(set);
    const old = byKey.get(key);
    if (!old) {
      byKey.set(key, set);
      order.push(key);
      continue;
    }
    const winner = n(set.updatedAt, 0) > n(old.updatedAt, 0)
      ? set
      : n(set.updatedAt, 0) < n(old.updatedAt, 0)
      ? old
      : scoreDartSetForCanonical(set) > scoreDartSetForCanonical(old)
      ? set
      : old;
    const loser = winner === set ? old : set;
    byKey.set(key, sanitizeDartSetForStorage({
      ...winner,
      favoriteProfileIds: Array.isArray(winner.favoriteProfileIds) ? winner.favoriteProfileIds : [],
      // Visible merge : métadonnées les plus récentes, image la plus riche, aliases réunis.
      mainImageUrl: winner.mainImageUrl || loser.mainImageUrl || "",
      thumbImageUrl: winner.thumbImageUrl || loser.thumbImageUrl,
      duplicateIds: uniqStrings([winner.id, loser.id, winner.linkedSourceDartSetId, loser.linkedSourceDartSetId, ...(winner.duplicateIds || []), ...(loser.duplicateIds || []), ...(winner.aliasIds || []), ...(loser.aliasIds || [])]).filter((id) => id !== winner.id),
      aliasIds: uniqStrings([...(winner.aliasIds || []), ...(loser.aliasIds || []), winner.id, loser.id]).filter((id) => id !== winner.id),
    }) as DartSet);
  }
  return order.map((key) => byKey.get(key)).filter(Boolean) as DartSet[];
}

function findDartSetByIdIn(list: DartSet[], id: any): DartSet | undefined {
  const sid = s(id);
  if (!sid) return undefined;
  return (list || []).find((set) => dartSetMatchesAnyId(set, sid));
}

function deletionKeysForSet(set: any): string[] {
  if (!set) return [];
  const exact = exactDuplicateKey(set);
  return uniqStrings([
    ...dartSetIdentityIds(set).map((id) => `id:${id}`),
    s(set.linkedSourceDartSetId) ? `source:${s(set.linkedSourceDartSetId)}` : "",
    exact ? `exact:${exact}` : "",
  ]);
}

function markDeleted(set: DartSet) {
  const meta = cleanupDeletedKeys(readMeta());
  const deletedKeys = { ...(meta.deletedKeys || {}) };
  const now = Date.now();
  for (const key of deletionKeysForSet(set)) deletedKeys[key] = now;
  writeMeta({ ...meta, initialized: true, deletedKeys });
}
function mutationLockKeysForSet(set: any): string[] {
  if (!set) return [];
  return uniqStrings([
    ...dartSetIdentityIds(set).map((id) => `id:${id}`),
    s(set?.linkedSourceDartSetId) ? `source:${s(set.linkedSourceDartSetId)}` : "",
  ]);
}

function editableLockValues(set: any): DartSetMutationLock["values"] {
  const scope: "private" | "public" = effectiveDartSetScope(set);
  return {
    scope,
    profileId: scope === "public" ? "global" : s(set?.profileId || set?.privateProfileId || set?.ownerProfileId || set?.localProfileId || "global"),
    isFavorite: Boolean(set?.isFavorite),
    favoriteProfileIds: readFavoriteProfileIds(set),
    name: s(set?.name) || "Mes fléchettes",
    brand: s(set?.brand) || undefined,
    weightGrams: Number.isFinite(Number(set?.weightGrams)) ? Number(set.weightGrams) : undefined,
    notes: s(set?.notes) || undefined,
    bgColor: s(set?.bgColor) || undefined,
    kind: normalizeKind(set?.kind),
    presetId: s(set?.presetId) || undefined,
  };
}

function readMutationLockForSet(...sets: any[]): DartSetMutationLock | null {
  const meta = cleanupDeletedKeys(readMeta());
  let best: DartSetMutationLock | null = null;
  for (const set of sets || []) {
    for (const key of mutationLockKeysForSet(set)) {
      const lock = meta.mutationLocks?.[key];
      if (!lock) continue;
      if (!best || Number(lock.at || 0) > Number(best.at || 0)) best = lock;
    }
  }
  return best;
}

function applyMutationLockToSet<T extends any>(set: T, related: any[] = []): T {
  if (!set || typeof set !== "object") return set;
  const lock = readMutationLockForSet(set, ...(related || []));
  if (!lock?.values || Number(lock.at || 0) < n((set as any).updatedAt, 0)) return set;
  const values: any = { ...(lock.values || {}) };
  if (values.scope === "public") {
    values.profileId = "global";
    values.linkedTargetLocalProfileId = null;
    values.linkedSourceProfileId = null;
    values.isPublic = true;
    values.public = true;
    values.shared = true;
    values.isPrivate = false;
    values.private = false;
  } else if (values.scope === "private") {
    values.profileId = s(values.profileId || (set as any).profileId || "global");
    values.linkedTargetLocalProfileId = null;
    values.isPublic = false;
    values.public = false;
    values.shared = false;
    values.isPrivate = true;
    values.private = true;
  }
  return sanitizeDartSetForStorage({
    ...(set as any),
    ...values,
    updatedAt: Math.max(n((set as any).updatedAt, 0), Number(lock.at || 0)),
  }) as T;
}

function rememberMutationLock(before: any, after: any, reason: string) {
  try {
    const normalizedBefore = normalizeDartSetForRuntime(before, { allowDeleted: true });
    const normalizedAfter = normalizeDartSetForRuntime(after, { allowDeleted: true });
    if (!normalizedAfter) return;
    const meta = cleanupDeletedKeys(readMeta());
    const mutationLocks = { ...(meta.mutationLocks || {}) };
    const at = Date.now();
    const lock: DartSetMutationLock = { at, values: editableLockValues(normalizedAfter) };
    const keys = uniqStrings([
      ...mutationLockKeysForSet(normalizedBefore),
      ...mutationLockKeysForSet(normalizedAfter),
    ]);
    for (const key of keys) mutationLocks[key] = lock;
    writeMeta({ ...meta, initialized: true, mutationLocks });
    diag("mutation-lock:set", { reason, keys: keys.slice(0, 8), values: lock.values });
  } catch (err) {
    console.warn("[DartSetsDiag] mutation-lock failed", err);
  }
}


function findSameIdentitySet(list: DartSet[], incoming: DartSet): DartSet | undefined {
  return (Array.isArray(list) ? list : []).find((current) => {
    if (!current || !incoming) return false;
    if (dartSetMatchesAnyId(current, incoming.id) || dartSetMatchesAnyId(incoming, current.id)) return true;
    const a = s(current.linkedSourceDartSetId);
    const b = s(incoming.linkedSourceDartSetId);
    return !!a && !!b && a === b;
  });
}

function mergeImageFieldsKeepMetadata(authoritative: DartSet, imageSource: DartSet): DartSet {
  if (!authoritative || !imageSource) return authoritative;
  return sanitizeDartSetForStorage({
    ...authoritative,
    mainImageUrl: authoritative.mainImageUrl || imageSource.mainImageUrl || "",
    thumbImageUrl: authoritative.thumbImageUrl || imageSource.thumbImageUrl,
    photoDataUrl: authoritative.photoDataUrl || imageSource.photoDataUrl,
    imageDataUrl: authoritative.imageDataUrl || imageSource.imageDataUrl,
    mainImageDataUrl: authoritative.mainImageDataUrl || imageSource.mainImageDataUrl,
    dartSetImageDataUrl: authoritative.dartSetImageDataUrl || imageSource.dartSetImageDataUrl,
    photoThumbDataUrl: authoritative.photoThumbDataUrl || imageSource.photoThumbDataUrl,
    thumbDataUrl: authoritative.thumbDataUrl || imageSource.thumbDataUrl,
    thumbImageDataUrl: authoritative.thumbImageDataUrl || imageSource.thumbImageDataUrl,
    mainImageAssetId: authoritative.mainImageAssetId || imageSource.mainImageAssetId || null,
    thumbImageAssetId: authoritative.thumbImageAssetId || imageSource.thumbImageAssetId || null,
    photoAssetId: authoritative.photoAssetId || imageSource.photoAssetId || null,
    mainMediaKey: authoritative.mainMediaKey || imageSource.mainMediaKey || imageSource.r2MainMediaKey || null,
    thumbMediaKey: authoritative.thumbMediaKey || imageSource.thumbMediaKey || imageSource.r2ThumbMediaKey || null,
    r2MainMediaKey: authoritative.r2MainMediaKey || imageSource.r2MainMediaKey || imageSource.mainMediaKey || null,
    r2ThumbMediaKey: authoritative.r2ThumbMediaKey || imageSource.r2ThumbMediaKey || imageSource.thumbMediaKey || null,
    mediaUpdatedAt: Math.max(n(authoritative.mediaUpdatedAt, 0), n(imageSource.mediaUpdatedAt, 0), n(authoritative.updatedAt, 0), n(imageSource.updatedAt, 0)),
    kind: authoritative.kind === "plain" && imageSource.kind ? imageSource.kind : authoritative.kind,
    presetId: authoritative.presetId || imageSource.presetId,
    duplicateIds: uniqStrings([authoritative.id, imageSource.id, authoritative.linkedSourceDartSetId, imageSource.linkedSourceDartSetId, ...(authoritative.duplicateIds || []), ...(imageSource.duplicateIds || []), ...(authoritative.aliasIds || []), ...(imageSource.aliasIds || [])]).filter((id) => id !== authoritative.id),
    aliasIds: uniqStrings([...(authoritative.aliasIds || []), ...(imageSource.aliasIds || []), imageSource.id, imageSource.linkedSourceDartSetId]).filter((id) => id !== authoritative.id),
  }) as DartSet;
}

function mergeIncomingWithCurrentPrimary(incomingRaw: any[], reason: string): DartSet[] {
  const incoming = mergePrimaryDuplicates(filterOutPollutedDartSets(Array.isArray(incomingRaw) ? incomingRaw : []));
  const primaryExists = hasLocalStorageKey(STORAGE_KEY);
  const current = primaryExists ? loadPrimaryAuthoritative() : [];

  if (!primaryExists || current.length === 0) return incoming;

  const out: DartSet[] = [];
  for (const cur of current) out.push(cur);

  let keptLocal = 0;

  for (const inc of incoming) {
    const same = findSameIdentitySet(out, inc);
    if (same) {
      // dc_dart_sets_v1 reste autoritaire. Une copie IDB/NAS/appStore ne peut plus
      // réinjecter un ancien scope, propriétaire ou favori. Elle peut seulement
      // compléter une image manquante.
      const merged = applyMutationLockToSet(mergeImageFieldsKeepMetadata(same, inc), [same, inc]);
      const idx = out.findIndex((x) => String(x.id) === String(same.id));
      if (idx >= 0) out[idx] = merged;
      keptLocal += 1;
      continue;
    }

    const incExact = exactDuplicateKey(inc);
    const sameExact = incExact ? out.find((cur) => exactDuplicateKey(cur) === incExact) : undefined;
    if (sameExact) {
      const merged = applyMutationLockToSet(mergeImageFieldsKeepMetadata(sameExact, inc), [sameExact, inc]);
      const idx = out.findIndex((x) => String(x.id) === String(sameExact.id));
      if (idx >= 0) out[idx] = merged;
      keptLocal += 1;
      continue;
    }

    // Une clé primaire existe déjà : une copie appStore / IDB / NAS absente de
    // dc_dart_sets_v1 est considérée comme obsolète. On ne la réinjecte jamais.
    // Les vraies créations passent directement par createDartSet() et écrivent la
    // source officielle. Une restauration complète fonctionne toujours car elle
    // efface d'abord la source locale avant d'importer le snapshot.
    keptLocal += 1;
  }

  const merged = mergePrimaryDuplicates(out);
  diag("replaceAll:primary-authoritative", { reason, current: current.length, incoming: incoming.length, result: merged.length, keptLocal });
  return merged;
}

function replacePrimaryWith(list: any[], reason: string): boolean {
  const merged = mergeIncomingWithCurrentPrimary(Array.isArray(list) ? list : [], reason);
  const enriched = enrichImagesFromRecovery(merged, [...loadPrimaryAuthoritative(), ...readImageRecoveryRaw(), ...(Array.isArray(list) ? list : [])]);
  return savePrimary(enriched, reason);
}

function installDartSetsDiagnostics(list: DartSet[] = [], recovery: any[] = []) {
  try {
    if (typeof window === "undefined") return;
    const w: any = window as any;
    if (w.__DARTSETS_IMAGE_DIAG_INSTALLED__) return;
    w.__DARTSETS_IMAGE_DIAG_INSTALLED__ = true;
    w.__DARTSETS_IMAGE_DIAG = () => {
      const sets = loadPrimaryAuthoritative();
      const rows = sets.map((set) => ({
        id: set.id,
        name: set.name,
        scope: set.scope,
        profileId: set.profileId,
        kind: set.kind,
        presetId: set.presetId,
        main: Boolean(readMainImage(set)),
        thumb: Boolean(readThumbImage(set)),
        recoveredMain: Boolean(recoverImageForSet(set) && readMainImage(recoverImageForSet(set))),
        imageKeys: Object.keys(set || {}).filter((k) => /image|photo|thumb|asset|url/i.test(k)),
      }));
      console.table(rows);
      console.info("[DartSetsDiag] image recovery", { officialCount: sets.length, recoveryCount: readRecoveryRaw().length, bankCount: readImageBankRaw().length });
      return rows;
    };
    w.__DARTSETS_CLEAN_POLLUTION_NOW = () => {
      const before = readPrimaryRaw();
      const clean = filterOutPollutedDartSets(before);
      const ok = savePrimary(clean as any, "manual-clean-pollution");
      console.info("[DartSetsDiag] clean-pollution", { before: before.length, after: clean.length, ok });
      return { before: before.length, after: clean.length, ok };
    };
    w.__DARTSETS_SELECTABLE_DIAG = (profileId: string) => {
      const pid = s(profileId);
      const all = loadPrimaryAuthoritative();
      const selector = getDartSetsForProfile(pid);
      const rows = selector.map((set) => ({
        id: set.id,
        name: set.name,
        scope: effectiveDartSetScope(set),
        profileId: set.profileId,
        public: effectiveDartSetScope(set) === "public",
        visibleForProfile: pid ? profileCanSeeDartSet(set, pid) : false,
        owners: collectSelectableOwnerIds(set).join(","),
        hasImage: Boolean(readMainImage(set) || readThumbImage(set)),
      }));
      console.table(rows);
      console.info("[DartSetsDiag] selectable", { profileId: pid, officialTotal: all.length, selectorTotal: rows.length, visible: rows.filter((r) => r.visibleForProfile || r.public).length, public: rows.filter((r) => r.public).length });
      return rows;
    };
    diag("image-diag:installed", { officialCount: list.length, recoveryCount: recovery.length });
  } catch {}
}


function bgForPresetTheme(theme: any): string {
  const t = s(theme).toLowerCase();
  if (t === "gold" || t === "yellow") return "#8a6d3b";
  if (t === "red") return "#f05252";
  if (t === "green") return "#214c3d";
  if (t === "blue") return "#203f70";
  if (t === "pink") return "#e648b8";
  if (t === "purple") return "#4a2f70";
  if (t === "white") return "#4b4b4b";
  return "#25273a";
}

function getBuiltInPublicPresetDartSets(_existing: DartSet[] = []): DartSet[] {
  // Désactivé : le sélecteur ne doit jamais inventer de sets depuis les presets.
  // Il doit afficher uniquement les dartsets réellement présents dans MES FLÉCHETTES.
  return [];
}

function withSelectorPublicFallback(visible: DartSet[], _all: DartSet[], reason: string): DartSet[] {
  const cleanVisible = dedupeVisibleDartSets((visible || []).filter((set) => !isLikelyBadRecoveredDartSet(set)));
  try {
    diag("selector:official-only", {
      reason,
      count: cleanVisible.length,
      publicCount: cleanVisible.filter((set) => effectiveDartSetScope(set) === "public").length,
      privateCount: cleanVisible.filter((set) => effectiveDartSetScope(set) !== "public").length,
      names: cleanVisible.map((x) => `${x.name}:${x.scope}:${x.profileId}`).slice(0, 16),
    });
  } catch {}
  return cleanVisible;
}

// -------------------------------------------------------------
// API publique
// -------------------------------------------------------------

// Anciennes sauvegardes stockaient le favori sur le profil et non sur le set.
function legacyProfileFavoriteId(profileId: string): string {
  const aliases = collectStrictProfileIds(profileId);
  const store = appStoreSnapshot();
  const profiles = Array.isArray(store?.profiles) ? store.profiles : [];
  const profile = profiles.find((p: any) => aliases.has(s(p?.id)));
  return s(profile?.favoriteDartSetId ?? profile?.privateInfo?.favoriteDartSetId ?? profile?.privateInfo?.preferredDartSetId);
}

export function isDartSetFavoriteForProfile(set: any, profileId: string): boolean {
  const pid = s(profileId);
  if (!set || !pid || !profileCanSeeDartSet(set, pid)) return false;
  const aliases = collectStrictProfileIds(pid);
  const hasFavorite = (item: any) => readFavoriteProfileIds(item).some(id => aliases.has(id));
  if (hasFavorite(set)) return true;
  if (loadAll().some(item => profileCanSeeDartSet(item, pid) && hasFavorite(item))) return false;
  const edited = readMeta().favoriteEditedProfiles || {};
  if (Array.from(aliases).some(id => edited[id])) return false;
  return dartSetMatchesAnyId(set, legacyProfileFavoriteId(pid));
}

export function getDartSetOwnerProfileId(set: DartSet, profiles: Array<{id: string}>): string | undefined {
  if (!set || effectiveDartSetScope(set) !== "private") return undefined;
  const matches = profiles.filter(p => profileCanSeeDartSet(set, s(p.id)));
  return matches.length === 1 ? s(matches[0].id) : undefined;
}

function dartSetNeedsDedicatedR2Media(set: any): boolean {
  if (!set || typeof set !== "object") return false;
  const main = String(readMainImage(set) || "").trim();
  const thumb = String(readThumbImage(set) || main || "").trim();
  // Les presets du catalogue sont déjà embarqués dans /assets et n'ont aucun
  // intérêt à être recopiés dans le R2 utilisateur. En revanche une photo choisie
  // depuis la galerie du téléphone doit TOUJOURS avoir ses objets dédiés.
  if (set?.kind === "photo") return Boolean(main || thumb);
  return [main, thumb, set?.photoDataUrl, set?.mainImageDataUrl, set?.photoThumbDataUrl]
    .some((value) => {
      const raw = String(value || "").trim();
      return raw.startsWith("data:image/") || raw.startsWith("blob:");
    });
}

function mirrorOneDartSetMediaToR2(set: DartSet | null | undefined): void {
  if (!set || !dartSetNeedsDedicatedR2Media(set)) return;
  const id = String(set.id || "").trim();
  if (!id) return;
  const main = String(readMainImage(set) || "").trim();
  const thumb = String(readThumbImage(set) || main || "").trim();
  const updatedAt = Number(set.mediaUpdatedAt || set.createdAt || set.updatedAt || Date.now()) || Date.now();
  if (main) void captureUserMediaFallback(dartSetMainMediaKey(id), main, { kind: "dartset_main", updatedAt }).catch(() => undefined);
  if (thumb) void captureUserMediaFallback(dartSetThumbMediaKey(id), thumb, { kind: "dartset_thumb", updatedAt }).catch(() => undefined);
}

function backfillDartSetMediaToR2(list: DartSet[]): void {
  for (const set of list || []) {
    const id = String(set?.id || "").trim();
    if (!id || r2BackfilledDartSetIds.has(id)) continue;
    if (!dartSetNeedsDedicatedR2Media(set)) continue;
    r2BackfilledDartSetIds.add(id);
    try {
      mirrorOneDartSetMediaToR2(set);
    } catch {
      r2BackfilledDartSetIds.delete(id);
    }
  }
}

export function getCanonicalDartSetMediaRefs(set: DartSet | null | undefined): { main: string | null; thumb: string | null } {
  const id = s(set?.id);
  if (!id) return { main: null, thumb: null };
  const hasUserMedia = Boolean(
    set?.kind === "photo" || set?.mainImageAssetId || set?.thumbImageAssetId || set?.photoAssetId ||
    set?.photoDataUrl || set?.imageDataUrl || set?.mainImageDataUrl || set?.dartSetImageDataUrl ||
    (typeof set?.mainImageUrl === "string" && (set.mainImageUrl.startsWith("data:image/") || set.mainImageUrl.startsWith("/media/") || /^https?:\/\//i.test(set.mainImageUrl)))
  );
  if (!hasUserMedia) return { main: null, thumb: null };
  return {
    main: s(set?.mainMediaKey || set?.r2MainMediaKey) || dartSetMainMediaKey(id),
    thumb: s(set?.thumbMediaKey || set?.r2ThumbMediaKey) || dartSetThumbMediaKey(id),
  };
}

/** Recovery only from the already selected, persisted account store, not media or another namespace. */
export function recoverDartSetsFromPersistedStore(list: unknown): boolean {
  if (!Array.isArray(list)) return false;
  invalidateLoadAllCache();
  const current = mergePrimaryDuplicates(filterOutPollutedDartSets(readPrimaryRaw()));
  if (current.length || readMeta().explicitlyEmpty) return false;
  const candidates = mergeExplicitLibrarySources([], list.filter(raw => s(raw?.id) && s(raw?.name)));
  return candidates.length > 0 && savePrimary(candidates as DartSet[], "bootRecovery", true);
}

export function hasExplicitlyEmptyDartSets(): boolean {
  return readMeta().explicitlyEmpty === true && loadAll().length === 0;
}

/** Authenticated account sync is an explicit collection source, unlike image recovery. */
export function mergeDartSetsFromAccountSync(list: DartSet[]): boolean {
  if (!Array.isArray(list)) return false;
  const current = loadAll();
  const deleted = readCollectionDeletions("dart_sets") || {};
  const eligible = (set: any) => !dartSetIdentityIds(set).some(id => !!deleted[id]);
  // Account sync is not an image-recovery source: existing IDs must also be
  // reconciled, including newer scope, owner and favorite metadata.
  const remote = filterOutPollutedDartSets(list).filter(eligible).filter(raw => !isLinkedRemoteLike(raw));
  const merged = mergePrimaryDuplicates([...current.filter(eligible), ...remote], true);
  const enriched = enrichImagesFromRecovery(merged, [...current, ...remote]);
  return savePrimary(enriched, "accountSync");
}

export function getAllDartSets(): DartSet[] {
  const list = loadAll();
  backfillDartSetMediaToR2(list);
  return list;
}

export function getAllSelectableDartSets(): DartSet[] {
  if (allSelectableCache) return allSelectableCache.slice();
  // MES FLÉCHETTES = bibliothèque officielle créée par l'utilisateur.
  // On accepte aussi les dartsets explicites présents dans appStore/anciennes clés
  // pour réparer les publics perdus, mais jamais les presets inventés / profils / teams / URLs.
  const list = dedupeVisibleDartSets(
    loadAll().filter((set) => !isLikelyBadRecoveredDartSet(set))
  );
  allSelectableCache = list;
  backfillDartSetMediaToR2(list);
  return list.slice();
}

export function setAllDartSets(list: DartSet[]) {
  return replacePrimaryWith(Array.isArray(list) ? list : [], "setAll");
}



function isSelectablePublicForEveryProfile(set: any): boolean {
  if (!set || isLikelyBadRecoveredDartSet(set) || isLinkedRemoteLike(set)) return false;

  const owner = readOwnerProfileId(set);
  const hasPrivateTarget = Boolean(s(set?.privateProfileId || set?.linkedTargetLocalProfileId || set?.targetLocalProfileId || set?.targetProfileId));

  // Public explicite : source de vérité. On ignore les vieux flags private
  // résiduels quand scope/visibility/access/isPublic/public/shared dit public.
  if (isExplicitPublicDartSet(set)) return true;

  // CORRECTION X01 : les vrais sets de bibliothèque "publics" de ton app sont
  // souvent stockés en legacy avec profileId vide/global, mais gardent encore
  // scope/private=true après plusieurs migrations. Le propriétaire est alors le
  // seul signal fiable : aucun propriétaire concret = public pour tous.
  // On protège quand même les vrais privés ciblés : privateProfileId / linkedTarget...
  // gardent le set exclusif.
  if (!hasPrivateTarget && (!hasConcreteOwnerProfileId(owner) || isPublicOwnerProfileId(owner))) return true;

  return false;
}

function isOwnerlessExplicitPublicForSelector(raw: any): boolean {
  if (!raw || typeof raw !== "object") return false;
  if (isLikelyBadRecoveredDartSet(raw) || isLinkedRemoteLike(raw)) return false;

  // Cas demandé : dartset de bibliothèque sans propriétaire local.
  // Certains anciens sets publics n'ont plus le flag scope/public après édition,
  // mais restent volontairement sans owner : ils doivent être visibles par tous.
  const owner = readOwnerProfileId(raw);
  const ownerIsEmptyOrGlobal = !hasConcreteOwnerProfileId(owner) || isPublicOwnerProfileId(owner);
  if (!ownerIsEmptyOrGlobal) return false;

  const hasPrivateTarget = Boolean(
    s(raw?.privateProfileId || raw?.linkedTargetLocalProfileId || raw?.targetLocalProfileId || raw?.targetProfileId)
  );
  if (hasPrivateTarget) return false;
  if (isExplicitPrivateDartSet(raw) && !isExplicitPublicDartSet(raw)) return false;

  return true;
}

function collectOwnerlessPublicRecoveryCandidates(primary: DartSet[]): DartSet[] {
  const seenIds = new Set<string>();
  const seenVisible = new Set<string>();

  for (const set of primary || []) {
    for (const id of uniqStrings([set?.id, set?.linkedSourceDartSetId, ...(set?.duplicateIds || []), ...(set?.aliasIds || [])])) {
      seenIds.add(id);
    }
    seenVisible.add(visibleDartSetKey(set));
  }

  const out: DartSet[] = [];
  for (const raw of readRecoveryRaw()) {
    if (!isOwnerlessExplicitPublicForSelector(raw)) continue;

    const candidate = normalizeDartSetForRuntime(
      {
        ...raw,
        scope: "public",
        profileId: "global",
        ownerProfileId: undefined,
        localProfileId: undefined,
        privateProfileId: undefined,
        linkedTargetLocalProfileId: null,
        isPublic: true,
        public: true,
        shared: true,
        isPrivate: false,
        private: false,
      },
      { allowDeleted: true }
    );
    if (!candidate || isDeletedByMeta(candidate, cleanupDeletedKeys(readMeta())) || !isSelectablePublicForEveryProfile(candidate)) continue;

    const ids = uniqStrings([candidate.id, candidate.linkedSourceDartSetId, ...(candidate.duplicateIds || []), ...(candidate.aliasIds || [])]);
    if (ids.some((id) => seenIds.has(id))) continue;

    const key = visibleDartSetKey(candidate);
    if (key && seenVisible.has(key)) continue;

    out.push(candidate);
    ids.forEach((id) => seenIds.add(id));
    if (key) seenVisible.add(key);
  }

  if (out.length) {
    diag("selector:ownerless-public-recovery", {
      recovered: out.length,
      names: out.map((x) => `${x.name}:${x.id}`).slice(0, 20),
    });
  }
  return out;
}

export function getPublicDartSetsForSelector(): DartSet[] {
  if (publicSelectorCache) return publicSelectorCache.slice();
  // Sélecteurs de partie : publics disponibles pour ABSOLUMENT tous les joueurs.
  // Base officielle : dc_dart_sets_v1 normalisé.
  const primary = loadAll();
  const publicFromPrimary = primary
    .map((item: any) => normalizeDartSetForRuntime(item, { allowDeleted: true }))
    .filter(Boolean)
    .filter((set: any) => isSelectablePublicForEveryProfile(set))
    .map((set: any) => sanitizeDartSetForStorage({
      ...set,
      scope: "public",
      profileId: "global",
      ownerProfileId: undefined,
      localProfileId: undefined,
      privateProfileId: undefined,
      linkedTargetLocalProfileId: null,
      isPublic: true,
      public: true,
      shared: true,
      isPrivate: false,
      private: false,
    }) as DartSet);

  // IMPORTANT X01 : dc_dart_sets_v1 peut exister mais être incomplet après des
  // anciens patchs. Dans ce cas, les sets publics visibles dans MES FLÉCHETTES
  // sont parfois encore seulement dans appStore/legacy. On les récupère ici
  // uniquement pour le sélecteur, sans ouvrir les privés propriétaires.
  const missingPublicFallback = recoverMissingPublicDartSetsForSelector(primary, readRecoveryRaw());

  // Cas demandé : tout set sans propriétaire concret et sans cible privée doit
  // être visible pour tous les joueurs. Cette récupération est volontairement
  // limitée aux sources dartSets explicites, pas à la banque d’images.
  const ownerlessPublicFallback = collectOwnerlessPublicRecoveryCandidates(primary);

  publicSelectorCache = dedupeVisibleDartSets([
    ...publicFromPrimary,
    ...missingPublicFallback.map(set => ({ ...set, favoriteProfileIds: [], isFavorite: false })),
    ...ownerlessPublicFallback.map(set => ({ ...set, favoriteProfileIds: [], isFavorite: false })),
  ]);
  return publicSelectorCache.slice();
}

export function getDartSetsForProfile(profileId: string): DartSet[] {
  const pid = s(profileId);
  const cached = profileSelectorCache.get(pid);
  if (cached) return cached.slice();
  const all = getAllSelectableDartSets();
  const publics = getPublicDartSetsForSelector();
  const privateForOwner = all.filter((set) => {
    if (!set || isLikelyBadRecoveredDartSet(set) || isLinkedRemoteLike(set)) return false;
    if (isSelectablePublicForEveryProfile(set)) return false;
    // Tout ce qui n'est pas public est privé : visible seulement si le propriétaire
    // matche le profil demandé. Aucun fallback global, aucun privé des autres.
    return pid ? profileCanSeeDartSet(set, pid) : false;
  });
  const result = withSelectorPublicFallback([...publics, ...privateForOwner], all, `profile:${pid || "none"}`)
    .map((set) => ({ ...set, isFavorite: isDartSetFavoriteForProfile(set, pid) } as DartSet));
  try {
    diag("selector:profile-result", {
      profileId: pid,
      all: all.length,
      result: result.length,
      publicResult: result.filter((x) => isSelectablePublicForEveryProfile(x)).length,
      privateResult: result.filter((x) => !isSelectablePublicForEveryProfile(x)).length,
      names: result.map((x) => `${x.name}:${x.scope}:${x.profileId}`).slice(0, 20),
    });
  } catch {}
  profileSelectorCache.set(pid, result);
  return result.slice();
}

export function findRecoverableDartSetsForProfile(profileId: string): DartSet[] {
  const pid = s(profileId);
  if (!pid || !hasLocalStorageKey(STORAGE_KEY)) return [];
  const current = loadPrimaryAuthoritative();
  const meta = cleanupDeletedKeys(readMeta());
  const owners = collectStrictProfileIds(pid);
  const result: DartSet[] = [];
  for (const raw of readRecoveryRaw()) {
    if (!s(raw?.id || raw?.dartSetId || raw?.setId) || !s(raw?.name) || isLinkedRemoteLike(raw) || isLikelyBadRecoveredDartSet(raw)) continue;
    // Ambiguous or contradictory ownership is not a recovery candidate.
    const explicitPublic = isExplicitPublicDartSet(raw);
    const explicitPrivate = isExplicitPrivateDartSet(raw);
    const owner = readOwnerProfileId(raw);
    if (explicitPublic && explicitPrivate) continue;
    if (explicitPublic ? !isPublicOwnerProfileId(owner) : !owners.has(owner)) continue;
    if (isDeletedByMeta(raw, meta)) continue;
    const candidate = normalizeDartSetForRuntime(raw);
    if (!candidate || readMutationLockForSet(candidate) || !profileCanSeeDartSet(candidate, pid)) continue;
    const collision = (set: DartSet) => !!findSameIdentitySet([set],candidate) ||
      (Boolean(exactDuplicateKey(candidate)) && exactDuplicateKey(candidate) === exactDuplicateKey(set));
    if (current.some(collision) || result.some(collision)) continue;
    result.push(candidate);
  }
  return result.sort((a,b)=>a.name.localeCompare(b.name));
}

/** Called only after a user explicitly selects a missing record in the picker. */
export function recoverMissingDartSetForProfile(profileId: string, id: string): boolean {
  const candidate = findRecoverableDartSetsForProfile(profileId).find(set=>set.id===id);
  if (!candidate) return false;
  const current = loadPrimaryAuthoritative();
  return savePrimary([...current, candidate], "manualMissingDartSetRecovery");
}

export function getDartSetById(id: DartSetId): DartSet | undefined {
  return findDartSetByIdIn(loadAll(), id);
}

export function getCanonicalDartSetId(id: DartSetId | null | undefined, profileId?: string | null): string | null {
  const sid = s(id);
  if (!sid) return null;
  const pid = s(profileId);
  const visible = pid ? getDartSetsForProfile(pid) : [];
  const visibleHit = findDartSetByIdIn(visible, sid);
  if (visibleHit?.id) return String(visibleHit.id);
  const globalHit = findDartSetByIdIn(loadAll(), sid);
  return globalHit?.id ? String(globalHit.id) : sid;
}

export function getDartSetAliases(id: DartSetId | null | undefined): string[] {
  const set = getDartSetById(s(id));
  if (!set) return s(id) ? [s(id)] : [];
  return uniqStrings([set.id, set.linkedSourceDartSetId, ...(set.duplicateIds || []), ...(set.aliasIds || [])]);
}

/**
 * Image du preset d'origine, volontairement indépendante des URLs enregistrées
 * sur le dartset. Utile lorsqu'une ancienne sauvegarde contient encore une URL
 * distante/éphémère cassée alors que le preset livré avec l'app est valide.
 */
export function getDartSetPresetImageSrc(set: any, preferThumb = false): string | null {
  const preset = resolvePresetForSet(set);
  if (!preset) return null;
  const src = preferThumb
    ? s(preset?.imgUrlThumb || preset?.imgUrlMain || "")
    : s(preset?.imgUrlMain || preset?.imgUrlThumb || "");
  return src || null;
}

export function getDartSetMainImageSrc(set: any): string | null {
  const src = readMainImage(set);
  if (src) return src;
  const recovered = recoverImageForSet(set);
  const recoveredSrc = recovered ? readMainImage(recovered) || readThumbImage(recovered) : "";
  if (!recoveredSrc) {
    diag("image:missing", { id: set?.id, name: set?.name, presetId: set?.presetId, keys: Object.keys(set || {}).filter((k) => /image|photo|thumb|asset|url/i.test(k)) });
  }
  return recoveredSrc || null;
}

export function getDartSetThumbImageSrc(set: any): string | null {
  const src = readThumbImage(set) || readMainImage(set);
  if (src) return src;
  const recovered = recoverImageForSet(set);
  const recoveredSrc = recovered ? readThumbImage(recovered) || readMainImage(recovered) : "";
  return recoveredSrc || null;
}

/**
 * Résolution locale ultra-légère (RAM/IndexedDB uniquement). Utilisée dans les
 * grilles où lancer une restauration NAS/R2 pour 9 cartes en parallèle ferait
 * ramer la navigation.
 */
export async function resolveDartSetLocalImageSrc(set: any, preferThumb = false): Promise<string | null> {
  if (!set || typeof set !== "object") return null;
  const primary = preferThumb
    ? (getDartSetThumbImageSrc(set) || getDartSetMainImageSrc(set) || "")
    : (getDartSetMainImageSrc(set) || getDartSetThumbImageSrc(set) || "");
  if (primary && /^(data:image\/|blob:|\/assets\/|\/images\/|\.\.?\/)/i.test(primary)) return primary;

  const ids = uniqStrings([
    set?.id, set?.dartSetId, set?.setId, set?.linkedSourceDartSetId, set?.sourceDartSetId,
    set?.remoteDartSetId, set?.originalId,
    ...(Array.isArray(set?.duplicateIds) ? set.duplicateIds : []),
    ...(Array.isArray(set?.aliasIds) ? set.aliasIds : []),
  ]);
  const localKeys = preferThumb
    ? [...ids.map(dartSetThumbMediaKey), ...ids.map(dartSetMainMediaKey)]
    : [...ids.map(dartSetMainMediaKey), ...ids.map(dartSetThumbMediaKey)];
  const local = await readFirstLocalUserMediaFallback(localKeys);
  if (local) return local;

  const recoveredSet = recoverImageForSet(set);
  if (recoveredSet && recoveredSet !== set) {
    const recoveredLocal = preferThumb
      ? (getDartSetThumbImageSrc(recoveredSet) || getDartSetMainImageSrc(recoveredSet) || "")
      : (getDartSetMainImageSrc(recoveredSet) || getDartSetThumbImageSrc(recoveredSet) || "");
    if (recoveredLocal && /^(data:image\/|blob:|\/assets\/|\/images\/|\.\.?\/)/i.test(recoveredLocal)) return recoveredLocal;
  }

  // IMPORTANT V73 : cette fonction s'appelle LOCAL. Une ancienne URL /media ou
  // https cassée ne doit donc plus être renvoyée comme si elle avait été retrouvée
  // localement. X01 arrêtait alors son pipeline et n'essayait jamais le fallback R2.
  const preset = getDartSetPresetImageSrc(set, preferThumb);
  if (preset && /^(data:image\/|blob:|\/assets\/|\/images\/|\.\.?\/)/i.test(preset)) return preset;
  return null;
}

/**
 * Résout en priorité l'image restaurée dans le coffre média local. Les anciens
 * backups peuvent référencer le même dartset avec un id source, un alias ou un
 * id fusionné ; toutes ces identités sont donc essayées avant l'ancienne URL.
 */
/**
 * Relance une récupération après l'échec réel d'un <img>. Contrairement au
 * résolveur normal, la source primaire cassée est explicitement exclue : on force
 * coffre local / alias / R2 / preset avant de rendre la main à l'UI.
 */
export async function resolveDartSetRecoveryImageSrc(
  set: any,
  preferThumb = false,
  failedSrcInput: string | null = null,
): Promise<string | null> {
  if (!set || typeof set !== "object") return null;
  const failedSrc = s(failedSrcInput);
  const ids = uniqStrings([
    set?.id,
    set?.dartSetId,
    set?.setId,
    set?.linkedSourceDartSetId,
    set?.sourceDartSetId,
    set?.remoteDartSetId,
    set?.originalId,
    ...(Array.isArray(set?.duplicateIds) ? set.duplicateIds : []),
    ...(Array.isArray(set?.aliasIds) ? set.aliasIds : []),
  ]);

  const localKeys = preferThumb
    ? [...ids.map(dartSetThumbMediaKey), ...ids.map(dartSetMainMediaKey)]
    : [...ids.map(dartSetMainMediaKey), ...ids.map(dartSetThumbMediaKey)];
  const local = await readFirstLocalUserMediaFallback(localKeys);
  if (local && local !== failedSrc) return local;

  const remoteKeys = uniqStrings([
    preferThumb ? set?.r2ThumbMediaKey : set?.r2MainMediaKey,
    preferThumb ? set?.r2MainMediaKey : set?.r2ThumbMediaKey,
    ...ids.flatMap((id) => preferThumb
      ? [dartSetThumbMediaKey(id), dartSetMainMediaKey(id)]
      : [dartSetMainMediaKey(id), dartSetThumbMediaKey(id)]),
  ]).slice(0, 10);

  for (const key of remoteKeys) {
    const kind = key.includes(":thumb:") || key.includes("thumb") ? "dartset_thumb" : "dartset_main";
    const recovered = await resolveUserMediaFallback(key, "", {
      kind,
      allowR2: true,
      mirrorRecoveredToR2: true,
    }).catch(() => "");
    if (recovered && recovered !== failedSrc) return recovered;
  }

  const candidate = recoverImageForSet(set);
  if (candidate && candidate !== set) {
    const candidateIds = uniqStrings([
      candidate?.id,
      candidate?.linkedSourceDartSetId,
      ...(Array.isArray(candidate?.duplicateIds) ? candidate.duplicateIds : []),
      ...(Array.isArray(candidate?.aliasIds) ? candidate.aliasIds : []),
    ]);
    const candidateLocalKeys = preferThumb
      ? [...candidateIds.map(dartSetThumbMediaKey), ...candidateIds.map(dartSetMainMediaKey)]
      : [...candidateIds.map(dartSetMainMediaKey), ...candidateIds.map(dartSetThumbMediaKey)];
    const candidateLocal = await readFirstLocalUserMediaFallback(candidateLocalKeys);
    if (candidateLocal && candidateLocal !== failedSrc) return candidateLocal;
  }

  const preset = getDartSetPresetImageSrc(set, preferThumb);
  return preset && preset !== failedSrc ? preset : null;
}

export async function resolveDartSetBestImageSrc(set: any, preferThumb = false): Promise<string | null> {
  if (!set || typeof set !== "object") return null;

  const primary = preferThumb
    ? (getDartSetThumbImageSrc(set) || getDartSetMainImageSrc(set) || "")
    : (getDartSetMainImageSrc(set) || getDartSetThumbImageSrc(set) || "");

  // Une photo importée est déjà autonome (data/blob) et les assets packagés sont locaux.
  // Avant, même ces images déclenchaient des lectures IndexedDB puis jusqu'à 6 recherches
  // de fallback/R2 avant d'être rendues, ce qui ralentissait les pages et pouvait laisser
  // un médaillon vide plusieurs secondes.
  if (primary && /^(data:image\/|blob:|\/assets\/|\/images\/|\.\.?\/)/i.test(primary)) {
    return primary;
  }

  const ids = uniqStrings([
    set?.id,
    set?.dartSetId,
    set?.setId,
    set?.linkedSourceDartSetId,
    set?.sourceDartSetId,
    set?.remoteDartSetId,
    set?.originalId,
    ...(Array.isArray(set?.duplicateIds) ? set.duplicateIds : []),
    ...(Array.isArray(set?.aliasIds) ? set.aliasIds : []),
  ]);

  const localKeys = preferThumb
    ? [...ids.map(dartSetThumbMediaKey), ...ids.map(dartSetMainMediaKey)]
    : [...ids.map(dartSetMainMediaKey), ...ids.map(dartSetThumbMediaKey)];
  const local = await readFirstLocalUserMediaFallback(localKeys);
  if (local) return local;

  // Les photos de dartsets sont déjà sauvegardées dans le coffre média/R2 par
  // DartSetsPanel. Le sélecteur X01 ne consultait pourtant que l'IndexedDB local :
  // après une réinstallation Android ou un nettoyage du cache, il retombait donc
  // directement sur une ancienne URL cassée. On tente maintenant le média dédié
  // R2 (id courant + alias historiques) avant cette URL. Travail async uniquement.
  const remoteKeys = uniqStrings([
    preferThumb ? set?.r2ThumbMediaKey : set?.r2MainMediaKey,
    preferThumb ? set?.r2MainMediaKey : set?.r2ThumbMediaKey,
    ...ids.slice(0, 3).flatMap((id) => preferThumb
      ? [dartSetThumbMediaKey(id), dartSetMainMediaKey(id)]
      : [dartSetMainMediaKey(id), dartSetThumbMediaKey(id)]),
  ]).slice(0, 6);

  for (const key of remoteKeys) {
    const kind = key.includes(":thumb:") || key.includes("thumb") ? "dartset_thumb" : "dartset_main";
    const recovered = await resolveUserMediaFallback(key, primary, {
      kind,
      allowR2: true,
      mirrorRecoveredToR2: true,
    }).catch(() => "");
    if (recovered) return recovered;
  }

  return primary || getDartSetPresetImageSrc(set, preferThumb);
}

function normalizeDartSetMutationPatch(patch: any): any {
  const next: any = { ...(patch || {}) };
  if (Object.prototype.hasOwnProperty.call(next, "scope")) {
    const scope: "private" | "public" = next.scope === "public" ? "public" : "private";
    next.scope = scope;
    if (scope === "public") {
      next.profileId = "global";
      next.ownerProfileId = undefined;
      next.localProfileId = undefined;
      next.linkedTargetLocalProfileId = null;
      next.linkedSourceProfileId = null;
      next.linkedRemoteDartSet = false;
      next.linkedRemote = false;
      next.__linkedRemote = false;
      next.remoteDartSet = false;
      next.isPublic = true;
      next.public = true;
      next.shared = true;
      next.isPrivate = false;
      next.private = false;
    } else {
      next.profileId = s(next.profileId || next.privateProfileId || next.ownerProfileId || next.localProfileId || "global");
      next.linkedTargetLocalProfileId = null;
      next.linkedRemoteDartSet = false;
      next.linkedRemote = false;
      next.__linkedRemote = false;
      next.remoteDartSet = false;
      next.isPublic = false;
      next.public = false;
      next.shared = false;
      next.isPrivate = true;
      next.private = true;
    }
  }
  return next;
}

export function createDartSet(input: {
  profileId: string;
  name: string;
  brand?: string;
  weightGrams?: number;
  notes?: string;
  mainImageUrl: string;
  thumbImageUrl?: string;
  bgColor?: string;
  kind?: "plain" | "preset" | "photo";
  presetId?: string | null;
  photoDataUrl?: string | null;
  imageDataUrl?: string | null;
  mainImageDataUrl?: string | null;
  dartSetImageDataUrl?: string | null;
  photoThumbDataUrl?: string | null;
  thumbDataUrl?: string | null;
  thumbImageDataUrl?: string | null;
  scope?: "private" | "public";
}): DartSet | undefined {
  const all = loadAll();
  const now = Date.now();
  const wantedScope: "private" | "public" = input.scope === "public" ? "public" : "private";
  const payload = normalizeDartSetForRuntime(normalizeDartSetMutationPatch({
    ...input,
    profileId: wantedScope === "public" ? "global" : input.profileId,
    id: `dartset_${now}_${Math.random().toString(16).slice(2)}`,
    createdAt: now,
    updatedAt: now,
    mediaUpdatedAt: input.mainImageUrl || input.photoDataUrl || input.mainImageDataUrl ? now : undefined,
    scope: wantedScope,
  }));
  if (!payload) return undefined;

  // Aucun remplacement implicite par nom : deux sets portant le même nom peuvent
  // être différents. On bloque uniquement un double-clic créant exactement le
  // même visuel dans les cinq secondes.
  const exact = exactDuplicateKey(payload);
  const rapidDuplicate = exact
    ? all.find((set) => exactDuplicateKey(set) === exact && now - n(set.createdAt, 0) < 5_000)
    : undefined;
  if (rapidDuplicate) {
    diag("create:rapid-duplicate-ignored", { existing: rapidDuplicate.id, name: payload.name });
    return rapidDuplicate;
  }

  const next = [...all, payload];
  if (!savePrimary(next, "create")) return undefined;
  const created = getDartSetById(payload.id) || payload;
  mirrorOneDartSetMediaToR2(created);
  diag("create:ok", { id: payload.id, name: payload.name, profileId: payload.profileId, scope: payload.scope });
  return created;
}

export function updateDartSet(id: DartSetId, patch: Partial<Omit<DartSet, "id" | "createdAt">>): DartSet | undefined {
  const mutationPatch = normalizeDartSetMutationPatch(patch);
  const imagePatchKeys = [
    "mainImageUrl", "thumbImageUrl", "photoDataUrl", "imageDataUrl",
    "mainImageDataUrl", "dartSetImageDataUrl", "photoThumbDataUrl",
    "thumbDataUrl", "thumbImageDataUrl", "mainImageAssetId",
    "thumbImageAssetId", "photoAssetId", "presetId", "kind",
  ];
  const mediaChanged = imagePatchKeys.some((key) => Object.prototype.hasOwnProperty.call(mutationPatch, key));
  if (mediaChanged) mutationPatch.mediaUpdatedAt = Date.now();
  const all = loadAll();
  const target = findDartSetByIdIn(all, id);
  if (!target) {
    diag("update:not-found", { id, patch: mutationPatch });
    return undefined;
  }

  const lockDraft = sanitizeDartSetForStorage({
    ...target,
    ...mutationPatch,
    id: target.id,
    updatedAt: Date.now(),
  }) as DartSet;
  rememberMutationLock(target, lockDraft, "update");

  const next = all.map((set) => {
    if (!dartSetMatchesAnyId(set, target.id) && !dartSetMatchesAnyId(set, id)) return set;
    return sanitizeDartSetForStorage({
      ...set,
      ...mutationPatch,
      id: set.id,
      duplicateIds: uniqStrings([...(set.duplicateIds || []), ...(Array.isArray((mutationPatch as any).duplicateIds) ? (mutationPatch as any).duplicateIds : [])]),
      aliasIds: uniqStrings([...(set.aliasIds || []), ...(Array.isArray((mutationPatch as any).aliasIds) ? (mutationPatch as any).aliasIds : [])]),
      updatedAt: Date.now(),
    }) as DartSet;
  });

  const saved = savePrimary(next, "update");
  if (!saved) return undefined;
  const updated = getDartSetById(target.id);
  // Une photo importée depuis la galerie/fichier est scellée immédiatement sous
  // dartset_main:<id> et dartset_thumb:<id>. Les modifications purement textuelles
  // ne rechargent rien si le manifeste R2 indique déjà la même version.
  mirrorOneDartSetMediaToR2(updated);
  diag("update:ok", { id, canonicalId: target.id, name: updated?.name, profileId: updated?.profileId, scope: updated?.scope, isFavorite: updated?.isFavorite });
  return updated;
}

export function deleteDartSet(id: DartSetId): boolean {
  const all = loadAll();
  const target = findDartSetByIdIn(all, id);
  if (!target) {
    diag("delete:not-found", { id, count: all.length });
    return false;
  }

  markDeleted(target);
  const targetExact = exactDuplicateKey(target);
  const targetAliases = new Set(uniqStrings([target.id, target.linkedSourceDartSetId, ...(target.duplicateIds || []), ...(target.aliasIds || []), id]));

  const filtered = all.filter((set) => {
    if (dartSetMatchesAnyId(set, id)) return false;
    if (targetAliases.has(set.id) || targetAliases.has(s(set.linkedSourceDartSetId))) return false;
    // On supprime les vrais doublons exacts, jamais un autre set ayant seulement le même nom.
    if (targetExact && exactDuplicateKey(set) === targetExact) return false;
    return true;
  });

  const ok = savePrimary(filtered, "delete");
  if (ok) {
    const ids = Array.from(targetAliases);
    rememberCollectionDeletions("dart_sets", Object.fromEntries(ids.map(id => [id, Date.now()])));
    for (const mediaId of ids) {
      void Promise.allSettled([
        deleteAccountR2Media(dartSetMainMediaKey(mediaId)),
        deleteAccountR2Media(dartSetThumbMediaKey(mediaId)),
        deleteDirectR2MediaFallback(dartSetMainMediaKey(mediaId)),
        deleteDirectR2MediaFallback(dartSetThumbMediaKey(mediaId)),
      ]);
    }
  }
  diag("delete:result", { id, canonicalId: target.id, name: target.name, before: all.length, after: filtered.length, ok });
  return ok;
}

/**
 * Affecte UN DartSet préféré à un profil local. Contrairement au toggle legacy,
 * cette API est exclusive : changer de DartSet retire l'ancien favori uniquement
 * pour ce profil, sans modifier les favoris des autres joueurs.
 */
export function assignPreferredDartSetToProfile(profileId: string, dartSetId?: DartSetId | null): boolean {
  const pid = s(profileId);
  if (!pid) return false;
  const targetId = s(dartSetId);
  if (isPublicOwnerProfileId(pid)) return false;
  let all = loadAll();
  let target = targetId ? findDartSetByIdIn(all, targetId) : undefined;
  // Un public récupéré et proposé dans le sélecteur doit aussi être attribuable.
  if (targetId && !target) {
    const visible = findDartSetByIdIn(getDartSetsForProfile(pid), targetId);
    if (visible && isSelectablePublicForEveryProfile(visible) && !isLinkedRemoteLike(visible)) {
      target = sanitizeDartSetForStorage(visible) as DartSet;
      all = [...all, target];
    }
  }
  if (targetId && (!target || !profileCanSeeDartSet(target, pid))) return false;

  const aliases = collectStrictProfileIds(pid);
  let changed = all.length !== loadAll().length;
  const changes: Array<[DartSet, DartSet]> = [];
  const next = all.map((set) => {
    const current = readFavoriteProfileIds(set);
    const stripped = current.filter((id) => !aliases.has(id));
    const isTarget = !!target && String(set.id) === String(target.id);
    const favoriteProfileIds = isTarget ? uniqStrings([...stripped, pid]) : stripped;
    const same = favoriteProfileIds.length === current.length && favoriteProfileIds.every((id, index) => id === current[index]);
    const nextGlobalCompat = effectiveDartSetScope(set) === "private" && favoriteProfileIds.includes(s(set.profileId));
    if (same && Boolean(set.isFavorite) === nextGlobalCompat) return set;
    changed = true;
    const updated = { ...set, favoriteProfileIds, isFavorite: nextGlobalCompat, updatedAt: Date.now() };
    changes.push([set, updated]);
    return updated;
  });
  const previousMeta = readMeta();
  const legacyId = legacyProfileFavoriteId(pid);
  if (!changed && !legacyId) return true;
  for (const [before, after] of changes) rememberMutationLock(before, after, "assignPreferred");
  const ok = savePrimary(next, "assignPreferred");
  if (!ok) writeMeta(previousMeta);
  if (ok) {
    const meta = readMeta();
    writeMeta({ ...meta, favoriteEditedProfiles: { ...meta.favoriteEditedProfiles, ...Object.fromEntries(Array.from(aliases).map(id => [id, true])) } });
    try {
      (window as any).__appStore?.update?.((st: any) => ({ ...st, profiles: (st.profiles || []).map((p: any) => aliases.has(s(p.id)) ? { ...p, updatedAt: Date.now(), favoriteDartSetId: target?.id || null, privateInfo: p.privateInfo ? { ...p.privateInfo, favoriteDartSetId: target?.id || null, preferredDartSetId: target?.id || null } : p.privateInfo } : p) }));
    } catch {}
    invalidateLoadAllCache();
    try { window.dispatchEvent(new CustomEvent("dc-dartsets-updated", { detail: { reason: "assign-preferred", profileId: pid, dartSetId: target?.id || null } })); } catch {}
  }
  return ok;
}

export function setFavoriteDartSet(profileId: string, dartSetId: DartSetId) {
  const pid = s(profileId);
  if (!pid) return false;
  const set = findDartSetByIdIn(getDartSetsForProfile(pid), dartSetId);
  if (!set) return false;
  return assignPreferredDartSetToProfile(pid, isDartSetFavoriteForProfile(set, pid) ? null : set.id);
}

export function bumpDartSetUsage(dartSetId: DartSetId) {
  const set = getDartSetById(dartSetId);
  if (!set) return;
  const now = Date.now();
  return updateDartSet(set.id, { usageCount: (set.usageCount ?? 0) + 1, lastUsedAt: now } as any);
}

export function getFavoriteDartSetForProfile(profileId: string): DartSet | undefined {
  const visible = getDartSetsForProfile(profileId);
  const byPriority = (a: DartSet, b: DartSet) => {
    const favA = isDartSetFavoriteForProfile(a, profileId) ? 1 : 0;
    const favB = isDartSetFavoriteForProfile(b, profileId) ? 1 : 0;
    if (favA !== favB) return favB - favA;
    const usageA = Number(a.usageCount || 0);
    const usageB = Number(b.usageCount || 0);
    if (usageA !== usageB) return usageB - usageA;
    return String(a.name || "").localeCompare(String(b.name || ""), undefined, { sensitivity: "base", numeric: true });
  };

  return visible.filter((set) => isDartSetFavoriteForProfile(set, profileId)).sort(byPriority)[0];
}

export function replaceAllDartSets(list: DartSet[]) {
  return replacePrimaryWith(Array.isArray(list) ? list : [], "replaceAll");
}

/**
 * Restauration depuis une sauvegarde utilisateur.
 *
 * Contrairement à replaceAllDartSets(), une restauration doit pouvoir
 * réintroduire un set absent/supprimé localement. Les métadonnées sauvegardées
 * (nom, propriétaire, favori, visibilité, preset, médias, etc.) restent
 * prioritaires ; les médias locaux servent uniquement de secours.
 */
export function restoreDartSetsFromBackup(list: DartSet[]): boolean {
  const rawIncoming = Array.isArray(list) ? list : [];
  if (!rawIncoming.length) return false;

  // Un tombstone ou mutation lock de cet appareil ne doit jamais annuler une
  // restauration explicite. On ne nettoie que les identités réellement
  // présentes dans la sauvegarde.
  const meta = cleanupDeletedKeys(readMeta());
  const deletedKeys = { ...(meta.deletedKeys || {}) };
  const mutationLocks = { ...(meta.mutationLocks || {}) };
  for (const raw of rawIncoming) {
    const normalized = normalizeDartSetForRuntime(raw, { allowDeleted: true });
    if (!normalized) continue;
    for (const key of deletionKeysForSet(normalized)) delete deletedKeys[key];
    for (const key of mutationLockKeysForSet(normalized)) delete mutationLocks[key];
  }
  writeMeta({ ...meta, deletedKeys, mutationLocks });

  const incoming = mergePrimaryDuplicates(filterOutPollutedDartSets(rawIncoming));
  if (!incoming.length) return false;

  const current = loadPrimaryAuthoritative();
  const merged: DartSet[] = current.slice();

  for (const restored of incoming) {
    const same = findSameIdentitySet(merged, restored);
    if (same) {
      const idx = merged.findIndex((set) => String(set.id) === String(same.id));
      const authoritative = mergeImageFieldsKeepMetadata(restored, same);
      if (idx >= 0) merged[idx] = authoritative;
      else merged.push(authoritative);
    } else {
      merged.push(restored);
    }
  }

  const canonical = mergePrimaryDuplicates(merged);
  const enriched = enrichImagesFromRecovery(
    canonical,
    [...current, ...readImageRecoveryRaw(), ...rawIncoming]
  );
  return savePrimary(enriched, "restoreBackup");
}

