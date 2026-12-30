#!/usr/bin/env node
/**
 * Automatic guides: Claude writes one new guide per market from what buyers ask.
 *   1. The PMS gives an anonymous briefing (action guide_brief): Search Console questions and
 *      queries, messages in website leads, GOAT and HighLevel (when their keys work), and the
 *      guides and blog titles that already exist.
 *   2. Claude picks a new topic (no tools), researches it on official sources (web search and
 *      web fetch), then writes the Dutch source in the house style (no tools, JSON schema).
 *   3. guides.mjs translates it into six languages and stores it as a concept ("review").
 * A person reads it in PMS → Blog and publishes; nothing goes online automatically.
 * Env: SITE_URL, IMPORT_TOKEN, ANTHROPIC_API_KEY (optional ANTHROPIC_WORKSPACE_ID).
 *   node write-guide.mjs ae es      one guide for Dubai and one for Spain
 *   DRY_RUN=1 node write-guide.mjs ae   write the Dutch file only, do not translate or store
 *   node write-guide.mjs pillar      the next pillar page (PILLARS below) that does not exist yet:
 *                                    one guide aimed at one main search term (17 Dec 2026, Bruno:
 *                                    first task of the night)
 *
 * Session mode (cost plan, 17 Dec 2026): a scheduled Claude Code session on Bruno's plan does
 * the topic, research and writing itself instead of the API, then this script checks and stores:
 *   node write-guide.mjs pillar --task   writes guides/_task.md (the brief, rules, format and
 *                                        target file) and prints its path; no Claude calls
 *   node write-guide.mjs --check <key>   checks guides/<key>.json (format, length, sections)
 * After a clean check: node guides.mjs <key> translates (OpenRouter when set) and stores.
 */
