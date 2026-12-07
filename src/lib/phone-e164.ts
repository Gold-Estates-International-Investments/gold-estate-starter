/**
 * Phone numbers of website leads in E.164 ("+34605900809"), so HighLevel, XMS Messenger and
 * GOAT match the same person instead of making a second contact. The forms have a plain
 * phone field: a number typed without country code gets one from the visitor's country
 * (Cloudflare) or the site language. A number we cannot place is kept as typed.
 */

/** Countries whose national numbers start with a trunk 0 (dropped after the country code). */
const TRUNK: Record<string, string> = {
  BE: "32",
  NL: "31",
  FR: "33",
  DE: "49",
  GB: "44",
  AE: "971",
  CH: "41",
  AT: "43",
};
/** Countries without a trunk 0. */
const PLAIN: Record<string, string> = { ES: "34", PL: "48", LU: "352" };
/** Country codes a number may start with when typed without "+" or "00". */
const CODES = ["971", "352", "32", "31", "33", "34", "49", "48", "44", "41", "43"];

/** The country of a site language (nl-be → BE, fr → FR …). */
function countryOfLanguage(language: string | null | undefined): string | null {
  const l = (language ?? "").toLowerCase();
  if (l === "nl-be" || l === "fr-be") return "BE";
  if (l === "nl") return "NL";
  if (l === "fr") return "FR";
  if (l === "de") return "DE";
  if (l === "es") return "ES";
  if (l === "pl") return "PL";
  return null;
}

export function toE164(
  phone: string | null | undefined,
  hint: { country?: string | null | undefined; language?: string | null | undefined } = {},
): string {
  const raw = (phone ?? "").trim();
  if (!raw) return "";
  const digits = raw.replace(/\D/g, "");
  const ok = (d: string) => d.length >= 8 && d.length <= 15;
  if (raw.startsWith("+")) return ok(digits) ? `+${digits}` : raw;
  if (digits.startsWith("00")) return ok(digits.slice(2)) ? `+${digits.slice(2)}` : raw;
  const ip = (hint.country ?? "").toUpperCase();
  const country = TRUNK[ip] || PLAIN[ip] ? ip : countryOfLanguage(hint.language);
  if (digits.startsWith("0")) {
    // National number with a trunk 0: the visitor's own country (Belgium when unknown).
    const code = TRUNK[country ?? ""] ?? TRUNK[ip] ?? "32";
    const rest = digits.replace(/^0+/, "");
    return ok(code + rest) ? `+${code}${rest}` : raw;
  }
  // Already with a country code, only the "+" missing (e.g. 32470123456, 34605900809).
  if (digits.length >= 11 && CODES.some((c) => digits.startsWith(c))) return `+${digits}`;
  if (digits.length === 9) {
    // Mobile numbers typed without their 0: Belgium 4xx, the Netherlands 6xx.
    if (ip === "BE" && digits.startsWith("4")) return `+32${digits}`;
    if (ip === "NL" && digits.startsWith("6")) return `+31${digits}`;
    if (country === "PL") return `+48${digits}`;
    // Nine digits from 6 to 9 without a 0 is how Spanish numbers are written.
    if (/^[6789]/.test(digits)) return `+34${digits}`;
  }
  const code = PLAIN[country ?? ""] ?? TRUNK[country ?? ""];
  return code && ok(code + digits) ? `+${code}${digits}` : raw;
}
