/**
 * Shared page state for the Departures homepage: destination scope, the AI search and the
 * contact-form message. A tiny external store so header, hero, board, results and the
 * contact form stay in sync without prop drilling.
 */
import { useSyncExternalStore } from "react";
import { recordSearch } from "./interest";
import type { Scope } from "@/data/gold-estates";
import { parseQuery, regionCountry, type FilterKey, type Filters } from "./property-search";

export interface SearchState {
  scope: Scope;
  /** null = no search yet (show the curated selection). */
  filters: Filters | null;
  query: string;
  /** Prefilled text for the contact form ("Looking for"). */
  message: string;
  /** Increments on every search, used to replay entry animations. */
  searchId: number;
}

const initial: SearchState = { scope: "both", filters: null, query: "", message: "", searchId: 0 };
let state = initial;
const listeners = new Set<() => void>();

// The homepage search is kept in this browser tab, so "back" from a property page (a full
// page load) brings the same results back (restoreAfterBack).
const SAVED = "ge.search.v1";
function save() {
  try {
    sessionStorage.setItem(
      SAVED,
      JSON.stringify({
        path: location.pathname,
        scope: state.scope,
        filters: state.filters,
        query: state.query,
      }),
    );
  } catch {
    // Storage blocked: nothing kept.
  }
}

const set = (patch: Partial<SearchState>) => {
  state = { ...state, ...patch };
  if (typeof window !== "undefined" && ("filters" in patch || "scope" in patch)) save();
  // Remembered for the weekly mail (src/lib/interest.ts).
  if (patch.filters) {
    const f = patch.filters;
    recordSearch({ scope: f.scope, region: f.region, type: f.type, beds: f.beds, max: f.max });
  }
  listeners.forEach((l) => l());
};

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function useSearch<T>(select: (s: SearchState) => T): T {
  return useSyncExternalStore(
    subscribe,
    () => select(state),
    () => select(initial),
  );
}

/**
 * Back on the homepage with the browser's back button (or forward): the search that was on
 * this page comes back. A new visit starts with the curated selection.
 */
export function restoreAfterBack() {
  if (typeof window === "undefined" || state.filters) return;
  try {
    const nav = performance.getEntriesByType("navigation")[0] as
      PerformanceNavigationTiming | undefined;
    if (nav?.type !== "back_forward") return;
    const saved = JSON.parse(sessionStorage.getItem(SAVED) ?? "null") as
      (Pick<SearchState, "scope" | "filters" | "query"> & { path: string }) | null;
    if (!saved?.filters || saved.path !== location.pathname) return;
    state = {
      ...state,
      scope: saved.scope,
      filters: saved.filters,
      query: saved.query,
      searchId: state.searchId + 1,
    };
    listeners.forEach((l) => l());
  } catch {
    // Nothing to restore.
  }
}

/** The current state outside React (e.g. to carry it over to the page in another language). */
export const searchSnapshot = () => state;

export const searchActions = {
  /** Put back a search carried over from the same page in another language. */
  restore(patch: Pick<SearchState, "scope" | "filters" | "query" | "message">) {
    set({ ...patch, searchId: state.searchId + 1 });
  },
  /** Run (or re-run) the search. Without text it reuses the last query. */
  run(text?: string, lockScope = false) {
    const query = text ?? state.query;
    const filters = query ? parseQuery(query, state.scope, lockScope) : { scope: state.scope };
    set({ query, filters, scope: filters.scope, searchId: state.searchId + 1 });
  },
  /** Search with filters chosen by hand (the filter panel under the AI search bar). */
  apply(filters: Filters) {
    set({ query: "", filters, scope: filters.scope, searchId: state.searchId + 1 });
  },
  /** Change destination; re-runs an active search so results follow. */
  setScope(scope: Scope) {
    set({ scope });
    if (!state.filters) return;
    // A clicked country wins over the country the search words point to.
    if (state.query) {
      searchActions.run(undefined, true);
      return;
    }
    // Filters chosen by hand: keep them for the new country (a region elsewhere is dropped).
    const { region, ...rest } = state.filters;
    const keepRegion = region && (scope === "both" || regionCountry(region) === scope);
    set({
      filters: { ...rest, scope, ...(keepRegion ? { region } : {}) },
      searchId: state.searchId + 1,
    });
  },
  /** Show the homes of one region (departure board), whatever words the search knows. */
  region(c: Scope, region: string) {
    set({
      scope: c,
      query: region,
      filters: { scope: c, region },
      searchId: state.searchId + 1,
    });
  },
  /** Change destination and drop back to the curated selection. */
  browse(scope: Scope) {
    set({ scope, filters: null, query: "", searchId: state.searchId + 1 });
  },
  removeFilter(key: FilterKey) {
    if (!state.filters) return;
    const filters = { ...state.filters };
    delete filters[key];
    if (key === "max") delete filters.around;
    // The place chip removed: search without the town as well (src/lib/places.ts).
    if (key === "region") delete filters.text;
    set({ filters });
  },
  setMessage(message: string) {
    set({ message });
  },
};
