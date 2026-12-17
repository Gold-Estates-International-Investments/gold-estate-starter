/**
 * HTML for one follow-up mail (src/data/followup-mails.ts), as the lead will receive it:
 * table layout with inline styles so it holds in Gmail, Outlook and Apple Mail. The same
 * function renders the PMS preview now and the GHL template later.
 */
import type { FollowupMail } from "@/data/followup-mails";

export interface FollowupHome {
  title: string;
  town: string;
  price: number;
  beds: number;
  m2: number;
  img: string;
  url: string;
}

export interface FollowupData {
  firstName: string;
  adviser: { name: string; photo: string | null };
  region: string;
  count: number;
  /** The visitor's answers, shown as chips: area, type, bedrooms, budget, wishes. */
  search: string[];
  homes: FollowupHome[];
  selectionUrl: string;
  whatsappUrl: string;
  site: string;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const eur = (n: number) =>
  new Intl.NumberFormat("nl-BE", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  }).format(n);

const INK = "#151515";
const GOLD = "#b6a46e";
const GOLD_INK = "#6f6440";
const SOFT = "#f7f3ea";
const LINE = "#e6e1d6";
const FONT = "'Open Sans',Helvetica,Arial,sans-serif";

export function fillMail(text: string, d: FollowupData): string {
  return text
    .replaceAll("{voornaam}", d.firstName)
    .replaceAll("{verkoper}", d.adviser.name)
    .replaceAll("{aantal}", String(d.count))
    .replaceAll("{regio}", d.region);
}

export function renderFollowupEmail(mail: FollowupMail, d: FollowupData): string {
  const f = (t: string) => esc(fillMail(t, d));
  const p = (t: string) =>
    `<p style="margin:0 0 16px;font:16px/1.6 ${FONT};color:${INK}">${f(t)}</p>`;
  const href = mail.cta.to === "selectie" ? d.selectionUrl : d.whatsappUrl;
  const button = (label: string, url: string, solid = true) =>
    `<a href="${esc(url)}" style="display:inline-block;margin:0 8px 8px 0;padding:14px 22px;border-radius:6px;font:700 14px/1 ${FONT};letter-spacing:.03em;text-decoration:none;${solid ? `background:${GOLD};color:${INK}` : `border:1px solid ${INK};color:${INK}`}">${esc(label)}</a>`;

  const list = mail.list
    ? `<${mail.list.ordered ? "ol" : "ul"} style="margin:0 0 16px;padding-left:22px;font:16px/1.6 ${FONT};color:${INK}">${mail.list.items.map((i) => `<li style="margin:0 0 6px">${f(i)}</li>`).join("")}</${mail.list.ordered ? "ol" : "ul"}>`
    : "";

  const summary = mail.homes
    ? `<tr><td style="padding:0 28px 8px">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${SOFT};border-radius:12px">
          <tr><td style="padding:18px 20px">
            <div style="font:600 12px/1 ${FONT};color:${GOLD_INK};margin-bottom:6px">JOUW ZOEKOPDRACHT · ${esc(d.region.toUpperCase())}</div>
            <div style="font:800 34px/1.1 ${FONT};color:${INK}">${d.count} <span style="font-weight:400;font-size:16px">woningen passen</span></div>
            <div style="margin-top:10px">${d.search
              .map(
                (s) =>
                  `<span style="display:inline-block;margin:0 6px 6px 0;padding:6px 10px;border-radius:999px;background:#fff;border:1px solid ${LINE};font:13px/1 ${FONT};color:${INK}">${esc(s)}</span>`,
              )
              .join("")}</div>
          </td></tr>
        </table>
      </td></tr>
      ${d.homes
        .map(
          (h) => `<tr><td style="padding:12px 28px 0">
        <a href="${esc(h.url)}" style="text-decoration:none;color:${INK}">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${LINE};border-radius:12px;overflow:hidden">
            <tr><td><img src="${esc(h.img)}" alt="" width="544" style="display:block;width:100%;height:auto;max-height:260px;object-fit:cover;border:0"></td></tr>
            <tr><td style="padding:14px 16px">
              <div style="font:600 12px/1 ${FONT};color:${GOLD_INK}">${esc(h.town.toUpperCase())}</div>
              <div style="font:700 17px/1.3 ${FONT};margin:6px 0 4px">${esc(h.title)}</div>
              <div style="font:14px/1.4 ${FONT};color:#555">${[h.beds ? `${h.beds} slpk` : "", h.m2 ? `${h.m2} m²` : "", "nieuwbouw"].filter(Boolean).join(" · ")}</div>
              <div style="font:800 20px/1.2 ${FONT};margin-top:8px">${eur(h.price)}</div>
            </td></tr>
          </table>
        </a>
      </td></tr>`,
        )
        .join("")}
      <tr><td style="padding:10px 28px 4px;font:12px/1.4 ${FONT};color:#777">Prijzen zonder belastingen en aankoopkosten.</td></tr>`
    : "";

  const initials = d.adviser.name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2);
  const photo = d.adviser.photo
    ? `<img src="${esc(d.adviser.photo)}" width="56" height="56" alt="" style="display:block;width:56px;height:56px;border-radius:50%;object-fit:cover">`
    : `<div style="width:56px;height:56px;border-radius:50%;background:${GOLD};font:700 20px/56px ${FONT};text-align:center;color:${INK}">${esc(initials)}</div>`;

  return `<!DOCTYPE html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${f(mail.subject)}</title></head>
<body style="margin:0;padding:0;background:#efece5">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#efece5"><tr><td align="center" style="padding:20px 10px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#fff;border-radius:14px;overflow:hidden">
  <tr><td style="padding:22px 28px;border-bottom:3px solid ${GOLD}"><img src="${esc(d.site)}/email/signature-logo.png" alt="Gold Estates | International Investments" height="34" style="display:block;height:34px;border:0"></td></tr>
  <tr><td style="padding:26px 28px 4px">${p(mail.greeting)}${mail.paras.map(p).join("")}${mail.homes ? "" : list}</td></tr>
  ${summary}
  ${mail.homes && list ? `<tr><td style="padding:18px 28px 0">${list}</td></tr>` : ""}
  <tr><td style="padding:${mail.homes ? "18px" : "0"} 28px 8px">${(mail.after ?? []).map(p).join("")}</td></tr>
  <tr><td style="padding:0 28px 26px">${button(mail.cta.label, href)}${mail.cta.to === "selectie" ? button("WhatsApp " + d.adviser.name.split(" ")[0], d.whatsappUrl, false) : ""}</td></tr>
  <tr><td style="padding:18px 28px;border-top:1px solid ${LINE}">
    <table role="presentation" cellpadding="0" cellspacing="0"><tr>
      <td style="padding-right:14px">${photo}</td>
      <td style="font:14px/1.4 ${FONT};color:${INK}"><strong>${esc(d.adviser.name)}</strong><br><span style="color:#666">Jouw adviseur · Gold Estates | International Investments</span></td>
    </tr></table>
  </td></tr>
  <tr><td style="padding:16px 28px 22px;background:${SOFT};font:12px/1.5 ${FONT};color:#777">Je krijgt deze mail omdat je de vragenlijst op gold-estates.com invulde. <a href="#" style="color:#777">Uitschrijven</a></td></tr>
</table>
</td></tr></table>
</body></html>`;
}
