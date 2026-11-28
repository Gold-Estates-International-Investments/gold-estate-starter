#!/usr/bin/env node
/**
 * Checks the live website after the domain move (run by a scheduled task, twice a week):
 * 1. is gold-estates.com the new site yet? (if not: nothing to check)
 * 2. do old addresses (old-urls-sample.txt: every page, 200 homes, 60 articles) redirect
 *    permanently (301) to a page that works (200)?
 * 3. do the sitemaps and a sample of the homes in them load?
 * Prints a report; exit code 1 when something needs attention.
 */
import { readFileSync } from "node:fs";

const SITE = (process.env.SITE ?? "https://gold-estates.com").replace(/\/$/, "");
const UA = "GoldEstatesSiteCheck/1.0";

async function get(url, redirect = "follow") {
  try {
    return await fetch(url, { redirect, headers: { "User-Agent": UA } });
  } catch (err) {
    return { status: 0, error: err.message, headers: new Headers(), text: async () => "" };
  }
}

async function pool(items, size, fn) {
  const out = [];
  let i = 0;
  await Promise.all(
    Array.from({ length: size }, async () => {
      while (i < items.length) {
        const k = i++;
        out[k] = await fn(items[k]);
      }
    }),
  );
  return out;
}

const llms = await get(`${SITE}/llms.txt`);
if (llms.status !== 200 || !(await llms.text()).includes("Gold Estates International")) {
  console.log(
    `NOT_MOVED: ${SITE} is not the new website yet (llms.txt missing). Nothing to check.`,
  );
  process.exit(0);
}

const problems = [];
const old = readFileSync(new URL("./old-urls-sample.txt", import.meta.url), "utf8")
  .split("\n")
  .map((l) => l.trim())
  .filter((l) => l.startsWith("http")); // blank lines and # comments are skipped
// A line may name the page it must land on: "https://…/old/ => /projects/new-page".
const results = await pool(old, 6, async (line) => {
  const [u, expected] = line.split(/\s+=>\s+/);
  const path = new URL(u).pathname;
  const first = await get(`${SITE}${path}`, "manual");
  const location = first.headers.get("location");
  if (first.status === 200) return { path, ok: true, note: "same address on the new site" };
  // Old article that no longer exists → blog overview: fine.
  if (first.status !== 301 || !location)
    return { path, ok: false, note: `expected 301, got ${first.status}` };
  const final = await get(new URL(location, SITE).href);
  const target = new URL(location, SITE);
  if (expected && `${target.pathname}${target.search}${target.hash}` !== expected)
    return { path, ok: false, note: `redirects to ${target.pathname}${target.search}${target.hash}, expected ${expected}` };
  return final.status === 200
    ? { path, ok: true, to: location }
    : { path, ok: false, note: `redirects to ${location}, which gives ${final.status}` };
});
const bad = results.filter((r) => !r.ok);
for (const r of bad) problems.push(`Old address ${r.path}: ${r.note}`);

// Sitemaps.
const index = await get(`${SITE}/sitemap.xml`);
const indexXml = index.status === 200 ? await index.text() : "";
// On a test address the sitemaps name the live domain: check them on the tested site.
const onSite = (u) => u.replace(/^https:\/\/(www\.)?gold-estates\.com/, SITE);
const files = [...indexXml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => onSite(m[1]));
if (!files.length) problems.push(`Sitemap index ${SITE}/sitemap.xml: ${index.status}, no files`);
let homeUrls = [];
for (const f of files) {
  const res = await get(f);
  const xml = res.status === 200 ? await res.text() : "";
  const n = (xml.match(/<loc>/g) ?? []).length;
  if (res.status !== 200 || n === 0)
    problems.push(`Sitemap ${f}: status ${res.status}, ${n} addresses`);
  if (/homes-nl-be/.test(f))
    homeUrls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => onSite(m[1]));
}
const sampleHomes = homeUrls.sort(() => Math.random() - 0.5).slice(0, 30);
const homeChecks = await pool(sampleHomes, 5, async (u) => ({ u, s: (await get(u)).status }));
for (const h of homeChecks) if (h.s !== 200) problems.push(`Home in sitemap ${h.u}: ${h.s}`);

