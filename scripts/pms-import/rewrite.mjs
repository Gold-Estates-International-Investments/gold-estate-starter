#!/usr/bin/env node
/**
 * Gold Estates PMS — unique texts for feed properties (Claude Opus 5.5, Message Batches API).
 *
 * Feed texts are on every agency's website. For each property that is new or whose source
 * text changed (text_status = pending/failed), this script asks Claude to write new commercial
 * copy in en, nl, nl-BE (Flemish), fr, es, pl and de, following prompts/style-guide.md.
 *
 * Properties that share the same source description get ONE rewritten description (one request
 * per group) plus their own title and SEO texts (one small request per property).
 *
 * Runs in two steps so the GitHub Action never waits for the batch:
 *   --collect   save the results of batches that have finished
 *   --submit    send pending properties as a new batch (--limit N to cap, e.g. for a pilot)
 *   --wait M    after submitting, wait up to M minutes for the batch and collect it
 *   --force     submit even when automatic rewriting is off in the PMS (manual runs)
 * Default (no flags): --collect then --submit.
 *
 * Without --force, submitting only happens when the PMS allows it (Teksten page): either
 * "automatic rewriting" is on, or someone requested a one-off run (e.g. a pilot of 20 homes).
 *
 * Environment: SITE_URL, IMPORT_TOKEN, ANTHROPIC_API_KEY, optional ANTHROPIC_WORKSPACE_ID.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import Anthropic from "@anthropic-ai/sdk";
import { addUsage, trackUsage } from "./usage.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const value = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);

const SITE_URL = (process.env.SITE_URL ?? "").replace(/\/$/, "");
const TOKEN = process.env.IMPORT_TOKEN ?? "";
// Copy and translation: Sonnet (half the price of Opus); research and long writing stay on Opus.
const MODEL = "claude-sonnet-5-5";
let LIMIT = Number(value("--limit", process.env.REWRITE_LIMIT || "100000"));
const FORCE = flag("--force");
const WAIT_MIN = Number(value("--wait", "0"));
const DO_COLLECT = flag("--collect") || (!flag("--submit") && !flag("--collect"));
const DO_SUBMIT = flag("--submit") || (!flag("--submit") && !flag("--collect"));

const STYLE_GUIDE = readFileSync(join(here, "prompts/style-guide.md"), "utf8");
const OUT_LANGS = ["en", "nl", "nl_be", "fr", "es", "pl", "de"];
const LOCALE = { en: "en", nl: "nl", nl_be: "nl-be", fr: "fr", es: "es", pl: "pl", de: "de" };
const SOURCE_ORDER = ["en", "es", "nl", "nl-be", "fr", "de", "pl"];
/** Must never appear in published copy (competitors, feed providers). */
// Competitor and feed names. "hip" as an ordinary word ("a hip restaurant") is fine; the
// competitor is blocked as "Hip Estates", "hipestates" or the brand written in capitals (HIP).
const FORBIDDEN =
  /\b(hip[\s-]*estates?|hipestates|redsp|metainmo|habihub|mediaelx|kyero|idealista|fotocasa|rightmove)/i;
const FORBIDDEN_CASED = /\bHIP\b/;

// A key made outside a workspace needs the workspace id (GitHub variable/secret ANTHROPIC_WORKSPACE_ID).
// The SDK retries short outages itself (5xx, 429) with growing pauses.
const anthropic = trackUsage(
  new Anthropic({
    maxRetries: 6,
    ...(process.env.ANTHROPIC_WORKSPACE_ID
      ? { defaultHeaders: { "anthropic-workspace-id": process.env.ANTHROPIC_WORKSPACE_ID } }
      : {}),
  }),
  "property-texts",
);

/** A temporary Anthropic problem (overloaded, 5xx, rate limit): try again later, not a failure. */
const transient = (err) => {
  const status = Number(err?.status);
  return (
    status === 429 ||
    status >= 500 ||
    /overloaded|timeout|ECONNRESET|fetch failed/i.test(String(err?.message))
  );
};

// ---------------------------------------------------------------------------
// Site API
// ---------------------------------------------------------------------------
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

/** Progress shown in the PMS (Teksten page and the header indicator). Never fatal. */
async function progress(p) {
  await api({ action: "rewrite_progress", progress: { message: null, ...p } }).catch((e) =>
    console.warn("Progress not saved:", e.message),
  );
}

