#!/usr/bin/env node
/**
 * Checks the live website after the domain move (run by a scheduled task, twice a week):
 * 1. is gold-estates.com the new site yet? (if not: nothing to check)
 * 2. do old addresses (old-urls-sample.txt: every page, 200 homes, 60 articles) redirect
 *    permanently (301) to a page that works (200)?
 * 3. do the sitemaps load, and does EVERY address in them (homes included) answer 200 at once,
 *    without a redirect? (HOMES_SAMPLE=n checks only n homes per language, for a quick run)
 * 4. do the known problem addresses (Search Console, 4 Dec 2026) answer as they should: one
 *    301 straight to a page that answers 200, a 200, or a 410 for old technical addresses?
 * 5. internal links: on a sample of pages (CRAWL_PAGES, default 120), does every link to our
 *    own site answer 200 at once (no 404, no redirect), and is there never "/null" or
 *    "/undefined" in a link?
 * 6. fixed addresses (db/pms/089): every home and project in the sitemaps has the format
 *    /<language>/<word>/<reference or project key>/<keywords>; per language FIXED_HOMES (20)
 *    homes and FIXED_PROJECTS (5) projects answer 200 with a canonical to themselves and
 *    hreflang in the same format; the title address of before 7 Dec 2026
 *    (title-urls-sample.txt), an older title, the reference alone, wrong keywords and old
 *    Mediaelx links give exactly one 301 to the right fixed address. A home whose address
 *    changed since the last run (fixed-urls-snapshot.json; only "URL bijwerken" may do that)
 *    is reported: a rewritten title must never change it.
 * Prints a report; exit code 1 when something needs attention.
 */
import { readFileSync, writeFileSync } from "node:fs";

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
  // One step: the address it sends to must answer 200 itself, not redirect again.
  const final = await get(new URL(location, SITE).href, "manual");
  const target = new URL(location, SITE);
  if (expected && `${target.pathname}${target.search}${target.hash}` !== expected)
    return {
      path,
      ok: false,
      note: `redirects to ${target.pathname}${target.search}${target.hash}, expected ${expected}`,
    };
  return final.status === 200
    ? { path, ok: true, to: location }
    : {
        path,
        ok: false,
        note: `redirects to ${location}, which gives ${final.status}${final.status >= 300 && final.status < 400 ? " (a second redirect)" : ""}`,
      };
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
const sitemapUrls = [];
const HOMES_SAMPLE = Number(process.env.HOMES_SAMPLE ?? 0);
for (const f of files) {
  const res = await get(f);
  const xml = res.status === 200 ? await res.text() : "";
  const n = (xml.match(/<loc>/g) ?? []).length;
  if (res.status !== 200 || n === 0)
    problems.push(`Sitemap ${f}: status ${res.status}, ${n} addresses`);
  let locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) =>
    onSite(m[1].replace(/&amp;/g, "&")),
  );
  if (/homes-nl-be/.test(f)) homeUrls = locs;
  if (HOMES_SAMPLE && /\/homes-/.test(f))
    locs = locs.sort(() => Math.random() - 0.5).slice(0, HOMES_SAMPLE);
  sitemapUrls.push(...locs);
  // Every language version named in the sitemap (hreflang) must be a page that answers 200.
  if (!/\/homes-/.test(f) || /homes-nl-be/.test(f))
    for (const m of xml.matchAll(/hreflang="[^"]+" href="([^"]+)"/g))
      sitemapUrls.push(onSite(m[1].replace(/&amp;/g, "&")));
}
// Every address in every sitemap: 200 at once, never a redirect or an error.
const uniqueSitemapUrls = [...new Set(sitemapUrls)];
const sitemapChecks = await pool(uniqueSitemapUrls, 10, async (u) => {
  const r = await get(u, "manual");
  await r.body?.cancel?.().catch(() => {});
  return { u, s: r.status, to: r.headers.get("location") };
});
const sitemapBad = sitemapChecks.filter((c) => c.s !== 200);
for (const c of sitemapBad.slice(0, 40))
  problems.push(`In sitemap but not 200: ${c.u} → ${c.s}${c.to ? ` ${c.to}` : ""}`);