// hreflang: every language version listed (with x-default), the page itself among them, and
// every version pointing back (reciprocal), on a sample of pages of each kind.
const FULL_SET = [
  "nl-BE",
  "nl-NL",
  "nl",
  "fr-BE",
  "fr-FR",
  "fr",
  "en",
  "es",
  "pl",
  "de",
  "x-default",
];
const pageCache = new Map();
async function langInfo(url) {
  if (pageCache.has(url)) return pageCache.get(url);
  const res = await get(url);
  const html = res.status === 200 ? await res.text() : "";
  const alts = new Map();
  for (const m of html.matchAll(/<link[^>]+rel="alternate"[^>]*>/gi)) {
    const lang = m[0].match(/hreflang="([^"]+)"/i)?.[1];
    const href = m[0].match(/href="([^"]+)"/i)?.[1];
    if (lang && href) alts.set(lang, onSite(href.replace(/&amp;/g, "&")));
  }
  const canonical = onSite(
    (html.match(/<link[^>]+rel="canonical"[^>]+href="([^"]+)"/i)?.[1] ?? "").replace(/&amp;/g, "&"),
  );
  const info = { status: res.status, alts, canonical };
  pageCache.set(url, info);
  return info;
}
const fromSitemap = async (name, n) => {
  const f = files.find((x) => x.includes(`/sitemaps/${name}.xml`));
  if (!f) return [];
  const xml = await (await get(f)).text();
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)]
    .map((m) => onSite(m[1]))
    .sort(() => Math.random() - 0.5)
    .slice(0, n);
};
const hreflangPages = [
  `${SITE}/`,
  `${SITE}/nl-be`,
  `${SITE}/nl`,
  `${SITE}/fr-be`,
  `${SITE}/fr`,
  `${SITE}/es`,
  `${SITE}/pl`,
  `${SITE}/de`,
  `${SITE}/properties`,
  `${SITE}/privacy`,
  `${SITE}/legal-information`,
  ...sampleHomes.slice(0, 3),
  ...(await fromSitemap("projects", 2)),
  ...(await fromSitemap("blog", 2)),
  ...(await fromSitemap("guides", 2)),
];
let hreflangChecked = 0;
for (const url of hreflangPages) {
  const page = await langInfo(url);
  if (page.status !== 200) continue;
  hreflangChecked++;
  const self = page.canonical || url;
  if (!page.alts.size) {
    problems.push(`hreflang missing on ${url}`);
    continue;
  }
  if (![...page.alts.values()].includes(self))
    problems.push(`hreflang on ${url}: the page itself is not among its versions`);
  if (!page.alts.has("x-default")) problems.push(`hreflang on ${url}: no x-default`);
  // Pages that exist in every language must list the full set.
  if (page.alts.size > 3) {
    const missing = FULL_SET.filter((c) => !page.alts.has(c));
    if (missing.length) problems.push(`hreflang on ${url}: missing ${missing.join(", ")}`);
  }
  for (const [lang, href] of page.alts) {
    if (lang === "x-default" || href === self) continue;
    const other = await langInfo(href);
    if (other.status !== 200)
      problems.push(`hreflang ${lang} on ${url} → ${href} gives ${other.status}`);
    else if (![...other.alts.values()].includes(self))
      problems.push(`hreflang not reciprocal: ${href} (${lang}) does not point back to ${self}`);
  }
}

