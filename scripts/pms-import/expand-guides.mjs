#!/usr/bin/env node
/**
 * Expand the guides to about twice their length: more explanation per step, practical examples,
 * a worked calculation in the text, common mistakes and more questions and answers. Claude
 * checks every figure on current official sources, writes the Dutch version and translates it
 * into every language the guide has. The new versions wait in PMS → Blog ("Bijgewerkte artikels
 * te keuren", db/pms/072); approving puts them online (text and questions) and the guide PDFs
 * are made again the next night. GitHub Action "Expand guides".
 * Env: SITE_URL, IMPORT_TOKEN, ANTHROPIC_API_KEY (opt. ANTHROPIC_WORKSPACE_ID), IDS (optional:
 * only these guide ids, space-separated).
 */
import { appendFileSync } from "node:fs";
import { HOUSE_STYLE } from "./house-style.mjs";
import Anthropic from "@anthropic-ai/sdk";
import { trackUsage } from "./usage.mjs";

const SITE_URL = (process.env.SITE_URL ?? "").replace(/\/$/, "");
const TOKEN = process.env.IMPORT_TOKEN ?? "";
if (!SITE_URL || TOKEN.length < 24) throw new Error("SITE_URL and IMPORT_TOKEN are required.");
const MODEL = "claude-opus-5-5";
const ONLY = (process.env.IDS ?? "").split(/\s+/).filter(Boolean).map(Number);

const anthropic = trackUsage(
  new Anthropic({
    maxRetries: 6,
    ...(process.env.ANTHROPIC_WORKSPACE_ID
      ? { defaultHeaders: { "anthropic-workspace-id": process.env.ANTHROPIC_WORKSPACE_ID } }
      : {}),
  }),
  "expand-guides",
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
const plain = (html) =>
  String(html)
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
function check(msg) {
  if (msg.stop_reason === "refusal") throw new Error("refusal");
  if (msg.stop_reason === "max_tokens") throw new Error("max_tokens");
  return msg;
}

const today = new Date().toISOString().slice(0, 10);
const MONTH = new Date().toLocaleDateString("nl-NL", { month: "long", year: "numeric" });
const LANG = {
  "nl-be":
    "Belgian Dutch (Flemish). Stay close to the Dutch source; Flemish word choice where it differs (gsm, raadgever, appartement).",
  en: "English (international, British spelling)",
  fr: "French (for Belgian and French readers)",
  es: "Spanish (Spain)",
  de: "German",
  pl: "Polish",
};

const RULES = `You write for gold-estates.com. Gold Estates is a Belgian-run real estate company with offices in La Vila Joiosa (Spain) and Dubai (licensed with RERA), helping buyers from Belgium and the Netherlands buy homes in Spain and Dubai.
Rules: neutral Dutch that reads well in Flanders and the Netherlands, "je". Use a figure only when a current official or reputable source confirms it; otherwise describe it without the number. Taxes at home only in general terms, always advise a tax adviser. No promises of yield, price growth or visas. Never mention commission rates, promotions, other agencies, portals or competitors.${HOUSE_STYLE}`;

async function research(src) {
  const messages = [
    {
      role: "user",
      content: `We will expand this Dutch guide to about twice its length: more explanation per step, practical examples (a Belgian or Dutch buyer in a concrete situation), a worked calculation with real rates, the most common mistakes buyers make, and more questions and answers. Today is ${today}.
Research on current official or reputable sources (Spain: Agencia Tributaria, registradores.org, notariado.org, regional governments, Banco de España; Dubai: Dubai Land Department, RERA, u.ae, Federal Tax Authority; Belgium: FOD Financiën; Netherlands: Belastingdienst):
- every figure and rule already in the guide (still correct today?);
- the extra facts needed for the new parts (examples, calculation, mistakes, questions).
Write research notes in English with source title and full URL per fact; say what could not be verified.

GUIDE: ${src.title}
${plain(src.html).slice(0, 16000)}`,
    },
  ];
  const tools = [
    { type: "web_search_20260209", name: "web_search", max_uses: 12 },
    { type: "web_fetch_20260209", name: "web_fetch", max_uses: 12 },
  ];
  const parts = [];
  let msg;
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
    if (messages.at(-1).role === "assistant") messages.pop();
    messages.push({ role: "assistant", content: [...parts] });
  }
  check(msg);
  if (msg.stop_reason === "pause_turn") throw new Error("research did not finish");
  return text({ content: parts }).trim();
}

const faqItem = {
  type: "object",
  properties: { q: { type: "string" }, a: { type: "string" } },
  required: ["q", "a"],
  additionalProperties: false,
};
const guideSchema = {
  type: "object",
  properties: {
    title: { type: "string" },
    excerpt: { type: "string" },
    html: { type: "string" },
    faq: { type: "array", items: faqItem },
    summary: { type: "string" },
    sources: {
      type: "array",
      items: {
        type: "object",
        properties: { title: { type: "string" }, url: { type: "string" } },
        required: ["title", "url"],
        additionalProperties: false,
      },
    },
  },
  required: ["title", "excerpt", "html", "faq", "summary", "sources"],
  additionalProperties: false,
};

