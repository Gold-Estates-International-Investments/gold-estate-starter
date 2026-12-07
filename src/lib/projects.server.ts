/**
 * Own projects for the website (db/pms/035_projects_on_website.sql), read with the public
 * key through two database functions. The overview is kept 5 minutes in server memory.
 */
import type { Locale } from "@/i18n";
import { memo } from "./memo.server";

export interface ProjectPhoto {
  url: string | null;
  path: string | null;
}

export interface SiteProject {
  id: number;
  /** Name in the PMS (also shown on the property pages of its units). */
  name: string;
  slug: string;
  slug_i18n: Record<string, string | null>;
  title: string;
  excerpt: string | null;
  town: string | null;
  province: string | null;
  country_code: string | null;
  status: "coming_soon" | "selling" | "sold_out";
  featured: boolean;
  total: number;
  available: number;
  optioned: number;
  sold: number;
  sold_out: boolean;
  price_from: number | null;
  images: ProjectPhoto[];
}

export interface ProjectUnit {
  id: number;
  reference: string;
  /** Fixed keywords of the unit's own address in the page's language (db/pms/089). */
  slug?: string;
  /** Our unit numbering (e.g. "GE-ICO_3 - 6.01", "GE-BLR J6"): the PMS's legacy reference. */
  number?: string | null;
  title: string;
  type_code: string | null;
  floor: string | null;
  bedrooms: number | null;
  bathrooms: number | null;
  built_m2: number | null;
  terrace_m2: number | null;
  solarium_m2: number | null;
  price: number | null;
  status: "available" | "option" | "sold";
  image: ProjectPhoto | null;
}

export interface SiteProjectDetail {
  id: number;
  slug: string;
  slug_i18n: Record<string, string | null>;
  title: string;
  content: string | null;
  seo_title: string | null;
  seo_description: string | null;
  town: string | null;
  province: string | null;
  country_code: string | null;
  status: SiteProject["status"];
  price_from: number | null;
  images: ProjectPhoto[];
  lat: number | null;
  lng: number | null;
  units: ProjectUnit[];
}

