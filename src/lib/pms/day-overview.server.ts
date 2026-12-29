/**
 * Day overview (Bruno, 29 Dec 2026: "een overzicht van wat er iedere dag gebeurt"): what went
 * online per calendar day (00:00-24:00 Brussels), how the property import went and which planned
 * tasks failed or never started. Shown on the PMS dashboard (./day-overview.tsx) and, for the
 * last 24 hours, as two lines in the WhatsApp report (./notify.server.ts).
 *
 * Counts come from the database (what is really online), not from logs. The tasks come from the
 * real GitHub runs, started by the clock (workflow_dispatch): a run GitHub started too late skips
 * itself and still ends as "success", so runs of GitHub's own schedule do not count here.
 */
import { REPO, TASKS, settings, type PlannedTask } from "./planning.server";

const TZ = "Europe/Brussels";
const DAY = 86400e3;

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
}

export interface DayCounts {
  guides: number;
  articles: number;
  refreshed: number;
  boosts: number;
  towns: number;
  places: number;
  social: number;
  partnerMails: number;
  homeMails: number;
}

export interface DayImport {
  created: number;
  updated: number;
  removed: number;
  /** Feeds that finished well, of the active feeds. */
  ok: number;
  feeds: number;
  /** "RedSP Costa del Sol: mislukt" */
  problems: string[];
}

export interface OverviewDay {
  /** "2026-12-28", Brussels. */
  day: string;
  today: boolean;
  counts: DayCounts;
  import: DayImport;
  /** Titles of the guides and articles of that day. */
  titles: string[];
  /** Failed or missing tasks. null: GitHub could not be asked. */
  tasks: Array<{ label: string; problem: "mislukt" | "niet gestart"; url: string | null }> | null;
}

export interface Rows {
  posts: Array<{ kind: string; published_at: string; title: string }>;
  refreshed: string[];
  boosts: string[];
  /** One row per town (the nl-be text). */
  towns: string[];
  places: string[];
  social: string[];
  partnerMails: string[];
  homeMails: string[];
  feeds: Array<{ id: number; name: string }>;
  imports: ImportRow[];
  runs: TaskRun[] | null;
}

export interface ImportRow {
  feed_id: number;
  started_at: string;
  status: string;
  created_count: number;
  updated_count: number;
  removed_count: number;
}

export interface TaskRun {
  workflow: string;
  at: string;
  status: string;
  conclusion: string | null;
  url: string;
}

export const brusselsDay = (at: string | number | Date) =>
  new Date(at).toLocaleDateString("en-CA", { timeZone: TZ });

/** The last `n` calendar days in Brussels, oldest first, today last. */
export function lastDays(n: number, now = new Date()): string[] {
  const noon = Date.parse(`${brusselsDay(now)}T12:00:00Z`);
  return Array.from({ length: n }, (_, i) =>
    new Date(noon - (n - 1 - i) * DAY).toISOString().slice(0, 10),
  );
}

/** Does the task start on this calendar day? */
export function runsOn(t: Pick<PlannedTask, "wdays" | "mdays">, day: string): boolean {
  const d = new Date(`${day}T12:00:00Z`);
  const any = (list: number[], v: number) => list.includes(-1) || list.includes(v);
  return any(t.wdays, d.getUTCDay()) && any(t.mdays, d.getUTCDate());
}

export function importOf(
  rows: ImportRow[],
  feeds: Rows["feeds"],
  /** The day (or window) is over: a feed without a run is a problem. */
  complete: boolean,
): DayImport {
  const sum = (k: "created_count" | "updated_count" | "removed_count") =>
    rows.reduce((a, r) => a + (r[k] ?? 0), 0);
  const problems: string[] = [];
  let ok = 0;
  for (const f of feeds) {
    const own = rows.filter((r) => r.feed_id === f.id);
    if (own.some((r) => r.status === "success")) ok++;
    else if (own.some((r) => r.status === "failed")) problems.push(`${f.name}: mislukt`);
    else if (complete)
      problems.push(`${f.name}: ${own.length ? "niet afgewerkt" : "niet gelopen"}`);
  }
  return {
    created: sum("created_count"),
    updated: sum("updated_count"),
    removed: sum("removed_count"),
    ok,
    feeds: feeds.length,
    problems,
  };
}

