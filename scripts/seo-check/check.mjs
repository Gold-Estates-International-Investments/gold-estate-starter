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
  console.log(`NOT_MOVED: ${SITE} is not the new website yet (llms.txt missing). Nothing to check.`);
  process.exit(0);
}

const problems = [];
const old = readFileSync(new URL("./old-urls-sample.txt", import.meta.url), "utf8")
  .split("\n")
  .map((l) => l.trim())
  .filter((l) => l.startsWith("http")); // blank lines and # comments are skipped
const results = await pool(old, 6, async (u) => {
  const path = new URL(u).pathname;
  const first = await get(`${SITE}${path}`, "manual");
  const location = first.headers.get("location");
  if (first.status === 200) return { path, ok: true, note: "same address on the new site" };
  // Old article that no longer exists → blog overview: fine.
  if (first.status !== 301 || !location)
    return { path, ok: false, note: `expected 301, got ${first.status}` };
  const final = await get(new URL(location, SITE).href);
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
  if (res.status !== 200 || n === 0) problems.push(`Sitemap ${f}: status ${res.status}, ${n} addresses`);
  if (/homes-nl-be/.test(f))
    homeUrls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => onSite(m[1]));
}
const sampleHomes = homeUrls.sort(() => Math.random() - 0.5).slice(0, 30);
const homeChecks = await pool(sampleHomes, 5, async (u) => ({ u, s: (await get(u)).status }));
for (const h of homeChecks) if (h.s !== 200) problems.push(`Home in sitemap ${h.u}: ${h.s}`);

console.log(`Site check ${new Date().toISOString().slice(0, 16)} – ${SITE}`);
console.log(`Old addresses checked: ${results.length}, working: ${results.length - bad.length}`);
console.log(`Sitemap files: ${files.length}, homes in nl-be sitemap: ${homeUrls.length}, sample checked: ${homeChecks.length}`);
console.log(problems.length ? `\nNEEDS ATTENTION (${problems.length}):\n- ${problems.slice(0, 60).join("\n- ")}` : "\nALL OK");
if (problems.length) process.exitCode = 1;
