/**
 * Team e-mail signatures, a copy of Bruno's Gmail signature ("Gold Estates | International
 * Investments"): split-flap board + motto on the left, name, title and contact on the right,
 * logo below. Table layout with inline styles only, so Gmail, Apple Mail and Outlook show it
 * the same. Images are served from gold-estates.com/email/ (public/email in this repo).
 */
import { toE164 } from "@/lib/phone-e164";

export type SignatureBoard = "spain-dubai" | "world";

export interface SignatureInput {
  localPart: string;
  fullName: string;
  jobTitle?: string | null;
  phone?: string | null;
  board: SignatureBoard;
}

const SITE = "https://gold-estates.com";

const BOARDS: Record<SignatureBoard, { src: string; alt: string }> = {
  "spain-dubai": { src: `${SITE}/email/signature-board-spain-dubai.gif`, alt: "SPAIN · DUBAI" },
  world: {
    src: `${SITE}/email/signature-board.gif`,
    alt: "SPAIN · DUBAI · MIAMI · ITALY · BELGIUM",
  },
};

export const BOARD_LABELS: Record<SignatureBoard, string> = {
  "spain-dubai": "Spanje · Dubai",
  world: "Vijf landen (Bruno)",
};

function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** The work address: always on gold-estates.com. */
export function signatureEmail(localPart: string): string {
  return `${localPart}@gold-estates.com`;
}

/** The signature as one HTML table, ready to paste into a mail program. */
export function signatureHtml(s: SignatureInput): string {
  const board = BOARDS[s.board] ?? BOARDS["spain-dubai"];
  const email = signatureEmail(s.localPart);
  const title = (s.jobTitle ?? "").trim();
  const phone = (s.phone ?? "").trim();
  const tel = phone ? toE164(phone, { country: "BE" }).replace(/[^\d+]/g, "") : "";
  const row = (label: string, href: string, text: string) =>
    `<tr><td style="color:#73643a;padding-right:10px">${label}</td><td><a href="${esc(href)}" style="color:#111214;text-decoration:none">${esc(text)}</a></td></tr>`;

  return [
    `<table cellpadding="0" cellspacing="0" style="margin-top:26px;border-collapse:collapse;font-family:'Open Sans',Arial,Helvetica,sans-serif;color:#111214">`,
    `<tr><td colspan="2" style="padding:0 0 18px;font-size:13px;line-height:1.5;color:#4b4e53">Met zonnige groeten · Con saludos cordiales · Yours sincerely</td></tr>`,
    `<tr>`,
    `<td style="padding:0 22px 0 0;vertical-align:top">`,
    `<a href="${SITE}/" style="text-decoration:none"><img src="${board.src}" width="258" height="56" alt="${esc(board.alt)}" style="display:block;border:0;width:258px;height:56px;background:#0e0f11;color:#ffffff;font-size:16px;font-weight:bold"></a>`,
    `<div style="padding-top:8px;font-size:10px;line-height:1.4;letter-spacing:0.12em;text-transform:uppercase;color:#73643a">We don’t sell houses, we change lives</div>`,
    `</td>`,
    `<td style="padding:0 0 0 22px;vertical-align:top;border-left:1px solid #dcd9d1">`,
    `<div style="font-size:18px;line-height:1.25;font-weight:bold">${esc(s.fullName.trim())}</div>`,
    title
      ? `<div style="font-size:13px;line-height:1.5;color:#4b4e53;padding-bottom:10px">${esc(title)}</div>`
      : `<div style="padding-bottom:10px"></div>`,
    `<table cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:13px;line-height:1.7">`,
    phone ? row("T", `tel:${tel || phone}`, phone) : "",
    row("E", `mailto:${email}`, email),
    row("W", `${SITE}/`, "gold-estates.com"),
    `</table>`,
    `</td>`,
    `</tr>`,
    `<tr><td colspan="2" style="padding:20px 0 0">`,
    `<table cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%;border-top:1px solid #dcd9d1"><tr>`,
    `<td style="padding:14px 0 0;vertical-align:middle"><a href="${SITE}/"><img src="${SITE}/email/signature-logo.png" width="190" height="35" alt="Gold Estates | International Investments" style="display:block;border:0;width:190px;height:35px"></a></td>`,
    `<td style="padding:14px 0 0 18px;vertical-align:middle;text-align:right;font-size:11px;line-height:1.5;color:#6a6d72">Homes in Spain and Dubai,<br>with Belgian guidance.</td>`,
    `</tr></table>`,
    `</td></tr>`,
    `</table>`,
  ]
    .filter(Boolean)
    .join("\n");
}

/** Plain-text version for mail programs that do not take HTML from the clipboard. */
export function signatureText(s: SignatureInput): string {
  return [
    "Met zonnige groeten · Con saludos cordiales · Yours sincerely",
    "",
    s.fullName.trim(),
    (s.jobTitle ?? "").trim(),
    s.phone?.trim() ? `T ${s.phone.trim()}` : "",
    `E ${signatureEmail(s.localPart)}`,
    "W gold-estates.com",
    "",
    "Gold Estates | International Investments",
  ]
    .filter((l, i) => l !== "" || i === 1 || i === 7)
    .join("\n");
}
