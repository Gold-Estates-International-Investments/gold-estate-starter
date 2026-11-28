/**
 * Briefing for the automatic guide writer (scripts/pms-import/write-guide.mjs): what buyers ask
 * and struggle with, per market (es = Spain, ae = Dubai). Sources:
 *  - Google Search Console: questions, queries on positions 8–15, top queries (last 8 weeks);
 *  - the messages in website leads (PMS) of the last 6 months;
 *  - GOAT (get-all-leads) and HighLevel (recent conversations), when their keys work.
 * Everything that leaves this module is anonymous: no names, e-mail addresses, phone numbers
 * or links. Each source fails on its own; the briefing then says why in `notes`.
 */
import { crmFetch, TRACKING_IDS } from "@/lib/lead.server";

type Market = "es" | "ae";

const DUBAI =
  /dubai|dubay|duba[ïi]|emira|\buae\b|\bvae\b|\beau\b|abu ?dhabi|sharjah|ras al|ajman|dirham|\baed\b|golden visa|gouden visum|\bjvc\b|\bjlt\b|jumeirah|business bay|palm jumeirah|\bdld\b|\brera\b|oqood|ejari/i;

export function marketOf(text: string): Market {
  return DUBAI.test(text) ? "ae" : "es";
}

/** Text without e-mail addresses, phone numbers, links and greetings with a name. */
export function anonymize(text: string): string {
  return (
    text
      .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[e-mail]")
      .replace(/https?:\/\/\S+|www\.\S+/gi, "[link]")
      .replace(/\+?\d[\d\s().-]{6,}\d/g, "[nummer]")
      .replace(
        /\b(mijn naam is|je m'appelle|my name is|me llamo|ich hei(ss|ß)e|nazywam si[eę])\s+[^\s,.!?]+(\s+[^\s,.!?]+)?/gi,
        "$1 [naam]",
      )
      // A name after a closing greeting ("Groeten, Jan", "Kind regards, Anna Smit").
      .replace(
        /\b(groet(en|jes)?|mvg|kind regards|best regards|regards|cordialement|saludos|gr(ü|ue)(ß|ss)e|pozdrawiam)([,!.]?\s+)[^\s,.!?]+(\s+[^\s,.!?]+)?\s*$/i,
        "$1$5[naam]",
      )
      .replace(/\s+/g, " ")
      .trim()
  );
}

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
}

type Row = { key?: string; clicks?: number; impressions?: number; avg_position?: number };

function split(rows: Row[], take: number) {
  const out: Record<Market, Array<{ q: string; impressions: number; position: number }>> = {
    es: [],
    ae: [],
  };
  for (const r of rows) {
    if (!r.key) continue;
    const m = marketOf(r.key);
    if (out[m].length < take)
      out[m].push({
        q: r.key,
        impressions: Number(r.impressions ?? 0),
        position: Math.round(Number(r.avg_position ?? 0) * 10) / 10,
      });
  }
  return out;
}

/** Free-text fields of a GOAT lead (notes, transcripts, …), never names or contact data. */
function goatTexts(item: unknown): string[] {
  if (!item || typeof item !== "object") return [];
  const out: string[] = [];
  for (const [k, v] of Object.entries(item as Record<string, unknown>)) {
    if (!/note|message|transcript|comment|remark|interest|question|description|summary/i.test(k))
      continue;
    if (typeof v === "string" && v.trim().length >= 15) out.push(v);
    else if (Array.isArray(v))
      for (const x of v)
        if (typeof x === "string" && x.trim().length >= 15) out.push(x);
        else if (x && typeof x === "object") out.push(...goatTexts(x));
  }
  return out;
}

async function fromGoat(notes: string[]): Promise<string[]> {
  const key = process.env["GOAT_API_KEY"];
  if (!key) {
    notes.push("GOAT: GOAT_API_KEY ontbreekt");
    return [];
  }
  try {
    const url =
      process.env["GOAT_ALL_LEADS_URL"] ||
      "https://n8n.srv1410779.hstgr.cloud/webhook/get-all-leads";
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) {
      notes.push(`GOAT antwoordde ${res.status}`);
      return [];
    }
    const body = (await res.json()) as unknown;
    const list = Array.isArray(body)
      ? body
      : (Object.values((body ?? {}) as Record<string, unknown>).find(Array.isArray) ?? []);
    const texts = (list as unknown[]).slice(-300).flatMap(goatTexts);
    if (!texts.length) notes.push("GOAT: geen vrije tekst (notities) gevonden in de leads");
    return texts;
  } catch (err) {
    notes.push(`GOAT: ${String(err).slice(0, 120)}`);
    return [];
  }
}

