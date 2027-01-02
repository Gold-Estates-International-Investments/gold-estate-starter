/**
 * The call to action of a blog article (db/pms/070): the adviser's question in the reader's
 * language, the text the form starts with, the country, and three homes from the place the
 * article is about. Without a stored question the page uses a general one per country.
 */
import type { Listing } from "@/data/gold-estates";
import { memo } from "./memo.server";
import { searchListings } from "./listings.server";

export interface ArticleCta {
  question: string | null;
  prefill: string | null;
  country: "es" | "ae" | "both";
  place: string | null;
  homes: Listing[];
  /** What the article is about (db/pms/079): places and regions for the property alert. */
  places: string[];
  regions: string[];
  kind: "regio" | "kopen" | "investeren" | "levensstijl";
  /** For "kopen": the buying and the costs guide of the country, in the page language. */
  guides: Array<{ title: string; href: string }>;
  /** The country's buying guide with a PDF, offered as a free download in every article
   *  (17 Dec 2026: more leads from the blog traffic); null when there is no PDF. */
  pdfGuide?: { id: number; pdf: string[]; title: string } | null;
  /** The pillar guides of the country (Dutch pages only), linked high in every article so
   *  Google sees which page answers the main search terms (21 Dec 2026). */
  pillars?: Array<{ title: string; href: string }>;
}

interface TargetRow {
  country: "es" | "ae" | "both";
  places: string[];
  regions: string[];
  kind: ArticleCta["kind"];
}

/** The buying and the costs guide per country (src/lib/guides.server.ts ids). */
const GUIDE_IDS: Record<"es" | "ae", number[]> = { es: [1307, 1308], ae: [1311, 1312] };

interface CtaRow {
  locale: string;
  question: string;
  prefill: string | null;
  country: "es" | "ae" | "both";
  place: string | null;
}

async function rest<T>(path: string): Promise<T> {
  const url = process.env["SUPABASE_URL"] ?? (import.meta.env["VITE_SUPABASE_URL"] as string);
  const key =
    process.env["SUPABASE_PUBLISHABLE_KEY"] ??
    (import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] as string);
  const res = await fetch(`${url}/rest/v1/${path}`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) throw new Error(`blog_cta ${res.status}`);
  return (await res.json()) as T;
}

/** Articles about Dubai, when no question is stored yet (title and text). */
const DUBAI = /dubai|dubaï|dubái|dubaju|emirat|uae\b|abu dhabi|golden visa/i;

export async function articleCta(urlId: number, lang: string, title: string): Promise<ArticleCta> {
  const column = urlId >= 1000 ? "id" : "legacy_id";
  const rows = await memo(`blogcta:${urlId}`, 10 * 60_000, async () => {
    try {
      const r = await rest<Array<{ blog_cta: CtaRow[] }>>(
        `blog_posts?select=blog_cta(locale,question,prefill,country,place)&${column}=eq.${urlId}&limit=1`,
      );
      return r[0]?.blog_cta ?? [];
    } catch {
      return [] as CtaRow[]; // before 070
    }
  });
  const target = await memo(`blogtarget:${urlId}`, 10 * 60_000, async () => {
    try {
      const r = await rest<Array<{ blog_targets: TargetRow | TargetRow[] | null }>>(
        `blog_posts?select=blog_targets(country,places,regions,kind)&${column}=eq.${urlId}&limit=1`,
      );
      const t = r[0]?.blog_targets;
      return (Array.isArray(t) ? t[0] : t) ?? null;
    } catch {
      return null; // before 079
    }
  });
  const want = lang === "fr-be" ? "fr" : lang;
  const row =
    rows.find((r) => r.locale === want) ??
    (want === "nl-be" ? rows.find((r) => r.locale === "nl") : undefined) ??
    rows.find((r) => r.locale === "en") ??
    rows[0];
  const country = target?.country ?? row?.country ?? (DUBAI.test(title) ? "ae" : "es");
  const place = target?.places[0] ?? row?.place ?? null;
  const places = target?.places.length ? target.places : place ? [place] : [];
  const base = {
    locale: want === "nl-be" ? "nl-be" : want,
    sort: "match" as const,
    page: 1,
    pageSize: 6,
  };
  let homes: Listing[] = [];
  try {
    const country2 = country === "both" ? undefined : country;
    const add = (list: Listing[]) => {
      for (const h of list)
        if (homes.length < 6 && !homes.some((x) => x.id === h.id)) homes.push(h);
    };
    // 3 to 6 homes: from the article's places (or nearby), then its regions, then featured.
    for (const p of places.slice(0, 3)) {
      if (homes.length >= 6) break;
      add((await searchListings({ ...base, country: country2, text: p })).items.slice(0, 3));
    }
    for (const r of target?.regions ?? []) {
      if (homes.length >= 3) break;
      add((await searchListings({ ...base, country: country2, text: r })).items);
    }
    if (!places.length) add((await searchListings({ ...base, country: country2 })).items);
    if (homes.length < 3)
      add((await searchListings({ ...base, country: country2, featuredOnly: true })).items);
  } catch {
    homes = [];
  }
  return {
    question: row && row.locale.slice(0, 2) === want.slice(0, 2) ? row.question : null,
    prefill: row && row.locale.slice(0, 2) === want.slice(0, 2) ? row.prefill : null,
    country,
    place,
    homes,
    places,
    regions: target?.regions ?? [],
    kind: target?.kind ?? (country === "ae" ? "investeren" : place ? "regio" : "levensstijl"),
    guides: await kopenGuides(country === "ae" ? "ae" : "es", want),
    pdfGuide: await pdfGuide(country === "ae" ? "ae" : "es", want),
    pillars: await pillarGuides(country, want, [title, ...places, ...(target?.regions ?? [])]),
  };
}

