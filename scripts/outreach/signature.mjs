/**
 * Bruno's e-mail signature for partner outreach (approved design, 12 Dec 2026): the split-flap
 * board of the homepage (SPAIN <-> DUBAI, animated GIF) with name and contact details, and the
 * logo underneath. Tables and inline styles only, so it holds up in Gmail and Outlook; the
 * images are served by the site (public/email/).
 */
const SITE = "https://gold-estates.com";
// Bruno's mobile comes from the secret OUTREACH_PHONE (e.g. "+32 4xx xx xx xx"), so it is not in
// the code. Without it the phone line is left out.
const PHONE = (process.env.OUTREACH_PHONE || "").trim();
const PHONE_TEL = PHONE.replace(/[^+0-9]/g, "");

export const signatureHtml = `
<table cellpadding="0" cellspacing="0" border="0" role="presentation" style="margin-top:26px;border-collapse:collapse;font-family:'Open Sans',Arial,Helvetica,sans-serif;color:#111214;">
  <tr><td colspan="2" style="padding:0 0 18px;font-size:13px;line-height:1.5;color:#4b4e53;">Met zonnige groeten · Con saludos cordiales · Yours sincerely</td></tr>
  <tr>
    <td style="padding:0 22px 0 0;vertical-align:top;">
      <a href="${SITE}" style="text-decoration:none;"><img src="${SITE}/email/signature-board.gif" width="258" height="56" alt="SPAIN · DUBAI · MIAMI · ITALY · BELGIUM" style="display:block;border:0;width:258px;height:56px;background:#0e0f11;color:#ffffff;font-size:16px;font-weight:bold;"></a>
      <div style="padding-top:8px;font-size:10px;line-height:1.4;letter-spacing:0.12em;text-transform:uppercase;color:#73643a;">We don’t sell houses, we change lives</div>
    </td>
    <td style="padding:0 0 0 22px;vertical-align:top;border-left:1px solid #dcd9d1;">
      <div style="font-size:18px;line-height:1.25;font-weight:bold;color:#111214;">Bruno De Troch</div>
      <div style="font-size:13px;line-height:1.5;color:#4b4e53;padding-bottom:10px;">Founder, CMO</div>
      <table cellpadding="0" cellspacing="0" border="0" role="presentation" style="border-collapse:collapse;font-size:13px;line-height:1.7;">
${PHONE ? `        <tr><td style="color:#73643a;padding-right:10px;">T</td><td><a href="tel:${PHONE_TEL}" style="color:#111214;text-decoration:none;">${PHONE}</a></td></tr>\n` : ""}        <tr><td style="color:#73643a;padding-right:10px;">E</td><td><a href="mailto:bruno@gold-estates.com" style="color:#111214;text-decoration:none;">bruno@gold-estates.com</a></td></tr>
        <tr><td style="color:#73643a;padding-right:10px;">W</td><td><a href="${SITE}" style="color:#111214;text-decoration:none;">gold-estates.com</a></td></tr>
      </table>
    </td>
  </tr>
  <tr><td colspan="2" style="padding:20px 0 0;">
    <table cellpadding="0" cellspacing="0" border="0" role="presentation" style="border-collapse:collapse;width:100%;border-top:1px solid #dcd9d1;"><tr>
      <td style="padding:14px 0 0;vertical-align:middle;"><a href="${SITE}"><img src="${SITE}/email/signature-logo.png" width="190" height="35" alt="Gold Estates | International Investments" style="display:block;border:0;width:190px;height:35px;"></a></td>
      <td style="padding:14px 0 0 18px;vertical-align:middle;text-align:right;font-size:11px;line-height:1.5;color:#6a6d72;">Homes in Spain and Dubai,<br>with Belgian guidance.</td>
    </tr></table>
  </td></tr>
</table>`;

export const signatureText = `Met zonnige groeten · Con saludos cordiales · Yours sincerely

Bruno De Troch
Founder, CMO, Gold Estates | International Investments
${PHONE ? `T ${PHONE}\n` : ""}E bruno@gold-estates.com
W gold-estates.com`;
