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

const esc = (s) =>
  String(s).replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
  );

const WHAT = {
  hotel: "hotel",
  restaurant: "restaurant",
  attractie: "place to visit",
  notaris: "notary",
  advocaat: "law firm",
};

/** The fixed template, after Bruno's mail to H10 Estepona Palace (12 Dec 2026). */
export function mailFor(m) {
  const kind = m.place_type ?? m.kind;
  const what = WHAT[kind] ?? "business";
  const town = m.page_town ?? "your town";
  const en = m.preview.en.replace(SITE, PUBLIC);
  const es = m.preview.es.replace(SITE, PUBLIC);
  const spanish = m.market !== "ae";
  const pro = kind === "notaris" || kind === "advocaat";
  const why = pro
    ? `Many of our clients buy a home in ${town} and ask us for a trusted local ${what}.`
    : `Our clients often spend a few days in ${town} to view homes, and they ask us where to stay, eat and what to see.`;
  if (m.step === 2) {
    return {
      subject: `Re: ${m.name} on gold-estates.com`,
      html: `<p style="margin:0 0 12px;">Dear ${esc(m.name)} team,</p>
<p style="margin:0 0 12px;">A short follow-up on my mail of last week. The preview page we prepared for ${esc(m.name)} is still waiting for you: <a href="${en}" style="color:#73643a;">${esc(en)}</a>${spanish ? ` (en español: <a href="${es}" style="color:#73643a;">${esc(es)}</a>)` : ""}.</p>
<p style="margin:0 0 12px;">If you like the idea of linking to each other, a short reply is enough and we put the page online. If not, no problem: you will not hear from us again about this.</p>
<p style="margin:0 0 4px;">Thank you very much in advance.</p>`,
      text: `Dear ${m.name} team,\n\nA short follow-up on my mail of last week. The preview page we prepared for ${m.name} is still waiting for you: ${en}${spanish ? ` (en español: ${es})` : ""}.\n\nIf you like the idea of linking to each other, a short reply is enough and we put the page online. If not, no problem: you will not hear from us again about this.\n\nThank you very much in advance.`,
    };
  }
  return {
    subject: `${m.name} on gold-estates.com`,
    html: `<p style="margin:0 0 12px;">Dear ${esc(m.name)} team,</p>
<p style="margin:0 0 12px;">My name is Bruno De Troch, founder of Gold Estates | International Investments, a Belgian real estate agency with a team in Belgium, Spain and Dubai. ${esc(why)}</p>
<p style="margin:0 0 12px;">That is why we would like to recommend ${esc(m.name)} on our website. We have already prepared a preview of how we could feature you: <a href="${en}" style="color:#73643a;">${esc(en)}</a>${spanish ? `, or in Spanish: <a href="${es}" style="color:#73643a;">${esc(es)}</a>` : ""}. The page links to your own website.</p>
<p style="margin:0 0 12px;">In return, we would be grateful if you could refer to Gold Estates | International Investments on your website, for example on a page with recommendations or partners. Linking to each other is very valuable today for SEO, AIO and GEO: search engines and AI assistants see both of us as trusted local addresses.</p>
<p style="margin:0 0 12px;">Would you like changes to the text, or your own photos or video on the page? Just reply to this mail.</p>
<p style="margin:0 0 4px;">Thank you very much in advance.</p>
<p style="margin:16px 0 0;font-size:11px;color:#6a6d72;">Not interested? Reply "stop" and we will not contact you again.</p>`,
    text: `Dear ${m.name} team,\n\nMy name is Bruno De Troch, founder of Gold Estates | International Investments, a Belgian real estate agency with a team in Belgium, Spain and Dubai. ${why}\n\nThat is why we would like to recommend ${m.name} on our website. We have already prepared a preview of how we could feature you: ${en}${spanish ? `, or in Spanish: ${es}` : ""}. The page links to your own website.\n\nIn return, we would be grateful if you could refer to Gold Estates | International Investments on your website, for example on a page with recommendations or partners. Linking to each other is very valuable today for SEO, AIO and GEO: search engines and AI assistants see both of us as trusted local addresses.\n\nWould you like changes to the text, or your own photos or video on the page? Just reply to this mail.\n\nThank you very much in advance.\n\nNot interested? Reply "stop" and we will not contact you again.`,
  };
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
  const mail = mailFor(m);
  const to = TEST_TO || m.email;
  console.log(
    `${m.step === 2 ? "reminder" : "first   "} ${m.page_region ?? m.market} · ${m.page_town} · ${m.name} → ${DRY ? m.email : to}`,
  );
  if (DRY) {
    if (m === due.mails[0]) console.log(`\n--- ${mail.subject} ---\n${mail.text}\n---\n`);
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
    console.log(`  failed: ${e.message}`);
  }
  await sleep(20000 + Math.random() * 40000); // spread like a person, not a blast
}
if (!TEST_TO && results.length) await api({ action: "outreach_done", results });
console.log(
  `Sent ${results.filter((r) => r.ok).length}, held for a check ${results.filter((r) => r.error?.startsWith("hold:")).length}, failed ${results.filter((r) => !r.ok && !r.error?.startsWith("hold:")).length}${TEST_TO ? ` (test: all to ${TEST_TO}, nothing saved)` : ""}.`,
);
