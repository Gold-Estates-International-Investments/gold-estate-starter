import { useQuery } from "@tanstack/react-query";
import { db } from "@/lib/pms/db";

/**
 * The PMS pulse: the few figures the overview and the menu counts need, in one query.
 * Every part is loaded on its own and is `null` when it fails (missing SQL, no rights),
 * so one broken source never blanks the overview.
 */
export interface PulseAction {
  type: string;
  title: string;
  page: string | null;
  why: string;
  todo: string;
  leads: number;
}

export interface Pulse {
  leads: {
    target: number;
    now: number;
    pace: number;
    prev: number | null;
    bySource: Array<[string, number]>;
    day: number;
    daysInMonth: number;
  } | null;
  /** Website requests of the last 30 days that never reached HighLevel and were not handled. */
  missed: number | null;
  /** Website requests of the last 7 days (no tests). */
  requests7: number | null;
  costs: { total31: number; today: number; usualDay: number; topTask: string | null } | null;
  /** generate_lead events in GA4 over the last 7 days. */
  ga4Leads7: number | null;
  channels: Array<[string, number]>;
  actions: { week: string; items: PulseAction[] } | null;
  lcpPhone: number | null;
  gsc: { clicks: number; impressions: number; position: number | null } | null;
  top10: { hit: number; total: number } | null;
  aiMentions: { hit: number; total: number } | null;
  uptime: number | null;
  online: number | null;
  total: number | null;
  feedsOk: { ok: number; active: number; last: string | null } | null;
  updatedAt: string | null;
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
const dayAgo = (n: number) => iso(new Date(Date.now() - n * 864e5));
const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);

async function safe<T>(fn: () => PromiseLike<T> | T): Promise<T | null> {
  try {
    return await fn();
  } catch {
    return null;
  }
}

async function rpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const r = await db.rpc(name, args);
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
}

type Fact = { date: string; key: string; sub: string; data: Record<string, unknown> };
async function latest(source: string, limit = 500): Promise<Fact[]> {
  const r = await db
    .from("seo_facts")
    .select("date, key, sub, data")
    .eq("source", source)
    .gte("date", dayAgo(14))
    .order("date", { ascending: false })
    .limit(limit);
  if (r.error) throw new Error(r.error.message);
  const rows = (r.data ?? []) as Fact[];
  return rows.filter((x) => x.date === rows[0]?.date);
}

