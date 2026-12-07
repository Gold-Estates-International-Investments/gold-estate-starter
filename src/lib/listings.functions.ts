/**
 * Server functions for the website listings (homepage selection, AI search results and the
 * listings page). Results are the same for every visitor, so they may be cached briefly.
 */
import { createServerFn } from "@tanstack/react-start";
import { setResponseHeaders } from "@tanstack/react-start/server";
import { z } from "zod";
import { propertyDetail, regionCounts, searchListings } from "./listings.server";

const querySchema = z.object({
  locale: z.enum(["nl", "nl-be", "en", "fr", "es", "pl", "de"]),
  country: z.enum(["es", "ae"]).optional(),
  region: z.string().max(80).optional(),
  type: z.enum(["apartment", "penthouse", "villa"]).optional(),
  beds: z.number().int().min(1).max(20).optional(),
  max: z.number().min(0).max(1e9).optional(),
  sea: z.boolean().optional(),
  golf: z.boolean().optional(),
  pool: z.boolean().optional(),
  status: z.enum(["new", "resale"]).optional(),
  featuredOnly: z.boolean().optional(),
  text: z.string().max(200).optional(),
  sort: z.enum(["match", "asc", "desc"]).default("match"),
  page: z.number().int().min(1).max(1000).default(1),
  pageSize: z.number().int().min(1).max(48).default(24),
});
export type ListingQueryInput = z.input<typeof querySchema>;

const CACHE = "public, max-age=60, s-maxage=300, stale-while-revalidate=600";

export const getListings = createServerFn({ method: "GET" })
  .validator((data: ListingQueryInput) => querySchema.parse(data))
  .handler(async ({ data }) => {
    const page = await searchListings(data);
    if (page.ok) setResponseHeaders(new Headers({ "cache-control": CACHE }));
    return page;
  });

/** Flight routes for the departure board (db/pms/054). */
export const getFlightTable = createServerFn({ method: "GET" }).handler(async () => {
  const { flightTable } = await import("./flights.server");
  return flightTable();
});

export const getRegionCounts = createServerFn({ method: "GET" }).handler(async () => {
  const counts = await regionCounts();
  setResponseHeaders(new Headers({ "cache-control": CACHE }));
  return counts;
});

export const getProperty = createServerFn({ method: "GET" })
  .validator((data: { reference: string; locale: string }) =>
    z
      .object({
        reference: z.string().regex(/^[A-Za-z0-9_-]{3,40}$/),
        locale: z.enum(["nl", "nl-be", "en", "fr", "es", "pl", "de"]),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const detail = await propertyDetail(data.reference, data.locale);
    if (detail) setResponseHeaders(new Headers({ "cache-control": CACHE }));
    return detail;
  });

/**
 * Fixed addresses (db/pms/088) of a few homes in one site language, e.g. for the favourites
 * kept in the browser: { "GE_APP_MALAG_I7683": "/nl/aanbod/ge-app-malag-i7683/nieuwbouw-…" }.
 */
export const getPropertyHrefs = createServerFn({ method: "GET" })
  .validator((data: { references: string[]; code: string }) =>
    z
      .object({
        references: z.array(z.string().regex(/^[A-Za-z0-9_-]{3,40}$/)).max(100),
        code: z.enum(["nl", "nl-be", "en", "fr", "fr-be", "es", "pl", "de"]),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const { propertyHrefs } = await import("./property-urls.server");
    const map = await propertyHrefs(data.code, data.references);
    setResponseHeaders(new Headers({ "cache-control": CACHE }));
    return Object.fromEntries(map);
  });
