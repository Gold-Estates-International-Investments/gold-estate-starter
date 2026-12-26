/**
 * Partner engine (Bruno, 12 Dec 2026; db/pms/096). Three steps, all automatic:
 *
 *  1. Discovery (GitHub Action "Partner discovery", weekly): scripts/outreach/discover.mjs asks
 *     for the towns with our homes (partner_towns), searches OpenStreetMap around each one and
 *     saves what it finds (partner_save): hotels, restaurants, attractions, notaries, lawyers
 *     with a website. Every new place gets a preview page (concept, secret link) from a fixed
 *     template in English, Dutch and Spanish: no AI, no cost.
 *  2. Outreach (GitHub Action "Partner outreach", workdays): outreach_due gives the mails for
 *     today within 300 a month (first mails and one reminder after 7 days), the script sends
 *     them from bruno@gold-estates.com and reports back (outreach_done). Stop list, a reply or
 *     "afgewezen" stops all mail to that place.
 *  3. Conversations (db/pms/108): the outreach script reads Bruno's mailbox over IMAP and
 *     reports who answered, so the reminder never goes to someone who replied. It puts an answer
 *     ready as a draft in Gmail, and sends a follow-up 7, 14 and 30 days after Bruno's last mail.
 *
 * Public pages only show public facts (name, address, website, phone), never an e-mail.
 */

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
}

const fail = (m: string): never => {
  throw new Error(m);
};

export const MONTHLY_MAILS = 300;
export const REMINDER_DAYS = 7;

/**
 * Bruno's weighting (12 Dec 2026): share of the new partner mails and of the discovery per
 * area. Places outside these areas are not contacted.
 */
export const AREA_WEIGHTS = {
  "costa-blanca": 0.35,
  "costa-del-sol": 0.15,
  "costa-calida-almeria": 0.15,
  tenerife: 0.15,
  dubai: 0.2,
} as const;
export type Area = keyof typeof AREA_WEIGHTS;

/** The weighting area of a place or town, from its market and region (src/lib/areas.ts). */
export function areaOf(
  market: string | null | undefined,
  region: string | null | undefined,
): Area | null {
  if ((market ?? "").toLowerCase() === "ae") return "dubai";
  const r = (region ?? "").toLowerCase();
  if (r.includes("costa blanca")) return "costa-blanca";
  if (r.includes("costa del sol")) return "costa-del-sol";
  if (
    r.includes("calida") ||
    r.includes("cálida") ||
    r.includes("almeria") ||
    r.includes("almería")
  )
    return "costa-calida-almeria";
  if (r.includes("tenerife")) return "tenerife";
  return null;
}

/**
 * Which area gets the next slot: the one furthest below its share, counting what was already
 * sent this month and what is already picked today. Pure, tested in bun-tests/partners.test.ts.
 */
export function nextArea(counts: Partial<Record<Area, number>>, available: Set<Area>): Area | null {
  const total = Object.values(counts).reduce((s, n) => s + (n ?? 0), 0) + 1;
  let best: Area | null = null;
  let gap = -Infinity;
  for (const a of Object.keys(AREA_WEIGHTS) as Area[]) {
    if (!available.has(a)) continue;
    const g = AREA_WEIGHTS[a] - (counts[a] ?? 0) / total;
    if (g > gap) {
      gap = g;
      best = a;
    }
  }
  return best;
}

export type PlaceKind = "hotel" | "restaurant" | "attractie" | "notaris" | "advocaat";

export interface FoundPlace {
  osmId: string;
  kind: PlaceKind;
  name: string;
  url: string;
  email?: string | null | undefined;
  phone?: string | null | undefined;
  address?: string | null | undefined;
  postcode?: string | null | undefined;
  lat: number;
  lng: number;
  town: string;
  region?: string | null | undefined;
  market: "es" | "ae";
  /** Free Wikimedia Commons photo (db/pms/097), with maker and licence. */
  imageUrl?: string | null | undefined;
  imageCredit?: string | null | undefined;
  imagePage?: string | null | undefined;
}

