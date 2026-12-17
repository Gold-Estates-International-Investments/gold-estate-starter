/**
 * "Your adviser" for a visitor who just left a lead (campaign questionnaire → site search).
 * The browser only holds a signed token for its own lead id (never an e-mail or phone number);
 * with it the server looks the lead up, asks GOAT who it is assigned to (find-contact,
 * src/lib/pms/lead-check.server.ts) and returns that seller's public card: name, photo,
 * job title, WhatsApp number and booking page (PMS → E-mailhandtekeningen).
 * Signing key: SUPABASE_SERVICE_ROLE_KEY (read at call time, never sent anywhere).
 */
import { team } from "@/data/gold-estates";

const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

export interface Adviser {
  name: string;
  firstName: string;
  role: string | null;
  photo: string | null;
  /** Digits only, with country code, for wa.me. */
  whatsapp: string | null;
  bookingUrl: string | null;
}

export type AdviserAnswer = { status: "assigned"; adviser: Adviser } | { status: "pending" };

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
}

async function hmac(text: string): Promise<string | null> {
  const secret = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? process.env["SUPABASE_SERVICE_KEY"];
  if (!secret) return null;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(`adviser-v1:${secret}`),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text));
  return btoa(String.fromCharCode(...new Uint8Array(mac)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "")
    .slice(0, 32);
}

/** "<lead id>.<time>.<signature>", or null without a signing key. */
export async function adviserToken(leadId: number): Promise<string | null> {
  const ts = Date.now().toString(36);
  const sig = await hmac(`${leadId}.${ts}`);
  return sig ? `${leadId}.${ts}.${sig}` : null;
}

async function leadIdFrom(token: string): Promise<number | null> {
  const m = /^(\d{1,12})\.([0-9a-z]{6,12})\.([\w-]{20,40})$/.exec(token);
  if (!m) return null;
  const [, id, ts, sig] = m;
  if (Date.now() - parseInt(ts!, 36) > MAX_AGE_MS) return null;
  return (await hmac(`${id}.${ts}`)) === sig ? Number(id) : null;
}

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

/** The seller's public card from PMS → E-mailhandtekeningen and the team photos. */
async function sellerCard(assigned: string): Promise<Adviser | null> {
  const client = await admin();
  // "*": booking_url only exists after db/pms/107.
  const { data } = await client.from("email_signatures").select("*").eq("active", true);
  const rows = (data ?? []) as Array<Record<string, unknown>>;
  const label = norm(assigned);
  const local = label.includes("@") ? label.split("@")[0] : null;
  const row = rows.find((r) =>
    local ? r["local_part"] === local : norm(String(r["full_name"] ?? "")) === label,
  );
  const name = String(row?.["full_name"] ?? (local ? "" : assigned)).trim();
  if (!name) return null;
  const photo = team.find((m) => norm(m.name) === norm(name))?.photo ?? null;
  const digits = String(row?.["phone"] ?? "").replace(/\D/g, "");
  const booking = String(row?.["booking_url"] ?? "");
  return {
    name,
    firstName: name.split(" ")[0]!,
    role: (row?.["job_title"] as string | null) ?? null,
    photo,
    whatsapp: digits.length >= 9 ? digits : null,
    bookingUrl: /^https:\/\/[^\s]+$/.test(booking) ? booking : null,
  };
}

export async function adviserFor(token: string): Promise<AdviserAnswer> {
  const id = await leadIdFrom(token);
  if (id == null) return { status: "pending" };
  const client = await admin();
  const { data } = await client
    .from("leads")
    .select("email, phone, language")
    .eq("id", id)
    .maybeSingle();
  const lead = data as { email: string | null; phone: string | null; language: string | null };
  if (!lead) return { status: "pending" };
  const { findInGoat } = await import("@/lib/pms/lead-check.server");
  const found = await findInGoat(lead.email, lead.phone, { language: lead.language });
  if (found.status !== "found" || !found.assigned) return { status: "pending" };
  const adviser = await sellerCard(found.assigned);
  return adviser ? { status: "assigned", adviser } : { status: "pending" };
}
