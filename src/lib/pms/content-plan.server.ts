/**
 * Content plan (owner's decision, 7 Dec 2026; rules in src/lib/content-mix.ts): what is online
 * or planned per market (Spain / Dubai) in the 4 weeks before and after today, for the scripts
 * that make or post content (import action "content_plan") and for PMS → Blog.
 *
 * Market of a blog post or guide: Dubai when its topic or region says Dubai (or its Dutch title
 * names Dubai or the Emirates), else Spain. Social posts take the market of what they show.
 * The share of Spain is the setting pms_settings "content_mix" ({ "es": 60 }).
 */
import {
  AHEAD_DAYS,
  WINDOW_DAYS,
  blogSlots,
  brusselsDay,
  seriesSlots,
  shareOf,
  spainPct,
  windowCounts,
  type Market,
  type MixItem,
} from "@/lib/content-mix";

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
}

const DAY = 864e5;
const DUBAI = /dubai|emira|\buae\b|abu dhabi|sharjah|ras al khaimah/i;

export function postMarket(topic: string | null, region: string | null, title = ""): Market {
  return topic === "dubai" || DUBAI.test(region ?? "") || DUBAI.test(title) ? "ae" : "es";
}

export interface PlanPost {
  id: number;
  kind: "article" | "guide";
  at: string;
  market: Market;
  /** "published" (approved: online, or online by itself on its date) or "review" (waiting). */
  status: string;
  title: string;
}

export interface PlanSocial {
  at: string;
  market: Market;
  channel: string;
  voice: string;
  kind: string;
  title: string;
}

export async function contentPlan(now = new Date()) {
  const db = await admin();
  const nowIso = now.toISOString();
  const from = new Date(now.getTime() - WINDOW_DAYS * DAY).toISOString();
  const to = new Date(now.getTime() + 2 * WINDOW_DAYS * DAY).toISOString();

  const [setting, posts, refreshes, social] = await Promise.all([
    db.from("pms_settings").select("value").eq("key", "content_mix").maybeSingle(),
    db
      .from("blog_posts")
      .select(
        "id, kind, topic, region, status, published_at, blog_post_translations(locale, title)",
      )
      .in("status", ["published", "review", "scheduled"])
      .gte("published_at", from)
      .lte("published_at", to)
      .order("published_at", { ascending: true }),
    db
      .from("blog_refresh")
      .select("post_id, status, created_at, decided_at")
      .neq("status", "afgewezen")
      .gte("created_at", from),
    db
      .from("social_posts")
      .select("channel, kind, ref, scheduled_at, voice, title, status")
      .gte("scheduled_at", from)
      .lte("scheduled_at", new Date(now.getTime() + WINDOW_DAYS * DAY).toISOString()),
  ]);
  for (const r of [posts, refreshes, social]) if (r.error) throw new Error(r.error.message);
  const esPct = spainPct((setting.data as { value?: unknown } | null)?.value);

  type P = {
    id: number;
    kind: string;
    topic: string | null;
    region: string | null;
    status: string;
    published_at: string;
    blog_post_translations: Array<{ locale: string; title: string }>;
  };
  const titleOf = (p: P) =>
    (p.blog_post_translations.find((t) => t.locale === "nl") ?? p.blog_post_translations[0])
      ?.title ?? "";
  const planPosts: PlanPost[] = ((posts.data ?? []) as P[]).map((p) => ({
    id: p.id,
    kind: p.kind === "guide" ? "guide" : "article",
    at: p.published_at,
    market: postMarket(p.topic, p.region, titleOf(p)),
    status: p.status === "scheduled" ? "published" : p.status,
    title: titleOf(p),
  }));

  // Refreshes: one per article (all its languages), dated when they were made.
  type R = { post_id: number; status: string; created_at: string; decided_at: string | null };
  const refreshRows = new Map<number, R>();
  for (const r of (refreshes.data ?? []) as R[])
    if (!refreshRows.has(r.post_id)) refreshRows.set(r.post_id, r);

  // Markets of what social posts show: articles and guides by id, homes by reference.
  type S = {
    channel: string;
    kind: string;
    ref: string;
    scheduled_at: string;
    voice: string | null;
    title: string | null;
    status: string | null;
  };
  const socialRows = ((social.data ?? []) as S[]).filter((s) => s.status !== "verwijderd");
  const postIds = new Set<number>([...refreshRows.keys()]);
  const homeRefs = new Set<string>();
  for (const s of socialRows) {
    if (s.kind === "article" || s.kind === "guide") postIds.add(Number(s.ref));
    else homeRefs.add(String(s.ref).split("+")[0] ?? "");
  }
  const known = new Map(planPosts.map((p) => [p.id, p.market]));
  const missing = [...postIds].filter((id) => Number.isFinite(id) && !known.has(id));
  if (missing.length) {
    const r = await db
      .from("blog_posts")
      .select("id, topic, region, blog_post_translations(locale, title)")
      .in("id", missing.slice(0, 500));
    for (const p of (r.data ?? []) as P[])
      known.set(p.id, postMarket(p.topic, p.region, titleOf(p)));
  }
  const homeMarket = new Map<string, Market>();
  if (homeRefs.size) {
    const r = await db
      .from("properties")
      .select("reference, country_code")
      .in("reference", [...homeRefs].filter(Boolean).slice(0, 500));
    for (const h of (r.data ?? []) as Array<{ reference: string; country_code: string | null }>)
      homeMarket.set(h.reference, String(h.country_code).toLowerCase() === "ae" ? "ae" : "es");
  }
  const planSocial: PlanSocial[] = socialRows.map((s) => ({
    at: s.scheduled_at,
    market:
      s.kind === "article" || s.kind === "guide"
        ? (known.get(Number(s.ref)) ?? "es")
        : (homeMarket.get(String(s.ref).split("+")[0] ?? "") ?? "es"),
    channel: s.channel,
    voice: s.voice ?? "bedrijf",
    kind: s.kind,
    title: s.title ?? "",
  }));
  const planRefresh: MixItem[] = [...refreshRows.values()].map((r) => ({
    at: r.decided_at ?? r.created_at,
    market: known.get(r.post_id) ?? "es",
  }));

  // Waiting for approval and how far the approved plan reaches.
  const articles = planPosts.filter((p) => p.kind === "article");
  const future = articles.filter((p) => Date.parse(p.at) > now.getTime());
  const approvedFuture = future.filter((p) => p.status === "published");
  const lastApproved = approvedFuture.at(-1)?.at ?? null;
  const pendingRefresh = [...refreshRows.values()].filter((r) => r.status === "te_keuren").length;

  const inWindow = (items: MixItem[], end: Date) => {
    const c = windowCounts(items, end.toISOString());
    return { ...c, esShare: shareOf(c) };
  };
  const ahead = new Date(now.getTime() + WINDOW_DAYS * DAY);
  const mix = {
    articles: { past: inWindow(articles, now), next: inWindow(articles, ahead) },
    guides: {
      past: inWindow(
        planPosts.filter((p) => p.kind === "guide"),
        now,
      ),
      next: inWindow(
        planPosts.filter((p) => p.kind === "guide"),
        ahead,
      ),
    },
    refreshes: { past: inWindow(planRefresh, now) },
    social: { past: inWindow(planSocial, now), next: inWindow(planSocial, ahead) },
  };

  // Free blog days in the coming 3 weeks (the writer fills them).
  const taken = articles.map((p) => brusselsDay(p.at));
  const openSlots = blogSlots(nowIso, taken, AHEAD_DAYS);

  // Homes per Spanish region: the writer spreads Spanish articles over these regions.
  const { regionCounts } = await import("@/lib/listings.server");
  const spainRegions = await regionCounts()
    .then((c) => c.es)
    .catch(() => ({}) as Record<string, number>);

  return {
    now: nowIso,
    esPct,
    spainRegions,
    posts: planPosts,
    refreshes: planRefresh,
    social: planSocial,
    mix,
    pending: {
      articles: future.filter((p) => p.status === "review").length,
      articlesAll: articles.filter((p) => p.status === "review").length,
      refreshes: pendingRefresh,
    },
    /** The last day with an approved article ahead; nothing approved is planned after it. */
    approvedUntil: lastApproved,
    openSlots,
  };
}

