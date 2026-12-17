/**
 * Live counts for the campaign questionnaires (src/data/questionnaires.ts): how many published
 * homes for sale match the answers so far, and a few of them after the contact step. Uses the
 * same search as the listings (search_properties, db/pms/057), so the number is the site's own.
 */
import type { Listing } from "@/data/gold-estates";
import {
  Q_TYPES,
  Q_WISHES,
  questionnaireBySlug,
  type Questionnaire,
  type QuestionnaireFilter,
} from "@/data/questionnaires";
import { REGIONS } from "./areas";
import { finishCards, rpc, toListing, type Row } from "./listings.server";
import { memo } from "./memo.server";
import { norm } from "./places";
import { placeIndex } from "./places.server";

/** Every database spelling of the towns of one group ("Villajoyosa" and "La Villajoyosa / …"). */
async function townNames(q: Questionnaire, ids: string[]): Promise<string[]> {
  const region = REGIONS.find((r) => r.key === q.regionKey);
  const wanted = new Set(
    q.towns.filter((t) => ids.includes(t.id)).flatMap((t) => t.names.map(norm)),
  );
  const out = new Set<string>(q.towns.filter((t) => ids.includes(t.id)).flatMap((t) => t.names));
  const index = await placeIndex();
  for (const p of index?.places ?? []) {
    if (region && p.region && p.region !== region.db) continue;
    const keys = [p.label, ...p.names].map(norm);
    if (keys.some((k) => wanted.has(k))) for (const n of p.names) out.add(n);
  }
  return [...out];
}

type Relax = "wishes" | "beds" | "types" | "towns";
const RELAX: Relax[] = ["wishes", "beds", "types", "towns"];

async function args(q: Questionnaire, f: QuestionnaireFilter): Promise<Record<string, unknown>> {
  const region = REGIONS.find((r) => r.key === q.regionKey)!;
  const budget = q.budgets.find((b) => b.id === f.budget);
  const filters = new Set((f.wishes ?? []).map((w) => Q_WISHES[w]?.filter).filter(Boolean));
  return {
    _locale: "nl-be",
    _country: region.country,
    ...(region.country === "es" ? { _region: region.db } : {}),
    _condition: "new_build",
    _types: f.types?.length ? f.types.flatMap((t) => [...Q_TYPES[t].codes]) : null,
    _towns: f.towns?.length ? await townNames(q, f.towns) : null,
    _min_beds: f.beds ?? null,
    _min_price: budget?.min ?? null,
    _max_price: budget?.max ?? null,
    _sea: filters.has("sea"),
    _golf: filters.has("golf"),
    _pool: filters.has("pool"),
  };
}

const total = (rows: Row[]) => Number(rows[0]?.total ?? 0);

export interface QuestionnaireCount {
  total: number;
  /** Answers left out because nothing matched them all (closest homes instead). */
  relaxed: Relax[];
}

/** Homes that match the answers; with none, the answers are dropped one by one, wishes first. */
export async function questionnaireCount(f: QuestionnaireFilter): Promise<QuestionnaireCount> {
  const q = questionnaireBySlug(f.slug);
  if (!q) return { total: 0, relaxed: [] };
  let cur = f;
  const relaxed: Relax[] = [];
  for (let i = 0; i <= RELAX.length; i++) {
    const n = total(await rpc<Row[]>("search_properties", { ...(await args(q, cur)), _limit: 1 }));
    if (n > 0 || i === RELAX.length) return { total: n, relaxed };
    const key = RELAX[i]!;
    if (cur[key] === undefined || (Array.isArray(cur[key]) && !(cur[key] as unknown[]).length))
      continue;
    cur = { ...cur, [key]: undefined };
    relaxed.push(key);
  }
  return { total: 0, relaxed };
}

/** The questionnaire with the homes per town group and per budget, for the first screen. */
export function questionnaireStart(slug: string) {
  const q = questionnaireBySlug(slug);
  if (!q) return Promise.resolve(null);
  return memo(`questionnaire:${slug}`, 10 * 60_000, async () => {
    const base = { slug };
    const [all, towns, budgets, projects] = await Promise.all([
      questionnaireCount(base),
      Promise.all(
        q.towns.map(
          async (t) =>
            [t.id, (await questionnaireCount({ ...base, towns: [t.id] })).total] as const,
        ),
      ),
      Promise.all(
        q.budgets.map(
          async (b) => [b.id, (await questionnaireCount({ ...base, budget: b.id })).total] as const,
        ),
      ),
      ownProjects(),
    ]);
    return {
      total: all.total,
      projects,
      towns: Object.fromEntries(towns),
      budgets: Object.fromEntries(budgets),
      at: new Date().toISOString(),
    };
  });
}

