/**
 * Sitemaps for search engines: /sitemap.xml (index) → /sitemaps/pages.xml, /sitemaps/blog.xml
 * and /sitemaps/homes-<language>.xml (one per language; each well under the 50,000 limit).
 */
import { areasPath, REGIONS, regionPath, townPath, typePath } from "./areas";
import { postPath, postVersions, twinsFor } from "@/data/blog";
import {
  blogPath,
  contentLocale,
  listingsPath,
  projectPath,
  projectsPath,
  guidePath,
  guidesPath,
  legalPath,
  privacyPath,
  locales,
  localeHome,
  propertyPath,
  type Locale,
} from "@/i18n";
import { blogIndex } from "./blog-db.server";
import { siteProjects } from "./projects.server";
import { memo } from "./memo.server";
import { abs, hreflangsFor } from "./seo";

const doc = (body: string) => `<?xml version="1.0" encoding="UTF-8"?>\n${body}`;
const xml = (body: string) => respond(doc(body));
const respond = (text: string, extra: Record<string, string> = {}) =>
  new Response(text, {
    headers: {
      "content-type": "application/xml; charset=utf-8",
      "cache-control": "public, max-age=3600, s-maxage=3600",
      ...extra,
    },
  });

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

type Alt = { hreflang: string; href: string };
type Entry = { loc: string; lastmod?: string | null; alts?: Alt[] };

const urlset = (entries: Entry[]) =>
  doc(
    `<!-- fixed-urls -->\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${entries
      .map(
        (e) =>
          `<url><loc>${esc(abs(e.loc))}</loc>${e.lastmod ? `<lastmod>${e.lastmod.slice(0, 10)}</lastmod>` : ""}${(
            e.alts ?? []
          )
            .map(
              (x) =>
                `<xhtml:link rel="alternate" hreflang="${x.hreflang}" href="${esc(abs(x.href))}"/>`,
            )
            .join("")}</url>`,
      )
      .join("\n")}\n</urlset>`,
  );

/**
 * The language versions of one page, as in the page itself (src/lib/seo.ts languageLinks):
 * every version, each hreflang code, plus x-default (English when there is one).
 */
function alternates(codes: readonly Locale[], pathFor: (c: Locale) => string): Alt[] {
  const xDefault = codes.includes("en") ? "en" : codes[0];
  return [
    ...codes.flatMap((c) => hreflangsFor(c).map((hreflang) => ({ hreflang, href: pathFor(c) }))),
    ...(xDefault ? [{ hreflang: "x-default", href: pathFor(xDefault) }] : []),
  ];
}

/** One entry per language version, each listing all versions. */
function group(codes: readonly Locale[], pathFor: (c: Locale) => string, lastmod?: string | null) {
  const alts = alternates(codes, pathFor);
  return codes.map((c) => ({ loc: pathFor(c), ...(lastmod ? { lastmod } : {}), alts }));
}

const ALL = () => locales.map((l) => l.code);

export function sitemapIndex() {
  const files = NAMES();
  return xml(
    `<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${files
      .map((f) => `<sitemap><loc>${abs(`/sitemaps/${f}.xml`)}</loc></sitemap>`)
      .join("\n")}\n</sitemapindex>`,
  );
}

function dbConfig() {
  return {
    url: process.env["SUPABASE_URL"] ?? (import.meta.env["VITE_SUPABASE_URL"] as string),
    key:
      process.env["SUPABASE_PUBLISHABLE_KEY"] ??
      (import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] as string),
  };
}

type HomeRow = { reference: string; updated_at: string | null; titles: Record<string, string> };

