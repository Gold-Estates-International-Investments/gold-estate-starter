/**
 * Homes for the website from the database (PMS): Spain, and Dubai projects from the developer
 * imports. Only real homes with a page: the sample listings in src/data/gold-estates.ts are
 * never shown on the site. Used by the homepage results and the listings page.
 */
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { board, type Listing, type Scope } from "@/data/gold-estates";
import { contentLocale, type Locale } from "@/i18n";
import { getListings, type ListingQueryInput } from "./listings.functions";
import type { Filters } from "./property-search";
import type { PlaceResult, RelaxKey } from "./listings.server";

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
  /** The town the search named (src/lib/listings.server.ts searchInPlace). */
  place?: PlaceResult | undefined;
  /** Filters left out because the full search found nothing (src/lib/listings.server.ts). */
  relaxed?: RelaxKey[] | undefined;
}

const dubaiRegions = new Set(board.filter((b) => b.c === "ae").map((b) => b.region));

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
  if (f?.text) query.text = f.text;
  return query;
}

/** One page from the database; asked a second time when the first try fails. */
async function fetchPage(data: ListingQueryInput) {
  const page = await getListings({ data }).catch(() => null);
  if (page?.ok) return page;
  const again = await getListings({ data }).catch(() => null);
  return again?.ok ? again : null;
}

/** Fetches one page; never throws (no answer from the database: an empty page). */
export async function loadListings(req: ListingRequest): Promise<ListingResult> {
  const f = req.filters;
  const scope = f?.scope ?? req.scope;
  const wantsSpain = scope !== "ae" && !(f?.region && dubaiRegions.has(f.region));
  const wantsDubai = scope !== "es";
  const query = baseQuery(req, f);
  const empty: ListingResult = { items: [], total: 0 };

  // Dubai only.
  if (!wantsSpain) {
    const page = await fetchPage({ ...query, country: "ae" });
    return page
      ? { items: page.items, total: page.total, place: page.place, relaxed: page.relaxed }
      : empty;
  }

  // Curated selection on the homepage: featured Spanish homes, with two Dubai projects for "both".
  if (!f) {
    const dubaiShare = wantsDubai ? 2 : 0;
    const size = req.pageSize - dubaiShare;
    // Dubai is asked at the same time as Spain (no waiting in turn).
    const dubaiReq = dubaiShare
      ? fetchPage({ ...query, country: "ae", pageSize: dubaiShare })
      : Promise.resolve(null);
    let page = await fetchPage({ ...query, country: "es", featuredOnly: true, pageSize: size });
    if (page && page.items.length < size) {
      const more = await fetchPage({ ...query, country: "es", pageSize: size });
      if (more) {
        const seen = new Set(page.items.map((l) => l.id));
        page = {
          ...page,
          items: [...page.items, ...more.items.filter((l) => !seen.has(l.id))].slice(0, size),
        };
      }
    }
    const dubai = (await dubaiReq)?.items ?? [];
    const items = [...(page?.items ?? [])];
    // Dubai in places 3 and 6, like the original design.
    dubai.forEach((l, i) => items.splice(Math.min(items.length, 2 + i * 3), 0, l));
    return { items, total: items.length };
  }

  // Search.
  const country = scope === "both" ? undefined : scope;
  const page = await fetchPage(country ? { ...query, country } : query);
  return page
    ? { items: page.items, total: page.total, place: page.place, relaxed: page.relaxed }
    : empty;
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