import { execFileSync } from "node:child_process";
import { appendFileSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { HOUSE_STYLE } from "./house-style.mjs";
import Anthropic from "@anthropic-ai/sdk";
import { trackUsage } from "./usage.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const SITE_URL = (process.env.SITE_URL ?? "").replace(/\/$/, "");
const TOKEN = process.env.IMPORT_TOKEN ?? "";
if (!SITE_URL || TOKEN.length < 24) throw new Error("SITE_URL and IMPORT_TOKEN are required.");
// Pillar pages on Sonnet (Bruno, 17 Dec 2026: own budget of ~$50 for the eight pages); the
// regular guides stay on Opus.
const PILLAR = process.argv.slice(2).includes("pillar");
const MODEL = PILLAR ? "claude-sonnet-5-5" : "claude-opus-5-5";
// Pillar pages compete for the main search terms and run longer (25 Dec 2026: three drafts of
// 9.8-12.9k characters were refused at the 9.5k limit of a normal guide).
const HTML_MIN = 5000;
const HTML_MAX = PILLAR ? 13000 : 9500;
const HTML_ASK = PILLAR ? "7000-11000" : "5000-8000";
const DRY = process.env.DRY_RUN === "1";

const anthropic = trackUsage(
  new Anthropic({
    maxRetries: 6,
    ...(process.env.ANTHROPIC_WORKSPACE_ID
      ? { defaultHeaders: { "anthropic-workspace-id": process.env.ANTHROPIC_WORKSPACE_ID } }
      : {}),
  }),
  "write-guide",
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
const STAND = `${MONTHS[now.getUTCMonth()]} ${now.getUTCFullYear()}`;

const MARKET = {
  ae: {
    name: "Dubai (United Arab Emirates)",
    topics: ["dubai"],
    sources:
      "Dubai Land Department (dubailand.gov.ae), RERA, Department of Economy and Tourism (dubaidet.gov.ae), the UAE government portal (u.ae), the Federal Tax Authority (tax.gov.ae), the UAE Central Bank, ICP/GDRFA for residence visas",
  },
  es: {
    name: "Spain (Costa Blanca, Costa del Sol, Costa Cálida, Almería, Tenerife)",
    topics: ["buying", "invest", "living", "regions"],
    sources:
      "Agencia Tributaria (agenciatributaria.gob.es), the Spanish land registry (registradores.org), the notaries (notariado.org), Banco de España, the regional governments (e.g. gva.es, juntadeandalucia.es), the Spanish police for NIE (policia.es), the Spanish government portal (lamoncloa.gob.es / administracion.gob.es)",
  },
};

const HOUSE_RULES = `You write for gold-estates.com. Gold Estates is a Belgian-run real estate company with offices in La Vila Joiosa (Spain) and Dubai (licensed with RERA). It sells homes in Spain and Dubai, mostly to buyers from Belgium and the Netherlands.
Rules for every text:
- Neutral Dutch that reads well in Flanders and the Netherlands; address the reader with "je". Friendly, expert, concrete; short paragraphs.
- Use a figure (fee, percentage, threshold, amount, date) only when an official or reputable source confirms it. If not verified, describe it without the number or say it must be checked.
- Taxes at home (Belgium, Netherlands): explain in general terms and always advise a tax adviser; no personal advice and no promises.
- Residence visas: only what official sources say, with the caveat that conditions change; never promise a visa.
- No promises of rental yield or price growth, no "tax-free" marketing tone.
- Never mention commission rates of Gold Estates, promotions, other agencies, portals or competitors.${HOUSE_STYLE}`;

// ── pillar pages ──────────────────────────────────────────────────────────────────────────
// SE Ranking (17 Dec 2026): the brand terms rank #1, but these main search terms of buyers are
// not in Google's top 100. One strong page per term, written in this order, one per night.
// The key is fixed, so a term is written once; the list can grow.
export const PILLARS = [
  { key: "pillar-huis-kopen-spanje", term: "huis kopen spanje", market: "es", topic: "buying" },
  {
    key: "pillar-appartement-kopen-dubai",
    term: "appartement kopen dubai",
    market: "ae",
    topic: "dubai",
  },
  {
    key: "pillar-investeren-dubai-vastgoed",
    term: "investeren in dubai vastgoed",
    market: "ae",
    topic: "dubai",
  },
  { key: "pillar-villa-kopen-spanje", term: "villa kopen spanje", market: "es", topic: "buying" },
  { key: "pillar-nieuwbouw-spanje", term: "nieuwbouw spanje", market: "es", topic: "buying" },
  { key: "pillar-off-plan-dubai", term: "off plan dubai", market: "ae", topic: "dubai" },
  {
    key: "pillar-huis-kopen-costa-blanca",
    term: "huis kopen costa blanca",
    market: "es",
    topic: "regions",
  },
  {
    key: "pillar-tweede-verblijf-spanje",
    term: "tweede verblijf spanje",
    market: "es",
    topic: "living",
  },
  // Second series (29 Dec 2026): search volume a month in the Netherlands, SE Ranking, Dec 2026,
  // only where we have homes for sale. Bruno: the machine may never stand still.
  // huis kopen tenerife 480 + appartement kopen tenerife 140
  {
    key: "pillar-huis-kopen-tenerife",
    term: "huis kopen tenerife",
    market: "es",
    topic: "regions",
  },
  // huis kopen dubai 480 (villas and townhouses; "appartement kopen dubai" has its own page)
  { key: "pillar-huis-kopen-dubai", term: "huis kopen dubai", market: "ae", topic: "dubai" },
  // huis kopen costa del sol 320 + appartement kopen costa del sol 140
  {
    key: "pillar-huis-kopen-costa-del-sol",
    term: "huis kopen costa del sol",
    market: "es",
    topic: "regions",
  },
  // golden visa dubai 320: only what official sources say, never a promise
  { key: "pillar-golden-visa-dubai", term: "golden visa dubai", market: "ae", topic: "dubai" },
  // wonen in dubai 260
  { key: "pillar-wonen-in-dubai", term: "wonen in dubai", market: "ae", topic: "dubai" },
  // huis kopen murcia 170 + huis kopen costa calida 70
  {
    key: "pillar-huis-kopen-costa-calida",
    term: "huis kopen murcia costa calida",
    market: "es",
    topic: "regions",
  },
  // pensioen in spanje 170
  { key: "pillar-pensioen-in-spanje", term: "pensioen in spanje", market: "es", topic: "living" },
  // appartement kopen costa blanca 110
  {
    key: "pillar-appartement-kopen-costa-blanca",
    term: "appartement kopen costa blanca",
    market: "es",
    topic: "regions",
  },
  // Third series (30 Dec 2026), so the stock lasts well past January while Bruno is away for three
  // weeks. Same source: SE Ranking, Netherlands, Dec 2026; only where we have homes for sale.
  // jumeirah village circle 590 (we sell off-plan projects there)
  {
    key: "pillar-jumeirah-village-circle",
    term: "jumeirah village circle",
    market: "ae",
    topic: "dubai",
  },
  // huis kopen aan zee spanje 480
  {
    key: "pillar-huis-kopen-aan-zee-spanje",
    term: "huis kopen aan zee spanje",
    market: "es",
    topic: "buying",
  },
  // huis kopen in het buitenland 480: Spain and Dubai side by side
  {
    key: "pillar-huis-kopen-in-het-buitenland",
    term: "huis kopen in het buitenland",
    market: "es",
    topic: "buying",
  },
  // appartement kopen alicante 390
  {
    key: "pillar-appartement-kopen-alicante",
    term: "appartement kopen alicante",
    market: "es",
    topic: "regions",
  },
  // vakantiewoning kopen spanje 320
  {
    key: "pillar-vakantiewoning-kopen-spanje",
    term: "vakantiewoning kopen spanje",
    market: "es",
    topic: "buying",
  },
  // appartement kopen torrevieja 320
  {
    key: "pillar-appartement-kopen-torrevieja",
    term: "appartement kopen torrevieja",
    market: "es",
    topic: "regions",
  },
  // appartement kopen marbella 320
  {
    key: "pillar-appartement-kopen-marbella",
    term: "appartement kopen marbella",
    market: "es",
    topic: "regions",
  },
  // overwinteren spanje 320
  { key: "pillar-overwinteren-spanje", term: "overwinteren spanje", market: "es", topic: "living" },
  // dubai hills estate 170
  { key: "pillar-dubai-hills-estate", term: "dubai hills estate", market: "ae", topic: "dubai" },
  // vastgoed spanje 260
  { key: "pillar-vastgoed-spanje", term: "vastgoed spanje", market: "es", topic: "buying" },
  // huis kopen andalusie 260 (Costa del Sol and Almería)
  {
    key: "pillar-huis-kopen-andalusie",
    term: "huis kopen andalusie",
    market: "es",
    topic: "regions",
  },
  // appartement kopen benidorm 260
  {
    key: "pillar-appartement-kopen-benidorm",
    term: "appartement kopen benidorm",
    market: "es",
    topic: "regions",
  },
  // business bay dubai 140
  { key: "pillar-business-bay-dubai", term: "business bay dubai", market: "ae", topic: "dubai" },
  // appartement kopen calpe 140
  {
    key: "pillar-appartement-kopen-calpe",
    term: "appartement kopen calpe",
    market: "es",
    topic: "regions",
  },
];

const slugOf = (q) =>
  String(q)
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 50);

/**
 * When the list above is done, the next pillar comes from Search Console itself: the search
 * with the most impressions on positions 8-15 (guide_brief opportunities) that no pillar or
 * guide covers yet. So the job never runs out of work (29 Dec 2026).
 */
function nextFromSearch(brief, taken) {
  const words = (s) =>
    new Set(
      slugOf(s)
        .split("-")
        .filter((w) => w.length > 2),
    );
  const covered = [
    ...PILLARS.map((p) => p.term),
    ...brief.existingGuides.map((g) => g.title ?? g.key ?? ""),
  ].map(words);
  const brand = /gold ?estates?|goldestat/i;
  const all = ["es", "ae"].flatMap((m) =>
    (brief.opportunities?.[m] ?? []).map((o) => ({ ...o, market: m })),
  );
  all.sort((a, b) => (b.impressions ?? 0) - (a.impressions ?? 0));
  for (const o of all) {
    if (!o?.q || brand.test(o.q) || o.q.split(/\s+/).length < 2) continue;
    const w = words(o.q);
    // Covered when an existing pillar or guide holds every word of the search.
    if (covered.some((c) => [...w].every((x) => c.has(x)))) continue;
    const key = `pillar-${slugOf(o.q)}`;
    if (taken.has(key)) continue;
    return {
      key,
      term: o.q,
      market: o.market,
      topic: o.market === "ae" ? "dubai" : "buying",
      auto: `${o.impressions} vertoningen, positie ${Number(o.position).toFixed(1)} (Search Console)`,
    };
  }
  return null;
}

// ── step 1: pick the topic ────────────────────────────────────────────────────────────────

const topicSchema = {
  type: "object",
  properties: {
    key: { type: "string", description: "English, lowercase-words-with-hyphens, 3-60 chars" },
    title_nl: { type: "string" },
    topic: { type: "string" },
    angle: { type: "string", description: "What the guide answers and for whom, 2-4 sentences" },
    evidence: {
      type: "array",
      items: { type: "string" },
      description: "The questions, queries or messages from the briefing that show the need",
    },
    outline: { type: "array", items: { type: "string" }, description: "5-8 h2 section titles" },
    research: {
      type: "array",
      items: { type: "string" },
      description: "The facts and figures to verify on official sources",
    },
    coverQuery: { type: "string", description: "3-5 English words for a stock photo" },
  },
  required: ["key", "title_nl", "topic", "angle", "evidence", "outline", "research", "coverQuery"],
  additionalProperties: false,
};

async function pickTopic(market, brief, taken, pillar) {
  const m = MARKET[market];
  const ask = pillar
    ? `Plan ONE pillar guide about ${m.name} that must rank in Google (Belgium and the Netherlands) for the search term "${pillar.term}" and close variants.
It is the main page for that term: answer the searcher's question in the first paragraph (2-3 sentences), then cover the whole subject step by step, with the questions people ask about it (FAQ). Use the term literally in the title and the first paragraph, naturally.
Use the briefing below for the questions buyers really ask. It may overlap with existing guides and blog titles: this page is the broad overview, the others are the deeper pages it links to.
"topic" must be "${pillar.topic}".`
    : `Pick ONE new guide about ${m.name} for our buyers.
Base the choice on what people really ask and struggle with in the briefing below: search questions, search queries where we rank 8-15 (a good guide can bring them to the top 3), top queries, and the (anonymous) messages buyers sent us. Prefer a topic that several signals point to, and that many buyers share.
It must be clearly different from every existing guide and blog title (no overlap in main subject; a narrower, deeper topic next to a broad existing guide is fine).
"topic" must be one of: ${m.topics.join(", ")}.`;
  const data = {
    period: brief.period,
    searchQuestions: brief.questions[market],
    searchOpportunities_pos8to15: brief.opportunities[market],
    topSearchQueries: brief.topQueries[market],
    buyerMessages: brief.messages[market],
    existingGuides: brief.existingGuides,
    existingBlogTitles: brief.blogTitles,
    keysAlreadyUsed: [...taken],
  };
  const msg = check(
    await anthropic.messages
      .stream({
        model: MODEL,
        max_tokens: 16000,
        thinking: { type: "adaptive" },
        output_config: { effort: "high", format: { type: "json_schema", schema: topicSchema } },
        system: `${HOUSE_RULES}\n\nYou are the editor who picks the next guide (a long, useful page in the "Gidsen" section).`,
        messages: [
          {
            role: "user",
            content: `${ask}
Do not build the guide around one property or project. Today is ${now.toISOString().slice(0, 10)}.

BRIEFING (JSON):
${JSON.stringify(data, null, 1)}`,
          },
        ],
      })
      .finalMessage(),
  );
  const t = JSON.parse(text(msg));
  t.key = t.key
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
  if (pillar) {
    t.key = pillar.key;
    t.topic = pillar.topic;
    return t;
  }
  if (t.key.length < 3) t.key = `guide-${market}-${now.toISOString().slice(0, 10)}`;
  if (taken.has(t.key)) t.key = `${t.key.slice(0, 49)}-${now.toISOString().slice(0, 10)}`;
  if (!m.topics.includes(t.topic)) t.topic = m.topics[0];
  return t;
}

// ── step 2: research on official sources ──────────────────────────────────────────────────

async function research(market, t) {
  const m = MARKET[market];
  const messages = [
    {
      role: "user",
      content: `We are writing a Dutch guide "${t.title_nl}" (${m.name}).
Angle: ${t.angle}
Sections: ${t.outline.join(" | ")}

Research these points on official or reputable sources (prefer: ${m.sources}; for Belgian and Dutch tax: FOD Financiën and Belastingdienst):
${t.research.map((r) => `- ${r}`).join("\n")}

Write research notes in English: for each point the verified facts and figures, each with the source title and full URL, and the date or version of the source when shown. Say plainly what you could NOT verify. Rules change: prefer the latest official pages (today is ${now.toISOString().slice(0, 10)}).`,
    },
  ];
  const tools = [
    { type: "web_search_20260209", name: "web_search", max_uses: 12 },
    { type: "web_fetch_20260209", name: "web_fetch", max_uses: 12 },
  ];
  let msg;
  const parts = [];
  for (let i = 0; i < 6; i++) {
    msg = await anthropic.messages
      .stream({
        model: MODEL,
        max_tokens: 32000,
        thinking: { type: "adaptive" },
        output_config: { effort: "high" },
        system: "You are a careful researcher. Only report what the sources say.",
        tools,
        messages,
      })
      .finalMessage();
    parts.push(...msg.content);
    if (msg.stop_reason !== "pause_turn") break;
    // Server-side tool loop paused: send the turn so far back so it continues.
    if (messages.at(-1).role === "assistant") messages.pop();
    messages.push({ role: "assistant", content: [...parts] });
  }
  check(msg);
  if (msg.stop_reason === "pause_turn") throw new Error("research did not finish");
  // Only the notes: the text blocks (citations are dropped, the URLs are in the text).
  return text({ content: parts }).trim();
}

// ── step 3: write the Dutch source ────────────────────────────────────────────────────────

const guideSchema = {
  type: "object",
  properties: {
    title: { type: "string" },
    slug: { type: "string" },
    excerpt: { type: "string" },
    seo_title: { type: "string" },
    seo_description: { type: "string" },
    html: { type: "string" },
    faq: {
      type: "array",
      items: {
        type: "object",
        properties: { q: { type: "string" }, a: { type: "string" } },
        required: ["q", "a"],
        additionalProperties: false,
      },
    },
  },
  required: ["title", "slug", "excerpt", "seo_title", "seo_description", "html", "faq"],
  additionalProperties: false,
};

function problems(nl) {
  const bad = [];
  if (nl.seo_title.length > 60) bad.push(`seo_title is ${nl.seo_title.length} characters (max 60)`);
  if (nl.seo_description.length > 155)
    bad.push(`seo_description is ${nl.seo_description.length} characters (max 155)`);
  if (nl.html.length < HTML_MIN || nl.html.length > HTML_MAX)
    bad.push(`html is ${nl.html.length} characters (${HTML_ASK} wanted)`);
  if (!/<h2>Bronnen<\/h2>/.test(nl.html)) bad.push("no <h2>Bronnen</h2> section");
  if (!/<h2>Hoe Gold Estates je helpt<\/h2>/.test(nl.html))
    bad.push("no <h2>Hoe Gold Estates je helpt</h2> section");
  if (nl.faq.length < 5 || nl.faq.length > 8) bad.push(`${nl.faq.length} FAQ items (5-8 wanted)`);
  if (/<(script|style|iframe|img|h1)\b/i.test(nl.html)) bad.push("forbidden tag in html");
  if (/commissie|commission|promotie|korting/i.test(nl.html))
    bad.push("mentions commission or promotions");
  return bad;
}

async function write(market, t, notes) {
  const example = JSON.parse(
    readFileSync(
      join(here, "guides", market === "ae" ? "renting-out-in-dubai.json" : "buying-in-spain.json"),
      "utf8",
    ),
  );
  const messages = [
    {
      role: "user",
      content: `Write the Dutch guide "${t.title_nl}".
Angle: ${t.angle}
Planned sections: ${t.outline.join(" | ")}
What buyers asked (from search and messages): ${t.evidence.join(" | ")}

Format:
- html: an intro <p>, then <h2> sections with <p>, <h3>, <ul><li>, <strong> and <a href> (sources only); ${HTML_ASK} characters. Answer the buyers' real questions directly, with examples where they help.
- The second-last section is <h2>Hoe Gold Estates je helpt</h2>: short and factual, like the example.
- The last section is <h2>Bronnen</h2> with a <ul> of the sources you used (<a href="URL">title</a>), then <p>De informatie in deze gids geeft de situatie weer van ${STAND}. Regels en tarieven kunnen wijzigen.</p>
- Use ONLY the facts and figures in the research notes; leave out anything the notes could not verify (or say it must be checked).
- title: clear and searchable; slug: lowercase-words-with-hyphens of the title; excerpt: 1-2 sentences; seo_title: max 60 characters, ends with "| Gold Estates"; seo_description: max 155 characters.
- faq: 5-8 real buyer questions (use the wording people search with) with short answers.

RESEARCH NOTES:
${notes}

EXAMPLE OF THE HOUSE STYLE (other topic; match tone and structure, do not copy):
${JSON.stringify(example.nl, null, 1)}`,
    },
  ];
  for (let attempt = 0; attempt < 3; attempt++) {
    const msg = check(
      await anthropic.messages
        .stream({
          model: MODEL,
          max_tokens: 32000,
          thinking: { type: "adaptive" },
          output_config: { effort: "high", format: { type: "json_schema", schema: guideSchema } },
          system: HOUSE_RULES,
          messages,
        })
        .finalMessage(),
    );
    const nl = JSON.parse(text(msg));
    nl.slug = nl.slug
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 70);
    const bad = problems(nl);
    if (!bad.length) return nl;
    console.warn(`  draft ${attempt + 1} needs work: ${bad.join("; ")}`);
    messages.push({ role: "assistant", content: text(msg) });
    messages.push({
      role: "user",
      content: `Fix these points and return the whole guide again: ${bad.join("; ")}.`,
    });
  }
  throw new Error("the guide did not meet the format after 3 drafts");
}

