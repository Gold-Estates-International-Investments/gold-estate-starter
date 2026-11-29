/**
 * Social media planning (db/pms/073, scripts/pms-import/social-plan.mjs): what can be posted
 * (articles and guides that are or will soon be online, homes we offer), what is already planned,
 * saving the plan, and sending a post to HighLevel's Social Planner, which publishes it on its
 * date. HighLevel key: GHL_PRIVATE_TOKEN (scopes socialplanner/post.write, socialplanner/
 * account.readonly, users.readonly). Optional GHL_USER_ID: the HighLevel user the posts are made
 * as (else the first user of the sub-account).
 */
import { crmFetch, ghlKey, TRACKING_IDS } from "@/lib/lead.server";
import { siteUrl } from "@/lib/site-url.server";

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
}

const LOC = () => TRACKING_IDS.locationId;
const CHANNELS = ["facebook", "instagram", "linkedin", "google"] as const;
type Channel = (typeof CHANNELS)[number];

/** Articles and guides online in the last 10 days or planned in the next 8, and homes. */
export async function socialCandidates() {
  const db = await admin();
  const [{ postPath }, { guidePath, propertyPath }] = await Promise.all([
    import("@/data/blog"),
    import("@/i18n"),
  ]);
  const site = siteUrl();
  const from = new Date(Date.now() - 10 * 864e5).toISOString();
  const to = new Date(Date.now() + 8 * 864e5).toISOString();
  const posts = await db
    .from("blog_posts")
    .select(
      "id, legacy_id, kind, topic, published_at, cover_path, cover_url, blog_post_translations(locale, title, slug, excerpt)",
    )
    .eq("status", "published")
    .gte("published_at", from)
    .lte("published_at", to)
    .order("published_at", { ascending: true });
  if (posts.error) throw new Error(posts.error.message);
  type P = {
    id: number;
    legacy_id: number | null;
    kind: string;
    topic: string;
    published_at: string;
    cover_path: string | null;
    cover_url: string | null;
    blog_post_translations: Array<{
      locale: string;
      title: string;
      slug: string;
      excerpt: string | null;
    }>;
  };
  const base = process.env["SUPABASE_URL"] ?? "";
  const items = ((posts.data ?? []) as P[]).flatMap((p) => {
    const t =
      p.blog_post_translations.find((x) => x.locale === "nl") ?? p.blog_post_translations[0];
    if (!t) return [];
    const kind = p.kind === "guide" ? "guide" : "article";
    const path =
      kind === "guide"
        ? guidePath("nl", t.slug)
        : postPath("nl", {
            id: p.legacy_id ?? p.id,
            date: p.published_at.slice(0, 10),
            image: "",
            topic: "living",
            text: { nl: { title: t.title, excerpt: t.excerpt ?? "" } },
          });
    const image = p.cover_path
      ? `${base}/storage/v1/object/public/blog-images/${p.cover_path}`
      : p.cover_url;
    return [
      {
        kind,
        ref: String(p.id),
        topic: p.topic,
        at: p.published_at,
        title: t.title,
        excerpt: t.excerpt ?? "",
        link: `${site}${path}`,
        images: image ? [image] : [],
      },
    ];
  });

  // Homes: featured first, with a photo.
  const homes = await db.rpc("search_properties", {
    _locale: "nl",
    _featured_only: true,
    _limit: 40,
  });
  type H = {
    reference: string;
    title: string;
    town: string;
    area: string | null;
    region: string;
    country_code: string;
    price: number;
    bedrooms: number | null;
    built_m2: number | null;
    image_path: string | null;
    image_url: string | null;
  };
  const homeItems = ((homes.data ?? []) as H[])
    .filter((h) => h.image_path || h.image_url)
    .map((h) => ({
      kind: "property" as const,
      ref: h.reference,
      country: h.country_code,
      region: h.region,
      title: h.title,
      place: h.area ? `${h.area}, ${h.town}` : h.town,
      price: h.price,
      beds: h.bedrooms,
      m2: h.built_m2,
      link: `${site}${propertyPath("nl", h.reference, h.title)}`,
      image: h.image_path
        ? `${base}/storage/v1/object/public/property-images/${h.image_path}`
        : h.image_url!,
    }));

  const planned = await db
    .from("social_posts")
    .select("channel, kind, ref, scheduled_at, status")
    .gte("scheduled_at", new Date(Date.now() - 60 * 864e5).toISOString());
  if (planned.error) throw new Error(planned.error.message);
  return { items, homes: homeItems, planned: planned.data ?? [] };
}

export interface SocialRow {
  channel: Channel;
  kind: "article" | "guide" | "property" | "carousel";
  ref: string;
  title: string;
  text: string;
  link: string;
  images: string[];
  scheduled_at: string;
  /** The post's own link code (utm_campaign "sp-…", db/pms/074). */
  campaign?: string | undefined;
}

