#!/usr/bin/env node
/**
 * Weekly partner discovery (src/lib/pms/partners.server.ts). Picks towns with our homes by
 * Bruno's weighting (Costa Blanca 35 %, Costa del Sol 15 %, Costa Cálida + Almería 15 %,
 * Tenerife 15 %, Dubai 20 %), rotating every week, and asks OpenStreetMap (Overpass, free)
 * for hotels, restaurants, attractions, notaries and lawyers with a website around each town.
 * The e-mail address comes from OpenStreetMap or from a mailto link on the place's own site.
 *
 * Env: SITE_URL, IMPORT_TOKEN, TOWNS (towns per run, default 20), DRY ("true": no save).
 */
const SITE = process.env.SITE_URL;
const TOKEN = process.env.IMPORT_TOKEN;
const TOWNS = Number(process.env.TOWNS || 20);
const DRY = process.env.DRY === "true";
if (!SITE || !TOKEN) throw new Error("SITE_URL and IMPORT_TOKEN are needed.");

const WEIGHTS = {
  "costa-blanca": 0.35,
  "costa-del-sol": 0.15,
  "costa-calida-almeria": 0.15,
  tenerife: 0.15,
  dubai: 0.2,
};
const UA = "GoldEstatesPartnerFinder/1.0 (+https://gold-estates.com/partners)";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(body) {
  const r = await fetch(`${SITE}/api/pms/import`, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const t = await r.text();
  if (!r.ok) throw new Error(`${body.action}: ${r.status} ${t.slice(0, 300)}`);
  return JSON.parse(t);
}

// Per category: the Overpass filters and how many to keep per town.
const KINDS = [
  { kind: "hotel", filters: ['["tourism"="hotel"]'], keep: 12 },
  { kind: "restaurant", filters: ['["amenity"="restaurant"]'], keep: 8 },
  {
    kind: "attractie",
    filters: [
      '["tourism"~"^(attraction|museum|theme_park|zoo|aquarium)$"]',
      '["leisure"="golf_course"]',
    ],
    keep: 6,
  },
  { kind: "notaris", filters: ['["office"="notary"]'], keep: 4 },
  { kind: "advocaat", filters: ['["office"="lawyer"]'], keep: 6 },
];

const OVERPASS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
];

async function overpass(lat, lng, radius) {
  const parts = KINDS.flatMap((k) =>
    k.filters.map((f) => `nwr${f}["name"](around:${radius},${lat},${lng});`),
  ).join("\n");
  const q = `[out:json][timeout:90];\n(\n${parts}\n);\nout center tags;`;
  for (let attempt = 0; attempt < 6; attempt++) {
    const server = OVERPASS[attempt % OVERPASS.length];
    try {
      const r = await fetch(server, {
        method: "POST",
        headers: { "User-Agent": UA, "Content-Type": "application/x-www-form-urlencoded" },
        body: `data=${encodeURIComponent(q)}`,
        signal: AbortSignal.timeout(120000),
      });
      if (r.ok) return (await r.json()).elements ?? [];
      console.log(`  Overpass ${r.status} (${new URL(server).hostname}), next try`);
    } catch (e) {
      console.log(`  Overpass ${e.name} (${new URL(server).hostname}), next try`);
    }
    await sleep(10000 * (attempt + 1));
  }
  return [];
}

const kindOf = (t) =>
  t.tourism === "hotel"
    ? "hotel"
    : t.amenity === "restaurant"
      ? "restaurant"
      : t.office === "notary"
        ? "notaris"
        : t.office === "lawyer"
          ? "advocaat"
          : "attractie";

