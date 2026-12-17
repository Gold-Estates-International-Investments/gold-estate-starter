#!/usr/bin/env node
/**
 * Guide pages per place (Bruno, 14 Dec 2026; db/pms/098, src/components/areas/place-page.tsx).
 * Every night a few hotels, restaurants, sights, notaries and lawyers in our towns get a page of
 * their own: a neutral guide (never "partner" or "recommended"), built from
 *  - what the place says on its own website (home page plus one or two "about / rooms / menu"
 *    pages), and
 *  - checked facts: the nearest airport and beach in a straight line (OpenStreetMap),
 * with 4–5 questions and answers and a free photo (Wikimedia Commons, maker and licence).
 * Sonnet writes in Flemish Dutch, Sonnet translates into nl, en, fr, es, de and pl.
 *
 * Quality check before anything goes live (else "afgekeurd" with the reason, in the PMS):
 *  - the website answers and says enough about the place itself (at least 600 characters);
 *  - the writer itself says the source is enough for a useful page;
 *  - length, structure, the place's name in the text, no "partner" / "recommend" words;
 *  - every number in the text appears in the source or the facts (nothing invented);
 *  - every translation has the same structure.
 *
 * GitHub Action "Place pages". Only at night (22:00–06:59 Brussels), except a manual test of at
 * most 2 places. Env: SITE_URL, IMPORT_TOKEN, ANTHROPIC_API_KEY (opt. ANTHROPIC_WORKSPACE_ID),
 * COUNT (places per night, default 3).
 */
import { appendFileSync } from "node:fs";
import Anthropic from "@anthropic-ai/sdk";
import { HOUSE_STYLE } from "./house-style.mjs";
import { saveUsage, trackUsage } from "./usage.mjs";
import { translatorFor } from "./translator.mjs";

const SITE_URL = (process.env.SITE_URL ?? "").replace(/\/$/, "");
const TOKEN = process.env.IMPORT_TOKEN ?? "";
if (!SITE_URL || TOKEN.length < 24) throw new Error("SITE_URL and IMPORT_TOKEN are required.");
const WRITER = "claude-sonnet-5-5"; // Sonnet since 17 Dec 2026 (cost plan)
const TRANSLATOR = "claude-sonnet-5-5";
const COUNT = Math.max(1, Math.min(10, Number(process.env.COUNT || 3)));
const UA = "GoldEstatesGuide/1.0 (+https://gold-estates.com)";

const hour = Number(
  new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Europe/Brussels" })
    .formatToParts(new Date())
    .find((p) => p.type === "hour")?.value ?? 0,
);
if (!(hour >= 22 || hour < 7) && COUNT > 2) {
  console.log(
    `It is ${hour}h in Brussels: this job only runs between 22:00 and 06:59 (test: COUNT ≤ 2).`,
  );
  process.exit(0);
}

const anthropic = trackUsage(
  new Anthropic({
    maxRetries: 6,
    ...(process.env.ANTHROPIC_WORKSPACE_ID
      ? { defaultHeaders: { "anthropic-workspace-id": process.env.ANTHROPIC_WORKSPACE_ID } }
      : {}),
  }),
  "place-pages",
);
// Translations: OpenRouter when OPENROUTER_API_KEY + LLM_TRANSLATOR are set, else Claude.
const translator = translatorFor(anthropic);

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
const text = (msg) =>
  msg.content
    .filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("");

// Airports of our regions (IATA, name, centre of the airport). Public, stable facts.
const AIRPORTS = [
  ["ALC", "Alicante-Elche Miguel Hernández", 38.2822, -0.5582],
  ["VLC", "Valencia", 39.4893, -0.4816],
  ["RMU", "Región de Murcia (Corvera)", 37.803, -1.125],
  ["LEI", "Almería", 36.8439, -2.3701],
  ["GRX", "Granada-Jaén", 37.1887, -3.7774],
  ["AGP", "Málaga-Costa del Sol", 36.6749, -4.4991],
  ["GIB", "Gibraltar", 36.1512, -5.3497],
  ["TFS", "Tenerife South", 28.0445, -16.5725],
  ["TFN", "Tenerife North", 28.4827, -16.3415],
  ["DXB", "Dubai International", 25.2532, 55.3657],
  ["DWC", "Al Maktoum International (Dubai World Central)", 24.896, 55.1614],
];
function km(lat1, lng1, lat2, lng2) {
  const r = (d) => (d * Math.PI) / 180;
  const a =
    Math.sin(r(lat2 - lat1) / 2) ** 2 +
    Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(r(lng2 - lng1) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a));
}
function airport(p) {
  const [code, name, lat, lng] = AIRPORTS.map((a) => [...a, km(p.lat, p.lng, a[2], a[3])]).sort(
    (a, b) => a[4] - b[4],
  )[0];
  const d = Math.round(km(p.lat, p.lng, lat, lng));
  return d <= 250 ? { code, name, km: d } : null;
}

