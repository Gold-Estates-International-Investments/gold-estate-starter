#!/usr/bin/env node
/**
 * Poor old translations (22 Dec 2026): many older blog articles were translated word for word
 * years ago ("flushing with Agua de Valencia"). Every night this script reads CHECK articles that
 * were never refreshed (oldest first), lets Claude score every language for natural, fluent
 * writing (1 = literal machine translation, 5 = written by a native speaker), and then refreshes
 * the FIX worst ones with blog-refresh.mjs (same address, facts checked, every language newly
 * translated, old texts kept as a GitHub artifact for 90 days, published by Auto publish).
 * On the Max subscription this costs nothing extra; the small numbers per night keep the plan's
 * limits free for the other night tasks.
 * State (what was checked and fixed) lives in STATE, kept between runs by the GitHub cache.
 * Env: SITE_URL, IMPORT_TOKEN, CHECK (30), FIX (3), STATE (translation-check.json).
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import Anthropic from "@anthropic-ai/sdk";
import { trackUsage, saveUsage } from "./usage.mjs";
import { subscriptionOn } from "./subscription.mjs";

const SITE_URL = (process.env.SITE_URL ?? "").replace(/\/$/, "");
const TOKEN = process.env.IMPORT_TOKEN ?? "";
if (!SITE_URL || TOKEN.length < 24) throw new Error("SITE_URL and IMPORT_TOKEN are required.");
const CHECK = Math.max(0, Math.min(100, Number(process.env.CHECK ?? 30)));
const FIX = Math.max(0, Math.min(10, Number(process.env.FIX ?? 3)));
const STATE = process.env.STATE || "translation-check.json";
const POOR = 2;
// Only on the subscription: this job must never cost API money (Bruno, 21 Dec 2026).
if (!subscriptionOn()) {
  console.log(
    "No Claude subscription token: translation fix skipped (it never uses the paid API).",
  );
  process.exit(0);
} // a language scored this or lower: the article gets refreshed

const anthropic = trackUsage(new Anthropic({ maxRetries: 6 }), "translation-check");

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

const plain = (html) =>
  String(html ?? "")
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const state = existsSync(STATE)
  ? JSON.parse(readFileSync(STATE, "utf8"))
  : { checked: {}, fixed: {} };
const save = () => writeFileSync(STATE, JSON.stringify(state, null, 1));

const schema = {
  type: "object",
  properties: {
    languages: {
      type: "array",
      items: {
        type: "object",
        properties: {
          locale: { type: "string" },
          score: { type: "integer" },
          issue: { type: "string" },
        },
        required: ["locale", "score", "issue"],
        additionalProperties: false,
      },
    },
  },
  required: ["languages"],
  additionalProperties: false,
};

async function score(texts) {
  const parts = texts
    .map((t) => `### ${t.locale}\n${t.title}\n${plain(t.html).slice(0, 1500)}`)
    .join("\n\n");
  const msg = await anthropic.messages
    .stream({
      model: "claude-sonnet-5-5",
      max_tokens: 4000,
      output_config: { effort: "low", format: { type: "json_schema", schema } },
      system:
        "You judge whether texts read as natural, fluent writing by a native speaker of that language. Score every language 1-5: 1 = literal machine translation with wrong words or broken sentences, 2 = clearly translated and awkward, 3 = acceptable but stiff, 4 = good, 5 = native. Judge language only, not the facts. In issue, quote one short bad phrase (or empty).",
      messages: [{ role: "user", content: `Score each language of this article.\n\n${parts}` }],
    })
    .finalMessage();
  const text = msg.content
    .filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("");
  return JSON.parse(text).languages;
}

// ── 1. check ──
const { list } = await api({ action: "blog_refresh_candidates" });
// A refresh that did not get through (still never refreshed 3 days later): try it again.
const open = new Set(list.map((c) => c.id));
for (const [id, day] of Object.entries(state.fixed))
  if (open.has(Number(id)) && Date.now() - Date.parse(day) > 3 * 864e5) delete state.fixed[id];
const todo = list
  .map((c) => c.id)
  .filter((id) => !state.checked[id] && !state.fixed[id])
  .sort((a, b) => a - b)
  .slice(0, CHECK);
console.log(`${list.length} articles never refreshed; checking ${todo.length} tonight.`);
for (const id of todo) {
  try {
    const texts = await api({ action: "blog_refresh_source", post_id: id });
    const langs = await score(texts);
    const worst = Math.min(...langs.map((l) => l.score));
    state.checked[id] = { at: new Date().toISOString().slice(0, 10), worst, langs };
    const bad = langs.filter((l) => l.score <= POOR);
    console.log(
      `  #${id} worst ${worst}${bad.length ? `: ${bad.map((l) => `${l.locale} ("${l.issue.slice(0, 60)}")`).join(", ")}` : ""}`,
    );
    save();
  } catch (err) {
    if (err?.planned) break;
    console.warn(`  #${id}: not checked (${String(err.message).slice(0, 160)})`);
  }
}

// ── 2. fix the worst ──
const flagged = Object.entries(state.checked)
  .filter(([id, c]) => c.worst <= POOR && !state.fixed[id])
  .sort((a, b) => a[1].worst - b[1].worst || Number(a[0]) - Number(b[0]))
  .map(([id]) => Number(id));
console.log(
  `${flagged.length} article(s) with a poor translation waiting; fixing ${Math.min(FIX, flagged.length)}.`,
);
const ids = flagged.slice(0, FIX);
if (ids.length) {
  await saveUsage();
  const r = spawnSync("node", ["blog-refresh.mjs"], {
    stdio: "inherit",
    env: {
      ...process.env,
      IDS: ids.join(","),
      COUNT: String(ids.length),
      IDS_REASON: "slechte oude vertaling",
      BACKUP_DIR: process.env.BACKUP_DIR || "backups",
      CLAUDE_TASK_NAME: "blog-refresh",
    },
  });
  if (r.status === 0) for (const id of ids) state.fixed[id] = new Date().toISOString().slice(0, 10);
  save();
}
console.log(
  `Totals: ${Object.keys(state.checked).length} checked, ${Object.keys(state.fixed).length} refreshed.`,
);
