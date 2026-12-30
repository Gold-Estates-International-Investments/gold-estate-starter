/**
 * Browser side of the lead tags (src/lib/lead-tags.ts): which page the form was sent from,
 * where the visitor came from (referrer) and the UTM campaign of the first page of the visit.
 * Also the Meta ad the visit came from (campaign, ad set, ad, fbclid; docs/meta-ads.md §4).
 */
import { readConsent } from "./consent";
import { attributionFromParams, isMetaTraffic, type MetaAttribution } from "./meta/attribution";
import { isInternalBrowser, newMetaLeadEventId } from "./trackers";

const KEY = "ge-first-touch";

interface FirstTouch {
  referrer: string;
  utm_source: string;
  utm_medium: string;
  utm_campaign: string;
  /** Meta ad of the first page of the visit, and when it was clicked (ms). */
  meta?: MetaAttribution;
  clicked_at?: number;
}

/** The Meta pixel's own cookies (_fbp, _fbc), when the pixel set them (after cookie consent). */
function metaCookie(name: "_fbp" | "_fbc"): string | undefined {
  try {
    const v = document.cookie.match(new RegExp(`(?:^|;\\s*)${name}=([^;]{1,300})`))?.[1];
    return v ? decodeURIComponent(v) : undefined;
  } catch {
    return undefined;
  }
}

function read(): FirstTouch | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as FirstTouch) : null;
  } catch {
    return null;
  }
}

let checked = false;

/**
 * Remembers the referrer and UTM parameters of the first page of this visit. A new campaign link
 * opened later in the same tab replaces them: the last tagged link is where the lead came from.
 */
function remember() {
  if (typeof window === "undefined") return;
  const q = new URLSearchParams(window.location.search);
  const tagged = !checked && ["utm_source", "utm_campaign", "fbclid"].some((k) => q.get(k));
  checked = true;
  if (read() && !tagged) return;
  let referrer = "";
  try {
    const host = document.referrer ? new URL(document.referrer).hostname : "";
    referrer = host === window.location.hostname ? "" : host;
  } catch {
    // ignore
  }
  const touch: FirstTouch = {
    referrer,
    utm_source: q.get("utm_source") ?? "",
    utm_medium: q.get("utm_medium") ?? "",
    utm_campaign: q.get("utm_campaign") ?? "",
  };
  const meta = attributionFromParams(q);
  if (isMetaTraffic(meta)) {
    touch.meta = meta;
    touch.clicked_at = Date.now();
  }
  try {
    sessionStorage.setItem(KEY, JSON.stringify(touch));
  } catch {
    // Private mode: the tags are simply sent without source.
  }
}
remember();

/**
 * Came through a Meta ad and did not accept marketing cookies: the campaign forms then ask in an
 * optional box whether we may report the request to Meta (src/components/meta-consent.tsx).
 */
export function shouldAskMeta(): boolean {
  if (typeof window === "undefined" || isInternalBrowser()) return false;
  remember();
  return Boolean(read()?.meta) && !readConsent()?.marketing;
}

/**
 * Extra fields for sendLead: page, referrer and UTM (all optional). `asked`: the visitor ticked
 * the box above. The Meta fields hold the event id of the Lead, so every form that spreads this
 * reports its lead to Meta, not only the questionnaires.
 */
export function leadContext(asked = false) {
  if (typeof window === "undefined") return {};
  remember();
  const t = read();
  return {
    page: window.location.pathname.slice(0, 300),
    referrer: (t?.referrer ?? "").slice(0, 200),
    utm_source: (t?.utm_source ?? "").slice(0, 100),
    utm_medium: (t?.utm_medium ?? "").slice(0, 100),
    utm_campaign: (t?.utm_campaign ?? "").slice(0, 100),
    ...metaContext(t, asked),
  };
}

/** Meta fields for sendLead (only what is known; nothing when the visit was not from Meta). */
function metaContext(t: FirstTouch | null, asked: boolean) {
  const m = t?.meta;
  const fbp = metaCookie("_fbp");
  const fbc = metaCookie("_fbc");
  if (!m && !fbp && !fbc) return {};
  const consent = readConsent();
  const pick = (v: string | null | undefined) => v ?? undefined;
  return {
    meta: {
      campaign_id: pick(m?.meta_campaign_id),
      adset_id: pick(m?.meta_adset_id),
      ad_id: pick(m?.meta_ad_id),
      fbclid: pick(m?.fbclid),
      clicked_at: t?.clicked_at,
      utm_content: pick(m?.utm_content),
      utm_term: pick(m?.utm_term),
      fbp,
      fbc,
      event_id: newMetaLeadEventId(asked),
      // Why a lead is missing in Ads Manager: becomes a tag on the lead (lead.functions.ts).
      consent: isInternalBrowser()
        ? undefined
        : asked || consent?.marketing
          ? ("yes" as const)
          : consent
            ? ("refused" as const)
            : ("none" as const),
    },
  };
}