if (sitemapBad.length > 40)
  problems.push(`… and ${sitemapBad.length - 40} more sitemap addresses not 200`);
const sampleHomes = homeUrls.sort(() => Math.random() - 0.5).slice(0, 30);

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
  const cards = html
    .split(/<article class="card"/)
    .slice(1)
    .map((c) => c.split("</article>")[0]);
  if (!cards.length) problems.push(`Overview ${path}: no cards`);
  if (/card-sample|AE-SAMPLE|ES-SAMPLE/.test(html))
    problems.push(`Overview ${path}: shows sample homes`);
  const links = [];
  cards.forEach((c, i) => {
    const href = c.match(
      /class="card-link"[^>]*href="([^"]+)"|href="([^"]+)"[^>]*class="card-link"/,
    );
    const url = href?.[1] ?? href?.[2];
    if (!url) problems.push(`Overview ${path}: card ${i + 1} has no link`);
    else links.push(url.replace(/&amp;/g, "&"));
  });
  const checked = await pool([...new Set(links)], 5, async (u) => ({
    u,
    s: (await get(new URL(u, SITE).href)).status,
  }));
  for (const c of checked)
    if (c.s !== 200) problems.push(`Overview ${path}: card link ${c.u} gives ${c.s}`);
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
  return {
    u,
    s: res.status,
    canonical: canonical && onSite(canonical),
    title: /<title>[^<]{10,}/.test(html),
  };
});
for (const c of areaChecks) {
  if (c.s !== 200) problems.push(`Area page ${c.u}: ${c.s}`);
  else if (c.canonical !== c.u) problems.push(`Area page ${c.u}: canonical ${c.canonical}`);
  else if (!c.title) problems.push(`Area page ${c.u}: no title`);
}

// Search by town (the buttons on sold homes link to ?q=<town>): never 0 results and never
// every home; the town's own homes, or the nearest towns with the note "… wel in de buurt".
const TOWNS = [
  "Villajoyosa",
  "La Vila Joiosa",
  "Callao Salvaje",
  "Mutxamel",
  "Estepona",
  "Fuengirola",
  "Manilva",
  "Marbella",
  "Mijas",
  "Orihuela",
  "Villamartín",
  "Villaricos",
  "Villena",
];
const countOf = (html) =>
  Number((html.match(/class="count num">([\d.,\s]+)/)?.[1] ?? "0").replace(/\D/g, ""));
const allHomes = countOf(await (await get(`${SITE}/nl-be/aanbod`)).text());
const townChecks = await pool(TOWNS, 4, async (town) => {
  const res = await get(`${SITE}/nl-be/aanbod?q=${encodeURIComponent(town)}`);
  const html = res.status === 200 ? await res.text() : "";
  return { town, status: res.status, n: countOf(html), near: /class="place-note"/.test(html) };
});
for (const c of townChecks) {
  if (c.status !== 200) problems.push(`Search "${c.town}": ${c.status}`);
  else if (!c.n) problems.push(`Search "${c.town}": 0 results`);
  else if (allHomes && c.n >= allHomes)
    problems.push(`Search "${c.town}": shows every home (${c.n})`);
}

