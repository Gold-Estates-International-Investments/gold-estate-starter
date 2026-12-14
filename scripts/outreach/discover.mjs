#!/usr/bin/env node
/**
 * Weekly partner discovery (src/lib/pms/partners.server.ts). Picks towns with our homes by
 * Bruno's weighting (Costa Blanca 35 %, Costa del Sol 15 %, Costa Cálida + Almería 15 %,
 * Tenerife 15 %, Dubai 20 %), rotating every week, and looks in OpenStreetMap (free extracts
 * from Geofabrik, filtered by the workflow with osmium)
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

/**
 * All candidate places from the OpenStreetMap extracts (downloaded and filtered with osmium by
 * the workflow into PLACES_FILE, one GeoJSON feature per line). No public server involved.
 */
const PLACES_FILE = process.env.PLACES_FILE;
if (!PLACES_FILE)
  throw new Error("PLACES_FILE is needed (see .github/workflows/partner-discovery.yml).");
const { readFileSync } = await import("node:fs");

function centre(g) {
  if (!g) return null;
  if (g.type === "Point") return { lat: g.coordinates[1], lng: g.coordinates[0] };
  const ring =
    g.type === "Polygon"
      ? g.coordinates[0]
      : g.type === "MultiPolygon"
        ? g.coordinates[0][0]
        : g.type === "LineString"
          ? g.coordinates
          : null;
  if (!ring?.length) return null;
  const n = ring.length;
  return {
    lat: ring.reduce((s, c) => s + c[1], 0) / n,
    lng: ring.reduce((s, c) => s + c[0], 0) / n,
  };
}

const ALL = [];
const seenIds = new Set();
for (const line of readFileSync(PLACES_FILE, "utf8").split("\n")) {
  const t = line.replace(/^\x1e/, "").trim();
  if (!t) continue;
  let f;
  try {
    f = JSON.parse(t);
  } catch {
    continue;
  }
  const tags = f.properties ?? {};
  if (!tags.name) continue;
  const c = centre(f.geometry);
  if (!c) continue;
  const id = String(f.id ?? `${tags.name}/${c.lat.toFixed(4)}`);
  if (seenIds.has(id)) continue;
  seenIds.add(id);
  ALL.push({ id, tags, lat: c.lat, lng: c.lng });
}
console.log(`OpenStreetMap places in the extracts: ${ALL.length}`);

const km = (a, b) => {
  const r = Math.PI / 180;
  const x =
    Math.sin(((b.lat - a.lat) * r) / 2) ** 2 +
    Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
};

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

const EMAIL = /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i;
const badMail = (e) =>
  /(example|sentry|wixpress|domain\.com|\.png|\.jpg|\.webp|noreply|no-reply)/i.test(e);

/** mailto on the home page or a contact page of the place's own site, same domain preferred. */
/**
 * A free photo for the guide pages (db/pms/097): only when OpenStreetMap links one on Wikimedia
 * Commons (tags wikimedia_commons, image or wikidata → P18), only with a free licence, and
 * always with maker and licence. Never a photo from the place's own site (copyright).
 */
const FREE = /^(cc0|cc[ -]by|public domain|pd\b|pdm)/i;
const plain = (html) =>
  String(html ?? "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
function commonsFile(tags) {
  const c = String(tags.wikimedia_commons ?? "");
  if (/^File:/i.test(c)) return c.replace(/^file:/i, "");
  const img = String(tags.image ?? "");
  const m =
    img.match(/commons\.wikimedia\.org\/wiki\/File:([^?#]+)/i) ??
    img.match(
      /upload\.wikimedia\.org\/wikipedia\/commons\/(?:thumb\/)?[0-9a-f]\/[0-9a-f]{2}\/([^/?#]+)/i,
    );
  if (m) return decodeURIComponent(m[1]).replace(/_/g, " ");
  if (/^File:/i.test(img)) return img.replace(/^file:/i, "");
  return null;
}
async function wikidataFile(q) {
  if (!/^Q\d+$/.test(q ?? "")) return null;
  try {
    const r = await fetch(`https://www.wikidata.org/wiki/Special:EntityData/${q}.json`, {
      headers: { "User-Agent": UA },
      signal: AbortSignal.timeout(10000),
    });
    if (!r.ok) return null;
    const j = await r.json();
    return j.entities?.[q]?.claims?.P18?.[0]?.mainsnak?.datavalue?.value ?? null;
  } catch {
    return null;
  }
}
async function photoOf(tags) {
  const file = commonsFile(tags) ?? (await wikidataFile(tags.wikidata));
  if (!file) return null;
  try {
    const u = new URL("https://commons.wikimedia.org/w/api.php");
    for (const [k, v] of Object.entries({
      action: "query",
      format: "json",
      titles: `File:${file}`,
      prop: "imageinfo",
      iiprop: "url|extmetadata",
      iiurlwidth: "960",
    }))
      u.searchParams.set(k, v);
    const r = await fetch(u, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(10000) });
    if (!r.ok) return null;
    const page = Object.values((await r.json()).query?.pages ?? {})[0];
    const info = page?.imageinfo?.[0];
    const meta = info?.extmetadata ?? {};
    const licence = plain(meta.LicenseShortName?.value);
    if (!info?.thumburl || !FREE.test(licence)) return null;
    const artist = plain(meta.Artist?.value).slice(0, 120) || "Wikimedia Commons";
    return {
      imageUrl: info.thumburl.split("?")[0],
      imageCredit: `${artist}, ${licence}`.slice(0, 200),
      imagePage: info.descriptionurl ?? null,
    };
  } catch {
    return null;
  }
}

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
  const radius = t.market === "ae" ? 2 : 6;
  const els = ALL.filter((e) => km(t, e) <= radius).sort((a, b) => km(t, a) - km(t, b));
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
    const { lat, lng } = e;
    let email =
      (tags.email || tags["contact:email"] || "").split(/[;,\s]/)[0].toLowerCase() || null;
    if (email && (!EMAIL.test(email) || badMail(email))) email = null;
    const street = [tags["addr:street"], tags["addr:housenumber"]].filter(Boolean).join(" ");
    places.push({
      osmId: e.id.slice(0, 40),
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
      tags,
    });
  }
  // A free Wikimedia Commons photo where OpenStreetMap links one.
  for (const p of places) {
    const photo = await photoOf(p.tags);
    delete p.tags;
    if (photo) Object.assign(p, photo);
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
    `${t.area.padEnd(21)} ${t.town.padEnd(28)} ${places.length} places, ${places.filter((p) => p.email).length} with e-mail, ${places.filter((p) => p.imageUrl).length} with a photo`,
  );
  if (!DRY && places.length) {
    const r = await api({ action: "partner_save", places });
    total.added += r.added;
    total.skipped += r.skipped;
  }
}
console.log(
  `\nFound ${total.found} places (${total.withMail} with e-mail); new ${total.added}, already known ${total.skipped}${DRY ? " (dry run: nothing saved)" : ""}.`,
);