// ── session mode ──────────────────────────────────────────────────────────────────────────

function cleanSlug(v) {
  return String(v ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 70);
}

if (process.argv.includes("--check")) {
  const key = process.argv[process.argv.indexOf("--check") + 1];
  const file = join(here, "guides", `${key}.json`);
  const g = JSON.parse(readFileSync(file, "utf8"));
  const bad = [];
  for (const f of ["key", "topic", "coverQuery", "nl"]) if (!g[f]) bad.push(`missing ${f}`);
  if (g.nl) {
    for (const f of guideSchema.required) if (!(f in g.nl)) bad.push(`nl.${f} missing`);
    if (!bad.length) {
      g.nl.slug = cleanSlug(g.nl.slug || g.nl.title);
      bad.push(...problems(g.nl));
    }
  }
  if (g.key !== key) bad.push(`key "${g.key}" differs from the file name`);
  if (bad.length) {
    console.log(`NOT OK: ${bad.join("; ")}`);
    process.exit(2);
  }
  g.sort ??= 100;
  writeFileSync(file, `${JSON.stringify(g, null, 1)}\n`);
  console.log(`OK: ${g.nl.title} (${g.nl.html.length} characters, ${g.nl.faq.length} FAQ)`);
  process.exit(0);
}

/** Everything a Claude Code session needs to write the next pillar page itself. */
async function writeTask(brief, taken, pillar) {
  const market = pillar.market;
  const m = MARKET[market];
  const example = JSON.parse(
    readFileSync(
      join(here, "guides", market === "ae" ? "renting-out-in-dubai.json" : "buying-in-spain.json"),
      "utf8",
    ),
  );
  const data = {
    period: brief.period,
    searchQuestions: brief.questions[market],
    searchOpportunities_pos8to15: brief.opportunities[market],
    topSearchQueries: brief.topQueries[market],
    buyerMessages: brief.messages[market],
    existingGuides: brief.existingGuides,
    existingBlogTitles: brief.blogTitles,
  };
  const md = `# Pillar page: "${pillar.term}"

Write ONE pillar guide about ${m.name} that must rank in Google (Belgium and the Netherlands) for the search term "${pillar.term}" and close variants. Today is ${now.toISOString().slice(0, 10)}.

It is the main page for that term: answer the searcher's question in the first paragraph (2-3 sentences), then cover the whole subject step by step, with the questions people ask about it (FAQ). Use the term literally in the title and the first paragraph, naturally. Use the briefing for the questions buyers really ask; this page is the broad overview, existing guides are the deeper pages. Do not build it around one property or project.

## Steps
1. Plan 5-8 h2 sections and the facts to verify.
2. Research each fact on official or reputable sources with web search and fetch (prefer: ${m.sources}; for Belgian and Dutch tax: FOD Financiën and Belastingdienst). Use ONLY verified facts and figures; leave out what you cannot verify (or say it must be checked). Prefer the latest official pages.
3. Write the Dutch guide and save it as \`scripts/pms-import/guides/${pillar.key}.json\`:
   \`{ "key": "${pillar.key}", "sort": 100, "topic": "${pillar.topic}", "coverQuery": "<3-5 English words for a stock photo>", "nl": { title, slug, excerpt, seo_title, seo_description, html, faq: [{q, a}] } }\`
4. Run \`node write-guide.mjs --check ${pillar.key}\` and fix until it says OK.

## Format of nl
- html: an intro <p>, then <h2> sections with <p>, <h3>, <ul><li>, <strong> and <a href> (sources only); ${HTML_ASK} characters (the check allows ${HTML_MIN}-${HTML_MAX}). Answer the buyers' real questions directly, with examples where they help. No script, style, iframe, img or h1.
- The second-last section is <h2>Hoe Gold Estates je helpt</h2>: short and factual, like the example.
- The last section is <h2>Bronnen</h2> with a <ul> of the sources you used (<a href="URL">title</a>), then <p>De informatie in deze gids geeft de situatie weer van ${STAND}. Regels en tarieven kunnen wijzigen.</p>
- title: clear and searchable; slug: lowercase-words-with-hyphens of the title; excerpt: 1-2 sentences; seo_title: max 60 characters, ends with "| Gold Estates"; seo_description: max 155 characters.
- faq: 5-8 real buyer questions (the wording people search with) with short answers.
- Never mention commissions, promotions or discounts.

## House rules
${HOUSE_RULES}

## Example of the house style (other topic; match tone and structure, do not copy)
\`\`\`json
${JSON.stringify(example.nl, null, 1)}
\`\`\`

## Briefing (anonymous)
\`\`\`json
${JSON.stringify(data, null, 1)}
\`\`\`
`;
  const file = join(here, "guides", "_task.md");
  writeFileSync(file, md);
  return file;
}