/** Towns with homes for sale, biggest first, with their centre (site_places, db/pms/057). */
export async function partnerTowns(min = 5) {
  const db = await admin();
  const r = await db.rpc("site_places");
  if (r.error) fail(r.error.message);
  const rows = (r.data ?? []) as Array<{
    name: string;
    kind: string;
    country_code: string;
    region: string | null;
    available: number;
    lat: number | null;
    lng: number | null;
  }>;
  return rows
    .filter(
      (p) =>
        // Spain: towns; Dubai is one town, so its districts (Dubai Marina, Business Bay, …).
        (p.country_code.toLowerCase() === "ae" ? p.kind === "area" : p.kind === "town") &&
        p.lat != null &&
        p.lng != null &&
        p.available >= min,
    )
    .sort((a, b) => b.available - a.available)
    .map((p) => ({
      area: areaOf(p.country_code, p.region),
      town: p.name,
      region: p.region,
      market: p.country_code.toLowerCase() === "ae" ? "ae" : "es",
      homes: p.available,
      lat: p.lat,
      lng: p.lng,
    }))
    .filter((t) => t.area !== null);
}

export const slugify = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 70);

const WHAT: Record<PlaceKind, { en: string; nl: string; es: string }> = {
  hotel: { en: "hotel", nl: "hotel", es: "hotel" },
  restaurant: { en: "restaurant", nl: "restaurant", es: "restaurante" },
  attractie: { en: "place to visit", nl: "plek om te bezoeken", es: "lugar para visitar" },
  notaris: { en: "notary", nl: "notaris", es: "notaría" },
  advocaat: { en: "law firm", nl: "advocatenkantoor", es: "despacho de abogados" },
};

/**
 * The preview page from the fixed template (English is the page language; Dutch and Spanish
 * as translations). Only facts we have: name, kind, town, address, website.
 */
export function templatePage(p: FoundPlace) {
  const w = WHAT[p.kind];
  const where = p.address ? `${p.address}, ${p.town}` : p.town;
  const isPlace = p.kind === "hotel" || p.kind === "restaurant" || p.kind === "attractie";
  const en = {
    title: `${p.name}, ${p.town}`,
    intro: `${p.name} is a ${w.en} in ${p.town}. We recommend it to the clients who come to ${p.town} with Gold Estates to view homes.`,
    body: isPlace
      ? `## ${p.name}\n\n${p.name} is a ${w.en} at ${where}. More information and bookings on its own website.\n\n## Why we recommend it\n\nGold Estates | International Investments is a Belgian real estate agency with a team in Belgium, Spain and Dubai. Our clients often spend two or three days in ${p.town} to view homes, and they ask us where to stay, eat and what to see between viewings. This page is part of our guide for them.\n\n## Homes in ${p.town}\n\nBelow you find a selection of our homes in and around ${p.town}.`
      : `## ${p.name}\n\n${p.name} is a ${w.en} at ${where}.\n\n## Why we work with local professionals\n\nGold Estates | International Investments is a Belgian real estate agency with a team in Belgium, Spain and Dubai. Buyers of a home in ${p.town} need a trusted local ${w.en}; this page is part of our guide for them.\n\n## Homes in ${p.town}\n\nBelow you find a selection of our homes in and around ${p.town}.`,
  };
  const nl = {
    title: `${p.name}, ${p.town}`,
    intro: `${p.name} is een ${w.nl} in ${p.town}. We raden het aan aan de klanten die met Gold Estates naar ${p.town} komen om woningen te bezichtigen.`,
    body: isPlace
      ? `## ${p.name}\n\n${p.name} is een ${w.nl} op ${where}. Meer informatie en reserveren via de eigen website.\n\n## Waarom we het aanraden\n\nGold Estates | International Investments is een Belgisch vastgoedkantoor met een team in België, Spanje en Dubai. Onze klanten brengen vaak twee of drie dagen door in ${p.town} om woningen te bezichtigen, en vragen ons waar ze kunnen logeren, eten en wat ze tussendoor kunnen zien. Deze pagina hoort bij onze gids voor hen.\n\n## Woningen in ${p.town}\n\nHieronder vind je een selectie van onze woningen in en rond ${p.town}.`
      : `## ${p.name}\n\n${p.name} is een ${w.nl} op ${where}.\n\n## Waarom we met lokale professionals werken\n\nGold Estates | International Investments is een Belgisch vastgoedkantoor met een team in België, Spanje en Dubai. Wie een woning koopt in ${p.town}, heeft een betrouwbare lokale ${w.nl} nodig; deze pagina hoort bij onze gids voor hen.\n\n## Woningen in ${p.town}\n\nHieronder vind je een selectie van onze woningen in en rond ${p.town}.`,
  };
  const es = {
    title: `${p.name}, ${p.town}`,
    intro: `${p.name} es un ${w.es} en ${p.town}. Lo recomendamos a los clientes que vienen a ${p.town} con Gold Estates para visitar viviendas.`,
    body: isPlace
      ? `## ${p.name}\n\n${p.name} es un ${w.es} en ${where}. Más información y reservas en su propia web.\n\n## Por qué lo recomendamos\n\nGold Estates | International Investments es una agencia inmobiliaria belga con equipo en Bélgica, España y Dubái. Nuestros clientes suelen pasar dos o tres días en ${p.town} para visitar viviendas y nos preguntan dónde alojarse, comer y qué ver entre visitas. Esta página forma parte de nuestra guía para ellos.\n\n## Viviendas en ${p.town}\n\nA continuación encontrará una selección de nuestras viviendas en ${p.town} y alrededores.`
      : `## ${p.name}\n\n${p.name} es un ${w.es} en ${where}.\n\n## Por qué trabajamos con profesionales locales\n\nGold Estates | International Investments es una agencia inmobiliaria belga con equipo en Bélgica, España y Dubái. Quien compra una vivienda en ${p.town} necesita un ${w.es} local de confianza; esta página forma parte de nuestra guía para ellos.\n\n## Viviendas en ${p.town}\n\nA continuación encontrará una selección de nuestras viviendas en ${p.town} y alrededores.`,
  };
  return { en, translations: { nl, es } };
}

