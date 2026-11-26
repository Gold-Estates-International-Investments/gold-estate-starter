/**
 * The departure airport shown on the homepage board, and sent with forms and page views.
 *
 * - Country from the site language (src/data/airports.ts).
 * - First visit: the largest airport of that country. Later visits (one step per visit): the
 *   other airports of the country that fly direct to at least one of our destinations, in
 *   turn. Airports without any direct flight are skipped.
 * - The visitor can pick an airport (also of another country): remembered, and the rotation
 *   stops ("ge.airport.v1").
 * Measured: departure_airport with every page view (src/lib/trackers.ts) and the event
 * departure_airport_select when the visitor picks one.
 */
import { useSyncExternalStore } from "react";
import {
  airportByCode,
  airportsOf,
  airportsWithFlights,
  countryForLocale,
  type FlightTable,
} from "@/data/airports";
import type { Locale } from "@/i18n/locales";

const CHOICE = "ge.airport.v1";
const VISITS = "ge.airport.visits";
const SESSION = "ge.airport.session";

export interface AirportShown {
  code: string;
  chosen: boolean;
}

const listeners = new Set<() => void>();
let shown: AirportShown | null = null;

function storage(kind: "local" | "session"): Storage | null {
  try {
    return kind === "local" ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

function chosen(): string | null {
  const v = storage("local")?.getItem(CHOICE);
  try {
    const code = v ? (JSON.parse(v) as { code?: string }).code : null;
    return code && airportByCode(code) ? code : null;
  } catch {
    return null;
  }
}

/** Visit number in this browser (counted once per visit). */
function visitNumber(): number {
  const local = storage("local");
  const session = storage("session");
  let n = Number(local?.getItem(VISITS) ?? 0) || 0;
  if (!session?.getItem(SESSION)) {
    n += 1;
    local?.setItem(VISITS, String(n));
    session?.setItem(SESSION, "1");
  }
  return Math.max(1, n);
}

/** The largest airport of the country: what the server renders and the first visit shows. */
export function defaultAirport(locale: Locale): string {
  return airportsOf(countryForLocale(locale))[0]?.code ?? "BRU";
}

/** Works out the airport for this visit (call once the page runs in the browser). */
export function settleAirport(locale: Locale, table: FlightTable) {
  if (typeof window === "undefined") return;
  const own = chosen();
  if (own) {
    set({ code: own, chosen: true });
    return;
  }
  const country = countryForLocale(locale);
  const all = airportsOf(country);
  const largest = all[0]?.code ?? "BRU";
  const others = airportsWithFlights(country, table).filter((x) => x.code !== largest);
  const visit = visitNumber();
  const code = visit <= 1 || !others.length ? largest : others[(visit - 2) % others.length]!.code;
  set({ code, chosen: false });
}

/** The visitor picked an airport: remembered, the rotation stops. */
export function chooseAirport(code: string) {
  if (!airportByCode(code)) return;
  storage("local")?.setItem(CHOICE, JSON.stringify({ code }));
  set({ code, chosen: true });
  const win = window as Window & { dataLayer?: unknown[] };
  win.dataLayer = win.dataLayer || [];
  win.dataLayer.push({ event: "departure_airport_select", departure_airport: code });
}

function set(v: AirportShown) {
  const changed = !shown || shown.code !== v.code || shown.chosen !== v.chosen;
  shown = v;
  if (!changed) return;
  // Available to GA4 / Meta tags from now on (and sent again with every page view).
  const win = window as Window & { dataLayer?: unknown[] };
  win.dataLayer = win.dataLayer || [];
  win.dataLayer.push({ departure_airport: v.code, departure_airport_chosen: v.chosen });
  listeners.forEach((l) => l());
}

/** For forms and page views: the airport shown on the board (null before the homepage ran). */
export function airportShown(): AirportShown | null {
  if (typeof window === "undefined") return null;
  if (shown) return shown;
  const own = chosen();
  if (own) return { code: own, chosen: true };
  // Not on the homepage (yet): the airport the board would show, the largest of the country
  // of the page language.
  const lang = document.documentElement.lang.toLowerCase();
  const code = (["nl-be", "fr-be", "nl", "fr", "de", "pl", "es", "en"].find((l) => lang === l) ??
    lang.slice(0, 2)) as Locale;
  return { code: defaultAirport(code), chosen: false };
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** For the board: the airport to show (the largest of the country until settled). */
// Snapshots must be the same object between renders (useSyncExternalStore).
const fallbacks = new Map<string, AirportShown>();
const fallbackFor = (code: string) => {
  let v = fallbacks.get(code);
  if (!v) fallbacks.set(code, (v = { code, chosen: false }));
  return v;
};

export function useAirport(locale: Locale): AirportShown {
  const fallback = fallbackFor(defaultAirport(locale));
  return useSyncExternalStore(
    subscribe,
    () => shown ?? fallback,
    () => fallback,
  );
}
