/**
 * Sitemaps for search engines: /sitemap.xml (index) → /sitemaps/pages.xml, /sitemaps/blog.xml
 * and /sitemaps/homes-<language>.xml (one per language; each well under the 50,000 limit).
 */
import { postPath, postVersions } from "@/data/blog";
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
import { abs } from "./seo";

const xml = (body: string) =>
  new Response(`<?xml version="1.0" encoding="UTF-8"?>\n${body}`, {
    headers: {
      "content-type": "application/xml; charset=utf-8",
      "cache-control": "public, max-age=3600, s-maxage=3600",
    },
  });

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const urlset = (entries: Array<{ loc: string; lastmod?: string | null }>) =>
  xml(
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries
      .map(
        (e) =>
          `<url><loc>${esc(abs(e.loc))}</loc>${e.lastmod ? `<lastmod>${e.lastmod.slice(0, 10)}</lastmod>` : ""}</url>`,
      )
      .join("\n")}\n</urlset>`,
  );

export function sitemapIndex() {
  const files = ["pages", "projects", "guides", "blog", ...locales.map((l) => `homes-${l.code}`)];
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
    for (let i = 0; i < 60; i++) {
      const r = await rpc<HomeRow & { id: number }>("sitemap_properties_after", {
        _after_id: after,
        _limit: 1000,
      });
      if (!r.ok && r.status === 404 && i === 0) return oldAllHomes();
      if (!r.ok) throw new Error(`sitemap_properties_after ${r.status}`);
      out.push(...r.rows);
      if (r.rows.length < 1000) break;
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

export async function sitemapFile(name: string): Promise<Response | null> {
  if (name === "pages") {
    return urlset(
      locales.flatMap((l) => [
        { loc: localeHome(l.code) },
        { loc: listingsPath(l.code) },
        { loc: blogPath(l.code) },
        { loc: projectsPath(l.code) },
        { loc: guidesPath(l.code) },
        { loc: legalPath(l.code) },
        { loc: privacyPath(l.code) },
      ]),
    );
  }
  if (name === "guides") {
    const { guidesIndex } = await import("./guides.server");
    const list = await guidesIndex();
    // A guide only in the languages it is written in (fr-be uses the French text).
    return urlset(
      locales.flatMap((l) =>
        list
          .filter((g) => g.text[contentLocale(l.code)])
          .map((g) => ({ loc: guidePath(l.code, g.text[contentLocale(l.code)]!.slug) })),
      ),
    );
  }
  if (name === "projects") {
    const list = await siteProjects("en");
    return urlset(
      locales.flatMap((l) =>
        list.map((p) => ({
          loc: projectPath(
            l.code,
            p.slug_i18n[contentLocale(l.code)] ?? p.slug_i18n["en"] ?? p.slug,
          ),
        })),
      ),
    );
  }
  if (name === "blog") {
    const posts = (await blogIndex()) ?? [];
    return urlset(
      posts.flatMap((p) => postVersions(p).map((c) => ({ loc: postPath(c, p), lastmod: p.date }))),
    );
  }
  const code = name.match(/^homes-([a-z-]+)$/)?.[1] as Locale | undefined;
  if (code && locales.some((l) => l.code === code)) {
    const homes = await allHomes();
    const lang = contentLocale(code);
    return urlset(
      homes.map((h) => ({
        loc: propertyPath(code, h.reference, h.titles[lang] ?? h.titles["en"] ?? null),
        lastmod: h.updated_at,
      })),
    );
  }
  return null;
}
