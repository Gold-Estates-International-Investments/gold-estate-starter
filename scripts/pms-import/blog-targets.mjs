#!/usr/bin/env node
/**
 * What every blog article is about (db/pms/079): Claude reads each published article and gives
 * the country, the places (towns) and regions it is about (only names the site knows, so homes
 * and property alerts work) and the kind of article (regio, kopen, investeren, levensstijl).
 * Stored via the PMS import API; articles edited by hand in the PMS are kept.
 * Env: SITE_URL, IMPORT_TOKEN, ANTHROPIC_API_KEY (opt. ANTHROPIC_WORKSPACE_ID), FORCE=1 (all
 * articles again, except the ones edited by hand).
 */
import Anthropic from "@anthropic-ai/sdk";
import { trackUsage } from "./usage.mjs";

const SITE_URL = (process.env.SITE_URL ?? "").replace(/\/$/, "");
const TOKEN = process.env.IMPORT_TOKEN ?? "";
if (!SITE_URL || TOKEN.length < 24) throw new Error("SITE_URL and IMPORT_TOKEN are required.");
const anthropic = trackUsage(
  new Anthropic({
    maxRetries: 6,
    ...(process.env.ANTHROPIC_WORKSPACE_ID
      ? { defaultHeaders: { "anthropic-workspace-id": process.env.ANTHROPIC_WORKSPACE_ID } }
      : {}),
  }),
  "blog-targets",
);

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

const { items, places } = await api({
  action: "blog_targets_todo",
  force: process.env.FORCE === "1",
});
console.log(`${items.length} article(s) to do; ${places.length} places known.`);
if (!items.length) process.exit(0);

const byName = new Map(places.map((p) => [p.name.toLowerCase(), p]));
const regions = [...new Set(places.map((p) => p.region).filter(Boolean))];
const regionSet = new Map(regions.map((r) => [r.toLowerCase(), r]));
const placeList = places.map(
  (p) => `${p.name} (${p.country === "ae" ? "Dubai" : (p.region ?? "Spain")})`,
);

const schema = {
  type: "object",
  properties: {
    articles: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "integer" },
          country: { type: "string", enum: ["es", "ae", "both"] },
          places: { type: "array", items: { type: "string" } },
          regions: { type: "array", items: { type: "string" } },
          kind: { type: "string", enum: ["regio", "kopen", "investeren", "levensstijl"] },
        },
        required: ["id", "country", "places", "regions", "kind"],
        additionalProperties: false,
      },
    },
  },
  required: ["articles"],
  additionalProperties: false,
};

const system = `You classify blog articles of Gold Estates (homes in Spain and Dubai for Belgian and Dutch buyers).
For each article give:
- country: es (Spain), ae (Dubai) or both;
- places: up to 6 towns or zones the article is about, ONLY names from the list of known places (exact spelling); when the article is about a whole region, give its main towns from the list;
- regions: up to 3 regions from the list of known regions (exact spelling);
- kind: "regio" (about a town, coast or region), "kopen" (buying process, costs, taxes, legal), "investeren" (investing, rental yield, Dubai market), "levensstijl" (living, food, culture, weather, general).
Known regions: ${regions.join(" | ")}
Known places: ${placeList.join(" | ")}`;

const rows = [];
for (let i = 0; i < items.length; i += 12) {
  const batch = items.slice(i, i + 12);
  try {
    const msg = await anthropic.messages
      .stream({
        model:
          "claude-haiku-5-5" /* Short, simple task: the low-cost model (about 40x cheaper than Opus). */,
        max_tokens: 8000,
        output_config: { effort: "low", format: { type: "json_schema", schema } },
        system,
        messages: [
          {
            role: "user",
            content: batch
              .map((a) => `ARTICLE ${a.id} (topic ${a.topic}): ${a.title}\n${a.text}`)
              .join("\n\n---\n\n"),
          },
        ],
      })
      .finalMessage();
    const out = JSON.parse(
      msg.content
        .filter((b) => b.type === "text")
        .map((b) => b.text)
        .join(""),
    ).articles;
    for (const a of out) {
      if (!batch.some((b) => b.id === a.id)) continue;
      const pl = [
        ...new Set(a.places.map((n) => byName.get(n.toLowerCase())?.name).filter(Boolean)),
      ].slice(0, 6);
      const rg = [
        ...new Set(a.regions.map((n) => regionSet.get(n.toLowerCase())).filter(Boolean)),
      ].slice(0, 3);
      rows.push({ post_id: a.id, country: a.country, places: pl, regions: rg, kind: a.kind });
    }
    console.log(`  ${Math.min(i + 12, items.length)}/${items.length}`);
  } catch (err) {
    console.warn(`  batch ${i / 12 + 1}: ${err.message}`);
  }
}
for (let i = 0; i < rows.length; i += 50) {
  const r = await api({ action: "blog_targets_save", rows: rows.slice(i, i + 50) });
  console.log(`saved ${r.saved}`);
}
const kinds = rows.reduce((t, r) => ({ ...t, [r.kind]: (t[r.kind] ?? 0) + 1 }), {});
console.log(`Done: ${rows.length} article(s) · ${JSON.stringify(kinds)}`);
