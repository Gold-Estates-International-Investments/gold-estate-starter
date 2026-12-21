/**
 * Internal links in our own texts (Bruno, 14 Dec 2026), the way Google recommends them: few,
 * relevant, with a descriptive text, for the reader first. Rules:
 * - at most `max` links per text (blogs and guides 4, town texts 3) and one per paragraph;
 * - only the first time a name appears, never to the page itself, never to a page the text
 *   already links to;
 * - only in running text (paragraphs, list items, table cells), never in headings, existing
 *   links, captions, buttons or code;
 * - names that mean two different pages, short names and common words are left alone.
 * Property texts get no inline links (a fixed block of links does that on their page).
 */
export interface LinkTarget {
  /** The words as they appear in the text ("Jávea", "Costa Blanca Noord"). */
  term: string;
  path: string;
  /** Also match with other capitals ("Huis kopen in Spanje" at the start of a sentence). */
  ci?: boolean;
}

/** Common words that are also town names somewhere: never linked. */
const COMMON = new Set(
  [
    "golf",
    "centro",
    "centre",
    "playa",
    "marina",
    "puerto",
    "pueblo",
    "costa",
    "campo",
    "sierra",
    "montaña",
    "downtown",
    "palm",
    "villa",
    "villas",
    "spain",
    "spanje",
    "espagne",
    "españa",
  ].map((w) => w.toLowerCase()),
);

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Cleans a list: no short or common names, no name that means two pages; longest first. */
export function cleanTargets(list: LinkTarget[]): LinkTarget[] {
  const byTerm = new Map<string, Set<string>>();
  for (const t of list) {
    const term = t.term.trim();
    if (term.length < 4 || COMMON.has(term.toLowerCase())) continue;
    const set = byTerm.get(term) ?? new Set<string>();
    set.add(t.path);
    byTerm.set(term, set);
  }
  return [...byTerm.entries()]
    .filter(([, paths]) => paths.size === 1)
    .map(([term, paths]) => ({ term, path: [...paths][0]! }))
    .sort((a, b) => b.term.length - a.term.length || a.term.localeCompare(b.term));
}

const SKIP =
  /^(a|h[1-6]|figcaption|button|code|pre|script|style|summary|nav|label|select|option|title)$/;
const TEXT = /^(p|li|td|dd|blockquote)$/;

/** Paths the html already links to (own site only), without origin, query or slash at the end. */
export function linkedPaths(html: string): Set<string> {
  const out = new Set<string>();
  for (const m of html.matchAll(
    /href="(?:https?:\/\/(?:www\.)?gold-?estates\.(?:com|be))?(\/[^"#?]*)/gi,
  ))
    out.add(m[1]!.replace(/\/+$/, "") || "/");
  return out;
}

export function addLinks(
  html: string,
  targets: LinkTarget[],
  opts: { self?: string | null; max?: number } = {},
): { html: string; added: LinkTarget[] } {
  const max = opts.max ?? 4;
  const done = linkedPaths(html);
  if (opts.self) done.add(opts.self.replace(/\/+$/, ""));
  const todo = targets.filter((t) => !done.has(t.path));
  const added: LinkTarget[] = [];
  if (!todo.length || max <= 0) return { html, added };
  const parts = html.split(/(<[^>]+>)/);
  const stack: string[] = [];
  let skip = 0;
  let inText = 0;
  let paragraphUsed = false;
  for (let i = 0; i < parts.length && added.length < max; i++) {
    const part = parts[i]!;
    if (part.startsWith("<")) {
      const m = part.match(/^<\s*(\/)?\s*([a-zA-Z0-9]+)/);
      if (!m || /\/>$/.test(part) || /^<!/.test(part)) continue;
      const name = m[2]!.toLowerCase();
      if (/^(br|img|hr|input|meta|link|source|wbr)$/.test(name)) continue;
      if (m[1]) {
        const at = stack.lastIndexOf(name);
        if (at >= 0) {
          for (const n of stack.splice(at)) {
            if (SKIP.test(n)) skip--;
            if (TEXT.test(n)) inText--;
          }
        }
        if (TEXT.test(name)) paragraphUsed = false;
      } else {
        stack.push(name);
        if (SKIP.test(name)) skip++;
        if (TEXT.test(name)) {
          inText++;
          paragraphUsed = false;
        }
      }
      continue;
    }
    if (skip > 0 || inText <= 0 || paragraphUsed || !part.trim()) continue;
    for (const t of todo) {
      if (added.some((a) => a.path === t.path)) continue;
      const re = new RegExp(
        `(?<![\\p{L}\\p{N}&;])${esc(t.term)}(?![\\p{L}\\p{N}])`,
        t.ci ? "iu" : "u",
      );
      const hit = re.exec(part);
      if (!hit) continue;
      parts[i] =
        part.slice(0, hit.index) +
        `<a href="${t.path}">${hit[0]}</a>` +
        part.slice(hit.index + hit[0].length);
      added.push(t);
      paragraphUsed = true;
      break;
    }
  }
  return { html: added.length ? parts.join("") : html, added };
}
