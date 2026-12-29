/**
 * The sources of the SEO & Site Health dashboard (db/pms/092). Each returns
 * { items, summary, detail?, credits? } and throws on failure; run.mjs logs every run in the PMS.
 */
import { connect } from "node:tls";
import {
  api,
  day,
  env,
  googleToken,
  GSC_PROPERTY,
  http,
  INDEXNOW_KEY,
  IS_PROD,
  json,
  LIMIT,
  num,
  pool,
  PUBLIC_URL,
  saveFacts,
  SCOPE,
  sitemapUrls,
  sleep,
  syncUrls,
} from "./lib.mjs";

// ---------------------------------------------------------------------------------------------
// 1. IndexNow (Bing, Yandex, Seznam, Naver …): new and changed URLs of the sitemaps.
export async function indexnow() {
  const urls = await syncUrls();
  const { urls: todo } = await api({
    action: "seo_urls_list",
    mode: "indexnow",
    limit: LIMIT ?? 10000,
  });
  if (!todo.length)
    return { items: 0, summary: `${urls.length} URL's in de sitemaps; niets nieuw of gewijzigd.` };
  if (!IS_PROD)
    return {
      items: 0,
      summary: `Preview: ${todo.length} URL's zouden ingediend worden (niet verstuurd).`,
    };
  // The key file must be online, or IndexNow refuses everything.
  const keyUrl = `${PUBLIC_URL}/${INDEXNOW_KEY}.txt`;
  const keyRes = await http(keyUrl);
  const keyText = (await keyRes.text()).trim();
  if (!keyRes.ok || keyText !== INDEXNOW_KEY)
    throw new Error(
      `IndexNow key file not online yet (${keyRes.status} ${keyUrl}): publish the site first.`,
    );
  let sent = 0;
  const codes = [];
  for (let i = 0; i < todo.length; i += 10000) {
    const part = todo.slice(i, i + 10000);
    const res = await http("https://api.indexnow.org/indexnow", {
      method: "POST",
      headers: { "content-type": "application/json; charset=utf-8" },
      body: JSON.stringify({
        host: new URL(PUBLIC_URL).host,
        key: INDEXNOW_KEY,
        keyLocation: keyUrl,
        urlList: part.map((u) => u.url),
      }),
    });
    codes.push(res.status);
    if (res.status !== 200 && res.status !== 202)
      throw new Error(`IndexNow ${res.status}: ${(await res.text()).slice(0, 300)}`);
    for (let j = 0; j < part.length; j += 2000)
      await api({
        action: "seo_urls_save",
        rows: part.slice(j, j + 2000).map((u) => ({
          url: u.url,
          indexnow: true,
          indexnow_lastmod: u.lastmod ?? null,
        })),
      });
    sent += part.length;
  }
  return {
    items: sent,
    summary: `${sent} nieuwe of gewijzigde URL's ingediend bij IndexNow (antwoord ${codes.join(", ")}); ${urls.length} URL's in de sitemaps.`,
    detail: { sample: todo.slice(0, 10).map((u) => u.url) },
  };
}

// ---------------------------------------------------------------------------------------------
// 2. Sitemaps to Search Console: resubmitted only when something changed, at most once a day.
const FEEDS = ["nl-be", "nl", "fr-be", "en"].map((l) => `${PUBLIC_URL}/rss.xml?lang=${l}`);

export async function sitemaps() {
  const { files, urls } = await sitemapUrls();
  const base = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(GSC_PROPERTY)}/sitemaps`;
  const read = await googleToken(SCOPE.gscRead);
  const list = (await json(base, { headers: { Authorization: `Bearer ${read}` } })).sitemap ?? [];
  const known = new Map(list.map((s) => [s.path, s]));
  const newest = urls.reduce((m, u) => (u.lastmod && u.lastmod > m ? u.lastmod : m), "");
  const newestBlog = urls
    .filter((u) => /\/blog\//.test(u.url))
    .reduce((m, u) => (u.lastmod && u.lastmod > m ? u.lastmod : m), "");
  const today = day(0);
  const wanted = [
    { path: `${PUBLIC_URL}/sitemap.xml`, changed: newest },
    ...FEEDS.map((path) => ({ path, changed: newestBlog })),
  ];
  const submitted = [];
  const skipped = [];
  for (const w of wanted) {
    const s = known.get(w.path);
    const last = (s?.lastSubmitted ?? "").slice(0, 10);
    // Never submitted, or changed since the last submission; never twice on one day.
    const due = !s || (w.changed && w.changed >= last && last < today);
    if (!due) {
      skipped.push(w.path);
      continue;
    }
    if (!IS_PROD) {
      skipped.push(`${w.path} (preview: niet ingediend)`);
      continue;
    }
    const write = await googleToken(SCOPE.gscWrite);
    const res = await http(`${base}/${encodeURIComponent(w.path)}`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${write}` },
    });
    if (!res.ok)
      throw new Error(`Submit ${w.path}: ${res.status} ${(await res.text()).slice(0, 300)}`);
    submitted.push(w.path);
  }
  // What Search Console reports per sitemap (errors, warnings, submitted vs indexed).
  const after = submitted.length
    ? ((await json(base, { headers: { Authorization: `Bearer ${read}` } })).sitemap ?? [])
    : list;
  const rows = after.map((s) => {
    const web = (s.contents ?? []).find((c) => c.type === "web") ?? {};
    return {
      date: today,
      key: s.path,
      data: {
        submitted: num(web.submitted),
        indexed: num(web.indexed),
        errors: num(s.errors),
        warnings: num(s.warnings),
        pending: s.isPending ? 1 : 0,
        last_submitted: s.lastSubmitted ?? null,
        last_downloaded: s.lastDownloaded ?? null,
      },
    };
  });
  await saveFacts("gsc_sitemap", rows);
  const errors = rows.reduce((n, r) => n + r.data.errors, 0);
  return {
    items: submitted.length,
    summary: `${submitted.length ? `Ingediend: ${submitted.join(", ")}` : "Niets ingediend (geen wijziging of vandaag al gedaan)"}. ${files.length} sitemapbestanden, laatste wijziging ${newest || "?"}; ${errors} fouten volgens Search Console.`,
    detail: { submitted, skipped, sitemaps: rows.map((r) => ({ path: r.key, ...r.data })) },
  };
}