// Known problem addresses (Search Console, 4 Dec 2026): what each must answer, in one step.
// "301 <target>": a permanent redirect straight to <target> (a path; "*" = any), which itself
// answers 200. "200": the page itself. "410": gone for good (old technical addresses).
const EXPECT = [
  ["/nl/regios/dubai/madinat-al-mataar", "301 /nl/regios/dubai"],
  ["/de/regionen/costa-blanca-sued/almoradi", "301 /de/regionen/costa-blanca-sued"],
  ["/pl/regiony/dubai/arabian-ranches", "301 /pl/regiony/dubai"],
  ["/de/regionen/costa-del-sol/sotogrande", "301 /de/regionen/costa-del-sol"],
  ["/fr-be/regions/costa-del-sol/sotogrande", "301 /fr-be/regions/costa-del-sol"],
  ["/fr/regions/costa-blanca-nord/lliber", "301 /fr/regions/costa-blanca-nord"],
  ["/regions/dubai/the-greens", "301 /regions/dubai"],
  ["/es/regiones/dubai/dubai-land", "301 /es/regiones/dubai"],
  ["/nl/regios/costa-blanca-zuid/rafal", "301 /nl/regios/costa-blanca-zuid"],
  ["/nl/regios/costa-blanca-zuid/rafal/villas", "301 /nl/regios/costa-blanca-zuid"],
  ["/de/regionen/costa-del-sol/the-paradise", "301 /de/regionen/costa-del-sol"],
  ["/fr-be/regions/dubai/al-safouh-first", "301 /fr-be/regions/dubai"],
  ["/fr/regions/costa-blanca-sud/hondon-de-los-frailes", "301 /fr/regions/costa-blanca-sud"],
  [
    "/de/eigentum/2715/villa/neue-gebaude/spanien/alicante/benitachell/cumbres-del-sol/",
    "301 /de/immobilien/ge-vil-alica-i14675/*",
  ],
  ["/nl/woning/1042/villa/nieuwbouw/spanje/malaga/ojen/x/", "301 /nl/aanbod/ge-vil-malag-i7471/*"],
  ["/", "200"],
  ["/nl-be", "200"],
  ["/properties/null", "301 /properties"],
  ["/nl/aanbod/null", "301 /nl/aanbod"],
  ["/blog/null", "301 /blog"],
  ["/es/guias/null", "301 /es/guias"],
  ["/pl/poradniki/barometr-rynku-dubaju-grudzien-2026", "301 /pl/poradniki/*"],
  ["/guides/spain-market-barometer-december-2026-denia-to-estepona-and-tenerife", "301 /guides/*"],
  ["/guides/dubai-market-barometer-december-2026-sales-rents-off-plan-new-builds", "301 /guides/*"],
  ["/15-tips-om-de-spaanse-bureaucratie-te-verslaan", "301 *"],
  ["/iconic-event-registration", "301 /nl-be/projecten/*"],
  ["/pure-sea", "301 /nl-be/projecten/*"],
  ["/exclusief-vastgoed", "301 /nl-be/aanbod?sort=desc"],
  ["/belgische-tv-kijken-in-spanje", "301 /nl-be/blog/232-*"],
  ["/woningen", "301 /nl-be/aanbod"],
  ["/en/privacy", "301 /privacy"],
  ["/sitemap", "301 /nl-be"],
  ["/img/obra-nueva-apartment-mutxamel-parque-rio_18846_xl.jpg", "301 /nl-be/aanbod?q=Mutxamel"],
  ["/modules/property/save_web.php?id=1", "410"],
  ["/favicon.ico", "200"],
  ["/apple-touch-icon.png", "200"],
  ["/apple-touch-icon-precomposed.png", "200"],
];
const matches = (path, want) =>
  want === "*" || (want.endsWith("*") ? path.startsWith(want.slice(0, -1)) : path === want);
const expectChecks = await pool(EXPECT, 4, async ([path, want]) => {
  const [code, target] = want.split(" ");
  const r = await get(`${SITE}${path}`, "manual");
  await r.body?.cancel?.().catch(() => {});
  if (String(r.status) !== code) return `${path}: expected ${code}, got ${r.status}`;
  if (code !== "301") return null;
  const loc = new URL(r.headers.get("location") ?? "", SITE);
  const to = `${loc.pathname}${loc.search}`;
  if (!matches(to, target)) return `${path}: 301 to ${to}, expected ${target}`;
  const next = await get(loc.href, "manual");
  await next.body?.cancel?.().catch(() => {});
  return next.status === 200
    ? null
    : `${path}: 301 to ${to}, which gives ${next.status} (not one step to a 200)`;
});
for (const e of expectChecks) if (e) problems.push(`Example ${e}`);

