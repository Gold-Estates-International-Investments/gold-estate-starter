/**
 * What a visitor looks at and searches for, kept in their own browser (localStorage) and sent
 * along when they send a form with "send me new homes every week" ticked. The weekly mail
 * (src/lib/weekly-mail.server.ts) uses it to pick homes that match. Mentioned in the privacy
 * policy. At most the last 30 homes and 10 searches are kept.
 */
const KEY = "ge.interest.v1";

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
  s.views = [...s.views.filter((x) => x.ref !== v.ref), { ...v, at: Date.now() }].slice(-30);
  write(s);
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
}

/** Sent with a form when the weekly box is ticked. */
export function interestSnapshot() {
  if (typeof window === "undefined") return undefined;
  const s = read();
  return {
    views: s.views.map(({ at: _at, ...v }) => v),
    searches: s.searches.map(({ at: _at, ...x }) => x),
  };
}

/** For sendLead: the weekly opt-in and, when ticked, what the visitor looked at. */
export function weeklyFields(form: HTMLFormElement) {
  const box = form.querySelector<HTMLInputElement>('input[name="weekly"]');
  if (!box?.checked) return {};
  return { weekly: true, behaviour: interestSnapshot() };
}
