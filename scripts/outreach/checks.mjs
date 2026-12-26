/** Checks on partner mail addresses and on the inbox (outreach.mjs). */

/**
 * A delivery failure: Gmail's mailer-daemon, but also Office 365 and other servers that write
 * from postmaster@<their domain> with "Undeliverable" (26 Dec 2026: MYND Adeje bounced on
 * 12 Dec and still got the reminder on 21 Dec). A "(Delay)" notice is not a failure: Gmail
 * keeps trying.
 */
export function isBounce(from, subject) {
  const s = String(subject ?? "");
  if (/\(delay\)|delayed|vertraagd|retrasad|verzögert/i.test(s)) return false;
  if (/^mailer-daemon@/i.test(from)) return true;
  if (/^postmaster@/i.test(from))
    return /undeliver|fail|not (be )?delivered|niet bezorgd|returned|non remis|no entregado|unzustellbar/i.test(
      s,
    );
  return /^(undeliverable|undelivered mail|mail delivery failed|returned mail|delivery status notification \(failure\))/i.test(
    s,
  );
}

const FAKE_USERS = new Set([
  "name",
  "nombre",
  "yourname",
  "your-name",
  "your.name",
  "tunombre",
  "user",
  "usuario",
  "john.doe",
  "johndoe",
  "jane.doe",
  "example",
  "test",
  "email",
  "correo",
  "mail",
  "xxx",
]);
const FAKE_DOMAINS =
  /^(example|domain|yourdomain|your-domain|yoursite|website|company|sample|dominio|tudominio|tuempresa|empresa)\.[a-z]{2,}$/;

/** Addresses copied from a website template, not a real inbox (26 Dec 2026: name@email.com). */
export function placeholderEmail(email) {
  const [user = "", domain = ""] = String(email ?? "")
    .toLowerCase()
    .trim()
    .split("@");
  if (!user || !domain) return true;
  if (FAKE_USERS.has(user) || FAKE_DOMAINS.test(domain)) return true;
  return /\.(png|jpe?g|gif|webp|svg)$/.test(domain); // "logo@2x.png" from an image name
}
