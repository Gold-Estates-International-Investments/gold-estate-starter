/**
 * Homes for the website: Spain from the database (PMS), Dubai from the sample listings until
 * real Dubai stock is connected. Used by the homepage results and the listings page.
 */
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { board, listings as samples, type Listing, type Scope } from "@/data/gold-estates";
import type { Locale } from "@/i18n";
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

/** Fetches one page; never throws (falls back to the sample listings). */
export async function loadListings(req: ListingRequest): Promise<ListingResult> {
  const f = req.filters;
  const scope = f?.scope ?? req.scope;
  const wantsSpain = scope !== "ae" && !(f?.region && dubaiRegions.has(f.region));
  const wantsDubai = scope !== "es";
  const dubai = wantsDubai
    ? dubaiSamples.filter((l) => (f ? matches(l, { ...f, scope: "ae" }) : true))
    : [];

  if (!wantsSpain) {
    const all = sortItems(dubai, req.sort);
    const start = (req.page - 1) * req.pageSize;
    return { items: all.slice(start, start + req.pageSize), total: all.length };
  }

  // Curated selection on the homepage: featured homes (with Dubai samples mixed in for "both").
  const selection = !f;
  const dubaiShare = selection && wantsDubai ? Math.min(2, dubai.length) : 0;
  const query: ListingQueryInput = {
    locale: req.locale,
    sort: req.sort,
    page: req.page,
    pageSize: selection ? req.pageSize - dubaiShare : req.pageSize,
    featuredOnly: selection,
  };
  if (f?.region) query.region = f.region;
  if (f?.type) query.type = f.type;
  if (f?.beds) query.beds = f.beds;
  if (f?.max) query.max = f.max;
  if (f?.sea) query.sea = true;
  if (f?.golf) query.golf = true;
  if (f?.status) query.status = f.status;

  let page = await getListings({ data: query });
  // Fewer featured homes than places: fill up with the newest homes.
  if (page.ok && selection && page.items.length < (query.pageSize ?? 0)) {
    const more = await getListings({
      data: { ...query, featuredOnly: false, pageSize: query.pageSize },
    });
    if (more.ok) {
      const seen = new Set(page.items.map((l) => l.id));
      page = {
        ...page,
        items: [...page.items, ...more.items.filter((l) => !seen.has(l.id))].slice(
          0,
          query.pageSize,
        ),
      };
    }
  }

  if (!page.ok) {
    // Database not reachable (or not migrated yet): keep the site working with the samples.
    const pool = [...spainSamples, ...dubai];
    const all = sortItems(f ? pool.filter((l) => matches(l, f)) : pool, req.sort);
    const start = (req.page - 1) * req.pageSize;
    return { items: all.slice(start, start + req.pageSize), total: all.length };
  }

  if (selection) {
    const items = [...page.items];
    // Put the Dubai samples in places 3 and 6, like the original design.
    dubai
      .slice(0, dubaiShare)
      .forEach((l, i) => items.splice(Math.min(items.length, 2 + i * 3), 0, l));
    return { items, total: items.length };
  }
  // Search: Dubai samples that fit are added after the Spanish results on the first page.
  const extra = req.page === 1 ? dubai : [];
  return {
    items: [...page.items, ...sortItems(extra, req.sort)],
    total: page.total + dubai.length,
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
