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
