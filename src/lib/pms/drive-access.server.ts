/**
 * PMS → Drive-toegangen and Wie mag blokkeren: the pass for the owner's browser to talk to XMS Messenger.
 *
 * XMS Messenger holds the Google connection (src/server/drive-toegang.ts there). This server only
 * proves who is asking: a pass of 10 minutes, signed with TEAM_ACCESS_TOKEN (the secret both
 * projects already share). The secret itself never leaves the server.
 */
import { isOwnerEmail } from "./owner";

/** Each page has its own purpose: a pass for one page does not open the other. */
export type PassPurpose = "drive-toegang" | "vertrek-rechten";
const MINUTES = 10;

const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

export async function signDrivePass(
  secret: string,
  now = Date.now(),
  purpose: PassPurpose = "drive-toegang",
): Promise<string> {
  const text = new TextEncoder();
  const body = b64url(text.encode(JSON.stringify({ doel: purpose, exp: now + MINUTES * 60_000 })));
  const key = await crypto.subtle.importKey(
    "raw",
    text.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign("HMAC", key, text.encode(`${purpose}.${body}`));
  return `${body}.${b64url(new Uint8Array(mac))}`;
}

/** Only the owner, by the confirmed address of the login itself (not the editable profile). */
export async function drivePassFor(
  userId: string,
  purpose: PassPurpose = "drive-toegang",
): Promise<{ pass: string }> {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const { data, error } = await db.auth.admin.getUserById(userId);
  if (error) throw new Error("Je login kon niet nagekeken worden. Probeer opnieuw.");
  if (!isOwnerEmail(data.user.email) || !data.user.email_confirmed_at)
    throw new Error("Deze pagina is alleen voor de eigenaar.");
  const secret = process.env["TEAM_ACCESS_TOKEN"]?.trim();
  if (!secret) throw new Error("TEAM_ACCESS_TOKEN staat nog niet in de Secrets van het PMS.");
  return { pass: await signDrivePass(secret, Date.now(), purpose) };
}