// ---------------------------------------------------------------------------------------------
// 4. Index check (URL Inspection API, at most 2,000 a day): per night a part of the URLs.
export async function index() {
  const urls = await syncUrls();
  const { urls: todo } = await api({
    action: "seo_urls_list",
    mode: "inspect",
    limit: LIMIT ?? 400,
  });
  const token = await googleToken(SCOPE.gscRead);
  let quota = false;
  const inspect = async (u) => {
    if (quota) return null;
    try {
      const r = await json(
        "https://searchconsole.googleapis.com/v1/urlInspection/index:inspect",
        {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
          body: JSON.stringify({ inspectionUrl: u.url, siteUrl: GSC_PROPERTY, languageCode: "nl" }),
        },
        { tries: 2 },
      );
      const s = r.inspectionResult?.indexStatusResult ?? {};
      return {
        url: u.url,
        indexed: s.verdict === "PASS",
        verdict: s.verdict ?? null,
        coverage: s.coverageState ?? null,
        last_crawl: s.lastCrawlTime ?? null,
        google_canonical: s.googleCanonical ?? null,
      };
    } catch (e) {
      if (/429|quota/i.test(String(e))) quota = true;
      console.log(`  ${u.url}: ${String(e).slice(0, 160)}`);
      return null;
    }
  };
  const results = await pool(todo, 4, inspect);
  const done = results.filter(Boolean);
  for (let i = 0; i < done.length; i += 500)
    await api({ action: "seo_urls_save", rows: done.slice(i, i + 500) });
  const indexed = done.filter((r) => r.indexed).length;
  // Alert: blog articles and guides that Google has not indexed for 7 days or more.
  const { urls: late } = await api({ action: "seo_not_indexed", limit: 200 });
  let content = late.filter((u) => u.kind === "blog" || u.kind === "guide");
  // Check those again now before raising the alert: the saved status can be days old (29 Dec
  // 2026: /blog/343 and /de/blog/300 were indexed long before the alert named them).
  const fresh = new Set(done.map((r) => r.url));
  const again = (
    await pool(content.filter((u) => !fresh.has(u.url)).slice(0, 25), 4, inspect)
  ).filter(Boolean);
  if (again.length) {
    await api({ action: "seo_urls_save", rows: again });
    const nowIndexed = new Set(again.filter((r) => r.indexed).map((r) => r.url));
    content = content.filter((u) => !nowIndexed.has(u.url));
  }
  if (IS_PROD) {
    if (content.length)
      await api({
        action: "alert_raise",
        key: "seo:not-indexed",
        title: `${content.length} artikels of gidsen al 7+ dagen niet in Google`,
        detail: `Bijvoorbeeld ${content
          .slice(0, 3)
          .map((u) => u.url.replace(PUBLIC_URL, ""))
          .join(", ")}. Zie PMS → SEO → Dashboard.`,
        url: `${PUBLIC_URL}/pms-admin/seo`,
      });
    else await api({ action: "alert_resolve", key: "seo:not-indexed" });
  }
  if (!done.length && todo.length)
    throw new Error(`No URL could be inspected${quota ? " (quota)" : ""}.`);
  return {
    items: done.length,
    summary: `${done.length} URL's gecontroleerd: ${indexed} geïndexeerd, ${done.length - indexed} niet${quota ? " (dagquotum bereikt)" : ""}. ${late.length} pagina's al 7+ dagen niet geïndexeerd (zonder woningen), waarvan ${content.length} artikels of gidsen.`,
    detail: {
      not_indexed: done
        .filter((r) => !r.indexed)
        .slice(0, 20)
        .map((r) => [r.url, r.coverage]),
    },
  };
}

