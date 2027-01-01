/**
 * Last check on the text of an automatic post before it goes to HighLevel (Bruno, 1 Jan 2027: a
 * note "Opmerking voor de beheerder: zet deze link in de bio" was published on Instagram).
 * Notes to whoever posts are cut out; a text that is still not clean is refused, and the planner
 * writes a new one the next night.
 */
const NOTE =
  /\b(opmerking|noot|notitie|instructie|note|reminder)\s+(voor|aan|to|for)\s+(de|het|the|our|onze)?\s*\p{L}+|\b(interne?|internal) (opmerking|notitie|note)\b|^\W*(opmerking|notitie|note)\s*:|\b(zet|plaats|put|add) (deze|this)\b[^\n]{0,40}\blink in\b|\binstagram-links\b|\(met tracking\)/iu;

/** The text without notes, or null when it can't be published as it is. */
export function cleanPostText(channel: string, text: string, link: string): string | null {
  const clean = text
    .split(/\n\s*\n|^[ \t]*[-–—*_=]{3,}[ \t]*$/m)
    .map((block) => block.trim())
    .filter((block) => block && !NOTE.test(block))
    .join("\n\n");
  if (clean.length < 40) return null;
  // Links are not clickable on Instagram; elsewhere only the post's own link belongs in the text.
  const rest = channel === "instagram" ? clean : clean.replaceAll(link, "");
  return /https?:\/\/|\butm_/i.test(rest) ? null : clean;
}
