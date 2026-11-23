/**
 * Keeps the visitor's place when they switch language. A language link loads the page anew in
 * the other language, which would land them back on the hero. Before leaving we note which
 * section is at the top of the screen (and how far into it), plus the search on the homepage;
 * the new page puts both back. Texts differ in length per language, so the place is kept per
 * section rather than in pixels.
 */
import { searchActions, searchSnapshot, type SearchState } from "./search-store";

const KEY = "ge-lang-handoff";
/** A handoff older than this is ignored (e.g. the visitor left and came back later). */
const MAX_AGE = 30_000;

interface Handoff {
  path: string;
  section: number;
  id: string;
  fraction: number;
  /** Page scrolled to the very top: nothing to restore. */
  top: boolean;
  search: Pick<SearchState, "scope" | "filters" | "query" | "message">;
  at: number;
}

/** The blocks the place is measured against, in page order. */
const blocks = () =>
  Array.from(document.querySelectorAll<HTMLElement>("section, footer")).filter(
    (el) => !el.parentElement?.closest("section, footer"),
  );

/** Called from a language link just before the browser follows it. */
export function saveLanguageHandoff(href: string) {
  try {
    const list = blocks();
    const y = window.scrollY;
    let section = -1;
    list.forEach((el, i) => {
      if (el.getBoundingClientRect().top <= 1) section = i;
    });
    const el = list[section];
    let fraction = 0;
    if (el) {
      const r = el.getBoundingClientRect();
      fraction = r.height > 0 ? Math.min(1, -r.top / r.height) : 0;
    }
    const s = searchSnapshot();
    const handoff: Handoff = {
      path: new URL(href, location.href).pathname,
      section,
      id: el?.id ?? "",
      fraction,
      top: y < 4,
      search: { scope: s.scope, filters: s.filters, query: s.query, message: s.message },
      at: Date.now(),
    };
    sessionStorage.setItem(KEY, JSON.stringify(handoff));
  } catch {
    // Storage blocked: the new page simply opens at the top.
  }
}

/** Called once when a page mounts: put the visitor back where they were. */
export function restoreLanguageHandoff() {
  let h: Handoff | null = null;
  try {
    const raw = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    h = raw ? (JSON.parse(raw) as Handoff) : null;
  } catch {
    return;
  }
  if (!h || Date.now() - h.at > MAX_AGE || h.path !== location.pathname || location.hash) return;

  const { scope, filters, query, message } = h.search;
  if (filters || message || scope !== "both")
    searchActions.restore({ scope, filters, query, message });
  if (h.top || h.section < 0) return;
  const handoff = h;

  // Stop following the layout as soon as the visitor scrolls themselves.
  let stopped = false;
  const stop = () => (stopped = true);
  const events = ["wheel", "touchstart", "keydown", "pointerdown"] as const;
  events.forEach((e) => window.addEventListener(e, stop, { passive: true, once: true }));

  const place = () => {
    if (stopped) return;
    const list = blocks();
    const el = (handoff.id && document.getElementById(handoff.id)) || list[handoff.section];
    if (!el) return;
    const r = el.getBoundingClientRect();
    window.scrollTo({
      top: r.top + window.scrollY + r.height * handoff.fraction,
      behavior: "instant",
    });
  };

  // Again after results, fonts and images have settled, as long as the visitor hasn't scrolled.
  requestAnimationFrame(() => requestAnimationFrame(place));
  [150, 400, 900].forEach((ms) => setTimeout(place, ms));
  document.fonts?.ready.then(place).catch(() => {});
  if (document.readyState !== "complete") window.addEventListener("load", place, { once: true });
  setTimeout(() => {
    stop();
    events.forEach((e) => window.removeEventListener(e, stop));
  }, 5000);
}
