#!/usr/bin/env node
/**
 * Gold Estates PMS — property import.
 *
 * Downloads every feed that is configured in the PMS, turns the Kyero/REDSP XML
 * into clean property data and sends only new or changed properties, in small
 * batches, to the site's protected import URL (/api/pms/import).
 *
 * Runs nightly in GitHub Actions (.github/workflows/pms-import.yml).
 *
 * Environment:
 *   SITE_URL      e.g. https://gold-estate-starter.vibepreview.app (later https://gold-estates.com)
 *   IMPORT_TOKEN  must equal the IMPORT_TOKEN Cloud secret
 *   FEED_IDS      optional, comma-separated feed IDs to limit the run
 *
 * Flags:
 *   --dry-run     parse feeds from --dir or the web and print statistics; sends nothing
 *   --dir <path>  read <feed id>.xml or matching local files instead of downloading (dry run only)
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { XMLParser } from "fast-xml-parser";

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const DRY_RUN = args.includes("--dry-run");
const LOCAL_DIR = args.includes("--dir") ? args[args.indexOf("--dir") + 1] : null;
const SITE_URL = (process.env.SITE_URL ?? "").replace(/\/$/, "");
const TOKEN = process.env.IMPORT_TOKEN ?? "";
const ONLY = (process.env.FEED_IDS ?? "")
  .split(",")
  .map((s) => Number(s.trim()))
  .filter(Boolean);
const BATCH = 25;
const TOUCH_BATCH = 400;

/** Locales of the site. "nl-be" is filled from "nl" (feeds have no Flemish text). */
const LOCALES = ["en", "nl", "fr", "es", "pl", "de"];

// ---------------------------------------------------------------------------
// Mediaelx ID map: partner + partner reference → original Mediaelx ID.
// ---------------------------------------------------------------------------
const map = JSON.parse(readFileSync(join(here, "data/mediaelx-map.json"), "utf8"));
const legacy = new Map();
for (const [id, reference, partner, xmlRef] of map.rows) {
  if (!partner || !xmlRef) continue;
  for (const key of refKeys(xmlRef)) legacy.set(`${partner}|${key}`, { id, reference });
}

/** Mediaelx stores MetaInmo refs as "352707 [COMPLEX: 19462]"; the feed uses "352707_19462". */
function refKeys(ref) {
  const m = /^(\S+?)\s*\[COMPLEX:\s*(\d+)\]$/.exec(ref.trim());
  return m ? [`${m[1]}_${m[2]}`, m[1]] : [ref.trim()];
}

// ---------------------------------------------------------------------------
// HTTP helpers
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

async function download(feed) {
  if (LOCAL_DIR) {
    for (const name of [`${feed.id}.xml`, `${slug(feed.name)}.xml`]) {
      const p = join(LOCAL_DIR, name);
      if (existsSync(p)) return readFileSync(p, "utf8");
    }
  }
  const res = await fetch(feed.url, { headers: { "user-agent": "GoldEstates-PMS-Import/1.0" } });
  if (!res.ok) throw new Error(`Download failed (${res.status})`);
  return res.text();
}

// ---------------------------------------------------------------------------
// Parsing and normalising
// ---------------------------------------------------------------------------
const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@",
  parseTagValue: false,
  trimValues: true,
  htmlEntities: true,
  isArray: (name) => ["property", "image", "feature"].includes(name),
});

