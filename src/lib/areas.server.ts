/**
 * Data for the region and town pages (src/components/areas/area-page.tsx): the towns of a
 * region from the homes in the database (src/lib/places.ts), live figures and homes per town,
 * the market figures per town (db/pms/089 area_market) and the texts: the approved editorial
 * blocks (db/pms/089 area_texts, PMS → Gemeenten) or else the written introductions
 * (src/data/areas/<region>.json). Kept 10 minutes in memory.
 */
import type { Listing, PropertyType } from "@/data/gold-estates";
import { contentLocale, type Locale } from "@/i18n";
import { introHtml, type AreaBlocks } from "./area-blocks";
import { approvedAreaTexts, pickBlocks, type ApprovedTexts } from "./area-texts.server";
import {
  AREA_TYPES,
  MIN_HOMES,
  MIN_TYPE_HOMES,
  REGIONS,
  townSlug,
  type AreaType,
  type Region,
} from "./areas";
import { finishCards, rpc, toListing, TYPE_CODES, type Row } from "./listings.server";
import { memo } from "./memo.server";
import { NOT_A_PLACE, nearbyPlaces, norm, type Place } from "./places";
import { placeIndex } from "./places.server";

type Text = { intro: string; metaDescription: string };
type AreaFile = Record<
  string,
  { region: Record<string, Text>; towns: Record<string, Record<string, Text>> }
>;

// The texts, per region, loaded only when a page of that region is asked.
const files = import.meta.glob<AreaFile>("../data/areas/*.json", { import: "default" });

async function texts(r: Region) {
  const load = files[`../data/areas/${r.key}.json`];
  if (!load) return null;
  try {
    return (await load())[r.key] ?? null;
  } catch {
    return null;
  }
}
const pick = (m: Record<string, Text> | undefined, code: Locale): Text | null =>
  m?.[contentLocale(code)] ?? m?.["en"] ?? null;

/** A town has an approved editorial text (in any language). */
const hasApproved = (a: ApprovedTexts, r: Region, slug: string) => a.has(`${r.key}/${slug}`);

/** The intro and description of an approved text, in the shape of a src/data/areas text. */
const blocksText = (b: AreaBlocks | null): Text | null =>
  b && b.intro.length
    ? { intro: introHtml(b), metaDescription: b.meta_description || b.intro[0]!.slice(0, 155) }
    : null;

/** Live market figures of a town (db/pms/089 area_market); null before 089 runs. */
export interface AreaMarket {
  homes: number;
  median_price: number | null;
  median_m2: number | null;
  n_m2: number;
  sea_view: number;
  beach_known: number;
  beach_1km: number;
  pool: number;
  new_build: number;
  resale: number;
  types: Array<{
    type: "apartment" | "penthouse" | "bungalow" | "townhouse" | "villa";
    homes: number;
    median_price: number;
    from_price: number;
    median_m2: number | null;
  }>;
}

/** Below this many homes the figures say too little: no market block. */
export const MARKET_MIN = 5;
/** A kind of home gets its own row from this many homes. */
export const MARKET_TYPE_MIN = 3;

async function market(r: Region, names: string[]): Promise<AreaMarket | null> {
  if (!names.length) return null;
  try {
    const m = await rpc<AreaMarket>("area_market", { _country: r.country, _towns: names });
    return m && Number(m.homes) >= MARKET_MIN ? m : null;
  } catch {
    return null;
  }
}

export interface AreaTown {
  name: string;
  slug: string;
  homes: number;
  /** Has a page of its own (enough homes and a written text). */
  page: boolean;
}

export interface AreaFigures {
  homes: number;
  fromPrice: number | null;
  types: Partial<Record<PropertyType, number>>;
}

async function figures(locale: string, scope: Record<string, unknown>): Promise<AreaFigures> {
  const base = { _locale: locale, _country: "es", _limit: 1, ...scope };
  const [all, cheap, ...types] = await Promise.all([
    rpc<Row[]>("search_properties", base),
    rpc<Row[]>("search_properties", { ...base, _sort: "price_asc" }),
    ...(Object.keys(TYPE_CODES) as PropertyType[]).map((t) =>
      rpc<Row[]>("search_properties", { ...base, _types: TYPE_CODES[t] }).then(
        (r) => [t, Number(r[0]?.total ?? 0)] as const,
      ),
    ),
  ]);
  return {
    homes: Number(all[0]?.total ?? 0),
    fromPrice: cheap[0]?.price ? Number(cheap[0].price) : null,
    types: Object.fromEntries(types.filter(([, n]) => n > 0)),
  };
}

