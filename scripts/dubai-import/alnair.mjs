#!/usr/bin/env node
/**
 * Dubai projects from Alnair into the PMS (feed "Dubai – Alnair", prefix DXB-ALN, db/pms/037).
 *
 * Every Dubai project in Alnair comes in, one item per project (developer, prices in EUR,
 * bedroom range, sizes, photos, handover, payment plan, construction progress). Whether a
 * project is online depends on its developer (PMS → Ontwikkelaars). Projects with nothing
 * for sale stay in the PMS but are marked sold (not in searches); pre-sales (EOI, launch,
 * announcement) count as for sale.
 *
 * The Alnair key is never here: requests go through the website's import endpoint
 * (action "alnair"), which adds the key from the AI Studio secret ALNAIR_API_KEY.
 * Polite: at most one request per second (Alnair allows 120 a minute per IP), and details
 * are only fetched for projects that changed since the last run.
 *
 * Env: SITE_URL, IMPORT_TOKEN. Local test without the website: ALNAIR_DIRECT=1 (the key is
 * then added by the network, never by this script) and DRY_RUN=1 (writes data/alnair.json).
 */
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";

const SITE_URL = (process.env.SITE_URL ?? "").replace(/\/$/, "");
const TOKEN = process.env.IMPORT_TOKEN ?? "";
const DIRECT = process.env.ALNAIR_DIRECT === "1";
const DRY = process.env.DRY_RUN === "1" || !SITE_URL;
const LIMIT = Number(process.env.ALNAIR_LIMIT || "0"); // test: only the first N projects
/** Change when the mapping below changes, so every project is rebuilt once. */
const MAPPING_VERSION = "2";
const PREFIX = "DXB-ALN";
const BATCH = 20;
const TOUCH_BATCH = 400;
const GAP_MS = 1000;

if (!DRY && TOKEN.length < 24) throw new Error("IMPORT_TOKEN is required.");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha1 = (v) =>
  createHash("sha1")
    .update(typeof v === "string" ? v : JSON.stringify(v))
    .digest("hex");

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

/** GET on the Alnair API: at most one per second, waits and retries on 429/5xx. */
let last = 0;
async function alnair(path, query = {}) {
  for (let attempt = 1; attempt <= 5; attempt++) {
    const wait = last + GAP_MS - Date.now();
    if (wait > 0) await sleep(wait);
    last = Date.now();
    let status;
    let body;
    let retryAfter = null;
    if (DIRECT) {
      const url = new URL(`https://api.alnair.ae${path}`);
      for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
      const res = await fetch(url, { headers: { "X-CITY": "dubai", "Accept-Language": "en" } });
      status = res.status;
      retryAfter = res.headers.get("retry-after");
      body = await res.json().catch(() => null);
    } else {
      ({ status, body, retryAfter } = await api({ action: "alnair", path, query }));
    }
    if (status === 200) return body;
    if (status === 429 || status >= 500) {
      const s = Number(retryAfter) || 15 * attempt;
      console.warn(`  Alnair ${status} on ${path}, waiting ${s}s`);
      await sleep(s * 1000);
      continue;
    }
    throw new Error(`Alnair ${status} on ${path}: ${JSON.stringify(body).slice(0, 200)}`);
  }
  throw new Error(`Alnair keeps refusing ${path}`);
}

const ROOMS = { 110: 0, 111: 1, 112: 2, 113: 3, 114: 4, 115: 5, 116: 6, 117: 7 };
const PRESALE = new Set([
  "project_sales_status_eoi",
  "project_sales_status_new_launch",
  "project_sales_status_announcement",
]);

