#!/usr/bin/env node
/**
 * Monthly market report ("Marktbarometer") per market, as a guide with a PDF and a landing page:
 *   1. Claude researches the latest market figures on official and data sources (web search and
 *      web fetch): transactions, districts or towns, prices, rents and yields as measured, the
 *      biggest sales, buyers by nationality, …
 *   2. Claude turns the notes into ten lists (eight tables with figures, each with its source
 *      and period, and two checklists), three key figures for the landing page and the ads,
 *      and questions and answers (JSON schema; only figures from the notes).
 *   3. This script builds the Dutch guide (tables, checklists, the specialist, sources) and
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
import Anthropic from "@anthropic-ai/sdk";

const here = dirname(fileURLToPath(import.meta.url));
const SITE_URL = (process.env.SITE_URL ?? "").replace(/\/$/, "");
const TOKEN = process.env.IMPORT_TOKEN ?? "";
if (!SITE_URL || TOKEN.length < 24) throw new Error("SITE_URL and IMPORT_TOKEN are required.");
const MODEL = "claude-opus-5-5";
const DRY = process.env.DRY_RUN === "1";

const anthropic = new Anthropic({
  maxRetries: 6,
  ...(process.env.ANTHROPIC_WORKSPACE_ID
    ? { defaultHeaders: { "anthropic-workspace-id": process.env.ANTHROPIC_WORKSPACE_ID } }
    : {}),
});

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
    wanted: [
      "the number and value of property sales transactions in Dubai in the latest month available (and the same month a year earlier), and the year to date",
      "the top 10 districts by number of sales in the latest month or quarter available, with the average price per square foot or square metre in each",
      "the districts with the highest measured gross rental yields (apartments and villas), with the yield per district",
      "rent trend: how average rents moved over the last 12 months (by district where available)",
      "off-plan versus ready (secondary) share of sales",
      "the most expensive sales of 2026 so far (villa, apartment/penthouse): price, district",
      "the most active developers by sales in the latest period",
      "new supply: homes completed in 2026 and expected in 2027",
      "buyers by nationality if published",
      "the Dubai Land Department transfer fee and other buying costs (current)",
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
    wanted: [
      "home sales in Spain in the latest month or quarter available (and a year earlier), and sales to foreigners",
      "foreign buyers by nationality, with the place of Belgians and Dutch",
      "the provinces with the most home purchases by foreigners (Alicante, Málaga, Murcia, Almería, Santa Cruz de Tenerife …)",
      "average price per square metre in the coastal towns from north to south: Dénia, Jávea, Calpe, Altea, Benidorm, La Vila Joiosa, Alicante, Torrevieja, Orihuela, San Javier/Mar Menor, Mazarrón, Mojácar, Almería, Málaga, Fuengirola, Marbella, Estepona, and Adeje/Arona on Tenerife",
      "price evolution over the last 12 months in these provinces",
      "rent levels or measured gross rental yields in the coastal provinces or towns where published",
      "new-build share of sales and new supply (housing starts / completions) in these regions",
      "the most expensive or notable sales if published",
      "current buying costs: IVA on new builds, ITP per region (Valencia, Andalucía, Murcia, Canarias), AJD",
      "rules for holiday rental licences in the Comunitat Valenciana and Andalucía (latest changes)",
    ],
  },
};

const HOUSE_RULES = `You write for gold-estates.com. Gold Estates is a Belgian-run real estate company with offices in La Vila Joiosa (Spain) and Dubai (licensed with RERA). It sells homes in Spain and Dubai, mostly to buyers from Belgium and the Netherlands.
Rules:
- Neutral Dutch that reads well in Flanders and the Netherlands; "je". Clear, concrete, short sentences.
- Every figure must come from the research notes, with its source and period. No figure from memory.
- Yields and price changes are measured market figures of the past, never a promise or a forecast of what a buyer will earn.
- Tone: confident and positive about the opportunities for buyers, but every figure true and with its source. Declines stay in the lists where they belong (a buyer needs them), explained calmly; they are never the headline or a key figure.
- No "tax-free" marketing tone; never promise a visa.
- Never mention commission rates of Gold Estates, promotions, other agencies or property portals (Bayut, Property Finder, Idealista, Fotocasa …); data and research firms may be named as a source.`;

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

// ── step 2: the ten lists ─────────────────────────────────────────────────────────────────

const str = { type: "string" };
const reportSchema = {
  type: "object",
  properties: {
    title: str,
    excerpt: str,
    seo_title: str,
    seo_description: str,
    headline: { type: "string", description: "Hook for landing page and ads, max 60 characters" },
    intro: { type: "string", description: "2-3 short paragraphs (plain text, \\n\\n between)" },
    key_stats: {
      type: "array",
      description: "Exactly 3 striking figures for the landing page and ads",
      items: {
        type: "object",
        properties: { value: str, label: str, source: str },
        required: ["value", "label", "source"],
        additionalProperties: false,
      },
    },
    lists: {
      type: "array",
      description: "Exactly 8 lists with figures",
      items: {
        type: "object",
        properties: {
          title: str,
          intro: str,
          columns: { type: "array", items: str },
          rows: { type: "array", items: { type: "array", items: str } },
          takeaway: { type: "string", description: "What it means for a buyer, 1-2 sentences" },
          source_name: str,
          source_url: str,
          period: str,
        },
        required: [
          "title",
          "intro",
          "columns",
          "rows",
          "takeaway",
          "source_name",
          "source_url",
          "period",
        ],
        additionalProperties: false,
      },
    },
    developer_questions: { type: "array", items: str, description: "Exactly 10" },
    visit_tips: { type: "array", items: str, description: "Exactly 10" },
    faq: {
      type: "array",
      items: {
        type: "object",
        properties: { q: str, a: str },
        required: ["q", "a"],
        additionalProperties: false,
      },
    },
  },
  required: [
    "title",
    "excerpt",
    "seo_title",
    "seo_description",
    "headline",
    "intro",
    "key_stats",
    "lists",
    "developer_questions",
    "visit_tips",
    "faq",
  ],
  additionalProperties: false,
};

function problems(r) {
  const bad = [];
  if (r.key_stats.length !== 3) bad.push(`${r.key_stats.length} key figures (3 wanted)`);
  if (r.lists.length !== 8) bad.push(`${r.lists.length} lists (8 wanted)`);
  for (const [i, l] of r.lists.entries()) {
    if (l.rows.length < 3) bad.push(`list ${i + 1} has ${l.rows.length} rows (3-10 wanted)`);
    if (l.rows.some((row) => row.length !== l.columns.length))
      bad.push(`list ${i + 1}: rows and columns do not match`);
    if (!/^https?:\/\//.test(l.source_url)) bad.push(`list ${i + 1}: no source URL`);
  }
  if (r.developer_questions.length !== 10) bad.push("10 questions for the developer wanted");
  if (r.visit_tips.length !== 10) bad.push("10 visit tips wanted");
  if (r.faq.length < 6 || r.faq.length > 10) bad.push(`${r.faq.length} FAQ (6-10 wanted)`);
  if (r.seo_title.length > 60) bad.push("seo_title over 60 characters");
  if (r.seo_description.length > 155) bad.push("seo_description over 155 characters");
  if (r.headline.length > 60) bad.push("headline over 60 characters");
  const all = JSON.stringify(r);
  if (/commissie|commission|promotie|korting|bayut|property ?finder|idealista|fotocasa/i.test(all))
    bad.push("mentions commission, promotions or a property portal");
  return bad;
}

async function writeReport(m, notes) {
  const messages = [
    {
      role: "user",
      content: `Write the Dutch market report "Marktbarometer ${m.place}", edition ${EDITION}, for Belgian and Dutch buyers.
- title: "Marktbarometer ${m.place} ${EDITION}${m.subtitle ? `: ${m.subtitle}` : ": …"}"${m.subtitle ? "" : " with a short subtitle of what is in it"}.
- Lists with towns or regions follow the coast from north to south (Dénia first, Estepona last, Tenerife at the end) where that applies. excerpt: 1-2 sentences. seo_title max 60 characters ending "| Gold Estates"; seo_description max 155.
- headline: our own hook (not a slogan of another company), max 60 characters, about the strength or the opportunity of the market (activity, demand, record sales, buyers from abroad), never about a decline.
- intro: start with what is going well and what it means for a buyer; mention changes (lower rents, slower months) neutrally further on, as information that helps a buyer negotiate and choose. Then what is in the report.
- key_stats: 3 striking, verified figures that show the strength or the opportunity of the market (number or value of sales, record or luxury sales, measured gross rental yields, share of foreign buyers, rising prices); never a decline as a key figure. Value short like "11.898" or "€ 2.450/m²", label 3-6 words, source with period.
- lists: exactly 8 lists, each a table with 3-10 rows from the notes (columns with units, numbers in Dutch notation), a short intro, a takeaway for a buyer, the source name, URL and period. Choose the 8 most useful lists the notes can fill completely; skip a topic the notes could not verify.
- developer_questions: 10 questions a buyer should ask the developer or seller in ${m.place}.
- visit_tips: 10 practical tips for a viewing trip to ${m.place}.
- faq: 6-10 questions buyers search for, short answers based on the notes.

RESEARCH NOTES:
${notes}`,
    },
  ];
  for (let attempt = 0; attempt < 3; attempt++) {
    const msg = check(
      await anthropic.messages
        .stream({
          model: MODEL,
          max_tokens: 32000,
          thinking: { type: "adaptive" },
          output_config: { effort: "high", format: { type: "json_schema", schema: reportSchema } },
          system: HOUSE_RULES,
          messages,
        })
        .finalMessage(),
    );
    const r = JSON.parse(text(msg));
    const bad = problems(r);
    if (!bad.length) return r;
    console.warn(`  draft ${attempt + 1} needs work: ${bad.join("; ")}`);
    messages.push({ role: "assistant", content: text(msg) });
    messages.push({
      role: "user",
      content: `Fix these points and return the whole report again: ${bad.join("; ")}.`,
    });
  }
  throw new Error("the report did not meet the format after 3 drafts");
}

// ── step 3: the guide (HTML) ──────────────────────────────────────────────────────────────

function html(m, r) {
  const out = [];
  for (const p of r.intro.split(/\n\s*\n/).filter(Boolean)) out.push(`<p>${esc(p)}</p>`);
  out.push(`<h2>De cijfers van ${esc(EDITION)} in het kort</h2>`);
  out.push(
    `<ul>${r.key_stats.map((s) => `<li><strong>${esc(s.value)}</strong>: ${esc(s.label)} <em>(${esc(s.source)})</em></li>`).join("")}</ul>`,
  );
  r.lists.forEach((l, i) => {
    out.push(`<h2>${i + 1}. ${esc(l.title)}</h2>`);
    out.push(`<p>${esc(l.intro)}</p>`);
    out.push(
      `<table><thead><tr>${l.columns.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${l.rows
        .map((row) => `<tr>${row.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`)
        .join("")}</tbody></table>`,
    );
    out.push(`<p><strong>Wat betekent dit voor jou?</strong> ${esc(l.takeaway)}</p>`);
    out.push(
      `<p><em>Bron: <a href="${esc(l.source_url)}">${esc(l.source_name)}</a>, ${esc(l.period)}.</em></p>`,
    );
  });
  out.push(`<h2>9. Tien vragen voor de ontwikkelaar of verkoper</h2>`);
  out.push(`<ul>${r.developer_questions.map((q) => `<li>${esc(q)}</li>`).join("")}</ul>`);
  out.push(`<h2>10. Tien tips voor je bezoek aan ${esc(m.place)}</h2>`);
  out.push(`<ul>${r.visit_tips.map((q) => `<li>${esc(q)}</li>`).join("")}</ul>`);
  out.push(`<h2>Je specialist: ${esc(m.specialist.name)}</h2>`);
  out.push(`<p><strong>${esc(m.specialist.role)}.</strong> ${esc(m.specialist.text)}</p>`);
  out.push(
    `<p>Wil je weten wat deze cijfers betekenen voor jouw plannen? Plan een vrijblijvend gesprek met ${esc(m.specialist.name.split(" ")[0])} via het formulier op deze pagina.</p>`,
  );
  out.push(`<h2>Hoe Gold Estates je helpt</h2>`);
  out.push(
    `<p>Gold Estates begeleidt Belgische en Nederlandse kopers in Spanje en Dubai: we selecteren woningen die bij je plannen passen, regelen de bezichtigingen en volgen de aankoop op tot de sleuteloverdracht, in je eigen taal. ${esc(m.licence)}.</p>`,
  );
  const seen = new Map();
  for (const l of r.lists)
    if (!seen.has(l.source_url)) seen.set(l.source_url, `${l.source_name} (${l.period})`);
  out.push(`<h2>Bronnen</h2>`);
  out.push(
    `<ul>${[...seen].map(([u, t]) => `<li><a href="${esc(u)}">${esc(t)}</a></li>`).join("")}</ul>`,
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
let failed = 0;
for (const market of markets) {
  const m = MARKET[market];
  try {
    console.log(`\n${market}: researching the latest figures…`);
    const notes = await research(m);
    console.log(`  ${notes.length} characters of notes; writing the lists…`);
    const r = await writeReport(m, notes);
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
      intro: r.intro,
      key_stats: r.key_stats,
      contents: [
        ...r.lists.map((l) => l.title),
        "Tien vragen voor de ontwikkelaar of verkoper",
        `Tien tips voor je bezoek aan ${m.place}`,
      ],
      specialist: m.specialist,
      licence: m.licence,
      updated: now.toISOString(),
    };
    writeFileSync(join(here, "reports", `${m.key}.json`), `${JSON.stringify(landing, null, 1)}\n`);
    console.log(
      `  written: guides/${m.key}.json (${nl.html.length} characters, ${r.lists.length} lists)`,
    );
    summary.push(
      `- **${r.title}**: ${r.key_stats.map((s) => `${s.value} ${s.label}`).join(" · ")}`,
    );
    if (!DRY) {
      execFileSync("node", [join(here, "guides.mjs"), m.key], { stdio: "inherit" });
      // The landing data; waits (up to an hour) for a site version that knows report_save.
      for (let i = 0; ; i++) {
        try {
          await api({ action: "report_save", market, data: landing });
          console.log("  landing page data saved");
          break;
        } catch (err) {
          if (i >= 30) throw err;
          console.log(
            `  landing data not saved yet (${err.message.slice(0, 80)}); retrying in 2 minutes`,
          );
          await new Promise((r) => setTimeout(r, 120_000));
        }
      }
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
