/**
 * Fixed addresses of homes and projects (db/pms/089_fixed_urls.sql), for every link the site,
 * the PMS, mails and feeds make: /nl/aanbod/<reference>/<keywords>,
 * /nl/projecten/<project key>/<keywords>.
 *
 * The keywords of all online homes in one language are one small read (a few hundred kB),
 * kept 5 minutes in this server's memory and served stale while refreshed, so pages never
 * wait for it. A home that is not in the list yet (just published) is asked for on its own.
 */
import { contentLocale, propertyPath, type Locale, type UrlSlugs } from "@/i18n";
import type { LegacyLookup } from "./legacy-redirects";
import { memo } from "./memo.server";

function dbConfig() {
  const url =
    process.env["SUPABASE_URL"] ??
    (import.meta.env["VITE_SUPABASE_URL"] as string | undefined) ??
    "";
  const key =
    process.env["SUPABASE_PUBLISHABLE_KEY"] ??
    (import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] as string | undefined) ??
    "";
  return { url, key };
}

async function call<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { url, key } = dbConfig();
  if (!url || !key) throw new Error("Database URL or key missing");
  const res = await fetch(`${url}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`${fn} failed (${res.status}): ${(await res.text()).slice(0, 200)}`);
  return (await res.json()) as T;
}

const FRESH_MS = 5 * 60_000;

/** { "GE_APP_MALAG_I7683": "nieuwbouw-appartement-estepona", … } for one language. */
export function propertyUrlMap(code: Locale): Promise<Record<string, string>> {
  return memo(`property-urls:${code}`, FRESH_MS, async () => {
    try {
      return (
        (await call<Record<string, string> | null>("property_url_slugs", { _locale: code })) ?? {}
      );
    } catch (err) {
      console.error("property_url_slugs failed", err);
      // memo keeps the last good list when this one fails (null is not stored).
      return null as unknown as Record<string, string>;
    }
  }).then((m) => m ?? {});
}

/** All languages of one online home, or null (unknown or offline). */
export function propertyUrlSlugs(reference: string): Promise<UrlSlugs | null> {
  return memo(`property-url:${reference.toUpperCase()}`, FRESH_MS, () =>
    call<UrlSlugs | null>("property_url_slugs_of", { _reference: reference }).catch((err) => {
      console.error("property_url_slugs_of failed", err);
      return null;
    }),
  ).then((x) => x ?? null);
}

/** Keywords of a home in one language (from the list, else asked on its own). */
export async function propertyWords(code: Locale, reference: string): Promise<string | null> {
  const ref = reference.toUpperCase();
  const map = await propertyUrlMap(code);
  if (map[ref]) return map[ref]!;
  const own = await propertyUrlSlugs(ref);
  return own?.[code] ?? own?.[contentLocale(code)] ?? null;
}

/** The full address of a home in a language: /nl/aanbod/ge-app-malag-i7683/nieuwbouw-…. */
export async function propertyHref(code: Locale, reference: string): Promise<string> {
  return propertyPath(code, reference, await propertyWords(code, reference));
}

/** Addresses of many homes in one language at once (one list read). */
export async function propertyHrefs(
  code: Locale,
  references: readonly string[],
): Promise<Map<string, string>> {
  const map = await propertyUrlMap(code);
  const out = new Map<string, string>();
  await Promise.all(
    references.map(async (r) => {
      const words = map[r.toUpperCase()] ?? (await propertyWords(code, r));
      out.set(r, propertyPath(code, r, words));
    }),
  );
  return out;
}

export interface ProjectUrl {
  id: number;
  /** Fixed key: our unit numbering (ge-blr, ge-ico-3, ge-ps) or gp-<id>. */
  key: string;
  slugs: UrlSlugs;
}

/** Key and keywords of every online project (empty before db/pms/089). */
export function projectUrls(): Promise<ProjectUrl[]> {
  return memo("project-urls", FRESH_MS, () =>
    call<ProjectUrl[] | null>("site_project_urls", {}).catch((err) => {
      console.error("site_project_urls failed", err);
      return null as unknown as ProjectUrl[];
    }),
  ).then((x) => x ?? []);
}

/**
 * Finds an old Mediaelx home number in the database (db/pms/027_legacy_property.sql), with
 * the home's fixed keywords, so an old link goes straight to the final address.
 */
export const legacyHome: LegacyLookup = async (mediaelxId) => {
  const rows = await call<Array<{
    reference: string | null;
    town: string | null;
    region: string | null;
    sold?: boolean | null;
  }> | null>("legacy_property", { _mediaelx_id: mediaelxId });
  const home = rows?.[0] ?? null;
  if (!home?.reference) return home;
  const slugs = await propertyUrlSlugs(home.reference).catch(() => null);
  return { ...home, slugs };
};
