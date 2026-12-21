/**
 * Claude via Bruno's Max subscription instead of the paid API (Bruno, 21 Dec 2026: "alles
 * ombouwen"). When the GitHub secret CLAUDE_CODE_OAUTH_TOKEN is set (made once with
 * `claude setup-token` on Bruno's Mac), every Claude call of the night tasks runs through the
 * Claude Code CLI (`claude -p`) signed in with that subscription token, so it costs nothing
 * extra; it counts towards the plan's usage limits. The GitHub variable LLM_BACKEND=api switches
 * back to the paid API without a code change.
 *
 * trackUsage() (usage.mjs) swaps messages.create / messages.stream / messages.batches of the
 * Anthropic client for the look-alikes below, so the scripts themselves stay unchanged:
 *   - system prompt     → --system-prompt-file (replaces Claude Code's own prompt)
 *   - output_config      → --effort, and format.schema → --json-schema (structured output)
 *   - web_search/fetch   → the CLI's WebSearch / WebFetch tools
 *   - the answer comes back as an Anthropic-shaped message (one text block, stop_reason)
 *   - batches            → the requests run right away (a few at a time); retrieve/results
 *                          serve them from memory in the same run
 * When the plan's usage limit is reached, the run stops cleanly (like the monthly cap): the work
 * saved so far stays, one PMS alert is raised and the rest waits for the next night.
 */
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const PARALLEL = Math.max(1, Number(process.env.CLAUDE_SUBSCRIPTION_PARALLEL) || 3);
const CALL_TIMEOUT_MS = 30 * 60_000;

export function subscriptionOn() {
  return (
    (process.env.CLAUDE_CODE_OAUTH_TOKEN ?? "").length > 20 &&
    (process.env.LLM_BACKEND ?? "").toLowerCase() !== "api"
  );
}

/** Error thrown when the plan's usage limit is reached (handled as a planned stop). */
export class SubscriptionLimit extends Error {
  constructor(detail) {
    super(`Claude subscription limit reached: ${detail}`);
    this.planned = true;
  }
}

/** The subscription token no longer works (expired, revoked, logged out). */
export class SubscriptionAuth extends Error {
  constructor(detail) {
    super(`Claude subscription token not accepted: ${detail}`);
  }
}

const LIMIT_RE =
  /usage limit|limit reached|hit your limit|rate.?limit|resets? (at|in)|weekly limit/i;
const AUTH_RE =
  /invalid (api key|bearer|token|x-api-key)|oauth token|token (has )?expired|authentication|unauthori[sz]ed|\b401\b|please run \/login|not logged in/i;

let cli = null;
function claudeBin() {
  if (cli) return cli;
  try {
    execFileSync("claude", ["--version"], { stdio: "ignore" });
  } catch {
    console.log("Installing Claude Code CLI…");
    execFileSync("npm", ["install", "-g", "--no-audit", "--no-fund", "@anthropic-ai/claude-code"], {
      stdio: "inherit",
    });
  }
  cli = process.env.CLAUDE_BIN || "claude";
  return cli;
}

// A small queue: at most PARALLEL CLI processes at a time.
let running = 0;
const waiting = [];
async function slot(fn) {
  if (running >= PARALLEL) await new Promise((r) => waiting.push(r));
  running++;
  try {
    return await fn();
  } finally {
    running--;
    waiting.shift()?.();
  }
}

const textOf = (content) =>
  typeof content === "string"
    ? content
    : (content ?? [])
        .filter((b) => b && b.type === "text")
        .map((b) => b.text)
        .join("\n\n");

function promptOf(messages) {
  const turns = (messages ?? []).filter((m) => textOf(m.content).trim());
  if (turns.length === 1) return textOf(turns[0].content);
  return turns
    .map(
      (m) =>
        `${m.role === "assistant" ? "ASSISTANT (earlier answer)" : "USER"}:\n${textOf(m.content)}`,
    )
    .join("\n\n---\n\n");
}

function webTools(tools) {
  const names = new Set((tools ?? []).map((t) => t.name));
  const out = [];
  if (names.has("web_search")) out.push("WebSearch");
  if (names.has("web_fetch")) out.push("WebFetch");
  return out;
}