/** Saves the plan and sends every new post to HighLevel. */
export async function socialSave(rows: SocialRow[], dryRun: boolean) {
  const db = await admin();
  const out: Array<{ channel: string; ref: string; status: string; error?: string }> = [];
  for (const row of rows) {
    const ins = await db
      .from("social_posts")
      .insert({ ...row, status: "gepland" })
      .select("id")
      .single();
    if (ins.error) {
      // Already planned on this channel (unique): skip.
      out.push({ channel: row.channel, ref: row.ref, status: "al gepland" });
      continue;
    }
    const id = (ins.data as { id: number }).id;
    if (dryRun) {
      out.push({ channel: row.channel, ref: row.ref, status: "gepland (test, niet verstuurd)" });
      await db.from("social_posts").delete().eq("id", id);
      continue;
    }
    const sent = await pushToHighLevel(row).catch((err: unknown) => ({
      ok: false as const,
      error: String((err as Error)?.message ?? err).slice(0, 300),
    }));
    // Not sent: forget the row, so the item is planned again next night.
    if (sent.ok)
      await db
        .from("social_posts")
        .update({ status: "verstuurd", ghl_post_id: sent.id, error: null })
        .eq("id", id);
    else await db.from("social_posts").delete().eq("id", id);
    out.push({
      channel: row.channel,
      ref: row.ref,
      status: sent.ok ? "verstuurd naar HighLevel" : "mislukt",
      ...(sent.ok ? {} : { error: sent.error }),
    });
  }
  return { results: out };
}

let accountsCache: {
  at: number;
  list: Array<{ id: string; platform: string; isExpired?: boolean; name?: string }>;
} | null = null;

async function ghl(path: string, init: RequestInit = {}) {
  const key = ghlKey();
  if (!key) throw new Error("GHL_PRIVATE_TOKEN ontbreekt");
  const res = await crmFetch(
    path,
    { ...init, headers: { "Content-Type": "application/json", ...(init.headers ?? {}) } },
    key,
  );
  const text = await res.text();
  if (!res.ok) throw new Error(`HighLevel ${res.status}: ${text.slice(0, 200)}`);
  return text ? (JSON.parse(text) as unknown) : {};
}

/** The connected social accounts in HighLevel (cached 10 minutes). */
export async function socialAccounts() {
  if (accountsCache && Date.now() - accountsCache.at < 600_000) return accountsCache.list;
  const r = (await ghl(`/social-media-posting/${LOC()}/accounts`)) as {
    results?: {
      accounts?: Array<{ id: string; platform: string; isExpired?: boolean; name?: string }>;
    };
  };
  const list = r.results?.accounts ?? [];
  accountsCache = { at: Date.now(), list };
  return list;
}

/** The accounts chosen in PMS → SEO & Content → Social (pms_settings "social_accounts"). */
export async function chosenAccounts(): Promise<string[]> {
  const db = await admin();
  const r = await db
    .from("pms_settings")
    .select("value")
    .eq("key", "social_accounts")
    .maybeSingle();
  const ids = (r.data as { value?: { ids?: unknown } } | null)?.value?.ids;
  return Array.isArray(ids) ? ids.filter((x): x is string => typeof x === "string") : [];
}

/** Channels with at least one chosen, active account (only those are planned). */
export async function socialChannels() {
  const [accounts, chosen] = await Promise.all([socialAccounts(), chosenAccounts()]);
  const active = accounts.filter((a) => chosen.includes(a.id) && !a.isExpired);
  return [...new Set(active.map((a) => a.platform))];
}

let userId: string | null = null;
async function postingUser() {
  if (process.env["GHL_USER_ID"]) return process.env["GHL_USER_ID"];
  if (userId) return userId;
  const r = (await ghl(`/users/?locationId=${LOC()}`)) as { users?: Array<{ id: string }> };
  userId = r.users?.[0]?.id ?? null;
  if (!userId) throw new Error("geen HighLevel-gebruiker gevonden (zet GHL_USER_ID)");
  return userId;
}

async function pushToHighLevel(
  row: SocialRow,
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const accounts = (await socialAccounts()).filter(
    (a) => a.platform === row.channel && !a.isExpired,
  );
  if (!accounts.length)
    return { ok: false, error: `geen ${row.channel}-account gekoppeld in HighLevel` };
  const body = {
    accountIds: accounts.map((a) => a.id),
    summary: row.text,
    media: row.images.slice(0, 10).map((url) => ({ url, type: "image/jpeg" })),
    type: "post",
    status: "scheduled",
    scheduleDate: row.scheduled_at,
    userId: await postingUser(),
    ...(row.channel === "google"
      ? {
          gmbPostDetails: {
            gmbEventType: "STANDARD",
            actionType: "learn_more",
            url: row.link,
          },
        }
      : {}),
  };
  const r = (await ghl(`/social-media-posting/${LOC()}/posts`, {
    method: "POST",
    body: JSON.stringify(body),
  })) as { results?: { post?: { _id?: string; id?: string } }; id?: string };
  const id = r.results?.post?._id ?? r.results?.post?.id ?? r.id ?? "";
  return { ok: true, id };
}

/** Results of earlier posts: visits through their link and leads (db/pms/074). */
export async function socialHistory() {
  const db = await admin();
  const r = await db.rpc("social_stats", { _days: 120 });
  if (r.error) throw new Error(r.error.message);
  return r.data ?? [];
}