/** The nearest beach in a straight line (OpenStreetMap natural=beach), or null. */
async function beach(p) {
  const q = `[out:json][timeout:25];nwr(around:15000,${p.lat},${p.lng})[natural=beach];out center 60;`;
  // The public servers are often busy: three hosts, each tried again after a pause.
  const hosts = [
    "https://overpass-api.de",
    "https://overpass.private.coffee",
    "https://overpass.kumi.systems",
  ];
  const tries = [...hosts, ...hosts];
  for (let i = 0; i < tries.length; i++) {
    const host = tries[i];
    if (i === hosts.length) await new Promise((r) => setTimeout(r, 8000));
    try {
      const r = await fetch(`${host}/api/interpreter`, {
        method: "POST",
        headers: { "User-Agent": UA, "Content-Type": "application/x-www-form-urlencoded" },
        body: `data=${encodeURIComponent(q)}`,
        signal: AbortSignal.timeout(30000),
      });
      if (!r.ok) continue;
      const els = (await r.json()).elements ?? [];
      const d = els
        .map((e) => e.center ?? (e.lat != null ? { lat: e.lat, lon: e.lon } : null))
        .filter(Boolean)
        .map((c) => km(p.lat, p.lng, c.lat, c.lon))
        .sort((a, b) => a - b)[0];
      return d == null ? null : d < 1 ? Math.round(d * 10) / 10 : Math.round(d);
    } catch {
      /* next host */
    }
  }
  return null;
}

const plain = (html) =>
  String(html ?? "")
    .replace(/<(script|style|noscript|svg|nav|footer|header|form)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&rsquo;|&lsquo;/g, "'")
    .replace(/&[a-z]+;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

// A normal browser header set: many small sites refuse unknown clients.
const BROWSER = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 GoldEstatesGuide/1.0",
  Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "es,en;q=0.8,nl;q=0.6",
};
let lastError = "";
async function get(url) {
  const tries = [url];
  try {
    const u = new URL(url);
    const alt = new URL(url);
    alt.hostname = u.hostname.startsWith("www.") ? u.hostname.slice(4) : `www.${u.hostname}`;
    tries.push(alt.toString());
    if (u.protocol === "https:") tries.push(url.replace(/^https:/, "http:"));
  } catch {
    lastError = "ongeldig adres";
    return null;
  }
  for (const t of tries) {
    try {
      const r = await fetch(t, {
        headers: BROWSER,
        redirect: "follow",
        signal: AbortSignal.timeout(20000),
      });
      const type = r.headers.get("content-type") ?? "";
      if (!r.ok) {
        lastError = `HTTP ${r.status}`;
        continue;
      }
      if (type && !/html|xml|text/i.test(type)) {
        lastError = `geen webpagina (${type.slice(0, 40)})`;
        continue;
      }
      return { url: r.url, html: (await r.text()).slice(0, 800000) };
    } catch (e) {
      lastError = String(e.cause?.code ?? e.name ?? e.message).slice(0, 60);
    }
  }
  return null;
}

