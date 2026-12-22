#!/usr/bin/env node
/**
 * Town and community pages (db/pms/089, PMS → Gemeenten): every night a few towns get their
 * editorial blocks: location and atmosphere, getting there, advantages, good to know, suited /
 * not suited for, and 4–5 questions with answers. Sonnet writes in Flemish Dutch (nl-be), Sonnet
 * translates into nl, en, fr, es, de and pl. Towns with the most homes for sale first; towns
 * that already have a concept or an approved text are skipped. Everything is saved as a
 * CONCEPT: the site shows it only after approval in the PMS.
 *
 * Facts: the writer only gets what can be checked (the town, its region, its centre point, the
 * straight-line distance to the nearest airports, the towns nearby, our current introduction)
 * and is told to add no other figures. Live prices are not in the text: the page shows them in
 * the market block, always up to date.
 *
 * GitHub Action "Town texts". Runs only at night (22:00–06:59 Brussels), except a manual run
 * for at most 3 named towns (a test).
 * Env: SITE_URL, IMPORT_TOKEN, ANTHROPIC_API_KEY (opt. ANTHROPIC_WORKSPACE_ID),
 *      COUNT (towns per night, default 8), TOWNS ("costa-blanca-north/finestrat,dubai/business-bay").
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
const COUNT = Math.max(1, Math.min(20, Number(process.env.COUNT || 8)));
const TOWNS = (process.env.TOWNS ?? "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

// Heavy jobs only at night (AGENTS.md): 22:00–06:59 in Brussels, except a small manual test.
const hour = Number(
  new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Europe/Brussels" })
    .formatToParts(new Date())
    .find((p) => p.type === "hour")?.value ?? 0,
);
const night = hour >= 22 || hour < 7;
if (!night && !(TOWNS.length && TOWNS.length <= 3)) {
  console.log(`It is ${hour}h in Brussels: this job only runs between 22:00 and 06:59.`);
  process.exit(0);
}

const anthropic = trackUsage(
  new Anthropic({
    maxRetries: 6,
    ...(process.env.ANTHROPIC_WORKSPACE_ID
      ? { defaultHeaders: { "anthropic-workspace-id": process.env.ANTHROPIC_WORKSPACE_ID } }
      : {}),
  }),
  "area-texts",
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
function airports(t) {
  if (t.lat == null || t.lng == null) return [];
  return AIRPORTS.map(([code, name, lat, lng]) => ({
    code,
    name,
    km: Math.round(km(t.lat, t.lng, lat, lng)),
  }))
    .filter((a) => a.km <= 250)
    .sort((a, b) => a.km - b.km)
    .slice(0, 3);
}

const str = { type: "string" };
const strs = { type: "array", items: str };
const BLOCK_PROPS = {
  intro: strs,
  meta_description: str,
  location: strs,
  access: strs,
  advantages: strs,
  watchouts: strs,
  suited: strs,
  not_suited: strs,
  faq: {
    type: "array",
    items: {
      type: "object",
      additionalProperties: false,
      required: ["q", "a"],
      properties: { q: str, a: str },
    },
  },
};
const WRITE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [...Object.keys(BLOCK_PROPS), "check"],
  properties: { ...BLOCK_PROPS, check: strs },
};
const TRANSLATE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: Object.keys(BLOCK_PROPS),
  properties: BLOCK_PROPS,
};

const LANG = {
  nl: "Dutch as written in the Netherlands (adapt Flemish words: 'raadgever' → 'adviseur', 'gsm' → 'mobiel', 'appartementsgebouw' stays; keep 'je')",
  en: "British English",
  fr: "French (France), addressing the reader as 'vous'",
  es: "Spanish (Spain), addressing the reader as 'tú'",
  de: "German, addressing the reader as 'Sie'",
  pl: "Polish, addressing the reader in the polite plural form 'Państwo' where needed, otherwise neutral",
};

function facts(t) {
  return {
    town: t.name,
    region: t.regionName,
    country: t.country === "ae" ? "United Arab Emirates (Dubai)" : "Spain",
    kind: t.country === "ae" ? "a community (district) of Dubai" : "a town on the Spanish coast",
    homes_for_sale_now: t.homes,
    centre: t.lat != null ? { lat: Number(t.lat.toFixed(4)), lng: Number(t.lng.toFixed(4)) } : null,
    nearest_airports_straight_line_km: airports(t),
    nearby_places_with_homes: t.nearby,
    kinds_of_homes_for_sale: (t.market?.types ?? []).map((x) => `${x.type}: ${x.homes}`),
    our_current_introduction: t.currentIntro,
  };
}

async function write(t, f) {
  const prompt = `You write the editorial blocks of a town page on gold-estates.com, the website of Gold Estates (Belgian-run real estate company, offices in La Vila Joiosa, Spain, and Dubai; it helps buyers from Belgium and the Netherlands buy a home in Spain and Dubai, in their own language). The page already shows: a heading "Nieuwbouw en woningen te koop in ${t.name}", live market figures (number of homes, median prices per kind of home, share with sea view and pool, new build vs resale), the homes for sale, nearby towns and a contact form. Your blocks make it the most useful page on the internet for someone thinking about buying in ${t.name}.

TOWN: ${t.name} — ${f.kind}, ${f.region}, ${f.country}.

FACTS YOU MAY USE (checked):
${JSON.stringify(f, null, 2)}

Write in Belgian Dutch (Flemish, but reading well in the Netherlands too), addressing the reader with "je". JSON fields:
- intro: exactly 2 paragraphs (50–80 words each). Paragraph 1: the hook — what makes ${t.name} attractive and for whom. Paragraph 2: what kind of homes you find here (from the facts, without numbers; Gold Estates offers new build only, so speak only of new-build homes and projects) and a soft invitation to browse the homes below or ask an advisor.
- meta_description: max 150 characters, with "${t.name}" and "nieuwbouw" or "woning kopen", inviting a click.
- location: 2–3 paragraphs (60–100 words each) on location and atmosphere: where it lies (coast, hills, city), what daily life feels like, beaches/marina/old centre/golf/nature where you are certain, the character in the seasons.
- access: 1–2 paragraphs on getting there: the nearest airports with the distance from the facts written as "ongeveer X km in vogelvlucht" (never driving times or flight times), the nearby cities and the main road or metro line ONLY if you are certain (e.g. AP-7/A-7, E 11 / Sheikh Zayed Road, Dubai Metro Red Line).
- advantages: 4–5 short points (one sentence each, max 25 words) why buyers choose ${t.name}.
- watchouts: 2–4 points "good to know": honest, calm information that helps a buyer (busier in summer, hilly terrain so a car is handy, many off-plan projects so check the delivery date and the developer's escrow account, tourist rental needs a licence, …). Practical and positive in tone: never alarming, never a decline as headline.
- suited: 3–4 buyer profiles it is ideal for (e.g. "Gezinnen die het hele jaar willen wonen, met internationale scholen in de buurt" — only if true).
- not_suited: 1–3 profiles it suits less, said kindly, each with what to look for instead (e.g. "Wie volledige rust zoekt: kijk dan naar …" naming a nearby place from the facts).
- faq: 5 questions people really ask about buying in ${t.name} (living, renting out, getting there, which kind of home, how to start), each with a 2–4 sentence answer. The last one: how Gold Estates helps (a free, no-obligation conversation with an advisor who knows the area; viewing trip). Never commission, discounts or promotions.
- check: for the editor, in Dutch: every concrete statement a human should verify before approving (a beach name, a road, a school, a distance), one per line. Empty if there is nothing.

STRICT RULES ON FACTS:
- No figures except the airport distances above and stable, well-known facts (like the name of a province). No prices, price per m², percentages, yields, populations, sunshine hours, temperatures, dates or numbers of homes: the market block shows the live figures.
- Only things you are certain of and that a reader can check on official sites (town council, tourist office, airport, RTA/DLD for Dubai). If in doubt, leave it out or keep it general.
- Never promise returns, price growth, a visa or tax advantages. No other real estate agencies or property portals by name. Use the official place name as given.
- Not a word about the number of homes we have or how "big" our offer is.${HOUSE_STYLE}`;
  const msg = await anthropic.messages
    .stream({
      model: WRITER,
      max_tokens: 20000,
      thinking: { type: "adaptive" },
      output_config: { effort: "high", format: { type: "json_schema", schema: WRITE_SCHEMA } },
      messages: [{ role: "user", content: prompt }],
    })
    .finalMessage();
  if (msg.stop_reason === "refusal" || msg.stop_reason === "max_tokens")
    throw new Error(`writer stopped: ${msg.stop_reason}`);
  return JSON.parse(text(msg));
}

async function translate(t, nlbe, lang) {
  const { check: _c, ...blocks } = nlbe;
  const prompt = `Translate this editorial content of a real estate town page (${t.name}, ${t.regionName}) from Belgian Dutch into ${LANG[lang]}. Keep the structure, the meaning and every fact exactly; do not add or drop facts or numbers. Natural, idiomatic, commercial-professional tone for a reader of that language; it must not read as a translation. Gold Estates helps buyers from Belgium and the Netherlands: never name other countries, regions or language areas (such as "German-speaking") as its customers or as the readers the text is for. Keep place names, road names and airport names in their official form. meta_description: max 150 characters, with the town name and the local words for "new build" / "buy a home". The questions (faq.q) are phrased the way people in that language search for them.

${JSON.stringify(blocks, null, 2)}`;
  const msg = await translator
    .stream({
      model: TRANSLATOR,
      max_tokens: 12000,
      output_config: { effort: "low", format: { type: "json_schema", schema: TRANSLATE_SCHEMA } },
      messages: [{ role: "user", content: prompt }],
    })
    .finalMessage();
  if (msg.stop_reason === "refusal" || msg.stop_reason === "max_tokens")
    throw new Error(`translation ${lang} stopped: ${msg.stop_reason}`);
  return JSON.parse(text(msg));
}

const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1).replace(/\s+\S*$/, "")}…` : s);
function tidy(b) {
  return {
    intro: b.intro.filter(Boolean).slice(0, 3),
    meta_description: clip(String(b.meta_description ?? ""), 160),
    location: b.location.filter(Boolean).slice(0, 4),
    access: b.access.filter(Boolean).slice(0, 3),
    advantages: b.advantages.filter(Boolean).slice(0, 6),
    watchouts: b.watchouts.filter(Boolean).slice(0, 5),
    suited: b.suited.filter(Boolean).slice(0, 5),
    not_suited: b.not_suited.filter(Boolean).slice(0, 4),
    faq: b.faq.filter((f) => f.q && f.a).slice(0, 6),
    ...(b.check ? { check: b.check.filter(Boolean).slice(0, 12) } : {}),
  };
}

const t0 = Date.now();
const todo = await api({
  action: "area_todo",
  limit: TOWNS.length ? TOWNS.length : COUNT,
  ...(TOWNS.length ? { towns: TOWNS } : {}),
});
console.log(`${todo.length} town(s) to write${TOWNS.length ? " (chosen by hand)" : ""}.`);
const summary = [];
async function one(t) {
  try {
    console.log(`\n${t.region}/${t.slug} (${t.name}, ${t.homes} homes)`);
    const f = facts(t);
    const nlbe = tidy(await write(t, f));
    console.log(`  ${t.name}: written: ${nlbe.intro[0]?.slice(0, 80)}…`);
    const row = (locale, blocks, author, model) => ({
      region: t.region,
      town_slug: t.slug,
      town_name: t.name,
      locale,
      blocks,
      author,
      model,
    });
    // The six translations at the same time (shorter run, fewer GitHub minutes).
    const translated = await Promise.all(
      Object.keys(LANG).map((lang) =>
        translate(t, nlbe, lang)
          .then((b) => row(lang, tidy(b), "Claude Sonnet (vertaling)", TRANSLATOR))
          .catch((err) => {
            console.error(`  ${t.name} ${lang}: ${err.message}`);
            return null;
          }),
      ),
    );
    const rows = [row("nl-be", nlbe, "Claude Sonnet", WRITER), ...translated.filter(Boolean)];
    const { ids } = await api({ action: "area_text_save", rows, facts: f });
    console.log(`  ${t.name}: saved as concept (${ids.length} languages)`);
    summary.push(`- ${t.name} (${t.regionName}): ${ids.length} talen`);
  } catch (err) {
    console.error(`  ${t.name}: skipped (${err.message})`);
    summary.push(`- ${t.name}: overgeslagen (${err.message.slice(0, 120)})`);
  }
}
// Two towns at a time.
for (let i = 0; i < todo.length; i += 2) await Promise.all(todo.slice(i, i + 2).map(one));
console.log(`\nDone in ${Math.round((Date.now() - t0) / 60000)} min.`);
await saveUsage();
if (process.env.GITHUB_STEP_SUMMARY)
  appendFileSync(
    process.env.GITHUB_STEP_SUMMARY,
    `## Gemeenteteksten\n\nTe keuren in PMS → Gemeenten:\n\n${summary.join("\n") || "- niets"}\n`,
  );
