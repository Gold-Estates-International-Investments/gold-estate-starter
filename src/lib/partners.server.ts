/**
 * Partner pages (db/pms/067): organisations we work with, presented on gold-estates.com.
 * A concept page opens only with its secret preview token (for the proposal mail).
 */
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
  updated: string;
}

export type PartnerSummary = Pick<
  PartnerPage,
  "slug" | "locale" | "name" | "kind" | "market" | "title" | "intro" | "logo" | "updated"
>;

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
