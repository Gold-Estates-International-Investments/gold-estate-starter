/**
 * Phone number shapes of every European country (and the UAE), to recognise the country of a
 * number from its digits and length (src/lib/phone-e164.ts). Based on the public numbering
 * plans as in Google's libphonenumber, but looser: new mobile ranges must keep working.
 */
export interface PhoneCountry {
  /** Calling code. */
  code: string;
  /** What people type before the national number at home ("0"), dropped after the calling code. */
  trunks: string[];
  /** Mobile numbers, without trunk. */
  mobile: RegExp;
  /** Any number, without trunk. */
  any: RegExp;
}

const c = (code: string, trunk: string, mobile: string, any: string): PhoneCountry => ({
  code,
  trunks: trunk ? trunk.split("|") : [],
  mobile: new RegExp(`^(?:${mobile})$`),
  any: new RegExp(`^(?:${mobile}|${any})$`),
});

export const PHONE_COUNTRIES: Record<string, PhoneCountry> = {
  BE: c("32", "0", "4[5-9]\\d{7}", "4\\d{8}|[1-9]\\d{7}"),
  NL: c("31", "0", "6\\d{8}|970\\d{8}", "[1-578]\\d{8}"),
  LU: c("352", "", "6\\d{8}", "[2-9]\\d{4,9}"),
  FR: c("33", "0", "[67]\\d{8}", "[1-9]\\d{8}"),
  MC: c("377", "0", "4\\d{7}|6\\d{8}", "[89]\\d{7}"),
  DE: c("49", "0", "1[5-7]\\d{8,9}", "[2-9]\\d{5,11}"),
  AT: c("43", "0", "6[5-9]\\d{7,10}", "[1-9]\\d{5,11}"),
  CH: c("41", "0", "7\\d{8}", "[2-9]\\d{8}"),
  LI: c("423", "0", "6\\d{8}|7\\d{6}", "[238]\\d{6}"),
  GB: c("44", "0", "7\\d{9}", "[1-389]\\d{9}|1\\d{8}"),
  IE: c("353", "0", "8\\d{8}", "[1-9]\\d{6,8}"),
  ES: c("34", "", "[67]\\d{8}", "[89]\\d{8}"),
  PT: c("351", "", "9\\d{8}", "[23678]\\d{8}"),
  AD: c("376", "", "[36]\\d{5}|6\\d{8}", "[5789]\\d{5}"),
  GI: c("350", "", "[56]\\d{7}", "2\\d{7}"),
  // Italian landlines keep their 0 after the calling code.
  IT: c("39", "", "3\\d{8,9}", "0\\d{5,10}"),
  SM: c("378", "", "6\\d{7}", "0549\\d{6}|5\\d{7}"),
  MT: c("356", "", "[79]\\d{7}", "[2358]\\d{7}"),
  GR: c("30", "", "6\\d{9}", "[2789]\\d{9}"),
  CY: c("357", "", "9\\d{7}", "[2578]\\d{7}"),
  PL: c("48", "", "[45678]\\d{8}", "[1-9]\\d{8}"),
  CZ: c("420", "", "[67]\\d{8}", "[2-59]\\d{8}"),
  SK: c("421", "0", "9\\d{8}", "[2-8]\\d{8}"),
  HU: c("36", "06", "(?:[257]0|3[01])\\d{7}", "[1-9]\\d{7}"),
  RO: c("40", "0", "7\\d{8}", "[2389]\\d{8}"),
  BG: c("359", "0", "8[7-9]\\d{7}|98\\d{7}", "[2-9]\\d{6,7}"),
  SI: c("386", "0", "(?:[37][01]|4[01]|51|6[4589])\\d{6}", "[1-7]\\d{7}"),
  HR: c("385", "0", "9\\d{7,8}", "[1-8]\\d{7}"),
  BA: c("387", "0", "6\\d{7,8}", "[3-5]\\d{7}"),
  RS: c("381", "0", "6\\d{7,8}", "[1-37]\\d{6,8}"),
  ME: c("382", "0", "6\\d{7}", "[2-578]\\d{7}"),
  MK: c("389", "0", "7\\d{7}", "[2-58]\\d{7}"),
  AL: c("355", "0", "6\\d{8}", "[2-58]\\d{7}"),
  XK: c("383", "0", "4[3-9]\\d{6}", "[23]\\d{7}"),
  // Denmark uses the same numbers for mobile phones and landlines.
  DK: c("45", "", "[2-9]\\d{7}", "[2-9]\\d{7}"),
  SE: c("46", "0", "7\\d{8}", "[1-9]\\d{6,8}"),
  NO: c("47", "", "[49]\\d{7}", "[2-8]\\d{7}"),
  FI: c("358", "0", "(?:4\\d|50)\\d{5,8}", "[1-9]\\d{4,9}"),
  IS: c("354", "", "[678]\\d{6}", "[459]\\d{6}"),
  FO: c("298", "", "[2579]\\d{5}", "[3468]\\d{5}"),
  EE: c("372", "", "5\\d{6,7}|8[1-4]\\d{6}", "[3-7]\\d{6}"),
  LV: c("371", "", "2\\d{7}", "[6-9]\\d{7}"),
  LT: c("370", "0|8", "6\\d{7}", "[3-57-9]\\d{7}"),
  BY: c("375", "80", "(?:25|29|33|44)\\d{7}", "[12]\\d{8}"),
  UA: c("380", "0", "(?:39|50|6[3678]|7[1-7]|9[1-9])\\d{7}", "[3-9]\\d{8}"),
  MD: c("373", "0", "[67]\\d{7}", "[2-59]\\d{7}"),
  RU: c("7", "8", "9\\d{9}", "[3478]\\d{9}"),
  TR: c("90", "0", "5\\d{9}", "[2-4]\\d{9}"),
  GE: c("995", "0", "5\\d{8}", "[347]\\d{8}"),
  AM: c("374", "0", "(?:33|4[1-9]|55|77|88|9\\d)\\d{6}", "[1-3]\\d{7}"),
  AZ: c("994", "0", "(?:10|4[04]|5\\d|60|7[07]|99)\\d{7}", "[1-3]\\d{8}"),
  AE: c("971", "0", "5\\d{8}", "[2-79]\\d{7}"),
};

/** Territories that share the numbers of another country. */
const SHARED: Record<string, string> = {
  GG: "GB",
  JE: "GB",
  IM: "GB",
  VA: "IT",
  AX: "FI",
  SJ: "NO",
};

/** The number plan of a country code of Cloudflare (from the visitor's IP), when we know it. */
export function phoneCountry(iso: string | null | undefined): PhoneCountry | undefined {
  const key = (iso ?? "").toUpperCase();
  return PHONE_COUNTRIES[SHARED[key] ?? key];
}
