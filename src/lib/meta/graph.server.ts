/**
 * The only door from the PMS to the Meta Graph API. Reads are free; every write is checked
 * against the hard rules in rules.ts first (docs/meta-ads.md §2):
 *   - create: name "[PMS] …", PAUSED, housing BE+NL, OUTCOME_LEADS, ≤ € 50/day, housing targeting;
 *   - change: only objects whose campaign is "[PMS]"/"[PMS-BDT]" and not protected — the campaign
 *     is looked up at Meta right before the change, so a renamed campaign is caught too;
 *   - never status ACTIVE. There is no delete.
 * In demo mode (no token) writes return simulated IDs and nothing leaves the PMS.
 */
import { metaConfig, type MetaConfig } from "./config.server";
import {
  MetaRuleError,
  assertNewName,
  assertNotActivating,
  validateAdCreate,
  validateAdSetCreate,
  validateCampaignCreate,
  validateUpdate,
} from "./rules";

export class MetaApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: number,
  ) {
    super(message);
    this.name = "MetaApiError";
  }
}

type Params = Record<string, unknown>;

async function appSecretProof(c: MetaConfig): Promise<string | null> {
  if (!c.appSecret || !c.token) return null;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(c.appSecret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(c.token));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function encode(params: Params): URLSearchParams {
  const body = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null) continue;
    body.set(k, typeof v === "object" ? JSON.stringify(v) : String(v));
  }
  return body;
}

/** The token never appears in an error message or log. */
function scrub(text: string, c: MetaConfig) {
  return c.token ? text.split(c.token).join("<token>") : text;
}

async function call<T>(method: "GET" | "POST", path: string, params: Params = {}): Promise<T> {
  const c = metaConfig();
  if (c.demo) throw new MetaApiError("Demomodus: geen Meta-token ingesteld.", 0);
  const proof = await appSecretProof(c);
  const all = encode({ ...params, ...(proof ? { appsecret_proof: proof } : {}) });
  const base = `https://graph.facebook.com/${c.graphVersion}/${path.replace(/^\/+/, "")}`;
  const headers = { Authorization: `Bearer ${c.token}` };
  const res =
    method === "GET"
      ? await fetch(`${base}${all.size ? `?${all}` : ""}`, {
          headers,
          signal: AbortSignal.timeout(30_000),
        })
      : await fetch(base, {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/x-www-form-urlencoded" },
          body: all,
          signal: AbortSignal.timeout(30_000),
        });
  const json = (await res.json().catch(() => ({}))) as T & {
    error?: { message?: string; code?: number; error_user_msg?: string };
  };
  if (!res.ok || json.error) {
    const msg =
      json.error?.error_user_msg || json.error?.message || `Meta antwoordde ${res.status}`;
    throw new MetaApiError(scrub(msg, c).slice(0, 400), res.status, json.error?.code);
  }
  return json;
}

/** Read anything (all campaigns, also those not made by the PMS). */
export function graphGet<T = Params>(path: string, params: Params = {}): Promise<T> {
  return call<T>("GET", path, params);
}

/** Read a list and follow its pages (max. `maxPages`). */
export async function graphList<T>(path: string, params: Params = {}, maxPages = 20): Promise<T[]> {
  const out: T[] = [];
  let after: string | undefined;
  for (let i = 0; i < maxPages; i++) {
    const page = await graphGet<{
      data?: T[];
      paging?: { cursors?: { after?: string }; next?: string };
    }>(path, { limit: 200, ...params, ...(after ? { after } : {}) });
    out.push(...(page.data ?? []));
    after = page.paging?.next ? page.paging.cursors?.after : undefined;
    if (!after) break;
  }
  return out;
}

const demoId = (kind: string) =>
  `demo_${kind}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/** The campaign an object belongs to, asked at Meta right now (not from our copy). */
export async function campaignOf(
  level: "campaign" | "adset" | "ad",
  id: string,
): Promise<{ id: string; name: string | null }> {
  if (level === "campaign") {
    const c = await graphGet<{ id: string; name?: string }>(id, { fields: "id,name" });
    return { id: c.id, name: c.name ?? null };
  }
  const o = await graphGet<{ campaign?: { id: string; name?: string } }>(id, {
    fields: "campaign{id,name}",
  });
  if (!o.campaign?.id) throw new MetaRuleError("Campagne van dit object niet gevonden.");
  return { id: o.campaign.id, name: o.campaign.name ?? null };
}

export interface Created {
  id: string;
  demo: boolean;
}

export async function createCampaign(params: Params): Promise<Created> {
  validateCampaignCreate(params);
  const c = metaConfig();
  if (c.demo) return { id: demoId("campaign"), demo: true };
  const r = await call<{ id: string }>("POST", `${c.adAccountId}/campaigns`, params);
  return { id: r.id, demo: false };
}

export async function createAdSet(params: Params & { campaign_id: string }): Promise<Created> {
  const c = metaConfig();
  // In demo mode the campaign only exists in the PMS: check against the name we gave it.
  const campaign = c.demo
    ? { id: params.campaign_id, name: String(params["_campaign_name"] ?? "") }
    : await campaignOf("campaign", params.campaign_id);
  const { _campaign_name, ...send } = params;
  validateAdSetCreate(send, campaign);
  if (c.demo) return { id: demoId("adset"), demo: true };
  const r = await call<{ id: string }>("POST", `${c.adAccountId}/adsets`, send);
  return { id: r.id, demo: false };
}

/** An ad creative is not part of a campaign; it still gets a "[PMS] " name. */
export async function createCreative(params: Params): Promise<Created> {
  assertNewName(params["name"]);
  assertNotActivating(params);
  const c = metaConfig();
  if (c.demo) return { id: demoId("creative"), demo: true };
  const r = await call<{ id: string }>("POST", `${c.adAccountId}/adcreatives`, params);
  return { id: r.id, demo: false };
}

export async function createAd(params: Params & { adset_id: string }): Promise<Created> {
  const c = metaConfig();
  const campaign = c.demo
    ? { id: "demo", name: String(params["_campaign_name"] ?? "") }
    : await campaignOf("adset", params.adset_id);
  const { _campaign_name, ...send } = params;
  validateAdCreate(send, campaign);
  if (c.demo) return { id: demoId("ad"), demo: true };
  const r = await call<{ id: string }>("POST", `${c.adAccountId}/ads`, send);
  return { id: r.id, demo: false };
}

/** Change an existing object: pause, daily budget (≤ € 50) or name — only in [PMS] campaigns. */
export async function updateObject(
  level: "campaign" | "adset" | "ad",
  id: string,
  params: Params,
): Promise<{ ok: true; demo: boolean }> {
  const c = metaConfig();
  const { _campaign_name, ...send } = params;
  if (c.demo || id.startsWith("demo_")) {
    validateUpdate(send, { id, name: String(_campaign_name ?? "") });
    return { ok: true, demo: true };
  }
  const campaign = await campaignOf(level, id);
  validateUpdate(send, campaign);
  await call("POST", id, send);
  return { ok: true, demo: false };
}
