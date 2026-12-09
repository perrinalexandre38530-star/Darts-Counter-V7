import { apiDelete, apiGet, apiPost, buildApiUrl, readNasAccessToken } from "./apiClient";
import type { StorageDestinationId, StoragePlanId } from "./storagePlans";
import {
  createDirectR2Backup,
  deleteDirectR2Backup,
  downloadDirectR2Backup,
  emptyDirectR2Trash,
  getDirectR2Usage,
  createDirectR2StorageCheckout,
  verifyDirectR2StorageCheckout,
  getDirectR2BillingStatus,
  isDirectR2BackupId,
  isDirectR2PremiumWriteAllowed,
  listDirectR2Backups,
  restoreDirectR2Backup,
} from "./directR2BackupApi";

export type AccountStoragePreference = {
  user_id?: string;
  plan_id: StoragePlanId | string;
  desired_plan_id?: StoragePlanId | string | null;
  storage_provider: "local_device" | "external_manual" | "cloud_r2" | "nas_founder" | string;
  quota_bytes: number | string;
  used_bytes: number | string;
  billing_exempt?: boolean;
  billing_status?: "free" | "pending" | "active" | "past_due" | "cancelled" | string;
  stripe_customer_id?: string | null;
  stripe_subscription_id?: string | null;
  current_period_end?: string | null;
  metadata?: Record<string, any>;
  created_at?: string;
  updated_at?: string;
};

export type AccountStorageUsage = {
  ok: boolean;
  preference: AccountStoragePreference;
  usedBytes: number;
  quotaBytes: number;
  remainingBytes: number;
  percentUsed: number;
  requiresPayment?: boolean;
  desiredPlanId?: string | null;
  freeCloud?: {
    enabled: boolean;
    limitBytes: number;
    usedBytes: number;
    remainingBytes: number;
  };
};

export type CloudObjectIndexItem = {
  id: string;
  object_key: string;
  object_provider: string;
  object_type: string;
  sport?: string | null;
  title?: string | null;
  size_bytes: number | string;
  checksum?: string | null;
  metadata?: Record<string, any>;
  is_deleted?: boolean;
  created_at?: string;
  updated_at?: string;
};

export function storageDestinationToProvider(destination: StorageDestinationId | string) {
  const raw = String(destination || "").trim();
  if (raw === "device_file" || raw === "external_sd_manual" || raw === "personal_cloud_manual") return "external_manual";
  if (raw === "cloud_r2") return "cloud_r2";
  if (raw === "google_drive" || raw === "onedrive" || raw === "dropbox") return raw;
  if (raw === "founder_nas") return "nas_founder";
  return "local_device";
}

