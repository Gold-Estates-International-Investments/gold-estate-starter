/**
 * Sending for partner outreach: Gmail SMTP of the Workspace account bruno@gold-estates.be with
 * the app password GMAIL_APP_PASSWORD (a GitHub secret Bruno set himself), sent as the alias
 * bruno@gold-estates.com (a "send mail as" address in that Gmail). Sent mails land in Bruno's
 * Sent folder and replies in his inbox. Free; Workspace allows 2,000 a day.
 */
import nodemailer from "nodemailer";
import { signatureHtml, signatureText } from "./signature.mjs";

export const FROM = { name: "Bruno De Troch", address: "bruno@gold-estates.com" };

export function transport() {
  const pass = (process.env.GMAIL_APP_PASSWORD ?? "").replace(/\s+/g, "");
  if (pass.length !== 16) throw new Error("GMAIL_APP_PASSWORD is missing or not 16 characters.");
  return nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user: process.env.GMAIL_USER || "bruno@gold-estates.be", pass },
  });
}

/** One mail in Bruno's style: the text, then the signature. */
export function compose({ to, subject, html, text }) {
  return {
    from: FROM,
    to,
    subject,
    html: `<div style="font-family:'Open Sans',Arial,Helvetica,sans-serif;font-size:14px;line-height:1.6;color:#111214;">${html}${signatureHtml}</div>`,
    text: `${text}\n\n${signatureText}`,
  };
}
