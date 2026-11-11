#!/usr/bin/env node
/**
 * Reads every blog article of the old site (gold-estates.com/nieuws, all languages) and writes
 * data/posts.json for import.mjs. Read-only towards the old site; nothing is changed there.
 *
 *   node scrape.mjs                 all articles
 *   node scrape.mjs --limit 5       first 5 (test)
 *
 * Per article: number (legacy id), date, cover photo, and per language the title, the old slug,
 * an intro and the cleaned HTML. Photos are referenced as {{IMG}}/legacy/<file>; import.mjs
 * copies them to the PMS storage and fills in the real address.
 */
import { gunzipSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import * as cheerio from "cheerio";

const BASE = "https://gold-estates.com";
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
const args = process.argv.slice(2);
const LIMIT = args.includes("--limit") ? Number(args[args.indexOf("--limit") + 1]) : Infinity;

/** Old site language prefix → PMS locale. No prefix = Flemish (the old site's main language). */
const LOCALE = { "": "nl-be", nl: "nl", en: "en", fr: "fr", es: "es", de: "de", pl: "pl" };
const ARTICLE = /^https:\/\/gold-estates\.com\/(?:(nl|en|fr|es|de|pl)\/)?(?:nieuws|news|nouvelles|noticias|nachrichten|aktualnosci)\/(\d+)\/([^/]*)\/*$/;

const MONTHS = {
  jan: 1, januari: 1, january: 1, janvier: 1, enero: 1, januar: 1, stycznia: 1, sty: 1, ene: 1, janv: 1,
  feb: 2, februari: 2, february: 2, fevrier: 2, février: 2, febrero: 2, februar: 2, lutego: 2, lut: 2, fev: 2, févr: 2,
  mrt: 3, maart: 3, mar: 3, march: 3, mars: 3, marzo: 3, märz: 3, marca: 3, maerz: 3,
  apr: 4, april: 4, avril: 4, abril: 4, kwietnia: 4, kwi: 4, abr: 4, avr: 4,
  mei: 5, may: 5, mai: 5, mayo: 5, maja: 5, maj: 5,
  jun: 6, juni: 6, june: 6, juin: 6, junio: 6, czerwca: 6, cze: 6,
  jul: 7, juli: 7, july: 7, juillet: 7, julio: 7, lipca: 7, lip: 7, juil: 7,
  aug: 8, augustus: 8, august: 8, août: 8, aout: 8, agosto: 8, sierpnia: 8, sie: 8, ago: 8,
  sep: 9, sept: 9, september: 9, septembre: 9, septiembre: 9, wrzesnia: 9, września: 9, wrz: 9,
  okt: 10, oktober: 10, oct: 10, october: 10, octobre: 10, octubre: 10, października: 10, paz: 10, paź: 10,
  nov: 11, november: 11, novembre: 11, noviembre: 11, listopada: 11, lis: 11,
  dec: 12, december: 12, décembre: 12, decembre: 12, diciembre: 12, dezember: 12, grudnia: 12, gru: 12, dic: 12, déc: 12, dez: 12,
};

/** "Met pensioen in Spanje" → "met-pensioen-in-spanje" (for old URLs without words). */
function slugify(text) {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

function parseDate(text) {
  const m = String(text ?? "").toLowerCase().replace(/\./g, "").match(/(\d{1,2})\s+([a-zäéû]+)\s+(\d{4})/u);
  if (!m) return null;
  const month = MONTHS[m[2]] ?? MONTHS[m[2].slice(0, 3)];
  if (!month) return null;
  return `${m[3]}-${String(month).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
}

async function get(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": UA }, redirect: "follow" });
      if (res.ok) return res;
      if (res.status === 404) return null;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 1000 * (i + 1)));
  }
  return null;
}

async function sitemapUrls() {
  const index = await (await get(`${BASE}/sitemap-index.xml`)).text();
  const maps = [...index.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const urls = [];
  for (const map of maps) {
    const res = await get(map);
    const buf = Buffer.from(await res.arrayBuffer());
    const xml = map.endsWith(".gz") ? gunzipSync(buf).toString("utf8") : buf.toString("utf8");
    urls.push(...[...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim()));
  }
  return urls;
}

/** Topic from the title (the old site's categories are not on the article pages). */
function topicOf(title) {
  const t = title.toLowerCase();
  if (/dubai|emirat|abu dhabi/.test(t)) return "dubai";
  if (/beurs|salon|event|evenement|fair|feria|messe|targi|webinar|infoavond|infosessie/.test(t)) return "events";
  if (/invest|rendement|verhuur|huurinkomst|return|yield|rentab|rendite|zwrot/.test(t)) return "invest";
  if (/kopen|aankoop|koop|hypothe|lening|notaris|belasting|kosten|taks|nie|buy|purchase|mortgage|tax|achat|acheter|hipoteca|comprar|impuesto|kauf|steuer|zakup|podat/.test(t)) return "buying";
  if (/costa|regio|alicante|valencia|murcia|malaga|málaga|marbella|tenerife|torrevieja|benidorm|altea|villajoyosa|javea|jávea|calpe|denia|orihuela|almer|granada|ibiza|mallorca/.test(t)) return "regions";
  return "living";
}

const KEEP_TAGS = new Set([
  "p", "h2", "h3", "h4", "ul", "ol", "li", "a", "strong", "b", "em", "i", "figure", "img",
  "figcaption", "blockquote", "table", "thead", "tbody", "tr", "th", "td", "br", "iframe",
]);

function cleanBody($, root, images) {
  // Drop WordPress comments, scripts, styles and share buttons.
  root.find("script, style, noscript, form, .shares, .share, [class*='share']").remove();
  // Share buttons of the old site (Facebook, Twitter, LinkedIn, Pinterest): drop their block.
  root
    .find("a[href*='sharer'], a[href*='share?url'], a[href*='shareArticle'], a[href*='pinterest.com/pin']")
    .each(function () {
      const block = $(this).parent();
      if (block.is(root)) $(this).remove();
      else block.remove();
    });
  root.contents().each(function walk() {
    if (this.type === "comment") $(this).remove();
    else if (this.type === "tag") $(this).contents().each(walk);
  });
  root.find("*").each(function () {
    const el = $(this);
    const tag = this.tagName?.toLowerCase();
    if (!KEEP_TAGS.has(tag)) {
      el.replaceWith(el.contents());
      return;
    }
    const keep = {};
    if (tag === "a") {
      const href = el.attr("href");
      if (href) keep.href = href.startsWith("/") ? BASE + href : href;
      if (/^https?:/.test(keep.href ?? "") && !/gold-estates\./.test(keep.href)) {
        keep.rel = "noopener";
        keep.target = "_blank";
      }
    }
    if (tag === "img") {
      let src = el.attr("src") ?? el.attr("data-src") ?? "";
      if (src.startsWith("/")) src = BASE + src;
      // Site icons ("back" arrow and the like) are not article photos.
      if (/\/media\/images\/website\//.test(src)) {
        el.remove();
        return;
      }
      const file = decodeURIComponent(src.split("?")[0].split("/").pop() ?? "").replace(/[^\w.-]+/g, "-");
      if (!file) {
        el.remove();
        return;
      }
      images.set(`legacy/${file}`, src);
      keep.src = `{{IMG}}/legacy/${file}`;
      keep.alt = el.attr("alt") ?? "";
      keep.loading = "lazy";
    }
    if (tag === "iframe") {
      const src = el.attr("src") ?? "";
      if (!/youtube|vimeo|google\.com\/maps/.test(src)) {
        el.remove();
        return;
      }
      keep.src = src;
      keep.loading = "lazy";
      keep.allowfullscreen = "";
    }
    if (tag === "td" || tag === "th") {
      if (el.attr("colspan")) keep.colspan = el.attr("colspan");
    }
    for (const name of Object.keys(this.attribs ?? {})) el.removeAttr(name);
    for (const [k, v] of Object.entries(keep)) el.attr(k, v);
  });
  // Empty <strong></strong>, <p>&nbsp;</p> …
  root.find("strong, b, em, i, p, h2, h3, h4").each(function () {
    const el = $(this);
    if (!el.text().replace(/ /g, " ").trim() && !el.find("img, iframe").length) el.remove();
  });
  return root
    .html()
    .replace(/ /g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/>\s+</g, "><")
    .trim();
}

async function readArticle(url) {
  const res = await get(url);
  if (!res) return null;
  const $ = cheerio.load(await res.text());
  const page = $(".page-news-cont [class*=col-lg-8] .page-content").first();
  if (!page.length) return null;
  const title = page.find("h1").first().text().replace(/\s+/g, " ").trim();
  const date = parseDate(page.find(".date").first().text());
  page.find("h1").first().remove();
  page.find(".date").first().remove();
  const images = new Map();
  let html = cleanBody($, page, images);
  // Old page furniture at the end: "Go back" link and the "Share" heading.
  html = html
    .replace(/<a>\s*(?:Ga terug|Terug|Go back|Back|Retour|Volver|Zurück|Wróć|Powrót)\s*<\/a>/gi, "")
    .replace(/<h2>\s*(?:Share|Delen|Deel|Partager|Partagez|Compartir|Teilen|Udostępnij)\s*<\/h2>\s*$/i, "")
    .trim();
  // The first photo is the cover (shown separately on the new site): not again in the text.
  html = html.replace(/^(?:<figure>)?<img [^>]*>(?:<figcaption>[^<]*<\/figcaption>)?(?:<\/figure>)?/, "");
  const text = cheerio.load(html).text().replace(/\s+/g, " ").trim();
  const firstP = cheerio.load(html)("p").first().text().replace(/\s+/g, " ").trim();
  const excerpt = (firstP || text).slice(0, 300).replace(/\s+\S*$/, "") + ((firstP || text).length > 300 ? "…" : "");
  return { title, date, html, text, excerpt, images };
}

async function pool(items, size, fn) {
  const out = [];
  let i = 0;
  await Promise.all(
    Array.from({ length: size }, async () => {
      while (i < items.length) {
        const k = i++;
        out[k] = await fn(items[k], k);
      }
    }),
  );
  return out;
}

const urls = await sitemapUrls();
const byId = new Map();
for (const u of urls) {
  const m = u.match(ARTICLE);
  if (!m) continue;
  const locale = LOCALE[m[1] ?? ""];
  const id = Number(m[2]);
  if (!byId.has(id)) byId.set(id, new Map());
  const known = byId.get(id).get(locale);
  if (!known || (!known.slug && m[3])) byId.get(id).set(locale, { url: u, slug: m[3] });
}
const ids = [...byId.keys()].sort((a, b) => b - a).slice(0, LIMIT);
console.log(`Sitemap: ${byId.size} articles; reading ${ids.length}.`);

let done = 0;
const posts = (
  await pool(ids, 6, async (id) => {
    const versions = byId.get(id);
    const translations = [];
    const allImages = new Map();
    let date = null;
    let base = null;
    // Flemish first: it is the original, the others are compared with it.
    const order = ["nl-be", "nl", "en", "fr", "es", "de", "pl"].filter((l) => versions.has(l));
    for (const locale of order) {
      const v = versions.get(locale);
      const a = await readArticle(v.url);
      if (!a || !a.title || a.text.length < 80) continue;
      // Some language pages only repeat the Dutch text: skip those (not a translation).
      if (base && locale !== "nl" && a.text.slice(0, 400) === base.slice(0, 400)) continue;
      base ??= a.text;
      date ??= a.date;
      for (const [k, src] of a.images) allImages.set(k, src);
      translations.push({
        locale,
        title: a.title,
        slug: v.slug || slugify(a.title),
        excerpt: a.excerpt,
        html: a.html,
        legacy_url: v.url,
      });
    }
    done++;
    if (done % 25 === 0) console.log(`  ${done}/${ids.length}`);
    if (!translations.length) return null;
    const cover = [...allImages.keys()][0] ?? null;
    return {
      legacy_id: id,
      date,
      topic: topicOf(translations[0].title),
      cover,
      images: Object.fromEntries(allImages),
      translations,
    };
  })
).filter(Boolean);

mkdirSync(new URL("./data/", import.meta.url), { recursive: true });
writeFileSync(new URL("./data/posts.json", import.meta.url), JSON.stringify(posts, null, 1));
const perLocale = {};
for (const p of posts) for (const t of p.translations) perLocale[t.locale] = (perLocale[t.locale] ?? 0) + 1;
const imageCount = new Set(posts.flatMap((p) => Object.keys(p.images))).size;
console.log(
  `Done: ${posts.length} articles, ${imageCount} photos, per language ${JSON.stringify(perLocale)}, without date: ${posts.filter((p) => !p.date).length}.`,
);
