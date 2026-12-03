#!/usr/bin/env node
/**
 * Monthly market report ("Marktbarometer") per market, as a guide with a PDF and a landing page:
 *   1. Claude researches the latest market figures on official and data sources (web search and
 *      web fetch): transactions, districts or towns, prices, rents and yields as measured, the
 *      biggest sales, buyers by nationality, …
 *   2. Claude writes a positive, advisory magazine from the notes (foreword, the market, what
 *      we expect, where your money works hardest, two options side by side, a column, eight
 *      gold tips, Golden Visa or buying costs, agenda, outlook 2027), key figures for the ads,
 *      and questions and answers (JSON schema; only figures from the notes).
 *   3. This script builds the Dutch guide (online version of the magazine) and
 *      saves the landing-page data (report_save); guides.mjs translates it into six languages and
 *      stores it as a concept ("review"). A person approves it in PMS → Blog; the PDF follows.
 * Same key every month (the page and its address stay; the edition changes).
 * Env: SITE_URL, IMPORT_TOKEN, ANTHROPIC_API_KEY (opt. ANTHROPIC_WORKSPACE_ID), DRY_RUN=1 (only
 * write the Dutch file).
 *   node write-report.mjs ae es
 */
import { execFileSync } from "node:child_process";
import { appendFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { HOUSE_STYLE } from "./house-style.mjs";
import Anthropic from "@anthropic-ai/sdk";
import { trackUsage } from "./usage.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const SITE_URL = (process.env.SITE_URL ?? "").replace(/\/$/, "");
const TOKEN = process.env.IMPORT_TOKEN ?? "";
if (!SITE_URL || TOKEN.length < 24) throw new Error("SITE_URL and IMPORT_TOKEN are required.");
const MODEL = "claude-opus-5-5";
const DRY = process.env.DRY_RUN === "1";

const anthropic = trackUsage(
  new Anthropic({
    maxRetries: 6,
    ...(process.env.ANTHROPIC_WORKSPACE_ID
      ? { defaultHeaders: { "anthropic-workspace-id": process.env.ANTHROPIC_WORKSPACE_ID } }
      : {}),
  }),
  "market-report",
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

const text = (msg) =>
  msg.content
    .filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("");
function check(msg) {
  if (msg.stop_reason === "refusal") throw new Error("refusal");
  if (msg.stop_reason === "max_tokens") throw new Error("max_tokens");
  return msg;
}
const esc = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const MONTHS = [
  "januari",
  "februari",
  "maart",
  "april",
  "mei",
  "juni",
  "juli",
  "augustus",
  "september",
  "oktober",
  "november",
  "december",
];
const now = new Date();
// From the 20th on, the report is the edition of next month (it is published around the 1st).
const ed = new Date(
  Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + (now.getUTCDate() >= 20 ? 1 : 0), 1),
);
const EDITION = `${MONTHS[ed.getUTCMonth()]} ${ed.getUTCFullYear()}`;

// The specialist per market: as on the team page of the site (src/data/gold-estates.ts).
const MARKET = {
  ae: {
    key: "marktbarometer-dubai",
    slug: "marktbarometer-dubai",
    place: "Dubai",
    name: "Dubai (United Arab Emirates)",
    topic: "dubai",
    coverQuery: "Dubai skyline Burj Khalifa dusk",
    specialist: {
      team: "vanessa",
      name: "Vanessa Aerens",
      role: "Specialist internationaal vastgoed · Dubai",
      text: "Vanessa begeleidt Belgische en Nederlandse kopers in Dubai, van de eerste vraag tot de overdracht bij het Dubai Land Department. Als erkend vastgoedmakelaar kent ze de regels in België, Spanje en Dubai.",
    },
    licence: "E S T E Properties L.L.C, Dubai · handelsvergunning 1030116 · RERA ORN 29201",
    sources:
      "Dubai Land Department (dubailand.gov.ae, including its open data and monthly/annual reports), Dubai Statistics Center, RERA, the Department of Economy and Tourism, and established data and research firms (Property Monitor, ValuStrat, CBRE, Knight Frank, Cavendish Maxwell, JLL)",
    special: "Golden Visa via vastgoed",
    authors: {
      // Vanessa leads Dubai: she opens the magazine (her photo first).
      foreword: { name: "Vanessa Aerens", role: "Specialist internationaal vastgoed · Dubai" },
      column: { name: "Pieter Moyson", role: "Sales Manager" },
      tips: { name: "Joost Busschaert", role: "Bedrijfsadviseur Dubai" },
      outlook: { name: "Bruno Van Den Driessche", role: "Medeoprichter · International Sales" },
    },
    wanted: [
      "sales value and number of property sales in Dubai this year to date and in the latest month, and how this ranks in Dubai's history (record years)",
      "population of Dubai now and its growth this year (Dubai Statistics Center)",
      "average gross rental yield in Dubai and the districts with the highest measured gross yields (e.g. JVC, Dubai Sports City, DLRC, International City, Arjan, Dubai South), with entry prices (studio from AED …, price per sq ft) and the euro equivalent at today's rate",
      "the most traded districts this year by sales value",
      "Palm Jumeirah and Dubai Islands (and other waterfront areas): price per sq ft, sales, new supply",
      "prime/luxury sales above AED 10 million or US$ 10 million (number, record sales)",
      "new infrastructure: Etihad Rail, Metro Blue Line, Al Maktoum airport expansion (dates)",
      "visitor numbers (tourism) and demand for rentals",
      "off-plan share and payment plans; completions expected this year and next year",
      "interest rate of the UAE Central Bank and mortgage conditions for non-residents",
      "Golden Visa through property: threshold, duration, off-plan and mortgage rules, family, number issued",
      "Dubai Land Department transfer fee and other buying costs",
      "events in Dubai in the coming 3 months (property fairs like Cityscape, GITEX, national day, festivals)",
      "forecasts for 2027 by research firms (CBRE, Knight Frank, S&P, Cushman & Wakefield)",
    ],
  },
  es: {
    key: "marktbarometer-spanje",
    slug: "marktbarometer-spanje",
    place: "Spanje",
    name: "the Spanish sun coasts from north to south: Costa Blanca (Dénia, Jávea, Calpe, Altea, Benidorm, La Vila Joiosa, Alicante, Torrevieja, Orihuela Costa), Costa Cálida (Murcia), Costa de Almería, Costa del Sol (Málaga, Fuengirola, Marbella, Estepona) and Tenerife",
    subtitle: "van Dénia tot Estepona en Tenerife",
    topic: "invest",
    coverQuery: "Costa Blanca coast Mediterranean town aerial",
    specialist: {
      team: "nicolas",
      name: "Nicolas Devriendt",
      role: "Sales manager Spanje",
      text: "Nicolas begeleidt Belgische en Nederlandse kopers aan de Spaanse kust, van Dénia tot Estepona en op Tenerife: van de eerste bezichtiging tot de notaris. Hij kent de regio's, de bouwpromotoren en de valkuilen.",
    },
    licence: "Gold Estates · API RAICV 3400 (Comunitat Valenciana) · BIV 509647 (België)",
    sources:
      "the Spanish notaries (notariado.org, Portal Estadístico del Notariado), the land registrars (registradores.org, Estadística Registral Inmobiliaria), INE (ine.es), the Ministry of Housing (mivau.gob.es: valor tasado, transacciones), Banco de España, the regional governments (gva.es, juntadeandalucia.es) and established research firms (Tinsa, CBRE, Knight Frank)",
    special: "Kopen in Spanje: de kosten, het NIE en de verhuur",
    authors: {
      // Nicolas leads Spain: he opens the magazine (his photo first).
      foreword: { name: "Nicolas Devriendt", role: "Sales Manager Spanje" },
      column: { name: "Sylvia Vandenberghe", role: "Sales Advisor" },
      tips: { name: "Vanessa Aerens", role: "Zaakvoerder" },
      outlook: { name: "Nicolas Devriendt", role: "Sales Manager Spanje" },
    },
    wanted: [
      "home sales in Spain and to foreigners this year (notaries, registrars, INE), and how strong this is historically",
      "foreign buyers by nationality, with the EXACT share and number of Dutch AND of Belgian buyers (notaries: share of non-resident/foreign buyers; registrars: share of foreign buyers), per province where available (Alicante, Málaga, Murcia, Almería, Santa Cruz de Tenerife), and the trend; say exactly what each percentage is a share of",
      "price per m² and price growth in the coastal towns from north to south: Dénia, Jávea, Calpe, Altea, Benidorm, La Vila Joiosa, Alicante, Torrevieja, Orihuela Costa, Mar Menor, Mazarrón, Mojácar, Almería, Málaga, Fuengirola, Marbella, Estepona, and Adeje/Arona on Tenerife",
      "the most affordable coastal towns with good rental demand: entry prices (a flat by the sea from €…), rents and measured gross rental yields per town",
      "Costa Blanca versus Costa del Sol: price levels, buyers, lifestyle, airports",
      "new-build supply and housing starts on the coasts",
      "sunshine, airports and flight connections (Alicante, Málaga, Murcia, Almería, Tenerife South), tourism numbers",
      "interest rates (Euribor) and mortgages for non-residents in Spain",
      "buying costs: IVA on new builds, ITP per region (Valencia, Andalucía, Murcia, Canarias), AJD, notary and registry; the NIE",
      "holiday rental licences in the Comunitat Valenciana, Andalucía and the Canary Islands (latest rules)",
      "Tenerife: prices and demand in Costa Adeje and the south (Callao Salvaje)",
      "events on the Spanish coasts in the coming 3 months (fairs, festivals, holidays)",
      "forecasts for 2027 for Spanish housing prices and sales by research firms or the Bank of Spain",
    ],
  },
};

const HOUSE_RULES = `You write for gold-estates.com. Gold Estates is a Belgian-run real estate company with offices in La Vila Joiosa (Spain) and Dubai (licensed with RERA). It sells homes in Spain and Dubai, mostly to buyers from Belgium and the Netherlands.
Rules:
- Neutral Dutch that reads well in Flanders and the Netherlands; "je". Clear, concrete, short sentences.
- Every figure must come from the research notes, with its source and period. No figure from memory.
- Yields and price changes are measured market figures of the past, never a promise or a forecast of what a buyer will earn.
- Tone: confident and positive about the opportunities for buyers, but every figure true and with its source. Declines stay inside the text where they belong (a buyer needs them), explained calmly; they are never the headline or a key figure.
- No "tax-free" marketing tone; never promise a visa.
- Never mention commission rates of Gold Estates, promotions, other agencies or property portals (Bayut, Property Finder, Idealista, Fotocasa …); data and research firms may be named as a source.${HOUSE_STYLE}`;

// ── step 1: research ──────────────────────────────────────────────────────────────────────

async function research(m) {
  const messages = [
    {
      role: "user",
      content: `We publish a monthly market report on ${m.name} for Belgian and Dutch buyers: the edition of ${EDITION}. Today is ${now.toISOString().slice(0, 10)}.
Find the LATEST published figures for:
${m.wanted.map((w) => `- ${w}`).join("\n")}

Prefer these sources: ${m.sources}.
Write research notes in English. For every figure: the exact number, unit, the period it covers (month/quarter/year), the source title and full URL. Group them per point above. Give tables of districts/towns with their numbers where the source has them (up to 10 rows). Say plainly what you could NOT find or verify; never estimate.`,
    },
  ];
  const tools = [
    { type: "web_search_20260209", name: "web_search", max_uses: 20 },
    { type: "web_fetch_20260209", name: "web_fetch", max_uses: 20 },
  ];
  let msg;
  const parts = [];
  for (let i = 0; i < 8; i++) {
    msg = await anthropic.messages
      .stream({
        model: MODEL,
        max_tokens: 32000,
        thinking: { type: "adaptive" },
        output_config: { effort: "high" },
        system: "You are a careful market researcher. Only report what the sources say.",
        tools,
        messages,
      })
      .finalMessage();
    parts.push(...msg.content);
    if (msg.stop_reason !== "pause_turn") break;
    if (messages.at(-1).role === "assistant") messages.pop();
    messages.push({ role: "assistant", content: [...parts] });
  }
  check(msg);
  if (msg.stop_reason === "pause_turn") throw new Error("research did not finish");
  return text({ content: parts }).trim();
}

// ── step 2: the magazine ─────────────────────────────────────────────────────────────────

const str = { type: "string" };
const arr = (items, d) => ({ type: "array", items, ...(d ? { description: d } : {}) });
const obj = (properties) => ({
  type: "object",
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});
const title = { title_a: str, title_b: str };
const stat = obj({ value: str, label: str, source: str });
const card = obj({ title: str, text: str });
// In three parts: one schema for the whole magazine is too large for structured output.
const PART1 = {
  title: str,
  excerpt: str,
  seo_title: str,
  seo_description: str,
  headline: str,
  key_stats: arr(stat, "Exactly 3"),
  foreword: obj({ ...title, paragraphs: arr(str, "3-4 short paragraphs") }),
  market: obj({
    ...title,
    lead: str,
    stats: arr(stat, "Exactly 4"),
    paragraphs: arr(obj({ bold: str, text: str }), "4"),
    bars: obj({
      title: str,
      rows: arr(obj({ label: str, value: { type: "number" }, display: str }), "3-5"),
      note: str,
      source: str,
    }),
    top: obj({ title: str, items: arr(obj({ name: str, text: str }), "3-4") }),
    source: str,
  }),
  expect: obj({
    ...title,
    lead: str,
    factors: arr(card, "Exactly 4"),
    points: arr(obj({ bold: str, text: str }), "5"),
    quote: str,
  }),
};
const PART2 = {
  picks: obj({
    ...title,
    lead: str,
    areas: arr(
      obj({
        tag: str,
        name: str,
        text: str,
        facts: arr(obj({ label: str, value: str }), "3"),
        tip: str,
      }),
      "Exactly 3",
    ),
    source: str,
  }),
  compare: obj({
    ...title,
    lead: str,
    a: obj({ tag: str, name: str, price: str, price_label: str, text: str, points: arr(str, "4") }),
    b: obj({ tag: str, name: str, price: str, price_label: str, text: str, points: arr(str, "4") }),
    choose_a: str,
    choose_b: str,
    quote: str,
    source: str,
  }),
  column: obj({ ...title, quote: str, paragraphs: arr(str, "4") }),
  tips: obj({ ...title, intro: str, items: arr(card, "Exactly 8"), bonus: str }),
};
const PART3 = {
  special: obj({
    ...title,
    lead: str,
    stats: arr(obj({ value: str, label: str }), "3"),
    cards: arr(card, "4"),
    points: arr(obj({ bold: str, text: str }), "3"),
    source: str,
  }),
  agenda: obj({
    ...title,
    lead: str,
    items: arr(obj({ date: str, title: str, text: str }), "6-8"),
  }),
  outlook: obj({ ...title, quote: str, paragraphs: arr(str, "4") }),
  faq: arr(obj({ q: str, a: str }), "6-8"),
  sources: arr(obj({ title: str, url: str })),
};
// Small parts: the structured-output grammar must stay small.
const pick = (o, keys) => obj(Object.fromEntries(keys.map((k) => [k, o[k]])));
const ALL = { ...PART1, ...PART2, ...PART3 };
const PARTS = [
  ["title", "excerpt", "seo_title", "seo_description", "headline", "key_stats", "foreword"],
  ["market"],
  ["expect", "picks"],
  ["compare", "column"],
  ["tips", "special"],
  ["agenda", "outlook"],
  ["faq", "sources"],
].map((keys) => [keys.join(", "), pick(ALL, keys)]);

function problems(r) {
  const bad = [];
  if (r.key_stats.length !== 3) bad.push("3 key_stats wanted");
  if (r.market.stats.length !== 4) bad.push("4 market stats wanted");
  if (r.expect.factors.length !== 4) bad.push("4 factors wanted");
  if (r.picks.areas.length !== 3) bad.push("3 areas wanted");
  if (r.tips.items.length !== 8) bad.push("8 tips wanted");
  if (r.faq.length < 6 || r.faq.length > 8) bad.push("6-8 FAQ wanted");
  if (r.seo_title.length > 60) bad.push("seo_title over 60 characters");
  if (r.seo_description.length > 155) bad.push("seo_description over 155 characters");
  if (r.headline.length > 60) bad.push("headline over 60 characters");
  // The site's limits for the landing data (src/lib/pms/import.server.ts, report_save).
  for (const k of r.key_stats ?? []) {
    if (k.label.length > 80) bad.push(`key_stats label over 80 characters ("${k.label}")`);
    if (k.value.length > 40) bad.push(`key_stats value over 40 characters ("${k.value}")`);
    if (k.source.length > 200) bad.push("key_stats source over 200 characters");
  }
  if ((r.market?.lead ?? "").length > 3000) bad.push("market lead over 3000 characters");
  if (!r.sources.every((x) => /^https?:\/\//.test(x.url))) bad.push("a source without URL");
  const all = JSON.stringify(r);
  if (/commissie|commission|promotie|korting|bayut|property ?finder|idealista|fotocasa/i.test(all))
    bad.push("mentions commission, promotions or a property portal");
  return bad;
}

async function writeReport(m, notes) {
  const A = m.authors;
  const messages = [
    {
      role: "user",
      content: `Write the Dutch market magazine "Marktbarometer ${m.place}", edition ${EDITION}, for Belgian and Dutch buyers and investors, in the style of a positive, advisory property magazine (like a quarterly guide of a good agency): confident about the opportunities, practical, every figure true and with its source.
Sections (each title in two parts: title_a in normal type, title_b the part in gold italic, e.g. "Van recordjaar naar" + "volwassen markt"):
- foreword: a short welcome letter (3-4 paragraphs, "je"), written in the first person by ${A.foreword.name} (${A.foreword.role}), the reader's contact person for ${m.place}, who introduces herself or himself in one sentence (role only, no invented personal facts) and never refers to herself or himself in the third person: why now is a good moment to look at ${m.place}, what is in this edition, an invitation to talk. Positive and personal, no figures that are not in the notes.
- market: "De markt": lead (2-3 sentences, positive), 4 striking stats (short value, label 3-8 words), 4 paragraphs each starting with a bold lead ("Sterk jaar, rustiger kwartaal." style) and text; bars: one small bar chart (3-5 rows, number values) e.g. sales value per year to date; top: the 3-4 most traded or most popular areas with one line each.
- expect: "Wat wij verwachten": lead, 4 factors (title + 2-3 sentences), 5 points "In het kort" (bold + text), a closing quote.
- picks: "Waar je geld het hardst werkt": the 3 most affordable areas with good rental demand: tag (e.g. "De publiekslieveling"), name, text, 3 facts (label + value: price per m²/sq ft, entry price, gross yield as measured), a tip.
- compare: two options side by side (${m.place === "Dubai" ? "e.g. Dubai Islands versus Palm Jumeirah" : "e.g. Costa Blanca versus Costa del Sol"}): tag, name, price + price_label, text, 4 points each; choose_a / choose_b ("Kies X als je …"), a quote.
- column: "Uit de praktijk" by ${A.column.name} (${A.column.role}), first person, 4 paragraphs + a strong quote: why the current market offers chances and what she or he does for buyers. Practical advice, no invented personal anecdotes or private facts.
- tips: "Acht gouden regels" by ${A.tips.name} (${A.tips.role}): intro, 8 tips (title + text), one bonus tip.
- special: "${m.special}": lead, 3 stats, 4 cards, 3 "Goed om te weten" points, source.${m.place === "Dubai" ? " Golden Visa: only the official rules, never promise a visa." : " Spain abolished the golden visa through property in 2025: do not offer it."}
- agenda: "Om naar uit te kijken": 6-8 dated events or dates in the coming months that matter for a visit or for the market.
- outlook: "Vooruitblik 2027" by ${A.outlook.name} (${A.outlook.role}), first person, a quote + 4 paragraphs: where the market goes, what to watch, advice.
- headline (max 60 characters) and key_stats (3): for the landing page, the cover and the ads. They must make an investor curious and want to read: WHERE the opportunity is, not how big the market is. Good angles: where the measured rental yield is highest, from what amount you can buy (entry price, also in euro), how fast demand grows (population, renters, tourists), ${m.place === "Spanje" ? "how many Belgians and Dutch buy on the coast (both shares, exactly as the source defines them, never added up into a share they are not), what share of buyers in a coastal province comes from abroad" : "what Belgian and Dutch investors look for"}. Avoid dry market-size figures (total sales value, number of transactions) and never a decline. The headline may be a curiosity hook or question (e.g. "Waar het huurrendement in Dubai vandaag het hoogst is"), never a promise. Each key figure: a short value + a label that says exactly what it is (e.g. "gemeten bruto huurrendement in JVC").
- title: "Marktbarometer ${m.place} ${EDITION}${m.subtitle ? `: ${m.subtitle}` : ""}"; excerpt; seo_title max 60 ending "| Gold Estates"; seo_description max 155.
- faq: 6-8 questions buyers search for, with short answers.
- sources: every source used (title + URL).
Rules: only figures from the notes; never a decline as headline, stat or key figure (mention changes calmly inside the text as information that helps a buyer: more choice, room to negotiate); yields and price changes are measured figures, never a promise.

RESEARCH NOTES:
${notes}`,
    },
  ];
  for (let attempt = 0; attempt < 3; attempt++) {
    // The three parts one after the other, in the same conversation (one magazine, one voice).
    const r = {};
    const convo = [];
    for (const [which, schema] of PARTS) {
      const ask = `Now write only these parts of the magazine: ${which}.`;
      convo.push({
        role: "user",
        content: convo.length ? ask : `${messages[0].content}\n\n${ask}`,
      });
      const msg = check(
        await anthropic.messages
          .stream({
            model: MODEL,
            max_tokens: 32000,
            thinking: { type: "adaptive" },
            output_config: { effort: "high", format: { type: "json_schema", schema } },
            system: HOUSE_RULES,
            messages: convo,
          })
          .finalMessage(),
      );
      Object.assign(r, JSON.parse(text(msg)));
      convo.push({ role: "assistant", content: text(msg) });
    }
    const bad = problems(r);
    if (!bad.length) return r;
    console.warn(`  draft ${attempt + 1} needs work: ${bad.join("; ")}`);
    // A second draft is enough: after that, stop with a clear message instead of waiting.
    if (attempt >= 1) throw new Error(`the magazine still breaks the rules: ${bad.join("; ")}`);
    messages[0].content += `\n\nA first draft had these problems; avoid them: ${bad.join("; ")}.`;
  }
  throw new Error("the report did not meet the format after 3 drafts");
}

/** The online version (guides library, for Google): the same magazine as plain HTML. */
function html(m, r) {
  const A = m.authors;
  const h2 = (t) => `<h2>${esc(t.title_a)} ${esc(t.title_b)}</h2>`;
  const ps = (a) => a.map((p) => `<p>${esc(p)}</p>`).join("");
  const out = [];
  out.push(`<p><strong>${esc(r.market.lead)}</strong></p>`);
  out.push(
    `<ul>${r.key_stats.map((s) => `<li><strong>${esc(s.value)}</strong>: ${esc(s.label)} <em>(${esc(s.source)})</em></li>`).join("")}</ul>`,
  );
  out.push(
    h2(r.foreword),
    ps(r.foreword.paragraphs),
    `<p><em>${esc(A.foreword.name)}, ${esc(A.foreword.role)}</em></p>`,
  );
  out.push(
    h2(r.market),
    `<ul>${r.market.stats.map((s) => `<li><strong>${esc(s.value)}</strong> ${esc(s.label)} <em>(${esc(s.source)})</em></li>`).join("")}</ul>`,
  );
  out.push(
    r.market.paragraphs
      .map((p) => `<p><strong>${esc(p.bold)}</strong> ${esc(p.text)}</p>`)
      .join(""),
  );
  out.push(
    `<h3>${esc(r.market.top.title)}</h3><ul>${r.market.top.items.map((i) => `<li><strong>${esc(i.name)}</strong>: ${esc(i.text)}</li>`).join("")}</ul>`,
  );
  out.push(
    h2(r.expect),
    `<p>${esc(r.expect.lead)}</p>`,
    r.expect.factors.map((f) => `<h3>${esc(f.title)}</h3><p>${esc(f.text)}</p>`).join(""),
  );
  out.push(
    `<ul>${r.expect.points.map((p) => `<li><strong>${esc(p.bold)}</strong> ${esc(p.text)}</li>`).join("")}</ul>`,
  );
  out.push(
    h2(r.picks),
    `<p>${esc(r.picks.lead)}</p>`,
    r.picks.areas
      .map(
        (a) =>
          `<h3>${esc(a.name)}</h3><p>${esc(a.text)}</p><ul>${a.facts.map((f) => `<li>${esc(f.label)}: <strong>${esc(f.value)}</strong></li>`).join("")}</ul><p><em>Tip: ${esc(a.tip)}</em></p>`,
      )
      .join(""),
  );
  out.push(h2(r.compare), `<p>${esc(r.compare.lead)}</p>`);
  for (const x of [r.compare.a, r.compare.b])
    out.push(
      `<h3>${esc(x.name)}: ${esc(x.price)} ${esc(x.price_label)}</h3><p>${esc(x.text)}</p><ul>${x.points.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>`,
    );
  out.push(`<p>${esc(r.compare.choose_a)}</p><p>${esc(r.compare.choose_b)}</p>`);
  out.push(
    h2(r.column),
    `<p><strong>“${esc(r.column.quote)}”</strong></p>`,
    ps(r.column.paragraphs),
    `<p><em>${esc(A.column.name)}, ${esc(A.column.role)}</em></p>`,
  );
  out.push(
    h2(r.tips),
    `<p>${esc(r.tips.intro)}</p><ol>${r.tips.items.map((t) => `<li><strong>${esc(t.title)}.</strong> ${esc(t.text)}</li>`).join("")}</ol><p><em>Bonustip van ${esc(A.tips.name.split(" ")[0])}: ${esc(r.tips.bonus)}</em></p>`,
  );
  out.push(
    h2(r.special),
    `<p>${esc(r.special.lead)}</p>`,
    r.special.cards.map((c) => `<h3>${esc(c.title)}</h3><p>${esc(c.text)}</p>`).join(""),
  );
  out.push(
    h2(r.agenda),
    `<ul>${r.agenda.items.map((i) => `<li><strong>${esc(i.date)}: ${esc(i.title)}.</strong> ${esc(i.text)}</li>`).join("")}</ul>`,
  );
  out.push(
    h2(r.outlook),
    `<p><strong>“${esc(r.outlook.quote)}”</strong></p>`,
    ps(r.outlook.paragraphs),
    `<p><em>${esc(A.outlook.name)}, ${esc(A.outlook.role)}</em></p>`,
  );
  out.push(
    `<h2>Bronnen</h2><ul>${r.sources.map((x) => `<li><a href="${esc(x.url)}">${esc(x.title)}</a></li>`).join("")}</ul>`,
  );
  out.push(
    `<p>Deze marktbarometer geeft de laatst gepubliceerde cijfers weer op ${now.toISOString().slice(0, 10)} (editie ${esc(EDITION)}). Rendementen en prijsevoluties zijn gemeten cijfers uit het verleden, geen belofte voor de toekomst.</p>`,
  );
  return out.join("\n");
}

// ── run ───────────────────────────────────────────────────────────────────────────────────

const markets = process.argv.slice(2).filter((a) => a === "ae" || a === "es");
if (!markets.length) throw new Error("Give one or more markets: ae (Dubai), es (Spain).");
const summary = [`## Marktbarometer ${EDITION}`, ""];
const t0 = Date.now();
const since = () => `[${Math.round((Date.now() - t0) / 60000)} min]`;
let failed = 0;
for (const market of markets) {
  const m = MARKET[market];
  try {
    console.log(`\n${since()} ${market}: researching the latest figures…`);
    const notes = await research(m);
    console.log(`  ${since()} ${notes.length} characters of notes; writing the magazine…`);
    const r = await writeReport(m, notes);
    console.log(`  ${since()} magazine written`);
    const nl = {
      title: r.title,
      slug: m.slug,
      excerpt: r.excerpt,
      seo_title: r.seo_title,
      seo_description: r.seo_description,
      html: html(m, r),
      faq: r.faq,
    };
    const g = { key: m.key, sort: 5, topic: m.topic, coverQuery: m.coverQuery, nl };
    writeFileSync(join(here, "guides", `${m.key}.json`), `${JSON.stringify(g, null, 1)}\n`);
    const landing = {
      market,
      key: m.key,
      edition: EDITION,
      headline: r.headline,
      intro: r.market.lead,
      key_stats: r.key_stats,
      contents: [
        r.market,
        r.expect,
        r.picks,
        r.compare,
        r.column,
        r.tips,
        r.special,
        r.agenda,
        r.outlook,
      ].map((x) => `${x.title_a} ${x.title_b}`),
      // The whole magazine for the PDF (report-pdf.mjs) and who wrote which part.
      mag: { ...r, authors: m.authors, special: r.special },
      specialist: m.specialist,
      licence: m.licence,
      updated: now.toISOString(),
    };
    writeFileSync(join(here, "reports", `${m.key}.json`), `${JSON.stringify(landing, null, 1)}\n`);
    console.log(`  written: guides/${m.key}.json (${nl.html.length} characters)`);
    summary.push(
      `- **${r.title}**: ${r.key_stats.map((s) => `${s.value} ${s.label}`).join(" · ")}`,
    );
    if (!DRY) {
      // The landing data first: a refusal shows at once. Only a site that is busy (5xx, network)
      // gets 3 more tries, 1 minute apart; any other refusal stops this market immediately.
      for (let i = 0; ; i++) {
        try {
          await api({ action: "report_save", market, data: landing });
          console.log(`  ${since()} landing page data saved`);
          break;
        } catch (err) {
          const busy = /\((5\d\d)\)|fetch failed|ECONN|ETIMEDOUT/.test(err.message);
          if (!busy || i >= 3) throw err;
          console.log(
            `  landing data not saved (${err.message.slice(0, 80)}); retrying in 1 minute`,
          );
          await new Promise((r) => setTimeout(r, 60_000));
        }
      }
      execFileSync("node", [join(here, "guides.mjs"), m.key], { stdio: "inherit" });
      console.log(`  ${since()} translated and saved`);
    }
  } catch (err) {
    failed += 1;
    console.error(`  ${market}: not written (${err.message})`);
    summary.push(`- ${market}: niet geschreven (${err.message})`);
  }
}
summary.push("", "Te keuren in PMS → Blog (gidsen, status: Nalezen).");
if (process.env.GITHUB_STEP_SUMMARY)
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary.join("\n") + "\n");
if (failed) process.exitCode = 1;