// Fixed addresses (db/pms/089).
const LISTINGS = {
  nl: "/nl/aanbod",
  "nl-be": "/nl-be/aanbod",
  en: "/properties",
  fr: "/fr/biens",
  "fr-be": "/fr-be/biens",
  es: "/es/propiedades",
  pl: "/pl/nieruchomosci",
  de: "/de/immobilien",
};
const PROJECTS = {
  nl: "/nl/projecten",
  "nl-be": "/nl-be/projecten",
  en: "/projects",
  fr: "/fr/projets",
  "fr-be": "/fr-be/projets",
  es: "/es/proyectos",
  pl: "/pl/inwestycje",
  de: "/de/projekte",
};
const WORDS = "[a-z0-9]+(?:-[a-z0-9]+)*";
const HOME_RE = new RegExp(
  `^(${Object.values(LISTINGS).join("|")})/(ge-[a-z]+-[a-z]+-i\\d+)/(${WORDS})$`,
);
const PROJECT_RE = new RegExp(`^(${Object.values(PROJECTS).join("|")})/([a-z0-9-]+)/(${WORDS})$`);
const pathOf = (u) => new URL(u).pathname;
const fixedHomes = new Map(); // "/nl/aanbod|ge-app-malag-i7683" → fixed path
let formatBad = 0;
for (const u of uniqueSitemapUrls) {
  const path = pathOf(u);
  const isHome = Object.values(LISTINGS).some((b) => path.startsWith(`${b}/`));
  const isProject = Object.values(PROJECTS).some((b) => path.startsWith(`${b}/`));
  if (!isHome && !isProject) continue;
  const m = path.match(isHome ? HOME_RE : PROJECT_RE);
  if (!m) {
    if (++formatBad <= 20) problems.push(`Sitemap address not in the fixed format: ${path}`);
    continue;
  }
  if (isHome) {
    if (m[3].length > 60 || m[3].split("-").length > 6)
      problems.push(`Keywords too long (${m[3].length} chars): ${path}`);
    fixedHomes.set(`${m[1]}|${m[2]}`, path);
  }
}
if (formatBad > 20) problems.push(`… and ${formatBad - 20} more sitemap addresses not fixed`);

// One step: path → exactly one 301 to `want` (a fixed path), which answers 200.
let offline = 0;
async function oneStepTo(path, want, mayBeGone = false) {
  const r = await get(`${SITE}${path}`, "manual");
  await r.body?.cancel?.().catch(() => {});
  // A home of the old list that is no longer online (taken offline in the PMS): not found.
  if (mayBeGone && r.status === 404) {
    offline++;
    return null;
  }
  if (r.status !== 301) return `${path}: expected 301, got ${r.status}`;
  const loc = new URL(r.headers.get("location") ?? "", SITE);
  if (want && loc.pathname !== want) return `${path}: 301 to ${loc.pathname}, expected ${want}`;
  const next = await get(loc.href, "manual");
  await next.body?.cancel?.().catch(() => {});
  return next.status === 200 ? null : `${path}: 301 to ${loc.pathname}, which gives ${next.status}`;
}
const pick = (list, n) => [...list].sort(() => Math.random() - 0.5).slice(0, n);
const FIXED_HOMES = Number(process.env.FIXED_HOMES ?? 20);
const FIXED_PROJECTS = Number(process.env.FIXED_PROJECTS ?? 5);
const fixedTests = [];
for (const [code, base] of Object.entries(LISTINGS)) {
  const homes = [...fixedHomes].filter(([k]) => k.startsWith(`${base}|`));
  for (const [k, path] of pick(homes, FIXED_HOMES)) {
    const ref = k.split("|")[1];
    fixedTests.push(["page", path, code]);
    fixedTests.push(["redirect", `${base}/${ref}`, path]); // the reference alone
    fixedTests.push(["redirect", `${base}/${ref}-een-oudere-titel-van-deze-woning`, path]);
    fixedTests.push(["redirect", `${base}/${ref}/iets-anders`, path]); // wrong keywords
  }
  const projects = uniqueSitemapUrls.map(pathOf).filter((p) => p.startsWith(`${PROJECTS[code]}/`));
  for (const path of pick(projects, FIXED_PROJECTS)) {
    fixedTests.push(["page", path, code]);
    fixedTests.push(["redirect", path.split("/").slice(0, -1).join("/"), path]); // key alone
  }
}
// The title addresses of before (sitemaps of 7 Dec 2026): one 301 to the fixed address.
const titleSample = readFileSync(new URL("./title-urls-sample.txt", import.meta.url), "utf8")
  .split("\n")
  .map((l) => l.trim())
  .filter((l) => l.startsWith("/"));