/** What the place says about itself: home page + up to 2 pages about it (rooms, menu, about). */
async function source(p) {
  const home = await get(p.url);
  if (!home) return null;
  const meta = (name) =>
    home.html.match(
      new RegExp(`<meta[^>]+(?:name|property)=["']${name}["'][^>]+content=["']([^"']+)`, "i"),
    )?.[1] ?? "";
  const ld = [
    ...home.html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi),
  ]
    .map((m) => m[1].trim())
    .join("\n")
    .slice(0, 3000);
  const parts = [
    `TITLE: ${plain(home.html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "")}`,
    `DESCRIPTION: ${plain(meta("description") || meta("og:description"))}`,
    ld ? `STRUCTURED DATA: ${ld}` : "",
    `HOME PAGE: ${plain(home.html).slice(0, 6000)}`,
  ];
  const base = new URL(home.url);
  const WANT =
    /(about|over-ons|sobre|nosotros|quienes|historia|history|rooms|habitaciones|kamers|suites|menu|carta|restaurante|services|servicios|diensten|practice|areas|despacho|abogad|notar|faciliti|instalaciones|experienc)/i;
  const links = [
    ...new Set(
      [...home.html.matchAll(/href=["']([^"'#]+)["']/gi)]
        .map((m) => {
          try {
            return new URL(m[1], base);
          } catch {
            return null;
          }
        })
        .filter(
          (u) =>
            u &&
            u.host === base.host &&
            WANT.test(u.pathname) &&
            !/\.(pdf|jpg|png)$/i.test(u.pathname),
        )
        .map((u) => u.toString()),
    ),
  ].slice(0, 2);
  for (const l of links) {
    const page = await get(l);
    if (page) parts.push(`PAGE ${new URL(page.url).pathname}: ${plain(page.html).slice(0, 4000)}`);
  }
  return parts.filter(Boolean).join("\n\n");
}

const FREE = /^(cc0|cc[ -]by|public domain|pd\b|pdm)/i;
/** A free photo of the place itself on Wikimedia Commons, near it and with its name. */
async function photo(p) {
  try {
    const u = new URL("https://commons.wikimedia.org/w/api.php");
    for (const [k, v] of Object.entries({
      action: "query",
      format: "json",
      generator: "geosearch",
      ggscoord: `${p.lat}|${p.lng}`,
      ggsradius: "250",
      ggsnamespace: "6",
      ggslimit: "30",
      prop: "imageinfo",
      iiprop: "url|extmetadata",
      iiurlwidth: "1280",
    }))
      u.searchParams.set(k, v);
    const r = await fetch(u, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(15000) });
    if (!r.ok) return null;
    const pages = Object.values((await r.json()).query?.pages ?? {});
    const words = p.name
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(
        (w) =>
          w.length >= 4 &&
          !/^(hotel|restaurant|restaurante|apartamentos?|abogados?|notaria|bar|casa)$/.test(w),
      );
    if (!words.length) return null;
    for (const page of pages) {
      const title = String(page.title ?? "")
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .toLowerCase();
      if (!words.some((w) => title.includes(w))) continue;
      const info = page.imageinfo?.[0];
      const meta = info?.extmetadata ?? {};
      const licence = plain(meta.LicenseShortName?.value);
      if (!info?.thumburl || !FREE.test(licence)) continue;
      return {
        imageUrl: info.thumburl.split("?")[0],
        imageCredit:
          `${plain(meta.Artist?.value).slice(0, 120) || "Wikimedia Commons"}, ${licence}`.slice(
            0,
            200,
          ),
        imagePage: info.descriptionurl,
      };
    }
  } catch {
    /* no photo */
  }
  return null;
}

// Google Places (API "Places API (New)" on the Google Cloud project of the key). The key stays
// in GitHub: we keep only the photo address, its author and the place id; Google allows the
// photo address and author up to 30 days, so they are refreshed every 25 days (photosRefresh).
const GKEY = process.env.GOOGLE_PLACES_API_KEY || process.env.PAGESPEED_API_KEY || "";
let googleState = GKEY ? "unknown" : "no key";
async function gfetch(url, init = {}) {
  const r = await fetch(url, {
    ...init,
    headers: { "X-Goog-Api-Key": GKEY, ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(20000),
  });
  if (r.status === 403 || r.status === 400) {
    const body = await r.text();
    googleState = `refused (${r.status}): ${body.replace(/\s+/g, " ").slice(0, 220)}`;
    return null;
  }
  if (!r.ok) return null;
  googleState = "ok";
  return r.json();
}
/** The photo of a Google place (first photo) with its author, or null. */
async function googleMedia(place) {
  const ph = place?.photos?.[0];
  if (!ph?.name) return null;
  const media = await gfetch(
    `https://places.googleapis.com/v1/${ph.name}/media?maxWidthPx=1280&skipHttpRedirect=true`,
  );
  if (!media?.photoUri) return null;
  const a = ph.authorAttributions?.[0];
  return {
    googlePlaceId: place.id,
    imageUrl: media.photoUri,
    imageCredit: `${(a?.displayName ?? "Google").slice(0, 120)} via Google Maps`,
    imagePage: a?.uri ?? place.googleMapsUri ?? undefined,
  };
}
/** Finds the place on Google (name + town, within 300 m of our point) and its photo. */
async function googlePhoto(p) {
  if (!GKEY || googleState.startsWith("refused")) return null;
  try {
    let place = null;
    if (p.google_place_id) {
      place = await gfetch(`https://places.googleapis.com/v1/places/${p.google_place_id}`, {
        headers: { "X-Goog-FieldMask": "id,photos,googleMapsUri" },
      });
    } else {
      const found = await gfetch("https://places.googleapis.com/v1/places:searchText", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-FieldMask": "places.id,places.location,places.photos,places.googleMapsUri",
        },
        body: JSON.stringify({
          textQuery: `${p.name}, ${p.page_town}`,
          maxResultCount: 3,
          locationBias: {
            circle: { center: { latitude: p.lat, longitude: p.lng }, radius: 300 },
          },
        }),
      });
      place = (found?.places ?? []).find(
        (x) => x.location && km(p.lat, p.lng, x.location.latitude, x.location.longitude) <= 0.3,
      );
    }
    return place ? await googleMedia(place) : null;
  } catch {
    return null;
  }
}

