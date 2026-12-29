/**
 * Who answered our partner mails, and did Bruno answer back? Pure functions over message
 * headers, no network (tested in src/lib/bun-tests/outreach-replies.test.ts).
 *
 * Until 26 Dec 2026 only the inbox was read and only the exact address we mailed counted, so an
 * answer that was archived or deleted, or that came from a colleague's
 * address, was missed and the reminder still went.
 *
 * A message: { uid, box, from, to: [addresses], subject, date: Date, messageId, inReplyTo,
 *              headers: raw header text }
 */
import { isBounce } from "./checks.mjs";

const OWN = /@(gold-estates\.(com|be|eu)|goldestates\.[a-z]+|xms-marketing\.com)$/i;
export const isOwn = (address) => OWN.test(address ?? "");

const PREFIX = /^\s*((re|fw|fwd|rv|sv|aw|wg|tr|antw|antwort|ref|enc)\s*(\[\d+\])?\s*:\s*)+/i;
const plain = (s) =>
  String(s ?? "")
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

/** The place name in "RE: Hotel Mar on gold-estates.com", or null. */
export function nameInSubject(subject) {
  const m = plain(String(subject ?? "").replace(PREFIX, "")).match(
    /^(.+) (?:on|en) gold-estates\.com$/,
  );
  return m ? m[1] : null;
}

const AUTO_SUBJECT =
  /^\s*(automatic reply|auto(matic)?[- ]?(reply|response)|autoreply|out of (the )?office|respuesta autom[aá]tica|fuera de (la )?oficina|ausencia|automatisch antwoord|afwezig|r[eé]ponse automatique|automatische antwort|abwesenheit|cerrado por vacaciones|closed for holidays)/i;

/** Out-of-office and other machine answers: not a reaction from a person. */
export function isAuto(msg) {
  const h = msg.headers ?? "";
  if (/^auto-submitted:\s*(?!no\b)\S/im.test(h)) return true;
  if (/^x-(autoreply|autorespond):/im.test(h)) return true;
  if (/^precedence:\s*(bulk|list|junk|auto_reply)/im.test(h)) return true;
  if (/^list-unsubscribe:/im.test(h)) return true;
  return AUTO_SUBJECT.test(msg.subject ?? "");
}

/** Is this fetched message still a draft? `unsent`: the Message-IDs in the Drafts folder. */
export const isDraft = (m, unsent = new Set()) =>
  !!(
    m.flags?.has("\\Draft") ||
    [...(m.labels ?? [])].some((l) => /^\\Drafts?$/i.test(l)) ||
    unsent.has(m.envelope?.messageId)
  );

/** An answer within this time of our mail is a machine (a booking desk's standard text). */
const MACHINE_MS = 90_000;

const domainOf = (address) => (address ?? "").split("@")[1]?.toLowerCase() ?? "";

/** The prospect an incoming message belongs to, or null. */
export function prospectOf(msg, prospects) {
  const from = (msg.from ?? "").toLowerCase();
  const exact = prospects.filter((p) => [p.email, p.reply_from].some((e) => e && e === from));
  const name = nameInSubject(msg.subject);
  const named = name ? prospects.filter((p) => plain(p.name) === name) : [];
  if (exact.length === 1) return exact[0];
  if (exact.length > 1) return exact.find((p) => named.includes(p)) ?? exact[0];
  if (named.length === 1) return named[0];
  // Two places with one name: only the one with the same mail domain.
  return named.find((p) => domainOf(p.email) === domainOf(from)) ?? null;
}

/**
 * Per prospect the last answer of a person and Bruno's own last mail after it.
 * Our automatic mails (first mail, reminder) start a new conversation, so they have no
 * In-Reply-To; only a real answer has one.
 */
export function conversations(messages, prospects) {
  const out = new Map();
  const own = [];
  for (const m of [...messages].sort((a, b) => a.date - b.date)) {
    const from = (m.from ?? "").toLowerCase();
    if (isOwn(from)) {
      own.push(m);
      continue;
    }
    if (isBounce(from, m.subject ?? "") || isAuto(m)) continue;
    const p = prospectOf(m, prospects);
    if (!p || !p.mailed_at) continue;
    const since = m.date - Date.parse(p.mailed_at);
    if (since < -90 * 60_000) continue; // older than our mail (mailed_at is set after the run)
    const ours = own.findLast((o) => o.to.includes((p.email ?? "").toLowerCase()));
    if (ours && !ours.inReplyTo && m.date - ours.date < MACHINE_MS) continue;
    const c = out.get(p.id) ?? { prospect: p, addresses: new Set() };
    c.reply = m;
    c.addresses.add(from);
    out.set(p.id, c);
  }
  for (const c of out.values()) {
    const to = new Set([...c.addresses, c.prospect.email]);
    c.answer =
      own.findLast((o) => o.inReplyTo && o.date > c.reply.date && o.to.some((a) => to.has(a))) ??
      null;
  }
  return out;
}

/** Days after our last answer for follow-up 1, 2 and 3; after that Bruno calls or lets go. */
export const FOLLOWUP_DAYS = [7, 14, 30];

/** What to put ready for this prospect: "answer", "followup" or null. */
export function nextStep(p, now = Date.now()) {
  const t = (s) => (s ? Date.parse(s) : 0);
  if (!p.replied_at || p.link_ok) return null;
  if (t(p.answered_at) < t(p.replied_at)) return t(p.draft_at) >= t(p.replied_at) ? null : "answer"; // a draft is waiting already
  if (p.reply_kind === "neen" || p.reply_kind === "later") return null;
  if (t(p.draft_at) > t(p.answered_at)) return null; // the follow-up draft waits for Bruno
  const days = FOLLOWUP_DAYS[p.followups ?? 0];
  if (days == null) return null;
  return now - t(p.answered_at) >= days * 86400e3 ? "followup" : null;
}

/** Links in a draft may only go to our own site or to the page we showed them. */
export function strangeLinks(text, allowed = []) {
  const ok = (u) => {
    try {
      const h = new URL(u).hostname.replace(/^www\./, "");
      return h === "gold-estates.com" || allowed.includes(h);
    } catch {
      return false;
    }
  };
  // "https://gold-estates.com." and «https://gold-estates.com» are our site too.
  return (String(text).match(/https?:\/\/[^\s)\]<>"“”„«»‘’*]+/g) ?? [])
    .map((u) => u.replace(/[.,;:!?'…]+$/, ""))
    .filter((u) => !ok(u));
}