/** One Claude call through the CLI; returns an Anthropic-shaped message. */
export async function callSubscription(body) {
  return slot(async () => {
    const dir = mkdtempSync(join(tmpdir(), "abo-"));
    try {
      const system = textOf(body.system);
      const args = [
        "-p",
        "--output-format",
        "json",
        "--model",
        body.model,
        "--no-session-persistence",
        "--strict-mcp-config",
      ];
      if (system.trim()) {
        writeFileSync(join(dir, "system.txt"), system);
        args.push("--system-prompt-file", join(dir, "system.txt"));
      }
      const effort = body.output_config?.effort;
      if (effort) args.push("--effort", effort);
      const schema = body.output_config?.format?.schema;
      if (schema) args.push("--json-schema", JSON.stringify(schema));
      const tools = webTools(body.tools);
      args.push("--tools", tools.join(","));
      if (tools.length) args.push("--allowedTools", ...tools);

      // The subscription token only: with an API key in the environment the CLI would bill it.
      const env = { ...process.env };
      delete env.ANTHROPIC_API_KEY;
      delete env.ANTHROPIC_AUTH_TOKEN;

      const out = await new Promise((resolve, reject) => {
        const child = spawn(claudeBin(), args, { cwd: dir, env, stdio: ["pipe", "pipe", "pipe"] });
        let stdout = "";
        let stderr = "";
        const timer = setTimeout(() => child.kill("SIGTERM"), CALL_TIMEOUT_MS);
        child.stdout.on("data", (d) => (stdout += d));
        child.stderr.on("data", (d) => (stderr += d));
        child.on("error", reject);
        child.on("close", (code) => {
          clearTimeout(timer);
          resolve({ code, stdout, stderr });
        });
        child.stdin.end(promptOf(body.messages));
      });

      let res = null;
      try {
        res = JSON.parse(out.stdout.trim().split("\n").filter(Boolean).at(-1) ?? "");
      } catch {
        /* not JSON: handled below */
      }
      const said = `${res?.result ?? ""} ${out.stderr}`.trim();
      if (!res || res.is_error || out.code !== 0) {
        if (LIMIT_RE.test(said)) throw new SubscriptionLimit(said.slice(0, 200));
        if (AUTH_RE.test(said)) throw new SubscriptionAuth(said.slice(0, 200));
        const err = new Error(
          `claude -p failed (${res?.subtype ?? `exit ${out.code}`}): ${said.slice(0, 500)}`,
        );
        if (res?.subtype === "error_max_turns") err.stop_reason = "max_tokens";
        throw err;
      }
      const text =
        schema && res.structured_output !== undefined
          ? JSON.stringify(res.structured_output)
          : String(res.result ?? "");
      const u = res.usage ?? {};
      return {
        id: res.session_id ?? `abo_${Date.now()}`,
        type: "message",
        role: "assistant",
        model: `subscription:${body.model}`,
        content: [{ type: "text", text }],
        stop_reason: "end_turn",
        usage: {
          input_tokens: (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0),
          output_tokens: u.output_tokens ?? 0,
        },
      };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
}

/** A stream look-alike: only finalMessage() and on("finalMessage") are used by the scripts. */
export function streamSubscription(body, onDone) {
  const p = callSubscription(body).then((msg) => {
    onDone?.(msg);
    for (const cb of listeners) cb(msg);
    return msg;
  });
  p.catch(() => {});
  const listeners = [];
  const s = {
    finalMessage: () => p,
    on(event, cb) {
      if (event === "finalMessage") listeners.push(cb);
      return s;
    },
  };
  return s;
}

/**
 * Batches without the Batch API: create() runs every request now (a few at a time) and keeps
 * the results for retrieve()/results() in this run. After the usage limit, the remaining
 * requests are "canceled" (rewrite.mjs marks those homes failed, so the next night retries them).
 */
export function batchesSubscription(beforeEach) {
  const store = new Map();
  const view = (id) => {
    const results = store.get(id) ?? [];
    const count = (t) => results.filter((r) => r.result.type === t).length;
    return {
      id,
      processing_status: "ended",
      created_at: new Date().toISOString(),
      request_counts: {
        processing: 0,
        succeeded: count("succeeded"),
        errored: count("errored"),
        canceled: count("canceled"),
        expired: 0,
      },
    };
  };
  return {
    async create({ requests }) {
      const id = `abo_${Date.now()}`;
      let stopped = null;
      let done = 0;
      const results = await Promise.all(
        requests.map(async (r) => {
          if (stopped) return { custom_id: r.custom_id, result: { type: "canceled" } };
          try {
            beforeEach?.();
            const message = await callSubscription(r.params);
            if (++done % 10 === 0) console.log(`  subscription batch: ${done}/${requests.length}`);
            return { custom_id: r.custom_id, result: { type: "succeeded", message } };
          } catch (err) {
            if (err.planned) stopped ??= err;
            else console.warn(`  ${r.custom_id}: ${err.message}`);
            return {
              custom_id: r.custom_id,
              result: {
                type: err.planned ? "canceled" : "errored",
                error: { message: err.message },
              },
            };
          }
        }),
      );
      store.set(id, results);
      if (stopped) console.log(`  subscription batch stopped early: ${stopped.message}`);
      return view(id);
    },
    async retrieve(id) {
      return view(id);
    },
    async results(id) {
      const list = store.get(id) ?? [];
      return (async function* () {
        yield* list;
      })();
    },
  };
}
