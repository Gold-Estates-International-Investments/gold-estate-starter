/**
 * Server side of the chat on the Pure Sea page (src/components/landing/pure-sea-talk.tsx). Claude
 * answers from the facts in pure-sea-assistant.ts. What it may cost is fixed: a budget per day
 * for all visitors together (counted in api_usage, PMS → Kosten) and a limit per visitor
 * (form_submissions, with its own hash so chat messages never count as sent forms). Over a
 * limit, without a key or with a failing database it answers "unavailable", and the chat goes on
 * with prepared answers (pure-sea-script.ts).
 */
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod/v4";
import { checkVisitor, visitorKey } from "./bot-guard.server";
import { runInBackground } from "./background.server";
import { ASSISTANT_SYSTEM, assistantContext, type AssistantAnswer } from "./pure-sea-assistant";

const MODEL = "claude-opus-5-6";
/** Dollars per million tokens of MODEL. */
const PRICE = { input: 4, cacheWrite: 5, cacheRead: 0.2, output: 20 };
const TASK = "chat-pure-sea";
/** All visitors together, per day (UTC). At most $31 in a month. */
const DAY_BUDGET_USD = 1;
/**
 * Messages per internet address: normal use, and when Cloudflare could not confirm a person.
 * Phones and offices share an address, so this is for several visitors; the day budget caps cost.
 */
const PER_DAY = { person: 80, unsure: 40 };
const PASS_MS = 2 * 3600_000;

const Output = z.object({
  reply: z.string(),
  choices: z.array(z.string()),
  show: z.enum(["none", "contact", "dossier"]),
});

export interface ChatInput {
  messages: { role: "user" | "assistant"; text: string }[];
  lang: "nl" | "en";
  style?: string | undefined;
  token?: string | undefined;
  pass?: string | undefined;
}
export type ChatResult =
  | { ok: true; answer: AssistantAnswer; pass: string | null }
  | { ok: false; reason: "unavailable" | "limit" };

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
}

async function sign(text: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(process.env["TURNSTILE_SECRET_KEY"] ?? "ge-chat"),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text));
  return [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** A Turnstile token works once; this pass spares the visitor a check on every message. */
async function newPass(visitor: string) {
  const until = Date.now() + PASS_MS;
  return `${until}.${await sign(`${until}:${visitor}`)}`;
}
async function validPass(pass: string | undefined, visitor: string) {
  const [until = "", mac] = (pass ?? "").split(".");
  return Number(until) > Date.now() && mac === (await sign(`${until}:${visitor}`));
}

/** What the chat cost today and how often this visitor wrote. Throws when it cannot count. */
async function used(visitor: string) {
  const db = await admin();
  const today = `${new Date().toISOString().slice(0, 10)}T00:00:00Z`;
  const [cost, mine] = await Promise.all([
    db.from("api_usage").select("cost_usd").eq("task", TASK).gte("at", today).limit(1000),
    db
      .from("form_submissions")
      .select("id", { count: "exact", head: true })
      .eq("ip_hash", visitor)
      .gte("created_at", new Date(Date.now() - 24 * 3600_000).toISOString()),
  ]);
  if (cost.error) throw cost.error;
  if (mine.error) throw mine.error;
  return {
    usd: ((cost.data ?? []) as { cost_usd: number | string }[]).reduce(
      (sum, r) => sum + Number(r.cost_usd),
      0,
    ),
    messages: mine.count ?? 0,
  };
}

export async function answerChat(input: ChatInput): Promise<ChatResult> {
  const key = process.env["ANTHROPIC_API_KEY"];
  if (!key) {
    console.warn("site-chat: ANTHROPIC_API_KEY not set");
    return { ok: false, reason: "unavailable" };
  }
  try {
    const visitor = await visitorKey("chat");
    const passed = await validPass(input.pass, visitor);
    const [human, today] = await Promise.all([
      passed ? true : checkVisitor(input.token),
      used(visitor),
    ]);
    if (today.usd >= DAY_BUDGET_USD) return { ok: false, reason: "unavailable" };
    if (today.messages >= (human === false ? PER_DAY.unsure : PER_DAY.person))
      return { ok: false, reason: "limit" };

    const db = await admin();
    // Counted before the answer, so messages sent side by side count too.
    const counted = await db.from("form_submissions").insert({ form: "chat", ip_hash: visitor });
    if (counted.error) throw counted.error;

    const client = new Anthropic({
      apiKey: key,
      timeout: 25_000,
      maxRetries: 1,
      // A key for the whole organization must name the workspace, or every call is refused.
      ...(process.env["ANTHROPIC_WORKSPACE_ID"]
        ? { defaultHeaders: { "anthropic-workspace-id": process.env["ANTHROPIC_WORKSPACE_ID"] } }
        : {}),
    });
    // The conversation must open with the visitor; our own first question goes in front of it.
    const [opening, ...rest] = input.messages;
    const messages = opening?.role === "assistant" ? rest : input.messages;
    const response = await client.beta.messages.parse({
      model: MODEL,
      max_tokens: 1500,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: zodOutputFormat(Output) },
      system: [
        { type: "text", text: ASSISTANT_SYSTEM, cache_control: { type: "ephemeral" } },
        {
          type: "text",
          text: [
            assistantContext(
              input.lang,
              input.style,
              input.messages.filter((m) => m.role === "user").length,
            ),
            opening?.role === "assistant" ? `You opened the chat with: "${opening.text}"` : "",
          ]
            .filter(Boolean)
            .join("\n"),
        },
      ],
      messages: messages.map((m) => ({ role: m.role, content: m.text })),
    });
    const u = response.usage;
    const write = u.cache_creation_input_tokens ?? 0;
    const read = u.cache_read_input_tokens ?? 0;
    runInBackground("chat usage", async () => {
      const { error } = await db.from("api_usage").insert({
        task: TASK,
        model: MODEL,
        calls: 1,
        input_tokens: u.input_tokens + write,
        output_tokens: u.output_tokens,
        cache_read_tokens: read,
        cost_usd:
          (u.input_tokens * PRICE.input +
            write * PRICE.cacheWrite +
            read * PRICE.cacheRead +
            u.output_tokens * PRICE.output) /
          1e6,
      });
      if (error) throw error;
    });
    const out = response.stop_reason === "end_turn" ? response.parsed_output : null;
    if (!out?.reply.trim()) return { ok: false, reason: "unavailable" };
    return {
      ok: true,
      answer: { ...out, choices: out.choices.slice(0, 3) },
      pass: human && !passed ? await newPass(visitor) : null,
    };
  } catch (err) {
    console.error("site-chat: no answer", err);
    return { ok: false, reason: "unavailable" };
  }
}
