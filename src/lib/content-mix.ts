/**
 * Content mix and rhythm (owner's decision, 7 Dec 2026): everything that is made or posted
 * automatically (new articles, refreshes, guides, social posts) follows a fixed share of Spain
 * vs Dubai, counted over a rolling window of 4 weeks that includes what is already online or
 * planned. New articles go out on Monday, Wednesday and Friday at 09:00 Brussels, never two on
 * one day, and the plan is kept filled 3 weeks ahead.
 *
 * Pure functions without imports: used by the server (PMS) and by the scripts in
 * scripts/pms-import (Node runs this file directly; only erasable TypeScript here).
 */

export type Market = "es" | "ae";

export interface MixItem {
  /** ISO time it went or goes online (or is posted). */
  at: string;
  market: Market;
}

/** Share of Spain in percent when nothing is set in the PMS (pms_settings "content_mix"). */
export const DEFAULT_SPAIN_PCT = 60;
/** The rolling window over which the share is counted. */
export const WINDOW_DAYS = 28;
/** New articles: Monday, Wednesday, Friday (0 = Sunday). */
export const BLOG_WEEKDAYS = [1, 3, 5];
export const BLOG_TIME = "09:00";
/** The plan is kept filled this many days ahead. */
export const AHEAD_DAYS = 21;

const DAY = 864e5;

/** The Spain share from the stored setting: a whole percentage 0–100, else the default. */
export function spainPct(setting: unknown): number {
  const raw =
    setting && typeof setting === "object" ? (setting as { es?: unknown }).es : (setting ?? null);
  const n = Number(raw);
  if (raw === null || raw === "" || !Number.isFinite(n)) return DEFAULT_SPAIN_PCT;
  return Math.max(0, Math.min(100, Math.round(n)));
}

/** Spain and Dubai items with `at` in (end − days, end]. */
export function windowCounts(
  items: MixItem[],
  endIso: string,
  days = WINDOW_DAYS,
): { es: number; ae: number } {
  const end = Date.parse(endIso);
  const start = end - days * DAY;
  const out = { es: 0, ae: 0 };
  for (const it of items) {
    const t = Date.parse(it.at);
    if (t > start && t <= end) out[it.market] += 1;
  }
  return out;
}

/** Share of Spain (0–100) in a count; null when there is nothing. */
export function shareOf(c: { es: number; ae: number }): number | null {
  const n = c.es + c.ae;
  return n ? Math.round((100 * c.es) / n) : null;
}

/**
 * The market for one new item at `atIso`: the one that brings the 4-week share closest to the
 * setting, counting what is online or planned in the window before it. A tie goes to the
 * market with the larger target share. `days` narrows the window (social posts: 7, so every
 * week itself keeps the share; owner's decision 21 Dec 2026).
 */
export function pickMarket(
  items: MixItem[],
  atIso: string,
  esPct: number,
  days = WINDOW_DAYS,
): Market {
  const c = windowCounts(items, atIso, days);
  const n = c.es + c.ae + 1;
  const target = esPct / 100;
  const ifEs = Math.abs((c.es + 1) / n - target);
  const ifAe = Math.abs(c.es / n - target);
  if (ifEs < ifAe) return "es";
  if (ifAe < ifEs) return "ae";
  return esPct >= 50 ? "es" : "ae";
}

/** Markets for a row of new items, one after the other (each counts for the next). */
export function planMarkets(existing: MixItem[], times: string[], esPct: number): Market[] {
  const all = existing.slice();
  return times.map((at) => {
    const m = pickMarket(all, at, esPct);
    all.push({ at, market: m });
    return m;
  });
}

// ── Brussels days ───────────────────────────────────────────────────────────────────────

/** The Brussels calendar day (YYYY-MM-DD) of an ISO time. */
export function brusselsDay(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Brussels" }).format(new Date(iso));
}

/** ISO time of a Brussels clock time on a Brussels day (summer and winter time). */
export function brusselsTime(ymd: string, hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  const noon = new Date(`${ymd}T12:00:00Z`);
  const local = new Date(noon.toLocaleString("en-US", { timeZone: "Europe/Brussels" }));
  const utc = new Date(noon.toLocaleString("en-US", { timeZone: "UTC" }));
  const offset = Math.round((local.getTime() - utc.getTime()) / 60000);
  return new Date(Date.parse(`${ymd}T00:00:00Z`) + ((h ?? 0) * 60 + (m ?? 0) - offset) * 60000)
    .toISOString()
    .replace(".000Z", "Z");
}

function addDays(ymd: string, n: number): string {
  return new Date(Date.parse(`${ymd}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
}

const weekdayOf = (ymd: string) => new Date(`${ymd}T12:00:00Z`).getUTCDay();

/**
 * Publication times for new articles from the day after `nowIso` up to `aheadDays` ahead: the
 * blog weekdays at 09:00 Brussels, skipping days that already have an article (`takenDays`,
 * Brussels days). Never more than one per day.
 */
export function blogSlots(
  nowIso: string,
  takenDays: Iterable<string>,
  aheadDays = AHEAD_DAYS,
  weekdays = BLOG_WEEKDAYS,
): string[] {
  const taken = new Set(takenDays);
  const first = addDays(brusselsDay(nowIso), 1);
  const out: string[] = [];
  for (let i = 0; i < aheadDays; i++) {
    const d = addDays(first, i);
    if (weekdays.includes(weekdayOf(d)) && !taken.has(d)) out.push(brusselsTime(d, BLOG_TIME));
  }
  return out;
}

/**
 * A hand-made series: `count` publication times, one per free day from `startDay` on (09:00
 * Brussels), skipping days that already have an article. Replaces the old rounding that could
 * put two articles on one day.
 */
export function seriesSlots(
  startDay: string,
  count: number,
  takenDays: Iterable<string>,
): string[] {
  const taken = new Set(takenDays);
  const out: string[] = [];
  for (let d = startDay; out.length < count; d = addDays(d, 1)) {
    if (!taken.has(d)) {
      out.push(brusselsTime(d, BLOG_TIME));
      taken.add(d);
    }
  }
  return out;
}

/** Days (Brussels) that hold more than one item: should always be empty for new articles. */
export function doubleDays(times: string[]): string[] {
  const seen = new Map<string, number>();
  for (const t of times) seen.set(brusselsDay(t), (seen.get(brusselsDay(t)) ?? 0) + 1);
  return [...seen].filter(([, n]) => n > 1).map(([d]) => d);
}

/** Week (Monday, Brussels) of an ISO time. */
export function weekOf(iso: string): string {
  const d = brusselsDay(iso);
  return addDays(d, -((weekdayOf(d) + 6) % 7));
}
