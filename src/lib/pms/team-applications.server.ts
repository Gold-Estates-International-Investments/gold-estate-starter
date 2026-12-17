/**
 * Application links for new team members (db/pms/106_team_applications.sql).
 *
 *  - XMS Messenger (Claude tool teamlid_uitnodigen) asks for a link: createApplication().
 *    The token is 32 random bytes (base64url, 256 bits); only its SHA-256 is stored.
 *  - The candidate opens gold-estates.com/aanmelden/<token>: every change is saved as a draft
 *    (saveDraft), so closing the page loses nothing; submit() validates, makes the HighLevel
 *    contact (existing custom fields; no tags, no workflows: Bruno, 17 Dec) and mails whoever
 *    made the link.
 *  - XMS lists and reads submitted applications, rejects them, or marks them created after the
 *    Workspace / GOAT / PMS accounts exist (approval with GOAT role and team happens in Claude).
 *
 * Personal data is never logged. Only the server (service role) reads the table.
 */
import { z } from "zod";
import { crmFetch, ghlKey, TRACKING_IDS } from "@/lib/lead.server";
import { sendMail } from "@/lib/mail.server";
import { missingFields } from "@/lib/team-application-rules";

const PUBLIC_ORIGIN = "https://gold-estates.com";
const TTL_DAYS = 7;

/** The checkbox text, stored with every submission (proof of consent). */
export const CONSENT_TEXT =
  "Ik geef Gold Estates | International Investments toestemming om deze gegevens te gebruiken " +
  "voor mijn aanmelding en, als ik in het team kom, voor het aanmaken van mijn werkaccounts " +
  "(e-mail, CRM en e-mailhandtekening). Mijn gegevens worden niet voor marketing gebruikt. " +
  "Zie de privacyverklaring op gold-estates.com/privacy.";

async function table() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return (supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient).from(
    "team_applications",
  );
}

