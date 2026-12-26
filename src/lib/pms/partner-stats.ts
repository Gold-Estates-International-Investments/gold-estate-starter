/**
 * Results of the partner mails (Bruno's goal, 26 Dec 2026: a link for every 10 to 20 mails,
 * about 5 new links a month). Pure, used by PMS → Links and the report on the 1st of the month;
 * tested in bun-tests/partners.test.ts.
 */
export const LINK_GOAL = 5;

export interface PartnerRow {
  kind: string;
  place_type: string | null;
  mailed_at: string | null;
  replied_at: string | null;
  reply_kind?: string | null;
  link_found_at?: string | null;
}

export interface PartnerCount {
  key: string;
  mailed: number;
  replied: number;
  yes: number;
  links: number;
}

/** "2026-12" in Brussels time. */
export const monthOf = (iso: string) =>
  new Date(iso).toLocaleDateString("en-CA", { timeZone: "Europe/Brussels" }).slice(0, 7);

function add(map: Map<string, PartnerCount>, key: string, field: keyof Omit<PartnerCount, "key">) {
  const c = map.get(key) ?? { key, mailed: 0, replied: 0, yes: 0, links: 0 };
  c[field]++;
  map.set(key, c);
}

/** Per month: what was mailed, answered and linked in that month. Newest first. */
export function byMonth(rows: PartnerRow[]): PartnerCount[] {
  const map = new Map<string, PartnerCount>();
  for (const r of rows) {
    if (r.mailed_at) add(map, monthOf(r.mailed_at), "mailed");
    if (r.replied_at) {
      add(map, monthOf(r.replied_at), "replied");
      if (r.reply_kind === "ja") add(map, monthOf(r.replied_at), "yes");
    }
    if (r.link_found_at) add(map, monthOf(r.link_found_at), "links");
  }
  return [...map.values()].sort((a, b) => b.key.localeCompare(a.key));
}

/** Per kind of business, of everything mailed so far; the best answer rate first. */
export function byKind(rows: PartnerRow[]): PartnerCount[] {
  const map = new Map<string, PartnerCount>();
  for (const r of rows) {
    if (!r.mailed_at) continue;
    const k = r.place_type ?? r.kind;
    add(map, k, "mailed");
    if (r.replied_at) add(map, k, "replied");
    if (r.reply_kind === "ja") add(map, k, "yes");
    if (r.link_found_at) add(map, k, "links");
  }
  return [...map.values()].sort(
    (a, b) => b.replied / b.mailed - a.replied / a.mailed || b.mailed - a.mailed,
  );
}

/** One line for the WhatsApp report. */
export function monthLine(c: PartnerCount | undefined, month: string): string {
  const x = c ?? { mailed: 0, replied: 0, yes: 0, links: 0 };
  return `Partners ${month}: ${x.mailed} gemaild, ${x.replied} antwoorden, ${x.yes} willen meedoen, ${x.links} nieuwe links (doel ${LINK_GOAL}).`;
}