function dbConfig() {
  return {
    url: process.env["SUPABASE_URL"] ?? (import.meta.env["VITE_SUPABASE_URL"] as string) ?? "",
    key:
      process.env["SUPABASE_PUBLISHABLE_KEY"] ??
      (import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] as string) ??
      "",
  };
}

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { url, key } = dbConfig();
  const res = await fetch(`${url}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(args),
  });
  if (!res.ok) throw new Error(`${fn} failed (${res.status}): ${(await res.text()).slice(0, 200)}`);
  return (await res.json()) as T;
}

/** Our unit numbering per unit ("GE-ICO_3 - 6.01"), from the legacy reference in the PMS. */
async function unitNumbers(ids: number[]): Promise<Map<number, string>> {
  const out = new Map<number, string>();
  if (!ids.length) return out;
  const { url, key } = dbConfig();
  const res = await fetch(
    `${url}/rest/v1/properties?select=id,legacy_reference&id=in.(${ids.join(",")})`,
    { headers: { apikey: key, Authorization: `Bearer ${key}` } },
  ).catch(() => null);
  if (!res?.ok) return out;
  for (const r of (await res.json()) as Array<{ id: number; legacy_reference: string | null }>)
    if (r.legacy_reference && /^GE[-_ ]/i.test(r.legacy_reference))
      out.set(r.id, r.legacy_reference.trim());
  return out;
}

/** Everything the PMS has about units, for the partner XML feed (src/lib/project-feed.server.ts). */
export interface UnitDetail {
  photos: string[];
  plans: Array<{ url: string; title: string }>;
  row: Record<string, unknown>;
  features: Array<Record<string, string>>;
  texts: Record<string, { title: string | null; description: string | null }>;
}

export async function unitDetails(
  units: Array<{ id: number; reference: string }>,
): Promise<Map<number, UnitDetail>> {
  const out = new Map<number, UnitDetail>();
  if (!units.length) return out;
  const { url, key } = dbConfig();
  const headers = { apikey: key, Authorization: `Bearer ${key}` };
  const res = await fetch(
    `${url}/rest/v1/properties?select=*,property_images(position,source_url,storage_path,hidden),property_features(features(name_i18n)),property_translations(locale,title,description)&id=in.(${units.map((u) => u.id).join(",")})`,
    { headers },
  );
  if (!res.ok) return out;
  type Img = {
    position: number;
    source_url: string | null;
    storage_path: string | null;
    hidden?: boolean | null;
  };
  const rows = (await res.json()) as Array<
    Record<string, unknown> & {
      id: number;
      property_images?: Img[];
      property_features?: Array<{ features: { name_i18n: Record<string, string> } | null }>;
      property_translations?: Array<{
        locale: string;
        title: string | null;
        description: string | null;
      }>;
    }
  >;
  const plans = new Map(
    await Promise.all(
      units.map(async (u) => {
        const r = await fetch(`${url}/rest/v1/rpc/property_plans`, {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({ _reference: u.reference }),
        }).catch(() => null);
        const list = r?.ok
          ? ((await r.json()) as Array<{ image_url: string; title_i18n: Record<string, string> }>)
          : [];
        return [
          u.id,
          list.map((pl) => ({
            url: pl.image_url,
            title: pl.title_i18n?.["en"] ?? pl.title_i18n?.["nl"] ?? "",
          })),
        ] as const;
      }),
    ),
  );
  for (const r of rows) {
    const { property_images, property_features, property_translations, ...row } = r;
    out.set(r.id, {
      photos: [...(property_images ?? [])]
        .filter((i) => !i.hidden)
        .sort((a, b) => a.position - b.position)
        .map((i) => photoUrl({ url: i.source_url, path: i.storage_path }))
        .filter((x): x is string => !!x),
      plans: plans.get(r.id) ?? [],
      row,
      features: (property_features ?? [])
        .map((f) => f.features?.name_i18n)
        .filter((x): x is Record<string, string> => !!x),
      texts: Object.fromEntries(
        (property_translations ?? []).map((t) => [
          t.locale,
          { title: t.title, description: t.description },
        ]),
      ),
    });
  }
  return out;
}

/** Public address of a photo (copy in storage, else its source). */
export function photoUrl(photo: ProjectPhoto | null | undefined): string | null {
  if (!photo) return null;
  if (photo.path) return `${dbConfig().url}/storage/v1/object/public/property-images/${photo.path}`;
  return photo.url;
}

const withUrls = <T extends { images: ProjectPhoto[] }>(p: T) => ({
  ...p,
  images: p.images.map((i) => ({ url: photoUrl(i), path: null })),
});

async function rest<T>(path: string): Promise<T> {
  const { url, key } = dbConfig();
  const res = await fetch(`${url}/rest/v1/${path}`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
  });
  if (!res.ok) throw new Error(`${path.split("?")[0]} failed (${res.status})`);
  return (await res.json()) as T;
}

/**
 * Before db/pms/035 is run the two database functions do not exist yet: the same data is then
 * put together from the existing tables (cover photo instead of the project photo series).
 */
const missingFunction = (err: unknown) =>
  /PGRST202|Could not find the function|404/.test(String(err));

type RawProject = {
  id: number;
  name: string;
  slug: string;
  slug_i18n: Record<string, string | null>;
  title_i18n: Record<string, string>;
  content_i18n: Record<string, string>;
  seo_title_i18n: Record<string, string>;
  seo_description_i18n: Record<string, string>;
  town: string | null;
  province: string | null;
  country_code: string | null;
  status: SiteProject["status"];
  featured: boolean;
  sort_order: number;
  price_from: number | null;
  cover_image_url: string | null;
};
type RawUnit = {
  id: number;
  project_id: number;
  reference: string;
  floor: string | null;
  bedrooms: number | null;
  bathrooms: number | null;
  built_m2: number | null;
  terrace_m2: number | null;
  solarium_m2: number | null;
  price: number | null;
  sold: boolean;
  reserved: boolean;
  lat: number | null;
  lng: number | null;
  property_types: { code: string } | null;
  property_images: Array<{
    position: number;
    source_url: string | null;
    storage_path: string | null;
    hidden?: boolean;
  }>;
  property_translations: Array<{ locale: string; title: string | null }>;
};

const pick = (texts: Record<string, string> | null | undefined, locale: string) => {
  const t = texts ?? {};
  const sibling = locale === "nl" ? "nl-be" : locale === "nl-be" ? "nl" : "";
  return (
    t[locale] ||
    (sibling && t[sibling]) ||
    t["en"] ||
    t["nl-be"] ||
    t["nl"] ||
    Object.values(t).find(Boolean) ||
    null
  );
};

async function rawData(projectId?: number) {
  const filter = projectId ? `&id=eq.${projectId}` : "";
  const projects = await rest<RawProject[]>(`projects?select=*&published=eq.true${filter}`);
  const ids = projects.map((p) => p.id);
  const units = ids.length
    ? await rest<RawUnit[]>(
        `properties?select=id,project_id,reference,floor,bedrooms,bathrooms,built_m2,terrace_m2,solarium_m2,price,sold,reserved,lat,lng,property_types(code),property_images(position,source_url,storage_path,hidden),property_translations(locale,title)&project_id=in.(${ids.join(",")})&archived_at=is.null&published=eq.true&limit=5000`,
      )
    : [];
  return { projects, units };
}

const mainPhoto = (u: RawUnit): ProjectPhoto | null => {
  const img = [...(u.property_images ?? [])]
    .filter((i) => !i.hidden)
    .sort((a, b) => a.position - b.position)[0];
  return img ? { url: img.source_url, path: img.storage_path } : null;
};

function projectSummary(p: RawProject, units: RawUnit[], locale: string, max: number) {
  const mine = units.filter((u) => u.project_id === p.id);
  const available = mine.filter((u) => !u.sold && !u.reserved);
  const optioned = mine.filter((u) => !u.sold && u.reserved).length;
  const prices = available.map((u) => u.price ?? 0).filter((n) => n > 0);
  const unitPhotos = [...mine]
    .sort(
      (a, b) =>
        Number(a.sold || a.reserved) - Number(b.sold || b.reserved) ||
        (b.price ?? 0) - (a.price ?? 0),
    )
    .map(mainPhoto)
    .filter((x): x is ProjectPhoto => Boolean(x));
  const images = p.cover_image_url
    ? [{ url: p.cover_image_url, path: null }, ...unitPhotos]
    : unitPhotos;
  return {
    mine,
    available: available.length,
    optioned,
    sold: mine.filter((u) => u.sold).length,
    price_from: prices.length ? Math.min(...prices) : null,
    images: images.slice(0, max),
    slug: p.slug_i18n?.[locale] || p.slug_i18n?.["en"] || p.slug,
    title: pick(p.title_i18n, locale) ?? p.name,
  };
}

async function projectsFromTables(locale: string): Promise<SiteProject[]> {
  const { projects, units } = await rawData();
  return projects
    .map((p) => {
      const s = projectSummary(p, units, locale, 6);
      const soldOut =
        p.status === "sold_out" || (s.mine.length > 0 && s.available + s.optioned === 0);
      return {
        id: p.id,
        name: p.name,
        slug: s.slug,
        slug_i18n: p.slug_i18n ?? {},
        title: s.title,
        excerpt: pick(p.seo_description_i18n, locale),
        town: p.town,
        province: p.province,
        country_code: p.country_code,
        status: p.status,
        featured: p.featured,
        sort_order: p.sort_order,
        total: s.mine.length,
        available: s.available,
        optioned: s.optioned,
        sold: s.sold,
        sold_out: soldOut,
        price_from: s.price_from ?? (p.status !== "sold_out" ? p.price_from : null),
        images: s.images,
      };
    })
    .sort(
      (a, b) =>
        Number(a.sold_out) - Number(b.sold_out) ||
        Number(b.featured) - Number(a.featured) ||
        a.sort_order - b.sort_order ||
        a.id - b.id,
    )
    .map(({ sort_order: _s, ...rest }) => rest);
}

async function projectFromTables(slug: string, locale: string): Promise<SiteProjectDetail | null> {
  const all = await rest<RawProject[]>(`projects?select=id,slug,slug_i18n&published=eq.true`);
  const hit = all.find(
    (p) =>
      p.slug === slug || String(p.id) === slug || Object.values(p.slug_i18n ?? {}).includes(slug),
  );
  if (!hit) return null;
  const { projects, units } = await rawData(hit.id);
  const p = projects[0];
  if (!p) return null;
  const s = projectSummary(p, units, locale, 24);
  const geo = s.mine.filter((u) => u.lat != null && u.lng != null);
  const order = { available: 0, option: 1, sold: 2 } as const;
  return {
    id: p.id,
    slug: p.slug,
    slug_i18n: p.slug_i18n ?? {},
    title: s.title,
    content: pick(p.content_i18n, locale),
    seo_title: pick(p.seo_title_i18n, locale),
    seo_description: pick(p.seo_description_i18n, locale),
    town: p.town,
    province: p.province,
    country_code: p.country_code,
    status: p.status,
    price_from: s.price_from,
    images: s.images,
    lat: geo.length ? geo.reduce((n, u) => n + u.lat!, 0) / geo.length : null,
    lng: geo.length ? geo.reduce((n, u) => n + u.lng!, 0) / geo.length : null,
    units: s.mine
      .map((u): ProjectUnit => {
        const status = u.sold ? "sold" : u.reserved ? "option" : "available";
        const tr = u.property_translations ?? [];
        return {
          id: u.id,
          reference: u.reference,
          title:
            tr.find((x) => x.locale === locale && x.title)?.title ??
            tr.find((x) => x.locale === "en" && x.title)?.title ??
            u.reference,
          type_code: u.property_types?.code ?? null,
          floor: u.floor,
          bedrooms: u.bedrooms,
          bathrooms: u.bathrooms,
          built_m2: u.built_m2,
          terrace_m2: u.terrace_m2,
          solarium_m2: u.solarium_m2,
          price: u.sold ? null : u.price,
          status,
          image: mainPhoto(u),
        };
      })
      .sort(
        (a, b) =>
          order[a.status] - order[b.status] ||
          (a.floor ?? "").localeCompare(b.floor ?? "") ||
          a.reference.localeCompare(b.reference),
      ),
  };
}

/**
 * One address per project: when projects share a language's slug (the ICONIC phases had one
 * page on the old site), those projects use their own unique slug in that language.
 */
function uniqueSlugs<T extends { slug: string; slug_i18n: Record<string, string | null> }>(
  list: Array<T & { id: number }>,
  base: Map<number, string>,
): Array<T & { id: number }> {
  const count = new Map<string, number>();
  for (const p of list)
    for (const [l, s] of Object.entries(p.slug_i18n ?? {}))
      if (s) count.set(`${l}:${s}`, (count.get(`${l}:${s}`) ?? 0) + 1);
  return list.map((p) => {
    const own = base.get(p.id) ?? p.slug;
    const slugs = Object.fromEntries(
      Object.entries(p.slug_i18n ?? {}).map(([l, s]) => [
        l,
        s && count.get(`${l}:${s}`) === 1 ? s : own,
      ]),
    );
    return { ...p, slug_i18n: slugs };
  });
}

/** Base slug of every online project (unique in the PMS). */
async function baseSlugs() {
  return memo("project-base-slugs", 5 * 60_000, async () => {
    const rows = await rest<Array<{ id: number; slug: string }>>(
      `projects?select=id,slug&published=eq.true`,
    );
    return new Map(rows.map((r) => [r.id, r.slug]));
  });
}

/** The site's languages whose text language a project slug is stored under (fr-be → fr). */
const URL_LOCALES = ["nl", "nl-be", "en", "fr", "es", "pl", "de"] as const;

/**
 * Fixed addresses (db/pms/089): every language's slug becomes "<key>/<keywords>", e.g.
 * "ge-blr/blue-line-residence-nieuwbouw-benidorm", so every link built with projectPath (cards,
 * sitemap, hreflang, feeds, llms.txt, old links) is the fixed address. Projects without a
 * stored key keep their old slugs.
 */
async function withFixedSlugs<T extends { id: number; slug_i18n: Record<string, string | null> }>(
  list: T[],
): Promise<T[]> {
  const { projectUrls } = await import("./property-urls.server");
  const urls = new Map((await projectUrls()).map((u) => [u.id, u]));
  return list.map((p) => {
    const u = urls.get(p.id);
    if (!u) return p;
    const slugs = Object.fromEntries(
      URL_LOCALES.map((l) => {
        const words = u.slugs[l] ?? u.slugs["en"];
        return [l, words ? `${u.key}/${words}` : u.key];
      }),
    );
    return { ...p, slug_i18n: slugs };
  });
}

/** All online projects (empty when the database is not ready yet, before 035). */
export function siteProjects(locale: string): Promise<SiteProject[]> {
  return memo(`projects:${locale}`, 5 * 60_000, async () => {
    try {
      // Both asked at the same time.
      const [list, base] = await Promise.all([
        rpc<SiteProject[]>("site_projects", { _locale: locale }).catch((err) => {
          if (missingFunction(err)) return projectsFromTables(locale);
          throw err;
        }),
        baseSlugs().catch(() => new Map<number, string>()),
      ]);
      const fixed = await withFixedSlugs(uniqueSlugs(list, base));
      return fixed.map((p) =>
        withUrls({ ...p, slug: p.slug_i18n[locale] ?? p.slug_i18n["en"] ?? p.slug }),
      );
    } catch (err) {
      console.error("siteProjects failed", err);
      return [];
    }
  });
}

/**
 * The slug the database knows a project by: a fixed key (ge-blr, gp-12) becomes the project's
 * base slug; any other slug (old addresses) is looked up as it is.
 */
async function databaseSlug(slug: string): Promise<string> {
  const key = slug.split("/")[0]!;
  const { projectUrls } = await import("./property-urls.server");
  const hit = (await projectUrls()).find((u) => u.key === key);
  if (!hit) return slug;
  const base = await baseSlugs().catch(() => new Map<number, string>());
  return base.get(hit.id) ?? String(hit.id);
}

export async function siteProject(slug: string, locale: string): Promise<SiteProjectDetail | null> {
  try {
    const dbSlug = await databaseSlug(slug);
    const p = await rpc<SiteProjectDetail | null>("site_project", {
      _slug: dbSlug,
      _locale: locale,
    }).catch((err) => {
      if (missingFunction(err)) return projectFromTables(dbSlug, locale);
      throw err;
    });
    if (!p) return null;
    // Same unique (fixed) addresses as on the overview.
    const listed = (await siteProjects(locale)).find((x) => x.id === p.id);
    if (listed) p.slug_i18n = listed.slug_i18n;
    const [numbers, words] = await Promise.all([
      unitNumbers(p.units.map((u) => u.id)),
      import("./property-urls.server")
        .then((m) => m.propertyUrlMap(locale as Locale))
        .catch(() => ({}) as Record<string, string>),
    ]);
    return {
      ...withUrls(p),
      units: p.units.map((u) => ({
        ...u,
        number: numbers.get(u.id) ?? null,
        ...(words[u.reference.toUpperCase()] ? { slug: words[u.reference.toUpperCase()] } : {}),
        image: u.image ? { url: photoUrl(u.image), path: null } : null,
      })),
    };
  } catch (err) {
    console.error("siteProject failed", err);
    return null;
  }
}