// ---------------------------------------------------------------------------------------------
// 5. Bing Webmaster Tools: traffic per day, search terms and pages (weekly buckets), crawl.
const bingDate = (s) => {
  const ms = Number(/\/Date\((-?\d+)/.exec(String(s))?.[1]);
  return Number.isFinite(ms) ? new Date(ms).toISOString().slice(0, 10) : null;
};

export async function bing() {
  const key = env.BING_WEBMASTER_API_KEY;
  if (!key) throw new Error("BING_WEBMASTER_API_KEY is not set");
  const call = async (method, params = {}) => {
    const q = new URLSearchParams({ ...params, apikey: key });
    const r = await json(`https://ssl.bing.com/webmaster/api.svc/json/${method}?${q}`);
    return r.d ?? [];
  };
  const sites = await call("GetUserSites");
  const site =
    sites.map((s) => s.Url).find((u) => /^https:\/\/gold-estates\.com\/?$/i.test(u)) ??
    sites.map((s) => s.Url).find((u) => /gold-estates\.com/i.test(u));
  if (!site)
    throw new Error(
      `gold-estates.com not found in Bing Webmaster (sites: ${sites.map((s) => s.Url).join(", ")})`,
    );
  const span = (rows) => {
    const ds = rows.map((r) => r.date).sort();
    return ds.length ? { from: ds[0], to: ds.at(-1) } : undefined;
  };
  const out = {};
  const traffic = (await call("GetRankAndTrafficStats", { siteUrl: site }))
    .map((r) => ({
      date: bingDate(r.Date),
      key: "site",
      data: { clicks: num(r.Clicks), impressions: num(r.Impressions) },
    }))
    .filter((r) => r.date);
  out.days = await saveFacts("bing_day", traffic, span(traffic));
  const stats = (rows, keyField) =>
    rows
      .map((r) => ({
        date: bingDate(r.Date),
        key: String(r[keyField] ?? ""),
        data: {
          clicks: num(r.Clicks),
          impressions: num(r.Impressions),
          pos_x_impr: num(r.AvgImpressionPosition) * num(r.Impressions),
          click_pos_x_clicks: num(r.AvgClickPosition) * num(r.Clicks),
        },
      }))
      .filter((r) => r.date && r.key);
  const queries = stats(await call("GetQueryStats", { siteUrl: site }), "Query");
  out.queries = await saveFacts("bing_query", queries, span(queries));
  const pages = stats(await call("GetPageStats", { siteUrl: site }), "Query");
  out.pages = await saveFacts("bing_page", pages, span(pages));
  try {
    const crawl = (await call("GetCrawlStats", { siteUrl: site }))
      .map((r) => {
        const data = {};
        for (const [k, v] of Object.entries(r)) if (typeof v === "number") data[k] = v;
        return { date: bingDate(r.Date), key: "site", data };
      })
      .filter((r) => r.date);
    out.crawl = await saveFacts("bing_crawl", crawl, span(crawl));
  } catch (e) {
    out.crawl_error = String(e).slice(0, 200);
  }
  const last28 = traffic.filter((r) => r.date >= day(30));
  const clicks = last28.reduce((s, r) => s + r.data.clicks, 0);
  const impressions = last28.reduce((s, r) => s + r.data.impressions, 0);
  return {
    items: out.days + out.queries + out.pages,
    summary: `Bing (${site}): ${clicks} klikken en ${impressions} vertoningen in 30 dagen; ${out.queries} zoekterm-rijen en ${out.pages} pagina-rijen opgeslagen.`,
    detail: out,
  };
}

// ---------------------------------------------------------------------------------------------
// 6. GA4: sessions per landing page and channel, and generate_lead per landing page.
export async function ga4() {
  const property = env.GA4_PROPERTY_ID;
  if (!property) throw new Error("GA4_PROPERTY_ID is not set");
  const token = await googleToken(SCOPE.ga4);
  const days = Number(env.DAYS || 0) || 4;
  const from = day(days);
  const to = day(0);
  const report = async (body) => {
    const rows = [];
    for (let offset = 0; ; offset += 100000) {
      const r = await json(
        `https://analyticsdata.googleapis.com/v1beta/properties/${property}:runReport`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
          body: JSON.stringify({
            ...body,
            dateRanges: [{ startDate: from, endDate: to }],
            limit: 100000,
            offset,
          }),
        },
      );
      rows.push(...(r.rows ?? []));
      if (rows.length >= num(r.rowCount) || !(r.rows ?? []).length) break;
    }
    return rows;
  };
  const d8 = (s) => `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
  let metrics = ["sessions", "engagedSessions", "keyEvents"];
  let landing;
  try {
    landing = await report({
      dimensions: [
        { name: "date" },
        { name: "landingPage" },
        { name: "sessionDefaultChannelGroup" },
      ],
      metrics: metrics.map((name) => ({ name })),
    });
  } catch (e) {
    // keyEvents is missing on older properties: without it.
    metrics = ["sessions", "engagedSessions"];
    console.log(`  GA4 without keyEvents: ${String(e).slice(0, 160)}`);
    landing = await report({
      dimensions: [
        { name: "date" },
        { name: "landingPage" },
        { name: "sessionDefaultChannelGroup" },
      ],
      metrics: metrics.map((name) => ({ name })),
    });
  }
  const landingRows = landing.map((r) => {
    const [date, page, channel] = r.dimensionValues.map((d) => d.value);
    const v = r.metricValues.map((m) => num(m.value));
    return {
      date: d8(date),
      key: page || "(not set)",
      sub: channel || "",
      data: { sessions: v[0], engaged: v[1], ...(v.length > 2 ? { key_events: v[2] } : {}) },
    };
  });
  const leads = await report({
    dimensions: [
      { name: "date" },
      { name: "landingPage" },
      { name: "sessionDefaultChannelGroup" },
      { name: "pagePath" },
    ],
    metrics: [{ name: "eventCount" }],
    dimensionFilter: {
      filter: {
        fieldName: "eventName",
        stringFilter: { matchType: "EXACT", value: "generate_lead" },
      },
    },
  });
  const leadRows = leads.map((r) => {
    const [date, page, channel, path] = r.dimensionValues.map((d) => d.value);
    return {
      date: d8(date),
      key: page || "(not set)",
      sub: `${channel || ""}\t${path || ""}`,
      data: { leads: num(r.metricValues[0].value) },
    };
  });
  const a = await saveFacts("ga4_landing", landingRows, { from, to });
  const b = await saveFacts("ga4_lead", leadRows, { from, to });
  const sessions = landingRows.reduce((s, r) => s + r.data.sessions, 0);
  const n = leadRows.reduce((s, r) => s + r.data.leads, 0);
  return {
    items: a + b,
    summary: `GA4 ${from} t/m ${to}: ${sessions} sessies, ${n} generate_lead-events; ${a} + ${b} rijen opgeslagen.`,
  };
}

// ---------------------------------------------------------------------------------------------
// 7. PageSpeed Insights (mobile) of the main pages, and Chrome UX Report (real visitors).
export async function pagespeed() {
  const key = env.PAGESPEED_API_KEY;
  if (!key) throw new Error("PAGESPEED_API_KEY is not set");
  const { pages } = await api({ action: "seo_top_pages", days: 28, limit: 20 });
  const list = [
    "/nl-be",
    "/nl",
    "/fr-be",
    "/",
    ...pages.map((p) => p.key).filter((k) => k.startsWith("/")),
  ];
  const urls = [...new Set(list)]
    .slice(0, LIMIT ?? 15)
    .map((p) => `${PUBLIC_URL}${p === "/" ? "" : p}`);
  const today = day(0);
  const failed = [];
  const rows = (
    await pool(urls, 2, async (url) => {
      try {
        const q = new URLSearchParams({ url, strategy: "mobile", category: "performance", key });
        const r = await json(
          `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${q}`,
          {},
          { timeout: 120_000 },
        );
        const a = r.lighthouseResult?.audits ?? {};
        const f = r.loadingExperience?.metrics ?? {};
        const data = {
          score: Math.round(num(r.lighthouseResult?.categories?.performance?.score) * 100),
          lcp: Math.round(num(a["largest-contentful-paint"]?.numericValue)),
          cls: Math.round(num(a["cumulative-layout-shift"]?.numericValue) * 1000) / 1000,
          tbt: Math.round(num(a["total-blocking-time"]?.numericValue)),
          fcp: Math.round(num(a["first-contentful-paint"]?.numericValue)),
          si: Math.round(num(a["speed-index"]?.numericValue)),
          ttfb: Math.round(num(a["server-response-time"]?.numericValue)),
        };
        if (f.LARGEST_CONTENTFUL_PAINT_MS)
          data.field_lcp = num(f.LARGEST_CONTENTFUL_PAINT_MS.percentile);
        if (f.INTERACTION_TO_NEXT_PAINT)
          data.field_inp = num(f.INTERACTION_TO_NEXT_PAINT.percentile);
        if (f.CUMULATIVE_LAYOUT_SHIFT_SCORE)
          data.field_cls = num(f.CUMULATIVE_LAYOUT_SHIFT_SCORE.percentile) / 100;
        if (r.loadingExperience?.overall_category)
          data.field_ok = r.loadingExperience.overall_category === "FAST" ? 1 : 0;
        console.log(`  ${url}: ${data.score}/100, LCP ${data.lcp} ms`);
        return { date: today, key: url, sub: "mobile", data };
      } catch (e) {
        failed.push(url);
        console.log(`  ${url}: ${String(e).slice(0, 200)}`);
        return null;
      }
    })
  ).filter(Boolean);
  await saveFacts("psi", rows);
  // CrUX: the whole site, phone and desktop (28 days of real Chrome visitors).
  const crux = [];
  for (const formFactor of ["PHONE", "DESKTOP"]) {
    try {
      const r = await json(
        `https://chromeuxreport.googleapis.com/v1/records:queryRecord?key=${key}`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ origin: PUBLIC_URL, formFactor }),
        },
      );
      const m = r.record?.metrics ?? {};
      const p = (k) => num(m[k]?.percentiles?.p75);
      const good = (k) => num(m[k]?.histogram?.[0]?.density);
      crux.push({
        date: today,
        key: PUBLIC_URL,
        sub: formFactor,
        data: {
          lcp: p("largest_contentful_paint"),
          inp: p("interaction_to_next_paint"),
          cls: num(m.cumulative_layout_shift?.percentiles?.p75),
          fcp: p("first_contentful_paint"),
          ttfb: p("experimental_time_to_first_byte"),
          lcp_good: good("largest_contentful_paint"),
          inp_good: good("interaction_to_next_paint"),
          cls_good: good("cumulative_layout_shift"),
        },
      });
    } catch (e) {
      console.log(`  CrUX ${formFactor}: ${String(e).slice(0, 200)}`);
    }
  }
  await saveFacts("crux", crux);
  if (!rows.length) throw new Error(`PageSpeed failed for every page (${failed.length}).`);
  const avg = Math.round(rows.reduce((s, r) => s + r.data.score, 0) / rows.length);
  const phone = crux.find((c) => c.sub === "PHONE")?.data;
  return {
    items: rows.length + crux.length,
    summary: `PageSpeed mobiel: ${rows.length} pagina's, gemiddeld ${avg}/100${failed.length ? `, ${failed.length} mislukt` : ""}. CrUX gsm (echte bezoekers): ${phone ? `LCP ${phone.lcp} ms, INP ${phone.inp} ms, CLS ${phone.cls}` : "geen data (te weinig Chrome-bezoekers)"}.`,
  };
}

