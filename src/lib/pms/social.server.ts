/**
 * Social media planning (db/pms/073, scripts/pms-import/social-plan.mjs): what can be posted
 * (articles and guides that are or will soon be online, homes we offer), what is already planned,
 * saving the plan, and sending a post to HighLevel's Social Planner, which publishes it on its
 * date. HighLevel key: GHL_PRIVATE_TOKEN (scopes socialplanner/post.write, socialplanner/
 * account.readonly, users.readonly). Posts go to the Gold Estates pages and, as the founder's own
 * version, to his personal accounts; advisers' and project pages never (socialAccountRoles).
 * Optional GHL_USER_ID: the HighLevel user the posts are made
 * as (else the first user of the sub-account).
 */
import { crmFetch, ghlKey, TRACKING_IDS } from "@/lib/lead.server";
import { siteUrl } from "@/lib/site-url.server";
import { placeComments, saveComment } from "./social-comments.server";
import { withShortLink } from "./social-links.server";
import { cleanPostText } from "./social-text";

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
}

const LOC = () => TRACKING_IDS.locationId;
const CHANNELS = ["facebook", "instagram", "linkedin", "google"] as const;
type Channel = (typeof CHANNELS)[number];

/** Articles and guides online in the last 10 days or planned in the next 8, and homes. */
export async function socialCandidates() {
  const { postMarket } = await import("./content-plan.server");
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
      "id, legacy_id, kind, topic, region, published_at, cover_path, cover_url, blog_post_translations(locale, title, slug, excerpt)",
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
    region: string | null;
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
        // Spain or Dubai, for the mix (src/lib/content-mix.ts).
        market: postMarket(p.topic, p.region, t.title),
        at: p.published_at,
        title: t.title,
        excerpt: t.excerpt ?? "",
        link: `${site}${path}`,
        images: image ? [image] : [],
      },
    ];
  });

  // Homes: featured first, with a photo; enough of both markets for the mix (Spain / Dubai).
  const homeSets = await Promise.all(
    (["es", "ae"] as const).flatMap((country) => [
      db.rpc("search_properties", {
        _locale: "nl",
        _featured_only: true,
        _limit: 30,
        _country: country,
      }),
      db.rpc("search_properties", {
        _locale: "nl",
        _featured_only: false,
        _limit: 20,
        _country: country,
      }),
    ]),
  );
  const seenHome = new Set<string>();
  const homes = {
    data: homeSets
      .flatMap((r) => (r.data ?? []) as Array<{ reference: string }>)
      .filter((h) => !seenHome.has(h.reference) && seenHome.add(h.reference)),
  };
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
  const homeRows = ((homes.data ?? []) as H[]).filter((h) => h.image_path || h.image_url);
  // The fixed address of each home (db/pms/089), never one made from its title.
  const { propertyHrefs } = await import("@/lib/property-urls.server");
  const hrefs = await propertyHrefs(
    "nl",
    homeRows.map((h) => h.reference),
  );
  const homeItems = homeRows.map((h) => ({
    kind: "property" as const,
    ref: h.reference,
    country: h.country_code,
    market: String(h.country_code).toLowerCase() === "ae" ? ("ae" as const) : ("es" as const),
    region: h.region,
    title: h.title,
    place: h.area ? `${h.area}, ${h.town}` : h.town,
    price: h.price,
    beds: h.bedrooms,
    m2: h.built_m2,
    link: `${site}${hrefs.get(h.reference) ?? propertyPath("nl", h.reference)}`,
    image: h.image_path
      ? `${base}/storage/v1/object/public/property-images/${h.image_path}`
      : h.image_url!,
  }));

  const planned = await db
    .from("social_posts")
    .select("*")
    .gte("scheduled_at", new Date(Date.now() - 60 * 864e5).toISOString());
  if (planned.error) throw new Error(planned.error.message);
  // "voice" exists from db/pms/074 on; older rows are the company's.
  const plannedRows = ((planned.data ?? []) as Array<Record<string, unknown>>).map((p) => ({
    channel: p["channel"],
    kind: p["kind"],
    ref: p["ref"],
    scheduled_at: p["scheduled_at"],
    status: p["status"],
    voice: (p["voice"] as string | undefined) ?? "bedrijf",
  }));
  return { items, homes: homeItems, planned: plannedRows };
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
  /** "bedrijf": the Gold Estates pages; "eigenaar": the founder's own version (db/pms/074). */
  voice?: "bedrijf" | "eigenaar" | undefined;
  /** Draft of our own first comment (db/pms/110). */
  comment?: string | undefined;
}

