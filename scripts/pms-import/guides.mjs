#!/usr/bin/env node
/**
 * Guides (db/pms/043): the Dutch source texts in ./guides/<key>.json are translated into the
 * other six site languages by Claude and stored in the PMS as concepts ("review") of kind
 * "guide", with a cover photo from Pexels. A person reads them in PMS → Blog and publishes.
 * Texts edited by hand in the PMS are never overwritten. GitHub Action, mode "guides".
 * Env: SITE_URL, IMPORT_TOKEN, ANTHROPIC_API_KEY (optional ANTHROPIC_WORKSPACE_ID).
 *   node guides.mjs                 all guides
 *   node guides.mjs buying-in-spain one guide (or several keys)
 */
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import Anthropic from "@anthropic-ai/sdk";
import { trackUsage } from "./usage.mjs";
import { translatorFor } from "./translator.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const SITE_URL = (process.env.SITE_URL ?? "").replace(/\/$/, "");
const TOKEN = process.env.IMPORT_TOKEN ?? "";
if (!SITE_URL || TOKEN.length < 24) throw new Error("SITE_URL and IMPORT_TOKEN are required.");
// Copy and translation: Sonnet (half the price of Opus); research and long writing stay on Opus.
const MODEL = "claude-sonnet-5-5";

const anthropic = trackUsage(
  new Anthropic({
    maxRetries: 6,
    ...(process.env.ANTHROPIC_WORKSPACE_ID
      ? { defaultHeaders: { "anthropic-workspace-id": process.env.ANTHROPIC_WORKSPACE_ID } }
      : {}),
  }),
  "guides-translate",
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

const LANGS = {
  "nl-be":
    "Belgian Dutch (Flemish). Keep the text close to the Dutch source, but use Flemish word choice where it differs (e.g. 'gsm', 'raadgever', 'notaris', 'appartement', 'je/u' as in the source).",
  en: "English (international, British spelling)",
  fr: "French (for Belgian and French readers)",
  es: "Spanish (Spain)",
  de: "German",
  pl: "Polish",
};

const schema = {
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

const system = `You translate guides for the website of Gold Estates, a Belgian-run real estate company (Spain and Dubai).
Rules:
- Translate faithfully and naturally, as a native writer would; keep the friendly, expert tone.
- Keep every fact, number, percentage, amount, year and name exactly as in the source.
- Keep the HTML structure and tags exactly (h2, h3, p, ul, ol, li, strong, em, a, table, thead, tbody, tr, th, td); translate only the text. Keep href values unchanged. In tables keep every row and number; write numbers in the notation of the target language.
- Spanish and Emirati legal terms (NIE, escritura, arras, nota simple, ITP, IVA, AJD, IBI, plusvalía, Oqood, DLD, RERA, title deed) stay as they are, with the explanation translated.
- slug: lowercase words of the translated title, a-z, 0-9 and hyphens only, no accents, max 70 characters.
- seo_title max 60 characters; seo_description max 155 characters.
- Never mention competitors, commissions or promotions.`;

async function translate(src, lang) {
  const msg = await translator
    .stream({
      model: MODEL,
      // Long guides (the market report) need more than 32k tokens in some languages.
      max_tokens: 64000,
      output_config: { effort: "medium", format: { type: "json_schema", schema } },
      system,
      messages: [
        {
          role: "user",
          content: `Translate this guide from Dutch into ${LANGS[lang]}.\n\nSOURCE (JSON):\n${JSON.stringify(src, null, 1)}`,
        },
      ],
    })
    .finalMessage();
  if (msg.stop_reason === "refusal") throw new Error("refusal");
  if (msg.stop_reason === "max_tokens") throw new Error("max_tokens");
  const out = JSON.parse(
    msg.content
      .filter((b) => b.type === "text")
      .map((b) => b.text)
      .join(""),
  );
  if (out.faq.length !== src.faq.length) throw new Error(`faq count ${out.faq.length}`);
  out.slug = out.slug
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 70);
  return out;
}

// One or more guide keys (node guides.mjs dubai-buying dubai-costs), else every guide.
const only = process.argv.slice(2).filter(Boolean);
const dir = join(here, "guides");
const files = readdirSync(dir).filter(
  (f) => f.endsWith(".json") && (!only.length || only.includes(f.replace(/\.json$/, ""))),
);
if (!files.length)
  throw new Error(`No guides found${only.length ? ` for ${only.join(", ")}` : ""}.`);

let failed = 0;
for (const file of files) {
  const g = JSON.parse(readFileSync(join(dir, file), "utf8"));
  console.log(`${g.key}: translating into ${Object.keys(LANGS).length} languages…`);
  const translations = [{ locale: "nl", ...g.nl }];
  const results = await Promise.allSettled(
    Object.keys(LANGS).map(async (lang) => ({ locale: lang, ...(await translate(g.nl, lang)) })),
  );
  results.forEach((r, i) => {
    if (r.status === "fulfilled") translations.push(r.value);
    else
      console.warn(`  ${Object.keys(LANGS)[i]}: not translated (${r.reason?.message ?? r.reason})`);
  });
  try {
    const res = await api({
      action: "guide_upsert",
      key: g.key,
      sort: g.sort,
      topic: g.topic,
      coverQuery: g.coverQuery,
      translations,
    });
    console.log(
      `  saved as concept #${res.id} (${res.saved} languages${res.kept ? `, ${res.kept} kept as edited by hand` : ""}), cover: ${res.cover ?? "none"}`,
    );
  } catch (err) {
    failed += 1;
    console.error(`  not saved: ${err.message}`);
  }
}
if (failed) process.exitCode = 1;