async function sha256(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

function newToken(): string {
  // 32 random bytes as 64 hex characters (256 bits). Hex on purpose: "_" and "-" from base64url
  // were eaten by Markdown (italics) when Claude showed the link, which broke copied links.
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

// New links: 64 hex. Older links (17 Dec 2026): 43 base64url characters.
const TOKEN_RE = /^(?:[a-f0-9]{64}|[A-Za-z0-9_-]{43})$/;

// ---------------------------------------------------------------------------
// Form fields

const LANGUAGES = ["Dutch", "French", "English", "Spanish", "Polish", "German"] as const;
const COMPANY_FORMS = [
  "Eenmanszaak",
  "BV",
  "NV",
  "CV",
  "VOF",
  "CommV",
  "Maatschap",
  "Coöperatie",
  "Autónomo",
  "SL",
  "SA",
  "SLNE",
  "S. Com.",
  "S. C.",
  "Cooperativa",
  "Andere vorm van vennootschap",
] as const;

const t = (max: number) => z.string().trim().max(max);
const opt = (max: number) => t(max).optional().default("");
const url = opt(300).refine((v) => !v || /^https?:\/\/\S+$/i.test(v) || /^[\w.@/-]+$/.test(v), {
  message: "Geef een volledige link.",
});

/** Everything the page may save. Unknown keys are dropped; all strings are capped. */
export const draftSchema = z
  .object({
    firstName: opt(80),
    lastName: opt(80),
    email: opt(200),
    phone: opt(40),
    street: opt(200),
    postalCode: opt(20),
    city: opt(100),
    province: opt(100),
    country: opt(80),
    nationality: opt(80),
    nativeLanguage: z.enum(LANGUAGES).or(z.literal("")).optional().default(""),
    otherLanguages: z.array(z.enum(LANGUAGES)).max(6).optional().default([]),
    currentJob: opt(200),
    desiredRole: opt(120),
    regions: z.array(t(40)).max(6).optional().default([]),
    experience: opt(2000),
    linkedin: url,
    instagram: url,
    facebook: url,
    worksVia: z.enum(["", "zelfstandige", "vennootschap", "nog-niet"]).optional().default(""),
    companyName: opt(200),
    companyForm: z.enum(COMPANY_FORMS).or(z.literal("")).optional().default(""),
    companyRole: opt(120),
    vat: opt(40),
    companyStreet: opt(200),
    companyPostalCode: opt(20),
    companyCity: opt(100),
    companyProvince: opt(100),
    companyCountry: opt(80),
    note: opt(2000),
  })
  .strip();

export type Draft = z.infer<typeof draftSchema>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Required fields on submit: same rules as the page (src/lib/team-application-rules.ts). */
function missing(d: Draft): Record<string, string> {
  return missingFields(d);
}

// ---------------------------------------------------------------------------
// For the page

interface Row {
  id: string;
  status: string;
  created_by: string;
  name_hint: string | null;
  draft: Draft | null;
  data: Draft | null;
  expires_at: string;
  submitted_at: string | null;
  first_opened_at: string | null;
  open_count: number;
}

async function rowByToken(token: string): Promise<Row | null> {
  if (!TOKEN_RE.test(token)) return null;
  const { data, error } = await (
    await table()
  )
    .select(
      "id, status, created_by, name_hint, draft, data, expires_at, submitted_at, first_opened_at, open_count",
    )
    .eq("token_hash", await sha256(token))
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as Row | null) ?? null;
}

export type PageState =
  | { state: "invalid" }
  | { state: "expired" }
  | { state: "submitted"; firstName: string }
  | { state: "open"; nameHint: string; draft: Draft; expiresAt: string; consentText: string };

/** What the page shows. Unknown, withdrawn and expired links all say as little as possible. */
export async function loadApplication(token: string): Promise<PageState> {
  const row = await rowByToken(token);
  if (!row || row.status === "ingetrokken") return { state: "invalid" };
  if (row.status !== "open")
    return { state: "submitted", firstName: (row.data ?? row.draft)?.firstName ?? "" };
  if (Date.parse(row.expires_at) < Date.now()) return { state: "expired" };
  const now = new Date().toISOString();
  await (
    await table()
  )
    .update({ first_opened_at: row.first_opened_at ?? now, open_count: row.open_count + 1 })
    .eq("id", row.id);
  return {
    state: "open",
    nameHint: row.name_hint ?? "",
    draft: draftSchema.parse(row.draft ?? {}),
    expiresAt: row.expires_at,
    consentText: CONSENT_TEXT,
  };
}

export type AddressHit = {
  label: string;
  street: string;
  postalCode: string;
  city: string;
  province: string;
  country: string;
};

const countryNl = new Intl.DisplayNames(["nl"], { type: "region" });

/**
 * Address suggestions while typing, from Photon (photon.komoot.io: OpenStreetMap data, free,
 * no key, fair use). Only for an open link, so the page can't be used as a free proxy. The
 * server calls Photon, so the candidate's IP address isn't shared; nothing is stored.
 */
export async function searchAddress(token: string, q: string): Promise<AddressHit[]> {
  const query = q.trim();
  if (query.length < 4) return [];
  await openRow(token);
  const url =
    `https://photon.komoot.io/api/?limit=5&layer=house&layer=street` +
    `&lat=50.85&lon=4.35&q=${encodeURIComponent(query)}`;
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "gold-estates.com application form" },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return [];
    const json = (await res.json()) as {
      features?: Array<{ properties?: Record<string, string | undefined> }>;
    };
    const hits: AddressHit[] = [];
    for (const f of json.features ?? []) {
      const p = f.properties ?? {};
      const streetName = p["street"] ?? (p["type"] === "street" ? p["name"] : undefined);
      if (!streetName) continue;
      const street = p["housenumber"] ? `${streetName} ${p["housenumber"]}` : streetName;
      const city = p["city"] ?? p["town"] ?? p["village"] ?? p["district"] ?? "";
      const code = p["countrycode"]?.toUpperCase();
      const country = (code && countryNl.of(code)) || p["country"] || "";
      const postalCode = p["postcode"] ?? "";
      const province = p["county"] ?? p["state"] ?? "";
      const label = [street, [postalCode, city].filter(Boolean).join(" "), country]
        .filter(Boolean)
        .join(", ");
      if (!hits.some((h) => h.label === label))
        hits.push({ label, street, postalCode, city, province, country });
    }
    return hits;
  } catch {
    return [];
  }
}