async function homes(locale: string, scope: Record<string, unknown>, n = 12) {
  const rows = await rpc<Row[]>("search_properties", {
    _locale: locale,
    _country: "es",
    _limit: n,
    _sort: "match",
    ...scope,
  });
  const items: Listing[] = rows.map(toListing);
  await finishCards(items, locale);
  return items;
}

/** The homes of a whole region: a costa by its name, Dubai by its country. */
const regionScope = (r: Region): Record<string, unknown> =>
  r.country === "ae" ? { _country: "ae" } : { _region: r.db };
/** The homes of one place (all its spellings) in its country. */
const placeScope = (r: Region, names: string[]): Record<string, unknown> => ({
  _towns: names,
  _country: r.country,
});

/** The towns of a region with homes for sale, biggest first. */
async function regionTowns(r: Region) {
  const [index, t, approved] = await Promise.all([placeIndex(), texts(r), approvedAreaTexts()]);
  // Spain: the towns of the costa. Dubai: its communities (all homes have town "Dubai").
  const places = (index?.places ?? []).filter(
    (p) =>
      p.available > 0 &&
      !NOT_A_PLACE.has(norm(p.label)) &&
      (r.country === "ae" ? p.country === "ae" && !p.town : p.town && p.region === r.db),
  );
  places.sort((a, b) => b.available - a.available);
  // The name (and address) of a place's page: the spelling that has a written text, so an
  // address Google knows stays the same when spellings merge ("Villajoyosa" with "La
  // Villajoyosa / Vila Joiosa"); else the spelling with the most homes.
  const nameOf = (p: Place) => {
    if (t?.towns[townSlug(p.label)]) return p.label;
    return p.names.find((n) => t?.towns[townSlug(n)]) ?? p.label;
  };
  return {
    index,
    texts: t,
    approved,
    places,
    nameOf,
    towns: places.map((p): AreaTown => {
      const name = nameOf(p);
      const slug = townSlug(name);
      return {
        name,
        slug,
        homes: p.available,
        page:
          p.available >= MIN_HOMES && (Boolean(t?.towns[slug]) || hasApproved(approved, r, slug)),
      };
    }),
  };
}

export interface AreasOverview {
  regions: Array<{ key: string; homes: number; towns: number; fromPrice: number | null }>;
}

export function areasOverview(code: Locale): Promise<AreasOverview> {
  const locale = contentLocale(code);
  return memo(`areas:${locale}`, 10 * 60_000, async () => ({
    regions: await Promise.all(
      REGIONS.map(async (r) => {
        const [{ towns }, f] = await Promise.all([regionTowns(r), figures(locale, regionScope(r))]);
        return {
          key: r.key,
          homes: f.homes,
          towns: towns.filter((x) => x.page).length,
          fromPrice: f.fromPrice,
        };
      }),
    ),
  }));
}

export interface RegionPageData {
  key: string;
  text: Text | null;
  figures: AreaFigures;
  towns: AreaTown[];
  homes: Listing[];
}

export function regionPage(code: Locale, r: Region): Promise<RegionPageData> {
  const locale = contentLocale(code);
  return memo(`area:${r.key}:${locale}`, 10 * 60_000, async () => {
    const [{ texts: t, towns }, f, list] = await Promise.all([
      regionTowns(r),
      figures(locale, regionScope(r)),
      homes(locale, regionScope(r)),
    ]);
    return { key: r.key, text: pick(t?.region, code), figures: f, towns, homes: list };
  });
}

export interface TownPageData {
  /** Type pages of this town (enough homes of that type). */
  types: Array<{ type: AreaType; homes: number }>;
  key: string;
  name: string;
  slug: string;
  text: Text | null;
  /** The approved editorial blocks (PMS → Gemeenten), or null. */
  blocks: AreaBlocks | null;
  /** Live market figures, or null with too few homes. */
  market: AreaMarket | null;
  /** Centre of the town's homes (schema.org Place). */
  geo: { lat: number; lng: number } | null;
  figures: AreaFigures;
  homes: Listing[];
  nearby: AreaTown[];
}