// ---------------------------------------------------------------------------------------------
// 8. Positions of the tracked keywords. SE Ranking was a trial (Dec 2026) that will not be paid
// for; without its key, or once it refuses the key, the same table is filled for free from
// Google Search Console (average position over the last 7 days), so the dashboard keeps working.
export async function seranking() {
  if (!env.SERANKING_API_KEY) return gscpos("geen SE Ranking-sleutel");
  try {
    return await serankingApi();
  } catch (e) {
    // 401/402/403: key revoked, trial over or no subscription.
    if (/\b(401|402|403)\b/.test(String(e)))
      return gscpos(`SE Ranking weigert (${String(e).slice(0, 80)})`);
    throw e;
  }
}

/** The keywords SE Ranking tracked (export of 21 Dec 2026), with the market they matter in. */
export const TRACKED_KEYWORDS = [
  ...[
    "gold estates",
    "gold estates spanje",
    "gold estates dubai",
    "gold estates vastgoed",
    "huis kopen spanje",
    "appartement kopen spanje",
    "villa kopen spanje",
    "nieuwbouw spanje",
    "huis kopen costa blanca",
    "appartement costa blanca",
    "villa costa del sol",
    "huis kopen torrevieja",
    "huis kopen calpe",
    "appartement kopen benidorm",
    "huis kopen marbella",
    "tweede verblijf spanje",
    "appartement kopen dubai",
    "investeren in dubai vastgoed",
    "off plan dubai",
    "vastgoed dubai belg",
    "golden visa dubai vastgoed",
    "villa kopen dubai",
  ].map((q) => ({ q, countries: ["bel", "nld"] })),
  ...[
    "acheter maison espagne",
    "acheter appartement dubai",
    "acheter appartement alicante",
    "appartement à vendre costa blanca",
    "investir immobilier dubai",
    "villa espagne vue mer",
  ].map((q) => ({ q, countries: ["bel", "fra"] })),
];
const COUNTRY = { bel: "België", nld: "Nederland", fra: "Frankrijk" };

