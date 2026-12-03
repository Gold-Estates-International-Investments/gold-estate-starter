#!/usr/bin/env node
/**
 * Blog writer: Claude writes new blog articles ("weetjes", practical articles) from what buyers
 * ask (Search Console, website leads, GOAT, HighLevel: the anonymous briefing of guide_brief),
 * checks the facts on official sources, writes the Dutch text and translates it into the other
 * six site languages. Every article is stored as a concept ("review") with a planned date and a
 * cover photo; an editor approves in PMS → Blog and it goes online by itself on its date.
 *
 *   MODE=batch   MARKET=ae COUNT=18 LIVE_NOW=5 DAYS=10   a series: LIVE_NOW dated today, the rest
 *                                                        spread over DAYS days (one a day, 09:00)
 *   MODE=regular COUNT=1                                 the weekly article (market with the
 *                                                        fewest recent articles), dated tomorrow
 * Env: SITE_URL, IMPORT_TOKEN, ANTHROPIC_API_KEY (opt. ANTHROPIC_WORKSPACE_ID).
 */
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { HOUSE_STYLE } from "./house-style.mjs";
import Anthropic from "@anthropic-ai/sdk";
import { trackUsage } from "./usage.mjs";

const SITE_URL = (process.env.SITE_URL ?? "").replace(/\/$/, "");
const TOKEN = process.env.IMPORT_TOKEN ?? "";
if (!SITE_URL || TOKEN.length < 24) throw new Error("SITE_URL and IMPORT_TOKEN are required.");
const MODEL = "claude-opus-5-5";
const MODE = process.env.MODE === "batch" ? "batch" : "regular";
const COUNT = Math.max(1, Math.min(25, Number(process.env.COUNT ?? (MODE === "batch" ? 18 : 1))));
const LIVE_NOW = Math.max(0, Number(process.env.LIVE_NOW ?? 5));
const DAYS = Math.max(1, Number(process.env.DAYS ?? 10));
const PARALLEL = 3;

const anthropic = trackUsage(
  new Anthropic({
    maxRetries: 6,
    ...(process.env.ANTHROPIC_WORKSPACE_ID
      ? { defaultHeaders: { "anthropic-workspace-id": process.env.ANTHROPIC_WORKSPACE_ID } }
      : {}),
  }),
  "write-blog",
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
/** Saving an article: retried (the site may be restarting after a Publish); kept as a file on failure. */
async function saveArticle(body) {
  let last;
  for (let i = 0; i < 6; i++) {
    try {
      return await api(body);
    } catch (err) {
      last = err;
      await new Promise((r) => setTimeout(r, 30_000 * (i + 1)));
    }
  }
  mkdirSync("unsaved", { recursive: true });
  writeFileSync(`unsaved/${body.key}.json`, JSON.stringify(body));
  throw last;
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
const slugify = (s) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/ł/g, "l")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);

const today = new Date().toISOString().slice(0, 10);
const MONTH = new Date().toLocaleDateString("nl-NL", { month: "long", year: "numeric" });

const RULES = `You write for gold-estates.com. Gold Estates is a Belgian-run real estate company with offices in La Vila Joiosa (Spain) and Dubai (licensed with RERA). It helps buyers from Belgium and the Netherlands buy homes in Spain (Costa Blanca, Costa del Sol, Costa Cálida, Almería, Tenerife) and Dubai.
Rules for every text:
- Neutral Dutch that reads well in Flanders and the Netherlands; address the reader with "je". Friendly, expert, concrete; short paragraphs; useful examples.
- Use a figure (fee, percentage, threshold, amount, date, rule) only when an official or reputable source confirms it. If not verified, describe it without the number.
- Taxes at home (Belgium, Netherlands): general terms only and always advise a tax adviser.
- No promises of rental yield, price growth or visas; no "tax-free" marketing tone.
- Never mention commission rates of Gold Estates, promotions, other agencies, portals or competitors.${HOUSE_STYLE}`;

const MARKET = {
  ae: {
    name: "Dubai (United Arab Emirates)",
    topics: ["dubai"],
    sources:
      "Dubai Land Department (dubailand.gov.ae), RERA, Department of Economy and Tourism, u.ae, Federal Tax Authority, Dubai Statistics Center",
  },
  es: {
    name: "Spain (Costa Blanca, Costa del Sol, Costa Cálida, Almería, Tenerife)",
    topics: ["buying", "invest", "living", "regions"],
    sources:
      "Agencia Tributaria, registradores.org, notariado.org, INE, regional governments, town halls, Banco de España",
  },
};

// ── 1. plan the topics ───────────────────────────────────────────────────────────────────

const planSchema = {
  type: "object",
  properties: {
    articles: {
      type: "array",
      items: {
        type: "object",
        properties: {
          key: { type: "string" },
          market: { type: "string", enum: ["ae", "es"] },
          topic: { type: "string", enum: ["dubai", "buying", "invest", "living", "regions"] },
          title_nl: { type: "string" },
          angle: { type: "string" },
          outline: { type: "array", items: { type: "string" } },
          research: { type: "array", items: { type: "string" } },
          coverQuery: { type: "string" },
        },
        required: [
          "key",
          "market",
          "topic",
          "title_nl",
          "angle",
          "outline",
          "research",
          "coverQuery",
        ],
        additionalProperties: false,
      },
    },
  },
  required: ["articles"],
  additionalProperties: false,
};

