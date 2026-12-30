/**
 * SEO & Site Health data (db/pms/092_seo_dashboard.sql). The nightly GitHub task "SEO data"
 * (.github/workflows/seo-data.yml, scripts/seo-data/) fetches every source itself and saves the
 * figures here through /api/pms/import; the PMS only reads the tables. Nothing in this file calls
 * an outside API.
 */
async function db() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
}

const today = () => new Date().toISOString().slice(0, 10);
const daysAgo = (n: number) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);

/** One run of a source (shown in the dashboard with its GitHub link). */
export async function seoRunLog(input: {
  source: string;
  ok: boolean;
  items?: number | undefined;
  credits?: number | null | undefined;
  summary?: string | undefined;
  detail?: unknown | undefined;
  run_url?: string | null | undefined;
}) {
  const client = await db();
  const r = await client
    .from("seo_runs")
    .insert({
      source: input.source,
      ok: input.ok,
      items: input.items ?? 0,
      credits: input.credits ?? null,
      summary: input.summary?.slice(0, 2000) ?? null,
      detail: input.detail ?? null,
      run_url: input.run_url ?? null,
    })
    .select("id")
    .single();
  if (r.error) throw new Error(r.error.message);
  return { id: (r.data as { id: number }).id };
}

/** The last successful run of a source (scripts use it to fetch only what is new). */
export async function seoLastRun(source: string) {
  const client = await db();
  const r = await client
    .from("seo_runs")
    .select("ran_at, items, credits, summary, detail")
    .eq("source", source)
    .eq("ok", true)
    .order("ran_at", { ascending: false })
    .limit(1);
  if (r.error) throw new Error(r.error.message);
  return { run: r.data?.[0] ?? null };
}

export interface FactRow {
  date: string;
  key: string;
  sub?: string | undefined;
  data: Record<string, unknown>;
}

/**
 * Saves figures of one source. `replace`: first removes that source's rows in the period, so a
 * day fetched again never keeps rows Google or Bing no longer report.
 */
export async function seoFactsSave(
  source: string,
  rows: FactRow[],
  replace?: { from: string; to: string } | undefined,
) {
  const client = await db();
  if (replace) {
    const del = await client
      .from("seo_facts")
      .delete()
      .eq("source", source)
      .gte("date", replace.from)
      .lte("date", replace.to);
    if (del.error) throw new Error(del.error.message);
  }
  // The same (date, key, sub) twice in one call would make the upsert fail: the last one wins.
  const unique = new Map<string, FactRow>();
  for (const r of rows) unique.set(`${r.date}\u0000${r.key}\u0000${r.sub ?? ""}`, r);
  const list = [...unique.values()];
  const now = new Date().toISOString();
  for (let i = 0; i < list.length; i += 1000) {
    const chunk = list.slice(i, i + 1000).map((r) => ({
      source,
      date: r.date,
      key: r.key.slice(0, 2000),
      sub: (r.sub ?? "").slice(0, 2000),
      data: r.data,
      updated_at: now,
    }));
    const up = await client.from("seo_facts").upsert(chunk, { onConflict: "source,date,key,sub" });
    if (up.error) throw new Error(up.error.message);
  }
  return { source, saved: list.length };
}

/** Kind of page from its path, as the dashboard groups them ("property" = a home for sale). */
export function urlKind(url: string): string {
  const path = url.replace(/^https?:\/\/[^/]+/, "") || "/";
  const parts = path.split("?")[0]!.split("/").filter(Boolean);
  if (/^(nl|nl-be|en|fr|fr-be|es|pl|de)$/.test(parts[0] ?? "")) parts.shift();
  const [first, second] = parts;
  if (!first) return "home";
  if (first === "blog") return second ? "blog" : "pages";
  if (/^(guides|gidsen|guias|ratgeber|poradniki)$/.test(first)) return second ? "guide" : "pages";
  if (/^(projects|projecten|projets|proyectos|projekte|inwestycje)$/.test(first))
    return second ? "project" : "pages";
  if (/^(regios|regions|regiones|regiony|regionen)$/.test(first)) return "area";
  if (/^(aanbod|properties|biens|immobilien|propiedades|nieruchomosci)$/.test(first))
    return second ? "property" : "pages";
  if (first === "partners") return "partner";
  return "pages";
}

