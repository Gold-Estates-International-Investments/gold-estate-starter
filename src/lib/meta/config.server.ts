/**
 * Meta settings, read only from the environment (AI Studio → Secrets) at call time; nothing is
 * hard-coded and no token is ever committed. Without META_SYSTEM_USER_TOKEN (or with a required
 * ID missing) the module runs in demo mode: nothing is sent to Meta. docs/meta-ads.md §3.
 */
export interface MetaConfig {
  token: string | null;
  demo: boolean;
  /** Names of required settings that are not filled in. */
  missing: string[];
  appId: string;
  appSecret: string | null;
  businessId: string;
  adAccountId: string;
  pageId: string;
  datasetId: string;
  instagramId: string | null;
  capiTestCode: string | null;
  graphVersion: string;
}

const env = (name: string) => {
  const v = process.env[name]?.trim();
  return v ? v : null;
};

const REQUIRED = [
  "META_SYSTEM_USER_TOKEN",
  "META_APP_ID",
  "META_BUSINESS_ID",
  "META_AD_ACCOUNT_ID",
  "META_PAGE_ID",
  "META_DATASET_ID",
] as const;

export function metaConfig(): MetaConfig {
  const missing = REQUIRED.filter((n) => !env(n));
  const account = env("META_AD_ACCOUNT_ID") ?? "";
  return {
    token: env("META_SYSTEM_USER_TOKEN"),
    demo: missing.length > 0,
    missing,
    appId: env("META_APP_ID") ?? "",
    appSecret: env("META_APP_SECRET"),
    businessId: env("META_BUSINESS_ID") ?? "",
    adAccountId: !account || account.startsWith("act_") ? account : `act_${account}`,
    pageId: env("META_PAGE_ID") ?? "",
    datasetId: env("META_DATASET_ID") ?? "",
    instagramId: env("META_INSTAGRAM_ID"),
    capiTestCode: env("META_CAPI_TEST_CODE"),
    // Same Graph API version as the rest of the Meta code (XMS Messenger).
    graphVersion: env("META_GRAPH_VERSION") ?? "v23.0",
  };
}

/** What the PMS shows about the settings (never a secret value). */
export function metaStatus() {
  const c = metaConfig();
  return {
    demo: c.demo,
    missing: c.missing,
    adAccountId: c.adAccountId || null,
    pageId: c.pageId || null,
    datasetId: c.datasetId || null,
    graphVersion: c.graphVersion,
    appSecretProof: Boolean(c.appSecret),
    capiTestMode: Boolean(c.capiTestCode),
  };
}