/** Per key (and sub) the newest row of the last 14 days: SE Ranking checks keywords on different days. */
async function latestPerKey(source: string, limit = 3000) {
  const r = await db
    .from("seo_facts")
    .select("date, key, sub, data")
    .eq("source", source)
    .gte("date", dayAgo(14))
    .order("date", { ascending: false })
    .limit(limit);
  if (r.error) throw new Error(r.error.message);
  const seen = new Set<string>();
  return ((r.data ?? []) as Fact[]).filter((x) => {
    const k = `${x.key}|${x.sub}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

function median(xs: number[]): number {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? (s[m] ?? 0) : ((s[m - 1] ?? 0) + (s[m] ?? 0)) / 2;
}

export async function loadPulse(isAdmin: boolean): Promise<Pulse> {
  const since30 = new Date(Date.now() - 30 * 864e5).toISOString();
  const since7 = new Date(Date.now() - 7 * 864e5).toISOString();
  const today = iso(new Date());

  const [
    summary,
    missed,
    requests7,
    costRows,
    ga4Leads,
    channels,
    actions,
    crux,
    gscDays,
    positions,
    prompts,
    uptime,
    dash,
    runs,
  ] = await Promise.all([
    safe(() =>
      rpc<{
        target: number;
        months: Array<{ month: string; leads: number }>;
        this_month_by_source: Record<string, number>;
        day_of_month: number;
        days_in_month: number;
      }>("seo_leads_summary"),
    ),
    safe(async () => {
      const r = await db
        .from("leads")
        .select("id", { count: "exact", head: true })
        .gte("created_at", since30)
        .not("crm_status", "in", "(sent,found)")
        .is("handled_at", null)
        .eq("is_test", false);
      if (r.error) throw r.error;
      return r.count ?? 0;
    }),
    safe(async () => {
      const r = await db
        .from("leads")
        .select("id", { count: "exact", head: true })
        .gte("created_at", since7)
        .eq("is_test", false);
      if (r.error) throw r.error;
      return r.count ?? 0;
    }),
    isAdmin
      ? safe(() =>
          rpc<Array<{ day: string; task: string; cost_usd: number }>>("api_usage_daily", {
            _days: 31,
          }),
        )
      : Promise.resolve(null),
    safe(() =>
      rpc<Array<{ key: string; vals: Record<string, number> }>>("seo_facts_agg", {
        _source: "ga4_lead",
        _from: dayAgo(7),
        _to: today,
        _by: "sub1",
        _order: "leads",
        _limit: 50,
      }),
    ),
    safe(() =>
      rpc<Array<{ key: string; vals: Record<string, number> }>>("seo_facts_agg", {
        _source: "ga4_landing",
        _from: dayAgo(30),
        _to: dayAgo(1),
        _by: "sub",
        _order: "sessions",
        _limit: 8,
      }),
    ),
    safe(async () => {
      const r = await db
        .from("seo_actions")
        .select("week, items")
        .order("week", { ascending: false })
        .limit(1);
      if (r.error) throw r.error;
      return (r.data?.[0] ?? null) as { week: string; items: PulseAction[] } | null;
    }),
    safe(() => latest("crux")),
    safe(() =>
      rpc<Array<{ clicks: number; impressions: number; avg_position: number }>>("seo_daily", {
        _from: dayAgo(29),
        _to: dayAgo(2),
      }),
    ),
    safe(() => latestPerKey("serank_pos")),
    safe(() => latest("sev_prompt")),
    safe(() => latest("uptime")),
    safe(() =>
      rpc<{
        total: number;
        published: number;
        feeds: Array<{ active: boolean; last_run_at: string | null; last_status: string | null }>;
      }>("pms_dashboard"),
    ),
    safe(async () => {
      const r = await db
        .from("seo_runs")
        .select("ran_at")
        .order("ran_at", { ascending: false })
        .limit(1);
      if (r.error) throw r.error;
      return (r.data?.[0]?.ran_at as string | undefined) ?? null;
    }),
  ]);

  // Leads against the target.
  let leads: Pulse["leads"] = null;
  if (summary) {
    const month = today.slice(0, 7);
    const last = summary.months.at(-1);
    const now = last?.month === month ? num(last.leads) : 0;
    const prevRow = summary.months.filter((m) => m.month < month).at(-1);
    leads = {
      target: summary.target || 50,
      now,
      pace: Math.round((now / Math.max(summary.day_of_month, 1)) * summary.days_in_month),
      prev: prevRow ? num(prevRow.leads) : null,
      bySource: Object.entries(summary.this_month_by_source ?? {})
        .map(([k, v]) => [k, num(v)] as [string, number])
        .sort((a, b) => b[1] - a[1]),
      day: summary.day_of_month,
      daysInMonth: summary.days_in_month,
    };
  }

  // Costs: total, today, and a usual day (median of the other days) to spot a spike.
  let costs: Pulse["costs"] = null;
  if (costRows) {
    const perDay = new Map<string, number>();
    const todayTasks = new Map<string, number>();
    for (const r of costRows) {
      const c = num(r.cost_usd);
      perDay.set(r.day, (perDay.get(r.day) ?? 0) + c);
      if (r.day === today) todayTasks.set(r.task, (todayTasks.get(r.task) ?? 0) + c);
    }
    const others = [...perDay.entries()].filter(([d]) => d !== today).map(([, v]) => v);
    costs = {
      total31: [...perDay.values()].reduce((s, v) => s + v, 0),
      today: perDay.get(today) ?? 0,
      usualDay: median(others),
      topTask: [...todayTasks.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null,
    };
  }

  const phone = crux?.find((c) => c.sub === "PHONE");
  const gsc = gscDays?.length
    ? (() => {
        const clicks = gscDays.reduce((s, d) => s + num(d.clicks), 0);
        const impressions = gscDays.reduce((s, d) => s + num(d.impressions), 0);
        const weighted = gscDays.reduce((s, d) => s + num(d.avg_position) * num(d.impressions), 0);
        return { clicks, impressions, position: impressions ? weighted / impressions : null };
      })()
    : null;
  const feeds = dash?.feeds?.filter((f) => f.active) ?? null;

  return {
    leads,
    missed,
    requests7,
    costs,
    ga4Leads7: ga4Leads ? ga4Leads.reduce((s, x) => s + num(x.vals["leads"]), 0) : null,
    channels: (channels ?? []).map((x) => [x.key || "(onbekend)", num(x.vals["sessions"])]),
    actions,
    lcpPhone: phone ? num(phone.data["lcp"]) : null,
    gsc,
    top10: positions?.length
      ? {
          hit: positions.filter((p) => num(p.data["pos"]) > 0 && num(p.data["pos"]) <= 10).length,
          total: positions.length,
        }
      : null,
    aiMentions: prompts?.length
      ? { hit: prompts.filter((p) => num(p.data["mentions"]) > 0).length, total: prompts.length }
      : null,
    uptime: uptime?.[0] ? num(uptime[0].data["ratio_1d"]) : null,
    online: dash ? num(dash.published) : null,
    total: dash ? num(dash.total) : null,
    feedsOk: feeds
      ? {
          active: feeds.length,
          ok: feeds.filter((f) => f.last_status === "success").length,
          last:
            feeds
              .map((f) => f.last_run_at)
              .filter((x): x is string => Boolean(x))
              .sort()
              .at(-1) ?? null,
        }
      : null,
    updatedAt: runs,
  };
}

/** A day costs "too much" when it is over $20 and at least five times a usual day. */
export function costSpike(c: Pulse["costs"]): boolean {
  return Boolean(c && c.today > 20 && c.today > 5 * Math.max(c.usualDay, 1));
}

export function usePulse(isAdmin: boolean) {
  return useQuery({
    queryKey: ["pms", "pulse", isAdmin],
    queryFn: () => loadPulse(isAdmin),
    staleTime: 5 * 60_000,
    refetchInterval: 15 * 60_000,
  });
}

/** Counts in the menu: only what needs attention. */
export function navBadges(p: Pulse | undefined): Record<string, { label: string; alert: boolean }> {
  const out: Record<string, { label: string; alert: boolean }> = {};
  if (!p) return out;
  if (p.missed) out["requests"] = { label: String(p.missed), alert: true };
  if (costSpike(p.costs)) out["costs"] = { label: "!", alert: true };
  if (p.actions?.items.length) out["seo"] = { label: String(p.actions.items.length), alert: false };
  return out;
}