export async function townPage(
  code: Locale,
  r: Region,
  slug: string,
): Promise<TownPageData | null> {
  const locale = contentLocale(code);
  return memo(`area:${r.key}:${slug}:${locale}`, 10 * 60_000, async () => {
    const { index, texts: t, approved, places, towns, nameOf } = await regionTowns(r);
    const place = places.find((p) => townSlug(nameOf(p)) === slug);
    // The approved editorial text first, else the written introduction.
    // In this language: the approved text, else the written one; only then English.
    const own = approved.get(`${r.key}/${slug}`)?.[locale] ?? null;
    const written = t?.towns[slug]?.[locale] ?? null;
    const blocks = own ?? (written ? null : pickBlocks(approved, r.key, slug, locale));
    const text = blocksText(blocks) ?? written ?? pick(t?.towns[slug], code);
    // Only towns with a written text get a page (a town without homes for a while keeps it).
    if (!text) return null;
    const names = place?.names ?? [];
    const scope = names.length ? placeScope(r, names) : regionScope(r);
    const [f, list, m] = await Promise.all([
      figures(locale, scope),
      homes(locale, scope),
      market(r, names),
    ]);
    const near: Place[] = place && index ? nearbyPlaces(index, place, 40) : [];
    const pages = new Map(towns.map((x) => [x.slug, x]));
    // Only towns with a page of their own: a town without one would be a link to a 404.
    const nearby = near
      .map((p) => pages.get(townSlug(nameOf(p))))
      .filter((x): x is AreaTown => Boolean(x?.page));
    return {
      key: r.key,
      name: place ? nameOf(place) : slug,
      slug,
      text,
      blocks,
      market: m,
      geo: place?.lat != null && place.lng != null ? { lat: place.lat, lng: place.lng } : null,
      figures: f,
      homes: list,
      nearby,
      types: AREA_TYPES.filter((ty) => (f.types[ty] ?? 0) >= MIN_TYPE_HOMES).map((ty) => ({
        type: ty,
        homes: f.types[ty]!,
      })),
    };
  });
}

const compact = (s: string) => s.replace(/-/g, "");

/**
 * Where an address of a town without a page should go (301): the town's page under its other
 * spelling (another name of the same place, or the same name without hyphens: "dubai-land" →
 * "dubailand"), or null for the region page above it.
 */
export async function townRedirect(r: Region, slug: string): Promise<string | null> {
  const [{ places, approved, nameOf }, t] = await Promise.all([regionTowns(r), texts(r)]);
  const withText = [
    ...Object.keys(t?.towns ?? {}),
    ...[...approved.keys()]
      .filter((k) => k.startsWith(`${r.key}/`))
      .map((k) => k.slice(r.key.length + 1)),
  ];
  const want = compact(slug.toLowerCase());
  const direct = withText.find((x) => x !== slug && compact(x) === want);
  if (direct) return direct;
  const place = places.find((p) =>
    [p.label, ...p.names].some((n) => n && compact(townSlug(n)) === want),
  );
  const own = place ? townSlug(nameOf(place)) : null;
  return own && own !== slug && withText.includes(own) ? own : null;
}

/** Every town with a page, per region (sitemap). */
export async function areaTownsForSitemap() {
  const out: Array<{ region: Region; name: string }> = [];
  for (const r of REGIONS) {
    const { towns } = await regionTowns(r);
    for (const x of towns) if (x.page) out.push({ region: r, name: x.name });
  }
  return out;
}

/** The town (or Dubai community) page of a home, for the links on its page, or null. */
export async function townPageFor(
  regionDb: string | null,
  town: string | null,
  area: string | null = null,
  dubai = false,
): Promise<{ name: string; slug: string; region: string } | null> {
  const r = dubai ? REGIONS.find((x) => x.key === "dubai") : REGIONS.find((x) => x.db === regionDb);
  const want = (dubai ? (area ?? regionDb) : town)?.trim();
  if (!r || !want) return null;
  const { places, towns, nameOf } = await regionTowns(r);
  const place = places.find((p) => p.label === want || p.names.includes(want));
  if (!place) return null;
  const slug = townSlug(nameOf(place));
  return towns.find((x) => x.slug === slug && x.page)
    ? { name: nameOf(place), slug, region: r.key }
    : null;
}

export interface TypePageData {
  key: string;
  name: string;
  slug: string;
  type: AreaType;
  homes: Listing[];
  total: number;
  minPrice: number | null;
  maxPrice: number | null;
  minBeds: number | null;
  maxBeds: number | null;
  sea: number;
  /** The other type pages of the town. */
  types: Array<{ type: AreaType; homes: number }>;
}