function tasksOf(runs: TaskRun[], day: string, today: boolean): NonNullable<OverviewDay["tasks"]> {
  const out: NonNullable<OverviewDay["tasks"]> = [];
  for (const t of TASKS) {
    if (!runsOn(t, day)) continue;
    const own = runs.filter((r) => r.workflow === t.workflow && brusselsDay(r.at) === day);
    if (own.some((r) => r.conclusion === "success" || r.status !== "completed")) continue;
    if (own.length) out.push({ label: t.label, problem: "mislukt", url: own[0]!.url });
    // Today is not over yet: a task that has not started may still come.
    else if (!today) out.push({ label: t.label, problem: "niet gestart", url: null });
  }
  return out;
}

function countsOf(r: Rows, on: (at: string) => boolean): DayCounts {
  const n = (list: string[]) => list.filter(on).length;
  const posts = r.posts.filter((p) => on(p.published_at));
  return {
    guides: posts.filter((p) => p.kind === "guide").length,
    articles: posts.filter((p) => p.kind !== "guide").length,
    refreshed: n(r.refreshed),
    boosts: n(r.boosts),
    towns: n(r.towns),
    places: n(r.places),
    social: n(r.social),
    partnerMails: n(r.partnerMails),
    homeMails: n(r.homeMails),
  };
}

export function buildDays(r: Rows, days: string[], now = new Date()): OverviewDay[] {
  const current = brusselsDay(now);
  return days.map((day) => {
    const on = (at: string) => brusselsDay(at) === day;
    const today = day === current;
    return {
      day,
      today,
      counts: countsOf(r, on),
      import: importOf(
        r.imports.filter((i) => on(i.started_at)),
        r.feeds,
        !today,
      ),
      titles: r.posts
        .filter((p) => on(p.published_at))
        .map((p) => `${p.kind === "guide" ? "Gids" : "Blog"}: ${p.title}`),
      tasks: r.runs ? tasksOf(r.runs, day, today) : null,
    };
  });
}

/** The runs started by the clock (or by hand) since `from`, newest first. null: not available. */
async function clockRuns(from: string): Promise<TaskRun[] | null> {
  const { ghToken } = settings();
  if (!ghToken) return null;
  const out: TaskRun[] = [];
  // About 25 runs a day: 5 pages of 100 are far more than a week needs.
  for (let page = 1; page <= 5; page++) {
    const res = await fetch(
      `https://api.github.com/repos/${REPO}/actions/runs?event=workflow_dispatch&created=${encodeURIComponent(`>=${from}`)}&per_page=100&page=${page}`,
      {
        headers: {
          Authorization: `Bearer ${ghToken}`,
          Accept: "application/vnd.github+json",
          "User-Agent": "gold-estates-planning",
        },
        signal: AbortSignal.timeout(10_000),
      },
    );
    if (!res.ok) return null;
    const list = ((await res.json()) as { workflow_runs?: Array<Record<string, string | null>> })
      .workflow_runs;
    for (const r of list ?? [])
      out.push({
        workflow: (r["path"] ?? "").split("/").pop() ?? "",
        at: r["created_at"] ?? "",
        status: r["status"] ?? "",
        conclusion: r["conclusion"] ?? null,
        url: r["html_url"] ?? "",
      });
    if ((list ?? []).length < 100) break;
  }
  return out;
}

