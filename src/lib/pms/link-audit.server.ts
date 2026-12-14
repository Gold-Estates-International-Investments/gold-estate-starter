/**
 * Nightly link check (Bruno, 14 Dec 2026: "a logger that tells us about errors"). The workflow
 * link-audit.yml asks for every internal link in the published articles and guides, as visitors
 * see them (with the links of src/lib/autolinks.ts), opens each address on the live site, and
 * sends back what failed. Broken links raise a PMS alert (mail + WhatsApp, once a day); the
 * summary shows on the PMS dashboard and in the daily report.
 */
import type { Locale } from "@/i18n/locales";

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

const CODES = new Set(["nl", "nl-be", "en", "fr", "fr-be", "es", "pl", "de"]);

/** One page of published texts: their internal links and how many links autolinks added. */
export async function linkAuditPaths(offset: number, limit = 100) {
  const db = await admin();
  const r = await db
    .from("blog_post_translations")
    .select("post_id, locale, html, blog_posts!inner(status)")
    .eq("blog_posts.status", "published")
    .order("post_id")
    .order("locale")
    .range(offset, offset + limit - 1);
  if (r.error) throw new Error(r.error.message);
  const rows = (r.data ?? []) as Array<{ post_id: number; locale: string; html: string | null }>;
  const { linkTargets } = await import("../autolinks.server");
  const { addLinks, linkedPaths } = await import("../autolinks");
  const { withCurrentLinks } = await import("../blog-db.server");
  const paths = new Map<string, string>();
  let autolinks = 0;
  let pagesWithLinks = 0;
  for (const row of rows) {
    if (!row.html || !CODES.has(row.locale)) continue;
    const code = row.locale as Locale;
    // As visitors see it: old addresses already turned into current ones (blog-db.server).
    const shown = await withCurrentLinks(row.html, code).catch(() => row.html!);
    const out = addLinks(shown, await linkTargets(code), { max: 4 });
    autolinks += out.added.length;
    if (out.added.length) pagesWithLinks++;
    for (const p of linkedPaths(out.html))
      if (!paths.has(p)) paths.set(p, `artikel ${row.post_id} (${row.locale})`);
  }
  return {
    scanned: rows.length,
    done: rows.length < limit,
    autolinks,
    pagesWithLinks,
    paths: [...paths.entries()].map(([path, from]) => ({ path, from })),
  };
}

export interface LinkAuditResult {
  checked: number;
  redirects: number;
  autolinks: number;
  pagesWithLinks: number;
  scanned: number;
  broken: Array<{ path: string; status: number; from: string }>;
}

export async function saveLinkAudit(res: LinkAuditResult) {
  const db = await admin();
  const at = new Date().toISOString();
  const value = {
    at,
    checked: res.checked,
    broken: res.broken.length,
    redirects: res.redirects,
    autolinks: res.autolinks,
    pagesWithLinks: res.pagesWithLinks,
    scanned: res.scanned,
    list: res.broken.slice(0, 50),
  };
  const w = await db.from("pms_settings").upsert({ key: "link_audit", value });
  if (w.error) throw new Error(w.error.message);
  const { raiseAlert, resolveAlert } = await import("./alerts.server");
  if (res.broken.length) {
    const top = res.broken
      .slice(0, 5)
      .map((b) => `${b.path} (${b.status || "geen antwoord"}, in ${b.from})`)
      .join("\n");
    await raiseAlert({
      key: "links:broken",
      title: `${res.broken.length} kapotte interne link${res.broken.length === 1 ? "" : "s"}`,
      detail: `De nachtelijke linkcontrole vond adressen op de site die niet openen:\n${top}`,
    });
  } else await resolveAlert("links:broken");
  return value;
}
