#!/usr/bin/env node
/**
 * Blog CTAs (db/pms/070): for every published blog article without one, Claude writes the
 * question our adviser asks at the article (in all 7 site languages), the first line of the
 * reader's message, the country and the place the article is about (for three matching homes).
 * Stored via the PMS import API; questions edited by hand are kept. GitHub Action, mode
 * "blogcta" (at night). Env: SITE_URL, IMPORT_TOKEN, ANTHROPIC_API_KEY (opt. ANTHROPIC_WORKSPACE_ID).
 *   node blog-cta.mjs          all articles without a question (at most MAX, default 400)
 */
import Anthropic from "@anthropic-ai/sdk";
import { trackUsage } from "./usage.mjs";

const SITE_URL = (process.env.SITE_URL ?? "").replace(/\/$/, "");
const TOKEN = process.env.IMPORT_TOKEN ?? "";
if (!SITE_URL || TOKEN.length < 24) throw new Error("SITE_URL and IMPORT_TOKEN are required.");
// Short, simple task: the low-cost model (about 40x cheaper than Opus).
const MODEL = "claude-haiku-5-5";
const MAX = Number(process.env.MAX ?? 400);
const PARALLEL = 4;

const anthropic = trackUsage(
  new Anthropic({
    maxRetries: 6,
    ...(process.env.ANTHROPIC_WORKSPACE_ID
      ? { defaultHeaders: { "anthropic-workspace-id": process.env.ANTHROPIC_WORKSPACE_ID } }
      : {}),
  }),
  "blog-cta",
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

const LANGS = ["nl", "nl-be", "en", "fr", "es", "de", "pl"];
const pair = {
  type: "object",
  properties: { question: { type: "string" }, prefill: { type: "string" } },
  required: ["question", "prefill"],
  additionalProperties: false,
};
const schema = {
  type: "object",
  properties: {
    country: { type: "string", enum: ["es", "ae", "both"] },
    place: { type: "string" },
    texts: {
      type: "object",
      properties: Object.fromEntries(LANGS.map((l) => [l, pair])),
      required: LANGS,
      additionalProperties: false,
    },
  },
  required: ["country", "place", "texts"],
  additionalProperties: false,
};

const system = `You write the call to action under blog articles of Gold Estates, a Belgian-run real estate company that helps Belgian and Dutch buyers buy a home in Spain (Costa Blanca, Costa del Sol, Costa Cálida, Almería, Tenerife) and Dubai.
For one article you write, in each language:
- question: ONE short, warm question from our adviser that follows directly from what the article is about and invites the reader to ask for help (max 140 characters). It names the concrete subject of the article (a place, a cost, a step, renting out, a type of home), e.g. "Wil je weten wat een appartement in Altea je in totaal kost? Onze adviseur rekent het voor je uit." Not generic ("Heb je vragen?"). Address the reader as "je" in Dutch (nl and nl-be), "vous" in French, "Sie" in German, "tú" in Spanish, informal "Ty" in Polish.
- prefill: the first words of the reader's own message, so they only have to finish the sentence (max 120 characters), ending with ": " or "…", e.g. "Ik las jullie artikel over Altea en wil graag weten ".
Rules: no promises of returns, prices or tax advantages; never mention commission, promotions or other companies. nl-be is Flemish Dutch (e.g. "gsm", "raadgever" may be used).
Also give:
- country: "es" when the article is about Spain, "ae" when about Dubai/UAE, "both" when it compares both or is general.
- place: the one town, zone or coastal region the article is mainly about, exactly as a buyer would search it (e.g. "Altea", "Costa del Sol", "Dubai Marina"), or "" when there is none.`;

async function write(post) {
  const msg = await anthropic.messages
    .stream({
      model: MODEL,
      max_tokens: 4000,
      output_config: { effort: "low", format: { type: "json_schema", schema } },
      system,
      messages: [
        {
          role: "user",
          content: `ARTICLE (topic: ${post.topic})\nTitle: ${post.title}\nSummary: ${post.excerpt}\nText (start): ${post.text}`,
        },
      ],
    })
    .finalMessage();
  if (msg.stop_reason === "refusal" || msg.stop_reason === "max_tokens")
    throw new Error(msg.stop_reason);
  const out = JSON.parse(
    msg.content
      .filter((b) => b.type === "text")
      .map((b) => b.text)
      .join(""),
  );
  return LANGS.map((locale) => ({
    post_id: post.id,
    locale,
    question: out.texts[locale].question.trim().slice(0, 300),
    prefill: out.texts[locale].prefill.slice(0, 300),
    country: out.country,
    place: out.place ? String(out.place).trim().slice(0, 80) : null,
  }));
}

let done = 0;
let failed = 0;
while (done + failed < MAX) {
  const todo = await api({ action: "blog_cta_todo", limit: Math.min(40, MAX - done - failed) });
  if (!todo.length) break;
  for (let i = 0; i < todo.length; i += PARALLEL) {
    const batch = todo.slice(i, i + PARALLEL);
    const results = await Promise.allSettled(batch.map(write));
    const rows = [];
    results.forEach((r, j) => {
      if (r.status === "fulfilled") {
        rows.push(...r.value);
        done += 1;
        console.log(
          `#${batch[j].id} ${r.value[0].country} ${r.value[0].place ?? "-"}: ${r.value[0].question}`,
        );
      } else {
        failed += 1;
        console.warn(`#${batch[j].id}: not written (${r.reason?.message ?? r.reason})`);
      }
    });
    if (rows.length) await api({ action: "blog_cta_save", rows });
  }
  // Every article failed in this round: stop instead of asking for the same ones again.
  if (failed && !done) break;
}
console.log(`Done: ${done} articles with a question, ${failed} failed.`);
if (failed && !done) process.exitCode = 1;