/** The published pillar guides (cover guides/pillar-<key>.jpg) of the article's country. */
async function pillarGuides(country: "es" | "ae" | "both", lang: string, about: string[] = []) {
  if (lang !== "nl" && lang !== "nl-be") return [];
  try {
    const [{ guidesIndex }, { guidePath }] = await Promise.all([
      import("./guides.server"),
      import("@/i18n"),
    ]);
    // The pillars about the article's places or regions first (2 Jan 2027: with 20+ pillars,
    // always linking the first four left the newer ones without links from the blog).
    const fold = (x: string) =>
      x
        .toLowerCase()
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "");
    const hint = fold(about.join(" "));
    const out: Array<{ title: string; href: string; ae: boolean; score: number }> = [];
    for (const g of await guidesIndex()) {
      const key = /\/guides\/pillar-([a-z-]+)\./.exec(g.image)?.[1];
      if (!key) continue;
      const ae = key.includes("dubai");
      if (country !== "both" && ae !== (country === "ae")) continue;
      const text = g.text[lang] ?? g.text[lang === "nl" ? "nl-be" : "nl"];
      const generic = new Set([
        "huis",
        "kopen",
        "appartement",
        "spanje",
        "dubai",
        "in",
        "aan",
        "zee",
      ]);
      const score = key
        .split("-")
        .filter((w) => w.length > 3 && !generic.has(w))
        .reduce((n, w) => n + (hint.includes(w) ? 1 : 0), 0);
      if (text) out.push({ title: text.title, href: guidePath(lang, text.slug), ae, score });
    }
    return out
      .map((x, i) => ({ ...x, i }))
      .sort((a, b) => b.score - a.score || a.i - b.i)
      .slice(0, 4)
      .map(({ title, href }) => ({ title, href }));
  } catch {
    return [];
  }
}

/** The first of the country's buying and costs guides that has a PDF, for the download box. */
async function pdfGuide(country: "es" | "ae", lang: string) {
  try {
    const { guidesIndex, guideLocale } = await import("./guides.server");
    const all = await guidesIndex();
    const g = GUIDE_IDS[country]
      .map((id) => all.find((x) => x.id === id))
      .find((x) => x && x.pdf.length > 0);
    if (!g) return null;
    const l = guideLocale(g.text, lang as Parameters<typeof guideLocale>[1]);
    const title = l ? g.text[l]?.title : undefined;
    return title ? { id: g.id, pdf: g.pdf, title } : null;
  } catch {
    return null;
  }
}

/** The buying and the costs guide of a country, as title and link in the page language. */
async function kopenGuides(country: "es" | "ae", lang: string) {
  try {
    const [{ guidesIndex, guideLocale }, { guidePath }] = await Promise.all([
      import("./guides.server"),
      import("@/i18n"),
    ]);
    const all = await guidesIndex();
    const code = (lang === "fr" || lang === "nl" ? lang : lang) as Parameters<typeof guidePath>[0];
    return GUIDE_IDS[country]
      .map((id) => all.find((g) => g.id === id))
      .filter((g): g is NonNullable<typeof g> => !!g)
      .map((g) => {
        const l = guideLocale(g.text, code)!;
        return { title: g.text[l]!.title, href: guidePath(code, g.text[l]!.slug) };
      });
  } catch {
    return [];
  }
}
