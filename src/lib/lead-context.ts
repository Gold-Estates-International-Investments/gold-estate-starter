/**
 * Browser side of the lead tags (src/lib/lead-tags.ts): which page the form was sent from,
 * where the visitor came from (referrer) and the UTM campaign of the first page of the visit.
 */
const KEY = "ge-first-touch";

interface FirstTouch {
  referrer: string;
  utm_source: string;
  utm_medium: string;
  utm_campaign: string;
}

function read(): FirstTouch | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as FirstTouch) : null;
  } catch {
    return null;
  }
}

/** Remembers the referrer and UTM parameters of the first page of this visit. */
function remember() {
  if (typeof window === "undefined" || read()) return;
  const q = new URLSearchParams(window.location.search);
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
  try {
    sessionStorage.setItem(KEY, JSON.stringify(touch));
  } catch {
    // Private mode: the tags are simply sent without source.
  }
}
remember();

/** Extra fields for sendLead: page, referrer and UTM (all optional). */
export function leadContext() {
  if (typeof window === "undefined") return {};
  remember();
  const t = read();
  return {
    page: window.location.pathname.slice(0, 300),
    referrer: (t?.referrer ?? "").slice(0, 200),
    utm_source: (t?.utm_source ?? "").slice(0, 100),
    utm_medium: (t?.utm_medium ?? "").slice(0, 100),
    utm_campaign: (t?.utm_campaign ?? "").slice(0, 100),
  };
}