export interface OwnProject {
  name: string;
  units: number;
  left: number;
}

/**
 * Our own projects with their number of units and units left, from the website's projects
 * (the phases of one project, such as ICONIC Tenerife, counted together).
 */
async function ownProjects(): Promise<OwnProject[]> {
  const { siteProjects } = await import("./projects.server");
  const list = await siteProjects("nl-be").catch(() => []);
  const groups = new Map<string, OwnProject>();
  for (const p of list) {
    const name = p.name
      .replace(/\s+-\s+.*$/, "")
      .replace(/\s+(fase|phase)\s+\w+$/i, "")
      .replace(/\s+[IVX]+$/, "")
      .toLowerCase()
      .replace(/(^|\s)\S/g, (c) => c.toUpperCase())
      .replace(/^Iconic\b/, "ICONIC");
    const g = groups.get(name) ?? { name, units: 0, left: 0 };
    g.units += p.total ?? 0;
    g.left += p.available ?? 0;
    groups.set(name, g);
  }
  return [...groups.values()].filter((g) => g.units > 0);
}

/** A few matching homes, shown after the contact step. */
export async function questionnaireHomes(f: QuestionnaireFilter, n = 3): Promise<Listing[]> {
  const q = questionnaireBySlug(f.slug);
  if (!q) return [];
  const { relaxed } = await questionnaireCount(f);
  const cur = { ...f };
  for (const key of relaxed) cur[key] = undefined;
  const rows = await rpc<Row[]>("search_properties", {
    ...(await args(q, cur)),
    _sort: "match",
    _limit: n,
  });
  const items = rows.map(toListing);
  await finishCards(items, "nl-be");
  return items;
}

export interface CampaignPreview {
  total: number;
  /** Four homes for the video: budget, middle, upper and top of the range. */
  video: Listing[];
  /** As many homes as fit a carousel (max 10), cheap to expensive, one per town where possible. */
  carousel: Listing[];
  /** The region's towns with homes, for the map in the video. */
  places: CampaignPlace[];
  /** Ten sets of four homes: the ten videos per social style (one ad set each). */
  variants: CampaignVariant[];
}

export interface CampaignVariant {
  key: string;
  label: string;
  homes: Listing[];
}

export interface CampaignPlace {
  name: string;
  lat: number;
  lng: number;
  homes: number;
}

/** Not a home to show in an ad (shops, offices, plots). */
const NOT_A_HOME = /handelsruimte|lokaal|kantoor|perceel|bouwgrond|garage|parking/i;