/**
 * Free replacement of the SE Ranking positions: per tracked keyword and country the average
 * Google position, clicks and impressions of the last 7 days with data (Search Console lags
 * 2-3 days), saved as "serank_pos" rows so the dashboard table stays the same. A keyword
 * without impressions is outside roughly the top 100: pos 0, as SE Ranking reported it.
 */
export async function gscpos(reason = "") {
  const token = await googleToken(SCOPE.gscRead);
  const url = `https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(GSC_PROPERTY)}/searchAnalytics/query`;
  const from = day(10);
  const to = day(3);
  const list = LIMIT ? TRACKED_KEYWORDS.slice(0, LIMIT) : TRACKED_KEYWORDS;
  const rows = [];
  for (const { q, countries } of list) {
    const res = await json(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({
        startDate: from,
        endDate: to,
        type: "web",
        dimensions: ["country", "page"],
        dimensionFilterGroups: [
          { filters: [{ dimension: "query", operator: "equals", expression: q }] },
        ],
        rowLimit: 100,
      }),
    });
    for (const c of countries) {
      const hits = (res.rows ?? []).filter((r) => r.keys?.[0] === c);
      const impressions = hits.reduce((s, r) => s + num(r.impressions), 0);
      const clicks = hits.reduce((s, r) => s + num(r.clicks), 0);
      // Weighted by impressions, like Search Console's own average position.
      const pos = impressions
        ? Math.round(
            (hits.reduce((s, r) => s + num(r.position) * num(r.impressions), 0) / impressions) * 10,
          ) / 10
        : 0;
      const top = hits.sort((a, b) => num(b.impressions) - num(a.impressions))[0]?.keys?.[1];
      rows.push({
        date: to,
        key: q,
        sub: `Google ${COUNTRY[c]} (Search Console)`,
        data: {
          pos,
          impressions,
          clicks,
          top10: pos > 0 && pos <= 10 ? 1 : 0,
          ranked: pos > 0 ? 1 : 0,
          ...(top ? { url: top } : {}),
        },
      });
    }
    await sleep(200);
  }
  const saved = await saveFacts("serank_pos", rows);
  const ranked = rows.filter((r) => r.data.ranked).length;
  const top10 = rows.filter((r) => r.data.top10).length;
  return {
    items: saved,
    summary: `${rows.length} posities uit Search Console (${from} tot ${to}): ${ranked} gevonden, ${top10} in de top 10.${reason ? ` SE Ranking niet gebruikt: ${reason}.` : ""}`,
    detail: { reason: reason || undefined },
  };
}

