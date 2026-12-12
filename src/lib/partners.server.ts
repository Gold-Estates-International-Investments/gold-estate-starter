/**
 * Partner pages (db/pms/067): organisations we work with, presented on gold-estates.com.
 * A concept page opens only with its secret preview token (for the proposal mail).
 */
import type { Listing } from "@/data/gold-estates";
import { rpc } from "./listings.server";
import { memo } from "./memo.server";

export interface PartnerPage {
  slug: string;
  locale: string;
  status: "concept" | "live";
  name: string;
  url: string;
  kind: string;
  market: string;
  title: string;
  intro: string | null;
  body: string | null;
  logo: string | null;
  /** db/pms/093 (absent before): a place our clients visit, such as a hotel. */
  placeType?: PlaceType | null;
  /** Region key (src/lib/areas.ts) and town name: links to our homes there. */
  region?: string | null;
  town?: string | null;
  address?: string | null;
  postcode?: string | null;
  phone?: string | null;
  /** YouTube link of our interview; videoSoon shows a "coming soon" block until then. */
  video?: string | null;
  videoSoon?: boolean | null;
  /** An entry without url is a placeholder (own photos follow). */
  photos?: PartnerPhoto[] | null;
  /** Other languages of this page (db/pms/094), keyed by site language ("en", "es", …). */
  translations?: Record<
    string,
    { title?: string; intro?: string | null; body?: string; photos?: PartnerPhoto[] }
  > | null;
  /** Added by getPartner: our homes for sale in the town, and how many there are. */
  homes?: Listing[];
  homesTotal?: number;
  updated: string;
}

export const PLACE_TYPES = [
  "hotel",
  "restaurant",
  "attractie",
  "park",
  "museum",
  "golf",
  "strandclub",
  "overig",
] as const;
export type PlaceType = (typeof PLACE_TYPES)[number];

export interface PartnerPhoto {
  url?: string | null;
  alt: string;
}

export type PartnerSummary = Pick<
  PartnerPage,
  "slug" | "locale" | "name" | "kind" | "market" | "title" | "intro" | "logo" | "updated"
> & {
  /** db/pms/093 (absent before). */
  place_type?: string | null;
  region?: string | null;
  town?: string | null;
};

const TOKEN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function partnerBySlug(
  slug: string,
  token?: string | undefined,
): Promise<PartnerPage | null> {
  if (!/^[a-z0-9-]{2,80}$/.test(slug)) return null;
  const preview = token && TOKEN.test(token) ? token : null;
  const load = async () => {
    try {
      return await rpc<PartnerPage | null>("partner_page", { _slug: slug, _token: preview });
    } catch {
      return null; // before 067
    }
  };
  // Concepts are never cached: a change in the PMS shows at once in the preview.
  return preview ? load() : memo(`partner:${slug}`, 5 * 60_000, load);
}

/** Live partner pages (memory cache 5 minutes); empty before 067. */
export async function partnersIndex(): Promise<PartnerSummary[]> {
  return memo("partnersIndex", 5 * 60_000, async () => {
    try {
      return await rpc<PartnerSummary[]>("partner_pages");
    } catch {
      return [];
    }
  });
}
