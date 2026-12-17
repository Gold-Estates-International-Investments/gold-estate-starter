/**
 * Required fields of the application page /aanmelden/<token>, shared by the page (checks each
 * step before "Volgende") and the server (checks everything again on submit).
 * No server imports here: this file is bundled for the browser.
 */

export const OWN_DOMAINS = ["gold-estates.be", "gold-estates.com", "gold-estates.nl"];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

type DraftLike = Record<string, unknown>;

/** Which step holds each field (0 Over jou, 1 Adres, 2 Werk, 3 Statuut, 4 Versturen). */
export const FIELD_STEP: Record<string, number> = {
  firstName: 0,
  lastName: 0,
  email: 0,
  phone: 0,
  nationality: 0,
  nativeLanguage: 0,
  street: 1,
  postalCode: 1,
  city: 1,
  province: 1,
  country: 1,
  desiredRole: 2,
  regions: 2,
  currentJob: 2,
  experience: 2,
  linkedin: 2,
  instagram: 2,
  facebook: 2,
  worksVia: 3,
  companyName: 3,
  companyForm: 3,
  companyRole: 3,
  vat: 3,
  companyStreet: 3,
  companyPostalCode: 3,
  companyCity: 3,
  companyProvince: 3,
  companyCountry: 3,
  consent: 4,
};

const str = (d: DraftLike, k: string) => String(d[k] ?? "").trim();

/** All missing or invalid fields, with the message the page shows. */
export function missingFields(d: DraftLike): Record<string, string> {
  const errors: Record<string, string> = {};
  const need: Array<[string, string]> = [
    ["firstName", "Vul je voornaam in."],
    ["lastName", "Vul je achternaam in."],
    ["email", "Vul je privé e-mailadres in."],
    ["phone", "Vul je gsm-nummer in."],
    ["nationality", "Vul je nationaliteit in."],
    ["nativeLanguage", "Kies je moedertaal."],
    ["street", "Vul je straat en nummer in."],
    ["postalCode", "Vul je postcode in."],
    ["city", "Vul je woonplaats in."],
    ["province", "Vul je provincie in."],
    ["country", "Vul je land in."],
    ["desiredRole", "Kies voor welke functie je komt."],
    ["currentJob", "Vul je huidige of laatste functie in."],
    ["experience", "Vertel kort over je ervaring."],
    ["linkedin", "Geef de link naar je LinkedIn-profiel."],
    ["instagram", "Geef je Instagram (link of @naam)."],
    ["facebook", "Geef de link naar je Facebook-profiel."],
    ["worksVia", "Kies hoe je zou werken."],
  ];
  for (const [k, msg] of need) if (!str(d, k)) errors[k] = msg;
  if (!Array.isArray(d["regions"]) || d["regions"].length === 0)
    errors["regions"] = "Kies minstens één regio.";

  const email = str(d, "email");
  if (email && !EMAIL_RE.test(email)) errors["email"] = "Dit e-mailadres lijkt niet te kloppen.";
  if (email && OWN_DOMAINS.includes(email.split("@")[1]?.toLowerCase() ?? ""))
    errors["email"] = "Geef je privéadres, niet een adres van Gold Estates.";
  const phone = str(d, "phone");
  if (phone && phone.replace(/\D/g, "").length < 8)
    errors["phone"] = "Geef je volledige gsm-nummer, met landcode (bv. +32).";

  const via = str(d, "worksVia");
  if (via === "zelfstandige" && !str(d, "vat")) errors["vat"] = "Vul je btw-nummer in.";
  if (via === "vennootschap") {
    const company: Array<[string, string]> = [
      ["companyName", "Vul de naam van je vennootschap in."],
      ["companyForm", "Kies de rechtsvorm."],
      ["companyRole", "Vul je functie in de vennootschap in (bv. zaakvoerder)."],
      ["vat", "Vul het btw-nummer in."],
      ["companyStreet", "Vul straat en nummer van de zetel in."],
      ["companyPostalCode", "Vul de postcode van de zetel in."],
      ["companyCity", "Vul de plaats van de zetel in."],
      ["companyProvince", "Vul de provincie van de zetel in."],
      ["companyCountry", "Vul het land van de zetel in."],
    ];
    for (const [k, msg] of company) if (!str(d, k)) errors[k] = msg;
  }
  return errors;
}

/** Missing fields of one step only, to block "Volgende" until that step is complete. */
export function stepErrors(d: DraftLike, step: number): Record<string, string> {
  return Object.fromEntries(
    Object.entries(missingFields(d)).filter(([k]) => FIELD_STEP[k] === step),
  );
}
