/**
 * E-mails from the website, sent FROM your own address (e.g. info@gold-estates.com) through
 * Resend (resend.com), which works on this hosting (no mailbox login needed).
 *
 * Secrets in AI Studio (never in code):
 *   RESEND_API_KEY   the key from resend.com (after adding gold-estates.com there; Resend shows
 *                    2–3 DNS records to add so mail is trusted and not marked as spam)
 *   MAIL_FROM        e.g. "Gold Estates <info@gold-estates.com>"
 *   MAIL_REPLY_TO    optional: where replies go, e.g. info@gold-estates.com (default: MAIL_FROM).
 *                    Needed when MAIL_FROM is on a sending subdomain (info@contact.gold-estates.com).
 *   MAIL_BCC         optional: a copy of every mail (default: MAIL_REPLY_TO, else MAIL_FROM)
 *   MAIL_INBOUND     optional: a Resend inbound address (e.g. reply@contact.gold-estates.com).
 *                    Added to reply-to, so a reply reaches both the inbox and Resend, which
 *                    reports it (PMS → E-mail shows "replied").
 * Without RESEND_API_KEY or MAIL_FROM nothing is sent (and nothing breaks).
 * Replies go to MAIL_REPLY_TO (or MAIL_FROM), so the visitor can simply answer.
 */
import { dictionaries, type Locale } from "@/i18n";

export interface MailItem {
  title: string;
  url: string;
  image: string;
  price: string;
  place: string;
  facts: string;
}

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const addressOf = (from: string) => from.match(/<([^>]+)>/)?.[1] ?? from.trim();

/**
 * Adds ?gm=<key> to every link to our own site (not the unsubscribe link) and an invisible
 * image that counts the opening (src/routes/api/mail/open.$key.ts).
 */
export function trackedHtml(html: string, t: { key: string; site: string }) {
  const site = t.site.replace(/\/$/, "");
  const out = html.replace(/href="([^"]+)"/g, (all, raw: string) => {
    const url = raw.replace(/&amp;/g, "&");
    if (!url.startsWith(site) || url.includes("/api/mail/unsubscribe")) return all;
    const sep = url.includes("?") ? "&" : "?";
    const hash = url.indexOf("#");
    const withKey =
      hash >= 0
        ? `${url.slice(0, hash)}${sep}gm=${t.key}${url.slice(hash)}`
        : `${url}${sep}gm=${t.key}`;
    return `href="${withKey.replace(/&/g, "&amp;")}"`;
  });
  const pixel = `<img src="${site}/api/mail/open/${t.key}.gif" width="1" height="1" alt="" style="display:block;width:1px;height:1px;border:0">`;
  return out.includes("</body>") ? out.replace("</body>", `${pixel}</body>`) : out + pixel;
}

export async function sendMail(input: {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Extra headers, e.g. List-Unsubscribe for the weekly mails. */
  headers?: Record<string, string>;
  /** false: no BCC copy (weekly mails would flood the inbox). */
  bcc?: boolean;
  /** Own open/click measuring (db/pms/047): links to `site` get ?gm=<key>, plus an open image. */
  track?: { key: string; site: string };
}): Promise<{ sent: boolean; id?: string; error?: string }> {
  const key = process.env["RESEND_API_KEY"];
  const from = process.env["MAIL_FROM"];
  if (!key || !from) return { sent: false, error: "not configured (RESEND_API_KEY / MAIL_FROM)" };
  const replyTo = process.env["MAIL_REPLY_TO"] || addressOf(from);
  const bcc = process.env["MAIL_BCC"] || replyTo;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: [input.to],
        ...(input.bcc !== false && bcc && bcc !== input.to ? { bcc: [bcc] } : {}),
        ...(input.headers ? { headers: input.headers } : {}),
        reply_to: process.env["MAIL_INBOUND"] ? [replyTo, process.env["MAIL_INBOUND"]] : replyTo,
        subject: input.subject,
        html: input.track ? trackedHtml(input.html, input.track) : input.html,
        text: input.text,
      }),
    });
    if (!res.ok) return { sent: false, error: `${res.status} ${(await res.text()).slice(0, 200)}` };
    const body = (await res.json().catch(() => ({}))) as { id?: string };
    return { sent: true, ...(body.id ? { id: body.id } : {}) };
  } catch (err) {
    return { sent: false, error: String(err).slice(0, 200) };
  }
}