/** Saves places found by discovery; existing ones (same OSM id or same website) are skipped. */
export async function savePlaces(places: FoundPlace[]) {
  const db = await admin();
  let added = 0;
  let skipped = 0;
  for (const p of places) {
    const page = templatePage(p);
    const base = slugify(`${p.name}-${p.town}`) || `place-${slugify(p.osmId)}`;
    const row = {
      name: p.name.slice(0, 200),
      url: p.url,
      kind: p.kind === "notaris" || p.kind === "advocaat" ? p.kind : "partner",
      place_type:
        p.kind === "hotel" || p.kind === "restaurant" || p.kind === "attractie" ? p.kind : null,
      market: p.market,
      language: p.market === "es" ? "es" : "en",
      why: `Gevonden in OpenStreetMap bij ${p.town} (${p.kind})`,
      contact: p.email ?? null,
      email: p.email ? p.email.toLowerCase() : null,
      target_url: null,
      status: "idee",
      osm_id: p.osmId,
      found_by: "osm",
      lat: p.lat,
      lng: p.lng,
      page_town: p.town,
      page_region: p.region ?? null,
      page_address: p.address ?? null,
      page_postcode: p.postcode ?? null,
      page_phone: p.phone ?? null,
      page_slug: base,
      page_locale: "en",
      page_status: "concept",
      page_title: page.en.title,
      page_intro: page.en.intro,
      page_body: page.en.body,
      page_translations: page.translations,
      image_url: p.imageUrl ?? null,
      image_credit: p.imageUrl ? (p.imageCredit ?? null) : null,
      image_page: p.imageUrl ? (p.imagePage ?? null) : null,
    };
    let r = await db.from("link_prospects").insert(row);
    if (r.error && /page_slug/.test(r.error.message)) {
      r = await db
        .from("link_prospects")
        .insert({ ...row, page_slug: `${base.slice(0, 62)}-${slugify(p.osmId).slice(-6)}` });
    }
    if (r.error) {
      if (!/duplicate key|unique/i.test(r.error.message)) fail(`${p.name}: ${r.error.message}`);
      skipped++;
      // Known place: only add a photo it did not have yet.
      if (p.imageUrl)
        await db
          .from("link_prospects")
          .update({
            image_url: p.imageUrl,
            image_credit: p.imageCredit ?? null,
            image_page: p.imagePage ?? null,
          })
          .eq("osm_id", p.osmId)
          .is("image_url", null);
    } else added++;
  }
  return { added, skipped };
}

const startOfMonth = () => {
  const now = new Date();
  const b = new Date(now.toLocaleString("en-US", { timeZone: "Europe/Brussels" }));
  return new Date(Date.UTC(b.getFullYear(), b.getMonth(), 1) - 2 * 3600e3);
};

/** Workdays (Mon–Fri) left this month, today included. */
function workdaysLeft() {
  const now = new Date();
  const b = new Date(now.toLocaleString("en-US", { timeZone: "Europe/Brussels" }));
  const last = new Date(b.getFullYear(), b.getMonth() + 1, 0).getDate();
  let n = 0;
  for (let d = b.getDate(); d <= last; d++) {
    const wd = new Date(b.getFullYear(), b.getMonth(), d).getDay();
    if (wd !== 0 && wd !== 6) n++;
  }
  return Math.max(1, n);
}

