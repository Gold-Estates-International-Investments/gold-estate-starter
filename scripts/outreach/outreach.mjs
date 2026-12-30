#!/usr/bin/env node
/**
 * Daily partner outreach (src/lib/pms/partners.server.ts): first checks Bruno's mailbox for
 * bounces and answers (conversations.mjs: who answered gets no reminder but an answer, put ready
 * as a draft in Gmail, and later an automatic follow-up on it), then sends today's mails (within 300 a month, weighted per area) from
 * bruno@gold-estates.com with the fixed template, one reminder after 7 days.
 *
 * Before a first mail, verify.mjs checks on the website and the Google profile that the place
 * is what the mail calls it; in doubt it is not mailed but listed under "Te contacteren".
 *
 * Env: SITE_URL, IMPORT_TOKEN, GMAIL_APP_PASSWORD, GOOGLE_PLACES_API_KEY (optional),
 *      MAX (mails this run, optional),
 *      DRY ("true": show the mails, send nothing), TEST_TO (send every mail to this address
 *      instead, nothing saved).
 */
import { ImapFlow } from "imapflow";
import { compose, transport } from "./mailer.mjs";
import { mailFor } from "./texts.mjs";
import { verifyKind } from "./verify.mjs";
import { isBounce, placeholderEmail } from "./checks.mjs";
import { readHeaders, runConversations } from "./conversations.mjs";

const SITE = process.env.SITE_URL;
const TOKEN = process.env.IMPORT_TOKEN;
const DRY = process.env.DRY === "true";
const TEST_TO = process.env.TEST_TO || "";
const MAX = process.env.MAX ? Number(process.env.MAX) : undefined;
const PUBLIC = "https://gold-estates.com";
if (!SITE || !TOKEN) throw new Error("SITE_URL and IMPORT_TOKEN are needed.");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(body) {
  const r = await fetch(`${SITE}/api/pms/import`, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const t = await r.text();
  if (!r.ok) throw new Error(`${body.action}: ${r.status} ${t.slice(0, 300)}`);
  return JSON.parse(t);
}

const PARKED =
  /(afternic|sedo\.com|dan\.com|hugedomains|godaddy|parkingcrew|bodis|domainmarket|buydomains|undeveloped|forsale)/i;

/** The place's own site must still answer, and not as a parked domain for sale. */
async function siteAlive(url) {
  if (!url) return { ok: false, why: "no website" };
  try {
    const r = await fetch(url, {
      redirect: "follow",
      headers: { "User-Agent": "Mozilla/5.0 (compatible; GoldEstatesLinkCheck/1.0)" },
      signal: AbortSignal.timeout(15000),
    });
    if (PARKED.test(r.url))
      return { ok: false, why: `domain for sale (${new URL(r.url).hostname})` };
    if (r.status >= 500 || r.status === 404 || r.status === 410)
      return { ok: false, why: `website answers ${r.status}` };
    const head = (await r.text()).slice(0, 20000);
    if (PARKED.test(head) && /domain|dominio/i.test(head) && /sale|venta|buy|comprar/i.test(head))
      return { ok: false, why: "parked domain" };
    return { ok: true };
  } catch (e) {
    return { ok: false, why: `website unreachable (${e.name})` };
  }
}

/** Bounces and answers in Bruno's mailbox. Any failure here stops the run: no mail goes out. */
async function checkMailbox() {
  const { emails } = await api({ action: "outreach_mailed", days: 90 });
  const mailed = new Set(emails.map((e) => e.toLowerCase()));
  const client = new ImapFlow({
    host: "imap.gmail.com",
    port: 993,
    secure: true,
    auth: {
      user: process.env.GMAIL_USER || "bruno@gold-estates.be",
      pass: (process.env.GMAIL_APP_PASSWORD ?? "").replace(/\s+/g, ""),
    },
    logger: false,
  });
  await client.connect();
  try {
    const { messages, drafts } = await readHeaders(client);
    const bounced = new Set();
    for (const box of new Set(messages.map((m) => m.box))) {
      const uids = messages
        .filter((m) => m.box === box && isBounce(m.from, m.subject))
        .map((m) => m.uid);
      if (!uids.length) continue;
      const lock = await client.getMailboxLock(box);
      try {
        for await (const msg of client.fetch(uids, { source: true }, { uid: true })) {
          const src = msg.source.toString("utf8").toLowerCase();
          for (const e of mailed) if (src.includes(e)) bounced.add(e);
        }
      } finally {
        lock.release();
      }
    }
    console.log(`Mailbox: ${messages.length} messages read, ${bounced.size} bounces`);
    if (bounced.size) await api({ action: "outreach_bounced", emails: [...bounced] });
    await runConversations({ client, api, messages, drafts, smtp: transport() });
  } finally {
    await client.logout();
  }
}

if (!DRY && !TEST_TO) await checkMailbox();

const due = await api({ action: "outreach_due", site: SITE, ...(MAX != null ? { max: MAX } : {}) });
console.log(
  `This month: ${due.sentThisMonth} sent, ${due.left} left; today: ${due.mails.length}; per area this month: ${JSON.stringify(due.perArea ?? {})}`,
);

const smtp = DRY ? null : transport();
const results = [];
for (const m of due.mails) {
  const mail = mailFor(m, (u) => u.replace(SITE, PUBLIC));
  const to = TEST_TO || m.email;
  // This log is public: the prospect's id only, never a name or an address.
  console.log(
    `${m.step === 2 ? "reminder" : "first   "} ${m.page_region ?? m.market} · prospect ${m.id}`,
  );
  if (DRY) {
    continue;
  }
  if (placeholderEmail(m.email)) {
    console.log("  skipped: placeholder address from a website template");
    if (!TEST_TO)
      results.push({ id: m.id, step: m.step, ok: false, error: "skip: placeholder address" });
    continue;
  }
  const site = await siteAlive(m.url);
  if (!site.ok) {
    console.log(`  skipped: ${site.why}`);
    if (!TEST_TO) results.push({ id: m.id, step: m.step, ok: false, error: `skip: ${site.why}` });
    continue;
  }
  if (m.step === 1) {
    const v = await verifyKind(m, { key: process.env.GOOGLE_PLACES_API_KEY });
    if (!v.ok) {
      console.log(`  held, not mailed: ${v.why}`);
      if (!TEST_TO) results.push({ id: m.id, step: m.step, ok: false, error: `hold: ${v.why}` });
      continue;
    }
    console.log(`  checked: ${v.kind} (${v.by ?? "ok"})`);
  }
  try {
    await smtp.sendMail(compose({ to, subject: mail.subject, html: mail.html, text: mail.text }));
    results.push({ id: m.id, step: m.step, ok: true });
  } catch (e) {
    results.push({
      id: m.id,
      step: m.step,
      ok: false,
      error: String(e.message ?? e).slice(0, 300),
    });
    // The mail server's answer can hold the address; the full error is saved in the PMS.
    console.log(`  failed: ${e.code ?? e.name} ${e.responseCode ?? ""}`);
  }
  await sleep(20000 + Math.random() * 40000); // spread like a person, not a blast
}
if (!TEST_TO && results.length) await api({ action: "outreach_done", results });
console.log(
  `Sent ${results.filter((r) => r.ok).length}, held for a check ${results.filter((r) => r.error?.startsWith("hold:")).length}, failed ${results.filter((r) => !r.ok && !r.error?.startsWith("hold:")).length}${TEST_TO ? ` (test: all to the test address, nothing saved)` : ""}.`,
);
