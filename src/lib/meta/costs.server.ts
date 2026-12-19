/**
 * Meta costs for PMS → Meta-advertenties → Kosten (docs/meta-ads.md §10): what every ad account
 * and every WhatsApp Business account in the business managers costs, per month, read live from
 * the Graph API with the system user token. Read-only: this file only sends GET requests.
 *
 * What the token needs (Business settings → System users → "XMS OS – API"):
 *   - permissions ads_read, business_management, whatsapp_business_management;
 *   - the ad accounts and WhatsApp accounts assigned as assets (otherwise they stay invisible).
 * Every part fails on its own: a missing right shows as a note on the page, not as an error.
 */
import { metaConfig } from "./config.server";
import { graphGet, graphList } from "./graph.server";

/** Business managers to read. "XMS Marketing and Sales" and "Gold Estates, Sun Investments". */
const DEFAULT_BUSINESSES = ["1142932884712563", "984331501422330"];

function businessIds(): string[] {
  const own = metaConfig().businessId;
  const extra = (process.env["META_COST_BUSINESS_IDS"] ?? "")
    .split(/[,\s]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return [...new Set([own, ...DEFAULT_BUSINESSES, ...extra])];
}

const errText = (e: unknown) => String((e as Error)?.message ?? e).slice(0, 240);

export interface CostAccount {
  id: string; // numeric, without act_
  name: string;
  business: string | null;
  status: string;
  currency: string;
  /** Spent since the account exists (Meta's own counter), in major units. */
  lifetime: number;
  /** Still to be paid to Meta (threshold billing), in major units. */
  balance: number;
  payment: string | null;
  /** Spend per month "YYYY-MM" → amount. */
  months: Record<string, number>;
  error: string | null;
}

export interface CostWhatsApp {
  id: string;
  name: string;
  business: string | null;
  currency: string;
  /** Cost per month "YYYY-MM" → amount. */
  months: Record<string, number>;
  /** Cost per category (MARKETING, UTILITY, …) over the whole period. */
  categories: Record<string, number>;
  messages: number;
  error: string | null;
}

export interface CostInvoice {
  id: string;
  number: string;
  date: string;
  due: string | null;
  amount: number;
  currency: string;
  status: string | null;
  type: string | null;
  accounts: string[];
  pdf: string | null;
  business: string;
}

export interface MetaCosts {
  demo: boolean;
  monthKeys: string[];
  accounts: CostAccount[];
  whatsapp: CostWhatsApp[];
  invoices: CostInvoice[];
  notes: string[];
  fetchedAt: string;
}

const STATUS: Record<number, string> = {
  1: "Actief",
  2: "Uitgeschakeld",
  3: "Onbetaald",
  7: "In nazicht",
  8: "Wacht op afrekening",
  9: "In respijtperiode",
  100: "Wordt gesloten",
  101: "Gesloten",
};

/** Meta counts amount_spent and balance in cents (the account's minor unit). */
const minor = (v: unknown) => (Number(v) || 0) / 100;
const ym = (d: string) => d.slice(0, 7);

export function monthKeys(months: number, now = new Date()): string[] {
  const out: string[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    out.push(d.toISOString().slice(0, 7));
  }
  return out;
}

interface RawAccount {
  account_id: string;
  name?: string;
  account_status?: number;
  currency?: string;
  amount_spent?: string;
  balance?: string;
  business?: { id: string; name?: string };
  funding_source_details?: { display_string?: string };
}

const ACCOUNT_FIELDS =
  "account_id,name,account_status,currency,amount_spent,balance,business{id,name},funding_source_details";

async function adAccounts(notes: string[]): Promise<RawAccount[]> {
  const found = new Map<string, RawAccount>();
  for (const b of businessIds()) {
    for (const edge of ["owned_ad_accounts", "client_ad_accounts"]) {
      try {
        for (const a of await graphList<RawAccount>(`${b}/${edge}`, { fields: ACCOUNT_FIELDS }))
          if (a.account_id && !found.has(a.account_id)) found.set(a.account_id, a);
      } catch (e) {
        notes.push(`Advertentieaccounts van business ${b} (${edge}): ${errText(e)}`);
      }
    }
  }
  // The account in the settings, also when no business manager lists it.
  const own = metaConfig().adAccountId.replace(/^act_/, "");
  if (!found.has(own)) {
    try {
      found.set(own, await graphGet<RawAccount>(`act_${own}`, { fields: ACCOUNT_FIELDS }));
    } catch (e) {
      notes.push(`Advertentieaccount ${own}: ${errText(e)}`);
    }
  }
  return [...found.values()];
}

async function accountMonths(id: string, since: string, until: string) {
  const rows = await graphList<{ date_start: string; spend?: string }>(`act_${id}/insights`, {
    level: "account",
    fields: "spend",
    time_increment: "monthly",
    time_range: { since, until },
  });
  const out: Record<string, number> = {};
  for (const r of rows)
    out[ym(r.date_start)] = (out[ym(r.date_start)] ?? 0) + (Number(r.spend) || 0);
  return out;
}

interface RawWaba {
  id: string;
  name?: string;
  currency?: string;
}

interface PricingPoint {
  start: number;
  cost?: number;
  volume?: number;
  pricing_category?: string;
}

async function whatsappAccounts(
  notes: string[],
  start: number,
  end: number,
): Promise<CostWhatsApp[]> {
  const found = new Map<string, RawWaba & { business: string | null }>();
  for (const b of businessIds()) {
    for (const edge of ["owned_whatsapp_business_accounts", "client_whatsapp_business_accounts"]) {
      try {
        for (const w of await graphList<RawWaba>(`${b}/${edge}`, { fields: "id,name,currency" }))
          if (!found.has(w.id)) found.set(w.id, { ...w, business: b });
      } catch (e) {
        notes.push(`WhatsApp-accounts van business ${b} (${edge}): ${errText(e)}`);
      }
    }
  }
  const out: CostWhatsApp[] = [];
  for (const w of found.values()) {
    const row: CostWhatsApp = {
      id: w.id,
      name: w.name ?? w.id,
      business: w.business,
      currency: w.currency ?? "EUR",
      months: {},
      categories: {},
      messages: 0,
      error: null,
    };
    try {
      const r = await graphGet<{
        pricing_analytics?: { data?: Array<{ data_points?: PricingPoint[] }> };
      }>(w.id, {
        fields:
          `pricing_analytics.start(${start}).end(${end}).granularity(DAILY)` +
          `.dimensions(["PRICING_CATEGORY"])`,
      });
      for (const block of r.pricing_analytics?.data ?? [])
        for (const p of block.data_points ?? []) {
          const cost = Number(p.cost) || 0;
          const month = new Date(p.start * 1000).toISOString().slice(0, 7);
          row.months[month] = (row.months[month] ?? 0) + cost;
          const cat = p.pricing_category ?? "ONBEKEND";
          row.categories[cat] = (row.categories[cat] ?? 0) + cost;
          row.messages += Number(p.volume) || 0;
        }
    } catch (e) {
      row.error = errText(e);
    }
    out.push(row);
  }
  return out;
}

interface RawInvoice {
  id: string;
  invoice_id?: string;
  invoice_date?: string;
  due_date?: string;
  amount_due?: { amount?: string; currency?: string; amount_in_hundredths?: string };
  billed_amount_details?: { total_amount?: { amount?: string; currency?: string } };
  payment_status?: string;
  type?: string;
  ad_account_ids?: string[];
  download_uri?: string;
}

/** Monthly invoices: only for businesses on Meta's monthly invoicing (not for card payments). */
async function invoices(notes: string[], since: string, until: string): Promise<CostInvoice[]> {
  const out: CostInvoice[] = [];
  for (const b of businessIds()) {
    try {
      const list = await graphList<RawInvoice>(`${b}/business_invoices`, {
        start_date: since,
        end_date: until,
        fields:
          "id,invoice_id,invoice_date,due_date,amount_due,billed_amount_details,payment_status,type,ad_account_ids,download_uri",
      });
      for (const i of list) {
        const total = i.billed_amount_details?.total_amount ?? i.amount_due;
        out.push({
          id: i.id,
          number: i.invoice_id ?? i.id,
          date: i.invoice_date ?? "",
          due: i.due_date ?? null,
          amount: Number(total?.amount) || 0,
          currency: total?.currency ?? "EUR",
          status: i.payment_status ?? null,
          type: i.type ?? null,
          accounts: i.ad_account_ids ?? [],
          pdf: i.download_uri ?? null,
          business: b,
        });
      }
    } catch (e) {
      notes.push(`Maandfacturen van business ${b}: ${errText(e)}`);
    }
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

export async function metaCosts(months: number): Promise<MetaCosts> {
  const keys = monthKeys(months);
  const fetchedAt = new Date().toISOString();
  const c = metaConfig();
  if (c.demo)
    return {
      demo: true,
      monthKeys: keys,
      accounts: [],
      whatsapp: [],
      invoices: [],
      notes: [],
      fetchedAt,
    };

  const notes: string[] = [];
  const since = `${keys[0]}-01`;
  const until = fetchedAt.slice(0, 10);

  const [raw, whatsapp, invoiceList] = await Promise.all([
    adAccounts(notes),
    whatsappAccounts(notes, Math.floor(Date.parse(since) / 1000), Math.floor(Date.now() / 1000)),
    invoices(notes, since, until),
  ]);

  const accounts: CostAccount[] = [];
  // A few at a time: Meta limits calls per account, not per token.
  for (let i = 0; i < raw.length; i += 4) {
    const chunk = await Promise.all(
      raw.slice(i, i + 4).map(async (a): Promise<CostAccount> => {
        const row: CostAccount = {
          id: a.account_id,
          name: a.name ?? a.account_id,
          business: a.business?.name ?? null,
          status: STATUS[a.account_status ?? 0] ?? String(a.account_status ?? "?"),
          currency: a.currency ?? "EUR",
          lifetime: minor(a.amount_spent),
          balance: minor(a.balance),
          payment: a.funding_source_details?.display_string ?? null,
          months: {},
          error: null,
        };
        try {
          row.months = await accountMonths(a.account_id, since, until);
        } catch (e) {
          row.error = errText(e);
        }
        return row;
      }),
    );
    accounts.push(...chunk);
  }
  const total = (m: Record<string, number>) => Object.values(m).reduce((s, v) => s + v, 0);
  accounts.sort((a, b) => total(b.months) - total(a.months) || a.name.localeCompare(b.name));
  whatsapp.sort((a, b) => total(b.months) - total(a.months));

  return {
    demo: false,
    monthKeys: keys,
    accounts,
    whatsapp,
    invoices: invoiceList,
    notes,
    fetchedAt,
  };
}