// ── run ───────────────────────────────────────────────────────────────────────────────────

// "mix" (default of the workflow): 2 guides, Spain or Dubai by the mix in PMS → Blog, counted
// over 4 weeks with the guides already online or planned (src/lib/content-mix.ts).
let markets = process.argv.slice(2).filter((a) => a === "ae" || a === "es");
const mixArg = process.argv.slice(2).find((a) => /^mix(:\d+)?$/.test(a));
if (mixArg) {
  const n = Math.max(1, Math.min(4, Number(mixArg.split(":")[1] ?? 2)));
  const { planMarkets } = await import("../../src/lib/content-mix.ts");
  const cp = await api({ action: "content_plan" });
  const guides = cp.posts.filter((p) => p.kind === "guide");
  const at = new Date().toISOString();
  markets = planMarkets(guides, Array(n).fill(at), cp.esPct);
  console.log(
    `Mix Spain ${cp.esPct}% / Dubai ${100 - cp.esPct}%: this run writes ${markets.join(", ")}.`,
  );
}
if (!markets.length && !process.argv.includes("pillar"))
  throw new Error("Give one or more markets: ae (Dubai), es (Spain), mix, or pillar.");

const brief = await api({ action: "guide_brief" });
console.log(
  `Briefing: ${brief.counts.leadMessages} lead messages, GOAT ${brief.counts.goat}, HighLevel ${brief.counts.highlevel}; ` +
    `questions ae ${brief.questions.ae.length} / es ${brief.questions.es.length}; ${brief.existingGuides.length} guides exist.`,
);
for (const n of brief.notes) console.log(`  note: ${n}`);