/** Table rows for a list of homes (photo left, text right). */
function itemRows(items: MailItem[], viewText: string) {
  return items
    .map((i) => {
      const img = i.image
        ? `<img src="${esc(i.image)}" width="160" alt="" style="display:block;width:160px;height:110px;object-fit:cover;border:0">`
        : "";
      const link = i.url
        ? `<a href="${esc(i.url)}" style="color:#8a6d2f;font-weight:600;text-decoration:underline">${esc(viewText)} →</a>`
        : "";
      const body = `<div style="font-size:16px;font-weight:700;margin-bottom:4px">${esc(i.title)}</div>
<div style="color:#6b6b6b">${esc(i.place)}</div>
<div style="margin:6px 0">${esc([i.price, i.facts].filter(Boolean).join(" · "))}</div>${link}`;
      const cell =
        "border-bottom:1px solid #e8e2d6;vertical-align:top;font-family:Arial,sans-serif;font-size:14px;color:#0e0f11";
      return img
        ? `<tr><td style="padding:14px 0;width:172px;${cell}">${img}</td><td style="padding:14px 0 14px 14px;${cell}">${body}</td></tr>`
        : `<tr><td colspan="2" style="padding:14px 0;${cell}">${body}</td></tr>`;
    })
    .join("");
}

/** A mail with a list of homes (favourites, weekly selection), in the visitor's language. */
export function renderListMail(input: {
  locale: string;
  firstName: string;
  subject: string;
  intro: string;
  items: MailItem[];
  /** Weekly mails: a visible unsubscribe link at the bottom. */
  unsubscribeUrl?: string;
  unsubscribeText?: string;
  /** Weekly mails: a link to the preferences page. */
  prefsUrl?: string;
  prefsText?: string;
  /** Weekly mails: new guides and blog articles of the past week. */
  reading?:
    | {
        title: string;
        items: Array<{ label: string; title: string; excerpt: string; url: string }>;
      }
    | undefined;
}): { subject: string; html: string; text: string } {
  const code = (input.locale in dictionaries ? input.locale : "en") as Locale;
  const m = dictionaries[code].mail;
  const hello = m.hello.replace("{name}", input.firstName || "");
  const prefs = input.prefsUrl
    ? `<p style="margin:0 0 14px"><a href="${esc(input.prefsUrl)}" style="color:#8a6d2f;font-weight:600">${esc(input.prefsText ?? "Preferences")} →</a></p>`
    : "";
  const rows = itemRows(input.items, m.view);
  const reading = input.reading?.items.length
    ? `<tr><td style="padding:22px 28px 0;font-family:Arial,sans-serif;color:#0e0f11"><div style="font-size:17px;font-weight:600;border-top:1px solid #e4dfd3;padding-top:18px">${esc(input.reading.title)}</div>${input.reading.items
        .map(
          (r) =>
            `<p style="margin:14px 0 0;font-size:14px;line-height:1.5"><span style="color:#8a6d2f;font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase">${esc(r.label)}</span><br><a href="${esc(r.url)}" style="color:#0e0f11;font-weight:600;text-decoration:underline">${esc(r.title)}</a><br><span style="color:#4b4e53">${esc(r.excerpt)}</span></p>`,
        )
        .join("")}</td></tr>`
    : "";
  const html = `<!doctype html><html><body style="margin:0;background:#f5f3ee">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f3ee"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-top:4px solid #b8a26c">
<tr><td style="padding:28px 28px 8px;font-family:Arial,sans-serif;color:#0e0f11">
<div style="font-size:20px;letter-spacing:.04em"><strong style="color:#b8a26c">GOLD</strong>ESTATES</div>
<p style="font-size:15px;margin:22px 0 6px">${esc(hello)}</p>
<p style="font-size:15px;line-height:1.55;margin:0 0 10px">${esc(input.intro)}</p></td></tr>
<tr><td style="padding:0 28px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}</table></td></tr>
${reading}
<tr><td style="padding:20px 28px 28px;font-family:Arial,sans-serif;font-size:14px;line-height:1.55;color:#0e0f11">
${prefs}<p style="margin:0 0 14px">${esc(m.outro)}</p><p style="margin:0">${esc(m.regards)}<br>${esc(m.team)}</p>
<p style="margin:18px 0 0;color:#6b6b6b;font-size:12px">Gold Estates International Investments · info@gold-estates.com · gold-estates.com</p>${
    input.unsubscribeUrl
      ? `<p style="margin:10px 0 0;color:#6b6b6b;font-size:12px"><a href="${esc(input.unsubscribeUrl)}" style="color:#6b6b6b">${esc(input.unsubscribeText ?? "Unsubscribe")}</a></p>`
      : ""
  }
</td></tr></table></td></tr></table></body></html>`;
  const text = [
    hello,
    "",
    input.intro,
    "",
    ...input.items.map(
      (i) =>
        `- ${i.title} (${[i.place, i.price, i.facts].filter(Boolean).join(" · ")})${i.url ? `\n  ${i.url}` : ""}`,
    ),
    "",
    ...(input.reading?.items.length
      ? [
          input.reading.title,
          ...input.reading.items.map((r) => `- ${r.label}: ${r.title}\n  ${r.url}`),
          "",
        ]
      : []),
    ...(input.prefsUrl ? [`${input.prefsText ?? "Preferences"}: ${input.prefsUrl}`, ""] : []),
    m.outro,
    "",
    m.regards,
    m.team,
    ...(input.unsubscribeUrl
      ? ["", `${input.unsubscribeText ?? "Unsubscribe"}: ${input.unsubscribeUrl}`]
      : []),
  ].join("\n");
  return { subject: input.subject, html, text };
}

