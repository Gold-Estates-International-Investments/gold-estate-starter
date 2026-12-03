#!/usr/bin/env node
/**
 * Finds blog articles and guides that show the same cover photo (exactly the same file, or the
 * same photo in another size) and gives every article but the oldest a new, unused photo from
 * Pexels that fits its title. The new photo is checked against every other cover too.
 * Env: SITE_URL, IMPORT_TOKEN, ANTHROPIC_API_KEY (opt. ANTHROPIC_WORKSPACE_ID), DRY_RUN=1 (only
 * show the doubles).
 */
import { createHash } from "node:crypto";
import { appendFileSync } from "node:fs";
import Anthropic from "@anthropic-ai/sdk";
import sharp from "sharp";
import { trackUsage } from "./usage.mjs";

const SITE_URL = (process.env.SITE_URL ?? "").replace(/\/$/, "");
const TOKEN = process.env.IMPORT_TOKEN ?? "";
if (!SITE_URL || TOKEN.length < 24) throw new Error("SITE_URL and IMPORT_TOKEN are required.");
const DRY = process.env.DRY_RUN === "1";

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

/** sha1 of the file and a 64-bit "difference hash" of the picture (same photo, other size). */
async function fingerprint(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const px = await sharp(buf).greyscale().resize(9, 8, { fit: "fill" }).raw().toBuffer();
  let bits = 0n;
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++) bits = (bits << 1n) | (px[y * 9 + x] > px[y * 9 + x + 1] ? 1n : 0n);
  return { sha: createHash("sha1").update(buf).digest("hex"), dhash: bits };
}
const distance = (a, b) => {
  let x = a ^ b;
  let n = 0;
  while (x) {
    n += Number(x & 1n);
    x >>= 1n;
  }
  return n;
};
const same = (a, b) => a.sha === b.sha || distance(a.dhash, b.dhash) <= 4;

const list = await api({ action: "covers_list" });
console.log(`${list.length} articles with a cover photo.`);
const prints = [];
// Where the photos live (to check a new photo right after it was saved).
const storageBase = list
  .find((p) => p.image?.includes("/blog-images/"))
  ?.image.split("/blog-images/")[0];
// Articles without a photo of their own (the site then shows a stock photo of the topic): also
// a new photo.
const missing = list.filter((p) => !p.image);
const withImage = list.filter((p) => p.image);
for (let i = 0; i < withImage.length; i += 8) {
  const part = withImage.slice(i, i + 8);
  const got = await Promise.all(part.map((p) => fingerprint(p.image).catch(() => null)));
  part.forEach((p, k) => got[k] && prints.push({ ...p, fp: got[k] }));
}

// Every photo only once, also between the language versions of an old article (they are
// separate articles, each in its own overview). Oldest first: the first with a photo keeps it.
const doubles = [];
for (let i = 0; i < prints.length; i++) {
  const first = prints.slice(0, i).find((q) => same(q.fp, prints[i].fp));
  if (first) doubles.push({ ...prints[i], sameAs: first });
}
for (const m of missing) doubles.push({ ...m, sameAs: { id: "-", title: "(geen eigen foto)" } });
const summary = [`## Dubbele omslagfoto's${DRY ? " (test: niets aangepast)" : ""}`, ""];
for (const d of doubles) {
  const line = `- #${d.id} "${d.title}" heeft dezelfde foto als #${d.sameAs.id} "${d.sameAs.title}"`;
  console.log(line);
  summary.push(line);
}
console.log(`${doubles.length} article(s) with a photo that another article already has.`);

if (!DRY && doubles.length) {
  // A fitting stock-photo search per article (English words work best on Pexels).
  const anthropic = trackUsage(
    new Anthropic({
      maxRetries: 6,
      ...(process.env.ANTHROPIC_WORKSPACE_ID
        ? { defaultHeaders: { "anthropic-workspace-id": process.env.ANTHROPIC_WORKSPACE_ID } }
        : {}),
    }),
    "fix-covers",
  );
  // Searches per 40 articles.
  const queries = new Map();
  for (let b = 0; b < doubles.length; b += 40) {
    const batch = doubles.slice(b, b + 40);
    const msg = await anthropic.messages
      .stream({
        model: "claude-opus-5-5",
        max_tokens: 16000,
        output_config: {
          effort: "low",
          format: {
            type: "json_schema",
            schema: {
              type: "object",
              properties: {
                items: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      id: { type: "integer" },
                      queries: { type: "array", items: { type: "string" } },
                    },
                    required: ["id", "queries"],
                    additionalProperties: false,
                  },
                },
              },
              required: ["items"],
              additionalProperties: false,
            },
          },
        },
        messages: [
          {
            role: "user",
            content: `For each real-estate blog article below (titles in Dutch, French, English or Spanish; about Spain or Dubai), give 3 different English stock-photo searches of 2-5 words that show what the article is about (the place or district by name when there is one, e.g. "Dubai Creek Harbour skyline"). No people-only searches.\n\n${batch.map((d) => `${d.id}: ${d.title}`).join("\n")}`,
          },
        ],
      })
      .finalMessage();
    for (const [k, v] of new Map(
      JSON.parse(
        msg.content
          .filter((b) => b.type === "text")
          .map((b) => b.text)
          .join(""),
      ).items.map((x) => [x.id, x.queries]),
    ))
      queries.set(k, v);
  }
  const known = prints.filter((p) => !doubles.some((d) => d.id === p.id)).map((p) => p.fp);
  for (const d of doubles) {
    let done = false;
    for (const q of [
      ...(queries.get(d.id) ?? []),
      /dubai/i.test(d.title) ? "Dubai skyline" : "Spain coast villa",
    ]) {
      try {
        // Pexels allows 200 searches an hour: one every 20 seconds.
        await new Promise((r) => setTimeout(r, 20_000));
        const r = await api({ action: "cover_replace", post_id: d.id, query: q.slice(0, 80) });
        const fp = storageBase
          ? await fingerprint(`${storageBase}/blog-images/${r.cover_path}`).catch(() => null)
          : null;
        if (fp && known.some((k) => same(k, fp))) continue; // that one is taken too: next search
        if (fp) known.push(fp);
        const line = `  #${d.id}: nieuwe foto ("${q}") → ${r.cover_path}`;
        console.log(line);
        summary.push(line);
        done = true;
        break;
      } catch (err) {
        console.warn(`  #${d.id} "${q}": ${err.message.slice(0, 160)}`);
      }
    }
    if (!done) summary.push(`  #${d.id}: geen nieuwe foto gevonden`);
  }
}
if (process.env.GITHUB_STEP_SUMMARY)
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary.join("\n") + "\n");
