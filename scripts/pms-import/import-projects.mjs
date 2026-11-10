#!/usr/bin/env node
/**
 * Gold Estates PMS — one-off import of Gold Estates' own projects and their
 * properties (sold and available), exported from Mediaelx on 2026-11-10 into
 * data/own-projects.json. Safe to run again: it updates instead of duplicating.
 *
 * Environment: SITE_URL, IMPORT_TOKEN (same as import.mjs).
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const SITE_URL = (process.env.SITE_URL ?? "").replace(/\/$/, "");
const TOKEN = process.env.IMPORT_TOKEN ?? "";
const BATCH = 10;

async function api(body, attempt = 1) {
  const res = await fetch(`${SITE_URL}/api/pms/import`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${TOKEN}` },
    body: JSON.stringify(body),
  }).catch((err) => ({ ok: false, status: 0, text: async () => String(err) }));
  if (res.ok) return res.json();
  const text = await res.text();
  if (attempt < 4 && (res.status === 0 || res.status >= 500 || res.status === 429)) {
    await new Promise((r) => setTimeout(r, 2000 * 2 ** attempt));
    return api(body, attempt + 1);
  }
  throw new Error(`${body.action} failed (${res.status}): ${text.slice(0, 300)}`);
}

async function main() {
  if (!SITE_URL || TOKEN.length < 24) throw new Error("SITE_URL and IMPORT_TOKEN are required.");
  const data = JSON.parse(readFileSync(join(here, "data/own-projects.json"), "utf8"));
  // Fingerprint of each home's own texts: a change queues a new AI rewrite.
  for (const p of data.properties) {
    p.text_hash = createHash("sha1")
      .update(JSON.stringify(p.translations.map((t) => [t.locale, t.title, t.description])))
      .digest("hex");
  }

  const { projects } = await api({ action: "projects", projects: data.projects });
  console.log(`Projects: ${Object.keys(projects).length} saved`);

  let created = 0;
  let updated = 0;
  const errors = [];
  for (let i = 0; i < data.properties.length; i += BATCH) {
    const batch = data.properties.slice(i, i + BATCH);
    try {
      const r = await api({ action: "own", items: batch });
      created += r.created;
      updated += r.updated;
    } catch (err) {
      errors.push(`${batch.map((b) => b.reference).join(", ")}: ${err.message}`);
    }
  }
  console.log(`Properties: ${created} new, ${updated} updated, ${errors.length} failed batches`);
  for (const e of errors) console.error(e);
  if (errors.length) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