function plain(html) {
  return String(html ?? "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h\d)>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function handover(d) {
  const at = d.predicted_completion_at || d.planned_at || d.completed_at;
  if (!at) return null;
  const date = new Date(at.replace(" ", "T") + "Z");
  if (Number.isNaN(date.getTime())) return null;
  return `Q${Math.floor(date.getUTCMonth() / 3) + 1} ${date.getUTCFullYear()}`;
}

/** Places near the project, for the "In de buurt" block (written by the PMS rewrite). */
function nearbyLines(d, lat, lng) {
  const lines = [];
  for (const r of d.facilities_routes ?? []) {
    const min = Math.max(1, Math.round(Number(r.duration) / 60));
    const km = Number(r.distance) / 1000;
    if (r.facility_title && min)
      lines.push(
        `${r.facility_title} (${r.category_title ?? r.category_key}): ${min} min drive, ${km.toFixed(1)} km`,
      );
  }
  const rad = (x) => (x * Math.PI) / 180;
  const dist = (a, b) => {
    const dLat = rad(b.lat - a.lat);
    const dLng = rad(b.lng - a.lng);
    const h =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * 6371 * Math.asin(Math.sqrt(h));
  };
  if (lat && lng) {
    for (const group of d.facilities_surrounding ?? []) {
      const best = (group.facilities ?? [])
        .map((f) => ({
          f,
          km: dist({ lat, lng }, { lat: Number(f.latitude), lng: Number(f.longitude) }),
        }))
        .filter((x) => Number.isFinite(x.km))
        .sort((a, b) => a.km - b.km)[0];
      if (best && best.km < 25)
        lines.push(
          `${best.f.title} (${group.category?.title ?? "place"}): ${best.km.toFixed(1)} km as the crow flies`,
        );
    }
  }
  return lines.slice(0, 12);
}

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

/**
 * Selling points as data (properties.highlights, db/pms/037): the website turns them into
 * labels on the photo ("60/40", "Post-handover", "DLD waiver", "Pre-sale") and a payment plan.
 * Only what Alnair states; nothing is guessed.
 */
function highlights(p, d, statusKeys) {
  const out = {};
  const plan = (d.payment_plans ?? [])[0];
  const info = plan?.info ?? {};
  // DLD fee (normally 4%): part of the booking amount in Alnair, but not part of the
  // "60/40" split buyers talk about. A waiver only when the plan says it is 0 or waived.
  const steps = Object.values(plan?.items ?? {}).flat();
  const dld = steps.filter(
    (s) => s?.key === "payment_plan_when_tax_fee" || /dld/i.test(s?.milestone ?? ""),
  );
  const dldPct = dld.reduce((n, s) => n + num(s.percent), 0);
  if (
    /waiv/i.test(plan?.title ?? "") ||
    dld.some((s) => /waiv/i.test(s?.milestone ?? "")) ||
    (dld.length &&
      dld.every((s) => num(s.percent) === 0 && num(s.price) === 0 && num(s.total_percent) === 0))
  )
    out.dldWaiver = true;
  const booking = Math.max(0, num(info.on_booking_percent) - dldPct);
  const construction = num(info.on_construction_percent);
  const handoverPct = num(info.on_handover_percent);
  const post = num(info.post_handover_percent);
  const sum = booking + construction + handoverPct + post;
  // Only a real split (something left to pay at or after handover).
  if (sum >= 98 && sum <= 102 && handoverPct + post > 0) {
    out.booking = booking;
    out.construction = construction;
    out.handover = handoverPct;
    if (post > 0) out.post = post;
    out.plan = `${Math.round(booking + construction)}/${Math.round(handoverPct + post)}`;
    const after = info.period_after_handover;
    if (post > 0 && after?.count && after?.period)
      out.postPeriod = `${after.count} ${after.period}`;
  }
  if (statusKeys.includes("project_sales_status_eoi")) out.stage = "eoi";
  else if (statusKeys.includes("project_sales_status_new_launch")) out.stage = "launch";
  else if (statusKeys.includes("project_sales_status_announcement")) out.stage = "announcement";
  else if (d.completed_at || Number(d.construction_percent) >= 100) out.stage = "ready";
  const h = handover(d);
  if (h && out.stage !== "ready") out.handoverAt = h;
  if (d.construction_percent != null && out.stage !== "ready")
    out.progress = Math.round(Number(d.construction_percent));
  return out;
}

function item(p, d, statusKeys) {
  const total = p.statistics?.total ?? {};
  const unitStats = p.statistics?.units ?? p.statistics?.villas ?? {};
  const beds = Object.keys(unitStats)
    .map((k) => ROOMS[k])
    .filter((n) => n != null)
    .sort((a, b) => a - b);
  const areas = Object.values(unitStats)
    .map((u) => Number(u?.area_from))
    .filter((n) => n > 0);
  const villas = Boolean(p.statistics?.villas) || d.type === "compound";
  const developer =
    typeof p.builder === "string" ? p.builder : (d.builder?.title ?? p.builder?.title ?? null);
  const community = d.district?.title ?? p.district?.title ?? "Dubai";
  const presale = statusKeys.some((k) => PRESALE.has(k));
  const forSale = Number(total.count) > 0 || presale;
  const price = total.price_from ? Math.round(Number(total.price_from) / 1000) * 1000 : null;
  const bedText = beds.length
    ? `${beds[0] === 0 ? "Studio" : beds[0]}${beds.length > 1 ? `–${beds[beds.length - 1]}` : ""}`
    : null;
  const plan = (d.payment_plans ?? [])[0]?.title ?? null;
  const facts = [
    price ? `Starting price: € ${price.toLocaleString("en")}` : "Price on request",
    bedText ? `Bedrooms: ${bedText}` : null,
    areas.length ? `Sizes from: ${Math.round(Math.min(...areas))} m²` : null,
    Number(total.count) > 0 ? `Units for sale: ${total.count}` : presale ? "Pre-sale" : null,
    handover(d) ? `Handover: ${handover(d)}` : null,
    plan ? `Payment plan: ${plan}` : null,
    d.construction_percent
      ? `Construction progress: ${Math.round(Number(d.construction_percent))}%`
      : null,
    developer ? `Developer: ${developer}` : null,
    `Community: ${community}`,
  ].filter(Boolean);
  const lat = Number(p.latitude ?? d.latitude) || null;
  const lng = Number(p.longitude ?? d.longitude) || null;
  const near = nearbyLines(d, lat, lng);
  const description = [
    plain(d.description),
    facts.join("\n"),
    near.length ? `Nearby:\n${near.join("\n")}` : null,
  ]
    .filter(Boolean)
    .join("\n\n");
  const title = `${d.title ?? p.title}, ${community}`.slice(0, 300);
  const galleries = (d.galleries ?? [])
    .filter((g) => !/construction_progress/.test(g.type ?? ""))
    .flatMap((g) => (g.photos ?? []).map((ph) => ph.src));
  const images = [
    p.cover?.src ?? d.cover?.src,
    ...(p.photos ?? []).map((ph) => ph.src),
    ...galleries,
  ].filter((u) => typeof u === "string" && /^https?:\/\//.test(u));
  const out = {
    external_ref: `alnair:${p.id}`,
    mediaelx_id: null,
    reference: `${PREFIX}-${p.id}`,
    operation: "sale",
    condition: "new_build",
    type_code: villas ? "villa" : "apartment",
    type_name: villas ? "Villa" : "Apartment",
    country_code: "ae",
    province: "Dubai",
    town: "Dubai",
    area: community,
    costa: community,
    postal_code: null,
    lat,
    lng,
    price,
    currency: "EUR",
    price_freq: null,
    bedrooms: beds.length ? beds[0] : null,
    bathrooms: null,
    built_m2: areas.length ? Math.round(Math.min(...areas)) : null,
    useful_m2: null,
    plot_m2: null,
    terrace_m2: null,
    solarium_m2: null,
    pool: null,
    energy_consumption: null,
    energy_emissions: null,
    distance_beach_m: null,
    video_url: null,
    tour_url: null,
    translations: [{ locale: "en", title, description: description.slice(0, 30000) }],
    images: [...new Set(images)].slice(0, 40),
    features: [],
    developer,
    sold: !forSale,
    highlights: highlights(p, d, statusKeys),
  };
  // Only the developer's own text decides whether our texts are written again: the price,
  // units for sale and construction progress change all the time and are shown from the data
  // (they are not part of the written text's identity).
  out.text_hash = `v2:${sha1([title, plain(d.description)])}`;
  return out;
}

/** Fingerprint of a project as listed: unchanged → no detail request needed. */
const fingerprint = (p) =>
  sha1([
    MAPPING_VERSION,
    p.id,
    p.updated_at,
    p.statistics?.total,
    (p.photos ?? []).length,
    p.catalogs,
  ]);

// 0. Feed switched off in PMS → Feeds (e.g. the Alnair subscription is stopped): do nothing.
// The Dubai homes stay in the PMS and on the site as they are.
if (!DRY) {
  const { feeds } = await api({ action: "feeds" });
  const own = feeds.find((f) => f.prefix === PREFIX);
  if (own && !own.active) {
    console.log(
      "Feed Dubai – Alnair is switched off in the PMS: no import, homes stay as they are.",
    );
    process.exit(0);
  }
}

// 1. All Dubai projects (prices in EUR).
const list = [];
for (let page = 1; ; page++) {
  const res = await alnair("/client/v1/projects", {
    limit: "100",
    page: String(page),
    currency: "EUR",
  });
  list.push(...(res?.data ?? []));
  if (page >= (res?.pages ?? 1) || !(res?.data ?? []).length) break;
}
const projects = LIMIT ? list.slice(0, LIMIT) : list;
console.log(`Alnair: ${list.length} Dubai projects${LIMIT ? ` (test: first ${LIMIT})` : ""}`);

const catalogs = await alnair("/client/v1/catalogs");
const cat = catalogs?.data ?? catalogs ?? {};
const statusKey = new Map((cat.project_sales_status?.options ?? []).map((o) => [o.id, o.key]));
const keysOf = (p) =>
  (p.catalogs?.project_sales_status ?? []).map((id) => statusKey.get(id)).filter(Boolean);

// 2. Which projects changed since the last import.
let feed = null;
let runId = null;
let hashes = {};
if (!DRY) {
  const { feeds } = await api({ action: "feeds" });
  feed = feeds.find((f) => f.prefix === PREFIX);
  if (!feed) throw new Error(`No feed ${PREFIX} in the PMS yet (run db/pms/037_alnair.sql).`);
  ({ runId, hashes } = await api({ action: "start", feedId: feed.id }));
  const before = Object.keys(hashes).length;
  if (before >= 50 && projects.length < before * 0.5) {
    const msg = `Only ${projects.length} projects from Alnair (was ${before}); nothing archived.`;
    console.log(msg);
    // Keep everything online: mark all live projects as seen, so finish archives nothing.
    const live = Object.keys(hashes);
    for (let i = 0; i < live.length; i += 400) {
      await api({ action: "touch", feedId: feed.id, refs: live.slice(i, i + 400) });
    }
    await api({
      action: "finish",
      feedId: feed.id,
      runId,
      sourceCount: projects.length,
      latestDate: null,
      errors: [msg],
    });
    process.exit(1);
  }
}

const changed = projects.filter((p) => hashes[`alnair:${p.id}`] !== fingerprint(p));
const unchanged = projects
  .filter((p) => hashes[`alnair:${p.id}`] === fingerprint(p))
  .map((p) => `alnair:${p.id}`);
console.log(`  ${changed.length} new or changed, ${unchanged.length} unchanged`);

// 3. Details (English text; the PMS writes the other languages) for changed projects.
const items = [];
const errors = [];
for (const [n, p] of changed.entries()) {
  try {
    const res = await alnair(`/client/v1/projects/${p.id}`, { currency: "EUR" });
    const d = res?.data ?? res ?? {};
    const it = item(p, d, keysOf(p));
    it.hash = fingerprint(p);
    items.push(it);
  } catch (err) {
    if (errors.length < 50) errors.push(`alnair:${p.id}: ${err.message}`.slice(0, 300));
  }
  if ((n + 1) % 50 === 0) console.log(`  details ${n + 1}/${changed.length}`);
}

if (DRY) {
  mkdirSync(new URL("./data/", import.meta.url), { recursive: true });
  writeFileSync(new URL("./data/alnair.json", import.meta.url), JSON.stringify(items, null, 1));
  console.log(`Dry run: ${items.length} items → data/alnair.json (${errors.length} errors)`);
  process.exit(errors.length && !items.length ? 1 : 0);
}

// 4. Into the PMS.
for (let i = 0; i < unchanged.length; i += TOUCH_BATCH)
  await api({ action: "touch", feedId: feed.id, refs: unchanged.slice(i, i + TOUCH_BATCH) });
let created = 0;
let updated = 0;
for (let i = 0; i < items.length; i += BATCH) {
  const batch = items.slice(i, i + BATCH);
  try {
    const r = await api({ action: "upsert", feedId: feed.id, runId, items: batch });
    created += r.created;
    updated += r.updated;
  } catch {
    for (const it of batch) {
      try {
        const r = await api({ action: "upsert", feedId: feed.id, runId, items: [it] });
        created += r.created;
        updated += r.updated;
      } catch (e) {
        if (errors.length < 50) errors.push(`${it.external_ref}: ${e.message}`.slice(0, 300));
      }
    }
  }
}
const done = await api({
  action: "finish",
  feedId: feed.id,
  runId,
  sourceCount: projects.length,
  latestDate: new Date().toISOString().slice(0, 10),
  errors,
});
console.log(
  `Dubai – Alnair: ${projects.length} projects (${created} new, ${updated} updated, ${unchanged.length} unchanged, ${done.archived ?? 0} archived, ${errors.length} errors).`,
);
