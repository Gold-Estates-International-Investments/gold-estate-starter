#!/usr/bin/env node
/**
 * One-off: makes the photos already in the PMS storage smaller (max 1600 px), in place —
 * same path, so nothing changes for the PMS or the website. New uploads are made smaller in
 * the browser (src/lib/shrink-image.ts), so this only has to run once; running it again is
 * safe (small photos are skipped). GitHub Action, mode "images". Env: SITE_URL, IMPORT_TOKEN.
 */
import { shrink } from "./shrink.mjs";

const SITE_URL = (process.env.SITE_URL ?? "").replace(/\/$/, "");
const TOKEN = process.env.IMPORT_TOKEN ?? "";
if (!SITE_URL || TOKEN.length < 24) throw new Error("SITE_URL and IMPORT_TOKEN are required.");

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

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** fetch with patience: the storage answers 429/5xx when it is busy. */
async function patient(url, init) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, init);
    if ((res.status !== 429 && res.status < 500) || attempt === 5) return res;
    await sleep(2000 * 2 ** attempt);
  }
}

const mb = (n) => `${(n / 1024 / 1024).toFixed(1)} MB`;
let seen = 0;
let shrunk = 0;
let before = 0;
let after = 0;
let failed = 0;

for (const table of ["property", "project", "blog"]) {
  let cursor = 0;
  for (;;) {
    const { items, next } = await api({ action: "stored_images", table, after: cursor, limit: 25 });
    // Four at a time: the storage limits how many requests it accepts at once.
    for (let k = 0; k < items.length; k += 4)
      await Promise.all(
        items.slice(k, k + 4).map(async (item) => {
          try {
            const res = await patient(item.get);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const buf = Buffer.from(await res.arrayBuffer());
            seen += 1;
            const small = await shrink(buf);
            if (!small) return;
            const put = await patient(item.put, {
              method: "PUT",
              headers: { "Content-Type": small.type, "x-upsert": "true" },
              body: small.buffer,
            });
            if (!put.ok) throw new Error(`upload ${put.status}`);
            shrunk += 1;
            before += buf.length;
            after += small.buffer.length;
          } catch (err) {
            failed += 1;
            console.warn(`  skipped ${item.path}: ${err.message}`);
          }
        }),
      );
    if (next == null) break;
    cursor = next;
    if (seen % 250 < 25)
      console.log(
        `  ${table}: ${seen} checked, ${shrunk} made smaller (${mb(before)} → ${mb(after)})`,
      );
  }
}
console.log(
  `Done: ${seen} stored photos checked, ${shrunk} made smaller (${mb(before)} → ${mb(after)}), ${failed} skipped.`,
);