async function serankingApi() {
  const key = env.SERANKING_API_KEY;
  const siteId = env.SERANKING_SITE_ID || "13314305";
  const base = "https://api.seranking.com/v1";
  const get = async (path) => {
    await sleep(250); // at most 5 calls a second
    return json(`${base}${path}`, { headers: { Authorization: `Token ${key}` } });
  };
  const units = async () => {
    try {
      const r = await get("/account/subscription");
      return num((r.subscription_info ?? r).units_left);
    } catch (e) {
      console.log(`  credits: ${String(e).slice(0, 160)}`);
      return null;
    }
  };
  const before = await units();
  const notes = [];
  const today = day(0);

  // Engines and keywords of the project.
  const engines = await get(`/project-management/sites/search-engines?site_id=${siteId}`);
  const engineName = new Map();
  let names = new Map();
  try {
    const all = await get("/project-management/system/search-engines");
    names = new Map((Array.isArray(all) ? all : (all.data ?? [])).map((e) => [num(e.id), e.name]));
  } catch {
    // Names are only labels.
  }
  for (const e of Array.isArray(engines) ? engines : (engines.data ?? []))
    engineName.set(
      num(e.site_engine_id),
      [
        names.get(num(e.search_engine_id)) ?? `engine ${e.search_engine_id}`,
        e.region_name,
        e.lang_code,
      ]
        .filter(Boolean)
        .join(" "),
    );
  let kwName = new Map();
  try {
    // The keyword list lives under the site (like the old Project API /sites/{id}/keywords);
    // the query-string form answers 404 "Method not supported". Try the path form first.
    let kws;
    try {
      kws = await get(`/project-management/sites/${siteId}/keywords`);
    } catch {
      kws = await get(`/project-management/keywords?site_id=${siteId}`);
    }
    kwName = new Map(
      (Array.isArray(kws) ? kws : (kws.data ?? [])).map((k) => [String(k.id), k.name ?? k.keyword]),
    );
  } catch (e) {
    notes.push(`keywords: ${String(e).slice(0, 120)}`);
  }
  const pos = await get(
    `/project-management/sites/positions?site_id=${siteId}&date_from=${day(7)}&date_to=${today}&with_landing_pages=1`,
  );
  const rows = [];
  for (const group of Array.isArray(pos) ? pos : (pos.data ?? [])) {
    const engine = engineName.get(num(group.site_engine_id)) ?? `engine ${group.site_engine_id}`;
    for (const k of group.keywords ?? []) {
      const list = (k.positions ?? [])
        .filter((p) => p.date)
        .sort((a, b) => (a.date < b.date ? 1 : -1));
      const last = list[0];
      if (!last) continue;
      const position = num(last.pos ?? last.position);
      const land =
        (k.landing_pages ?? []).sort((a, b) => (a.date < b.date ? 1 : -1))[0]?.url ?? null;
      rows.push({
        date: last.date,
        key: k.name ?? kwName.get(String(k.id)) ?? String(k.id),
        sub: engine,
        data: {
          pos: position,
          change: num(last.change),
          volume: num(k.volume),
          top10: position > 0 && position <= 10 ? 1 : 0,
          ranked: position > 0 ? 1 : 0,
          ...(land ? { url: land } : {}),
        },
      });
    }
  }
  const saved = await saveFacts("serank_pos", LIMIT ? rows.slice(0, LIMIT) : rows);

  // SE Visible: brand metrics of the last 7 days and, per prompt, whether we are named.
  let sev = 0;
  try {
    const sv = "https://api.seranking.com/v1/se-visible";
    const sget = async (path) => {
      await sleep(250);
      return json(`${sv}${path}`, { headers: { Authorization: `Token ${key}` } });
    };
    const projects = await sget("/projects");
    const plist = Array.isArray(projects) ? projects : (projects.data ?? []);
    const project =
      plist.find((p) => /gold/i.test(`${p.name ?? ""} ${p.domain ?? ""}`)) ?? plist[0];
    if (!project) throw new Error("no SE Visible project");
    const brandsRes = await sget(`/projects/${project.id}/brands`);
    const brands = Array.isArray(brandsRes) ? brandsRes : (brandsRes.data ?? []);
    const own =
      brands.find((b) => b.is_primary) ??
      brands.find((b) => /gold/i.test(`${b.title ?? b.name ?? ""} ${b.domain ?? ""}`));
    const brandName = new Map(
      brands.map((b) => [String(b.id), b.title ?? b.name ?? b.domain ?? String(b.id)]),
    );
    const range = `date_range[0][from]=${day(7)}&date_range[0][to]=${today}`;
    const val = (x) => (x && typeof x === "object" ? num(x.values?.[0]) : num(x));
    const metrics = [
      "visibility_score",
      "avg_position",
      "total_mentions",
      "share_of_voice",
      "total_response_count",
    ];
    const mq = metrics.map((m) => `metrics[]=${m}`).join("&");
    {
      // Per prompt the figures of the primary brand (Gold Estates), and who AI names instead.
      const promptRows = [];
      for (let offset = 0; offset < 1000; offset += 100) {
        const res = await sget(
          `/projects/${project.id}/prompts?${range}&limit=100&offset=${offset}`,
        );
        const items = res.items ?? res.data ?? [];
        for (const p of items) {
          // Prompt results carry the names of every brand AI mentions; the brand metrics
          // below only carry their id, so collect the names here first.
          for (const t of p.tops ?? [])
            if (t.brand_id != null && t.brand_name) brandName.set(String(t.brand_id), t.brand_name);
          promptRows.push({
            date: today,
            key: p.prompt ?? p.text ?? String(p.id),
            data: {
              mentions: val(p.mentions),
              visibility_score: val(p.visibility),
              avg_position: val(p.avg_position),
              share_of_voice: val(p.sov),
              organic_overlap: val(p.organic_overlap),
              tops: (p.tops ?? [])
                .map((t) => t.brand_name)
                .slice(0, 5)
                .join(", "),
            },
          });
        }
        if (items.length < 100 || promptRows.length >= num(res.total)) break;
      }
      sev += await saveFacts("sev_prompt", promptRows);
    }
    const byBrand = await sget(
      `/projects/${project.id}/brands/metrics?dimensions[]=brand_id&${mq}&${range}`,
    );
    const brandRows = (byBrand.data ?? byBrand.rows ?? []).map((r) => {
      const id = String(r.brand_id ?? r.id ?? "");
      return {
        date: today,
        key: brandName.get(id) ?? id,
        data: {
          ...Object.fromEntries(metrics.map((m) => [m, val(r[m])])),
          own: own && String(own.id) === id ? 1 : 0,
        },
      };
    });
    sev += await saveFacts("sev_brand", brandRows);
    if (!own) notes.push("SE Visible: eigen merk niet gevonden");
  } catch (e) {
    notes.push(`SE Visible: ${String(e).slice(0, 200)}`);
  }
  const after = await units();
  const used = before != null && after != null ? before - after : null;
  await saveFacts("credits", [
    { date: today, key: "seranking", data: { units_left: after ?? before ?? 0, used: used ?? 0 } },
  ]);
  const top10 = rows.filter((r) => r.data.top10).length;
  return {
    items: saved + sev,
    credits: used,
    summary: `${rows.length} posities (${top10} in de top 10) over ${engineName.size} zoekmachines; ${sev} AI-zichtbaarheidsrijen. Kredieten: ${used ?? "?"} gebruikt, ${after ?? "?"} over.${notes.length ? ` Let op: ${notes.join("; ")}` : ""}`,
    detail: { notes },
  };
}

