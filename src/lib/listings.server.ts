/**
 * Server-only: reads homes for the website from the database (db/pms/013_website_search.sql)
 * and maps them to the card shape the design uses (src/data/gold-estates.ts → Listing).
 */
import { mainPhoto, mainPhotosFor } from "./photo-main.server";
import { readNearby, type NearbyPlace } from "@/components/pms/nearby";
import { memo } from "./memo.server";
import { findPlace, nearbyPlaces } from "./places";
import { placeIndex } from "./places.server";
import { videoShape } from "./video-shape.server";
import { parseQuery } from "./property-search";
import type { Listing, Offer, PropertyTag, PropertyType } from "@/data/gold-estates";
import type { Locale, UrlSlugs } from "@/i18n";

export interface ListingQuery {
  locale: string;
  /** "es" | "ae"; empty = both. */
  country?: "es" | "ae" | undefined;
  region?: string | undefined;
  type?: PropertyType | undefined;
  beds?: number | undefined;
  max?: number | undefined;
  sea?: boolean | undefined;
  golf?: boolean | undefined;
  pool?: boolean | undefined;
  status?: "new" | "resale" | undefined;
  featuredOnly?: boolean | undefined;
  /** The words of the search: a town or zone in them is searched in that place (db/pms/057). */
  text?: string | undefined;
  sort: "match" | "asc" | "desc";
  page: number;
  pageSize: number;
}

export interface ListingPage {
  /** false when the database could not be read (the site then shows the sample listings). */
  ok: boolean;
  items: Listing[];
  total: number;
  /** The place the search named: in that town, in the nearest towns, or in its region. */
  place?: PlaceResult;
  /** Filters left out because the full search found nothing (closest homes instead). */
  relaxed?: RelaxKey[];
}

export type RelaxKey = "type" | "beds" | "status" | "sea" | "golf" | "pool" | "max" | "region";
/** Dropped one by one, most specific first, until homes are found. */
const RELAX_ORDER: RelaxKey[] = ["type", "beds", "status", "sea", "golf", "pool", "max", "region"];

export interface PlaceResult {
  name: string;
  mode: "town" | "near" | "region";
  near?: string[];
}

/** Feed type codes per type in the design's search. */
export const TYPE_CODES: Record<PropertyType, string[]> = {
  apartment: ["apartment", "bungalow"],
  penthouse: ["penthouse", "atico"],
  villa: ["villa", "casas", "country-house"],
};

function typeOf(code: string | null): PropertyType {
  if (!code) return "apartment";
  for (const [type, codes] of Object.entries(TYPE_CODES))
    if (codes.includes(code)) return type as PropertyType;
  return "villa";
}

export interface Row {
  id: number;
  reference: string;
  country_code?: string | null;
  region: string | null;
  town: string | null;
  area: string | null;
  type_code: string | null;
  condition: string | null;
  title: string | null;
  built_m2: number | null;
  bedrooms: number | null;
  bathrooms: number | null;
  price: number | null;
  featured: boolean;
  sold: boolean;
  reserved: boolean;
  sea: boolean;
  golf: boolean;
  pool: boolean;
  image_url: string | null;
  image_path: string | null;
  total: number;
}

/**
 * The website reads with the public (publishable) key, so row level security applies:
 * visitors can only ever get published homes, whatever is asked.
 */
function dbConfig() {
  const url =
    process.env["SUPABASE_URL"] ??
    (import.meta.env["VITE_SUPABASE_URL"] as string | undefined) ??
    "";
  const key =
    process.env["SUPABASE_PUBLISHABLE_KEY"] ??
    (import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] as string | undefined) ??
    "";
  return { url, key };
}

/**
 * Answers of public database reads, kept in this server's memory: the same question within
 * 2 minutes is not asked again, simultaneous visitors share one query, and when the database
 * does not answer (or fails) the last answer of up to 24 hours is used, so pages keep working.
 * (The host does not allow Cloudflare's page cache, so this is the layer that protects the
 * database.) Partner previews (with a token) are never cached.
 */
const RPC_FRESH_MS = 120_000;
const RPC_KEEP_MS = 24 * 60 * 60_000;
const RPC_MAX = 600;
const rpcCache = new Map<string, { value: unknown; at: number }>();
const rpcFlight = new Map<string, Promise<unknown>>();