for (const old of titleSample) {
  const base = Object.values(LISTINGS).find((b) => old.startsWith(`${b}/`));
  const ref = old.slice((base ?? "").length + 1).match(/^ge-[a-z]+-[a-z]+-i\d+/)?.[0];
  if (base && ref) {
    const want = fixedHomes.get(`${base}|${ref}`);
    // Still online: one 301 to its fixed address. No longer in the sitemap: may be gone.
    fixedTests.push(want ? ["redirect", old, want] : ["gone", old, null]);
  } else fixedTests.push(["redirect", old, null]);
}
const fixedResults = await pool(fixedTests, 6, async ([kind, path, x]) => {
  if (kind === "redirect") return oneStepTo(path, x);
  if (kind === "gone") return oneStepTo(path, null, true);
  const page = await langInfo(`${SITE}${path}`);
  if (page.status !== 200) return `${path}: ${page.status}`;
  if (pathOf(page.canonical || SITE) !== path) return `${path}: canonical ${page.canonical}`;
  for (const [lang, href] of page.alts) {
    const p = pathOf(href);
    if (!HOME_RE.test(p) && !PROJECT_RE.test(p))
      return `${path}: hreflang ${lang} not in the fixed format: ${p}`;
  }
  return page.alts.size >= 8 ? null : `${path}: only ${page.alts.size} hreflang versions`;
});
const fixedBad = fixedResults.filter(Boolean);
for (const e of fixedBad.slice(0, 40)) problems.push(`Fixed address ${e}`);
if (fixedBad.length > 40)
  problems.push(`… and ${fixedBad.length - 40} more fixed-address problems`);
// Old Mediaelx home links (old-urls-sample.txt) must land on a fixed address (or the search).
for (const r of results)
  if (
    r.ok &&
    r.to &&
    /\/(woning|eigentum|property|propiedad|propriete|nieruchomosc)\/\d+/.test(r.path)
  ) {
    const to = new URL(r.to, SITE).pathname;
    const home = Object.values(LISTINGS).some((b) => to.startsWith(`${b}/`));
    if (home && !HOME_RE.test(to)) problems.push(`Old home link ${r.path} → ${to}: not fixed`);
  }

// The fixed addresses never change by themselves (a rewritten title must not change them):
// compare with the last run. Only "URL bijwerken" in the PMS may change one.
const SNAPSHOT = new URL("./fixed-urls-snapshot.json", import.meta.url);
const nowFixed = Object.fromEntries(
  [...fixedHomes]
    .filter(([k]) => k.startsWith("/nl-be/aanbod|"))
    .map(([k, v]) => [k.split("|")[1], v]),
);
let changedUrls = 0;
let snapshotNote = "";
if (Object.keys(nowFixed).length) {
  let before = null;
  try {
    before = JSON.parse(readFileSync(SNAPSHOT, "utf8"));
  } catch {
    before = null;
  }
  if (before) {
    for (const [ref, path] of Object.entries(nowFixed))
      if (before[ref] && before[ref] !== path) {
        changedUrls++;
        if (changedUrls <= 20)
          problems.push(
            `Fixed address changed: ${before[ref]} → ${path} (only "URL bijwerken" may)`,
          );
      }
    snapshotNote = `${changedUrls} changed since the last run`;
  } else snapshotNote = "first run, snapshot made";
  if (process.env.WRITE_SNAPSHOT !== "0")
    writeFileSync(SNAPSHOT, `${JSON.stringify({ ...(before ?? {}), ...nowFixed }, null, 0)}\n`);
}

