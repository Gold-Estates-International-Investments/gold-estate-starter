#!/usr/bin/env node
/** Checks that the models the scripts use answer with structured output (workflow "Model check"). */
import Anthropic from "@anthropic-ai/sdk";
const anthropic = new Anthropic({
  ...(process.env.ANTHROPIC_WORKSPACE_ID
    ? { defaultHeaders: { "anthropic-workspace-id": process.env.ANTHROPIC_WORKSPACE_ID } }
    : {}),
});
const schema = {
  type: "object",
  additionalProperties: false,
  required: ["question"],
  properties: { question: { type: "string" } },
};
let bad = 0;
for (const [model, effort] of [
  ["claude-haiku-5-5", "low"],
  ["claude-sonnet-5-5", "low"],
  ["claude-sonnet-5-5", "medium"],
]) {
  try {
    const msg = await anthropic.messages.create({
      model,
      max_tokens: 2000,
      output_config: { effort, format: { type: "json_schema", schema } },
      messages: [
        {
          role: "user",
          content: "Write one short Dutch question a buyer asks about a villa in Calpe.",
        },
      ],
    });
    const t = msg.content
      .filter((b) => b.type === "text")
      .map((b) => b.text)
      .join("");
    console.log(
      `${model} (${effort}): ok · ${JSON.parse(t).question} · ${msg.usage.input_tokens}/${msg.usage.output_tokens} tokens`,
    );
  } catch (err) {
    bad++;
    console.error(`${model} (${effort}): FAILED ${err.message}`);
  }
}
process.exitCode = bad ? 1 : 0;
