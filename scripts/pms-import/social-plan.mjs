#!/usr/bin/env node
/**
 * Social planner (db/pms/073): every night the posts for the coming 7 days are planned and sent
 * to HighLevel's Social Planner, which publishes them on their date.
 *   Facebook + Instagram: Monday, Wednesday, Friday 18:30 and Sunday 11:00: new articles and
 *                         guides first (only once they are online), else a home.
 *   LinkedIn:             Tuesday and Thursday 08:30: guides and investing / Dubai articles; every
 *                         other Thursday a carousel of four homes.
 *   Google Business:      Tuesday 10:00: the most important news of the week (a new guide, else
 *                         an article, else a striking home).
 * Claude writes the text per channel in Dutch (for Belgian and Dutch readers). The same item is
 * never posted twice on a channel. Env: SITE_URL, IMPORT_TOKEN, ANTHROPIC_API_KEY (opt.
 * ANTHROPIC_WORKSPACE_ID), DRY_RUN=1 (plan and show, send nothing).
 */
import { appendFileSync } from "node:fs";
import Anthropic from "@anthropic-ai/sdk";

const SITE_URL = (process.env.SITE_URL ?? "").replace(/\/$/, "");
const TOKEN = process.env.IMPORT_TOKEN ?? "";
if (!SITE_URL || TOKEN.length < 24) throw new Error("SITE_URL and IMPORT_TOKEN are required.");
const DRY = process.env.DRY_RUN === "1";
const MODEL = "claude-opus-5-5";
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

// ── Brussels time ────────────────────────────────────────────────────────────────────────

/** ISO time of a Brussels clock time on the day `days` from today. */
function brussels(days, hhmm) {
  const d = new Date(Date.now() + days * 864e5);
  const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Brussels" }).format(d);
  const [h, m] = hhmm.split(":").map(Number);
  // Offset of Brussels on that day (60 or 120 minutes).
  const probe = new Date(`${ymd}T12:00:00Z`);
  const local = new Date(probe.toLocaleString("en-US", { timeZone: "Europe/Brussels" }));
  const utcAsLocal = new Date(probe.toLocaleString("en-US", { timeZone: "UTC" }));
  const offset = Math.round((local - utcAsLocal) / 60000);
  const utc = new Date(`${ymd}T00:00:00Z`).getTime() + (h * 60 + m - offset) * 60000;
  return new Date(utc).toISOString();
}
const weekday = (days) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Brussels", weekday: "short" }).format(
    new Date(Date.now() + days * 864e5),
  );
const weekNo = (iso) => Math.floor(Date.parse(iso) / (7 * 864e5));

// ── the plan ─────────────────────────────────────────────────────────────────────────────

// HighLevel must answer and pages must be chosen in the PMS, else nothing is planned for that
// channel (no texts for nothing). A test run plans every channel.
let channels = ["facebook", "instagram", "linkedin", "google"];
if (!DRY) {
  try {
    channels = await api({ action: "social_channels" });
  } catch (err) {
    console.log(
      `HighLevel not reachable yet (${err.message.slice(0, 160)}): nothing planned tonight.`,
    );
    process.exit(0);
  }
  console.log(`Channels with chosen pages: ${channels.join(", ") || "none"}`);
  if (!channels.length) process.exit(0);
}
const on = (ch) => channels.includes(ch);

const { items, homes, planned } = await api({ action: "social_candidates" });
const done = new Set(planned.map((p) => `${p.channel}|${p.kind}|${p.ref}`));
const slotTaken = new Set(planned.map((p) => `${p.channel}|${p.scheduled_at.slice(0, 10)}`));
const used = (channel, kind, ref) => done.has(`${channel}|${kind}|${ref}`);
const take = (channel, kind, ref) => done.add(`${channel}|${kind}|${ref}`);

const plan = [];
const homeQueue = homes.slice();
function nextHome(channel) {
  const i = homeQueue.findIndex((h) => !used(channel, "property", h.ref));
  return i >= 0 ? homeQueue.splice(i, 1)[0] : null;
}
function nextItem(channel, at, filter = () => true) {
  return items
    .filter(
      (it) => Date.parse(it.at) <= Date.parse(at) && !used(channel, it.kind, it.ref) && filter(it),
    )
    .sort(
      (a, b) =>
        (a.kind === "guide" ? -1 : 0) - (b.kind === "guide" ? -1 : 0) ||
        Date.parse(a.at) - Date.parse(b.at),
    )[0];
}