// ---------------------------------------------------------------------------
// Prompt building
// ---------------------------------------------------------------------------
const strip = (html) =>
  (html ?? "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

function pickSource(p) {
  const texts = p.property_source_texts ?? [];
  // Feeds: English is the most accurate. Own projects: the Dutch Gold Estates text.
  const order =
    p.source === "mediaelx" ? ["nl", "nl-be", "en", "fr", "es", "de", "pl"] : SOURCE_ORDER;
  for (const l of order) {
    const t = texts.find((x) => x.locale === l && strip(x.description).length > 40);
    if (t) return { locale: t.locale, title: t.title, description: strip(t.description) };
  }
  const any = texts.find((x) => x.title || x.description);
  if (any) return { locale: any.locale, title: any.title, description: strip(any.description) };
  // The feed has no text at all: write from the facts and the location only.
  return { locale: "none", title: null, description: "", factsOnly: true };
}

const NO_SOURCE =
  "NO SOURCE TEXT: the feed gives no description for this home. Write only from the FACTS above. " +
  "For the area and the nearby places, use well-known, verifiable facts about this location (town, " +
  "coordinates). Never invent features of the home itself (views, finishes, rooms) that are not in the FACTS.";

function facts(p) {
  const name = (o) => o?.name_i18n?.en ?? null;
  return {
    type: name(p.property_types) ?? p.property_types?.code ?? null,
    project: p.projects?.name ?? null,
    listing: p.operation === "sale" ? "for sale" : "for rent",
    condition:
      p.condition === "new_build" ? "new build" : p.condition === "resale" ? "resale" : null,
    country: p.country_code === "ae" ? "United Arab Emirates (Dubai)" : "Spain",
    developer: p.country_code === "ae" ? (p.developer ?? null) : null,
    town: p.town,
    area: p.area,
    coordinates: p.lat != null && p.lng != null ? `${p.lat}, ${p.lng}` : null,
    province: p.province,
    coast: p.costa,
    bedrooms: p.bedrooms,
    bathrooms: p.bathrooms,
    guest_toilets: p.toilets,
    built_m2: p.built_m2,
    useful_m2: p.useful_m2,
    plot_m2: p.plot_m2,
    terrace_m2: p.terrace_m2,
    garden_m2: p.garden_m2,
    solarium_m2: p.solarium_m2,
    pool: p.pool,
    parking: p.parking,
    floor: p.floor,
    year_built: p.year_built,
    delivery_date: p.delivery_date,
    energy_rating: p.energy_consumption,
    distance_to_beach_m: p.distance_beach_m,
    distance_to_golf_m: p.distance_golf_m,
    distance_to_airport_m: p.distance_airport_m,
    features: (p.property_features ?? []).map((f) => name(f.features)).filter(Boolean),
  };
}

const clean = (o) =>
  Object.fromEntries(
    Object.entries(o).filter(([, v]) => v != null && v !== "" && !(Array.isArray(v) && !v.length)),
  );

const stringsSchema = {
  type: "object",
  properties: Object.fromEntries(OUT_LANGS.map((l) => [l, { type: "string" }])),
  required: OUT_LANGS,
  additionalProperties: false,
};
// "In de buurt" as data (db/pms/011_nearby.sql): rendered as a block with icons.
const NEARBY_KINDS = [
  "airport",
  "beach",
  "golf",
  "marina",
  "school",
  "shopping",
  "market",
  "hospital",
  "theme_park",
  "sight",
  "nature",
  "town",
  "train",
];
const descriptionSchema = {
  type: "object",
  properties: {
    texts: stringsSchema,
    nearby: {
      type: "array",
      items: {
        type: "object",
        properties: {
          kind: { type: "string", enum: NEARBY_KINDS },
          name: { type: "string" },
          minutes: { anyOf: [{ type: "integer" }, { type: "null" }] },
          km: { anyOf: [{ type: "number" }, { type: "null" }] },
          mode: { type: "string", enum: ["drive", "walk"] },
        },
        required: ["kind", "name", "minutes", "km", "mode"],
        additionalProperties: false,
      },
    },
  },
  required: ["texts", "nearby"],
  additionalProperties: false,
};

/** Keeps only sane nearby entries (max. 12). */
function cleanNearby(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((x) => x && NEARBY_KINDS.includes(x.kind) && String(x.name ?? "").trim())
    .map((x) => ({
      kind: x.kind,
      name: String(x.name).trim().slice(0, 120),
      minutes: Number.isInteger(x.minutes) && x.minutes >= 1 && x.minutes <= 600 ? x.minutes : null,
      km: typeof x.km === "number" && x.km >= 0 && x.km <= 1000 ? x.km : null,
      mode: x.mode === "walk" ? "walk" : "drive",
    }))
    .slice(0, 12);
}

const titlesSchema = {
  type: "object",
  properties: Object.fromEntries(
    OUT_LANGS.map((l) => [
      l,
      {
        type: "object",
        properties: {
          title: { type: "string" },
          seo_title: { type: "string" },
          seo_description: { type: "string" },
        },
        required: ["title", "seo_title", "seo_description"],
        additionalProperties: false,
      },
    ]),
  ),
  required: OUT_LANGS,
  additionalProperties: false,
};

const system = [{ type: "text", text: STYLE_GUIDE, cache_control: { type: "ephemeral" } }];

function descriptionRequest(groupId, rep, size, source) {
  const f = clean(facts(rep));
  if (size > 1)
    for (const k of [
      "bedrooms",
      "bathrooms",
      "guest_toilets",
      "built_m2",
      "useful_m2",
      "plot_m2",
      "terrace_m2",
      "garden_m2",
      "solarium_m2",
      "floor",
    ])
      delete f[k];
  return {
    custom_id: `d_${groupId}`,
    params: {
      model: MODEL,
      max_tokens: 24000,
      output_config: {
        effort: "medium",
        format: { type: "json_schema", schema: descriptionSchema },
      },
      system,
      messages: [
        {
          role: "user",
          content:
            `Write the rich website DESCRIPTION (HTML) in all seven languages ("texts"), following every section of the style guide (the home, highlights, in the area, good to know), and the NEARBY list of places ("nearby") as described in the style guide.\n` +
            (size > 1
              ? `This description is shared by ${size} homes in the same development: describe the development and the type of home, without unit-specific numbers.\n`
              : "") +
            `\nFACTS (JSON):\n${JSON.stringify(f, null, 1)}\n\n` +
            (source.factsOnly
              ? NO_SOURCE
              : `SOURCE TEXT (${source.locale}, for facts only — do not copy):\n${source.description.slice(0, 12000)}`),
        },
      ],
    },
  };
}

function titlesRequest(p, source) {
  return {
    custom_id: `t_${p.id}`,
    params: {
      model: MODEL,
      max_tokens: 8000,
      output_config: { effort: "low", format: { type: "json_schema", schema: titlesSchema } },
      system,
      messages: [
        {
          role: "user",
          content:
            `Write the TITLE, SEO_TITLE and SEO_DESCRIPTION for this home in all seven languages.\n` +
            `\nFACTS (JSON):\n${JSON.stringify(clean(facts(p)), null, 1)}\n\n` +
            (source.factsOnly
              ? NO_SOURCE
              : `SOURCE (${source.locale}, for facts only — do not copy):\n` +
                `Title: ${source.title ?? "-"}\n${source.description.slice(0, 1500)}`),
        },
      ],
    },
  };
}

// ---------------------------------------------------------------------------
// Submit
// ---------------------------------------------------------------------------
async function submit(ids) {
  const queue = [];
  for (let afterId = 0; queue.length < LIMIT;) {
    const { items } = await api({
      action: "rewrite_queue",
      limit: Math.min(500, LIMIT - queue.length),
      afterId,
      ...(ids?.length ? { ids } : {}),
    });
    if (!items.length) break;
    queue.push(...items);
    afterId = items[items.length - 1].id;
    if (items.length < 500) break;
  }
  if (!queue.length) {
    console.log("Submit: nothing to rewrite.");
    return null;
  }

  const groups = new Map();
  const skipped = [];
  for (const p of queue) {
    const source = pickSource(p);
    if (!source) {
      skipped.push(p.id);
      continue;
    }
    // Without a source text every home is its own group (nothing to share).
    const key = source.factsOnly
      ? `facts:${p.id}`
      : createHash("sha1").update(source.description.toLowerCase()).digest("hex");
    if (!groups.has(key)) groups.set(key, { rep: p, source, members: [] });
    groups.get(key).members.push({ p, source });
  }
  if (skipped.length)
    await api({ action: "rewrite_fail", ids: skipped, error: "No source text in the feed." });

  const requests = [];
  const marks = [];
  for (const g of groups.values()) {
    requests.push(descriptionRequest(g.rep.id, g.rep, g.members.length, g.source));
    for (const m of g.members) {
      requests.push(titlesRequest(m.p, m.source));
      marks.push({ id: m.p.id, group: g.rep.id });
    }
  }

  if (!requests.length) {
    console.log(`Submit: nothing to send (${skipped.length} without source text).`);
    return null;
  }
  const batch = await anthropic.messages.batches.create({ requests });
  console.log(
    `Submit: batch ${batch.id} with ${requests.length} requests (${groups.size} descriptions, ${marks.length} homes).`,
  );
  for (let i = 0; i < marks.length; i += 1000) {
    await api({ action: "rewrite_mark", batchId: batch.id, items: marks.slice(i, i + 1000) });
  }
  await progress({
    batch_id: batch.id,
    phase: "submitted",
    homes: marks.length,
    requests: requests.length,
    succeeded: 0,
    errored: 0,
    saved: 0,
    started_at: new Date().toISOString(),
  });
  return { id: batch.id, homes: marks.length, requests: requests.length };
}

// ---------------------------------------------------------------------------
// Collect
// ---------------------------------------------------------------------------
function parseResult(result) {
  if (result.result.type !== "succeeded") return { error: `${result.result.type}` };
  const msg = result.result.message;
  if (msg.stop_reason === "refusal") return { error: "refusal" };
  if (msg.stop_reason === "max_tokens") return { error: "max_tokens" };
  const text = msg.content
    .filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("");
  try {
    return { data: JSON.parse(text) };
  } catch {
    return { error: "invalid JSON" };
  }
}

function forbiddenIn(obj) {
  const text = JSON.stringify(obj);
  return FORBIDDEN.test(text) || FORBIDDEN_CASED.test(text);
}

async function collectBatch(batchId, meta = {}) {
  const batch = await anthropic.messages.batches.retrieve(batchId);
  const c = batch.request_counts;
  const requests = c.processing + c.succeeded + c.errored + c.canceled + c.expired;
  const base = {
    batch_id: batchId,
    homes: meta.homes ?? 0,
    requests,
    succeeded: c.succeeded,
    errored: c.errored + c.expired + c.canceled,
    saved: 0,
    started_at: meta.started_at ?? batch.created_at,
  };
  if (batch.processing_status !== "ended") {
    console.log(
      `Collect: batch ${batchId} still ${batch.processing_status} (${c.succeeded}/${requests} done).`,
    );
    await progress({ ...base, phase: "processing" });
    return false;
  }
  await progress({ ...base, phase: "saving" });
  const results = new Map();
  for await (const r of await anthropic.messages.batches.results(batchId)) {
    results.set(r.custom_id, parseResult(r));
    // Batch results cost half; counted when they are collected (PMS → Kosten).
    if (r.result.type === "succeeded")
      addUsage("property-texts", r.result.message.model ?? MODEL, r.result.message.usage, {
        batch: true,
      });
  }

  const { members } = await api({ action: "rewrite_members", batchId });
  const ready = [];
  const failed = new Map();
  const fail = (id, why) => failed.set(why, [...(failed.get(why) ?? []), id]);

  for (const m of members) {
    const d = results.get(`d_${m.text_group}`);
    const t = results.get(`t_${m.id}`);
    if (!d || !t) {
      fail(m.id, "No result in batch.");
      continue;
    }
    if (d.error || t.error) {
      fail(m.id, `Rewrite failed: ${d.error ?? t.error}.`);
      continue;
    }
    if (forbiddenIn(d.data) || forbiddenIn(t.data)) {
      fail(m.id, "Output named a competitor or feed provider.");
      continue;
    }
    const translations = OUT_LANGS.map((l) => ({
      locale: LOCALE[l],
      title: String(t.data[l]?.title ?? "")
        .trim()
        .slice(0, 160),
      description: String(d.data.texts?.[l] ?? "").trim(),
      seo_title: String(t.data[l]?.seo_title ?? "")
        .trim()
        .slice(0, 160),
      seo_description: String(t.data[l]?.seo_description ?? "")
        .trim()
        .slice(0, 400),
    }));
    if (
      translations.some((x) => !x.title || !x.description || !x.seo_title || !x.seo_description)
    ) {
      fail(m.id, "Incomplete output.");
      continue;
    }
    ready.push({
      id: m.id,
      text_hash: m.text_source_hash,
      translations,
      nearby: cleanNearby(d.data.nearby),
    });
  }

  let saved = 0;
  let stale = 0;
  for (let i = 0; i < ready.length; i += 25) {
    const r = await api({ action: "rewrite_save", batchId, items: ready.slice(i, i + 25) });
    saved += r.saved;
    stale += r.stale;
  }
  for (const [why, ids] of failed) {
    for (let i = 0; i < ids.length; i += 1000)
      await api({ action: "rewrite_fail", ids: ids.slice(i, i + 1000), error: why });
  }
  await progress({
    ...base,
    homes: members.length,
    phase: "done",
    saved,
    message: `${saved} panden opgeslagen, ${[...failed.values()].flat().length} mislukt.`,
  });
  const u = batch.request_counts;
  console.log(
    `Collect: batch ${batchId}: ${saved} homes saved, ${stale} stale, ${[...failed.values()].flat().length} failed (requests: ${u.succeeded} ok, ${u.errored} errored, ${u.expired} expired).`,
  );
  return true;
}

async function collect() {
  const { batches } = await api({ action: "rewrite_batches" });
  if (!batches.length) console.log("Collect: no open batches.");
  for (const id of batches) await collectBatch(id);
}

// ---------------------------------------------------------------------------
async function main() {
  if (!SITE_URL || TOKEN.length < 24) throw new Error("SITE_URL and IMPORT_TOKEN are required.");
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY is required.");
  if (DO_COLLECT) await collect();
  if (DO_SUBMIT) {
    // Settings live in the PMS (db/pms/009_settings.sql). If they are not there yet, stay off.
    const { settings } = await api({ action: "settings" }).catch(() => ({ settings: {} }));
    const request = settings.rewrite_request;
    if (!FORCE && request?.limit) {
      LIMIT = Math.min(LIMIT, Number(request.limit));
      console.log(
        request.ids?.length
          ? `Submit: ${request.ids.length} hand-picked homes requested in the PMS.`
          : `Submit: one-off run requested in the PMS (max. ${LIMIT} homes).`,
      );
    } else if (!FORCE && settings.rewrite_enabled !== true) {
      console.log("Submit: automatic rewriting is off in the PMS (Teksten). Nothing sent.");
      return;
    }
    const picked = !FORCE && request?.ids?.length ? request.ids : undefined;
    const sent = await submit(picked);
    if (request?.limit)
      await api({ action: "rewrite_request_done", requestedAt: request.requested_at });
    if (sent && WAIT_MIN > 0) {
      // Poll every 15 seconds (status checks are free): the PMS shows live progress, and the
      // results are saved as soon as the batch ends.
      const meta = { homes: sent.homes, started_at: new Date().toISOString() };
      const until = Date.now() + WAIT_MIN * 60_000;
      while (Date.now() < until) {
        await new Promise((r) => setTimeout(r, 15_000));
        try {
          if (await collectBatch(sent.id, meta)) break;
        } catch (err) {
          // A short outage while checking: the batch keeps running at Anthropic and is
          // collected on the next check or the next night. Not a failure.
          if (!transient(err)) throw err;
          console.warn(
            `Collect: Anthropic briefly unavailable (${err.status ?? err.message}); checking again.`,
          );
        }
      }
    }
  }
}

main().catch(async (err) => {
  console.error(err);
  if (transient(err)) {
    // Anthropic was briefly unavailable: nothing is lost (sent batches are collected on the
    // next run). Say so in the PMS instead of "failed".
    const now = new Date().toISOString();
    await progress({
      batch_id: null,
      phase: "processing",
      homes: 0,
      requests: 0,
      succeeded: 0,
      errored: 0,
      saved: 0,
      started_at: now,
      updated_at: now,
      message: "Anthropic was even niet bereikbaar; de volgende ronde gaat gewoon verder.",
    }).catch(() => {});
    process.exit(0);
  }
  // Show the failure in the PMS instead of leaving the progress bar silent.
  const reason = err?.error?.error?.message ?? err?.message ?? String(err);
  const now = new Date().toISOString();
  await progress({
    batch_id: null,
    phase: "failed",
    homes: 0,
    requests: 0,
    succeeded: 0,
    errored: 0,
    saved: 0,
    started_at: now,
    updated_at: now,
    message: `Mislukt: ${String(reason).slice(0, 300)}`,
  });
  process.exit(1);
});
