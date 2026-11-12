#!/usr/bin/env node
/**
 * Imports data/projects.json (made by scrape.mjs) into the PMS through the import endpoint,
 * the same way as the Spanish XML feeds: one feed per developer (db/pms/021_dubai.sql),
 * changed projects updated, unchanged ones touched, projects that left the developer's site
 * archived. Env: SITE_URL, IMPORT_TOKEN.
 *
 * Safety: if a developer suddenly yields far fewer projects than before (site changed,
 * blocked), nothing is archived for that developer and the run is reported as an error.
 */
import { readFileSync } from "node:fs";

const SITE_URL = (process.env.SITE_URL ?? "").replace(/\/$/, "");
const TOKEN = process.env.IMPORT_TOKEN ?? "";
if (!SITE_URL || TOKEN.length < 24) throw new Error("SITE_URL and IMPORT_TOKEN are required.");
const BATCH = 20;
const TOUCH_BATCH = 400;

async function api(body) {
  const res = await fetch(`${SITE_URL}/api/pms/import`, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${body.action} failed (${res.status}): ${text.slice(0, 300)}`);
  return JSON.parse(text);
}

const projects = JSON.parse(readFileSync(new URL("./data/projects.json", import.meta.url), "utf8"));
const { feeds } = await api({ action: "feeds" });
const PREFIX = {
  emaar: "DXB-EMR",
  ellington: "DXB-ELL",
  damac: "DXB-DMC",
  binghatti: "DXB-BNG",
  samana: "DXB-SMN",
  imtiaz: "DXB-IMZ",
  danube: "DXB-DNB",
  beyond: "DXB-BYD",
  sobha: "DXB-SBH",
};

for (const [key, prefix] of Object.entries(PREFIX)) {
  const feed = feeds.find((f) => f.prefix === prefix);
  if (!feed) {
    console.log(`${prefix}: no feed in the PMS yet (run db/pms/021_dubai.sql).`);
    continue;
  }
  const items = projects
    .filter((p) => p.external_ref.startsWith(`${key}:`))
    .map(({ source_url, developer, max_bedrooms, ...item }) => item);
  if (!feed.active) {
    console.log(`${feed.name}: inactive, skipped.`);
    continue;
  }
  const { runId, hashes } = await api({ action: "start", feedId: feed.id });
  const before = Object.keys(hashes).length;
  if (items.length === 0 || (before >= 10 && items.length < before * 0.5)) {
    const msg = `Only ${items.length} projects read (was ${before}); nothing archived. Check the developer's site.`;
    console.log(`${feed.name}: ${msg}`);
    await api({ action: "finish", feedId: feed.id, runId, sourceCount: items.length, latestDate: null, errors: [msg] }).catch(() => {});
    continue;
  }
  const changed = items.filter((i) => hashes[i.external_ref] !== i.hash);
  const unchanged = items.filter((i) => hashes[i.external_ref] === i.hash).map((i) => i.external_ref);
  for (let i = 0; i < unchanged.length; i += TOUCH_BATCH)
    await api({ action: "touch", feedId: feed.id, refs: unchanged.slice(i, i + TOUCH_BATCH) });
  let created = 0;
  let updated = 0;
  const errors = [];
  for (let i = 0; i < changed.length; i += BATCH) {
    const batch = changed.slice(i, i + BATCH);
    try {
      const r = await api({ action: "upsert", feedId: feed.id, runId, items: batch });
      created += r.created;
      updated += r.updated;
    } catch {
      for (const item of batch) {
        try {
          const r = await api({ action: "upsert", feedId: feed.id, runId, items: [item] });
          created += r.created;
          updated += r.updated;
        } catch (e) {
          if (errors.length < 50) errors.push(`${item.external_ref}: ${e.message}`.slice(0, 500));
        }
      }
    }
  }
  const done = await api({
    action: "finish",
    feedId: feed.id,
    runId,
    sourceCount: items.length,
    latestDate: new Date().toISOString().slice(0, 10),
    errors,
  });
  console.log(
    `${feed.name}: ${items.length} projects (${created} new, ${updated} updated, ${unchanged.length} unchanged, ${done.archived ?? 0} archived, ${errors.length} errors).`,
  );
}
