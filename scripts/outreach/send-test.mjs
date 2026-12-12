#!/usr/bin/env node
/** Test mail for partner outreach: one mail with the signature to TEST_TO. */
import { compose, transport } from "./mailer.mjs";

if (process.env.VERIFY_ONLY === "yes") {
  await transport().verify();
  console.log("Login OK: the app password works (no mail sent).");
  process.exit(0);
}

const to = process.env.TEST_TO ?? "";
if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) throw new Error("TEST_TO is not an e-mail address.");

const mail = compose({
  to,
  subject: "Test: partner mail from bruno@gold-estates.com",
  html: `<p style="margin:0 0 12px;">Dear Hotel Example team,</p>
<p style="margin:0 0 12px;">This is a test of the partner mails. They are sent from bruno@gold-estates.com through Google Workspace, signed with DKIM, with the signature below.</p>
<p style="margin:0 0 4px;">Thank you very much in advance.</p>`,
  text: "Dear Hotel Example team,\n\nThis is a test of the partner mails, sent from bruno@gold-estates.com.\n\nThank you very much in advance.",
});

const info = await transport().sendMail(mail);
console.log(`Sent to ${to}: ${info.messageId} (${info.response})`);
