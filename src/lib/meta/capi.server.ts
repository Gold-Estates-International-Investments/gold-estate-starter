/**
 * Sends qualified-lead and sale events to the Conversions API of dataset META_DATASET_ID
 * ("GOAT | Gold Estates V1"), docs/meta-ads.md §6. Only leads with consent (db/pms/078) that are
 * not tests; hashed identifiers only (capi.ts); one event per lead and kind (meta_capi_events,
 * event_id is what Meta deduplicates on). In demo mode nothing is sent and nothing is noted.
 */
import {
  buildEvent,
  buildWebLeadEvent,
  eventId,
  isTooOld,
  mayBeSent,
  type CapiEventName,
  type CapiLead,
} from "./capi";
import { metaConfig } from "./config.server";
import { MetaApiError, graphGet } from "./graph.server";

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
}

type Row = CapiLead & {
  qualified_at: string | null;
  viewing_at: string | null;
  sold_at: string | null;
  sale_value: number | null;
};

async function post(
  datasetId: string,
  events: unknown[],
  testCode: string | null,
  timeoutMs = 30_000,
) {
  const c = metaConfig();
  const res = await fetch(`https://graph.facebook.com/${c.graphVersion}/${datasetId}/events`, {
    method: "POST",
    headers: { Authorization: `Bearer ${c.token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ data: events, ...(testCode ? { test_event_code: testCode } : {}) }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const json = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
  if (!res.ok || json.error)
    throw new MetaApiError(
      (json.error?.message ?? `Meta antwoordde ${res.status}`)
        .split(c.token ?? "\u0000")
        .join("<token>"),
      res.status,
    );
}

/** Sends the events that are due (max. `limit` leads per run). */
export async function sendConversions(limit = 200) {
  const c = metaConfig();
  const db = await admin();
  const since = new Date(Date.now() - 8 * 864e5).toISOString();
  const { data, error } = await db
    .from("leads")
    .select(
      "id, name, email, phone, country, consent_at, is_test, fbc, fbp, meta_leadgen_id, page, qualified_at, viewing_at, sold_at, sale_value",
    )
    .not("consent_at", "is", null)
    .eq("is_test", false)
    .or(`qualified_at.gte."${since}",viewing_at.gte."${since}",sold_at.gte."${since}"`)
    .limit(limit);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as Row[];
  if (!rows.length) return { demo: c.demo, due: 0, sent: 0, failed: 0, tooOld: 0 };

  const { data: done } = await db
    .from("meta_capi_events")
    .select("event_id")
    .in(
      "lead_id",
      rows.map((r) => r.id),
    );
  const sentIds = new Set(((done ?? []) as Array<{ event_id: string }>).map((d) => d.event_id));

  const due: Array<{ lead: Row; name: CapiEventName; at: Date }> = [];
  for (const lead of rows) {
    if (!mayBeSent(lead)) continue;
    const qualified = lead.qualified_at ?? lead.viewing_at;
    if (qualified && !sentIds.has(eventId(lead.id, "QualifiedLead")))
      due.push({ lead, name: "QualifiedLead", at: new Date(qualified) });
    if (lead.sold_at && !sentIds.has(eventId(lead.id, "Purchase")))
      due.push({ lead, name: "Purchase", at: new Date(lead.sold_at) });
  }

  let sent = 0;
  let failed = 0;
  let tooOld = 0;
  for (let i = 0; i < due.length; i += 50) {
    const batch = due.slice(i, i + 50);
    const log: Array<Record<string, unknown>> = [];
    const events: unknown[] = [];
    for (const d of batch) {
      const base = {
        lead_id: d.lead.id,
        event_name: d.name,
        event_id: eventId(d.lead.id, d.name),
        event_time: d.at.toISOString(),
      };
      if (isTooOld(d.at)) {
        tooOld++;
        log.push({ ...base, status: "too_old" });
        continue;
      }
      events.push(await buildEvent(d.lead, d.name, d.at, { value: d.lead.sale_value }));
      log.push({ ...base, status: c.demo ? "demo" : "sent" });
    }
    if (events.length && !c.demo) {
      try {
        await post(c.datasetId, events, c.capiTestCode);
        sent += events.length;
      } catch (err) {
        failed += events.length;
        const msg = String((err as Error)?.message ?? err).slice(0, 300);
        // Failed events are not logged as done, so the next run tries again.
        for (const l of log)
          if (l["status"] === "sent") Object.assign(l, { status: "failed", error: msg });
      }
    }
    // Demo events are not remembered either: once the token is there they are sent for real.
    const keep = log.filter((l) => l["status"] !== "failed" && l["status"] !== "demo");
    if (keep.length) await db.from("meta_capi_events").upsert(keep, { onConflict: "event_id" });
  }
  return { demo: c.demo, due: due.length, sent, failed, tooOld };
}

/**
 * The questionnaire's website Lead with hashed customer data (capi.ts buildWebLeadEvent), right
 * after the lead is stored. Short timeout: the visitor is waiting. Never throws.
 */
export async function sendWebLead(input: Parameters<typeof buildWebLeadEvent>[0]) {
  const c = metaConfig();
  if (c.demo) return { sent: false, demo: true };
  try {
    const event = [await buildWebLeadEvent(input)];
    // Once more after a hiccup at Meta; the event id keeps a double from counting twice.
    await post(c.datasetId, event, c.capiTestCode, 4_000).catch(() =>
      post(c.datasetId, event, c.capiTestCode, 4_000),
    );
    return { sent: true, demo: false };
  } catch (err) {
    console.error("meta web lead failed", String((err as Error)?.message ?? err).slice(0, 200));
    return { sent: false, demo: false };
  }
}

/** Connection test for the PMS: can the token read the dataset? */
export async function datasetCheck() {
  const c = metaConfig();
  if (c.demo) return { ok: false, demo: true };
  try {
    const d = await graphGet<{ id: string; name?: string; last_fired_time?: string }>(c.datasetId, {
      fields: "id,name,last_fired_time",
    });
    return { ok: true, demo: false, name: d.name ?? null, lastFired: d.last_fired_time ?? null };
  } catch (err) {
    return { ok: false, demo: false, error: String((err as Error)?.message ?? err).slice(0, 200) };
  }
}