async function rpcFetch<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { url, key } = dbConfig();
  if (!url || !key) throw new Error("Database URL or key missing");
  const res = await fetch(`${url}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(args),
    // Never wait minutes on a stuck database.
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`${fn} failed (${res.status}): ${(await res.text()).slice(0, 200)}`);
  return (await res.json()) as T;
}

export async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  if (args["_token"]) return rpcFetch<T>(fn, args);
  const k = `${fn}:${JSON.stringify(args)}`;
  const hit = rpcCache.get(k);
  const now = Date.now();
  if (hit && now - hit.at < RPC_FRESH_MS) return hit.value as T;
  let flight = rpcFlight.get(k) as Promise<T> | undefined;
  if (!flight) {
    flight = rpcFetch<T>(fn, args).finally(() => rpcFlight.delete(k));
    rpcFlight.set(k, flight);
  }
  try {
    const { awaitShared } = await import("./shared-promise.server");
    const value = await awaitShared(flight, () => rpcFetch<T>(fn, args));
    rpcCache.delete(k);
    rpcCache.set(k, { value, at: Date.now() });
    while (rpcCache.size > RPC_MAX) rpcCache.delete(rpcCache.keys().next().value as string);
    return value;
  } catch (err) {
    if (hit && now - hit.at < RPC_KEEP_MS) {
      console.warn(`${fn}: database did not answer, last answer used`);
      return hit.value as T;
    }
    throw err;
  }
}

export function toListing(r: Row): Listing {
  const base = dbConfig().url;
  const tags: PropertyTag[] = [];
  if (r.sea) tags.push("sea", "beach");
  if (r.golf) tags.push("golf");
  if (r.pool) tags.push("pool");
  return {
    id: r.reference,
    pid: r.id,
    c: r.country_code === "ae" ? "ae" : "es",
    region: r.region ?? (r.country_code === "ae" ? "Dubai" : "Spain"),
    town: r.town ?? "",
    type: typeOf(r.type_code),
    status: r.condition === "new_build" ? "new" : "resale",
    title: r.title ?? [r.type_code, r.town].filter(Boolean).join(" · "),
    m2: Math.round(Number(r.built_m2 ?? 0)),
    beds: r.bedrooms ?? 0,
    // Alnair (Dubai) uses 0 for studios; in the Spanish feeds 0 usually means "not given".
    studio: r.bedrooms === 0 && r.country_code === "ae",
    baths: r.bathrooms ?? 0,
    price: Number(r.price ?? 0),
    tags,
    img: r.image_path
      ? `${base}/storage/v1/object/public/property-images/${r.image_path}`
      : (r.image_url ?? ""),
    featured: r.featured,
    reserved: r.reserved,
  };
}

/** Dubai selling points (db/pms/037) for the homes on this page; nothing before 037. */
async function offersFor(ids: number[]): Promise<Map<number, Offer>> {
  if (!ids.length) return new Map();
  try {
    const rows = await rpc<Array<{ id: number; highlights: Offer }>>("property_highlights", {
      _ids: ids,
    });
    return new Map(rows.map((r) => [r.id, r.highlights]));
  } catch {
    return new Map();
  }
}

async function attachOffers(items: Listing[]) {
  const ids = items.filter((l) => l.c === "ae" && l.pid).map((l) => l.pid!);
  const offers = await offersFor(ids);
  for (const l of items) {
    const o = l.pid ? offers.get(l.pid) : undefined;
    if (o) l.offer = o;
  }
}

/** The fixed keywords of each home's address in this language (db/pms/089). */
async function attachUrlWords(items: Listing[], locale: string) {
  if (!items.some((l) => l.pid)) return;
  const { propertyUrlMap } = await import("./property-urls.server");
  const map = await propertyUrlMap(locale as Locale).catch(() => ({}) as Record<string, string>);
  for (const l of items) {
    const words = l.pid ? map[l.id.toUpperCase()] : undefined;
    if (words) l.slug = words;
  }
}

/**
 * Ready-made main photos (db/pms/053), Dubai selling points and the address keywords, asked at
 * the same time.
 */
export async function finishCards(items: Listing[], locale: string) {
  const [ready] = await Promise.all([
    mainPhotosFor(items.map((l) => l.img)),
    attachOffers(items),
    attachUrlWords(items, locale),
  ]);
  for (const l of items) l.img = mainPhoto(ready, l.img);
}

/**
 * A search; when it finds nothing, the closest homes: the most specific filters are left out
 * one by one ("Penthouse in Dubai": no penthouses there now, so the Dubai apartments), and the
 * page says which ones. Never an empty page when there are homes in the chosen country.
 */
export async function searchListings(q: ListingQuery): Promise<ListingPage> {
  const first = await searchOnce(q);
  if (!first.ok || first.total > 0 || q.page !== 1) return first;
  let cur: ListingQuery = q;
  const relaxed: RelaxKey[] = [];
  for (const key of RELAX_ORDER) {
    const v = cur[key];
    if (v === undefined || v === null || v === false) continue;
    cur = { ...cur, [key]: undefined };
    relaxed.push(key);
    const next = await searchOnce(cur);
    if (!next.ok) return first;
    if (next.total > 0) return { ...next, relaxed };
  }
  return first;
}

async function searchOnce(q: ListingQuery): Promise<ListingPage> {
  try {
    const args: Record<string, unknown> = {
      _locale: q.locale,
      _region: q.region ?? null,
      _types: q.type ? TYPE_CODES[q.type] : null,
      _min_beds: q.beds ?? null,
      _max_price: q.max ?? null,
      _condition: q.status ? (q.status === "new" ? "new_build" : "resale") : null,
      _sea: q.sea ?? false,
      _golf: q.golf ?? false,
      _pool: q.pool ?? false,
      _featured_only: q.featuredOnly ?? false,
      _sort: q.sort === "asc" ? "price_asc" : q.sort === "desc" ? "price_desc" : "match",
      _limit: q.pageSize,
      _offset: (q.page - 1) * q.pageSize,
    };
    let data: Row[];
    const inPlace = q.text ? await searchInPlace(q, args) : null;
    if (inPlace) {
      const rows = inPlace.rows;
      const items = rows.map(toListing);
      await finishCards(items, q.locale);
      return { ok: true, items, total: Number(rows[0]?.total ?? 0), place: inPlace.place };
    }
    if (q.country) {
      try {
        data = await rpc<Row[]>("search_properties", { ...args, _country: q.country });
      } catch {
        // Before db/pms/021_dubai.sql the function has no country yet: all homes are Spanish.
        data = q.country === "es" ? await rpc<Row[]>("search_properties", args) : [];
      }
    } else {
      data = await rpc<Row[]>("search_properties", args);
    }
    const rows = data ?? [];
    const items = rows.map(toListing);
    await finishCards(items, q.locale);
    return { ok: true, items, total: Number(rows[0]?.total ?? 0) };
  } catch (err) {
    console.error("searchListings failed:", err);
    return { ok: false, items: [], total: 0 };
  }
}

/**
 * A search that names a town or zone ("Villajoyosa", "Callao Salvaje", "Marbella"): homes in
 * that place; with none for sale there, in the nearest towns; then in its region. Never every
 * home. null when no place is named, or before db/pms/057 (the search works as before).
 */
async function searchInPlace(
  q: ListingQuery,
  args: Record<string, unknown>,
): Promise<{ rows: Row[]; place: PlaceResult } | null> {
  try {
    const index = await placeIndex();
    const m = index && findPlace(index, q.text!, q.country);
    if (!index || !m) return null;
    const base: Record<string, unknown> = { ...args, _region: null, _country: m.place.country };
    // "Villa" inside "Villajoyosa" is no house type: only words outside the place name count.
    if (q.type && !parseQuery(m.rest, "both").type) base["_types"] = null;
    const run = (extra: Record<string, unknown>) =>
      rpc<Row[]>("search_properties", { ...base, ...extra }).then((r) => r ?? []);

    const name = m.place.label;
    let rows = await run({ _towns: m.place.names });
    if (rows.length) return { rows, place: { name, mode: "town" } };
    // A page past the end of the town's homes stays in the town.
    if (q.page > 1) {
      const first = await run({ _towns: m.place.names, _limit: 1, _offset: 0 });
      if (first.length) return { rows: [], place: { name, mode: "town" } };
    }
    const near = nearbyPlaces(index, m.place);
    if (near.length) {
      rows = await run({ _towns: near.flatMap((p) => p.names) });
      if (rows.length)
        return { rows, place: { name, mode: "near", near: near.map((p) => p.label) } };
    }
    if (m.place.region) {
      rows = await run({ _region: m.place.region });
      if (rows.length) return { rows, place: { name, mode: "region", near: [m.place.region] } };
    }
    return { rows: [], place: { name, mode: "town" } };
  } catch (err) {
    console.error("searchInPlace failed:", err);
    return null;
  }
}

export interface RegionCounts {
  es: Record<string, number>;
  ae: Record<string, number>;
}

/** Homes per region, per country (before db/pms/021 every region counts as Spain). */
/** Homes per region (memory cache: 5 minutes, refreshed in the background). */
export function regionCounts(): Promise<RegionCounts> {
  return memo("regionCounts", 5 * 60_000, loadRegionCounts);
}

async function loadRegionCounts(): Promise<RegionCounts> {
  const out: RegionCounts = { es: {}, ae: {} };
  try {
    const data =
      await rpc<Array<{ region: string; homes: number; country_code?: string }>>("region_counts");
    for (const r of data ?? [])
      out[r.country_code === "ae" ? "ae" : "es"][r.region] = Number(r.homes);
  } catch (err) {
    console.error("regionCounts failed:", err);
  }
  return out;
}

export interface PropertyDetail {
  /** Fixed keywords of the address in every language (db/pms/089); never the title. */
  urlSlugs?: UrlSlugs;
  /** No longer in the feed (sold or withdrawn): the page stays, with a message (db/pms/040). */
  gone?: boolean;
  /** Since when the home is sold / off the market (db/pms/055); after 6 months: noindex. */
  offMarketSince?: string | null;
  /** Dubai selling points (payment plan, DLD waiver, handover …), db/pms/037. */
  offer?: Offer;
  /** Video (PMS field "Video-URL"): YouTube, Vimeo or a shared Google Drive file (db/pms/056). */
  video?: string;
  /** The page of the home's town (src/components/areas), when there is one. */
  areaTown?: { name: string; slug: string; region: string };
  /** Floor plans and garage plan with their texts (db/pms/060), in the page's language. */
  plans?: PropertyPlan[];
  /** Upright (YouTube Shorts) or landscape (src/lib/video-shape.server.ts). */
  videoShape?: "portrait" | "landscape";
  id: number;
  reference: string;
  region: string | null;
  province: string | null;
  town: string | null;
  area: string | null;
  lat: number | null;
  lng: number | null;
  type_code: string | null;
  type_name: string | null;
  condition: string | null;
  price: number | null;
  price_previous: number | null;
  bedrooms: number | null;
  bathrooms: number | null;
  built_m2: number | null;
  plot_m2: number | null;
  terrace_m2: number | null;
  solarium_m2: number | null;
  floor: string | null;
  pool: string | null;
  parking: string | null;
  energy: string | null;
  delivery_date: string | null;
  year_built: number | null;
  sold: boolean;
  reserved: boolean;
  nearby: NearbyPlace[];
  project: string | null;
  /** A unit of one of our projects: our numbering ("GE-ICO_3 - 6.01"), shown as its reference. */
  unitNumber?: string;
  text: {
    locale: string;
    title: string | null;
    description: string | null;
    seo_title: string | null;
    seo_description: string | null;
  } | null;
  /** Title per language (for the URL of each language version). */
  titles: Record<string, string>;
  images: string[];
  features: string[];
}

export interface PropertyPlan {
  kind: "floor" | "garage";
  image: string;
  title: string;
  text: string;
  facts: Array<{ value: string; label: string }>;
}

interface PlanRow {
  kind: "floor" | "garage";
  image_url: string;
  title_i18n: Record<string, string>;
  text_i18n: Record<string, string>;
  facts: Array<{ value: string; label: Record<string, string> }>;
}

const pickText = (m: Record<string, string> | null | undefined, locale: string) =>
  m?.[locale] ??
  (locale === "nl" ? m?.["nl-be"] : locale === "nl-be" ? m?.["nl"] : undefined) ??
  m?.["en"] ??
  "";

function readPlan(r: PlanRow, locale: string): PropertyPlan {
  return {
    kind: r.kind,
    image: r.image_url,
    title: pickText(r.title_i18n, locale),
    text: pickText(r.text_i18n, locale),
    facts: (r.facts ?? []).map((f) => ({ value: f.value, label: pickText(f.label, locale) })),
  };
}

/** One home for the detail page, or null when it is not (or no longer) published. */
export async function propertyDetail(reference: string, locale: string) {
  try {
    // Everything the page needs is asked at the same time, not one after the other. The
    // place list (for the link to the town page) as well: otherwise a third round trip.
    void import("./places.server").then((m) => m.placeIndex()).catch(() => null);
    const slugs = import("./property-urls.server")
      .then((m) => m.propertyUrlSlugs(reference))
      .catch(() => null);
    const [raw, video, since, plans] = await Promise.all([
      rpc<
        | (Omit<PropertyDetail, "images" | "nearby" | "video"> & {
            images: Array<{ url: string | null; path: string | null }>;
            nearby: unknown;
          })
        | null
      >("property_detail", { _reference: reference, _locale: locale }),
      rpc<string | null>("property_video", { _reference: reference }).catch(() => null), // before 056
      rpc<string | null>("property_off_market_since", { _reference: reference }).catch(() => null), // before 055
      rpc<PlanRow[]>("property_plans", { _reference: reference }).catch(() => [] as PlanRow[]), // before 060
    ]);
    if (!raw) return null;
    const base = dbConfig().url;
    const images = raw.images
      .map((i) => (i.path ? `${base}/storage/v1/object/public/property-images/${i.path}` : i.url))
      .filter((u): u is string => Boolean(u));
    const dubai = /dubai/i.test(`${raw.reference} ${raw.region ?? ""}`);
    const [ready, offers, shape, areaTown] = await Promise.all([
      images[0] ? mainPhotosFor([images[0]]) : Promise.resolve(new Map<string, string>()),
      dubai ? offersFor([raw.id]) : Promise.resolve(new Map<number, Offer>()),
      video ? videoShape(video) : Promise.resolve(null),
      import("./areas.server")
        .then((m) => m.townPageFor(raw.region, raw.town, raw.area, dubai))
        .catch(() => null),
    ]);
    // The first photo (top of the page) from the ready-made files when there is one.
    if (images[0]) images[0] = mainPhoto(ready, images[0]);
    const offer = offers.get(raw.id);
    // Units of our own projects are known by our numbering, not by the internal reference.
    let unitNumber: string | null = null;
    if (raw.project) {
      const r = await fetch(
        `${dbConfig().url}/rest/v1/properties?select=legacy_reference&id=eq.${raw.id}`,
        { headers: { apikey: dbConfig().key, Authorization: `Bearer ${dbConfig().key}` } },
      ).catch(() => null);
      const lr = r?.ok
        ? ((await r.json()) as Array<{ legacy_reference: string | null }>)[0]?.legacy_reference
        : null;
      if (lr && /^GE[-_ ]/i.test(lr)) unitNumber = lr.trim();
    }
    const offMarketSince = raw.sold || raw.gone ? since : null;
    const urlSlugs = await slugs;
    return {
      ...raw,
      ...(urlSlugs ? { urlSlugs } : {}),
      ...(offMarketSince ? { offMarketSince } : {}),
      ...(video ? { video } : {}),
      ...(shape ? { videoShape: shape } : {}),
      ...(areaTown ? { areaTown } : {}),
      ...(plans.length ? { plans: plans.map((x) => readPlan(x, locale)) } : {}),
      images,
      nearby: readNearby(raw.nearby),
      ...(offer ? { offer } : {}),
      ...(unitNumber ? { unitNumber } : {}),
    } as PropertyDetail;
  } catch (err) {
    console.error("propertyDetail failed:", err);
    return null;
  }
}
