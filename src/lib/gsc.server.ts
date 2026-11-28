/**
 * Search Console API (db/pms/051_seo.sql). The site signs in with the service account in the
 * secret GSC_SERVICE_ACCOUNT_JSON (read rights on sc-domain:gold-estates.com) and stores one
 * day of figures: query × page × country × device, plus the day totals. Called per day by the
 * GitHub Action "SEO" (16 months once, then every night the last 5 days).
 * GSC_SITE (optional) overrides the property, default "sc-domain:gold-estates.com".
 */
const SITE = () => process.env["GSC_SITE"] || "sc-domain:gold-estates.com";
const ROW_LIMIT = 25_000;
const DAY_LIMIT = 50_000; // Google gives at most this many rows per day and search type

async function db() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
}

const b64url = (data: ArrayBuffer | Uint8Array | string) => {
  const bytes =
    typeof data === "string" ? new TextEncoder().encode(data) : new Uint8Array(data as ArrayBuffer);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

let cachedToken: { token: string; until: number } | null = null;

/** OAuth access token for the service account (JWT bearer flow, RS256 with WebCrypto). */
async function accessToken(): Promise<string> {
  if (cachedToken && cachedToken.until > Date.now() + 60_000) return cachedToken.token;
  const raw = process.env["GSC_SERVICE_ACCOUNT_JSON"];
  if (!raw) throw new Error("GSC_SERVICE_ACCOUNT_JSON is not set");
  const sa = JSON.parse(raw) as { client_email: string; private_key: string; token_uri?: string };
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64url(
    JSON.stringify({
      iss: sa.client_email,
      scope: "https://www.googleapis.com/auth/webmasters.readonly",
      aud: sa.token_uri ?? "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    }),
  );
  const pem = sa.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey(
    "pkcs8",
    der,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key,
    new TextEncoder().encode(`${header}.${claim}`),
  );
  const res = await fetch(sa.token_uri ?? "https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${header}.${claim}.${b64url(sig)}`,
    }),
  });
  const body = (await res.json()) as { access_token?: string; expires_in?: number; error?: string };
  if (!body.access_token) throw new Error(`Google login failed: ${body.error ?? res.status}`);
  cachedToken = { token: body.access_token, until: Date.now() + (body.expires_in ?? 3600) * 1000 };
  return body.access_token;
}

interface ApiRow {
  keys?: string[];
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}

async function query(body: Record<string, unknown>): Promise<ApiRow[]> {
  const res = await fetch(
    `https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(SITE())}/searchAnalytics/query`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${await accessToken()}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
    },
  );
  if (!res.ok) throw new Error(`Search Console ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return ((await res.json()) as { rows?: ApiRow[] }).rows ?? [];
}

/** Stores one day (YYYY-MM-DD): replaces what was there. Returns the counts. */
/**
 * `compact`: without the device split (stored as "ALL"), for days older than 4 months, so the
 * 16 months of history take far less room in the database.
 */
export async function gscSyncDay(date: string, compact = false) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("date must be YYYY-MM-DD");
  const common = { startDate: date, endDate: date, type: "web", dataState: "all" };
  const totals = await query({ ...common, dimensions: ["date"] });
  const rows: ApiRow[] = [];
  for (let start = 0; start < DAY_LIMIT; start += ROW_LIMIT) {
    const page = await query({
      ...common,
      dimensions: compact ? ["query", "page", "country"] : ["query", "page", "country", "device"],
      rowLimit: ROW_LIMIT,
      startRow: start,
    });
    rows.push(...page);
    if (page.length < ROW_LIMIT) break;
  }
  const client = await db();
  const del = await client.from("gsc_rows").delete().eq("date", date);
  if (del.error) throw new Error(del.error.message);
  for (let i = 0; i < rows.length; i += 1000) {
    const chunk = rows.slice(i, i + 1000).map((r) => ({
      date,
      query: r.keys?.[0] ?? "",
      page: r.keys?.[1] ?? "",
      country: r.keys?.[2] ?? "",
      device: compact ? "ALL" : (r.keys?.[3] ?? ""),
      clicks: Math.round(r.clicks),
      impressions: Math.round(r.impressions),
      ctr: r.ctr,
      position: r.position,
    }));
    const ins = await client.from("gsc_rows").insert(chunk);
    if (ins.error) throw new Error(ins.error.message);
  }
  const t = totals[0];
  await client.from("gsc_days").upsert({
    date,
    clicks: Math.round(t?.clicks ?? 0),
    impressions: Math.round(t?.impressions ?? 0),
    position: t?.position ?? null,
    rows: rows.length,
    truncated: rows.length >= DAY_LIMIT,
    fetched_at: new Date().toISOString(),
  });
  return { date, rows: rows.length, clicks: t?.clicks ?? 0, truncated: rows.length >= DAY_LIMIT };
}

/** A compact summary of the last 8 weeks for the weekly "Wat maken we?" (Claude). */
/** `limit`: rows per list (default 40; the report mode asks for more, to filter on a topic). */
export async function seoSummary(limit = 40) {
  const client = await db();
  const to = new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10);
  const from = new Date(Date.now() - 58 * 864e5).toISOString().slice(0, 10);
  const group = async (by: string, extra: Record<string, unknown> = {}, limit = 40) => {
    // Called with the service role: seo_group checks staff, so query the table directly here.
    const r = await client.rpc("seo_group_admin", {
      _from: from,
      _to: to,
      _by: by,
      _limit: limit,
      ...extra,
    });
    return r.data ?? [];
  };
  const ideas = await client
    .from("seo_ideas")
    .select("week, items")
    .order("week", { ascending: false })
    .limit(4);
  return {
    period: { from, to },
    topQueries: await group("query", {}, limit),
    topPages: await group("page", {}, limit),
    opportunities: await group("query", { _min_pos: 8, _max_pos: 15 }, limit),
    questions: await group("query", { _questions: true }),
    languages: await group("lang", {}, 10),
    kinds: await group("kind", {}, 10),
    countries: await group("country", {}, 15),
    recentIdeas: ideas.data ?? [],
  };
}

/** Saves this week's list (made by Claude in the GitHub Action). */
export async function saveIdeas(items: unknown[]) {
  const client = await db();
  const monday = new Date();
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  const r = await client
    .from("seo_ideas")
    .insert({ week: monday.toISOString().slice(0, 10), items })
    .select("id")
    .single();
  if (r.error) throw new Error(r.error.message);
  return { id: (r.data as { id: number }).id };
}
