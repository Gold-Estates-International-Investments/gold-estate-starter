/**
 * What a visitor looks at and searches for, kept in their own browser (localStorage) and sent
 * along when they send a form. The weekly mail (src/lib/weekly-mail.server.ts) uses it to pick
 * homes that match. Links in that mail carry ?gv=<visitor id>: from then on what they look at
 * is also sent to /api/mail/track, so the next mail follows their search. Mentioned in the
 * privacy policy. At most the last 30 homes and 10 searches are kept.
 */
import { airportShown } from "./airport";
import { xmsJourneySnapshot } from "./xms-journey";

const KEY = "ge.interest.v1";
const VISITOR = "ge.visitor.v1";

/** The visitor id from a weekly mail link (kept in the browser, removed from the address bar). */
function visitor(): string | null {
  try {
    const url = new URL(location.href);
    const fromLink = url.searchParams.get("gv");
    if (fromLink && /^[0-9a-f-]{36}$/i.test(fromLink)) {
      localStorage.setItem(VISITOR, fromLink);
      url.searchParams.delete("gv");
      history.replaceState(history.state, "", url.pathname + url.search + url.hash);
    }
    return localStorage.getItem(VISITOR);
  } catch {
    return null;
  }
}

/** After a form: the server's visitor id, so this browser keeps the profile up to date. */
export function rememberVisitor(id: unknown) {
  try {
    if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) return;
    const known = localStorage.getItem(VISITOR) === id;
    localStorage.setItem(VISITOR, id);
    // A browser that did not know this person yet (new device, history wiped): the
    // favourites saved earlier come back right after the form.
    if (!known) void restoreFromServer(id, false);
  } catch {
    // Storage blocked.
  }
}

async function restoreFromServer(v: string, openPanel: boolean) {
  try {
    const res = await fetch(`/api/mail/me?v=${encodeURIComponent(v)}`);
    const data = (await res.json()) as { favorites?: unknown[] };
    const fav = await import("./favorites");
    if (data.favorites?.length) fav.restoreFavorites(data.favorites);
    if (openPanel) fav.favoritesPanel.open();
  } catch {
    // Offline: nothing restored.
  }
}

/**
 * On every page load: arrived through a mail link (?gv=…)? Then the favourites saved for this
 * person come back in this browser (any device, no login), and ?fav=1 opens the panel.
 */
export async function initVisitor() {
  if (typeof window === "undefined") return;
  const url = new URL(location.href);
  const fromLink = url.searchParams.get("gv");
  const openFav = url.searchParams.get("fav") === "1";
  // Came through a link in one of our mails: that mail counts as "clicked" (PMS → E-mail).
  const mailKey = url.searchParams.get("gm");
  if (mailKey && /^[0-9a-f-]{36}$/i.test(mailKey))
    try {
      navigator.sendBeacon(
        "/api/mail/event",
        new Blob([JSON.stringify({ m: mailKey, path: url.pathname })], {
          type: "application/json",
        }),
      );
    } catch {
      // Blocked: not counted.
    }
  if (openFav || mailKey) {
    url.searchParams.delete("fav");
    url.searchParams.delete("gm");
    history.replaceState(history.state, "", url.pathname + url.search + url.hash);
  }
  const v = visitor();
  if (!v || !fromLink) return;
  await restoreFromServer(v, openFav);
}

let pending: Store = { views: [], searches: [] };
let pendingFavorites: unknown[] | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;
/** Sends what was looked at to the profile of a weekly-mail visitor (bundled, a few seconds later). */
/** The favourites changed: saved for this person too (when known), for their other devices. */
export function syncFavorites(list: unknown[]) {
  if (typeof window === "undefined" || !visitor()) return;
  pendingFavorites = list;
  sync({});
}

function sync(add: Partial<Store>) {
  const v = visitor();
  if (!v) return;
  pending.views.push(...(add.views ?? []));
  pending.searches.push(...(add.searches ?? []));
  clearTimeout(timer);
  timer = setTimeout(() => {
    const strip = <T extends { at: number }>({ at: _at, ...x }: T) => x;
    const body = JSON.stringify({
      v,
      views: pending.views.slice(-30).map(strip),
      searches: pending.searches.slice(-10).map(strip),
      ...(pendingFavorites ? { favorites: pendingFavorites.slice(0, 100) } : {}),
    });
    pending = { views: [], searches: [] };
    pendingFavorites = undefined;
    try {
      navigator.sendBeacon("/api/mail/track", new Blob([body], { type: "application/json" }));
    } catch {
      // Offline or blocked: the next form or visit catches up.
    }
  }, 4000);
}

interface View {
  ref: string;
  c?: "es" | "ae";
  region?: string;
  type?: string;
  price?: number;
  beds?: number;
  at: number;
}
interface SearchRec {
  scope?: string | undefined;
  region?: string | undefined;
  type?: string | undefined;
  beds?: number | undefined;
  max?: number | undefined;
  at: number;
}
interface Store {
  views: View[];
  searches: SearchRec[];
}

function read(): Store {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as Store | null;
    return { views: s?.views ?? [], searches: s?.searches ?? [] };
  } catch {
    return { views: [], searches: [] };
  }
}
function write(s: Store) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // Storage blocked: nothing is remembered.
  }
}

/** A home page was opened. */
export function recordView(v: Omit<View, "at">) {
  if (typeof window === "undefined" || !v.ref) return;
  const s = read();
  const view = { ...v, at: Date.now() };
  s.views = [...s.views.filter((x) => x.ref !== v.ref), view].slice(-30);
  write(s);
  sync({ views: [view] });
}

/** A search or a set of filters was used. */
export function recordSearch(f: Omit<SearchRec, "at">) {
  if (typeof window === "undefined") return;
  if (!f.region && !f.type && !f.beds && !f.max && (!f.scope || f.scope === "both")) return;
  const s = read();
  const key = JSON.stringify(f);
  s.searches = [
    ...s.searches.filter(({ at: _at, ...x }) => JSON.stringify(x) !== key),
    { ...f, at: Date.now() },
  ].slice(-10);
  write(s);
  sync({ searches: [{ ...f, at: Date.now() }] });
}

/** Sent with every form. */
export function interestSnapshot() {
  if (typeof window === "undefined") return undefined;
  const s = read();
  return {
    views: s.views.map(({ at: _at, ...v }) => v),
    searches: s.searches.map(({ at: _at, ...x }) => x),
  };
}

/** For sendLead: what the visitor looked at and searched for (always sent with a form). */
export function behaviourFields() {
  // Departure airport shown on the board, or chosen by the visitor (src/lib/airport.ts).
  const airport = airportShown();
  // XMS Messenger journey: what was viewed, where they came from (stap 4a, src/lib/xms-journey.ts).
  return {
    behaviour: interestSnapshot(),
    ...(airport ? { airport } : {}),
    journey: xmsJourneySnapshot(),
  };
}