const dir = join(here, "guides");
const taken = new Set([
  ...brief.existingGuides.map((g) => g.key).filter(Boolean),
  ...readdirSync(dir).map((f) => f.replace(/\.json$/, "")),
]);
// Pillar mode: the first pillar page that does not exist yet, one per run.
const PILLAR_MODE = process.argv.slice(2).includes("pillar");
const listLeft = PILLARS.filter((p) => !taken.has(p.key));
const pillar = PILLAR_MODE ? (listLeft[0] ?? nextFromSearch(brief, taken)) : undefined;
if (PILLAR_MODE) {
  // Warn in the PMS while there is still work, so the list is topped up before it runs dry.
  if (!DRY && listLeft.length <= 2)
    await api({
      action: "alert_raise",
      key: "content:pillars-low",
      title: `Nog ${listLeft.length} hoofdtermen in de lijst`,
      detail:
        "Daarna kiest de nachttaak zelf zoektermen uit Search Console. Vul de lijst aan met zoekvolume (scripts/pms-import/write-guide.mjs, PILLARS).",
      url: `${SITE_URL}/pms-admin/planning`,
    }).catch(() => {});
  else if (!DRY) await api({ action: "alert_resolve", key: "content:pillars-low" }).catch(() => {});
  if (!pillar) {
    console.log(
      "All pillar pages exist and Search Console has no uncovered search: nothing to write.",
    );
    process.exit(0);
  }
  if (pillar.auto) console.log(`  chosen from Search Console: ${pillar.auto}`);
  markets = [pillar.market];
  console.log(`Pillar page: "${pillar.term}" (${pillar.key}).`);
  if (process.argv.includes("--task")) {
    console.log(`Task for the session: ${await writeTask(brief, taken, pillar)}`);
    process.exit(0);
  }
}
const summary = [`## Automatic guides (${now.toISOString().slice(0, 10)})`, ""];
let failed = 0;