for (let d = 1; d <= 7; d++) {
  const day = weekday(d);
  // Facebook + Instagram (the same item on both).
  const fbTime = { Mon: "18:30", Wed: "18:30", Fri: "18:30", Sun: "11:00" }[day];
  if (fbTime) {
    const at = brussels(d, fbTime);
    const free = (ch) => !slotTaken.has(`${ch}|${at.slice(0, 10)}`);
    const it = nextItem("facebook", at);
    const pick = it
      ? { kind: it.kind, item: it }
      : (() => {
          const h = nextHome("facebook");
          return h ? { kind: "property", item: h } : null;
        })();
    if (pick)
      for (const ch of ["facebook", "instagram"])
        if (on(ch) && free(ch) && !used(ch, pick.kind, pick.item.ref)) {
          plan.push({ channel: ch, kind: pick.kind, item: pick.item, at });
          take(ch, pick.kind, pick.item.ref);
        }
  }
  // LinkedIn.
  if (on("linkedin") && (day === "Tue" || day === "Thu")) {
    const at = brussels(d, "08:30");
    if (!slotTaken.has(`linkedin|${at.slice(0, 10)}`)) {
      const carousel = day === "Thu" && weekNo(at) % 2 === 0;
      if (carousel) {
        const four = homes.filter((h) => !used("linkedin", "property", h.ref)).slice(0, 4);
        if (four.length === 4) {
          const ref = four
            .map((h) => h.ref)
            .join("+")
            .slice(0, 200);
          plan.push({
            channel: "linkedin",
            kind: "carousel",
            item: { ref, homes: four, link: four[0].link },
            at,
          });
          four.forEach((h) => take("linkedin", "property", h.ref));
        }
      } else {
        const it = nextItem(
          "linkedin",
          at,
          (x) => x.kind === "guide" || ["invest", "dubai"].includes(x.topic),
        );
        if (it) {
          plan.push({ channel: "linkedin", kind: it.kind, item: it, at });
          take("linkedin", it.kind, it.ref);
        }
      }
    }
  }
  // Google Business.
  if (on("google") && day === "Tue") {
    const at = brussels(d, "10:00");
    if (!slotTaken.has(`google|${at.slice(0, 10)}`)) {
      const it = nextItem("google", at, (x) => x.kind === "guide") ?? nextItem("google", at);
      const pick = it
        ? { kind: it.kind, item: it }
        : (() => {
            const h = nextHome("google");
            return h ? { kind: "property", item: h } : null;
          })();
      if (pick) {
        plan.push({ channel: "google", kind: pick.kind, item: pick.item, at });
        take("google", pick.kind, pick.item.ref);
      }
    }
  }
}
console.log(`${plan.length} post(s) planned for the coming 7 days.`);
if (!plan.length) process.exit(0);

// ── the texts ────────────────────────────────────────────────────────────────────────────

const STYLE = {
  facebook:
    "Facebook: warm and inviting, 2-4 short paragraphs, end with the link on its own line, 0-2 emoji, no hashtags.",
  instagram:
    "Instagram: an engaging first line, 2-3 short paragraphs, 'Link in bio' or 'Meer op gold-estates.com' (links are not clickable), then 6-10 relevant hashtags on the last line (#Dubai #Spanje #CostaBlanca #vastgoed …). No URL.",
  linkedin:
    "LinkedIn: professional and factual, for investors and entrepreneurs, 3-5 short paragraphs with one concrete insight, end with the link. 2-4 hashtags.",
  google:
    "Google Business: short (max 900 characters), factual, no hashtags, no emoji, no phone number; the button links to the page, so do not repeat the URL.",
};
const schema = {
  type: "object",
  properties: { text: { type: "string" } },
  required: ["text"],
  additionalProperties: false,
};

async function write(p) {
  const it = p.item;
  const about =
    p.kind === "carousel"
      ? `A carousel of four homes we offer:\n${it.homes.map((h) => `- ${h.title} (${h.place}, from €${Math.round(h.price).toLocaleString("nl-BE")}${h.beds ? `, ${h.beds} slaapkamers` : ""})`).join("\n")}\nLink: ${it.link.replace(/\/[^/]*$/, "")}`
      : p.kind === "property"
        ? `A home we offer: ${it.title}, ${it.place}, from €${Math.round(it.price).toLocaleString("nl-BE")}${it.beds ? `, ${it.beds} slaapkamers` : ""}${it.m2 ? `, ${Math.round(it.m2)} m²` : ""}. Link: ${it.link}`
        : `A new ${p.kind === "guide" ? "free guide" : "blog article"} on our site: "${it.title}". ${it.excerpt}\nLink: ${it.link}`;
  const msg = await anthropic.messages
    .stream({
      model: MODEL,
      max_tokens: 2000,
      output_config: { effort: "low", format: { type: "json_schema", schema } },
      system: `You write social media posts for Gold Estates, a Belgian-run real estate company that helps Belgian and Dutch buyers buy homes in Spain and Dubai. Write in Dutch that reads well in Flanders and the Netherlands ("je"). No promises of returns, price growth or visas; never mention commissions, promotions or other companies. Only facts given to you.`,
      messages: [{ role: "user", content: `${STYLE[p.channel]}\n\n${about}` }],
    })
    .finalMessage();
  if (msg.stop_reason === "refusal") throw new Error("refusal");
  return JSON.parse(
    msg.content
      .filter((b) => b.type === "text")
      .map((b) => b.text)
      .join(""),
  ).text;
}

const rows = [];
for (const p of plan) {
  try {
    const text = await write(p);
    const it = p.item;
    rows.push({
      channel: p.channel,
      kind: p.kind,
      ref: it.ref,
      title: p.kind === "carousel" ? "Vier woningen uit ons aanbod" : it.title,
      text: text.slice(0, 3000),
      link: it.link,
      images:
        p.kind === "carousel"
          ? it.homes.map((h) => h.image)
          : p.kind === "property"
            ? [it.image]
            : it.images,
      scheduled_at: p.at,
    });
  } catch (err) {
    console.warn(`${p.channel} ${p.item.ref}: no text (${err.message})`);
  }
}
const res = await api({ action: "social_save", dryRun: DRY, rows });
const summary = [`## Social planner${DRY ? " (test: niets verstuurd)" : ""}`, ""];
for (const [i, r] of res.results.entries()) {
  const row = rows[i];
  const line = `- ${row.scheduled_at.slice(0, 16).replace("T", " ")} UTC · ${r.channel} · ${row.title}: ${r.status}${r.error ? ` (${r.error})` : ""}`;
  console.log(line);
  summary.push(line);
}
if (DRY) for (const r of rows.slice(0, 3)) console.log(`\n--- ${r.channel} ---\n${r.text}`);
if (process.env.GITHUB_STEP_SUMMARY)
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary.join("\n") + "\n");
if (res.results.length && res.results.every((r) => r.status === "mislukt")) process.exitCode = 1;