// Cards in the overviews: every card links to a home page that works; no sample homes.
const overviews = ["/nl-be", "/nl-be/aanbod", "/nl-be/aanbod?q=Dubai", "/nl-be/aanbod?q=Marbella"];
let cardsChecked = 0;
for (const path of overviews) {
  const res = await get(`${SITE}${path}`);
  const html = res.status === 200 ? await res.text() : "";
  if (res.status !== 200) {
    problems.push(`Overview ${path}: ${res.status}`);
    continue;
  }
  const cards = html.split(/<article class="card"/).slice(1).map((c) => c.split("</article>")[0]);
  if (!cards.length) problems.push(`Overview ${path}: no cards`);
  if (/card-sample|AE-SAMPLE|ES-SAMPLE/.test(html)) problems.push(`Overview ${path}: shows sample homes`);
  const links = [];
  cards.forEach((c, i) => {
    const href = c.match(/class="card-link"[^>]*href="([^"]+)"|href="([^"]+)"[^>]*class="card-link"/);
    const url = href?.[1] ?? href?.[2];
    if (!url) problems.push(`Overview ${path}: card ${i + 1} has no link`);
    else links.push(url.replace(/&amp;/g, "&"));
  });
  const checked = await pool([...new Set(links)], 5, async (u) => ({ u, s: (await get(new URL(u, SITE).href)).status }));
  for (const c of checked) if (c.s !== 200) problems.push(`Overview ${path}: card link ${c.u} gives ${c.s}`);
  cardsChecked += cards.length;
}

// Region and town pages (src/components/areas): in the sitemap, answering 200, with a
// canonical to themselves and a title.
const areasXml = await (await get(`${SITE}/sitemaps/areas.xml`)).text().catch(() => "");
const areaUrls = [...areasXml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => onSite(m[1]));
if (!areaUrls.length) problems.push("Sitemap areas.xml: no region or town pages");
const areaSample = areaUrls.sort(() => Math.random() - 0.5).slice(0, 15);
const areaChecks = await pool(areaSample, 5, async (u) => {
  const res = await get(u);
  const html = res.status === 200 ? await res.text() : "";
  const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
  return { u, s: res.status, canonical: canonical && onSite(canonical), title: /<title>[^<]{10,}/.test(html) };
});
for (const c of areaChecks) {
  if (c.s !== 200) problems.push(`Area page ${c.u}: ${c.s}`);
  else if (c.canonical !== c.u) problems.push(`Area page ${c.u}: canonical ${c.canonical}`);
  else if (!c.title) problems.push(`Area page ${c.u}: no title`);
}

// Search by town (the buttons on sold homes link to ?q=<town>): never 0 results and never
// every home; the town's own homes, or the nearest towns with the note "… wel in de buurt".
const TOWNS = [
  "Villajoyosa", "La Vila Joiosa", "Callao Salvaje", "Mutxamel", "Estepona", "Fuengirola",
  "Manilva", "Marbella", "Mijas", "Orihuela", "Villamartín", "Villaricos", "Villena",
];
const countOf = (html) => Number((html.match(/class="count num">([\d.,\s]+)/)?.[1] ?? "0").replace(/\D/g, ""));
const allHomes = countOf(await (await get(`${SITE}/nl-be/aanbod`)).text());
const townChecks = await pool(TOWNS, 4, async (town) => {
  const res = await get(`${SITE}/nl-be/aanbod?q=${encodeURIComponent(town)}`);
  const html = res.status === 200 ? await res.text() : "";
  return { town, status: res.status, n: countOf(html), near: /class="place-note"/.test(html) };
});
for (const c of townChecks) {
  if (c.status !== 200) problems.push(`Search "${c.town}": ${c.status}`);
  else if (!c.n) problems.push(`Search "${c.town}": 0 results`);
  else if (allHomes && c.n >= allHomes) problems.push(`Search "${c.town}": shows every home (${c.n})`);
}

console.log(`Site check ${new Date().toISOString().slice(0, 16)} – ${SITE}`);
console.log(`Old addresses checked: ${results.length}, working: ${results.length - bad.length}`);
console.log(
  `Sitemap files: ${files.length}, homes in nl-be sitemap: ${homeUrls.length}, sample checked: ${homeChecks.length}`,
);
console.log(
  `hreflang checked on ${hreflangChecked} pages (${pageCache.size} pages loaded for reciprocity)`,
);
console.log(`Region and town pages in the sitemap: ${areaUrls.length}, sample checked: ${areaChecks.length}`);
console.log(
  `Town searches: ${townChecks.map((c) => `${c.town} ${c.n}${c.near ? " (in de buurt)" : ""}`).join(", ")}`,
);
console.log(
  problems.length
    ? `\nNEEDS ATTENTION (${problems.length}):\n- ${problems.slice(0, 60).join("\n- ")}`
    : "\nALL OK",
);
if (problems.length) process.exitCode = 1;