// Internal links: every link to our own site on a sample of pages answers 200 at once.
const CRAWL_PAGES = Number(process.env.CRAWL_PAGES ?? 120);
const crawlFrom = [
  ...uniqueSitemapUrls.filter(
    (u) => !/\/(aanbod|properties|biens|propiedades|nieruchomosci|immobilien)\//.test(u),
  ),
  ...homeUrls,
]
  .sort(() => Math.random() - 0.5)
  .slice(0, CRAWL_PAGES);
const linkFrom = new Map();
await pool(crawlFrom, 6, async (u) => {
  const r = await get(u);
  const html = r.status === 200 ? await r.text() : "";
  for (const m of html.matchAll(/<(?:a|link)\b[^>]*\bhref="([^"#]*)"/gi)) {
    const raw = m[1].replace(/&amp;/g, "&");
    if (!raw || /^(mailto|tel|javascript|whatsapp|sms):/i.test(raw)) continue;
    let abs;
    try {
      abs = new URL(raw, u);
    } catch {
      continue;
    }
    if (abs.origin !== new URL(SITE).origin) continue;
    if (/^\/(api|pms-admin|assets|fonts|_build|cdn-cgi)\//.test(abs.pathname)) continue;
    if (/\.(css|js|svg|png|jpe?g|webp|avif|ico|woff2?|xml|txt|pdf)$/i.test(abs.pathname)) continue;
    if (/\/(null|undefined)(?:[/?#-]|$)/i.test(abs.pathname))
      problems.push(`Link with "null"/"undefined" on ${u}: ${abs.pathname}`);
    const key = `${abs.pathname}${abs.search}`;
    if (!linkFrom.has(key)) linkFrom.set(key, u);
  }
});
const linkChecks = await pool([...linkFrom.keys()], 10, async (path) => {
  const r = await get(`${SITE}${path}`, "manual");
  await r.body?.cancel?.().catch(() => {});
  return { path, s: r.status, to: r.headers.get("location") };
});
const linkBad = linkChecks.filter((c) => c.s !== 200);
for (const c of linkBad.slice(0, 40))
  problems.push(
    `Internal link ${c.path} (on ${linkFrom.get(c.path)}): ${c.s}${c.to ? ` → ${c.to}` : ""}`,
  );
if (linkBad.length > 40) problems.push(`… and ${linkBad.length - 40} more internal links not 200`);

console.log(`Site check ${new Date().toISOString().slice(0, 16)} – ${SITE}`);
console.log(
  `Sitemap addresses checked: ${uniqueSitemapUrls.length} (incl. hreflang versions), not 200 at once: ${sitemapBad.length}`,
);
console.log(
  `Known problem addresses: ${EXPECT.length}, wrong: ${expectChecks.filter(Boolean).length}`,
);
console.log(
  `Internal links: ${linkChecks.length} unique links on ${crawlFrom.length} pages, not 200 at once: ${linkBad.length}`,
);
console.log(`Old addresses checked: ${results.length}, working: ${results.length - bad.length}`);
console.log(
  `Fixed addresses: ${fixedHomes.size} homes in the sitemaps, ${formatBad} not in the fixed format; ${fixedTests.length} tests (pages, reference alone, older title, wrong keywords, key alone, ${titleSample.length} title addresses of before), failed: ${fixedBad.length}, no longer online (404): ${offline}; ${snapshotNote}`,
);
console.log(`Sitemap files: ${files.length}, homes in nl-be sitemap: ${homeUrls.length}`);
console.log(
  `hreflang checked on ${hreflangChecked} pages (${pageCache.size} pages loaded for reciprocity)`,
);
console.log(
  `Region and town pages in the sitemap: ${areaUrls.length}, sample checked: ${areaChecks.length}`,
);
console.log(
  `Town searches: ${townChecks.map((c) => `${c.town} ${c.n}${c.near ? " (in de buurt)" : ""}`).join(", ")}`,
);
console.log(
  problems.length
    ? `\nNEEDS ATTENTION (${problems.length}):\n- ${problems.slice(0, 60).join("\n- ")}`
    : "\nALL OK",
);
if (problems.length) process.exitCode = 1;