/** Saves the plan and sends every new post to HighLevel. */
export async function socialSave(rows: SocialRow[], dryRun: boolean) {
  const db = await admin();
  const out: Array<{ channel: string; ref: string; status: string; error?: string }> = [];
  for (const planned of rows) {
    const clean = cleanPostText(planned.channel, planned.text, planned.link);
    if (!clean) {
      // Not saved, so the planner writes a new text the next night.
      out.push({
        channel: planned.channel,
        ref: planned.ref,
        status: "geweigerd",
        error: "interne notitie of losse link in de tekst",
      });
      continue;
    }
    const { comment, ...fields } = planned;
    const row = { ...fields, text: clean };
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
    // Facebook and LinkedIn: goldestat.es/… in the text instead of the long link.
    const { text, id: shortId } = await withShortLink(db, row);
    const sent = await pushToHighLevel({ ...row, text }).catch((err: unknown) => ({
      ok: false as const,
      error: String((err as Error)?.message ?? err).slice(0, 300),
    }));
    // Not sent: forget the row, so the item is planned again next night.
    if (sent.ok) {
      await db
        .from("social_posts")
        .update({ text, status: "verstuurd", ghl_post_id: sent.id, error: null })
        .eq("id", id);
      await saveComment(db, { ...row, id, text }, comment);
    } else {
      await db.from("social_posts").delete().eq("id", id);
      if (shortId) await db.from("short_links").delete().eq("id", shortId);
    }
    out.push({
      channel: row.channel,
      ref: row.ref,
      status: sent.ok ? "verstuurd naar HighLevel" : "mislukt",
      ...(sent.ok ? {} : { error: sent.error }),
    });
  }
  return { results: out };
}

/** Our own first comments that are due (off unless the PMS setting allows it). */
export async function socialComments() {
  return placeComments(await admin(), ghl, LOC());
}

type Account = {
  id: string;
  platform: string;
  isExpired?: boolean | undefined;
  name?: string | undefined;
  type?: string | undefined;
};
let accountsCache: { at: number; list: Account[] } | null = null;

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
export async function socialAccounts(): Promise<Account[]> {
  if (accountsCache && Date.now() - accountsCache.at < 600_000) return accountsCache.list;
  const r = (await ghl(`/social-media-posting/${LOC()}/accounts`)) as {
    results?: { accounts?: Account[] };
  };
  const list = (r.results?.accounts ?? []).map((a) => ({
    id: a.id,
    platform: a.platform,
    isExpired: a.isExpired,
    name: a.name,
    type: a.type,
  }));
  accountsCache = { at: Date.now(), list };
  return list;
}

// ── which account is whose ──────────────────────────────────────────────────────────────
// "bedrijf": a Gold Estates page ("Gold Estates", "goldestatesspain", "Gold Estates, Sun
//   Investments Spain"), not an adviser's page ("Gold Estates by …", "… van Gold Estates").
// "eigenaar": the founder's own account: its name is the name of the PMS owner (the bootstrap
//   admin in db/pms/001), e.g. his LinkedIn profile. Gets its own text in his voice.
// Anything else (advisers, project pages) is never posted to. PMS → SEO & Content → Social can
// override an account ("social_roles" in pms_settings).
export type Role = "bedrijf" | "eigenaar" | "nooit";
const norm = (x: string) =>
  x
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z]/g, "");

