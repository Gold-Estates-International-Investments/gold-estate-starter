#!/usr/bin/env node
/**
 * Quality test before translations move to OpenRouter (cost plan, 17 Dec 2026): translates one
 * existing guide (guides/<key>.json, Dutch source) into the given languages with each model and
 * writes the results to translate-test/<model>/<lang>.json with the cost per call. Stores
 * nothing in the PMS. Compare with the Claude translation already on the site.
 *   OPENROUTER_API_KEY=… node translate-test.mjs buying-in-spain fr,en "google/x,deepseek/y"
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { openrouterCall } from "./translator.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const [key, langArg = "fr,en", modelArg = ""] = process.argv.slice(2);
if (!key || !modelArg) throw new Error("Usage: node translate-test.mjs <guide-key> <langs> <models>");
const LANGS = { fr: "French", en: "English", de: "German", es: "Spanish", pl: "Polish", nl: "Dutch (Netherlands)" };
const src = JSON.parse(readFileSync(join(here, "guides", `${key}.json`), "utf8")).nl;
const schema = {
  type: "object",
  properties: {
    title: { type: "string" },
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
  required: ["title", "excerpt", "seo_title", "seo_description", "html", "faq"],
  additionalProperties: false,
};
const system = `You translate guides for the website of Gold Estates, a Belgian-run real estate company (Spain and Dubai). Translate faithfully and naturally, as a native writer would; keep the friendly, expert tone. Keep every fact, number and name exactly. Keep the HTML structure and tags exactly; translate only the text; keep href values unchanged. Spanish and Emirati legal terms (NIE, escritura, arras, nota simple, ITP, IVA, AJD, IBI, plusvalía, Oqood, DLD, RERA) stay as they are. seo_title max 60 characters; seo_description max 155. Never mention competitors, commissions or promotions.`;
const input = { title: src.title, excerpt: src.excerpt, seo_title: src.seo_title, seo_description: src.seo_description, html: src.html, faq: src.faq };

for (const model of modelArg.split(",").map((m) => m.trim()).filter(Boolean)) {
  for (const lang of langArg.split(",")) {
    const t0 = Date.now();
    try {
      const msg = await openrouterCall(
        {
          max_tokens: 32000,
          output_config: { format: { type: "json_schema", schema } },
          system,
          messages: [{ role: "user", content: `Translate this guide from Dutch into ${LANGS[lang]}.\n\nSOURCE (JSON):\n${JSON.stringify(input, null, 1)}` }],
        },
        model,
      );
      const out = JSON.parse(msg.content[0].text);
      const checks = [];
      if (out.faq.length !== src.faq.length) checks.push(`faq ${out.faq.length}/${src.faq.length}`);
      const tags = (h) => (h.match(/<[a-z0-9]+/g) ?? []).join(",");
      if (tags(out.html) !== tags(src.html)) checks.push("html tags differ");
      const nums = (h) => (h.match(/\d+/g) ?? []).length;
      if (Math.abs(nums(out.html) - nums(src.html)) > 3) checks.push(`numbers ${nums(out.html)}/${nums(src.html)}`);
      const dir = join(here, "translate-test", model.replace(/[^a-z0-9.-]+/gi, "_"));
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, `${lang}.json`), JSON.stringify(out, null, 1));
      console.log(`${model} ${lang}: ${((Date.now() - t0) / 1000).toFixed(0)} s, ${msg.usage.input_tokens}+${msg.usage.output_tokens} tokens, checks: ${checks.join("; ") || "ok"}`);
    } catch (err) {
      console.log(`${model} ${lang}: FAILED ${err.message}`);
    }
  }
}
