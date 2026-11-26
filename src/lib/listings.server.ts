/**
 * Server-only: reads homes for the website from the database (db/pms/013_website_search.sql)
 * and maps them to the card shape the design uses (src/data/gold-estates.ts → Listing).
 */
import { mainPhoto, mainPhotos } from "./photo-main.server";
import { readNearby, type NearbyPlace } from "@/components/pms/nearby";
import { memo } from "./memo.server";
import type { Listing, Offer, PropertyTag, PropertyType } from "@/data/gold-estates";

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
  sort: "match" | "asc" | "desc";
  page: number;
  pageSize: number;
}

export interface ListingPage {
  /** false when the database could not be read (the site then shows the sample listings). */
  ok: boolean;
  items: Listing[];
  total: number;
}

/** Feed type codes per type in the design's search. */
const TYPE_CODES: Record<PropertyType, string[]> = {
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

interface Row {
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

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { url, key } = dbConfig();
  if (!url || !key) throw new Error("Database URL or key missing");
  const res = await fetch(`${url}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(args),
  });
  if (!res.ok) throw new Error(`${fn} failed (${res.status}): ${(await res.text()).slice(0, 200)}`);
  return (await res.json()) as T;
}

function toListing(r: Row): Listing {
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

export async function searchListings(q: ListingQuery): Promise<ListingPage> {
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
    // Ready-made main photos (db/pms/053) where there are any: they load at once.
    const ready = await mainPhotos();
    for (const l of items) l.img = mainPhoto(ready, l.img);
    await attachOffers(items);
    return { ok: true, items, total: Number(rows[0]?.total ?? 0) };
  } catch (err) {
    console.error("searchListings failed:", err);
    return { ok: false, items: [], total: 0 };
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
  /** No longer in the feed (sold or withdrawn): the page stays, with a message (db/pms/040). */
  gone?: boolean;
  /** Since when the home is sold / off the market (db/pms/055); after 6 months: noindex. */
  offMarketSince?: string | null;
  /** Dubai selling points (payment plan, DLD waiver, handover …), db/pms/037. */
  offer?: Offer;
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

/** One home for the detail page, or null when it is not (or no longer) published. */
export async function propertyDetail(reference: string, locale: string) {
  try {
    const raw = await rpc<
      | (Omit<PropertyDetail, "images" | "nearby"> & {
          images: Array<{ url: string | null; path: string | null }>;
          nearby: unknown;
        })
      | null
    >("property_detail", { _reference: reference, _locale: locale });
    if (!raw) return null;
    const base = dbConfig().url;
    const images = raw.images
      .map((i) => (i.path ? `${base}/storage/v1/object/public/property-images/${i.path}` : i.url))
      .filter((u): u is string => Boolean(u));
    // The first photo (top of the page) from the ready-made files when there is one.
    if (images[0]) images[0] = mainPhoto(await mainPhotos(), images[0]);
    const offer = (await offersFor([raw.id])).get(raw.id);
    let offMarketSince: string | null = null;
    if (raw.sold || raw.gone)
      offMarketSince = await rpc<string | null>("property_off_market_since", {
        _reference: raw.reference,
      }).catch(() => null); // before db/pms/055
    return {
      ...raw,
      ...(offMarketSince ? { offMarketSince } : {}),
      images,
      nearby: readNearby(raw.nearby),
      ...(offer ? { offer } : {}),
    } as PropertyDetail;
  } catch (err) {
    console.error("propertyDetail failed:", err);
    return null;
  }
}