async function expand(src, notes) {
  const target = Math.round(plain(src.html).length * 2);
  const messages = [
    {
      role: "user",
      content: `Expand this Dutch guide to about twice its length (target about ${target} characters of text, now ${plain(src.html).length}).
- Keep its structure, voice and what is correct; correct what is outdated using ONLY the research notes.
- Per section: more explanation, what exactly to do and check, and where useful a short practical example ("Stel: Jan en Els uit Gent kopen …").
- Add a worked calculation in the text with real rates from the notes (a clear example price, each cost line, the total).
- Add a section "Veelgemaakte fouten" (5-8 concrete mistakes and how to avoid them).
- Keep "Hoe Gold Estates je helpt" as the second-last section and "Bronnen" (all sources used, <a href>) as the last, ending with <p>De informatie in deze gids geeft de situatie weer van ${MONTH}. Regels en tarieven kunnen wijzigen.</p>
- HTML: p, h2, h3, ul, ol, li, strong, em, a only.
- faq: 10-14 real buyer questions (the wording people search with) with clear answers of 2-4 sentences, including the existing ones (improved).
- title: keep it unless it is outdated; excerpt: 1-2 sentences.
- summary: IN DUTCH, for our editor, 3-6 short lines on what you added or corrected.

RESEARCH NOTES:
${notes}

CURRENT GUIDE (JSON):
${JSON.stringify({ title: src.title, excerpt: src.excerpt, html: src.html, faq: src.faq ?? [] })}`,
    },
  ];
  for (let attempt = 0; attempt < 2; attempt++) {
    const msg = check(
      await anthropic.messages
        .stream({
          model: MODEL,
          max_tokens: 64000,
          thinking: { type: "adaptive" },
          output_config: { effort: "high", format: { type: "json_schema", schema: guideSchema } },
          system: RULES,
          messages,
        })
        .finalMessage(),
    );
    const out = JSON.parse(text(msg));
    const ratio = plain(out.html).length / Math.max(1, plain(src.html).length);
    if (ratio >= 1.6) return out;
    console.warn(`  draft ${attempt + 1} is ${ratio.toFixed(2)}× the original: asking for more`);
    messages.push({ role: "assistant", content: text(msg) });
    messages.push({
      role: "user",
      content: `It is ${ratio.toFixed(2)}× the original; it must be about 2×. Expand the sections with more explanation and examples (no filler) and return the whole guide again.`,
    });
  }
  throw new Error("the expanded guide stayed too short");
}

const trSchema = {
  type: "object",
  properties: {
    title: { type: "string" },
    excerpt: { type: "string" },
    html: { type: "string" },
    faq: { type: "array", items: faqItem },
  },
  required: ["title", "excerpt", "html", "faq"],
  additionalProperties: false,
};

async function translate(g, lang) {
  const msg = check(
    await anthropic.messages
      .stream({
        model: MODEL,
        max_tokens: 64000,
        output_config: { effort: "medium", format: { type: "json_schema", schema: trSchema } },
        system: `You translate guides of Gold Estates faithfully and naturally. Keep every fact, number, name and the HTML exactly (translate only text; keep href unchanged). Spanish and Emirati legal terms (NIE, escritura, arras, nota simple, ITP, IVA, AJD, IBI, plusvalía, DLD, RERA, Oqood, Ejari, title deed) stay as they are. Same number of questions and answers. Never mention competitors, commissions or promotions.`,
        messages: [
          {
            role: "user",
            content: `Translate from Dutch into ${LANG[lang]}.\n\n${JSON.stringify({ title: g.title, excerpt: g.excerpt, html: g.html, faq: g.faq })}`,
          },
        ],
      })
      .finalMessage(),
  );
  const out = JSON.parse(text(msg));
  if (out.faq.length !== g.faq.length) throw new Error(`faq count ${out.faq.length}`);
  return out;
}

const guides = (await api({ action: "guides_all" })).filter(
  (g) => !ONLY.length || ONLY.includes(g.id),
);
console.log(`${guides.length} guide(s) to expand.`);
const summary = [`## Expand guides (${today})`, ""];
let failed = 0;
for (const g of guides) {
  try {
    const texts = await api({ action: "blog_refresh_source", post_id: g.id });
    const src = texts.find((t) => t.locale === "nl") ?? texts[0];
    if (src.locale !== "nl") throw new Error("no Dutch text");
    console.log(`#${g.id} ${src.title}: researching…`);
    const notes = await research(src);
    const nl = await expand(src, notes);
    console.log(
      `  ${plain(src.html).length} → ${plain(nl.html).length} characters, ${nl.faq.length} questions`,
    );
    const rows = [
      {
        post_id: g.id,
        locale: "nl",
        title: nl.title,
        excerpt: nl.excerpt,
        html: nl.html,
        faq: nl.faq,
        summary: nl.summary,
        sources: nl.sources,
      },
    ];
    const others = texts.map((t) => t.locale).filter((l) => l !== "nl" && LANG[l]);
    const done = await Promise.allSettled(others.map((l) => translate(nl, l)));
    done.forEach((r, i) => {
      if (r.status === "fulfilled")
        rows.push({
          post_id: g.id,
          locale: others[i],
          ...r.value,
          summary: nl.summary,
          sources: nl.sources,
        });
      else console.warn(`  ${others[i]}: not translated (${r.reason?.message ?? r.reason})`);
    });
    await api({ action: "blog_refresh_save", rows });
    console.log(`  saved for approval in ${rows.length} languages`);
    summary.push(
      `- **${nl.title}** (#${g.id}): ${plain(src.html).length} → ${plain(nl.html).length} tekens, ${nl.faq.length} vragen, ${rows.length} talen`,
    );
  } catch (err) {
    failed += 1;
    console.error(`#${g.id} ${g.title}: not expanded (${err.message})`);
    summary.push(`- #${g.id} ${g.title}: niet uitgebreid (${err.message})`);
  }
}
summary.push("", "Te keuren in PMS → Blog → Bijgewerkte artikels te keuren.");
if (process.env.GITHUB_STEP_SUMMARY)
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary.join("\n") + "\n");
if (failed === guides.length) process.exitCode = 1;
