/**
 * Repairs the internal links the nightly link check found (Bruno, 14 Dec 2026: "solve them all
 * at once"). Rewrites the stored article texts (blog_post_translations.html), once:
 * - a link through a redirect → straight to the final address;
 * - a broken old-site link → the same article / the homes overview / the contact form in the
 *   article's language, found by the words of the old address;
 * - no clear match → the text stays, only the link goes. Never a guess.
 * Dry run by default: `apply` writes.
 */
import type { Locale } from "@/i18n/locales";

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

const CODES = ["nl", "nl-be", "en", "fr", "fr-be", "es", "pl", "de"] as const;
const STOP =
  /^(the|and|een|het|van|voor|met|aan|der|die|das|und|les|des|del|los|las|para|por|in|op|de|en|te|a|of|la|le|el)$/;
const words = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && !STOP.test(w));

type Slug = { post_id: number; words: string[] };

export interface FixInput {
  broken: string[];
  redirects: Array<{ path: string; to: string }>;
  apply: boolean;
}

export async function linkFix(input: FixInput) {
  const db = await admin();
  const [{ blogIndex, withCurrentLinks }, { postPath }, i18n] = await Promise.all([
    import("../blog-db.server"),
    import("@/data/blog"),
    import("@/i18n"),
  ]);
  const posts = (await blogIndex()) ?? [];
  const byId = new Map(posts.map((p) => [p.id, p]));

  // Every published article's address words, in every language (old addresses were Dutch).
  const slugs: Slug[] = [];
  for (let from = 0; ; from += 1000) {
    const r = await db
      .from("blog_post_translations")
      .select("post_id, slug, title, blog_posts!inner(status, legacy_id)")
      .eq("blog_posts.status", "published")
      .range(from, from + 999);
    if (r.error) throw new Error(r.error.message);
    const rows = (r.data ?? []) as Array<{
      post_id: number;
      slug: string | null;
      title: string | null;
      blog_posts: { legacy_id: number | null } | null;
    }>;
    for (const x of rows) {
      // The site knows an article by its old number when it has one (blogIndex: legacy_id ?? id);
      // guides are not in blogIndex and have their own pages.
      const id = x.blog_posts?.legacy_id ?? x.post_id;
      if (!byId.has(id)) continue;
      if (x.slug) slugs.push({ post_id: id, words: words(x.slug) });
      if (x.title) slugs.push({ post_id: id, words: words(x.title) });
    }
    if (rows.length < 1000) break;
  }

  /** The best two articles for an old address, for the dry-run report. */
  function candidates(slug: string) {
    const want = [...new Set(words(slug))];
    const best = new Map<number, number>();
    for (const s of slugs) {
      const shared = want.filter((w) => s.words.includes(w)).length;
      const score = want.length ? shared / want.length : 0;
      if (score > (best.get(s.post_id) ?? 0)) best.set(s.post_id, score);
    }
    return [...best.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 2)
      .map(([id, score]) => {
        const post = byId.get(id);
        return `${id} ${Math.round(score * 100)}% ${post ? postPath("nl", post) : "(not published)"}`;
      })
      .join(" | ");
  }

  /** A redirect's end in the article's own language (the redirect knows only one language). */
  function localized(to: string, code: Locale): string {
    const [path, query] = to.split("?") as [string, string | undefined];
    const blog = path.match(/\/blog\/(\d{1,6})(?:-|$)/);
    const post = blog ? byId.get(Number(blog[1])) : undefined;
    if (post) return postPath(code, post);
    for (const c of CODES)
      if (path === i18n.listingsPath(c)) {
        const q = (query ?? "").replace(/(^|&)gone=gone/, "").replace(/^&/, "");
        return `${i18n.listingsPath(code)}${q ? `?${q}` : ""}`;
      }
    return to;
  }

  /** The article an old address means: most shared words, at least 2 and 60 % of its words. */
  function article(slug: string): number | null {
    const want = [...new Set(words(slug))];
    if (want.length < 2) return null;
    let best: { id: number; score: number } | null = null;
    let second = 0;
    // Every word of the old address in the title or address: a full match. Several articles
    // can match fully (an old and a rewritten version of the same article, both live): then
    // the newest one, which is the same subject.
    const full = new Set<number>();
    for (const s of slugs) {
      const shared = want.filter((w) => s.words.includes(w)).length;
      const score = shared / want.length;
      if (shared < 2 || score < 0.6) continue;
      if (score === 1) full.add(s.post_id);
      if (!best || score > best.score) {
        if (best && best.id !== s.post_id) second = best.score;
        best = { id: s.post_id, score };
      } else if (s.post_id !== best.id && score > second) second = score;
    }
    if (full.size > 1)
      return [...full].sort((a, b) =>
        String(byId.get(b)?.date ?? "").localeCompare(String(byId.get(a)?.date ?? "")),
      )[0]!;
    // Two different articles equally good (not fully): not clear, no guess.
    return best && best.score > second ? best.id : null;
  }

  const LISTINGS =
    /^(listings?|listados?|property|properties|propiedades|woningen|aanbod|immobilien|nieruchomosci|biens|listes)$/;
  const CONTACT = /^(contact|contacto|kontakt|contactez-nous)$/;
  function target(path: string, code: Locale): string | null {
    const parts = path.split("/").filter(Boolean);
    if (parts[0] && (CODES as readonly string[]).includes(parts[0])) parts.shift();
    else if (/^[a-z]{2}(-[a-z]{2})?$/.test(parts[0] ?? "")) parts.shift();
    if (!parts.length) return i18n.localeHome(code);
    if (CONTACT.test(parts[0]!))
      return `${i18n.localeHome(code) === "/" ? "" : i18n.localeHome(code)}/#talk`;
    if (LISTINGS.test(parts[0]!)) return i18n.listingsPath(code);
    const slug = parts[0] === "blog" ? (parts[1] ?? "") : parts.length === 1 ? parts[0]! : "";
    if (!slug) return null;
    const id = article(slug.replace(/^\d+-?/, ""));
    const post = id ? byId.get(id) : undefined;
    return post ? postPath(code, post) : null;
  }

  const broken = new Set(input.broken.map((p) => p.replace(/\/+$/, "") || "/"));
  const redirect = new Map(input.redirects.map((r) => [r.path.replace(/\/+$/, "") || "/", r.to]));
  const plan = new Map<
    string,
    { to: string | null; kind: "redirect" | "broken"; times: number; best?: string }
  >();
  let rowsChanged = 0;
  const re =
    /<a\b([^>]*?)\bhref="(?:https?:\/\/(?:www\.)?gold-?estates\.(?:com|be))?(\/[^"#?]*)([?#][^"]*)?"([^>]*)>([\s\S]*?)<\/a>/gi;

  for (let from = 0; ; from += 200) {
    const r = await db
      .from("blog_post_translations")
      .select("post_id, locale, html, blog_posts!inner(status)")
      .eq("blog_posts.status", "published")
      .order("post_id")
      .order("locale")
      .range(from, from + 199);
    if (r.error) throw new Error(r.error.message);
    const rows = (r.data ?? []) as Array<{ post_id: number; locale: string; html: string | null }>;
    for (const row of rows) {
      if (!row.html || !(CODES as readonly string[]).includes(row.locale)) continue;
      const code = row.locale as Locale;
      // First what visitors already see: old addresses as current ones, in this language.
      const current = await withCurrentLinks(row.html, code).catch(() => row.html!);
      let changed = current !== row.html;
      const html = current.replace(
        re,
        (tag, pre: string, raw: string, rest: string | undefined, post: string, text: string) => {
          const path = raw.replace(/\/+$/, "") || "/";
          if (redirect.has(path)) {
            const to = localized(redirect.get(path)!, code);
            const k = `${path} → ${to}`;
            plan.set(k, { to, kind: "redirect", times: (plan.get(k)?.times ?? 0) + 1 });
            changed = true;
            return `<a${pre}href="${to}${rest && !to.includes("#") ? rest : ""}"${post}>${text}</a>`;
          }
          if (!broken.has(path)) return tag;
          const to = target(path, code);
          const k = `${path} (${code})`;
          plan.set(k, {
            to,
            kind: "broken",
            times: (plan.get(k)?.times ?? 0) + 1,
            ...(to ? {} : { best: candidates(path.split("/").filter(Boolean).pop() ?? "") }),
          });
          changed = true;
          return to ? `<a${pre}href="${to}"${post}>${text}</a>` : text;
        },
      );
      if (!changed) continue;
      rowsChanged++;
      if (input.apply) {
        const w = await db
          .from("blog_post_translations")
          .update({ html })
          .eq("post_id", row.post_id)
          .eq("locale", row.locale);
        if (w.error) throw new Error(`${row.post_id}/${row.locale}: ${w.error.message}`);
      }
    }
    if (rows.length < 200) break;
  }
  const list = [...plan.entries()].map(([from, v]) => ({ from, ...v }));
  return {
    applied: input.apply,
    textsChanged: rowsChanged,
    redirectsFixed: list.filter((x) => x.kind === "redirect").length,
    brokenMapped: list.filter((x) => x.kind === "broken" && x.to).length,
    brokenUnlinked: list.filter((x) => x.kind === "broken" && !x.to).length,
    list,
  };
}