/** Live pages without a photo get one; Google photos older than 25 days are fetched again. */
async function photosRefresh() {
  const { places: due } = await api({ action: "place_photos_due", max: 60 });
  if (!due.length || !GKEY) return { due: due.length, saved: 0 };
  const items = [];
  for (const p of due) {
    const g = await googlePhoto(p);
    if (googleState.startsWith("refused")) break;
    if (g) items.push({ id: p.id, ...g });
    else if (p.image_source === "google") items.push({ id: p.id, imageUrl: null });
  }
  const r = items.length ? await api({ action: "place_photos_save", items }) : { saved: 0 };
  return { due: due.length, saved: items.filter((x) => x.imageUrl).length, ...r };
}

const KIND = {
  hotel: "a hotel",
  restaurant: "a restaurant",
  attractie: "a sight or thing to do",
  notaris: "a notary office",
  advocaat: "a law firm",
};
const WHY = {
  hotel:
    "why it is a practical base for a viewing trip or for family visiting later (location, what it offers), only from the source",
  restaurant:
    "what it is like to eat here and why locals and new residents go there, only from the source",
  attractie: "what you do or see here and why it adds to living in the town, only from the source",
  notaris:
    "what the office does (from the source) and, in general terms, the notary's role when buying a home in Spain",
  advocaat:
    "what the firm does (from the source) and, in general terms, why buyers in Spain have an independent lawyer check the purchase",
};

const str = { type: "string" };
const PAGE = {
  type: "object",
  additionalProperties: false,
  required: ["title", "intro", "sections", "faq"],
  properties: {
    title: str,
    intro: str,
    sections: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["h", "p"],
        properties: { h: str, p: str },
      },
    },
    faq: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["q", "a"],
        properties: { q: str, a: str },
      },
    },
  },
};
const WRITE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["enough", "reason", "page"],
  properties: { enough: { type: "boolean" }, reason: str, page: PAGE },
};

const LANG = {
  nl: "Dutch as written in the Netherlands",
  en: "British English",
  fr: "French (France), addressing the reader as 'vous'",
  es: "Spanish (Spain), addressing the reader as 'tú'",
  de: "German, addressing the reader as 'Sie'",
  pl: "Polish, polite and neutral",
};

