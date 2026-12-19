/**
 * Translations through OpenRouter (cost plan, Bruno 17 Dec 2026): bulk translation work can run
 * on a cheaper model than Claude. Opt-in per run with two settings:
 *   OPENROUTER_API_KEY   GitHub secret (OpenRouter → Keys)
 *   LLM_TRANSLATOR       GitHub variable, an OpenRouter model id (e.g. "google/gemini-…-flash")
 * Without both, every translation stays on Claude exactly as before.
 *
 *   import { translatorFor } from "./translator.mjs";
 *   const tr = translatorFor(anthropic);
 *   const msg = await tr.stream({ model, max_tokens, output_config, system, messages }).finalMessage();
 *
 * The call takes the same body as anthropic.messages.stream and returns a message in the same
 * shape (content[].text, stop_reason, usage), so the scripts read it unchanged. The JSON schema
 * in output_config.format is passed on as response_format. The cost OpenRouter reports is
 * counted in PMS → Kosten under the running task (and so in the monthly cap of usage.mjs).
 */
import { addUsage, checkCap, currentTask } from "./usage.mjs";

const KEY = process.env.OPENROUTER_API_KEY ?? "";
const MODEL = (process.env.LLM_TRANSLATOR ?? "").trim();
export const OPENROUTER_ON = KEY.length > 10 && MODEL.length > 3;

async function openrouter(body, model = MODEL) {
  checkCap();
  const schema = body.output_config?.format?.schema;
  const messages = [
    ...(body.system
      ? [{ role: "system", content: typeof body.system === "string" ? body.system : body.system.map((b) => b.text).join("\n") }]
      : []),
    ...body.messages.map((m) => ({
      role: m.role,
      content: typeof m.content === "string" ? m.content : m.content.map((b) => b.text ?? "").join(""),
    })),
  ];
  let last;
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${KEY}`,
        "Content-Type": "application/json",
        "X-Title": "Gold Estates PMS",
      },
      body: JSON.stringify({
        model,
        messages,
        max_tokens: Math.min(body.max_tokens ?? 32000, 64000),
        usage: { include: true },
        ...(schema
          ? {
              response_format: {
                type: "json_schema",
                json_schema: { name: "result", strict: true, schema },
              },
            }
          : {}),
      }),
    });
    if (res.ok) {
      const j = await res.json();
      const choice = j.choices?.[0];
      const text = choice?.message?.content ?? "";
      const u = j.usage ?? {};
      addUsage(currentTask(), `openrouter:${j.model ?? model}`, null, {
        cost: Number(u.cost ?? 0),
        inputTokens: u.prompt_tokens ?? 0,
        outputTokens: u.completion_tokens ?? 0,
      });
      const finish = choice?.finish_reason;
      return {
        model: j.model ?? model,
        content: [{ type: "text", text }],
        stop_reason: finish === "length" ? "max_tokens" : "end_turn",
        usage: { input_tokens: u.prompt_tokens ?? 0, output_tokens: u.completion_tokens ?? 0 },
      };
    }
    last = `${res.status} ${(await res.text()).slice(0, 300)}`;
    if (res.status < 500 && res.status !== 429) break;
    await new Promise((r) => setTimeout(r, 5000 * (attempt + 1)));
  }
  throw new Error(`OpenRouter: ${last}`);
}

/** messages.stream / messages.create look-alike: OpenRouter when switched on, else Claude. */
export function translatorFor(anthropic) {
  if (!OPENROUTER_ON) return anthropic.messages;
  console.log(`Translations via OpenRouter: ${MODEL}`);
  return {
    stream: (body) => {
      const p = openrouter(body);
      return { finalMessage: () => p };
    },
    create: (body) => openrouter(body),
  };
}

/** For the quality test: one call on a named model. */
export const openrouterCall = (body, model) => openrouter(body, model);