/** Homes for the ad mock-ups in PMS → Meta-advertenties → Campagne-preview. */
export function campaignPreview(slug: string): Promise<CampaignPreview | null> {
  const q = questionnaireBySlug(slug);
  if (!q) return Promise.resolve(null);
  return memo(`campaign-preview:${slug}`, 10 * 60_000, async () => {
    const base = await args(q, { slug });
    const [asc, desc, count] = await Promise.all([
      rpc<Row[]>("search_properties", { ...base, _sort: "price_asc", _limit: 100 }),
      rpc<Row[]>("search_properties", { ...base, _sort: "price_desc", _limit: 100 }),
      questionnaireCount({ slug }),
    ]);
    const seen = new Set<string>();
    const rows = [...asc, ...desc.reverse()].filter((r) => {
      if (seen.has(r.reference) || !(r.image_url || r.image_path) || !r.price) return false;
      seen.add(r.reference);
      return true;
    });
    const all = rows.map(toListing);
    await finishCards(all, "nl-be");
    const items = all.filter((h) => !NOT_A_HOME.test(h.title));
    const at = (p: number) => items[Math.min(items.length - 1, Math.floor(p * items.length))]!;
    const video = items.length ? [at(0.08), at(0.42), at(0.7), at(0.9)] : [];
    // Carousel: spread over the price range, one home per town first.
    const towns = new Set<string>();
    const carousel: Listing[] = [];
    for (let i = 0; i < 10 && items.length; i++) {
      const start = Math.floor((i / 10) * items.length);
      const pick =
        items.slice(start).find((h) => !towns.has(h.town) && !carousel.includes(h)) ?? at(i / 10);
      towns.add(pick.town);
      if (!carousel.includes(pick)) carousel.push(pick);
    }
    const region = REGIONS.find((r) => r.key === q.regionKey);
    const index = await placeIndex();
    const places = (index?.places ?? [])
      .filter((p) => p.town && p.lat != null && p.lng != null && p.region === region?.db)
      .filter((p) => p.available > 0)
      .map((p) => ({ name: p.label, lat: p.lat!, lng: p.lng!, homes: p.available }));
    // Video variants: four homes each, low to high, preferring homes not shown in an earlier one.
    const used = new Set(video.map((h) => h.id));
    const spread = (pool: Listing[]): Listing[] => {
      if (pool.length < 4) return [];
      const fresh = pool.filter((h) => !used.has(h.id));
      const src = fresh.length >= 4 ? fresh : pool;
      const pick = [0.1, 0.4, 0.7, 0.92].map(
        (p) => src[Math.min(src.length - 1, Math.floor(p * src.length))]!,
      );
      const out = [...new Set(pick)];
      for (const h of src) if (out.length < 4 && !out.includes(h)) out.push(h);
      out.sort((a, b) => a.price - b.price);
      out.forEach((h) => used.add(h.id));
      return out;
    };
    const big = [...places].sort((a, b) => b.homes - a.homes).slice(0, 4);
    const inTown = (name: string) =>
      items.filter((h) =>
        h.town.split(" / ")[0]!.replace(/^La /, "").includes(name.replace(/^La /, "")),
      );
    const topTowns = big
      .map((p) => {
        const list = inTown(p.name).filter((h) => !used.has(h.id));
        return list[Math.floor(list.length / 2)];
      })
      .filter((h): h is Listing => !!h)
      .sort((a, b) => a.price - b.price);
    topTowns.forEach((h) => used.add(h.id));
    const byPrice = (lo: number, hi: number) =>
      items.filter((h) => h.price >= lo && (!hi || h.price < hi));
    const nextTowns = [...places]
      .sort((a, b) => b.homes - a.homes)
      .slice(4, 12)
      .map((p) => inTown(p.name).filter((h) => !used.has(h.id)))
      .map((list) => list[Math.floor(list.length / 2)])
      .filter((h): h is Listing => !!h)
      .slice(0, 4)
      .sort((a, b) => a.price - b.price);
    nextTowns.forEach((h) => used.add(h.id));
    // Ten videos per ad set (Bruno, 17 dec): candidates in order, the first ten with four homes win.
    const candidates: CampaignVariant[] = [
      { key: "mix", label: "Instap tot top", homes: video },
      { key: "zee", label: "Zeezicht", homes: spread(items.filter((h) => h.tags.includes("sea"))) },
      { key: "villa", label: "Villa's", homes: spread(items.filter((h) => h.type === "villa")) },
      {
        key: "appartement",
        label: "Appartementen",
        homes: spread(items.filter((h) => h.type === "apartment" || h.type === "penthouse")),
      },
      { key: "gemeenten", label: "Grootste gemeenten", homes: topTowns },
      { key: "instap", label: "Onder € 350.000", homes: spread(byPrice(0, 350_000)) },
      { key: "luxe", label: "Vanaf € 1 miljoen", homes: spread(byPrice(1_000_000, 0)) },
      {
        key: "zwembad",
        label: "Met zwembad",
        homes: spread(items.filter((h) => h.tags.includes("pool"))),
      },
      { key: "gezin", label: "3+ slaapkamers", homes: spread(items.filter((h) => h.beds >= 3)) },
      {
        key: "golf",
        label: "Bij de golf",
        homes: spread(items.filter((h) => h.tags.includes("golf"))),
      },
      {
        key: "penthouse",
        label: "Penthouses",
        homes: spread(items.filter((h) => h.type === "penthouse")),
      },
      { key: "dorpen", label: "Rustigere gemeenten", homes: nextTowns },
      {
        key: "midden",
        label: "€ 350.000 tot € 1 miljoen",
        homes: spread(byPrice(350_000, 1_000_000)),
      },
      { key: "extra", label: "Nog meer keuze", homes: spread(items) },
    ];
    const variants = candidates.filter((v) => v.homes.length === 4).slice(0, 10);
    return { total: count.total, video, carousel, places, variants };
  });
}
