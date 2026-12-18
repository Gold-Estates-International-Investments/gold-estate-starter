#!/usr/bin/env node
/**
 * Copies the home photos that are still served by the old website (gold-estates.com/media/…)
 * into the PMS storage, before the domain moves to the new site. Run once (GitHub Action,
 * mode "images"); safe to run again: photos already copied are skipped.
 * COPY_HOST=alnair copies the Dubai photos still on files.alnair.ae instead (mode
 * "alnair-photos"), so the Dubai homes keep their photos after the Alnair subscription ends.
 * Env: SITE_URL, IMPORT_TOKEN, COPY_HOST (optional).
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

const HOST = process.env.COPY_HOST === "alnair" ? "alnair" : "old-site";
console.log(`Copying photos from: ${HOST}`);

let copied = 0;
const failed = new Set();
// Cursors past the photos already handed out, so failed ones are not asked for again.
let after = 0;
let afterProject = 0;
for (let round = 0; round < 1000; round++) {
  const { items } = await api({
    action: "images_to_copy",
    limit: 50,
    host: HOST,
    after,
    afterProject,
  });
  for (const i of items) {
    if (i.id > 0) after = Math.max(after, i.id);
    else afterProject = Math.max(afterProject, -i.id);
  }
  const todo = items.filter((i) => !failed.has(i.id));
  if (!todo.length) break;
  const done = [];
  await Promise.all(
    todo.map(async (item) => {
      try {
        const img = await fetch(item.source_url, {
          headers: { "User-Agent": "GoldEstatesPMS/1.0" },
        });
        if (!img.ok) throw new Error(`HTTP ${img.status}`);
        const original = Buffer.from(await img.arrayBuffer());
        // Stored at most 1600 px (same format), like photos uploaded in the PMS.
        const small = await shrink(original);
        const put = await fetch(item.url, {
          method: "PUT",
          headers: {
            "Content-Type": small?.type ?? img.headers.get("content-type") ?? "image/jpeg",
            "x-upsert": "true",
          },
          body: small?.buffer ?? original,
        });
        if (!put.ok) throw new Error(`upload ${put.status}`);
        done.push({ id: item.id, path: item.path });
      } catch (err) {
        failed.add(item.id);
        console.warn(`  not copied: ${item.source_url} (${err.message})`);
      }
    }),
  );
  if (done.length) await api({ action: "images_copied", items: done });
  copied += done.length;
  console.log(`  ${copied} photos copied${failed.size ? `, ${failed.size} failed` : ""}`);
}
console.log(
  `Done: ${copied} photos copied into the PMS storage, ${failed.size} could not be read.`,
);
if (failed.size) process.exitCode = 1;