/** Saves the share of Spain (0–100), PMS → Blog. */
export async function saveContentMix(es: number) {
  const db = await admin();
  const value = { es: spainPct({ es }) };
  const r = await db
    .from("pms_settings")
    .upsert({ key: "content_mix", value, updated_at: new Date().toISOString() });
  if (r.error) throw new Error(r.error.message);
  return value;
}

/**
 * Never two new articles on one day (owner's rule, 7 Dec 2026): for each coming Brussels day
 * with more than one article, the first stays and every other one moves to the next free day
 * after it, at 09:00 Brussels. Guides are not counted. Only articles that are not online yet.
 * `dry`: only report what would move.
 */
export async function fixDoubleDays(dry = false, now = new Date()) {
  const db = await admin();
  const r = await db
    .from("blog_posts")
    .select("id, kind, status, published_at")
    .in("status", ["published", "review", "scheduled"])
    .neq("kind", "guide")
    .gte("published_at", new Date(now.getTime() - WINDOW_DAYS * DAY).toISOString())
    .order("published_at", { ascending: true })
    .order("id", { ascending: true });
  if (r.error) throw new Error(r.error.message);
  const rows = (r.data ?? []) as Array<{ id: number; published_at: string }>;
  const taken = new Set(rows.map((p) => brusselsDay(p.published_at)));
  const seen = new Set<string>();
  const moves: Array<{ id: number; from: string; to: string }> = [];
  for (const p of rows) {
    const day = brusselsDay(p.published_at);
    if (!seen.has(day)) {
      seen.add(day);
      continue;
    }
    if (Date.parse(p.published_at) <= now.getTime()) continue;
    const [to] = seriesSlots(day, 1, taken);
    if (!to) continue;
    taken.add(brusselsDay(to));
    moves.push({ id: p.id, from: p.published_at, to });
  }
  if (!dry)
    for (const m of moves) {
      const u = await db
        .from("blog_posts")
        .update({ published_at: m.to, updated_at: new Date().toISOString() })
        .eq("id", m.id);
      if (u.error) throw new Error(u.error.message);
    }
  return { dry, moves };
}
