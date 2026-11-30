#!/usr/bin/env node
/**
 * Other authors for a written market report without researching and writing it again
 * (workflow "Market report authors"): the texts of a Market report run (guides/ and reports/),
 * the authors set anew and names replaced in every text, then translated and stored again
 * (guides.mjs), the landing data saved. Usage: node report-reauthor.mjs <dir> <market> '<json>'
 * json: { "authors": { "tips": { "name", "role" }, … }, "replace": [["old", "new"], …] }
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const [dir, market, raw] = process.argv.slice(2);
const key = { ae: "marktbarometer-dubai", es: "marktbarometer-spanje" }[market];
if (!dir || !key || !raw) throw new Error("Usage: report-reauthor.mjs <dir> <ae|es> '<json>'");
const cfg = JSON.parse(raw);
const swap = (v) =>
  typeof v === "string"
    ? (cfg.replace ?? []).reduce((s, [a, b]) => s.split(a).join(b), v)
    : Array.isArray(v)
      ? v.map(swap)
      : v && typeof v === "object"
        ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, swap(x)]))
        : v;
const guide = swap(JSON.parse(readFileSync(join(dir, "guides", `${key}.json`), "utf8")));
const landing = swap(JSON.parse(readFileSync(join(dir, "reports", `${key}.json`), "utf8")));
landing.mag.authors = { ...landing.mag.authors, ...(cfg.authors ?? {}) };
writeFileSync(join(here, "guides", `${key}.json`), `${JSON.stringify(guide, null, 1)}\n`);
writeFileSync(join(here, "reports", `${key}.json`), `${JSON.stringify(landing, null, 1)}\n`);
const left = (cfg.replace ?? []).filter(([a]) => JSON.stringify([guide, landing]).includes(a));
console.log(`${key}: authors ${JSON.stringify(landing.mag.authors)}`);
if (left.length) throw new Error(`still in the texts: ${left.map(([a]) => a).join(", ")}`);