/** The favourites list, in the visitor's language. */
export function favoritesMail(input: { locale: string; firstName: string; items: MailItem[] }) {
  const code = (input.locale in dictionaries ? input.locale : "en") as Locale;
  const m = dictionaries[code].mail;
  return renderListMail({ ...input, subject: m.subject, intro: m.intro });
}

/** A short mail with one button (e.g. "welcome back, choose what you receive"). */
export function renderNoticeMail(input: {
  locale: string;
  firstName: string;
  subject: string;
  text: string;
  button: { url: string; text: string };
}): { subject: string; html: string; text: string } {
  const code = (input.locale in dictionaries ? input.locale : "en") as Locale;
  const m = dictionaries[code].mail;
  const hello = m.hello.replace("{name}", input.firstName || "");
  const html = `<!doctype html><html><body style="margin:0;background:#f5f3ee">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f3ee"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-top:4px solid #b8a26c">
<tr><td style="padding:28px;font-family:Arial,sans-serif;color:#0e0f11;font-size:15px;line-height:1.55">
<div style="font-size:20px;letter-spacing:.04em"><strong style="color:#b8a26c">GOLD</strong>ESTATES</div>
<p style="margin:22px 0 6px">${esc(hello)}</p>
<p style="margin:0 0 22px">${esc(input.text)}</p>
<p style="margin:0 0 22px"><a href="${esc(input.button.url)}" style="display:inline-block;background:#0e0f11;color:#ffffff;padding:12px 22px;text-decoration:none;font-weight:600">${esc(input.button.text)}</a></p>
<p style="margin:0">${esc(m.regards)}<br>${esc(m.team)}</p>
<p style="margin:18px 0 0;color:#6b6b6b;font-size:12px">Gold Estates International Investments · info@gold-estates.com · gold-estates.com</p>
</td></tr></table></td></tr></table></body></html>`;
  const text = [
    hello,
    "",
    input.text,
    "",
    `${input.button.text}: ${input.button.url}`,
    "",
    m.regards,
    m.team,
  ].join("\n");
  return { subject: input.subject, html, text };
}