// ---------------------------------------------------------------------------------------------
// 9. UptimeRobot (read-only key) and the TLS certificate of gold-estates.com.
function certDays(host) {
  return new Promise((resolve, reject) => {
    const s = connect({ host, port: 443, servername: host, timeout: 15000 }, () => {
      const c = s.getPeerCertificate();
      s.end();
      resolve({
        days: Math.floor((new Date(c.valid_to).getTime() - Date.now()) / 864e5),
        until: c.valid_to,
        issuer: c.issuer?.O ?? "",
      });
    });
    s.on("error", reject);
    s.on("timeout", () => {
      s.destroy();
      reject(new Error("timeout"));
    });
  });
}

export async function uptime() {
  const key = env.UPTIMEROBOT_API_KEY;
  if (!key) throw new Error("UPTIMEROBOT_API_KEY is not set");
  const y = day(1);
  const start = Math.floor(Date.parse(`${y}T00:00:00Z`) / 1000);
  const end = start + 86400;
  const r = await json("https://api.uptimerobot.com/v2/getMonitors", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", "cache-control": "no-cache" },
    body: new URLSearchParams({
      api_key: key,
      format: "json",
      custom_uptime_ranges: `${start}_${end}`,
      custom_uptime_ratios: "7-30",
      response_times: "1",
      response_times_start_date: String(start),
      response_times_end_date: String(end),
      logs: "1",
      logs_start_date: String(start),
      logs_end_date: String(end),
    }),
  });
  if (r.stat !== "ok")
    throw new Error(`UptimeRobot: ${JSON.stringify(r.error ?? r).slice(0, 300)}`);
  const rows = (r.monitors ?? []).map((m) => {
    const [r7, r30] = String(m.custom_uptime_ratio ?? "")
      .split("-")
      .map(num);
    const downs = (m.logs ?? []).filter((l) => l.type === 1);
    return {
      date: y,
      key: m.friendly_name || m.url,
      data: {
        ratio_1d: num(m.custom_uptime_ranges),
        ratio_7d: r7,
        ratio_30d: r30,
        avg_ms: Math.round(num(m.average_response_time)),
        downs: downs.length,
        down_minutes: Math.round(downs.reduce((s, l) => s + num(l.duration), 0) / 60),
        up_now: m.status === 2 ? 1 : 0,
      },
    };
  });
  await saveFacts("uptime", rows, { from: y, to: y });
  // Certificate: alert from 14 days before it expires.
  let cert = null;
  try {
    cert = await certDays(new URL(PUBLIC_URL).host);
    await saveFacts("cert", [
      { date: day(0), key: new URL(PUBLIC_URL).host, data: { days_left: cert.days } },
    ]);
    if (IS_PROD) {
      if (cert.days < 14)
        await api({
          action: "alert_raise",
          key: "site:certificate",
          title: `Het https-certificaat verloopt over ${cert.days} dagen`,
          detail: `Geldig tot ${cert.until} (${cert.issuer}). Cloudflare vernieuwt dit normaal zelf; kijk het na in Cloudflare → SSL/TLS.`,
          url: null,
        });
      else await api({ action: "alert_resolve", key: "site:certificate" });
    }
  } catch (e) {
    console.log(`  certificate: ${String(e).slice(0, 160)}`);
  }
  const main = rows[0]?.data;
  return {
    items: rows.length,
    summary: `${rows.length} monitor(s) op ${y}: ${main ? `${main.ratio_1d}% online, ${main.avg_ms} ms gemiddeld, ${main.downs} onderbreking(en); 30 dagen ${main.ratio_30d}%` : "geen monitors"}. Certificaat: ${cert ? `nog ${cert.days} dagen geldig` : "niet te lezen"}.`,
  };
}