/** The URLs of the sitemaps (from the nightly task): new ones are added, all are marked seen. */
export async function seoUrlsSync(
  urls: Array<{ url: string; lastmod?: string | null | undefined }>,
) {
  const client = await db();
  const day = today();
  for (let i = 0; i < urls.length; i += 1000) {
    const chunk = urls.slice(i, i + 1000).map((u) => ({
      url: u.url,
      kind: urlKind(u.url),
      lastmod: u.lastmod ? u.lastmod.slice(0, 10) : null,
      last_seen: day,
    }));
    const up = await client.from("seo_urls").upsert(chunk, { onConflict: "url" });
    if (up.error) throw new Error(up.error.message);
  }
  return { synced: urls.length };
}

/**
 * URLs to work on.
 * - indexnow: new or changed since their last IndexNow submission (seen in the sitemap today).
 * - inspect: for the Google index check: never checked first (pages before homes), then those
 *   not indexed, then the oldest check.
 */
export async function seoUrlsList(mode: "indexnow" | "inspect", limit: number) {
  const client = await db();
  const seen = daysAgo(1);
  if (mode === "indexnow") {
    const out: Array<{ url: string; lastmod: string | null }> = [];
    // Never submitted.
    const a = await client
      .from("seo_urls")
      .select("url, lastmod")
      .gte("last_seen", seen)
      .is("indexnow_at", null)
      .limit(limit);
    if (a.error) throw new Error(a.error.message);
    out.push(...((a.data ?? []) as typeof out));
    if (out.length < limit) {
      // Changed since the last submission (lastmod newer than what was submitted).
      const b = await client
        .from("seo_urls")
        .select("url, lastmod, indexnow_lastmod")
        .gte("last_seen", seen)
        .not("indexnow_at", "is", null)
        .not("lastmod", "is", null)
        .order("lastmod", { ascending: false })
        .limit(5000);
      if (b.error) throw new Error(b.error.message);
      for (const r of (b.data ?? []) as Array<{
        url: string;
        lastmod: string;
        indexnow_lastmod: string | null;
      }>) {
        if (out.length >= limit) break;
        if (!r.indexnow_lastmod || r.lastmod > r.indexnow_lastmod)
          out.push({ url: r.url, lastmod: r.lastmod });
      }
    }
    return { urls: out };
  }
  const out: Array<{ url: string; kind: string | null }> = [];
  const base = () => client.from("seo_urls").select("url, kind").gte("last_seen", seen);
  const pick = async (build: (q: ReturnType<typeof base>) => unknown) => {
    if (out.length >= limit) return;
    const r = (await build(base())) as {
      data: Array<{ url: string; kind: string | null }> | null;
      error: { message: string } | null;
    };
    if (r.error) throw new Error(r.error.message);
    const have = new Set(out.map((x) => x.url));
    for (const x of r.data ?? []) if (!have.has(x.url) && out.length < limit) out.push(x);
  };
  // 1. Never checked: pages, blog, guides, projects and areas before the homes for sale.
  await pick((q) => q.is("inspected_at", null).neq("kind", "property").limit(limit));
  await pick((q) => q.is("inspected_at", null).limit(limit));
  // 2. Not indexed, checked longest ago (at most every 3 days).
  await pick((q) =>
    q
      .eq("indexed", false)
      .lt("inspected_at", daysAgo(3))
      .order("inspected_at", { ascending: true })
      .limit(limit),
  );
  // 3. The oldest check.
  await pick((q) => q.order("inspected_at", { ascending: true }).limit(limit));
  return { urls: out };
}

/** Saves IndexNow submissions or index-check results per URL. */
export async function seoUrlsSave(
  rows: Array<{
    url: string;
    indexnow_lastmod?: string | null | undefined;
    indexnow?: boolean | undefined;
    verdict?: string | null | undefined;
    coverage?: string | null | undefined;
    last_crawl?: string | null | undefined;
    google_canonical?: string | null | undefined;
    indexed?: boolean | null | undefined;
  }>,
) {
  const client = await db();
  const now = new Date().toISOString();
  const day = today();
  // Keep the first day a URL was seen as not indexed.
  const inspected = rows.filter((r) => r.indexed !== undefined);
  const since = new Map<string, string | null>();
  for (let i = 0; i < inspected.length; i += 200) {
    const r = await client
      .from("seo_urls")
      .select("url, not_indexed_since")
      .in(
        "url",
        inspected.slice(i, i + 200).map((x) => x.url),
      );
    if (r.error) throw new Error(r.error.message);
    for (const x of (r.data ?? []) as Array<{ url: string; not_indexed_since: string | null }>)
      since.set(x.url, x.not_indexed_since);
  }
  let saved = 0;
  for (const r of rows) {
    const patch: Record<string, unknown> = {};
    if (r.indexnow) {
      patch["indexnow_at"] = now;
      patch["indexnow_lastmod"] = r.indexnow_lastmod ?? day;
    }
    if (r.indexed !== undefined) {
      patch["inspected_at"] = now;
      patch["verdict"] = r.verdict ?? null;
      patch["coverage"] = r.coverage ?? null;
      patch["last_crawl"] = r.last_crawl ?? null;
      patch["google_canonical"] = r.google_canonical ?? null;
      patch["indexed"] = r.indexed;
      patch["not_indexed_since"] = r.indexed ? null : (since.get(r.url) ?? day);
    }
    if (!Object.keys(patch).length) continue;
    const u = await client.from("seo_urls").update(patch).eq("url", r.url);
    if (u.error) throw new Error(u.error.message);
    saved++;
  }
  return { saved };
}

