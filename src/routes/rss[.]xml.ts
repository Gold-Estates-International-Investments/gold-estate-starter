import { createFileRoute } from "@tanstack/react-router";
import { postPath, postText, postVersions } from "@/data/blog";
import { blogPath, dictionaries, locales, type Locale } from "@/i18n";
import { abs } from "@/lib/seo";

/**
 * GET /rss.xml?lang=nl-be — the latest 50 blog articles of one language as an RSS 2.0 feed
 * (default Belgian Dutch). Feed readers and search engines pick up new articles from it; the
 * nightly "SEO data" task also submits it to Search Console as a sitemap.
 */
const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export async function rssFeed(code: Locale): Promise<string> {
  const { blogIndex } = await import("@/lib/blog-db.server");
  const today = new Date().toISOString().slice(0, 10);
  const posts = ((await blogIndex()) ?? [])
    .filter((p) => p.date && p.date <= today && postVersions(p).includes(code))
    .slice(0, 50);
  const info = locales.find((l) => l.code === code)!;
  const self = abs(`/rss.xml?lang=${code}`);
  const items = posts
    .map((p) => {
      const t = postText(p, code);
      const url = abs(postPath(code, p));
      return [
        "<item>",
        `<title>${esc(t.title)}</title>`,
        `<link>${esc(url)}</link>`,
        `<guid isPermaLink="true">${esc(url)}</guid>`,
        `<pubDate>${new Date(`${p.published ?? p.date}T09:00:00Z`).toUTCString()}</pubDate>`,
        t.excerpt ? `<description>${esc(t.excerpt)}</description>` : "",
        p.author ? `<dc:creator>${esc(p.author)}</dc:creator>` : "",
        p.image ? `<enclosure url="${esc(abs(p.image))}" type="image/jpeg" length="0"/>` : "",
        "</item>",
      ]
        .filter(Boolean)
        .join("");
    })
    .join("\n");
  const last = posts[0]?.date ?? today;
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/">
<channel>
<title>${esc(dictionaries[code].journal.metaTitle)}</title>
<link>${esc(abs(blogPath(code)))}</link>
<description>${esc(dictionaries[code].journal.intro)}</description>
<language>${info.htmlLang}</language>
<lastBuildDate>${new Date(`${last}T09:00:00Z`).toUTCString()}</lastBuildDate>
<atom:link href="${esc(self)}" rel="self" type="application/rss+xml"/>
${items}
</channel>
</rss>
`;
}

export const Route = createFileRoute("/rss.xml")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const lang = new URL(request.url).searchParams.get("lang") ?? "nl-be";
        const code = (locales.find((l) => l.code === lang)?.code ?? "nl-be") as Locale;
        return new Response(await rssFeed(code), {
          headers: {
            "content-type": "application/rss+xml; charset=utf-8",
            "cache-control": "public, max-age=1800, s-maxage=1800",
          },
        });
      },
    },
  },
});