const website = (t) => {
  let u = t.website || t["contact:website"] || t.url || "";
  if (!u) return null;
  if (!/^https?:\/\//i.test(u)) u = `https://${u}`;
  try {
    const x = new URL(u);
    // Booking portals and social media are not the place's own site.
    if (/(facebook|instagram|booking|tripadvisor|google|wa\.me|linktr)/i.test(x.hostname))
      return null;
    return x.toString();
  } catch {
    return null;
  }
};

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const badMail = (e) =>
  /(example|sentry|wixpress|domain\.com|\.png|\.jpg|\.webp|noreply|no-reply)/i.test(e);

/** mailto on the home page or a contact page of the place's own site, same domain preferred. */
async function emailFromSite(url) {
  const host = new URL(url).hostname.replace(/^www\./, "");
  const pages = [url, new URL("/contact", url).toString(), new URL("/contacto", url).toString()];
  const found = [];
  for (const p of pages) {
    try {
      const r = await fetch(p, {
        headers: { "User-Agent": UA },
        redirect: "follow",
        signal: AbortSignal.timeout(10000),
      });
      if (!r.ok) continue;
      const html = (await r.text()).slice(0, 600000);
      for (const m of html.matchAll(/mailto:([^"'?>\s]+)/gi)) {
        const e = decodeURIComponent(m[1]).trim().toLowerCase();
        if (EMAIL.test(e) && !badMail(e)) found.push(e);
      }
      if (found.length) break;
    } catch {
      /* site down or slow: no address */
    }
  }
  return found.find((e) => e.endsWith(`@${host}`) || e.endsWith(`.${host}`)) ?? found[0] ?? null;
}

/** This week's towns: per area its share of TOWNS, rotating through the area's towns. */
function pickTowns(towns) {
  const week = Math.floor(Date.now() / (7 * 86400e3));
  const out = [];
  for (const [area, w] of Object.entries(WEIGHTS)) {
    const list = towns.filter((t) => t.area === area);
    if (!list.length) continue;
    const n = Math.max(1, Math.round(TOWNS * w));
    const start = (week * n) % list.length;
    for (let i = 0; i < Math.min(n, list.length); i++) out.push(list[(start + i) % list.length]);
  }
  return out;
}

const { towns } = await api({ action: "partner_towns", min: 3 });
const chosen = pickTowns(towns);
console.log(`Towns with homes: ${towns.length}; this week: ${chosen.length}`);

let total = { added: 0, skipped: 0, found: 0, withMail: 0 };
for (const t of chosen) {
  const radius = t.market === "ae" ? 2000 : 6000;
  const els = await overpass(t.lat, t.lng, radius);
  const byKind = {};
  const places = [];
  for (const e of els) {
    const tags = e.tags ?? {};
    const url = website(tags);
    if (!url) continue;
    const kind = kindOf(tags);
    const keep = KINDS.find((k) => k.kind === kind).keep;
    if ((byKind[kind] ?? 0) >= keep) continue;
    byKind[kind] = (byKind[kind] ?? 0) + 1;
    const lat = e.lat ?? e.center?.lat;
    const lng = e.lon ?? e.center?.lon;
    if (lat == null || lng == null) continue;
    let email =
      (tags.email || tags["contact:email"] || "").split(/[;,\s]/)[0].toLowerCase() || null;
    if (email && (!EMAIL.test(email) || badMail(email))) email = null;
    const street = [tags["addr:street"], tags["addr:housenumber"]].filter(Boolean).join(" ");
    places.push({
      osmId: `${e.type}/${e.id}`,
      kind,
      name: String(tags.name).slice(0, 200),
      url,
      email,
      phone: (tags.phone || tags["contact:phone"] || "").split(";")[0].slice(0, 60) || null,
      address: street || null,
      postcode: tags["addr:postcode"] || null,
      lat,
      lng,
      town: t.town,
      region: t.region,
      market: t.market,
    });
  }
  // Look up the missing e-mail addresses on the places' own sites, 8 at a time.
  const todo = places.filter((p) => !p.email);
  for (let i = 0; i < todo.length; i += 8) {
    await Promise.all(
      todo.slice(i, i + 8).map(async (p) => {
        p.email = await emailFromSite(p.url);
      }),
    );
  }
  total.found += places.length;
  total.withMail += places.filter((p) => p.email).length;
  console.log(
    `${t.area.padEnd(21)} ${t.town.padEnd(28)} ${places.length} places, ${places.filter((p) => p.email).length} with e-mail`,
  );
  if (!DRY && places.length) {
    const r = await api({ action: "partner_save", places });
    total.added += r.added;
    total.skipped += r.skipped;
  }
  await sleep(5000); // be polite to the free Overpass server
}
console.log(
  `\nFound ${total.found} places (${total.withMail} with e-mail); new ${total.added}, already known ${total.skipped}${DRY ? " (dry run: nothing saved)" : ""}.`,
);