for (const market of markets) {
  try {
    console.log(`\n${market}: picking a topic…`);
    const t = await pickTopic(market, brief, taken, pillar);
    taken.add(t.key);
    console.log(`  "${t.title_nl}" (${t.key})\n  why: ${t.evidence.slice(0, 4).join(" | ")}`);
    console.log("  researching on official sources…");
    const notes = await research(market, t);
    console.log(`  ${notes.length} characters of notes; writing…`);
    const nl = await write(market, t, notes);
    const g = { key: t.key, sort: 100, topic: t.topic, coverQuery: t.coverQuery, nl };
    const file = join(dir, `${t.key}.json`);
    writeFileSync(file, `${JSON.stringify(g, null, 1)}\n`);
    console.log(
      `  written: guides/${t.key}.json (${nl.html.length} characters, ${nl.faq.length} FAQ)`,
    );
    summary.push(`- **${nl.title}** (${market === "ae" ? "Dubai" : "Spanje"}, \`${t.key}\`)`);
    summary.push(`  - waarom: ${t.evidence.slice(0, 5).join(" · ")}`);
    if (!DRY) execFileSync("node", [join(here, "guides.mjs"), t.key], { stdio: "inherit" });
  } catch (err) {
    failed += 1;
    console.error(`  ${market}: not written (${err.message})`);
    summary.push(`- ${market}: niet geschreven (${err.message})`);
  }
}

summary.push("", "Te keuren in PMS → Blog (status: review).");
if (brief.notes.length) summary.push("", ...brief.notes.map((n) => `- bron: ${n}`));
if (process.env.GITHUB_STEP_SUMMARY)
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary.join("\n") + "\n");
if (failed) process.exitCode = 1;
