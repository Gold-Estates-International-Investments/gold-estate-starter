/**
 * Meta settings (docs/meta-ads.md §3). The IDs below are not secret (they show in Ads Manager
 * URLs), so they live here; a secret with the same name in AI Studio overrides them. The token
 * (and the optional app secret) only ever come from AI Studio → Secrets and are never committed.
 * Without META_SYSTEM_USER_TOKEN the module runs in demo mode: nothing is sent to Meta.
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

/** Gold Estates' Meta IDs (decided 3 Dec 2026; dataset "GOAT | Gold Estates V1"). */
const IDS = {
  META_APP_ID: "1398512392213553", // app "XMS Marketing & Sales OS"
  META_BUSINESS_ID: "1142932884712563",
  META_AD_ACCOUNT_ID: "act_1329197531843839",
  META_PAGE_ID: "984326594756154", // Gold Estates
  META_DATASET_ID: "1045833471745308", // GOAT | Gold Estates V1
} as const;

const id = (name: keyof typeof IDS) => env(name) ?? IDS[name];

export function metaConfig(): MetaConfig {
  const token = env("META_SYSTEM_USER_TOKEN");
  const missing = token ? [] : ["META_SYSTEM_USER_TOKEN"];
  const account = id("META_AD_ACCOUNT_ID");
  return {
    token,
    demo: missing.length > 0,
    missing,
    appId: id("META_APP_ID"),
    appSecret: env("META_APP_SECRET"),
    businessId: id("META_BUSINESS_ID"),
    adAccountId: account.startsWith("act_") ? account : `act_${account}`,
    pageId: id("META_PAGE_ID"),
    datasetId: id("META_DATASET_ID"),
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
