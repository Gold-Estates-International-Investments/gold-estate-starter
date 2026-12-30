/**
 * Phone numbers of website leads in E.164 ("+34605900809"), so HighLevel, XMS Messenger and
 * GOAT match the same person instead of making a second contact. HighLevel puts +32 in front of
 * every number without "+", so a number must never leave here without one when we can tell.
 *
 * The forms have a plain phone field. The country follows from the digits and the length of the
 * number (src/lib/phone-countries.ts), together with the visitor's country (Cloudflare) and the
 * site language. When those do not settle it, `sure` is false and the form asks for the country
 * code (src/lib/phone-ask.ts).
 */
import { PHONE_COUNTRIES, phoneCountry, type PhoneCountry } from "./phone-countries.ts";

export interface PhoneHint {
  country?: string | null | undefined;
  language?: string | null | undefined;
}

const ALL = Object.values(PHONE_COUNTRIES);
const ES = PHONE_COUNTRIES["ES"]!;

/** The country of a site language (nl-be → BE, fr → FR …). */
function languageCountry(language: string | null | undefined): PhoneCountry | undefined {
  const l = (language ?? "").toLowerCase();
  if (l === "nl-be" || l === "fr-be") return PHONE_COUNTRIES["BE"];
  return /^(nl|fr|de|es|pl)$/.test(l) ? PHONE_COUNTRIES[l.toUpperCase()] : undefined;
}

/** The number in E.164 when it has the shape of this country, with or without its trunk 0. */
function fit(
  country: PhoneCountry | undefined,
  digits: string,
  kind: "mobile" | "any" = "any",
): string | null {
  if (!country) return null;
  for (const trunk of ["", ...country.trunks]) {
    const national = digits.slice(trunk.length);
    if (digits.startsWith(trunk) && country[kind].test(national))
      return `+${country.code}${national}`;
  }
  return null;
}

/** The same for digits that start with the calling code ("40712345678", "32 (0)470 …"). */
const fitFull = (country: PhoneCountry | undefined, digits: string, kind: "mobile" | "any") =>
  country && digits.startsWith(country.code)
    ? fit(country, digits.slice(country.code.length), kind)
    : null;

const first = <T>(list: T[], find: (item: T) => string | null): string | null => {
  for (const item of list) {
    const hit = find(item);
    if (hit) return hit;
  }
  return null;
};

/**
 * A number nobody can have ("00000000", "00123456"). The form asks once to check it
 * (phone-ask.ts); sent again, the lead goes through, because an e-mail still reaches it.
 */
export function isImpossiblePhone(phone: string | null | undefined): boolean {
  const digits = (phone ?? "").replace(/\D/g, "").replace(/^00/, "");
  return digits.length < 8 || digits.length > 15 || /^(\d)\1+$/.test(digits) || /0{7}/.test(digits);
}

/**
 * The number for HighLevel: empty when nobody can have it. HighLevel finds a contact by e-mail or
 * phone, so two people who both typed "00000000" would overwrite each other (30 Dec 2026). The
 * typed number stays in the note.
 */
export function phoneForCrm(phone: string | null | undefined): string {
  return isImpossiblePhone(phone) ? "" : (phone ?? "");
}

export function placePhone(
  phone: string | null | undefined,
  hint: PhoneHint = {},
): { phone: string; sure: boolean } {
  const raw = (phone ?? "").trim();
  const digits = raw.replace(/\D/g, "");
  const ok = (d: string) => d.length >= 8 && d.length <= 15;
  const sure = (e164: string) => ({ phone: e164, sure: true });
  const unsure = (value: string) => ({ phone: value, sure: false });
  if (!raw) return unsure("");

  // Typed with the country code. "+0470…" is a national number all the same.
  const full = digits.startsWith("00") ? digits.slice(2) : digits;
  if (digits.startsWith("00") || (raw.startsWith("+") && !digits.startsWith("0"))) {
    if (!ok(full)) return unsure(raw);
    const known = ALL.filter((x) => full.startsWith(x.code));
    const hit = first(known, (x) => fitFull(x, full, "any"));
    // A country outside our list (+1, +212 …): the visitor chose the code, so keep it.
    return hit ? sure(hit) : { phone: `+${full}`, sure: !known.length };
  }

  const own = phoneCountry(hint.country);
  const spoken = languageCountry(hint.language);
  const { BE, NL } = PHONE_COUNTRIES;

  if (digits.startsWith("0")) {
    // National number: the visitor's own country first, then a mobile number of the language's
    // country, Belgium or the Netherlands (a Belgian on holiday in Spain).
    const hit =
      fit(own, digits) ??
      first([spoken, BE, NL], (x) => fit(x, digits, "mobile")) ??
      fit(spoken, digits);
    if (hit) return sure(hit);
    const guess = [own, spoken, BE].find((x) => x?.trunks.includes("0"))!;
    const rest = digits.replace(/^0+/, "");
    return unsure(ok(guess.code + rest) ? `+${guess.code}${rest}` : raw);
  }

  const hit =
    // A mobile number without its 0, or of a country that has none.
    fit(own, digits, "mobile") ??
    // With the country code, only the "+" missing (32470123456, 40712345678).
    fitFull(own, digits, "any") ??
    (digits.length >= 11
      ? (first(ALL, (x) => fitFull(x, digits, "mobile")) ??
        first(ALL, (x) => fitFull(x, digits, "any")))
      : null) ??
    // Polish and Spanish numbers never have a 0, so nine digits are complete.
    (spoken && !spoken.trunks.length ? fit(spoken, digits) : null) ??
    // Nine digits from 6 or 7 without a 0 is how Spanish mobile numbers are written.
    fit(ES, digits, "mobile") ??
    fit(own, digits);
  if (hit) return sure(hit);
  // Longer than any national number: a country code in front would only make it worse.
  if (digits.length >= 11) return unsure(raw);
  const guess = /^[89]\d{8}$/.test(digits) ? ES : (own ?? spoken);
  return unsure(guess && ok(guess.code + digits) ? `+${guess.code}${digits}` : raw);
}

export const toE164 = (phone: string | null | undefined, hint: PhoneHint = {}): string =>
  placePhone(phone, hint).phone;
