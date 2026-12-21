#!/usr/bin/env node
/**
 * SEO & Site Health data (PMS → SEO → Dashboard, db/pms/092): GitHub task "SEO data".
 *
 *   node run.mjs nightly          every night: indexnow sitemaps index bing ga4 seranking uptime;
 *                                 Mondays also pagespeed and actions (the weekly top 10)
 *   node run.mjs <source> …       only these sources (by hand or for a test)
 *
 * Sources: indexnow, sitemaps, index, bing, ga4, pagespeed, seranking, uptime, actions.
 * Every run of a source is saved in the PMS (seo_runs) with its summary and the link to this run.
 * LIMIT=3 makes a small test (at most 3 URLs, pages or keywords per source); DAYS=90 fetches
 * 90 days of GA4 at once.
 *
 * seranking falls back to Search Console (gscpos) without a working SE Ranking key.
 * Env: SITE_URL, IMPORT_TOKEN, GOOGLE_SERVICE_ACCOUNT_JSON, GA4_PROPERTY_ID, PAGESPEED_API_KEY,
 * BING_WEBMASTER_API_KEY, SERANKING_API_KEY, UPTIMEROBOT_API_KEY.
 */
import { api, IS_PROD, LIMIT, RUN_URL, SITE_URL } from "./lib.mjs";
import * as sources from "./sources.mjs";

const NIGHTLY = ["indexnow", "sitemaps", "index", "bing", "ga4", "seranking", "uptime"];
const WEEKLY = ["pagespeed", "actions"];

let wanted = process.argv
  .slice(2)
  .flatMap((a) => a.split(/[,\s]+/))
  .filter(Boolean);
if (!wanted.length || wanted.includes("nightly")) {
  const monday =
    new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Brussels", weekday: "short" }).format(
      new Date(),
    ) === "Mon";
  wanted = [...NIGHTLY, ...(monday || process.env.WEEKLY === "yes" ? WEEKLY : [])];
}
const unknown = wanted.filter((s) => typeof sources[s] !== "function");
if (unknown.length) throw new Error(`Unknown source(s): ${unknown.join(", ")}`);

console.log(
  `Site: ${SITE_URL} (${IS_PROD ? "live" : "preview"})${LIMIT ? `, test: at most ${LIMIT} per source` : ""}`,
);
let failed = 0;
for (const source of wanted) {
  const t0 = Date.now();
  console.log(`\n== ${source} ==`);
  let result;
  try {
    result = await sources[source]();
    console.log(`OK: ${result.summary}`);
  } catch (e) {
    failed++;
    result = { error: String(e?.message ?? e) };
    console.log(`FAILED: ${result.error}`);
  }
  const secs = Math.round((Date.now() - t0) / 1000);
  try {
    await api({
      action: "seo_run_log",
      source,
      ok: !result.error,
      items: result.items ?? 0,
      credits: result.credits ?? null,
      summary: (result.error ? `Mislukt: ${result.error}` : result.summary).slice(0, 3900),
      detail: { ...(result.detail ?? {}), seconds: secs, test: LIMIT ?? undefined },
      run_url: RUN_URL,
    });
  } catch (e) {
    console.log(`(could not save the run: ${String(e).slice(0, 200)})`);
  }
}
console.log(
  `\n${wanted.length - failed} of ${wanted.length} sources OK.${RUN_URL ? ` Run: ${RUN_URL}` : ""}`,
);
if (failed) process.exitCode = 1;
