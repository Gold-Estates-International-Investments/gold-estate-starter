#!/usr/bin/env node
/**
 * Ready-made main photos (db/pms/053_photo_main.sql): for every published home whose main
 * photo has no ready-made file yet, downloads the original, makes an 800 px WebP (about
 * 60 KB) and stores it through the site (action photo_main_save). Runs every night after the
 * import (new homes) and in mode "photos" for the first big run. Env: SITE_URL, IMPORT_TOKEN.
 */
import sharp from "sharp";

const SITE_URL = (process.env.SITE_URL ?? "").replace(/\/$/, "");
const TOKEN = process.env.IMPORT_TOKEN ?? "";
if (!SITE_URL || TOKEN.length < 24) throw new Error("SITE_URL and IMPORT_TOKEN are required.");
const MAX = Number(process.env.PHOTO_LIMIT ?? 20000);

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

async function make(src) {
  const res = await fetch(src, { signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`download ${res.status}`);
  const input = Buffer.from(await res.arrayBuffer());
  const out = await sharp(input)
    .rotate()
    .resize({ width: 800, height: 800, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 72, effort: 5 })
    .toBuffer();
  return out;
}

let done = 0;
let failed = 0;
let bytes = 0;
const failedSrc = new Set();
while (done + failed < MAX) {
  const { missing, todo } = await api({ action: "photo_main_todo", limit: 100 });
  const work = todo.filter((s) => !failedSrc.has(s));
  if (!work.length) {
    console.log(`Nothing left to do (${missing} without file, of which ${failedSrc.size} failed).`);
    break;
  }
  // Four at a time, with a short pause: quick, without hammering the partner servers or
  // the database.
  for (let i = 0; i < work.length; i += 4) {
    if (i) await new Promise((r) => setTimeout(r, 300));
    await Promise.all(
      work.slice(i, i + 4).map(async (src) => {
        try {
          const webp = await make(src);
          await api({ action: "photo_main_save", src, webp: webp.toString("base64") });
          done++;
          bytes += webp.length;
        } catch (err) {
          failed++;
          failedSrc.add(src);
          if (failed <= 20) console.warn(`  ${src.slice(0, 90)}: ${err.message}`);
        }
      }),
    );
  }
  console.log(
    `${done} made (${Math.round(bytes / 1024 / 1024)} MB), ${failed} failed, ${missing - work.length} still to do`,
  );
}
console.log(
  `Main photos: ${done} made, ${Math.round(bytes / 1024 / 1024)} MB in total, ${failed} failed.`,
);