async function stopped(db: Awaited<ReturnType<typeof admin>>) {
  const r = await db.from("outreach_stop").select("value");
  if (r.error) fail(r.error.message);
  return new Set(((r.data ?? []) as Array<{ value: string }>).map((x) => x.value.toLowerCase()));
}

const isStopped = (stop: Set<string>, email: string) =>
  stop.has(email.toLowerCase()) || stop.has(`@${email.toLowerCase().split("@")[1] ?? ""}`);

/**
 * Today's mails: reminders first (7 days after the first mail, no reply), then new places,
 * within what is left of 300 this month, spread over the workdays left.
 */
export async function outreachDue(site: string, max?: number) {
  const db = await admin();
  const since = startOfMonth().toISOString();
  const [first, rem] = await Promise.all([
    db.from("link_prospects").select("id", { count: "exact", head: true }).gte("mailed_at", since),
    db
      .from("link_prospects")
      .select("id", { count: "exact", head: true })
      .gte("reminded_at", since),
  ]);
  if (first.error) fail(first.error.message);
  if (rem.error) fail(rem.error.message);
  const sent = (first.count ?? 0) + (rem.count ?? 0);
  const left = Math.max(0, MONTHLY_MAILS - sent);
  const today = Math.min(max ?? 999, Math.ceil(left / workdaysLeft()));
  if (today <= 0) return { sentThisMonth: sent, left, mails: [] };

  const stop = await stopped(db);
  const cols =
    "id, name, url, email, kind, place_type, market, page_region, page_town, page_slug, page_token, outreach_step, mailed_at, status, lat, lng";
  const remindBefore = new Date(Date.now() - REMINDER_DAYS * 86400e3).toISOString();
  const reminders = await db
    .from("link_prospects")
    .select(cols)
    .eq("status", "gemaild")
    .eq("outreach_step", 1)
    .is("replied_at", null)
    .lte("mailed_at", remindBefore)
    .order("mailed_at")
    .limit(today);
  if (reminders.error) fail(reminders.error.message);
  const fresh = await db
    .from("link_prospects")
    .select(cols)
    .eq("status", "idee")
    .eq("outreach_step", 0)
    .not("email", "is", null)
    .not("page_slug", "is", null)
    .order("created_at")
    .limit(2000);
  if (fresh.error) fail(fresh.error.message);
  const sentRows = await db
    .from("link_prospects")
    .select("market, page_region")
    .gte("mailed_at", since);
  if (sentRows.error) fail(sentRows.error.message);

  type Row = {
    id: number;
    name: string;
    url: string;
    email: string;
    kind: string;
    place_type: string | null;
    market: string | null;
    page_region: string | null;
    page_town: string | null;
    page_slug: string;
    page_token: string;
    outreach_step: number;
    mailed_at: string | null;
    lat: number | null;
    lng: number | null;
  };
  const seen = new Set<string>();
  const mails: Array<Row & { step: 1 | 2; preview: { en: string; es: string; nl: string } }> = [];
  const ok = (r: Row) => !!r.email && !isStopped(stop, r.email) && !seen.has(r.email.toLowerCase());
  const add = (r: Row, step: 1 | 2) => {
    seen.add(r.email.toLowerCase());
    const q = `?voorbeeld=${r.page_token}`;
    mails.push({
      ...r,
      step,
      preview: {
        en: `${site}/partners/${r.page_slug}${q}`,
        es: `${site}/es/partners/${r.page_slug}${q}`,
        nl: `${site}/nl/partners/${r.page_slug}${q}`,
      },
    });
  };
  // Reminders first (they belong to mails already sent).
  for (const r of (reminders.data as Row[]) ?? []) {
    if (mails.length >= today) break;
    if (ok(r)) add(r, 2);
  }
  // New places, by Bruno's weighting per area.
  const counts: Partial<Record<Area, number>> = {};
  for (const r of (sentRows.data ?? []) as Array<{
    market: string | null;
    page_region: string | null;
  }>) {
    const a = areaOf(r.market, r.page_region);
    if (a) counts[a] = (counts[a] ?? 0) + 1;
  }
  const queues = new Map<Area, Row[]>();
  for (const r of (fresh.data as Row[]) ?? []) {
    const a = areaOf(r.market, r.page_region);
    if (!a || !ok(r)) continue;
    queues.set(a, [...(queues.get(a) ?? []), r]);
  }
  while (mails.length < today) {
    const available = new Set([...queues].filter(([, q]) => q.length > 0).map(([a]) => a));
    const a = nextArea(counts, available);
    if (!a) break;
    const r = queues.get(a)!.shift()!;
    if (!ok(r)) continue;
    add(r, 1);
    counts[a] = (counts[a] ?? 0) + 1;
  }
  return { sentThisMonth: sent, left, perArea: counts, mails };
}