function toNumber(value: any, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export async function getAccountStoragePreferences(): Promise<AccountStoragePreference> {
  const res: any = await apiGet("/account/storage-preferences");
  return res?.preference || res;
}

export async function getAccountStorageUsage(): Promise<AccountStorageUsage> {
  // R2 direct est désormais la source canonique du droit PREMIUM et du quota.
  // Cela supprime toute dépendance au NAS pour savoir si un utilisateur peut écrire dans R2.
  try {
    const direct = await getDirectR2Usage();
    const preference: AccountStoragePreference = {
      plan_id: direct.planId,
      storage_provider: "cloud_r2",
      quota_bytes: direct.quotaBytes,
      used_bytes: direct.usedBytes,
      billing_status: direct.billingStatus,
      billing_exempt: direct.billingExempt,
    };
    return {
      ok: true, preference,
      usedBytes: direct.usedBytes, quotaBytes: direct.quotaBytes,
      remainingBytes: direct.remainingBytes, percentUsed: direct.percentUsed,
      requiresPayment: direct.premiumRequired === true,
    };
  } catch {
    // Ne jamais retomber sur le NAS pour déterminer un droit R2 : si la route
    // directe n'est pas joignable, on verrouille par sécurité sans générer de 502 NAS.
    const preference: AccountStoragePreference = {
      plan_id: "free_test_100mb",
      storage_provider: "cloud_r2",
      quota_bytes: 0,
      used_bytes: 0,
      billing_status: "locked",
      billing_exempt: false,
    };
    return {
      ok: false,
      preference,
      usedBytes: 0,
      quotaBytes: 0,
      remainingBytes: 0,
      percentUsed: 0,
      requiresPayment: true,
    };
  }
}

export async function saveAccountStoragePreferences(args: {
  planId: StoragePlanId | string;
  storageDestination: StorageDestinationId | string;
  metadata?: Record<string, any>;
}): Promise<{ ok: boolean; preference: AccountStoragePreference; requiresPayment?: boolean; desiredPlanId?: string; paymentMessage?: string; plan?: any }> {
  // La destination est une préférence locale de l'appareil. Ne plus appeler le
  // proxy NAS ici : cela supprimait de la réactivité et générait des 502 inutiles.
  const storageProvider = storageDestinationToProvider(args.storageDestination);
  let direct: any = null;
  if (storageProvider === "cloud_r2") direct = await getDirectR2Usage().catch(() => null);
  const requiresPayment = storageProvider === "cloud_r2" && direct?.writeAllowed !== true;
  const preference: AccountStoragePreference = {
    plan_id: direct?.planId || args.planId,
    desired_plan_id: args.planId,
    storage_provider: storageProvider,
    quota_bytes: Number(direct?.quotaBytes || 0),
    used_bytes: Number(direct?.usedBytes || 0),
    billing_status: String(direct?.billingStatus || (requiresPayment ? "locked" : "local")),
    billing_exempt: direct?.billingExempt === true,
    metadata: { ...(args.metadata || {}), selectedDestination: args.storageDestination, selectedAt: new Date().toISOString() },
  };
  return {
    ok: true, preference, requiresPayment, desiredPlanId: String(args.planId || ""),
    paymentMessage: requiresPayment ? "Cloud R2 verrouillé : active une offre PREMIUM avant toute sauvegarde cloud." : undefined,
  };
}

export async function listCloudObjects(filters?: { objectType?: string; sport?: string; includeDeleted?: boolean; limit?: number }, options?: { assertRequestCurrent?: (headers?: Headers) => void }): Promise<CloudObjectIndexItem[]> {
  const params = new URLSearchParams();
  if (filters?.objectType) params.set("objectType", filters.objectType);
  if (filters?.sport) params.set("sport", filters.sport);
  if (filters?.includeDeleted) params.set("includeDeleted", "1");
  if (filters?.limit) params.set("limit", String(filters.limit));
  const qs = params.toString();
  const res: any = await apiGet(`/account/cloud-objects${qs ? `?${qs}` : ""}`, options);
  return Array.isArray(res?.objects) ? res.objects : [];
}

export async function upsertCloudObjectIndex(input: {
  objectKey: string;
  objectType: string;
  objectProvider?: "r2" | "nas" | "external" | string;
  sport?: string | null;
  title?: string | null;
  sizeBytes?: number;
  checksum?: string | null;
  metadata?: Record<string, any>;
}): Promise<{ ok: boolean; object: CloudObjectIndexItem; usage: AccountStorageUsage }> {
  return apiPost("/account/cloud-objects", input) as any;
}

export async function deleteCloudObjectIndex(id: string): Promise<{ ok: boolean; usage: AccountStorageUsage }> {
  if (isDirectR2BackupId(id)) return deleteDirectR2Backup(id, false) as any;
  return apiDelete(`/account/cloud-objects/${encodeURIComponent(id)}`) as any;
}

export async function recalculateAccountStorageUsage(): Promise<AccountStorageUsage> {
  const res: any = await apiPost("/account/storage-usage/recalculate", {});
  const preference = res?.preference || {};
  const usedBytes = toNumber(res?.usedBytes ?? preference.used_bytes, 0);
  const quotaBytes = toNumber(res?.quotaBytes ?? preference.quota_bytes, 0);
  return {
    ...res,
    ok: !!res?.ok,
    preference,
    usedBytes,
    quotaBytes,
    remainingBytes: Math.max(0, quotaBytes - usedBytes),
    percentUsed: quotaBytes > 0 ? Math.min(100, Math.max(0, (usedBytes / quotaBytes) * 100)) : 0,
  };
}

export type StorageBillingInterval = "monthly" | "yearly";

export async function createStorageCheckoutSession(args: {
  planId: StoragePlanId | string;
  interval: StorageBillingInterval;
  successUrl?: string;
  cancelUrl?: string;
}): Promise<{ ok: boolean; url?: string; sessionId?: string; plan?: any; interval?: StorageBillingInterval; error?: string; missingEnv?: string; message?: string; stripeMode?: string; priceId?: string; stripeErrorCode?: string; stripeErrorType?: string }> {
  return createDirectR2StorageCheckout({
    planId: args.planId,
    interval: args.interval,
    successUrl: args.successUrl,
    cancelUrl: args.cancelUrl,
  }) as any;
}


export function submitStorageCheckoutRedirect(args: {
  planId: StoragePlanId | string;
  interval: StorageBillingInterval;
}) {
  if (typeof window === "undefined") {
    throw new Error("Redirection Stripe indisponible hors navigateur.");
  }
  const token = readNasAccessToken();
  if (!token) {
    throw new Error("Session absente : reconnecte-toi avant d'ouvrir Stripe.");
  }

  // Navigation directe, pas de fetch et pas de formulaire caché.
  // Ça contourne les blocages CORS/proxy/PWA : le navigateur quitte l'app,
  // le backend crée la session Checkout, puis répond en 303 vers Stripe.
  const url = buildApiUrl("/account/storage/checkout", {
    planId: String(args.planId || ""),
    interval: String(args.interval || "monthly"),
    redirect: "1",
    access_token: token,
  });

  window.location.assign(url);
}

export async function verifyStorageCheckoutSession(sessionId: string): Promise<{ ok: boolean; activated?: boolean; plan?: any; preference?: AccountStoragePreference; usage?: AccountStorageUsage; message?: string; error?: string }> {
  const res: any = await verifyDirectR2StorageCheckout(sessionId);
  if (res?.usage) {
    const direct = res.usage;
    res.usage = {
      ok: true,
      preference: {
        plan_id: direct.planId, storage_provider: "cloud_r2", quota_bytes: direct.quotaBytes, used_bytes: direct.usedBytes,
        billing_status: direct.billingStatus, billing_exempt: direct.billingExempt,
      },
      usedBytes: direct.usedBytes, quotaBytes: direct.quotaBytes, remainingBytes: direct.remainingBytes, percentUsed: direct.percentUsed,
    };
  }
  return res;
}


export type StorageStripeStatus = {
  ok: boolean;
  configured: boolean;
  provider?: "stripe" | string;
  mode?: "test" | "live" | "missing" | "unknown" | string;
  secretKeyConfigured?: boolean;
  priceCount?: number;
  configuredPriceCount?: number;
  missingEnv?: string[];
  webhookStorageConfigured?: boolean;
  webhookFallbackConfigured?: boolean;
  webhookSecretEnvName?: string | null;
  webhookEndpoint?: string;
  checkoutEndpoint?: string;
  successCancelBaseUrl?: string | null;
  prices?: Array<{
    planId: string;
    planLabel: string;
    interval: "monthly" | "yearly" | string;
    envName: string;
    priceId: string;
    configured: boolean;
    expectedAmountCents?: number;
    expectedCurrency?: string;
  }>;
  verifiedPrices?: Array<Record<string, any>>;
  message?: string;
  error?: string;
};

export async function getStorageStripeStatus(verify = false): Promise<StorageStripeStatus> {
  return getDirectR2BillingStatus(verify) as any;
}


export type SupabaseAccountStatus = {
  ok: boolean;
  configured: boolean;
  provider?: "supabase_minimal" | string;
  projectUrlConfigured?: boolean;
  projectHost?: string | null;
  anonKeyConfigured?: boolean;
  serviceRoleKeyConfigured?: boolean;
  anonKeyKind?: string;
  serviceKeyKind?: string;
  missingEnv?: string[];
  usage?: string;
  auth?: {
    skipped?: boolean;
    reachable?: boolean;
    ok?: boolean;
    statusCode?: number | null;
    message?: string;
    missingEnv?: string[];
  };
  message?: string;
};

export async function getSupabaseAccountStatus(): Promise<SupabaseAccountStatus> {
  return apiGet("/account/supabase/status") as any;
}


export type SupabaseTablesStatus = {
  ok: boolean;
  configured?: boolean;
  projectHost?: string | null;
  missingEnv?: string[];
  tables?: Array<{
    table: string;
    ok: boolean;
    exists?: boolean | null;
    statusCode?: number | null;
    message?: string;
  }>;
  message?: string;
  error?: string;
};

export async function getSupabaseTablesStatus(): Promise<SupabaseTablesStatus> {
  return apiGet("/account/supabase/tables-status") as any;
}


export type SupabaseBridgeStatus = {
  ok: boolean;
  configured?: boolean;
  linked?: boolean;
  link?: {
    provider?: string;
    provider_user_id?: string;
    email_normalized?: string;
    created_at?: string;
    updated_at?: string;
    last_login_at?: string;
  } | null;
  message?: string;
  error?: string;
};

export async function getSupabaseBridgeStatus(): Promise<SupabaseBridgeStatus> {
  return apiGet("/account/supabase/bridge-status") as any;
}

export type CloudStorageStatus = {
  ok: boolean;
  configured: boolean;
  provider?: string;
  bucket?: string | null;
  publicBaseUrlConfigured?: boolean;
  maxUploadBytes?: number;
  canUpload?: boolean;
  message?: string;
};

export async function getCloudStorageStatus(): Promise<CloudStorageStatus> {
  return apiGet("/account/cloud-storage/status") as any;
}

export async function uploadCloudObject(args: {
  objectKey?: string;
  objectType: string;
  sport?: string | null;
  title?: string | null;
  mimeType?: string;
  payload?: any;
  data?: any;
  content?: string;
  contentBase64?: string;
  gzip?: boolean;
  metadata?: Record<string, any>;
  cloudCopyOnly?: boolean;
  sourceDestination?: string;
}, options?: { assertRequestCurrent?: (headers?: Headers) => void }): Promise<{ ok: boolean; object: CloudObjectIndexItem; usage: AccountStorageUsage; error?: string; missingEnv?: string[]; objectKey?: string }> {
  // Verrou central : aucune ancienne route /account/cloud-storage/upload ne doit
  // contourner le paywall R2 direct. Cela évite aussi les gros POST/413 inutiles.
  options?.assertRequestCurrent?.();
  const usage = await getDirectR2Usage().catch(() => null);
  options?.assertRequestCurrent?.();
  if (!isDirectR2PremiumWriteAllowed(usage)) {
    const error: any = new Error("Sauvegarde Cloud R2 réservée aux offres PREMIUM. Aucune donnée n'a été envoyée vers R2.");
    error.code = "premium_required";
    error.status = 402;
    throw error;
  }
  return apiPost("/account/cloud-storage/upload", args, options) as any;
}

export async function downloadCloudObject(id: string, opts?: { trash?: boolean; assertRequestCurrent?: (headers?: Headers) => void }): Promise<{ ok: boolean; object: CloudObjectIndexItem; mode?: "json" | "text" | "base64"; content?: any; text?: string; contentBase64?: string; error?: string }> {
  if (isDirectR2BackupId(id)) {
    opts?.assertRequestCurrent?.();
    const result = await downloadDirectR2Backup(id);
    opts?.assertRequestCurrent?.();
    return result as any;
  }
  const qs = opts?.trash ? "?trash=1" : "";
  return apiGet(`/account/cloud-storage/download/${encodeURIComponent(String(id || ""))}${qs}`, opts) as any;
}

export async function deleteCloudObjectRemote(id: string, opts?: { force?: boolean }): Promise<{ ok: boolean; usage: AccountStorageUsage; error?: string }> {
  const force = opts?.force !== false;
  return apiDelete(`/account/cloud-storage/object/${encodeURIComponent(String(id || ""))}${force ? "?force=1" : ""}`) as any;
}

export async function restoreCloudObjectFromTrash(id: string): Promise<{ ok: boolean; object: CloudObjectIndexItem; usage: AccountStorageUsage; error?: string }> {
  if (isDirectR2BackupId(id)) return restoreDirectR2Backup(id) as any;
  return apiPost(`/account/cloud-storage/object/${encodeURIComponent(String(id || ""))}/undelete`, {}) as any;
}

export async function purgeCloudObjectRemote(id: string): Promise<{ ok: boolean; usage: AccountStorageUsage; error?: string }> {
  if (isDirectR2BackupId(id)) return deleteDirectR2Backup(id, true) as any;
  return apiDelete(`/account/cloud-storage/object/${encodeURIComponent(String(id || ""))}?force=1`) as any;
}

export async function emptyCloudObjectTrash(objectType?: string): Promise<{ ok: boolean; purged?: number; usage: AccountStorageUsage; error?: string }> {
  try { return await emptyDirectR2Trash() as any; } catch {}
  const qs = objectType ? `?objectType=${encodeURIComponent(objectType)}` : "";
  return apiDelete(`/account/cloud-storage/trash${qs}`) as any;
}

export const CLOUD_BACKUP_OBJECT_TYPE = "cloud_backup_v1";
export const CLOUD_VAULT_OBJECT_TYPE = "cloud_vault_snapshot_v1";

export async function listCloudBackups(limit = 10, includeDeleted = false): Promise<CloudObjectIndexItem[]> {
  return listCloudObjects({ objectType: CLOUD_BACKUP_OBJECT_TYPE, sport: "system", limit, includeDeleted });
}

export async function listCloudVaultBackups(limit = 30, includeDeleted = false): Promise<CloudObjectIndexItem[]> {
  // Source canonique des sauvegardes complètes : Pages Function -> R2 direct.
  // Aucun fallback NAS/PostgreSQL n'est autorisé pour cette liste.
  return listDirectR2Backups(limit, includeDeleted);
}

export async function uploadCloudBackupJson(args: {
  backupJson: string;
  title?: string;
  metadata?: Record<string, any>;
}): Promise<{ ok: boolean; object: CloudObjectIndexItem; usage: AccountStorageUsage; error?: string; missingEnv?: string[]; objectKey?: string }> {
  const now = new Date();
  const stamp = now.toISOString().replace(/[:.]/g, "-");
  return uploadCloudObject({
    objectType: CLOUD_BACKUP_OBJECT_TYPE,
    sport: "system",
    title: args.title || `Sauvegarde cloud ${now.toLocaleString("fr-FR")}`,
    objectKey: `backups/cloud_sync_v1/manual_${stamp}.json`,
    mimeType: "application/json",
    content: args.backupJson,
    gzip: true,
    metadata: {
      source: "settings_cloud_sync_v1",
      backupKind: "manual_full_backup",
      ...(args.metadata || {}),
    },
  });
}

export async function uploadCloudVaultSnapshotJson(args: {
  snapshotJson: string;
  title?: string;
  metadata?: Record<string, any>;
  cloudCopyOnly?: boolean;
  sourceDestination?: string;
}): Promise<{ ok: boolean; object: CloudObjectIndexItem; usage: AccountStorageUsage; error?: string; missingEnv?: string[]; objectKey?: string }> {
  const now = new Date();
  const metadata = {
    source: args.cloudCopyOnly ? "storage_vault_cross_device_copy" : "storage_vault_cloud_r2",
    backupKind: "vault_full_snapshot",
    ...(args.metadata || {}),
  };
  const direct = await createDirectR2Backup({
    snapshotJson: args.snapshotJson,
    title: args.title || `Sauvegarde cloud ${now.toLocaleString("fr-FR")}`,
    summary: (metadata as any)?.summary || metadata,
    metadata,
    allowExplicitCloudCopy: args.cloudCopyOnly === true,
  });
  const directUsage: any = direct.usage || await getDirectR2Usage().catch(() => null);
  const quotaBytes = Number(directUsage?.quotaBytes || 0);
  const usedBytes = Number(directUsage?.usedBytes || 0);
  return {
    ...direct,
    usage: directUsage ? {
      ok: true,
      preference: {
        plan_id: String(directUsage.planId || "free_test_100mb"),
        storage_provider: "cloud_r2",
        quota_bytes: quotaBytes,
        used_bytes: usedBytes,
        billing_status: String(directUsage.billingStatus || "locked"),
        billing_exempt: directUsage.billingExempt === true,
      },
      usedBytes,
      quotaBytes,
      remainingBytes: Number(directUsage.remainingBytes || 0),
      percentUsed: Number(directUsage.percentUsed || 0),
      retentionTotal: Number(directUsage.retentionTotal || 2),
      retainedBackups: Number(directUsage.retainedBackups || 0),
    } : {
      ok: true,
      preference: { plan_id: "free_test_100mb", storage_provider: "cloud_r2", quota_bytes: 0, used_bytes: 0 },
      usedBytes: 0, quotaBytes: 0, remainingBytes: 0, percentUsed: 0,
    },
  } as any;
}

export async function downloadCloudBackupJson(id: string): Promise<{ ok: boolean; object: CloudObjectIndexItem; backupJson: string }> {
  const downloaded = await downloadCloudObject(id);
  const backupJson = typeof downloaded.text === "string"
    ? downloaded.text
    : typeof downloaded.content === "string"
      ? downloaded.content
      : JSON.stringify(downloaded.content || {});
  return { ok: !!downloaded.ok, object: downloaded.object, backupJson };
}
