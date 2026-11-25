#!/usr/bin/env node
/**
 * Weekly property mails (GitHub Action "Weekly property mails").
 * Calls the site in batches (action weekly_mail): the site sends the Resend share itself and
 * returns the Acumbamail share prepared; those are delivered here over SMTP
 * (smtp.acumbamail.com:465, user ACUMBAMAIL_SMTP_USER, password ACUMBAMAIL_AUTH_TOKEN) with
 * their List-Unsubscribe headers, and reported back (action weekly_report).
 * Env: SITE_URL, IMPORT_TOKEN, DRY_RUN, ACUMBAMAIL_SMTP_USER, ACUMBAMAIL_AUTH_TOKEN,
 *      optional ACUMBAMAIL_SMTP_HOST / ACUMBAMAIL_SMTP_PORT.
 */
import nodemailer from "nodemailer";

const SITE_URL = (process.env.SITE_URL ?? "").replace(/\/$/, "");
const TOKEN = process.env.IMPORT_TOKEN ?? "";
const DRY = process.env.DRY_RUN === "true";
if (!SITE_URL || TOKEN.length < 24) throw new Error("SITE_URL and IMPORT_TOKEN are required.");

async function api(body) {
  const res = await fetch(`${SITE_URL}/api/pms/import`, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${body.action} failed (${res.status}): ${text.slice(0, 300)}`);
  return JSON.parse(text);
}

const user = process.env.ACUMBAMAIL_SMTP_USER ?? "";
const pass = process.env.ACUMBAMAIL_AUTH_TOKEN ?? "";
const smtp =
  user && pass
    ? nodemailer.createTransport({
        host: process.env.ACUMBAMAIL_SMTP_HOST || "smtp.acumbamail.com",
        port: Number(process.env.ACUMBAMAIL_SMTP_PORT || 465),
        secure: Number(process.env.ACUMBAMAIL_SMTP_PORT || 465) === 465,
        auth: { user, pass },
        pool: true,
        maxConnections: 3,
      })
    : null;

// Acumbamail check (token, list "Woningmails", webhook, DKIM): every run. A bad token stops
// Acumbamail with a clear error; the Resend share still goes out.
let acumbaBroken = false;
try {
  const st = await api({ action: "acumbamail_setup" });
  if (st.enabled === false) console.log("Acumbamail: no token on the site (only Resend).");
  else if (!st.ok) {
    acumbaBroken = true;
    console.error(`::error::Acumbamail: ${st.error}`);
  } else
    console.log(
      `Acumbamail: list #${st.list}, credits ${st.credits}, DKIM in DNS ${st.dkimDns ? "yes" : "NO"}, confirmed in PMS ${st.confirmed ? "yes" : "NO"}`,
    );
} catch (err) {
  console.warn("Acumbamail check:", err.message);
}

if (smtp && !DRY) {
  try {
    await smtp.verify();
    console.log("SMTP login OK");
  } catch (err) {
    console.error("SMTP login failed:", err.message);
  }
}

let total = { sent: 0, failed: 0, skipped: 0, acumbamail: 0, acumbaFailed: 0 };
for (let round = 0; round < 500; round++) {
  const r = await api({ action: "weekly_mail", dryRun: DRY, batch: 40 });
  if (round === 0)
    console.log(
      `Resend room ${r.resendRoom}, Acumbamail ${JSON.stringify(r.acumbamail)}${DRY ? " (dry run)" : ""}`,
    );
  total.sent += r.sent;
  total.failed += r.failed;
  total.skipped += r.skipped;
  const results = [];
  for (const m of r.queued ?? []) {
    if (!smtp) {
      results.push({
        logId: m.logId,
        error: "ACUMBAMAIL_SMTP_USER / ACUMBAMAIL_AUTH_TOKEN missing in GitHub",
      });
      continue;
    }
    try {
      const info = await smtp.sendMail({
        from: m.from,
        to: m.to,
        replyTo: m.replyTo,
        subject: m.subject,
        html: m.html,
        text: m.text,
        headers: m.headers,
      });
      results.push({ logId: m.logId, messageId: info.messageId });
      total.acumbamail++;
    } catch (err) {
      results.push({ logId: m.logId, error: String(err.message ?? err).slice(0, 500) });
      total.acumbaFailed++;
    }
  }
  if (results.length) await api({ action: "weekly_report", results });
  if (!r.more) break;
}
console.log("Done:", JSON.stringify(total));

try {
  console.log("List sync:", JSON.stringify(await api({ action: "acumbamail_sync" })));
} catch (err) {
  console.warn("List sync:", err.message);
}
smtp?.close();
if (acumbaBroken || (total.acumbaFailed && !total.acumbamail)) process.exitCode = 1;