/** The script reports what it sent (or what failed). */
export async function outreachDone(
  results: Array<{ id: number; step: 1 | 2; ok: boolean; error?: string | undefined }>,
) {
  const db = await admin();
  const now = new Date().toISOString();
  for (const r of results) {
    // "hold:": the place is not (or not surely) what the mail would call it; Bruno checks it
    // in PMS → SEO → Links under "Te contacteren" (23 Dec 2026).
    const patch = !r.ok
      ? (r.error ?? "").startsWith("hold:")
        ? { status: "te_contacteren", outreach_error: (r.error ?? "").slice(0, 400) }
        : (r.error ?? "").startsWith("skip:")
          ? { status: "afgewezen", outreach_error: (r.error ?? "").slice(0, 400) }
          : { outreach_error: (r.error ?? "unknown").slice(0, 400) }
      : r.step === 1
        ? { status: "gemaild", outreach_step: 1, mailed_at: now, outreach_error: null }
        : { outreach_step: 2, reminded_at: now, outreach_error: null };
    const u = await db.from("link_prospects").update(patch).eq("id", r.id);
    if (u.error) fail(u.error.message);
  }
  return { saved: results.length };
}

/** Addresses that do not exist: never mailed again. */
export async function outreachBounced(emails: string[]) {
  const db = await admin();
  for (const e of [...new Set(emails.map((x) => x.toLowerCase()))]) {
    const s = await db.from("outreach_stop").upsert({ value: e, reason: "bounce" });
    if (s.error) fail(s.error.message);
    const u = await db
      .from("link_prospects")
      .update({ outreach_error: "bounce", status: "afgewezen" })
      .eq("email", e)
      .is("replied_at", null);
    if (u.error) fail(u.error.message);
  }
  return { bounced: emails.length };
}

/** Every place we mailed that is still open or answered: the script matches the mailbox to it. */
export async function outreachConversations() {
  const db = await admin();
  const prospects: unknown[] = [];
  for (let from = 0; ; from += 1000) {
    const r = await db
      .from("link_prospects")
      .select(
        "id, name, url, email, kind, place_type, page_town, page_slug, page_token, page_status, mailed_at, replied_at, reply_from, reply_kind, answered_at, draft_at, followups, link_url, link_ok",
      )
      .not("mailed_at", "is", null)
      .in("status", ["gemaild", "geantwoord", "online"])
      .order("id")
      .range(from, from + 999);
    if (r.error) fail(r.error.message);
    prospects.push(...(r.data ?? []));
    if ((r.data ?? []).length < 1000) break;
  }
  // On the stop list: answers are still seen, but no automatic follow-up goes out.
  const stop = await stopped(db);
  return {
    prospects: (prospects as Array<{ email: string | null; reply_from: string | null }>).map(
      (p) => ({
        ...p,
        stopped: [p.email, p.reply_from].some((e) => !!e && isStopped(stop, e)),
      }),
    ),
  };
}

interface ConversationSave {
  seen?:
    | Array<{ id: number; replyFrom: string; repliedAt: string; answeredAt: string | null }>
    | undefined;
  drafts?:
    | Array<{
        id: number;
        step: "answer" | "followup";
        kind?: "ja" | "vraag" | "later" | "neen" | "overig" | undefined;
        summary?: string | undefined;
        todo?: string | undefined;
        followups: number;
        /** An automatic follow-up that was sent. */
        sent: boolean;
      }>
    | undefined;
  links?: Array<{ id: number; linkUrl: string }> | undefined;
}