/** "Nieuwbouwvilla's in Calpe": the homes of one type in a town, with live figures. */
export async function townTypePage(
  code: Locale,
  r: Region,
  slug: string,
  type: AreaType,
): Promise<TypePageData | null> {
  const locale = contentLocale(code);
  const town = await townPage(code, r, slug);
  if (!town || !town.types.some((t) => t.type === type)) return null;
  return memo(`area:${r.key}:${slug}:${type}:${locale}`, 10 * 60_000, async () => {
    const { places, nameOf } = await regionTowns(r);
    const place = places.find((p) => townSlug(nameOf(p)) === slug);
    const scope = { ...placeScope(r, place?.names ?? [town.name]), _types: TYPE_CODES[type] };
    const rows = await rpc<Row[]>("search_properties", {
      _locale: locale,
      _country: "es",
      _limit: 100,
      _sort: "match",
      ...scope,
    });
    const items = rows.map(toListing);
    const shown = items.slice(0, 24);
    await finishCards(shown, locale);
    const prices = rows.map((x) => Number(x.price ?? 0)).filter((n) => n > 0);
    const beds = rows.map((x) => Number(x.bedrooms ?? 0)).filter((n) => n > 0);
    return {
      key: r.key,
      name: town.name,
      slug,
      type,
      homes: shown,
      total: Number(rows[0]?.total ?? 0),
      minPrice: prices.length ? Math.min(...prices) : null,
      maxPrice: prices.length ? Math.max(...prices) : null,
      minBeds: beds.length ? Math.min(...beds) : null,
      maxBeds: beds.length ? Math.max(...beds) : null,
      sea: rows.filter((x) => x.sea).length,
      types: town.types,
    };
  });
}

/** Every type page (sitemap): the towns with a page and enough homes of a type. */
export async function areaTypesForSitemap() {
  const towns = await areaTownsForSitemap();
  const out: Array<{ region: Region; name: string; type: AreaType }> = [];
  // A few towns at a time: three small questions per town.
  for (let i = 0; i < towns.length; i += 8) {
    const batch = await Promise.all(
      towns.slice(i, i + 8).map(async (t) => {
        const page = await townPage("en", t.region, townSlug(t.name));
        return (page?.types ?? []).map((x) => ({ region: t.region, name: t.name, type: x.type }));
      }),
    );
    out.push(...batch.flat());
  }
  return out;
}

/**
 * Every town and community with homes for sale, biggest first, for the nightly writer of the
 * editorial texts (scripts/pms-import/area-texts.mjs, import action area_todo): its names,
 * centre, whether it has a page now and its current introduction (Flemish).
 */
export async function townsForTexts() {
  const out: Array<{
    region: string;
    regionName: string;
    country: "es" | "ae";
    name: string;
    slug: string;
    names: string[];
    homes: number;
    lat: number | null;
    lng: number | null;
    page: boolean;
    currentIntro: string | null;
    nearby: string[];
  }> = [];
  for (const r of REGIONS) {
    const { index, texts: t, places, towns, nameOf } = await regionTowns(r);
    const pages = new Map(towns.map((x) => [x.slug, x]));
    for (const p of places) {
      if (p.available < MIN_HOMES) continue;
      const name = nameOf(p);
      const slug = townSlug(name);
      const cur = t?.towns[slug];
      const intro = (cur?.["nl-be"] ?? cur?.["en"])?.intro ?? null;
      out.push({
        region: r.key,
        regionName: r.name["nl-be"],
        country: r.country,
        name,
        slug,
        names: p.names,
        homes: p.available,
        lat: p.lat,
        lng: p.lng,
        page: Boolean(pages.get(slug)?.page),
        currentIntro: intro
          ? intro
              .replace(/<[^>]+>/g, " ")
              .replace(/\s+/g, " ")
              .trim()
          : null,
        nearby: index ? nearbyPlaces(index, p, 6).map((x) => x.label) : [],
      });
    }
  }
  return out.sort((a, b) => b.homes - a.homes);
}

/** The market figures of a town, for the nightly writer (same as on the page). */
export async function marketFor(regionKey: string, names: string[]) {
  const r = REGIONS.find((x) => x.key === regionKey);
  return r ? market(r, names) : null;
}