// ---------------------------------------------------------------------------------------------
// 12. The weekly top 10 actions (computed by the site from the stored figures).
export async function actions() {
  const r = await api({ action: "seo_actions_build" });
  return {
    items: r.actions,
    summary: `Week van ${r.week}: ${r.actions} acties uit ${r.candidates} kandidaten, samen geschat +${r.stats?.expected_extra_leads ?? "?"} leads per maand.`,
  };
}

// ---------------------------------------------------------------------------------------------
// By hand only: the Search Console trend, last 28 days with data against the 28 before, brand
// against non-brand, plus the pillar guides. Prints totals only (no queries in the public log).
export async function gsctrend() {
  const token = await googleToken(SCOPE.gscRead);
  const url = `https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(GSC_PROPERTY)}/searchAnalytics/query`;
  const q = (body) =>
    json(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ type: "web", ...body }),
    }).then((r) => r.rows ?? []);
  const brand = {
    dimension: "query",
    operator: "includingRegex",
    expression: "gold ?estates?|goldestat",
  };
  const nonBrand = { ...brand, operator: "excludingRegex" };
  const periods = [
    ["now", day(30), day(3)],
    ["before", day(58), day(31)],
    ["year", day(395), day(368)],
  ];
  const fmt = (r) =>
    r
      ? `${r.clicks} klikken, ${r.impressions} vertoningen, pos ${r.position.toFixed(1)}`
      : "geen data";
  const lines = [];
  for (const [name, from, to] of periods) {
    const all = (await q({ startDate: from, endDate: to }))[0];
    const b = (
      await q({ startDate: from, endDate: to, dimensionFilterGroups: [{ filters: [brand] }] })
    )[0];
    const n = (
      await q({ startDate: from, endDate: to, dimensionFilterGroups: [{ filters: [nonBrand] }] })
    )[0];
    lines.push(`${name} ${from}..${to}: totaal ${fmt(all)} | merk ${fmt(b)} | niet-merk ${fmt(n)}`);
    for (const c of ["bel", "nld"]) {
      const r = (
        await q({
          startDate: from,
          endDate: to,
          dimensionFilterGroups: [
            { filters: [nonBrand, { dimension: "country", operator: "equals", expression: c }] },
          ],
        })
      )[0];
      lines.push(`  niet-merk ${c}: ${fmt(r)}`);
    }
  }
  // Weekly non-brand clicks for 16 weeks.
  const weeks = await q({
    startDate: day(115),
    endDate: day(3),
    dimensions: ["date"],
    dimensionFilterGroups: [{ filters: [nonBrand] }],
    rowLimit: 200,
  });
  const byWeek = new Map();
  for (const r of weeks) {
    const d = new Date(r.keys[0]);
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    const k = d.toISOString().slice(0, 10);
    const w = byWeek.get(k) ?? { c: 0, i: 0 };
    w.c += r.clicks;
    w.i += r.impressions;
    byWeek.set(k, w);
  }
  for (const [k, w] of [...byWeek].sort())
    lines.push(`  week ${k}: niet-merk ${w.c} klikken, ${w.i} vertoningen`);
  // Pages: how many pages got impressions, and the pillar guides.
  const pages = await q({
    startDate: day(30),
    endDate: day(3),
    dimensions: ["page"],
    rowLimit: 25000,
  });
  lines.push(`pagina's met vertoningen (28 d): ${pages.length}`);
  for (const p of pages.filter((r) => /complete-gids/.test(r.keys[0])))
    lines.push(
      `  pillar ${p.keys[0].replace(/^https?:\/\/[^/]+/, "")}: ${p.clicks} kl, ${p.impressions} vert, pos ${p.position.toFixed(1)}`,
    );
  // Index status of the pillar guides (URL Inspection API, free).
  const { urls } = await sitemapUrls();
  for (const u of urls.filter((x) => /\/nl(-be)?\/gidsen\/.*complete-gids/.test(x.url))) {
    try {
      const r = await json("https://searchconsole.googleapis.com/v1/urlInspection/index:inspect", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify({ inspectionUrl: u.url, siteUrl: GSC_PROPERTY, languageCode: "nl" }),
      });
      const st = r.inspectionResult?.indexStatusResult ?? {};
      lines.push(
        `  index ${u.url.replace(/^https?:\/\/[^/]+/, "")}: ${st.verdict ?? "?"} / ${st.coverageState ?? "?"} / crawl ${st.lastCrawlTime ?? "-"}`,
      );
    } catch (e) {
      lines.push(`  index ${u.url}: ${String(e).slice(0, 100)}`);
    }
  }
  console.log(lines.join("\n"));
  return { items: lines.length, summary: lines.slice(0, 3).join(" / ").slice(0, 3000) };
}