async function write(p, src, facts) {
  const prompt = `You write a guide page on gold-estates.com about ${KIND[p.rubric]} in ${p.page_town} (${p.page_region ?? ""}), Spain/Dubai. Gold Estates is a real estate company that helps Belgian and Dutch buyers buy a home here; its town guides help them get to know the place they buy in. The page sits under "${p.page_town}" and links to our homes there.

PLACE: ${p.name}
Address (OpenStreetMap): ${[p.page_address, p.page_postcode, p.page_town].filter(Boolean).join(", ") || "unknown"}
Website: ${p.url}

CHECKED FACTS (you may use these numbers):
${JSON.stringify(facts, null, 2)}

WHAT THE PLACE SAYS ON ITS OWN WEBSITE (the only other source you may use):
"""
${src.slice(0, 14000)}
"""

First decide "enough": true only if the website says enough concrete things about THIS place (what it offers, its character, location, services) for a genuinely useful page of at least 350 words without padding. If not (a parked domain, a booking engine without text, a different business, a chain's general page), "enough": false with the reason in "reason" and empty page fields.

If enough, write in Belgian Dutch (Flemish, reading well in the Netherlands too), addressing the reader with "je", as an independent local guide:
- title: "${p.name} in ${p.page_town}" plus a short, specific hook from the source (max 70 characters in all).
- intro: 2–3 sentences (max 320 characters): what this place is and for whom.
- sections: 3–4 sections, each a heading "h" and 1–2 paragraphs "p" (separate paragraphs with a blank line), 400–650 words in all: what it offers (concrete, from the source), the location (where in the town; the beach and airport distances from the facts as "ongeveer X km in vogelvlucht"), and ${WHY[p.rubric]}.
- faq: 4–5 questions people really ask about this place (e.g. parking, pets, languages spoken, booking, opening hours) — ONLY questions the source answers; answer in 1–3 sentences from the source. Never invent opening hours, prices, ratings or awards.

STRICT RULES:
- Use only the source and the checked facts. No numbers unless they appear in the source or the facts. No prices unless literally in the source. No star ratings, reviews or awards unless literally in the source.
- Neutral: never "partner", "samenwerking", "wij raden aan", "aanrader", "beste"; never suggest Gold Estates works with or vouches for this place. Describe, do not sell.
- No contact details in the text (the page shows address, phone and website separately). No e-mail addresses.
- Do not mention Gold Estates in the text except, at most once, that you can combine a visit with viewing homes in ${p.page_town}.${HOUSE_STYLE}`;
  const msg = await anthropic.messages
    .stream({
      model: WRITER,
      max_tokens: 16000,
      thinking: { type: "adaptive" },
      output_config: { effort: "high", format: { type: "json_schema", schema: WRITE_SCHEMA } },
      messages: [{ role: "user", content: prompt }],
    })
    .finalMessage();
  if (msg.stop_reason === "refusal" || msg.stop_reason === "max_tokens")
    throw new Error(`writer stopped: ${msg.stop_reason}`);
  return JSON.parse(text(msg));
}

async function translate(p, page, lang) {
  const prompt = `Translate this guide page about ${p.name} (${p.page_town}) from Belgian Dutch into ${LANG[lang]}. Keep the structure (same number of sections and questions), the meaning and every fact and number exactly; add nothing. Natural and idiomatic; it must not read as a translation. Keep names of places, streets and businesses as they are. The questions are phrased the way people in that language search for them.

${JSON.stringify(page, null, 2)}`;
  const msg = await translator
    .stream({
      model: TRANSLATOR,
      max_tokens: 8000,
      output_config: { effort: "low", format: { type: "json_schema", schema: PAGE } },
      messages: [{ role: "user", content: prompt }],
    })
    .finalMessage();
  if (msg.stop_reason === "refusal" || msg.stop_reason === "max_tokens")
    throw new Error(`translation ${lang} stopped: ${msg.stop_reason}`);
  return JSON.parse(text(msg));
}

const BANNED = /\b(partner|samenwerk|wij raden|we raden|aanrader|aanbevolen|recommend)/i;
const words = (pg) =>
  [pg.intro, ...pg.sections.flatMap((s) => [s.h, s.p]), ...pg.faq.flatMap((f) => [f.q, f.a])]
    .join(" ")
    .split(/\s+/).length;
/** Every number of 2+ digits (or with a decimal) in the text must be in the source or facts. */
function invented(pg, src, facts) {
  const known = `${src} ${JSON.stringify(facts)}`.replace(/\s+/g, " ");
  const all = [pg.title, pg.intro, ...pg.sections.map((s) => s.p), ...pg.faq.map((f) => f.a)].join(
    " ",
  );
  return [...new Set(all.match(/\d+(?:[.,]\d+)?/g) ?? [])].filter((n) => {
    if (/^\d$/.test(n)) return false;
    const plainN = n.replace(",", ".");
    return !known.includes(n) && !known.includes(plainN) && !known.includes(n.replace(".", ","));
  });
}
function check(p, pg, src, facts) {
  if (!pg?.title || !pg.intro) return "geen titel of intro";
  if (pg.sections.length < 3) return `te weinig secties (${pg.sections.length})`;
  if (pg.faq.length < 3) return `te weinig vragen (${pg.faq.length})`;
  const n = words(pg);
  if (n < 350) return `te kort (${n} woorden)`;
  const first = p.name.split(/\s+/).find((w) => w.length >= 4) ?? p.name;
  if (!`${pg.title} ${pg.intro}`.toLowerCase().includes(first.toLowerCase()))
    return "naam niet in titel of intro";
  const bad = JSON.stringify(pg).match(BANNED);
  if (bad) return `verboden woord: ${bad[0]}`;
  const nums = invented(pg, src, facts);
  if (nums.length) return `getallen niet in de bron: ${nums.slice(0, 5).join(", ")}`;
  return null;
}
const sameShape = (a, b) =>
  b?.title && b.intro && b.sections?.length === a.sections.length && b.faq?.length === a.faq.length;

