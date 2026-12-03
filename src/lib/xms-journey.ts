/**
 * XMS Messenger "Zoekgedrag meesturen" (stap 4a): what the visitor looked at, searched for and
 * where they came from, sent along with every lead so the team sees it in WhatsApp and the CRM.
 * Kept in localStorage (key "xms_journey") — only after cookie consent for statistics/marketing
 * (src/lib/consent.ts); without consent nothing is stored and only the current page is sent.
 * Everything arrives at the server untrusted: it is validated and bounded there
 * (src/lib/lead.functions.ts) and never becomes tags.
 */
import { readConsent } from "./consent";

export interface XmsJourney {
  property_title?: string | undefined;
  property_ref?: string | undefined;
  property_price?: string | undefined;
  page_url?: string | undefined;
  referrer?: string | undefined;
  utm_source?: string | undefined;
  utm_medium?: string | undefined;
  utm_campaign?: string | undefined;
  visits?: string | undefined;
  first_visit?: string | undefined;
  viewed_count?: string | undefined;
  /** One line: "titel — € prijs; titel — € prijs", at most 10 homes. */
  viewed?: string | undefined;
  favorites_count?: string | undefined;
  budget_hint?: string | undefined;
}

interface Viewed {
  title: string;
  ref: string;
  price: number | null;
  url: string;
  at: number;
}

interface JourneyStore {
  first_visit?: string;
  visits?: number;
  last_visit?: number;
  referrer?: string;
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  last_utm_campaign?: string;
  viewed?: Viewed[];
}

const KEY = "xms_journey";
const FAVORITES = "ge.favorites.v1";
const MAX_VIEWS = 20;

function canStore(): boolean {
  try {
    const c = readConsent();
    return !!c && (c.analytics || c.marketing);
  } catch {
    return false;
  }
}

function read(): JourneyStore {
  try {
    return (JSON.parse(localStorage.getItem(KEY) ?? "null") as JourneyStore | null) ?? {};
  } catch {
    return {};
  }
}

function write(s: JourneyStore) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // Storage blocked or full: nothing kept.
  }
}

/** True when this tab already registered the visit (so a re-render does not count twice). */
let visited = false;
/** The home of the current page (set by recordViewed on the property detail page). */
let current: Viewed | null = null;

/** One visit: first_visit, visits (+1 when the previous one is more than 30 minutes ago),
 *  referrer and UTM at the first visit, and a new campaign as last_utm_campaign. */
function trackVisit() {
  if (typeof window === "undefined" || visited) return;
  visited = true;
  if (!canStore()) return;
  const s = read();
  const now = Date.now();
  s.visits =
    s.visits == null ? 1 : now - (s.last_visit ?? 0) > 30 * 60_000 ? s.visits + 1 : s.visits;
  s.last_visit = now;
  s.first_visit ||= new Date().toISOString();
  if (s.referrer == null) {
    let ref = "";
    try {
      const host = document.referrer ? new URL(document.referrer).hostname : "";
      ref = host && host !== window.location.hostname ? host : "";
    } catch {
      // ignore
    }
    s.referrer = ref;
    const q = new URLSearchParams(window.location.search);
    s.utm_source = q.get("utm_source") ?? "";
    s.utm_medium = q.get("utm_medium") ?? "";
    s.utm_campaign = q.get("utm_campaign") ?? "";
  }
  // A later campaign is not overwritten, it is added as last_utm_campaign.
  const campaign = new URLSearchParams(window.location.search).get("utm_campaign");
  if (campaign && campaign !== s.utm_campaign) s.last_utm_campaign = campaign;
  write(s);
}

/** A home detail page was opened (title, reference, price in euro, full URL). */
export function recordXmsView(v: { title: string; ref: string; price?: number; url?: string }) {
  if (typeof window === "undefined" || !v.ref) return;
  trackVisit();
  const view: Viewed = {
    title: v.title.slice(0, 300),
    ref: v.ref.slice(0, 80),
    price: typeof v.price === "number" && v.price > 0 ? Math.round(v.price) : null,
    url: (v.url ?? window.location.href).slice(0, 500),
    at: Date.now(),
  };
  current = view;
  if (!canStore()) return;
  const s = read();
  s.viewed = [view, ...(s.viewed ?? []).filter((x) => x.ref !== view.ref)].slice(0, MAX_VIEWS);
  write(s);
}

/** Number of favourites, read straight from the favourites storage (src/lib/favorites.ts). */
function favoritesCount(): number | undefined {
  try {
    const raw = JSON.parse(localStorage.getItem(FAVORITES) ?? "null") as unknown[] | null;
    return Array.isArray(raw) ? raw.length : undefined;
  } catch {
    return undefined;
  }
}

const euro = (n: number) => `€ ${n.toLocaleString("nl-NL")}`;

/** The journey data for the lead: everything the browser has, as text (stap 4a). */
export function xmsJourneySnapshot(): XmsJourney {
  if (typeof window === "undefined") return {};
  trackVisit();
  const s = canStore() ? read() : {};
  const views = (s.viewed ?? []).slice(0, 10);
  const priced = (s.viewed ?? []).filter((v) => v.price != null).map((v) => v.price as number);
  const out: XmsJourney = { page_url: window.location.href.slice(0, 500) };
  // The home of the page the form is on (property detail page).
  if (current && new URL(current.url, window.location.href).pathname === window.location.pathname) {
    out.property_title = current.title;
    out.property_ref = current.ref;
    if (current.price != null) out.property_price = euro(current.price);
  }
  if (s.referrer) out.referrer = s.referrer.slice(0, 200);
  if (s.utm_source) out.utm_source = s.utm_source.slice(0, 100);
  if (s.utm_medium) out.utm_medium = s.utm_medium.slice(0, 100);
  if (s.utm_campaign) out.utm_campaign = s.utm_campaign.slice(0, 100);
  else if (s.last_utm_campaign) out.utm_campaign = s.last_utm_campaign.slice(0, 100);
  if (s.visits != null) out.visits = String(s.visits);
  if (s.first_visit) out.first_visit = s.first_visit.slice(0, 40);
  if (s.viewed?.length) out.viewed_count = String(s.viewed.length);
  if (views.length)
    out.viewed = views
      .map((v) => `${v.title.slice(0, 80)}${v.price != null ? ` — ${euro(v.price)}` : ""}`)
      .join("; ")
      .slice(0, 2000);
  const fav = favoritesCount();
  if (fav != null) out.favorites_count = String(fav);
  if (priced.length)
    out.budget_hint = `${euro(Math.min(...priced))} – ${euro(Math.max(...priced))}`;
  return out;
}

// Register the visit as soon as this module is used in the browser.
if (typeof window !== "undefined") trackVisit();