async function openRow(token: string): Promise<Row> {
  const row = await rowByToken(token);
  if (!row || row.status !== "open" || Date.parse(row.expires_at) < Date.now())
    throw new Error("Deze link werkt niet meer.");
  return row;
}

/** Autosave: the whole form as it is now. */
export async function saveDraft(token: string, draft: unknown): Promise<{ savedAt: string }> {
  const row = await openRow(token);
  const clean = draftSchema.parse(draft);
  if (JSON.stringify(clean).length > 20_000) throw new Error("Te veel tekst.");
  const savedAt = new Date().toISOString();
  const { error } = await (
    await table()
  )
    .update({ draft: clean, last_saved_at: savedAt })
    .eq("id", row.id)
    .eq("status", "open");
  if (error) throw new Error(error.message);
  return { savedAt };
}

export async function submitApplication(
  token: string,
  draft: unknown,
  consent: boolean,
): Promise<{ ok: true } | { ok: false; errors: Record<string, string> }> {
  const row = await openRow(token);
  const d = draftSchema.parse(draft);
  const errors = missing(d);
  if (!consent) errors["consent"] = "Vink de toestemming aan om te versturen.";
  if (Object.keys(errors).length) return { ok: false, errors };
  d.email = d.email.toLowerCase();

  const now = new Date().toISOString();
  // Claim it first: a double click or a second tab submits only once.
  const { data: claimed, error } = await (
    await table()
  )
    .update({
      status: "ingediend",
      draft: d,
      data: d,
      consent_text: CONSENT_TEXT,
      consent_at: now,
      submitted_at: now,
      last_saved_at: now,
    })
    .eq("id", row.id)
    .eq("status", "open")
    .select("id");
  if (error) throw new Error(error.message);
  if (!claimed?.length) return { ok: true };

  // HighLevel and the notification may fail without losing the application: XMS shows it anyway.
  let contactId: string | null = null;
  try {
    contactId = await upsertGhlContact(d);
    await (await table()).update({ ghl_contact_id: contactId }).eq("id", row.id);
  } catch (err) {
    console.error("[team-application] HighLevel:", err instanceof Error ? err.message : err);
  }
  try {
    await notify(row, d);
    await (await table()).update({ notified_at: new Date().toISOString() }).eq("id", row.id);
  } catch (err) {
    console.error("[team-application] notify:", err instanceof Error ? err.message : err);
  }
  return { ok: true };
}

// ---------------------------------------------------------------------------
// HighLevel: existing custom fields (folders General Info, ✅ Recruitment, Contact)

const FIELD = {
  firstName: "iykKoDKag3XvrhyNYRvf", // XMS USER - First Name
  lastName: "qebrFEm8vlkZR9ztSorY", // XMS USER - Last Name
  privateEmail: "x2kSkMb8uQsO5C16nWjt", // XMS USER - Private e-mail
  phone: "iylM5y6AC1wihAqvdHx6", // XMS USER - Telephone number
  info: "3MiHBHAE0In6BsiS8Qj1", // XMS USER - Additional information
  nationality: "nlECpJkoxIlQwwbtfQHF",
  preferredLanguage: "dFhxBJYmbbh11iS8bKty",
  otherLanguages: "s0xNMC02HFBjkFsqg4gP",
  currentJob: "qA5Ky172u8AzeDtUIBfC", // Huidige functie
  linkedin: "wkOesDkReRZgazhxCrz9",
  instagram: "DMwtZhe4qIsisKm5hg7D",
  facebook: "eCkGn6wepSWPRbDhuNtb",
  companyForm: "jCZz8m6388n9ssaCemYD", // Welke vorm van bedrijf heb je?
  vat: "i3hUQ8Rz1J7tHa9sM811", // BTW/VAT/CIF
  companyStreet: "8ArBXADaAy2svEGqsfqY",
  companyPostalCode: "0njkitpbkYAI9WFn0xua",
  companyCity: "8cA1e2K7usoiWWQZQGXw",
  companyCountry: "mXJFFt5vJ1qjgXsaO8uJ",
  companyProvince: "PlGFJjJ3ecsrzTU4T3jM", // Maatschappelijke zetel - PROVINCIE
  companyRole: "DYWr58aC51FhrASWbQjn", // Functie binnen het bedrijf
  privacy: "kdxWhgzchxAEtkmGq5ck", // Ik ga akkoord met de privacy voorwaarden
} as const;