async function fromHighLevel(notes: string[]): Promise<string[]> {
  const key = process.env["CRM_API_KEY"];
  if (!key) {
    notes.push("HighLevel: CRM_API_KEY ontbreekt");
    return [];
  }
  try {
    const qs = new URLSearchParams({
      locationId: TRACKING_IDS.locationId,
      limit: "100",
      sortBy: "last_message_date",
      sort: "desc",
    });
    const res = await crmFetch(`/conversations/search?${qs}`, { method: "GET" }, key);
    if (!res.ok) {
      notes.push(`HighLevel antwoordde ${res.status}`);
      return [];
    }
    const body = (await res.json()) as {
      conversations?: Array<{ lastMessageBody?: string; lastMessageDirection?: string }>;
    };
    return (body.conversations ?? [])
      .filter((c) => c.lastMessageDirection !== "outbound")
      .map((c) => c.lastMessageBody ?? "")
      .filter((t) => t.trim().length >= 15);
  } catch (err) {
    notes.push(`HighLevel: ${String(err).slice(0, 120)}`);
    return [];
  }
}

export async function guideBrief() {
  const db = await admin();
  const notes: string[] = [];

  const { seoSummary } = await import("@/lib/gsc.server");
  let gsc: Awaited<ReturnType<typeof seoSummary>> | null = null;
  try {
    gsc = await seoSummary(300);
  } catch (err) {
    notes.push(`Search Console: ${String(err).slice(0, 120)}`);
  }

  const since = new Date(Date.now() - 183 * 864e5).toISOString();
  const leads = await db
    .from("leads")
    .select("interest, message, language")
    .gte("created_at", since)
    .not("message", "is", null)
    .order("created_at", { ascending: false })
    .limit(400);
  if (leads.error) notes.push(`Aanvragen: ${leads.error.message}`);

  const guides = await db
    .from("blog_posts")
    .select("topic, legacy_urls, blog_post_translations(locale, title)")
    .eq("kind", "guide");
  if (guides.error) notes.push(`Gidsen: ${guides.error.message}`);

  const posts = await db
    .from("blog_post_translations")
    .select("title, blog_posts!inner(kind, status)")
    .eq("locale", "nl")
    .eq("blog_posts.status", "published")
    .neq("blog_posts.kind", "guide")
    .limit(400);

  const [goat, ghl] = await Promise.all([fromGoat(notes), fromHighLevel(notes)]);

  const messages: Record<Market, string[]> = { es: [], ae: [] };
  const add = (m: Market, t: string) => {
    const clean = anonymize(t).slice(0, 500);
    if (clean.length >= 15 && messages[m].length < 120 && !messages[m].includes(clean))
      messages[m].push(clean);
  };
  for (const l of (leads.data ?? []) as Array<{ interest: string | null; message: string }>) {
    const m: Market = l.interest === "ae" ? "ae" : l.interest === "es" ? "es" : marketOf(l.message);
    add(m, l.message);
    if (l.interest === "both") add(m === "ae" ? "es" : "ae", l.message);
  }
  for (const t of [...goat, ...ghl]) add(marketOf(t), t);

  type G = {
    topic: string;
    legacy_urls: string[] | null;
    blog_post_translations: Array<{ locale: string; title: string }>;
  };
  const existing = ((guides.data ?? []) as G[]).map((g) => ({
    key: (g.legacy_urls ?? []).find((u) => u.startsWith("guide:"))?.slice(6) ?? "",
    topic: g.topic,
    title:
      g.blog_post_translations.find((t) => t.locale === "nl")?.title ??
      g.blog_post_translations[0]?.title ??
      "",
  }));

  return {
    generatedAt: new Date().toISOString(),
    period: gsc?.period ?? null,
    questions: split((gsc?.questions ?? []) as Row[], 60),
    opportunities: split((gsc?.opportunities ?? []) as Row[], 60),
    topQueries: split((gsc?.topQueries ?? []) as Row[], 60),
    messages,
    counts: {
      leadMessages: (leads.data ?? []).length,
      goat: goat.length,
      highlevel: ghl.length,
    },
    existingGuides: existing,
    blogTitles: ((posts.data ?? []) as Array<{ title: string }>).map((p) => p.title),
    notes,
  };
}