/** What the script found (answers), put ready (drafts) or saw on their site (our link). */
export async function conversationSave(x: ConversationSave) {
  const db = await admin();
  const now = new Date().toISOString();
  const save = async (id: number, patch: Record<string, unknown>) => {
    const u = await db
      .from("link_prospects")
      .update({ ...patch, updated_at: now })
      .eq("id", id);
    if (u.error) fail(u.error.message);
  };
  for (const s of x.seen ?? []) {
    await save(s.id, {
      reply_from: s.replyFrom.toLowerCase(),
      replied_at: s.repliedAt,
      answered_at: s.answeredAt,
    });
    // "Afgewezen" and "online" stay as they are.
    const u = await db
      .from("link_prospects")
      .update({ status: "geantwoord" })
      .eq("id", s.id)
      .eq("status", "gemaild");
    if (u.error) fail(u.error.message);
  }
  for (const d of x.drafts ?? [])
    await save(d.id, {
      followups: d.followups,
      reply_kind: d.kind ?? "overig",
      reply_summary: d.summary ?? null,
      reply_todo: d.todo || null,
      ...(d.step === "answer" ? { draft_at: now } : {}),
      // The next follow-up counts from this one.
      ...(d.sent ? { answered_at: now } : {}),
    });
  for (const l of x.links ?? [])
    await save(l.id, {
      status: "online",
      link_url: l.linkUrl,
      link_ok: true,
      link_checked_at: now,
    });
  return { saved: (x.seen ?? []).length + (x.drafts ?? []).length + (x.links ?? []).length };
}

const KIND_NL: Record<string, string> = {
  ja: "wil meedoen",
  vraag: "heeft een vraag",
  later: "nu niet, later misschien",
  neen: "wil niet",
  overig: "antwoordde",
};

/** One WhatsApp message to Bruno: which drafts are ready in Gmail and which links are online. */
export async function conversationNotice(ids: number[], failed: number) {
  if (!ids.length && !failed) return { notified: false };
  const db = await admin();
  const r = await db
    .from("link_prospects")
    .select("name, page_town, status, reply_kind, reply_summary, reply_todo, followups")
    .in("id", ids);
  if (r.error) fail(r.error.message);
  const rows = (r.data ?? []) as Array<{
    name: string;
    page_town: string | null;
    status: string;
    reply_kind: string | null;
    reply_summary: string | null;
    reply_todo: string | null;
    followups: number;
  }>;
  const lines = rows.map((x) => {
    if (x.status === "online") return `${x.name}: onze link staat online.`;
    if (x.followups > 0) return `${x.name}: opvolging ${x.followups} van 3 is verstuurd.`;
    return `${x.name} ${KIND_NL[x.reply_kind ?? "overig"]}. ${x.reply_todo ? `Te doen: ${x.reply_todo}` : ""}`.trim();
  });
  if (failed)
    lines.push(
      `${failed} antwoord${failed === 1 ? "" : "en"} zonder concept: kijk zelf in je mailbox.`,
    );
  const { notify } = await import("./notify.server");
  await notify(
    "nieuws van je partners",
    `${lines.join("\n")}\nAntwoorden staan klaar in Gmail (bruno@gold-estates.be) bij Concepten: die verstuur je zelf.`,
  );
  return { notified: true };
}

/** Last month's results in one line, for the report on the 1st. */
export async function partnerMonthLine(now = new Date()): Promise<string> {
  const { byMonth, monthLine, monthOf } = await import("./partner-stats");
  const db = await admin();
  const since = new Date(now.getTime() - 40 * 86400e3).toISOString();
  const r = await db
    .from("link_prospects")
    .select("kind, place_type, mailed_at, replied_at, reply_kind, link_found_at")
    .or(`mailed_at.gte.${since},replied_at.gte.${since},link_found_at.gte.${since}`)
    .limit(1000);
  if (r.error) fail(r.error.message);
  const last = new Date(now.getTime() - 5 * 86400e3);
  const key = monthOf(last.toISOString());
  const name = last.toLocaleDateString("nl-BE", { timeZone: "Europe/Brussels", month: "long" });
  return monthLine(
    byMonth((r.data ?? []) as Parameters<typeof byMonth>[0]).find((c) => c.key === key),
    name,
  );
}

/** Recently mailed addresses (for the reply check). */
export async function outreachMailed(days = 30) {
  const db = await admin();
  const r = await db
    .from("link_prospects")
    .select("email")
    .not("mailed_at", "is", null)
    .is("replied_at", null)
    .gte("mailed_at", new Date(Date.now() - days * 86400e3).toISOString());
  if (r.error) fail(r.error.message);
  return {
    emails: ((r.data ?? []) as Array<{ email: string | null }>).map((x) => x.email).filter(Boolean),
  };
}