async function loadRows(from: string, now: Date, withRuns: boolean): Promise<Rows> {
  const db = await admin();
  const to = now.toISOString();
  /** One timestamp column of a table within the window. */
  const times = async (
    table: string,
    col: string,
    filter?: { col: string; value: string },
  ): Promise<string[]> => {
    let q = db.from(table).select(col).gte(col, from).lte(col, to);
    if (filter) q = q.eq(filter.col, filter.value);
    const r = await q.limit(1000);
    if (r.error) throw new Error(`${table}: ${r.error.message}`);
    return ((r.data ?? []) as unknown as Array<Record<string, string>>).map((x) => x[col]!);
  };
  const [
    posts,
    refreshed,
    boosts,
    towns,
    places,
    social,
    mailed,
    reminded,
    homeMails,
    feeds,
    imports,
    runs,
  ] = await Promise.all([
    db
      .from("blog_posts")
      .select("kind, published_at, blog_post_translations(locale, title)")
      .eq("status", "published")
      .gte("published_at", from)
      .lte("published_at", to)
      .order("published_at", { ascending: true }),
    times("blog_posts", "refreshed_at"),
    times("page_boosts", "approved_at"),
    // Every town is approved in all languages at once: count its Flemish text.
    times("area_texts", "approved_at", { col: "locale", value: "nl-be" }),
    times("link_prospects", "guide_written_at", { col: "guide_status", value: "live" }),
    times("social_posts", "scheduled_at", { col: "status", value: "verstuurd" }),
    times("link_prospects", "mailed_at"),
    times("link_prospects", "reminded_at"),
    times("mail_log", "sent_at", { col: "kind", value: "weekly" }),
    db.from("feeds").select("id, name").eq("active", true).order("id"),
    db
      .from("import_runs")
      .select("feed_id, started_at, status, created_count, updated_count, removed_count")
      .gte("started_at", from)
      .limit(1000),
    withRuns ? clockRuns(from).catch(() => null) : null,
  ]);
  for (const r of [posts, feeds, imports]) if (r.error) throw new Error(r.error.message);
  type Post = {
    kind: string;
    published_at: string;
    blog_post_translations: Array<{ locale: string; title: string }>;
  };
  return {
    posts: ((posts.data ?? []) as Post[]).map((p) => {
      const t = (l: string) => p.blog_post_translations.find((x) => x.locale === l)?.title;
      return {
        kind: p.kind,
        published_at: p.published_at,
        title: t("nl-be") ?? t("nl") ?? t("en") ?? "zonder titel",
      };
    }),
    refreshed,
    boosts,
    towns,
    places,
    social,
    partnerMails: [...mailed, ...reminded],
    homeMails,
    feeds: (feeds.data ?? []) as Rows["feeds"],
    imports: (imports.data ?? []) as ImportRow[],
    runs,
  };
}

/** The last week for the dashboard, oldest day first. */
export async function dayOverview(now = new Date()): Promise<OverviewDay[]> {
  const days = lastDays(7, now);
  const { brusselsMidnight } = await import("./notify.server");
  const from = brusselsMidnight(new Date(`${days[0]}T12:00:00Z`));
  return buildDays(await loadRows(from, now, true), days, now);
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The two WhatsApp lines about the last 24 hours. */
export function overviewLines(c: DayCounts, i: DayImport): string[] {
  const parts = [
    c.guides ? plural(c.guides, "gids", "gidsen") : "",
    c.articles ? plural(c.articles, "blog", "blogs") : "",
    c.refreshed ? plural(c.refreshed, "blog vernieuwd", "blogs vernieuwd") : "",
    c.boosts ? plural(c.boosts, "pagina aangevuld", "pagina's aangevuld") : "",
    c.towns ? plural(c.towns, "gemeente", "gemeenten") : "",
    c.places ? plural(c.places, "bedrijfspagina", "bedrijfspagina's") : "",
    c.social ? plural(c.social, "social post", "social posts") : "",
  ].filter(Boolean);
  return [
    `Online laatste 24 u: ${parts.length ? parts.join(", ") : "niets nieuws"}`,
    `Panden: ${i.created} nieuw, ${i.updated} gewijzigd, ${i.removed} weg (${i.ok}/${i.feeds} feeds goed)`,
  ];
}

export async function last24h(now = new Date()): Promise<string[]> {
  const from = new Date(now.getTime() - DAY).toISOString();
  const r = await loadRows(from, now, false);
  return overviewLines(
    countsOf(r, () => true),
    importOf(r.imports, r.feeds, true),
  );
}