/** Pages and blog articles not indexed for 7 days or more (homes are left out). */
export async function seoNotIndexed(limit = 50) {
  const client = await db();
  const r = await client
    .from("seo_urls")
    .select("url, kind, coverage, not_indexed_since")
    .eq("indexed", false)
    .lte("not_indexed_since", daysAgo(7))
    .gte("last_seen", daysAgo(3))
    .neq("kind", "property")
    .order("not_indexed_since", { ascending: true })
    .limit(limit);
  if (r.error) throw new Error(r.error.message);
  return { urls: r.data ?? [] };
}

/** The pages with the most Google clicks (for PageSpeed). */
export async function seoTopPages(days: number, limit: number) {
  const client = await db();
  const r = await client.rpc("seo_group_admin", {
    _from: daysAgo(days + 2),
    _to: daysAgo(2),
    _by: "page",
    _limit: limit,
  });
  if (r.error) throw new Error(r.error.message);
  return { pages: (r.data ?? []) as Array<{ key: string; clicks: number; impressions: number }> };
}

/**
 * One day of Search Console figures, fetched by the GitHub task itself (scripts/seo/run.mjs with
 * GOOGLE_SERVICE_ACCOUNT_JSON). Sent in parts: `first` clears the day, `totals` closes it.
 */
export async function gscSaveRows(input: {
  date: string;
  compact: boolean;
  first: boolean;
  rows: Array<{
    query: string;
    page: string;
    country: string;
    device?: string | undefined;
    clicks: number;
    impressions: number;
    ctr: number;
    position: number;
  }>;
  totals?:
    { clicks: number; impressions: number; position: number | null; rows: number } | undefined;
}) {
  const client = await db();
  if (input.first) {
    const del = await client.from("gsc_rows").delete().eq("date", input.date);
    if (del.error) throw new Error(del.error.message);
  }
  for (let i = 0; i < input.rows.length; i += 1000) {
    const chunk = input.rows.slice(i, i + 1000).map((r) => ({
      date: input.date,
      query: r.query,
      page: r.page,
      country: r.country,
      device: input.compact ? "ALL" : (r.device ?? ""),
      clicks: Math.round(r.clicks),
      impressions: Math.round(r.impressions),
      ctr: r.ctr,
      position: r.position,
    }));
    const ins = await client.from("gsc_rows").insert(chunk);
    if (ins.error) throw new Error(ins.error.message);
  }
  if (input.totals) {
    const up = await client.from("gsc_days").upsert({
      date: input.date,
      clicks: Math.round(input.totals.clicks),
      impressions: Math.round(input.totals.impressions),
      position: input.totals.position,
      rows: input.totals.rows,
      truncated: input.totals.rows >= 50_000,
      fetched_at: new Date().toISOString(),
    });
    if (up.error) throw new Error(up.error.message);
  }
  return { date: input.date, saved: input.rows.length };
}

// ---------------------------------------------------------------------------------------------
// The weekly top 10 actions (Monday), aimed at this month's organic-lead target (goalFor).

/** Google's usual click share per position 1–10 (a rough curve, only used to rank actions). */
const EXPECTED_CTR = [0.28, 0.15, 0.1, 0.07, 0.05, 0.04, 0.03, 0.025, 0.02, 0.018];
const expectedCtr = (pos: number) =>
  EXPECTED_CTR[Math.min(Math.max(Math.round(pos), 1), 10) - 1] ?? 0.01;

