/**
 * The editorial blocks of a town page (db/pms/089 area_texts.blocks), shared by the site
 * (src/components/areas/area-page.tsx), the PMS screen "Gemeenten" and the nightly writer
 * (scripts/pms-import/area-texts.mjs). Plain text only: the site adds the markup.
 */
export interface AreaBlocks {
  /** 2 short paragraphs at the top of the page (replaces the text in src/data/areas). */
  intro: string[];
  /** For Google, max. 155 characters. */
  meta_description: string;
  /** Location and atmosphere. */
  location: string[];
  /** Getting there: airports, cities, roads (only checked distances). */
  access: string[];
  advantages: string[];
  watchouts: string[];
  /** Buyer profiles it suits, and those it does not. */
  suited: string[];
  not_suited: string[];
  faq: Array<{ q: string; a: string }>;
  /** For the editor only, never on the site: what to check before approving. */
  check?: string[];
}

export const AREA_TEXT_LOCALES = ["nl-be", "nl", "en", "fr", "es", "de", "pl"] as const;
export type AreaTextLocale = (typeof AREA_TEXT_LOCALES)[number];

const strs = (v: unknown, max = 12): string[] =>
  Array.isArray(v)
    ? v
        .map((x) => String(x ?? "").trim())
        .filter(Boolean)
        .slice(0, max)
    : [];

/** Cleans what comes out of the database (an editor may have left fields empty). */
export function normalizeBlocks(v: unknown): AreaBlocks {
  const o = (v && typeof v === "object" ? v : {}) as Partial<Record<keyof AreaBlocks, unknown>>;
  return {
    intro: strs(o.intro, 4),
    meta_description: String(o.meta_description ?? "").trim(),
    location: strs(o.location, 4),
    access: strs(o.access, 4),
    advantages: strs(o.advantages, 8),
    watchouts: strs(o.watchouts, 8),
    suited: strs(o.suited, 6),
    not_suited: strs(o.not_suited, 6),
    faq: Array.isArray(o.faq)
      ? (o.faq as Array<{ q?: unknown; a?: unknown }>)
          .map((f) => ({ q: String(f?.q ?? "").trim(), a: String(f?.a ?? "").trim() }))
          .filter((f) => f.q && f.a)
          .slice(0, 8)
      : [],
    check: strs(o.check, 12),
  };
}

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The intro paragraphs as the HTML the page already renders for src/data/areas texts. */
export const introHtml = (b: AreaBlocks) => b.intro.map((p) => `<p>${esc(p)}</p>`).join("");
