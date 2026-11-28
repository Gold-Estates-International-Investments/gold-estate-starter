#!/usr/bin/env node
/**
 * Careful load test of the live site (only at night, after agreement). Requests are sent at a
 * fixed rate that rises in steps (e.g. 2, 5, 10, 20 per second, 60 s each), on a mix of real
 * pages: home, listings, regions, towns, guides, home detail pages and searches. Part of the
 * searches ask for a random results page, so they really reach the database. Every 10 s the
 * database itself is timed too. The test STOPS at once when a step gets slow (p95 over 3 s) or
 * fails (over 3% errors), so the site is never pushed over the edge.
 * Env: SITE (default https://gold-estates.com), STEPS (default "2,5,10,20"), STEP_S (60),
 *      SUPABASE_URL + SUPABASE_PUBLISHABLE_KEY (optional, for the database timing).
 */
import { appendFileSync } from "node:fs";

const SITE = (process.env.SITE ?? "https://gold-estates.com").replace(/\/$/, "");
const STEPS = (process.env.STEPS ?? "2,5,10,20")
  .split(",")
  .map(Number)
  .filter((n) => n > 0);
const STEP_S = Number(process.env.STEP_S ?? 60);
const P95_LIMIT = 3_000;
const ERROR_LIMIT = 0.03;
const UA = "Mozilla/5.0 (compatible; GoldEstatesLoadTest/1.0)";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pick = (a) => a[Math.floor(Math.random() * a.length)];

async function locs(path, n) {
  try {
    const xml = await (await fetch(`${SITE}${path}`, { headers: { "user-agent": UA } })).text();
    const all = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(SITE, ""));
    return all.sort(() => Math.random() - 0.5).slice(0, n);
  } catch {
    return [];
  }
}

const homes = await locs("/sitemaps/homes-nl.xml", 300);
const areas = await locs("/sitemaps/areas.xml", 200);
const guides = await locs("/sitemaps/guides.xml", 20);
const towns = [
  "calpe",
  "altea",
  "torrevieja",
  "marbella",
  "benidorm",
  "javea",
  "estepona",
  "dubai marina",
];
console.log(`Pages: ${homes.length} homes, ${areas.length} area pages, ${guides.length} guides`);

/** One request of the mix (weights roughly like real visitors and crawlers). */
function nextUrl() {
  const r = Math.random();
  if (r < 0.1) return "/nl";
  if (r < 0.2) return "/nl/aanbod";
  if (r < 0.45 && homes.length) return pick(homes);
  if (r < 0.65 && areas.length) return pick(areas);
  if (r < 0.7 && guides.length) return pick(guides);
  if (r < 0.85) return `/nl/aanbod?q=${encodeURIComponent(pick(towns))}`;
  // A search the cache is unlikely to know (another results page): really goes to the database.
  return `/nl/aanbod?q=${encodeURIComponent(pick(towns))}&page=${2 + Math.floor(Math.random() * 25)}`;
}

async function hit(url) {
  const t = performance.now();
  try {
    const res = await fetch(`${SITE}${url}`, {
      headers: { "user-agent": UA },
      redirect: "manual",
      signal: AbortSignal.timeout(20_000),
    });
    await res.arrayBuffer();
    return { ms: performance.now() - t, ok: res.status < 500, status: res.status };
  } catch {
    return { ms: performance.now() - t, ok: false, status: 0 };
  }
}

async function dbTime() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  const t = performance.now();
  try {
    const res = await fetch(`${url}/rest/v1/rpc/region_counts`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: "{}",
      signal: AbortSignal.timeout(15_000),
    });
    await res.text();
    return res.ok ? Math.round(performance.now() - t) : -res.status;
  } catch {
    return -1;
  }
}

const q = (arr, p) => {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  return Math.round(s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))]);
};

const lines = [
  "| Per seconde | Verzoeken | Mediaan | p95 | Max | Fouten | Database (ms) |",
  "|---|---|---|---|---|---|---|",
];
let stopped = "";
for (const rate of STEPS) {
  const results = [];
  const db = [];
  const pending = [];
  const start = Date.now();
  let sent = 0;
  const dbTimer = setInterval(() => void dbTime().then((v) => v != null && db.push(v)), 10_000);
  while (Date.now() - start < STEP_S * 1000) {
    const due = Math.floor(((Date.now() - start) / 1000) * rate);
    while (sent < due) {
      sent += 1;
      pending.push(hit(nextUrl()).then((r) => results.push(r)));
    }
    await sleep(20);
  }
  clearInterval(dbTimer);
  await Promise.all(pending);
  const ms = results.map((r) => r.ms);
  const errors = results.filter((r) => !r.ok).length;
  const errRate = errors / Math.max(1, results.length);
  const p95 = q(ms, 95);
  lines.push(
    `| ${rate} | ${results.length} | ${q(ms, 50)} ms | ${p95} ms | ${q(ms, 100)} ms | ${errors} (${(errRate * 100).toFixed(1)}%) | ${db.join(", ") || "–"} |`,
  );
  console.log(lines.at(-1));
  if (p95 > P95_LIMIT || errRate > ERROR_LIMIT) {
    stopped = `Gestopt na ${rate}/s: ${p95 > P95_LIMIT ? `p95 ${p95} ms boven 3 s` : `${(errRate * 100).toFixed(1)}% fouten`}.`;
    break;
  }
  await sleep(15_000); // let the site settle between steps
}

// Is the site fine again afterwards?
await sleep(30_000);
const after = await hit("/nl/aanbod");
const summary = [
  "## Belastingtest gold-estates.com",
  "",
  ...lines,
  "",
  stopped || "Alle stappen doorlopen zonder de grens te halen.",
  `Na afloop: /nl/aanbod ${after.status} in ${Math.round(after.ms)} ms.`,
  "",
].join("\n");
console.log(summary);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