function autoRole(a: Account, owners: string[], handles: string[] = []): Role {
  const n = norm(a.name ?? "");
  // "Bruno De Troch", "brunodetroch", "bruno.de.troch_official": his name, maybe with more after it.
  if (n && owners.some((o) => o.length >= 8 && n.startsWith(o))) return "eigenaar";
  // His user name, e.g. the PMS name "abc72" that is also his Instagram name.
  const handle = (a.name ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
  if (handle.length >= 5 && handles.includes(handle)) return "eigenaar";
  // An adviser's page: "Gold Estates by Danou", "Sylvia van Gold Estates", "goldestatesbymercedes".
  const person = /\b(by|van)\b/i.test(a.name ?? "") || /goldestatesby|vangoldestates/.test(n);
  if (n.startsWith("goldestates") && !person) return "bedrijf";
  return "nooit";
}

/** Names of the PMS owner(s), normalized ("brunodetroch"), and the first name for the texts. */
// The founder as he is on the team page of the site (src/data/gold-estates.ts).
const FOUNDER_TEAM_ID = "brunoDt";

async function owners() {
  const db = await admin();
  const { team } = await import("@/data/gold-estates");
  const founder = team.find((m) => m.id === FOUNDER_TEAM_ID)?.name ?? "";
  const b = await db.from("pms_bootstrap_admins").select("email");
  const emails = ((b.data ?? []) as Array<{ email: string }>).map((x) => x.email.toLowerCase());
  const p = emails.length
    ? await db.from("profiles").select("email, full_name").in("email", emails)
    : { data: [] };
  const full = ((p.data ?? []) as Array<{ full_name: string | null }>)
    .map((x) => (x.full_name ?? "").trim())
    .filter(Boolean);
  // Also the HighLevel user with the same e-mail address (his name as HighLevel knows it).
  try {
    const r = (await ghl(`/users/?locationId=${LOC()}`)) as {
      users?: Array<{ email?: string; name?: string; firstName?: string; lastName?: string }>;
    };
    for (const u of r.users ?? [])
      if (u.email && emails.includes(u.email.toLowerCase())) {
        const n = (u.name || `${u.firstName ?? ""} ${u.lastName ?? ""}`).trim();
        if (n) full.push(n);
      }
  } catch {
    // Without users.readonly: the PMS name alone.
  }
  // The first name for the texts: only from a real name ("Voornaam Achternaam"), never a
  // user name such as "abc72"; the HighLevel name (added last) is preferred.
  if (founder) full.push(founder); // preferred: added last
  const real = [...full].reverse().find((n) => /^[\p{L}'-]+(\s+[\p{L}'-]+)+$/u.test(n));
  return {
    names: full.map(norm),
    handles: full.map((n) => n.toLowerCase().replace(/[^a-z0-9]/g, "")).filter((h) => /\d/.test(h)),
    first: real?.split(/\s+/)[0] ?? "",
  };
}

async function overrides(): Promise<Record<string, Role>> {
  const db = await admin();
  const r = await db.from("pms_settings").select("value").eq("key", "social_roles").maybeSingle();
  const roles = (r.data as { value?: { roles?: Record<string, unknown> } } | null)?.value?.roles;
  const out: Record<string, Role> = {};
  for (const [id, v] of Object.entries(roles ?? {}))
    if (v === "bedrijf" || v === "eigenaar" || v === "nooit") out[id] = v;
  return out;
}

/** Every account with its role (automatic, or as set in the PMS). */
export async function socialAccountRoles() {
  const [list, own, over] = await Promise.all([socialAccounts(), owners(), overrides()]);
  return list.map((a) => {
    const auto = autoRole(a, own.names, own.handles);
    return { ...a, auto, role: over[a.id] ?? auto, overridden: a.id in over };
  });
}

/** Where the planner may post: per voice the channels with an active account. */
export async function socialTargets() {
  const [roles, own] = await Promise.all([socialAccountRoles(), owners()]);
  const active = roles.filter((a) => !a.isExpired);
  const channels = (role: Role) =>
    [...new Set(active.filter((a) => a.role === role).map((a) => a.platform))].filter((p) =>
      (CHANNELS as readonly string[]).includes(p),
    );
  return { bedrijf: channels("bedrijf"), eigenaar: channels("eigenaar"), ownerFirst: own.first };
}