const WORKS_VIA: Record<string, string> = {
  zelfstandige: "als zelfstandige",
  vennootschap: "via een eigen vennootschap",
  "nog-niet": "nog niet zelfstandig",
};

function infoText(d: Draft): string {
  return [
    d.desiredRole && `Gewenste functie: ${d.desiredRole}`,
    d.regions.length && `Regio's: ${d.regions.join(", ")}`,
    d.worksVia && `Werkt ${WORKS_VIA[d.worksVia]}`,
    d.companyName && `Vennootschap: ${d.companyName}`,
    d.experience && `Ervaring: ${d.experience}`,
    d.note && `Opmerking: ${d.note}`,
  ]
    .filter(Boolean)
    .join("\n");
}

/** HighLevel wants an ISO country code: accept "BE" or a name in Dutch, English or French. */
function countryCode(country: string): string | undefined {
  const c = country.trim();
  if (/^[a-z]{2}$/i.test(c)) return c.toUpperCase();
  const want = c.toLowerCase();
  const names = ["nl", "en", "fr"].map((l) => new Intl.DisplayNames([l], { type: "region" }));
  for (let a = 65; a <= 90; a++)
    for (let b = 65; b <= 90; b++) {
      const code = String.fromCharCode(a, b);
      for (const n of names) {
        try {
          if (n.of(code)?.toLowerCase() === want) return code;
        } catch {
          /* not a region code */
        }
      }
    }
  return undefined;
}

async function upsertGhlContact(d: Draft): Promise<string> {
  const key = ghlKey();
  if (!key) throw new Error("GHL_PRIVATE_TOKEN ontbreekt");
  const custom: Array<{ id: string; field_value: unknown }> = [
    { id: FIELD.firstName, field_value: d.firstName },
    { id: FIELD.lastName, field_value: d.lastName },
    { id: FIELD.privateEmail, field_value: d.email },
    { id: FIELD.phone, field_value: d.phone },
    { id: FIELD.info, field_value: infoText(d) },
    { id: FIELD.privacy, field_value: ["Ik ga akkoord met de privacy voorwaarden"] },
  ];
  const put = (id: string, v: unknown) => {
    if (Array.isArray(v) ? v.length : v) custom.push({ id, field_value: v });
  };
  put(FIELD.nationality, d.nationality);
  put(FIELD.preferredLanguage, d.nativeLanguage);
  put(FIELD.otherLanguages, d.otherLanguages);
  put(FIELD.currentJob, d.currentJob);
  put(FIELD.linkedin, d.linkedin);
  put(FIELD.instagram, d.instagram);
  put(FIELD.facebook, d.facebook);
  put(FIELD.companyForm, d.companyForm);
  put(FIELD.vat, d.vat);
  put(FIELD.companyStreet, d.companyStreet);
  put(FIELD.companyPostalCode, d.companyPostalCode);
  put(FIELD.companyCity, d.companyCity);
  put(FIELD.companyCountry, d.companyCountry);
  put(FIELD.companyProvince, d.companyProvince);
  put(FIELD.companyRole, d.companyRole);

  const res = await crmFetch(
    "/contacts/upsert",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        locationId: TRACKING_IDS.locationId,
        firstName: d.firstName,
        lastName: d.lastName,
        name: `${d.firstName} ${d.lastName}`,
        email: d.email,
        phone: d.phone,
        address1: d.street,
        postalCode: d.postalCode,
        city: d.city,
        state: d.province || undefined,
        country: countryCode(d.country),
        companyName: d.companyName || undefined,
        source: "Aanmelding nieuw teamlid",
        customFields: custom,
      }),
    },
    key,
  );
  if (!res.ok) throw new Error(`HighLevel ${res.status}`);
  const body = (await res.json()) as { contact?: { id?: string }; id?: string };
  const id = body.contact?.id ?? body.id;
  if (!id) throw new Error("HighLevel gaf geen contact-id");
  return id;
}

