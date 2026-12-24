/** Data for the guide pages per town (src/lib/rubrics.ts). Public data only. */
import { townSlug } from "./areas";
import { rpc } from "./listings.server";
import { MIN_PLACES, RUBRICS, type Rubric } from "./rubrics";

export interface GuidePlace {
  name: string;
  url: string;
  address: string | null;
  postcode: string | null;
  phone: string | null;
  lat: number | null;
  lng: number | null;
  /** Our own page about the place (live partner page), else null. */
  slug: string | null;
  partner: boolean;
  image_url: string | null;
  image_credit: string | null;
  image_page: string | null;
  /** Our guide page about the place (db/pms/098), else null. */
  guide_slug?: string | null;
  intro?: string | null;
}

type Row = { town: string; region: string | null; place_type: string; places: number };

/** Kinds with enough places per town slug ("calpe" → [{ rubric: "hotel", places: 8, town }]). */
async function index(): Promise<
  Map<string, Array<{ rubric: Rubric; places: number; town: string }>>
> {
  const rows = await rpc<Row[]>("guide_towns").catch(() => [] as Row[]);
  const out = new Map<string, Array<{ rubric: Rubric; places: number; town: string }>>();
  for (const x of rows) {
    const rubric = RUBRICS.find((k) => k === x.place_type);
    if (!rubric || !x.town || Number(x.places) < MIN_PLACES) continue;
    const slug = townSlug(x.town);
    const list = out.get(slug) ?? [];
    list.push({ rubric, places: Number(x.places), town: x.town });
    out.set(slug, list);
  }
  for (const list of out.values())
    list.sort((a, b) => RUBRICS.indexOf(a.rubric) - RUBRICS.indexOf(b.rubric));
  return out;
}

/** The guide pages of one town, in a fixed order. */
export async function townRubrics(slug: string) {
  return ((await index()).get(slug) ?? []).map(({ rubric, places }) => ({ rubric, places }));
}

/** All towns with guide pages (sitemap). */
export async function rubricTowns() {
  return index();
}

export interface RubricPageData {
  rubric: Rubric;
  places: GuidePlace[];
  others: Array<{ rubric: Rubric; places: number }>;
}

export async function rubricPage(slug: string, rubric: Rubric): Promise<RubricPageData | null> {
  const list = (await index()).get(slug) ?? [];
  const hit = list.find((x) => x.rubric === rubric);
  if (!hit) return null;
  const places = await rpc<GuidePlace[]>("guide_places", { _town: hit.town, _type: rubric }).catch(
    () => [] as GuidePlace[],
  );
  if (places.length < MIN_PLACES) return null;
  return {
    rubric,
    places,
    others: list
      .filter((x) => x.rubric !== rubric)
      .map(({ rubric: r, places: n }) => ({ rubric: r, places: n })),
  };
}

/** A guide page about one place (db/pms/098, scripts/pms-import/place-pages.mjs). */
export interface PlaceText {
  title: string;
  intro: string;
  sections: Array<{ h: string; p: string }>;
  faq: Array<{ q: string; a: string }>;
}
export interface PlaceFacts {
  airport?: { code: string; name: string; km: number } | null;
  beachKm?: number | null;
  /** What the facts came from: the place's own site, OpenStreetMap. */
  sources?: string[];
}
export interface PlacePageData {
  rubric: Rubric;
  slug: string;
  name: string;
  url: string;
  address: string | null;
  postcode: string | null;
  phone: string | null;
  lat: number | null;
  lng: number | null;
  /** The text per language ("nl-be", "en", …); facts apart. */
  page: Record<string, PlaceText> & { facts?: PlaceFacts };
  partner: boolean;
  partner_slug: string | null;
  image_url: string | null;
  image_credit: string | null;
  image_page: string | null;
  written_at: string | null;
  /** Other places of the same kind in the town with a page of their own. */
  others: Array<{ name: string; slug: string }>;
  /** Whether the town has a list page of this kind (MIN_PLACES); else no link to it. */
  hasList: boolean;
}

export async function placePage(
  slug: string,
  rubric: Rubric,
  place: string,
): Promise<PlacePageData | null> {
  const list = (await index()).get(slug) ?? [];
  // A live page whose town has fewer than MIN_PLACES of its kind has no town list, but the
  // sitemap lists it (liveGuides), so look the town up there too (24 Dec 2026: Dénia museum
  // redirected to the town page and showed up as 8 broken links).
  const own = list.find((x) => x.rubric === rubric);
  const town =
    own?.town ??
    (await liveGuides()).find(
      (g) => g.rubric === rubric && g.slug === place && townSlug(g.town) === slug,
    )?.town;
  if (!town) return null;
  const [rows, all] = await Promise.all([
    rpc<Array<Omit<PlacePageData, "rubric" | "slug" | "others" | "hasList">>>("guide_place", {
      _town: town,
      _type: rubric,
      _slug: place,
    }).catch(() => []),
    rpc<GuidePlace[]>("guide_places", { _town: town, _type: rubric }).catch(
      () => [] as GuidePlace[],
    ),
  ]);
  const row = rows[0];
  if (!row?.page) return null;
  return {
    ...row,
    rubric,
    slug: place,
    hasList: !!own,
    others: all
      .filter((p) => p.guide_slug && p.guide_slug !== place)
      .slice(0, 8)
      .map((p) => ({ name: p.name, slug: p.guide_slug! })),
  };
}

type LiveRow = { town: string; rubric: string; slug: string; locales: string[] };
let live: { at: number; rows: Promise<LiveRow[]> } | null = null;
/** Every live guide page (sitemap; a town list is indexed from 3 pages on). Memo 10 min. */
export async function liveGuides(): Promise<LiveRow[]> {
  if (!live || Date.now() - live.at > 600_000)
    live = {
      at: Date.now(),
      rows: rpc<LiveRow[]>("guide_pages_live").catch(() => [] as LiveRow[]),
    };
  const { awaitShared } = await import("./shared-promise.server");
  return awaitShared(live.rows, () => {
    live = null;
    return liveGuides();
  });
}
