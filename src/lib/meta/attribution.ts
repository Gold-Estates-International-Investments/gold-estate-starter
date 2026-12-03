/**
 * Where a lead came from, as far as Meta is concerned (docs/meta-ads.md §4). Pure, no imports:
 * used by the browser (lead-context.ts), the server (leads.server.ts) and the tests.
 *
 * PMS ads carry these URL tags (Meta fills them in):
 *   utm_source=facebook&utm_medium=paid&utm_campaign={{campaign.name}}&utm_id={{campaign.id}}
 *   &fb_adset_id={{adset.id}}&fb_ad_id={{ad.id}}
 */
export const PMS_URL_TAGS =
  "utm_source=facebook&utm_medium=paid&utm_campaign={{campaign.name}}&utm_id={{campaign.id}}&fb_adset_id={{adset.id}}&fb_ad_id={{ad.id}}";

export interface MetaAttribution {
  meta_campaign_id: string | null;
  meta_adset_id: string | null;
  meta_ad_id: string | null;
  fbclid: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  utm_content: string | null;
  utm_term: string | null;
}

/** Meta object IDs are long numbers; a placeholder Meta did not fill in ("{{ad.id}}") is not. */
const metaId = (v: string | null | undefined) =>
  v && /^\d{6,25}$/.test(v.trim()) ? v.trim() : null;
const text = (v: string | null | undefined, max = 200) => {
  const s = (v ?? "").trim();
  return s && !/^\{\{.*\}\}$/.test(s) ? s.slice(0, max) : null;
};

/** From the landing page's query parameters (first page of the visit). */
export function attributionFromParams(q: {
  get(name: string): string | null;
}): MetaAttribution {
  return {
    meta_campaign_id: metaId(q.get("utm_id")) ?? metaId(q.get("fb_campaign_id")),
    // Older ads sometimes put the ad set in utm_term and the ad in utm_content.
    meta_adset_id: metaId(q.get("fb_adset_id")) ?? metaId(q.get("utm_term")),
    meta_ad_id: metaId(q.get("fb_ad_id")) ?? metaId(q.get("utm_content")),
    fbclid: text(q.get("fbclid"), 500),
    utm_source: text(q.get("utm_source"), 100),
    utm_medium: text(q.get("utm_medium"), 100),
    utm_campaign: text(q.get("utm_campaign"), 200),
    utm_content: text(q.get("utm_content"), 200),
    utm_term: text(q.get("utm_term"), 200),
  };
}

/** Did this visit come from a Meta ad (Facebook / Instagram)? */
export function isMetaTraffic(a: Partial<MetaAttribution>): boolean {
  return Boolean(
    a.meta_campaign_id ||
      a.meta_ad_id ||
      a.fbclid ||
      /^(facebook|fb|instagram|ig|meta)$/i.test(a.utm_source ?? ""),
  );
}

/**
 * The fbc value for the Conversions API from a click ID: "fb.1.<ms>.<fbclid>"
 * (https://developers.facebook.com/docs/marketing-api/conversions-api/parameters/fbp-and-fbc).
 */
export function fbcFromClick(fbclid: string | null | undefined, clickedAt: number): string | null {
  if (!fbclid) return null;
  return `fb.1.${Math.floor(clickedAt)}.${fbclid}`;
}