async function plan(brief, markets) {
  const data = Object.fromEntries(
    markets.map((m) => [
      m,
      {
        searchQuestions: brief.questions[m],
        searchOpportunities_pos8to15: brief.opportunities[m],
        topSearchQueries: brief.topQueries[m],
        buyerMessages: brief.messages[m],
      },
    ]),
  );
  const msg = check(
    await anthropic.messages
      .stream({
        model: MODEL,
        max_tokens: 16000,
        thinking: { type: "adaptive" },
        output_config: { effort: "high", format: { type: "json_schema", schema: planSchema } },
        system: `${RULES}\n\nYou are the editor who plans new blog articles.`,
        messages: [
          {
            role: "user",
            content: `${process.env.TOPICS ? `Plan exactly these ${COUNT} articles, with these Dutch titles (keep the titles):\n${process.env.TOPICS}\n\n` : ""}Plan ${COUNT} new blog article(s) about ${markets.map((m) => MARKET[m].name).join(" and ")} for our buyers. Today is ${today}.
Blog articles are shorter and lighter than our guides (900-1400 words): practical "weetjes", one clear question answered well, a neighbourhood or town portrait, a cost example, a comparison, a common mistake, a process step explained, life on the spot. Base the choice on what people really ask (the briefing below) and on what Belgian and Dutch buyers search for.
Each must be clearly different from every existing blog title and guide (no overlap in main subject) and from each other; mix the kinds of article and the places.
key: English lowercase-words-with-hyphens, unique. topic: "dubai" for Dubai, else buying/invest/living/regions. research: the facts to verify. coverQuery: 3-5 English words for a stock photo.

BRIEFING (JSON):
${JSON.stringify(data, null, 1)}

EXISTING BLOG TITLES:
${brief.blogTitles.join("\n")}

EXISTING GUIDES:
${brief.existingGuides.map((g) => g.title).join("\n")}`,
          },
        ],
      })
      .finalMessage(),
  );
  return JSON.parse(text(msg)).articles.slice(0, COUNT);
}

// ── 2. research ──────────────────────────────────────────────────────────────────────────

