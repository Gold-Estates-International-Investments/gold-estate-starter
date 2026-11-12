/**
 * Homes for the website from the database (PMS): Spain, and Dubai projects from the developer
 * imports. Until those are in the database, the Dubai sample listings stand in. Used by the homepage results and the listings page.
 */
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { board, listings as samples, type Listing, type Scope } from "@/data/gold-estates";
import { contentLocale, type Locale } from "@/i18n";
import { getListings, type ListingQueryInput } from "./listings.functions";
import { matches, type Filters } from "./property-search";

export type Sort = "match" | "asc" | "desc";

export interface ListingRequest {
  locale: Locale;
  scope: Scope;
  /** null = curated selection (homes marked "Uitgelicht" in the PMS). */
  filters: Filters | null;
  sort: Sort;
  page: number;
  pageSize: number;
}

export interface ListingResult {
  items: Listing[];
  total: number;
}

const dubaiRegions = new Set(board.filter((b) => b.c === "ae").map((b) => b.region));
const dubaiSamples = samples.filter((l) => l.c === "ae");
const spainSamples = samples.filter((l) => l.c === "es");

function sortItems(items: Listing[], sort: Sort) {
  if (sort === "asc") return [...items].sort((a, b) => a.price - b.price);
  if (sort === "desc") return [...items].sort((a, b) => b.price - a.price);
  return items;
}

function baseQuery(req: ListingRequest, f: Filters | null): ListingQueryInput {
  const query: ListingQueryInput = {
    locale: contentLocale(req.locale),
    sort: req.sort,
    page: req.page,
    pageSize: req.pageSize,
  };
  if (f?.region) query.region = f.region;
  if (f?.type) query.type = f.type;
  if (f?.beds) query.beds = f.beds;
  if (f?.max) query.max = f.max;
  if (f?.sea) query.sea = true;
  if (f?.golf) query.golf = true;
  if (f?.status) query.status = f.status;
  return query;
}

/** Dubai projects from the database, or null when there are none yet (then: samples). */
async function dubaiFromDb(query: ListingQueryInput): Promise<ListingResult | null> {
  const page = await getListings({ data: { ...query, country: "ae" } });
  if (!page.ok || page.total === 0) return null;
  return { items: page.items, total: page.total };
}

/** Fetches one page; never throws (falls back to the sample listings). */
export async function loadListings(req: ListingRequest): Promise<ListingResult> {
  const f = req.filters;
  const scope = f?.scope ?? req.scope;
  const wantsSpain = scope !== "ae" && !(f?.region && dubaiRegions.has(f.region));
  const wantsDubai = scope !== "es";
  const samplesDubai = wantsDubai
    ? dubaiSamples.filter((l) => (f ? matches(l, { ...f, scope: "ae" }) : true))
    : [];
  const query = baseQuery(req, f);
  const slice = (all: Listing[]) => {
    const start = (req.page - 1) * req.pageSize;
    return { items: all.slice(start, start + req.pageSize), total: all.length };
  };

  // Dubai only.
  if (!wantsSpain) {
    const db = await dubaiFromDb(query);
    return db ?? slice(sortItems(samplesDubai, req.sort));
  }

  // Curated selection on the homepage: featured Spanish homes, with two Dubai projects for "both".
  if (!f) {
    const dubaiShare = wantsDubai ? 2 : 0;
    const size = req.pageSize - dubaiShare;
    // Dubai is asked at the same time as Spain (no waiting in turn).
    const dubaiReq = dubaiShare
      ? dubaiFromDb({ ...query, pageSize: dubaiShare }).catch(() => null)
      : Promise.resolve(null);
    let page = await getListings({
      data: { ...query, country: "es", featuredOnly: true, pageSize: size },
    });
    if (page.ok && page.items.length < size) {
      const more = await getListings({ data: { ...query, country: "es", pageSize: size } });
      if (more.ok) {
        const seen = new Set(page.items.map((l) => l.id));
        page = {
          ...page,
          items: [...page.items, ...more.items.filter((l) => !seen.has(l.id))].slice(0, size),
        };
      }
    }
    if (!page.ok) return slice([...spainSamples, ...samplesDubai]);
    const dubai = dubaiShare ? ((await dubaiReq)?.items ?? samplesDubai.slice(0, dubaiShare)) : [];
    const items = [...page.items];
    // Dubai in places 3 and 6, like the original design.
    dubai.forEach((l, i) => items.splice(Math.min(items.length, 2 + i * 3), 0, l));
    return { items, total: items.length };
  }

  // Search.
  const country = scope === "both" ? undefined : scope;
  const page = await getListings({ data: country ? { ...query, country } : query });
  if (!page.ok) {
    // Database not reachable: keep the site working with the samples.
    const pool = [...spainSamples, ...samplesDubai];
    return slice(
      sortItems(
        pool.filter((l) => matches(l, f)),
        req.sort,
      ),
    );
  }
  // Until Dubai projects are in the database, the Dubai samples that fit follow on page 1.
  const dubaiInDb = wantsDubai && page.items.some((l) => l.c === "ae");
  const extra = wantsDubai && !dubaiInDb && req.page === 1 ? samplesDubai : [];
  return {
    items: [...page.items, ...sortItems(extra, req.sort)],
    total: page.total + extra.length,
  };
}

export function listingKey(req: ListingRequest) {
  return ["listings", req.locale, req.scope, req.filters, req.sort, req.page, req.pageSize];
}

export function useListings(req: ListingRequest, initial?: ListingResult) {
  return useQuery({
    queryKey: listingKey(req),
    queryFn: () => loadListings(req),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
    ...(initial ? { initialData: initial } : {}),
  });
}