/** Channels with an active Gold Estates page (kept for older planner versions). */
export async function socialChannels() {
  return (await socialTargets()).bedrijf;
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
  const voice = row.voice ?? "bedrijf";
  const accounts = (await socialAccountRoles()).filter(
    (a) => a.platform === row.channel && a.role === voice && !a.isExpired,
  );
  if (!accounts.length)
    return { ok: false, error: `geen actief ${row.channel}-account (${voice}) in HighLevel` };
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

/**
 * Spreads the posts that are already planned (import action social_thin): per account at most
 * `perWeek[voice|channel]` posts in any 7 days and never two days in a row. Nothing is thrown
 * away: a post that is too close to another moves to the next free day, at the same time of
 * day (a new post in HighLevel first, then the old one is removed there). With dryRun nothing
 * changes; the result lists what moves where.
 */
export async function socialThin(perWeek: Record<string, number>, dryRun: boolean) {
  const db = await admin();
  const r = await db
    .from("social_posts")
    .select(
      "id, channel, kind, ref, title, text, link, images, scheduled_at, campaign, voice, status, ghl_post_id",
    )
    .in("status", ["gepland", "verstuurd"])
    .gte("scheduled_at", new Date(Date.now() - 7 * 864e5).toISOString())
    .order("scheduled_at", { ascending: true });
  if (r.error) throw new Error(r.error.message);
  type P = SocialRow & { id: number; status: string; ghl_post_id: string | null };
  const day = (iso: string) =>
    new Date(iso).toLocaleDateString("en-CA", { timeZone: "Europe/Brussels" });
  const dayNo = (iso: string) => Math.round(Date.parse(`${day(iso)}T12:00:00Z`) / 864e5);
  const soon = Date.now() + 30 * 60_000;
  const kept = new Map<string, number[]>();
  const moves: Array<{ p: P; key: string }> = [];
  const ok = (list: number[], d: number, max: number) =>
    !list.some((x) => Math.abs(x - d) <= 1) &&
    list.filter((x) => x > d - 7 && x < d + 7).length < max;
  for (const p of (r.data ?? []) as P[]) {
    const key = `${p.voice ?? "bedrijf"}|${p.channel}`;
    const list = kept.get(key) ?? [];
    const d = dayNo(p.scheduled_at);
    if (Date.parse(p.scheduled_at) > soon && !ok(list, d, perWeek[key] ?? 4))
      moves.push({ p, key });
    else {
      list.push(d);
      kept.set(key, list);
    }
  }
  const plan: Array<{ p: P; to: string }> = [];
  for (const { p, key } of moves) {
    const list = kept.get(key) ?? [];
    let shift = 1;
    const d0 = dayNo(p.scheduled_at);
    while (!ok(list, d0 + shift, perWeek[key] ?? 4) && shift < 120) shift++;
    list.push(d0 + shift);
    kept.set(key, list);
    plan.push({ p, to: new Date(Date.parse(p.scheduled_at) + shift * 864e5).toISOString() });
  }
  const errors: string[] = [];
  if (!dryRun)
    for (const { p, to } of plan) {
      try {
        const sent = await pushToHighLevel({ ...p, scheduled_at: to });
        if (!sent.ok) throw new Error(sent.error);
        if (p.ghl_post_id)
          await ghl(`/social-media-posting/${LOC()}/posts/${p.ghl_post_id}`, {
            method: "DELETE",
          }).catch((err: unknown) =>
            errors.push(`${p.id}: old post not removed (${String(err).slice(0, 120)})`),
          );
        await db
          .from("social_posts")
          .update({ scheduled_at: to, ghl_post_id: sent.id, status: "verstuurd" })
          .eq("id", p.id);
      } catch (err) {
        errors.push(`${p.id}: ${String(err).slice(0, 160)}`);
      }
    }
  const line = (p: P) => `${day(p.scheduled_at)} ${p.voice ?? "bedrijf"} ${p.channel}`;
  return {
    dryRun,
    moved: plan.map(({ p, to }) => `${line(p)} → ${day(to)}`),
    errors,
  };
}
