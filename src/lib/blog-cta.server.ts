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
}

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
  const rows = await memo(`blogcta:${urlId}`, 10 * 60_000, async () => {
    try {
      const column = urlId >= 1000 ? "id" : "legacy_id";
      const r = await rest<Array<{ blog_cta: CtaRow[] }>>(
        `blog_posts?select=blog_cta(locale,question,prefill,country,place)&${column}=eq.${urlId}&limit=1`,
      );
      return r[0]?.blog_cta ?? [];
    } catch {
      return [] as CtaRow[]; // before 070
    }
  });
  const want = lang === "fr-be" ? "fr" : lang;
  const row =
    rows.find((r) => r.locale === want) ??
    (want === "nl-be" ? rows.find((r) => r.locale === "nl") : undefined) ??
    rows.find((r) => r.locale === "en") ??
    rows[0];
  const country = row?.country ?? (DUBAI.test(title) ? "ae" : "es");
  const place = row?.place ?? null;
  const base = {
    locale: want === "nl-be" ? "nl-be" : want,
    sort: "match" as const,
    page: 1,
    pageSize: 3,
  };
  let homes: Listing[] = [];
  try {
    const country2 = country === "both" ? undefined : country;
    const near = await searchListings({ ...base, country: country2, text: place ?? undefined });
    homes = near.items;
    if (homes.length < 3 && place) {
      const more = await searchListings({ ...base, country: country2, featuredOnly: true });
      homes = [...homes, ...more.items.filter((h) => !homes.some((x) => x.id === h.id))].slice(
        0,
        3,
      );
    }
  } catch {
    homes = [];
  }
  return {
    question: row && row.locale.slice(0, 2) === want.slice(0, 2) ? row.question : null,
    prefill: row && row.locale.slice(0, 2) === want.slice(0, 2) ? row.prefill : null,
    country,
    place,
    homes,
  };
}