export interface SeoAction {
  type: "title" | "content" | "speed" | "ai" | "index";
  title: string;
  page: string | null;
  query: string | null;
  why: string;
  todo: string;
  /** Estimated extra leads a month (rough, to rank the list). */
  leads: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export async function seoActionsBuild() {
  const client = await db();
  const { goalFor } = await import("@/lib/lead-goal");
  const from = daysAgo(30);
  const to = daysAgo(2);
  const summary = await client.rpc("seo_leads_summary_admin");
  if (summary.error) throw new Error(summary.error.message);
  const days = await client
    .from("gsc_days")
    .select("clicks")
    .gte("date", daysAgo(92))
    .lte("date", to);
  if (days.error) throw new Error(days.error.message);
  const clicks90 = ((days.data ?? []) as Array<{ clicks: number }>).reduce(
    (s, d) => s + d.clicks,
    0,
  );
  const pages90 = await client.rpc("seo_lead_pages_admin", {
    _from: daysAgo(92),
    _to: to,
    _limit: 500,
  });
  if (pages90.error) throw new Error(pages90.error.message);
  const organic90 = ((pages90.data ?? []) as Array<{ organic: number }>).reduce(
    (s, p) => s + Number(p.organic),
    0,
  );
  // Leads per organic click; at least 0.5 % so a quiet quarter does not hide every chance.
  const conv = Math.max(clicks90 ? organic90 / clicks90 : 0, 0.005);
  const actions: SeoAction[] = [];

  // Title and description: shown a lot on page 1, clicked far less than usual for the position.
  const pages = await client.rpc("seo_group_admin", {
    _from: from,
    _to: to,
    _by: "page",
    _limit: 500,
  });
  if (pages.error) throw new Error(pages.error.message);
  for (const p of (pages.data ?? []) as Array<{
    key: string;
    clicks: number;
    impressions: number;
    ctr: number;
    avg_position: number;
  }>) {
    if (p.impressions < 150 || !p.avg_position || p.avg_position > 10) continue;
    const exp = expectedCtr(p.avg_position);
    if (p.ctr >= exp * 0.6) continue;
    const gain = (exp * 0.8 - p.ctr) * p.impressions;
    if (gain <= 0) continue;
    actions.push({
      type: "title",
      title: `Titel en beschrijving verbeteren: ${p.key}`,
      page: p.key,
      query: null,
      why: `${p.impressions} vertoningen in 30 dagen op positie ${p.avg_position.toFixed(1)}, maar maar ${(p.ctr * 100).toFixed(1)}% klikt (normaal ±${(exp * 100).toFixed(0)}%).`,
      todo: "Schrijf een titel en metabeschrijving met het zoekwoord vooraan, een concreet voordeel en een cijfer of jaartal.",
      leads: round2(gain * conv),
    });
  }

  // Content: search terms on positions 8–20 with enough impressions: more depth on that page.
  const chances = await client.rpc("seo_query_pages_admin", {
    _from: from,
    _to: to,
    _min_pos: 8,
    _max_pos: 20,
    _min_impr: 60,
    _limit: 300,
  });
  if (chances.error) throw new Error(chances.error.message);
  const seenContent = new Set<string>();
  for (const c of (chances.data ?? []) as Array<{
    query: string;
    page: string;
    clicks: number;
    impressions: number;
    avg_position: number;
  }>) {
    if (seenContent.has(c.page)) continue;
    seenContent.add(c.page);
    const gain = Math.max(expectedCtr(4) * c.impressions - c.clicks, 0);
    if (gain <= 0) continue;
    actions.push({
      type: "content",
      title: `Inhoud uitbreiden voor "${c.query}"`,
      page: c.page,
      query: c.query,
      why: `${c.impressions} vertoningen op positie ${c.avg_position.toFixed(1)}: Google vindt de pagina al relevant, maar ze staat onderaan pagina 1 of op pagina 2.`,
      todo: "Voeg een sectie toe die de zoekvraag rechtstreeks beantwoordt (cijfers, stappen, FAQ) en link ernaar vanaf 2 verwante pagina's. Kan via PMS → SEO → Top 3.",
      leads: round2(gain * conv),
    });
  }

  // Speed: the last PageSpeed check of each page.
  const psi = await client
    .from("seo_facts")
    .select("date, key, data")
    .eq("source", "psi")
    .gte("date", daysAgo(10))
    .order("date", { ascending: false })
    .limit(200);
  if (psi.error) throw new Error(psi.error.message);
  const clicksByPage = new Map(
    ((pages.data ?? []) as Array<{ key: string; clicks: number }>).map((p) => [p.key, p.clicks]),
  );
  const seenPsi = new Set<string>();
  for (const r of (psi.data ?? []) as Array<{ key: string; data: Record<string, number> }>) {
    if (seenPsi.has(r.key)) continue;
    seenPsi.add(r.key);
    const d = r.data;
    const issues: string[] = [];
    if ((d["score"] ?? 100) < 50) issues.push(`score ${d["score"]}/100`);
    const lcp = d["field_lcp"] ?? d["lcp"];
    if (lcp && lcp > 2500) issues.push(`LCP ${(lcp / 1000).toFixed(1)} s`);
    const inp = d["field_inp"];
    if (inp && inp > 200) issues.push(`INP ${Math.round(inp)} ms`);
    const cls = d["field_cls"] ?? d["cls"];
    if (cls && cls > 0.1) issues.push(`CLS ${cls.toFixed(2)}`);
    if (!issues.length) continue;
    const path = r.key.replace(/^https?:\/\/[^/]+/, "") || "/";
    const c = clicksByPage.get(path) ?? 0;
    actions.push({
      type: "speed",
      title: `Snelheid verbeteren: ${path}`,
      page: path,
      query: null,
      why: `PageSpeed (mobiel): ${issues.join(", ")}. Google rekent trage pagina's af, en bezoekers haken af.`,
      todo: "Kleinere of latere afbeeldingen, minder scripts bovenaan, vaste maten voor foto's en blokken.",
      leads: round2(Math.max(c * 0.1, 5) * conv),
    });
  }

  // AI mentions: SE Visible prompts where Gold Estates is not named.
  const sev = await client
    .from("seo_facts")
    .select("date, key, sub, data")
    .eq("source", "sev_prompt")
    .gte("date", daysAgo(10))
    .order("date", { ascending: false })
    .limit(300);
  if (sev.error) throw new Error(sev.error.message);
  const seenPrompt = new Set<string>();
  for (const r of (sev.data ?? []) as Array<{ key: string; data: Record<string, number> }>) {
    if (seenPrompt.has(r.key)) continue;
    seenPrompt.add(r.key);
    if ((r.data["mentions"] ?? 0) > 0) continue;
    actions.push({
      type: "ai",
      title: `AI-vermelding: "${r.key}"`,
      page: null,
      query: r.key,
      why: "ChatGPT, AI Overviews of AI Mode noemt Gold Estates niet bij deze vraag.",
      todo: "Schrijf of vul een pagina aan die deze vraag letterlijk beantwoordt (kort antwoord bovenaan, cijfers, bron), en zorg voor vermeldingen op sites die AI als bron citeert.",
      leads: 0.3,
    });
  }

  // Index: pages and articles Google did not index for 7 days or more.
  const idx = await seoNotIndexed(200);
  const notIndexed = idx.urls as Array<{ url: string; kind: string | null }>;
  if (notIndexed.length) {
    const blogs = notIndexed.filter((u) => u.kind === "blog" || u.kind === "guide").length;
    actions.push({
      type: "index",
      title: `${notIndexed.length} pagina's al 7+ dagen niet geïndexeerd`,
      page: notIndexed[0]?.url ?? null,
      query: null,
      why: `Waarvan ${blogs} blogartikels of gidsen. Niet geïndexeerd = onvindbaar in Google.`,
      todo: "Link vanaf de homepage of een veelbezochte pagina naar deze pagina's; controleer of de inhoud uniek genoeg is.",
      leads: round2(Math.min(notIndexed.length, 50) * 0.02),
    });
  }

  // Rank by estimated leads, at most 4 of one type, so the list stays varied.
  actions.sort((a, b) => b.leads - a.leads);
  const perType = new Map<string, number>();
  const top: SeoAction[] = [];
  for (const a of actions) {
    const n = perType.get(a.type) ?? 0;
    if (n >= 4) continue;
    perType.set(a.type, n + 1);
    top.push(a);
    if (top.length >= 10) break;
  }
  const monday = new Date();
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  const week = monday.toISOString().slice(0, 10);
  const stats = {
    target: goalFor(),
    leads_summary: summary.data,
    conversion_per_click: round2(conv * 100) / 100,
    clicks_90d: clicks90,
    organic_leads_90d: organic90,
    candidates: actions.length,
    expected_extra_leads: round2(top.reduce((s, a) => s + a.leads, 0)),
  };
  const up = await client.from("seo_actions").upsert({ week, items: top, stats });
  if (up.error) throw new Error(up.error.message);
  return { week, actions: top.length, candidates: actions.length, stats };
}