function text(v) {
  if (v == null) return null;
  if (typeof v === "object") v = v["#text"] ?? "";
  const s = String(v)
    .replace(/&#(1[03]);/g, "\n")
    .replace(/\r\n?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return s === "" ? null : s;
}
function num(v) {
  const s = text(v);
  if (s == null) return null;
  const n = Number(s.replace(",", "."));
  return Number.isFinite(n) ? n : null;
}
/** Surfaces: 0 means "not given" in these feeds. */
function area(v) {
  const n = num(v);
  return n ? n : null;
}
function int(v) {
  const n = num(v);
  return n == null ? null : Math.round(n);
}
function slug(s) {
  return String(s)
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}
function perLocale(node) {
  const out = {};
  if (!node || typeof node !== "object") return out;
  for (const l of LOCALES) {
    const v = text(node[l]);
    if (v) out[l] = v;
  }
  return out;
}

const COUNTRIES = {
  spain: "es",
  espana: "es",
  españa: "es",
  italy: "it",
  "united arab emirates": "ae",
};

function normalise(p, feed) {
  const externalRef = text(p.ref) ?? text(p.id);
  if (!externalRef) return null;
  const known = feed.mediaelx_partner
    ? (legacy.get(`${feed.mediaelx_partner}|${externalRef}`) ??
      legacy.get(`${feed.mediaelx_partner}|${text(p.id)}`))
    : undefined;

  const freq = (text(p.price_freq) ?? "sale").toLowerCase();
  const operation = freq === "sale" ? "sale" : freq === "month" ? "rent_long" : "rent_short";
  const typeName = text(p.type);
  const titles = perLocale(p.title);
  const descs = perLocale(p.desc);
  const translations = [];
  for (const l of LOCALES) {
    if (titles[l] || descs[l]) {
      translations.push({ locale: l, title: titles[l] ?? null, description: descs[l] ?? null });
    }
  }
  const nl = translations.find((t) => t.locale === "nl");
  if (nl) translations.push({ ...nl, locale: "nl-be" });

  const images = (p.images?.image ?? [])
    .map((img) => ({ pos: Number(img["@id"] ?? 0), url: text(img.url) }))
    .filter((i) => i.url && /^https?:\/\//.test(i.url))
    .sort((a, b) => a.pos - b.pos)
    .map((i) => i.url)
    .slice(0, 80);

  const features = [
    ...new Map(
      (p.features?.feature ?? [])
        .map((f) => text(f))
        .filter(Boolean)
        .map((name) => [slug(name), { code: slug(name), name: name.slice(0, 160) }]),
    ).values(),
  ].filter((f) => f.code);

  const country = (text(p.country) ?? "spain").toLowerCase();
  const pool = text(p.pool);

  const item = {
    external_ref: externalRef.slice(0, 200),
    mediaelx_id: known?.id ?? null,
    reference: (known?.reference || `${feed.prefix}-${externalRef}`).slice(0, 120),
    operation,
    condition: text(p.new_build) === "1" ? "new_build" : "resale",
    type_code: typeName ? slug(typeName) : null,
    type_name: typeName,
    country_code: COUNTRIES[country] ?? "es",
    province: text(p.province),
    town: text(p.town),
    area: text(p.location_detail),
    costa: text(p.costa),
    postal_code: text(p.postal_code),
    lat: num(p.location?.latitude),
    lng: num(p.location?.longitude),
    price: num(p.price),
    currency: (text(p.currency) ?? "EUR").slice(0, 3).toUpperCase(),
    price_freq: text(p.price_freq),
    bedrooms: int(p.beds),
    bathrooms: int(p.baths),
    built_m2: area(p.surface_area?.built),
    useful_m2: area(p.usable_living_area_m2),
    plot_m2: area(p.surface_area?.plot),
    terrace_m2: area(p.terrace_m2),
    solarium_m2: area(p.solarium_area_m2),
    pool: pool === "1" ? "yes" : pool && pool !== "0" ? pool : null,
    energy_consumption: text(p.energy_rating?.consumption),
    energy_emissions: text(p.energy_rating?.emissions),
    distance_beach_m: int(p.distance_to_beach_m),
    video_url: text(p.video_url),
    tour_url: text(p.virtual_tour_url),
    translations,
    images,
    features,
  };
  // Source-text fingerprint: only a change in title/description triggers a new AI rewrite.
  item.text_hash = createHash("sha1")
    .update(JSON.stringify(translations.map((t) => [t.locale, t.title, t.description])))
    .digest("hex");
  item.hash = createHash("sha1").update(JSON.stringify(item)).digest("hex");
  return { item, date: (text(p.date) ?? "").slice(0, 10) || null };
}

function parseFeed(xml, feed) {
  const doc = parser.parse(xml);
  const props = doc?.root?.property ?? [];
  const items = [];
  let latest = null;
  const seen = new Set();
  for (const p of props) {
    if (!p || typeof p !== "object") continue; // e.g. an empty <property/>
    const n = normalise(p, feed);
    if (!n || seen.has(n.item.external_ref)) continue;
    seen.add(n.item.external_ref);
    items.push(n.item);
    if (n.date && (!latest || n.date > latest)) latest = n.date;
  }
  return { items, latest };
}

// ---------------------------------------------------------------------------
// Run
// ---------------------------------------------------------------------------
/** Downloads and parses one feed. Returns { items, latest } or { error }. */
async function loadFeed(feed) {
  try {
    return parseFeed(await download(feed), feed);
  } catch (err) {
    return { error: err.message };
  }
}

/**
 * Some properties appear in more than one feed (MetaInmo Málaga also carries
 * Alicante and Murcia stock). Each property is imported once: by the feed in
 * which Mediaelx knew it (so its Mediaelx ID is known), otherwise by the smallest feed.
 */
function assignOwners(loaded) {
  const owner = new Map();
  const candidates = loaded
    .filter(({ feed, parsed }) => feed.active && parsed.items)
    .sort((a, b) => a.parsed.items.length - b.parsed.items.length);
  for (const { feed, parsed } of candidates) {
    for (const i of parsed.items) {
      const key = `${feed.prefix}|${i.external_ref}`;
      const current = owner.get(key);
      if (!current || (!current.hasId && i.id))
        owner.set(key, { feedId: feed.id, hasId: Boolean(i.id) });
    }
  }
  return owner;
}

async function runFeed(feed, parsed, owner) {
  const label = `[${feed.id}] ${feed.name}`;
  if (parsed.error) {
    console.error(`${label}: ${parsed.error}`);
    if (!DRY_RUN) {
      await api({
        action: "stats",
        feedId: feed.id,
        sourceCount: null,
        latestDate: null,
        error: parsed.error.slice(0, 500),
      });
    }
    return { feed: feed.name, error: parsed.error };
  }
  const { latest } = parsed;
  // PMS → Feeds "Alleen nieuwbouw" (db/pms/041): resale homes of this feed are left out, so
  // the ones already imported leave the website at this run.
  const wanted = feed.new_build_only
    ? parsed.items.filter((i) => i.condition !== "resale")
    : parsed.items;
  if (wanted.length < parsed.items.length)
    console.log(
      `${label}: ${parsed.items.length - wanted.length} resale homes skipped (only new builds)`,
    );
  const items = feed.active
    ? wanted.filter((i) => owner.get(`${feed.prefix}|${i.external_ref}`)?.feedId === feed.id)
    : wanted;
  const skipped = wanted.length - items.length;
  if (skipped)
    console.log(`${label}: ${skipped} properties skipped (imported through another feed)`);
  const matched = items.filter((i) => i.mediaelx_id).length;
  console.log(
    `${label}: ${items.length} properties in feed (${matched} with Mediaelx ID), newest ${latest ?? "—"}${feed.active ? "" : " — inactive, counts only"}`,
  );

  if (DRY_RUN) {
    if (process.env.DUMP_DIR) {
      const { writeFileSync } = await import("node:fs");
      writeFileSync(join(process.env.DUMP_DIR, `items-${feed.id}.json`), JSON.stringify(items));
    }
    return { feed: feed.name, inFeed: items.length, matched, latest, sample: items[0] };
  }
  if (!feed.active) {
    await api({
      action: "stats",
      feedId: feed.id,
      sourceCount: parsed.items.length,
      latestDate: latest,
      error: null,
    });
    return { feed: feed.name, inFeed: items.length, inactive: true };
  }

  const { runId, hashes } = await api({ action: "start", feedId: feed.id });
  // Safety: a feed that suddenly delivers less than half of what is online is treated as a
  // fault of the source. Everything online stays online (touched), nothing is archived.
  const live = Object.keys(hashes);
  if (live.length >= 50 && items.length < live.length * 0.5) {
    const msg = `Only ${items.length} properties in feed (was ${live.length}); nothing archived — check the feed.`;
    console.log(`${label}: ${msg}`);
    for (let i = 0; i < live.length; i += TOUCH_BATCH) {
      await api({ action: "touch", feedId: feed.id, refs: live.slice(i, i + TOUCH_BATCH) });
    }
    await api({
      action: "finish",
      feedId: feed.id,
      runId,
      sourceCount: parsed.items.length,
      latestDate: latest,
      errors: [msg],
    });
    return { feed: feed.name, inFeed: items.length, error: msg };
  }
  const changed = items.filter((i) => hashes[i.external_ref] !== i.hash);
  const unchanged = items
    .filter((i) => hashes[i.external_ref] === i.hash)
    .map((i) => i.external_ref);
  const errors = [];

  for (let i = 0; i < unchanged.length; i += TOUCH_BATCH) {
    await api({ action: "touch", feedId: feed.id, refs: unchanged.slice(i, i + TOUCH_BATCH) });
  }
  let created = 0;
  let updated = 0;
  for (let i = 0; i < changed.length; i += BATCH) {
    const batch = changed.slice(i, i + BATCH);
    try {
      const r = await api({ action: "upsert", feedId: feed.id, runId, items: batch });
      created += r.created;
      updated += r.updated;
    } catch (err) {
      // Retry one by one so a single bad property does not block the rest.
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
    if ((i / BATCH) % 20 === 0)
      console.log(`${label}: ${Math.min(i + BATCH, changed.length)}/${changed.length} sent`);
  }
  const done = await api({
    action: "finish",
    feedId: feed.id,
    runId,
    sourceCount: parsed.items.length,
    latestDate: latest,
    errors,
  });
  console.log(
    `${label}: ${created} new, ${updated} updated, ${unchanged.length} unchanged, ${done.removed} removed, ${done.live} live, ${errors.length} errors`,
  );
  return {
    feed: feed.name,
    inFeed: items.length,
    created,
    updated,
    unchanged: unchanged.length,
    removed: done.removed,
    errors: errors.length,
  };
}

async function main() {
  if (!DRY_RUN && (!SITE_URL || TOKEN.length < 24)) {
    throw new Error("SITE_URL and IMPORT_TOKEN (min. 24 characters) are required.");
  }
  let feeds;
  if (DRY_RUN && !TOKEN) {
    // Offline dry run: use the feeds as configured in db/pms/005_feeds_import.sql.
    feeds = JSON.parse(readFileSync(join(here, "data/feeds.sample.json"), "utf8"));
  } else {
    feeds = (await api({ action: "feeds" })).feeds;
  }
  // "mediaelx" = own projects (import-projects.mjs); "website" = Dubai developers
  // (scripts/dubai-import). Neither is an XML feed.
  feeds = feeds.filter(
    (f) =>
      f.format !== "mediaelx" && f.format !== "website" && (!ONLY.length || ONLY.includes(f.id)),
  );

  // Phase 1: download and parse everything (a few seconds per feed).
  const loaded = [];
  for (const feed of feeds) loaded.push({ feed, parsed: await loadFeed(feed) });
  const owner = assignOwners(loaded);

  // Phase 2: send each feed's share to the site.
  const results = [];
  for (const { feed, parsed } of loaded) results.push(await runFeed(feed, parsed, owner));
  console.log("\nSummary");
  console.table(results.map(({ sample, ...r }) => r));
  if (DRY_RUN && results[0]?.sample) {
    console.log(
      "\nSample item:",
      JSON.stringify(
        {
          ...results[0].sample,
          translations: results[0].sample.translations.map((t) => ({
            ...t,
            description: t.description?.slice(0, 80),
          })),
        },
        null,
        1,
      ).slice(0, 2500),
    );
  }
  if (results.some((r) => r.error || r.errors)) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