const t0 = Date.now();
if (process.env.PHOTOS_ONLY === "true") {
  const r = await photosRefresh();
  console.log(`Photos: ${r.due} due, ${r.saved} from Google. Google Places: ${googleState}`);
  if (googleState.startsWith("refused")) process.exit(1);
  process.exit(0);
}
const { places, waiting } = await api({ action: "place_candidates", count: COUNT });
console.log(`${places.length} place(s) tonight; ${waiting} waiting in all.`);
const results = [];
const summary = [];
let errors = 0;
for (const p of places) {
  const label = `${p.name} (${p.rubric}, ${p.page_town})`;
  try {
    console.log(`\n${label}`);
    lastError = "";
    const src = await source(p);
    if (!src || src.length < 600) {
      // Not a verdict on the place: try again in two weeks.
      const note = src
        ? `te weinig tekst op de eigen website (${src.length} tekens)`
        : `website niet bereikbaar: ${p.url} (${lastError || "onbekend"})`;
      console.log(`  later: ${note}`);
      results.push({ id: p.id, status: "later", note });
      summary.push(`- ${label}: later opnieuw (${note.slice(0, 100)})`);
      continue;
    }
    const facts = {
      airport: airport(p),
      beachKm: await beach(p),
      sources: [p.url, "OpenStreetMap"],
    };
    const w = await write(p, src, facts);
    const why = w.enough
      ? check(p, w.page, `${src} ${p.page_address ?? ""} ${p.page_postcode ?? ""}`, facts)
      : `bron onvoldoende: ${w.reason}`;
    if (why) {
      console.log(`  refused: ${why}`);
      results.push({ id: p.id, status: "afgekeurd", note: why.slice(0, 480) });
      summary.push(`- ${label}: afgekeurd (${why.slice(0, 100)})`);
      continue;
    }
    const page = { "nl-be": w.page, facts };
    const tr = await Promise.all(
      Object.keys(LANG).map((lang) =>
        translate(p, w.page, lang)
          .then((t) => [lang, t])
          .catch((e) => {
            console.error(`  ${lang}: ${e.message}`);
            return [lang, null];
          }),
      ),
    );
    for (const [lang, t] of tr)
      if (sameShape(w.page, t) && !BANNED.test(JSON.stringify(t))) page[lang] = t;
    // Photo: a free Wikimedia Commons photo first, else the place's photo on Google Maps.
    const img = p.image_url
      ? null
      : ((await photo(p).then((x) => (x ? { ...x, imageSource: "wikimedia" } : null))) ??
        (await googlePhoto(p).then((x) => (x ? { ...x, imageSource: "google" } : null))));
    results.push({ id: p.id, status: "live", page, ...(img ?? {}) });
    console.log(
      `  live: ${w.page.title} (${Object.keys(page).length - 1} languages${img ? ", photo" : p.image_url ? ", own photo" : ", no photo"})`,
    );
    summary.push(
      `- ${label}: live, ${Object.keys(page).length - 1} talen${img || p.image_url ? ", met foto" : ""}`,
    );
  } catch (e) {
    errors++;
    console.error(`  ${label}: error ${e.message}`);
    summary.push(`- ${label}: fout (${e.message.slice(0, 100)})`);
  }
}
if (results.length) {
  const saved = await api({ action: "place_save", items: results });
  console.log(`\nSaved: ${saved.live} live, ${saved.refused} refused.`);
}
const ph = await photosRefresh().catch((e) => ({ error: e.message }));
console.log(`Photos: ${JSON.stringify(ph)}. Google Places: ${googleState}`);
console.log(`Done in ${Math.round((Date.now() - t0) / 60000)} min.`);
await saveUsage();
if (process.env.GITHUB_STEP_SUMMARY)
  appendFileSync(
    process.env.GITHUB_STEP_SUMMARY,
    `## Bedrijfspagina's\n\n${summary.join("\n") || "- niets"}\n`,
  );
// Logger: a night where every place failed is an error (alerts.yml → mail + WhatsApp).
if (errors && errors === places.length) process.exit(1);
