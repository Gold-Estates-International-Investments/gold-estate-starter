/**
 * PMS → SEO & Content → Links → "Verzendlogboek": every partner mail per day (Brussels time).
 * The task logs on GitHub are public and show ids only, so names and addresses are read here,
 * behind the login (row level security on link_prospects: PMS staff only).
 */
export interface MailLogRow {
  id: number;
  name: string;
  email: string | null;
  page_town: string | null;
  mailed_at: string | null;
  reminded_at: string | null;
  outreach_error: string | null;
}

export interface MailLogEntry {
  key: string;
  at: string;
  step: "eerste mail" | "herinnering";
  name: string;
  town: string | null;
  email: string | null;
}

const dayOf = (iso: string) =>
  new Date(iso).toLocaleDateString("sv-SE", { timeZone: "Europe/Brussels" });

/** Sent mails per day, newest day first. */
export function mailDays(rows: MailLogRow[]): Array<{ day: string; mails: MailLogEntry[] }> {
  const days = new Map<string, MailLogEntry[]>();
  for (const r of rows)
    for (const [at, step] of [
      [r.mailed_at, "eerste mail"],
      [r.reminded_at, "herinnering"],
    ] as const) {
      if (!at) continue;
      const entry = {
        key: `${r.id}-${step}`,
        at,
        step,
        name: r.name,
        town: r.page_town,
        email: r.email,
      };
      days.set(dayOf(at), [...(days.get(dayOf(at)) ?? []), entry]);
    }
  return [...days]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([day, mails]) => ({
      day,
      mails: mails.sort((a, b) => a.at.localeCompare(b.at) || a.key.localeCompare(b.key)),
    }));
}

const REASON: Array<[RegExp, string]> = [
  [/^skip: placeholder/, "geen echt adres op de website"],
  [/^skip: website unreachable|^skip: website answers/, "website werkt niet"],
  [/^skip: no website/, "geen website"],
  [/^skip: (domain for sale|parked)/, "website staat te koop"],
  [/^hold:\s*/, "eerst na te kijken: "],
  [/^bounce/, "mail kwam terug (adres bestaat niet)"],
];

/** Why a partner was not mailed (or the mail came back), in Dutch. */
export function mailProblem(error: string): string {
  for (const [re, text] of REASON)
    if (re.test(error)) return text.endsWith(": ") ? text + error.replace(re, "") : text;
  return error;
}