// ---------------------------------------------------------------------------
// Notification

const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );

async function notify(row: Row, d: Draft) {
  const to = new Set<string>([row.created_by.toLowerCase()]);
  const extra = process.env["TEAMLID_NOTIFY"]?.trim();
  if (extra) for (const a of extra.split(",")) if (EMAIL_RE.test(a.trim())) to.add(a.trim());
  const name = `${d.firstName} ${d.lastName}`;
  // One click from the mail opens a new Claude chat with the prompt filled in (needs the
  // XMS Messenger connector there). Only the application id goes in the URL, no personal data.
  const prompt = `Werk aanmelding ${row.id} af (create member)`;
  const claudeUrl = `https://claude.ai/new?q=${encodeURIComponent(prompt)}`;
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#1d2330;max-width:560px">
<p>${esc(name)} heeft de aanmelding als nieuw teamlid ingevuld.</p>
<p>Gewenste functie: ${esc(d.desiredRole || "niet ingevuld")}<br>Moedertaal: ${esc(d.nativeLanguage)}</p>
<p><a href="${claudeUrl}" style="display:inline-block;background:#1d2330;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:6px;font-weight:bold">Afwerken in Claude</a></p>
<p>Claude toont de aanmelding en vraagt welke GOAT-rol en welk team ${esc(d.firstName)} krijgt. Pas na jullie akkoord worden de werkmail, GOAT en de e-mailhandtekening aangemaakt. Werkt de knop niet, zeg dan in Claude: "${esc(prompt)}".</p>
<p style="color:#6b6b6b;font-size:13px">Bevat geen persoonsgegevens buiten de naam. De volledige aanmelding staat in Claude en in HighLevel.</p>
</div>`;
  for (const address of to) {
    if (!EMAIL_RE.test(address)) continue;
    await sendMail({
      to: address,
      subject: `Aanmelding nieuw teamlid: ${name}`,
      html,
      text: `${name} heeft de aanmelding ingevuld. Afwerken in Claude: ${claudeUrl}`,
      bcc: false,
    });
  }
}

// ---------------------------------------------------------------------------
// For XMS Messenger (Bearer TEAM_ACCESS_TOKEN)

export const createSchema = z.object({
  created_by: z.string().email().max(200),
  name_hint: z.string().trim().max(80).optional(),
});

export async function createApplication(
  input: z.infer<typeof createSchema>,
): Promise<{ id: string; link: string; expires_at: string }> {
  const token = newToken();
  const expires = new Date(Date.now() + TTL_DAYS * 86_400_000).toISOString();
  const { data, error } = await (
    await table()
  )
    .insert({
      token_hash: await sha256(token),
      created_by: input.created_by.toLowerCase(),
      name_hint: input.name_hint || null,
      expires_at: expires,
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return {
    id: (data as { id: string }).id,
    link: `${PUBLIC_ORIGIN}/aanmelden/${token}`,
    expires_at: expires,
  };
}

const LIST_COLUMNS =
  "id, status, created_by, name_hint, draft, data, created_at, expires_at, first_opened_at, last_saved_at, submitted_at, ghl_contact_id, work_email, goat_role, goat_team, decided_by, decided_at";

interface ListRow {
  id: string;
  status: string;
  created_by: string;
  name_hint: string | null;
  draft: Draft | null;
  data: Draft | null;
  created_at: string;
  expires_at: string;
  first_opened_at: string | null;
  last_saved_at: string | null;
  submitted_at: string | null;
  ghl_contact_id: string | null;
  work_email: string | null;
  goat_role: string | null;
  goat_team: string | null;
  decided_by: string | null;
  decided_at: string | null;
}

function summary(r: ListRow) {
  const d = r.data ?? r.draft;
  const expired = r.status === "open" && Date.parse(r.expires_at) < Date.now();
  return {
    id: r.id,
    status: expired ? "verlopen" : r.status,
    naam: d?.firstName ? `${d.firstName} ${d.lastName}`.trim() : (r.name_hint ?? ""),
    gewenste_functie: d?.desiredRole || null,
    link_gemaakt_door: r.created_by,
    link_gemaakt_op: r.created_at,
    geldig_tot: r.expires_at,
    geopend: Boolean(r.first_opened_at),
    laatst_bewaard: r.last_saved_at,
    ingediend_op: r.submitted_at,
    werkadres: r.work_email,
    goat_rol: r.goat_role,
    goat_team: r.goat_team,
    beslist_door: r.decided_by,
  };
}

/** Default: submitted and still open links of the last 30 days. */
export async function listApplications(status?: string) {
  let q = (await table())
    .select(LIST_COLUMNS)
    .gte("created_at", new Date(Date.now() - 30 * 86_400_000).toISOString())
    .order("created_at", { ascending: false })
    .limit(50);
  if (status && status !== "alle") q = q.eq("status", status);
  else if (!status) q = q.in("status", ["open", "ingediend"]);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return ((data ?? []) as ListRow[]).map(summary);
}

/** The full application for the approver (only via XMS, never on a public page). */
export async function getApplication(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await (
    await table()
  )
    .select(`${LIST_COLUMNS}, consent_at, decision_note`)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const r = data as ListRow & { consent_at: string | null; decision_note: string | null };
  return {
    ...summary(r),
    gegevens: r.data ?? r.draft,
    toestemming_op: r.consent_at,
    ghl_contact_id: r.ghl_contact_id,
    notitie: r.decision_note,
  };
}

export const actionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("afwijzen"),
    by: z.string().email().max(200),
    note: z.string().max(500).optional(),
  }),
  z.object({ action: z.literal("intrekken"), by: z.string().email().max(200) }),
  z.object({
    action: z.literal("aangemaakt"),
    by: z.string().email().max(200),
    work_email: z.string().email().max(200),
    goat_role: z.string().max(40),
    goat_team: z.string().max(80),
  }),
]);

export async function decideApplication(
  id: string,
  input: z.infer<typeof actionSchema>,
): Promise<{ ok: boolean; status?: string }> {
  const now = new Date().toISOString();
  const allowedFrom =
    input.action === "intrekken"
      ? ["open"]
      : input.action === "afwijzen"
        ? ["open", "ingediend"]
        : ["ingediend", "aangemaakt"];
  const status =
    input.action === "intrekken"
      ? "ingetrokken"
      : input.action === "afwijzen"
        ? "afgewezen"
        : "aangemaakt";
  const patch: Record<string, unknown> = { status, decided_by: input.by, decided_at: now };
  if (input.action === "afwijzen") patch["decision_note"] = input.note ?? null;
  if (input.action === "aangemaakt") {
    patch["work_email"] = input.work_email.toLowerCase();
    patch["goat_role"] = input.goat_role;
    patch["goat_team"] = input.goat_team;
  }
  const { data, error } = await (
    await table()
  )
    .update(patch)
    .eq("id", id)
    .in("status", allowedFrom)
    .select("id, ghl_contact_id");
  if (error) throw new Error(error.message);
  if (!(data ?? []).length) return { ok: false };
  return { ok: true, status };
}