/**
 * Confirmation after a form: personal text, optionally the homes concerned, and buttons for
 * the next step (book a call, complete the search profile, WhatsApp, …).
 */
export function renderConfirmMail(input: {
  locale: string;
  firstName: string;
  subject: string;
  text: string;
  items?: MailItem[];
  nextTitle: string;
  buttons: Array<{ url: string; text: string; hint?: string }>;
}): { subject: string; html: string; text: string } {
  const code = (input.locale in dictionaries ? input.locale : "en") as Locale;
  const m = dictionaries[code].mail;
  const hello = m.hello.replace("{name}", input.firstName || "");
  const rows = input.items?.length ? itemRows(input.items, m.view) : "";
  const buttons = input.buttons
    .map(
      (b, i) =>
        `<tr><td style="padding:0 0 14px;font-family:Arial,sans-serif"><a href="${esc(b.url)}" style="display:inline-block;${
          i === 0
            ? "background:#0e0f11;color:#ffffff;border:1px solid #0e0f11"
            : "background:#ffffff;color:#0e0f11;border:1px solid #b8a26c"
        };padding:12px 20px;text-decoration:none;font-weight:600;font-size:14px">${esc(b.text)}</a>${
          b.hint
            ? `<div style="color:#6b6b6b;font-size:13px;line-height:1.5;margin-top:6px">${esc(b.hint)}</div>`
            : ""
        }</td></tr>`,
    )
    .join("");
  const html = `<!doctype html><html><body style="margin:0;background:#f5f3ee">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f3ee"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-top:4px solid #b8a26c">
<tr><td style="padding:28px 28px 8px;font-family:Arial,sans-serif;color:#0e0f11;font-size:15px;line-height:1.55">
<div style="font-size:20px;letter-spacing:.04em"><strong style="color:#b8a26c">GOLD</strong>ESTATES</div>
<p style="margin:22px 0 6px">${esc(hello)}</p>
<p style="margin:0 0 10px">${esc(input.text)}</p></td></tr>
${rows ? `<tr><td style="padding:0 28px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}</table></td></tr>` : ""}
${
  buttons
    ? `<tr><td style="padding:18px 28px 0;font-family:Arial,sans-serif"><p style="font-size:16px;font-weight:700;margin:0 0 12px;color:#0e0f11">${esc(input.nextTitle)}</p><table role="presentation" cellpadding="0" cellspacing="0">${buttons}</table></td></tr>`
    : ""
}
<tr><td style="padding:10px 28px 28px;font-family:Arial,sans-serif;font-size:14px;line-height:1.55;color:#0e0f11">
<p style="margin:0 0 14px">${esc(m.outro)}</p><p style="margin:0">${esc(m.regards)}<br>${esc(m.team)}</p>
<p style="margin:18px 0 0;color:#6b6b6b;font-size:12px">Gold Estates International Investments · info@gold-estates.com · gold-estates.com</p>
</td></tr></table></td></tr></table></body></html>`;
  const text = [
    hello,
    "",
    input.text,
    "",
    ...(input.items ?? []).map(
      (i) =>
        `- ${i.title} (${[i.place, i.price, i.facts].filter(Boolean).join(" · ")})${i.url ? `\n  ${i.url}` : ""}`,
    ),
    ...(input.buttons.length
      ? ["", input.nextTitle, ...input.buttons.map((b) => `- ${b.text}: ${b.url}`)]
      : []),
    "",
    m.outro,
    "",
    m.regards,
    m.team,
  ].join("\n");
  return { subject: input.subject, html, text };
}