async function rpc<T>(
  name: string,
  body: unknown,
): Promise<{ ok: boolean; status: number; rows: T[] }> {
  const { url, key } = dbConfig();
  const res = await fetch(`${url}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) return { ok: false, status: res.status, rows: [] };
  return { ok: true, status: res.status, rows: (await res.json()) as T[] };
}

/**
 * Every published home, 1000 per request, paged by id (db/pms/048_sitemap_fast.sql). Kept in
 * memory for an hour, so the seven language sitemaps share one read. Before 048 the old
 * function is used.
 */
function allHomes(): Promise<HomeRow[]> {
  return memo("sitemapHomes", 60 * 60_000, async () => {
    const out: HomeRow[] = [];
    let after = 0;
    for (let i = 0; i < 120; i++) {
      const r = await rpc<HomeRow & { id: number }>("sitemap_properties_after", {
        _after_id: after,
        _limit: 500,
      });
      if (!r.ok && r.status === 404 && i === 0) return oldAllHomes();
      if (!r.ok) throw new Error(`sitemap_properties_after ${r.status}`);
      out.push(...r.rows);
      if (r.rows.length < 500) break;
      after = r.rows[r.rows.length - 1]!.id;
    }
    return out;
  });
}

async function oldAllHomes(): Promise<HomeRow[]> {
  const out: HomeRow[] = [];
  for (let offset = 0; offset < 50_000; offset += 1000) {
    const r = await rpc<HomeRow>("sitemap_properties", { _offset: offset, _limit: 1000 });
    if (!r.ok) throw new Error(`sitemap_properties ${r.status}`);
    out.push(...r.rows);
    if (r.rows.length < 1000) break;
  }
  return out;
}

/** Builds one sitemap (XML text), or null for an unknown name. */
async function buildSitemap(name: string): Promise<string | null> {
  if (name === "pages") {
    const pages = [
      localeHome,
      listingsPath,
      blogPath,
      projectsPath,
      guidesPath,
      legalPath,
      privacyPath,
      areasPath,
    ];
    return urlset(pages.flatMap((pathFor) => group(ALL(), pathFor)));
  }
  if (name === "areas") {
    // Region and town pages (src/components/areas), in every language.
    const { areaTownsForSitemap, areaTypesForSitemap } = await import("./areas.server");
    const { liveGuides } = await import("./rubrics.server");
    const { MIN_GUIDES, RUBRICS, placePath, rubricPath } = await import("./rubrics");
    type Rubric = (typeof RUBRICS)[number];
    const { townSlug } = await import("./areas");
    const { partnersIndex } = await import("./partners.server");
    const { partnerLocale, partnerPath } = await import("./partner-paths");
    const [towns, types, partners, guides] = await Promise.all([
      areaTownsForSitemap(),
      areaTypesForSitemap(),
      partnersIndex(),
      liveGuides(),
    ]);
    // Guide pages per place (db/pms/098), by town slug; a town list ("Hotels in Calpe") only
    // once enough of its places have a page of their own (rubric-page.tsx, noindex before).
    const byTown = new Map<string, typeof guides>();
    for (const g of guides) {
      if (!(RUBRICS as readonly string[]).includes(g.rubric)) continue;
      const k = townSlug(g.town);
      byTown.set(k, [...(byTown.get(k) ?? []), g]);
    }
    return urlset([
      // Partner pages: each in its own language only.
      ...partners.flatMap((p) => group([partnerLocale(p)], (c) => partnerPath(c, p.slug))),
      ...REGIONS.flatMap((r) => group(ALL(), (c) => regionPath(c, r))),
      ...towns.flatMap((x) => group(ALL(), (c) => townPath(c, x.region, x.name))),
      ...types.flatMap((x) => group(ALL(), (c) => typePath(c, x.region, x.name, x.type))),
      ...towns.flatMap((x) => {
        const list = byTown.get(townSlug(x.name)) ?? [];
        const pages = list.flatMap((g) =>
          group(
            ALL().filter((c) => g.locales.includes(contentLocale(c))),
            (c) => placePath(c, x.region, x.name, g.rubric as Rubric, g.slug),
          ),
        );
        const lists = [...new Set(list.map((g) => g.rubric as Rubric))]
          .filter((k) => list.filter((g) => g.rubric === k).length >= MIN_GUIDES)
          .flatMap((k) => group(ALL(), (c) => rubricPath(c, x.region, x.name, k)));
        return [...lists, ...pages];
      }),
    ]);
  }
  if (name === "guides") {
    const { guidesIndex } = await import("./guides.server");
    const list = await guidesIndex();
    // A guide only in the languages it is written in (fr-be uses the French text).
    return urlset(
      list.flatMap((g) => {
        const codes = ALL().filter((c) => g.text[contentLocale(c)]);
        return group(codes, (c) => guidePath(c, g.text[contentLocale(c)]!.slug));
      }),
    );
  }
  if (name === "projects") {
    const list = await siteProjects("en");
    return urlset(
      list.flatMap((p) =>
        // slug_i18n holds the fixed "<key>/<keywords>" per language (projects.server.ts).
        group(ALL(), (c) =>
          projectPath(c, p.slug_i18n[contentLocale(c)] ?? p.slug_i18n["en"] ?? p.slug),
        ),
      ),
    );
  }
  if (name === "blog") {
    const posts = (await blogIndex()) ?? [];
    // Twins (the same article under another number) 301 to the original: left out.
    return urlset(
      posts.flatMap((p) =>
        group(
          postVersions(p).filter((c) => !twinsFor(posts, c).has(p.id)),
          (c) => postPath(c, p),
          p.date,
        ),
      ),
    );
  }
  const code = name.match(/^homes-([a-z-]+)$/)?.[1] as Locale | undefined;
  if (code && locales.some((l) => l.code === code)) {
    const { propertyUrlMap } = await import("./property-urls.server");
    const [homes, ...maps] = await Promise.all([
      allHomes(),
      ...ALL().map((c) => propertyUrlMap(c)),
    ]);
    const words = new Map(ALL().map((c, i) => [c, maps[i]!]));
    // No keywords at all (db/pms/089 not run yet, or the database did not answer): keep the
    // stored copy rather than store an empty sitemap.
    if (homes.length && !Object.keys(words.get(code) ?? {}).length)
      throw new Error(`No fixed addresses for ${code}`);
    // The fixed address of every home (db/pms/089): reference + stored keywords, never a title.
    const pathFor = (h: HomeRow) => (c: Locale) =>
      propertyPath(c, h.reference, words.get(c)?.[h.reference.toUpperCase()] ?? null);
    // This language's address of every home, with all its language versions.
    // A home without keywords yet (before db/pms/089, or the list is still refreshing) would get
    // an address without words, which 301s: it joins the sitemap once its keywords are there.
    return urlset(
      homes
        .filter((h) => !!words.get(code)?.[h.reference.toUpperCase()])
        .map((h) => ({
          loc: pathFor(h)(code),
          lastmod: h.updated_at,
          alts: alternates(ALL(), pathFor(h)),
        })),
    );
  }
  return null;
}

/** All sitemap names (as in /sitemap.xml). */
const NAMES = () => [
  "pages",
  "areas",
  "projects",
  "guides",
  "blog",
  ...locales.map((l) => `homes-${l.code}`),
];

async function cached(name: string): Promise<{ xml: string; built_at: string } | null> {
  const { url, key } = dbConfig();
  try {
    const res = await fetch(
      `${url}/rest/v1/sitemap_files?select=xml,built_at&name=eq.${encodeURIComponent(name)}`,
      {
        headers: { apikey: key, Authorization: `Bearer ${key}` },
        signal: AbortSignal.timeout(10_000),
      },
    );
    if (!res.ok) return null; // before db/pms/049
    const rows = (await res.json()) as Array<{ xml: string; built_at: string }>;
    return rows[0] ?? null;
  } catch {
    return null;
  }
}

async function store(name: string, text: string) {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
    await db.from("sitemap_files").upsert({
      name,
      xml: text,
      urls: (text.match(/<url>/g) ?? []).length,
      built_at: new Date().toISOString(),
    });
  } catch (err) {
    console.error("sitemap store failed", err);
  }
}

/**
 * Stored copies without this mark were made before the fixed addresses (db/pms/089) and still
 * list the old title addresses: they are rebuilt at once.
 */
const FIXED_URLS_MARK = "<!-- fixed-urls -->";

/**
 * One sitemap for /sitemaps/<name>.xml. Served from the stored copy (db/pms/049), so Google
 * never waits for the database; rebuilt by the nightly import (refreshSitemaps). A missing or
 * day-old copy is rebuilt now; if that fails, the old copy is still served.
 */
export async function sitemapFile(name: string): Promise<Response | null> {
  if (!NAMES().includes(name)) return null;
  // Pages, projects, guides and blog are small and quick: always current (a newly published
  // guide shows at once). Only the large homes sitemaps come from the stored copy.
  if (!name.startsWith("homes-")) {
    try {
      const text = await buildSitemap(name);
      if (text == null) return null;
      return respond(text);
    } catch (err) {
      const old = await cached(name);
      if (old) return respond(old.xml, { "x-sitemap-built": old.built_at });
      throw err;
    }
  }
  const copy = await cached(name);
  // A copy from before the language versions were added (xhtml:link) is rebuilt at once.
  const fresh =
    copy &&
    copy.xml.includes("xmlns:xhtml") &&
    copy.xml.includes(FIXED_URLS_MARK) &&
    Date.now() - Date.parse(copy.built_at) < 26 * 3600_000;
  if (copy && fresh) return respond(copy.xml, { "x-sitemap-built": copy.built_at });
  try {
    const text = await buildSitemap(name);
    if (text == null) return null;
    await store(name, text);
    return respond(text);
  } catch (err) {
    if (copy) return respond(copy.xml, { "x-sitemap-built": copy.built_at });
    throw err;
  }
}

/** Rebuilds and stores every sitemap (nightly import, action "sitemaps_refresh"). */
export async function refreshSitemaps() {
  const out: Record<string, number | string> = {};
  for (const name of NAMES()) {
    try {
      const text = await buildSitemap(name);
      if (text == null) continue;
      await store(name, text);
      out[name] = (text.match(/<url>/g) ?? []).length;
    } catch (err) {
      out[name] = `failed: ${String(err).slice(0, 120)}`;
    }
  }
  return out;
}