async function research(a) {
  const messages = [
    {
      role: "user",
      content: `We are writing a Dutch blog article "${a.title_nl}" (${MARKET[a.market].name}).
Angle: ${a.angle}
Sections: ${a.outline.join(" | ")}
Research these points on current official or reputable sources (prefer: ${MARKET[a.market].sources}; Belgian and Dutch tax: FOD Financiën, Belastingdienst):
${a.research.map((r) => `- ${r}`).join("\n")}
Write research notes in English: per point the verified facts and figures with source title and full URL. Say plainly what you could NOT verify. Today is ${today}.`,
    },
  ];
  const tools = [
    { type: "web_search_20260209", name: "web_search", max_uses: 8 },
    { type: "web_fetch_20260209", name: "web_fetch", max_uses: 8 },
  ];
  const parts = [];
  let msg;
  for (let i = 0; i < 6; i++) {
    msg = await anthropic.messages
      .stream({
        model: MODEL,
        max_tokens: 24000,
        thinking: { type: "adaptive" },
        output_config: { effort: "high" },
        system: "You are a careful researcher. Only report what the sources say.",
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

// ── 3. write the Dutch article ───────────────────────────────────────────────────────────

const articleSchema = {
  type: "object",
  properties: {
    title: { type: "string" },
    excerpt: { type: "string" },
    html: { type: "string" },
  },
  required: ["title", "excerpt", "html"],
  additionalProperties: false,
};

async function write(a, notes) {
  const msg = check(
    await anthropic.messages
      .stream({
        model: MODEL,
        max_tokens: 24000,
        thinking: { type: "adaptive" },
        output_config: { effort: "high", format: { type: "json_schema", schema: articleSchema } },
        system: RULES,
        messages: [
          {
            role: "user",
            content: `Write the Dutch blog article "${a.title_nl}".
Angle: ${a.angle}
Planned sections: ${a.outline.join(" | ")}
- html: an engaging intro <p> (the answer or the point in the first two sentences), then <h2> sections with <p>, <ul><li>, <strong>; 900-1400 words. Concrete: examples, small calculations with verified figures, what a Belgian or Dutch buyer should do.
- Use ONLY the facts and figures in the research notes; leave out what could not be verified.
- Where useful, one sentence referring to our guides (e.g. "Lees ook onze gids over kosten en belastingen in Dubai"), without links.
- If you used figures: end with <h2>Bronnen</h2> and a <ul> of sources (<a href="URL">title</a>), and <p>Stand: ${MONTH}.</p>
- title: clear and searchable, max 70 characters; excerpt: 1-2 sentences.

RESEARCH NOTES:
${notes}`,
          },
        ],
      })
      .finalMessage(),
  );
  const out = JSON.parse(text(msg));
  if (out.html.replace(/<[^>]+>/g, " ").split(/\s+/).length < 600)
    throw new Error("article too short");
  return out;
}

// ── 4. translate ─────────────────────────────────────────────────────────────────────────

const LANGS = {
  "nl-be":
    "Belgian Dutch (Flemish). Stay close to the Dutch source; use Flemish word choice where it differs (gsm, raadgever, appartement).",
  en: "English (international, British spelling)",
  fr: "French (for Belgian and French readers)",
  es: "Spanish (Spain)",
  de: "German",
  pl: "Polish",
};

async function translate(src, lang) {
  const msg = check(
    await anthropic.messages
      .stream({
        model: MODEL,
        max_tokens: 24000,
        output_config: { effort: "medium", format: { type: "json_schema", schema: articleSchema } },
        system: `You translate blog articles of Gold Estates faithfully and naturally. Keep every fact, number, name and the HTML exactly (translate only text; keep href unchanged). Spanish and Emirati legal terms (NIE, escritura, arras, nota simple, ITP, IVA, AJD, IBI, plusvalía, DLD, RERA, Oqood, Ejari) stay as they are. Title max 70 characters. Never mention competitors, commissions or promotions.`,
        messages: [
          {
            role: "user",
            content: `Translate from Dutch into ${LANGS[lang]}.\n\n${JSON.stringify(src)}`,
          },
        ],
      })
      .finalMessage(),
  );
  return JSON.parse(text(msg));
}

// ── dates ────────────────────────────────────────────────────────────────────────────────

/** 09:00 Brussels on day `d` from today (0 = now for the first ones). */
function dateFor(i) {
  if (MODE === "regular") return at9(1);
  if (i < LIVE_NOW) return new Date().toISOString();
  const rest = COUNT - LIVE_NOW;
  const step = rest > 0 ? DAYS / rest : 1;
  return at9(Math.max(1, Math.round((i - LIVE_NOW + 1) * step)));
}
function at9(days) {
  const d = new Date(Date.now() + days * 864e5);
  // 09:00 in Brussels is 08:00 UTC in winter, 07:00 UTC in summer: 08:00 UTC is close enough.
  d.setUTCHours(8, 0, 0, 0);
  return d.toISOString();
}

// ── run ──────────────────────────────────────────────────────────────────────────────────

const brief = await api({ action: "guide_brief" });
let markets;
if (MODE === "batch") markets = [process.env.MARKET === "es" ? "es" : "ae"];
else {
  // The market with the fewest blog titles about it gets this week's article.
  const ae = brief.blogTitles.filter((t) => /dubai|emira|uae/i.test(t)).length;
  markets = [ae * 3 < brief.blogTitles.length ? "ae" : "es"];
  if (COUNT > 1) markets = ["ae", "es"];
}
const plans = await plan(brief, markets);
console.log(
  `${plans.length} article(s) planned:\n${plans.map((p, i) => `  ${i + 1}. ${p.title_nl} (${dateFor(i).slice(0, 10)})`).join("\n")}`,
);

const summary = [`## Blog writer (${today}, ${MODE})`, ""];
let failed = 0;
for (let i = 0; i < plans.length; i += PARALLEL) {
  await Promise.all(
    plans.slice(i, i + PARALLEL).map(async (a, j) => {
      const n = i + j;
      try {
        const notes = await research(a);
        const nl = await write(a, notes);
        const translations = [{ locale: "nl", ...nl, slug: slugify(nl.title) }];
        const done = await Promise.allSettled(Object.keys(LANGS).map((l) => translate(nl, l)));
        done.forEach((r, k) => {
          const l = Object.keys(LANGS)[k];
          if (r.status === "fulfilled")
            translations.push({ locale: l, ...r.value, slug: slugify(r.value.title) });
          else console.warn(`  ${a.key} ${l}: not translated (${r.reason?.message ?? r.reason})`);
        });
        const publishAt = dateFor(n);
        const res = await saveArticle({
          action: "article_upsert",
          key: slugify(a.key).slice(0, 80) || `article-${today}-${n}`,
          topic: a.topic,
          coverQuery: a.coverQuery.slice(0, 80),
          publishAt,
          translations,
        });
        console.log(
          `#${res.id} ${nl.title} — ${translations.length} languages, planned ${publishAt.slice(0, 10)}`,
        );
        summary.push(
          `- **${nl.title}** (#${res.id}, ${translations.length} talen, gepland ${publishAt.slice(0, 10)})`,
        );
      } catch (err) {
        failed += 1;
        console.error(`${a.title_nl}: not written (${err.message})`);
        summary.push(`- ${a.title_nl}: niet geschreven (${err.message})`);
      }
    }),
  );
}
summary.push("", "Te keuren in PMS → Blog → Nieuwe artikels klaar (status: review).");
if (process.env.GITHUB_STEP_SUMMARY)
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary.join("\n") + "\n");
if (failed === plans.length) process.exitCode = 1;
