/**
 * The house style of all Gold Estates content (.claude/skills/gold-estates-content/reference/
 * huisstijl.md), for the prompts of the automatic writers: one source, also used by the content
 * skill in Claude Code. Change the style there, and every writer follows.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
let style = "";
try {
  style = readFileSync(
    join(here, "../../.claude/skills/gold-estates-content/reference/huisstijl.md"),
    "utf8",
  );
} catch {
  style = "";
}
export const HOUSE_STYLE = style ? `\n\nHOUSE STYLE (follow it):\n${style}` : "";
