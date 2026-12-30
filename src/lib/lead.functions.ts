/**
 * Thin server-function wrapper for the Gold Estates "Let's talk" lead form.
 *
 * Runtime helpers live in ./lead.server.ts (server-only). This file holds only
 * imports, erased types, and the createServerFn declaration so the server-fn
 * splitter never drops a sibling the handler depends on.
 */
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { leadTags, withVisitSource } from "./lead-tags";
import { isTestLead } from "./lead-test";
import { z } from "zod";
import { guardSubmission, recordBlock } from "./bot-guard.server";
import {
  TAG_LIMITED,
  deliverLead,
  isDuplicate,
  storeLead,
  type LeadDelivery,
} from "./leads.server";
import { canRunInBackground, runInBackground } from "./background.server";
import { toE164 } from "./phone-e164";

const leadSchema = z.object({
  name: z.string().min(1).max(200),
  /** First and last name as typed (HighLevel gets them separately). */
  firstName: z.string().max(100).optional(),
  lastName: z.string().max(100).optional(),
  email: z.string().email(),
  phone: z.string().max(50).optional().default(""),
  interest: z.enum(["es", "ae", "both"]),
  message: z.string().max(5000).optional().default(""),
  language: z.string().max(20),
  /** Favourites form: the homes, for the e-mail with the list. */
  items: z
    .array(
      z.object({
        title: z.string().max(300),
        url: z.string().max(600),
        image: z.string().max(1000),
        price: z.string().max(60),
        place: z.string().max(200),
        facts: z.string().max(200),
      }),
    )
    .max(30)
    .optional(),
  /** "Send me new homes every week" ticked, with what the visitor looked at (src/lib/interest.ts). */
  property: z.object({ title: z.string().max(300), ref: z.string().max(80) }).optional(),
  // Departure airport (src/lib/airport.ts): chosen by the visitor, or shown automatically.
  airport: z.object({ code: z.string().regex(/^[A-Z]{3}$/), chosen: z.boolean() }).optional(),
  behaviour: z
    .object({
      views: z
        .array(z.record(z.string(), z.union([z.string().max(200), z.number()])))
        .max(40)
        .optional(),
      searches: z
        .array(z.record(z.string(), z.union([z.string().max(200), z.number()])))
        .max(20)
        .optional(),
    })
    .optional(),
  /** Browser time zone of the visitor, for the XMS Messenger notification. */
  timezone: z.string().max(60).optional(),
  /** Guide download form (db/pms/071): which guide, in which language. */
  guide: z
    .object({
      id: z.number().int().min(1),
      locale: z.string().max(10),
      title: z.string().max(300),
    })
    .optional(),
  /** Property alert in a blog article (db/pms/079): its places and regions become the
   *  preferences of the weekly property mail. */
  alert: z
    .object({
      country: z.enum(["es", "ae", "both"]),
      places: z.array(z.string().max(80)).max(12),
      regions: z.array(z.string().max(80)).max(6),
    })
    .optional(),
  /** XMS Messenger journey (stap 4a, src/lib/xms-journey.ts): all browser data, as text. */
  journey: z
    .object({
      property_title: z.string().max(300).optional(),
      property_ref: z.string().max(80).optional(),
      property_price: z.string().max(60).optional(),
      page_url: z.string().max(500).optional(),
      referrer: z.string().max(200).optional(),
      utm_source: z.string().max(100).optional(),
      utm_medium: z.string().max(100).optional(),
      utm_campaign: z.string().max(100).optional(),
      visits: z.string().max(10).optional(),
      first_visit: z.string().max(40).optional(),
      viewed_count: z.string().max(10).optional(),
      viewed: z.string().max(2000).optional(),
      favorites_count: z.string().max(10).optional(),
      budget_hint: z.string().max(120).optional(),
    })
    .optional(),
  /** Honeypot field: always empty for real visitors. */
  website: z.string().max(500).optional().default(""),
  /** Cloudflare Turnstile token from the form. */
  token: z.string().max(4096).optional(),
  /** Milliseconds between opening the form and sending it. */
  elapsed: z.number().min(0).max(864e5).optional(),
  /** Which form ("contact", "viewing"), for the rate limit. */
  form: z
    .string()
    .regex(/^[a-z0-9_-]{1,40}$/)
    .optional()
    .default("contact"),
  /** Context for the HighLevel tags (src/lib/lead-context.ts). */
  page: z.string().max(300).optional(),
  referrer: z.string().max(200).optional(),
  utm_source: z.string().max(100).optional(),
  utm_medium: z.string().max(100).optional(),
  utm_campaign: z.string().max(100).optional(),
  /** Meta ad of the visit and the pixel cookies (src/lib/lead-context.ts, docs/meta-ads.md §4). */
  meta: z
    .object({
      campaign_id: z
        .string()
        .regex(/^\d{6,25}$/)
        .optional(),
      adset_id: z
        .string()
        .regex(/^\d{6,25}$/)
        .optional(),
      ad_id: z
        .string()
        .regex(/^\d{6,25}$/)
        .optional(),
      fbclid: z.string().max(500).optional(),
      clicked_at: z.number().int().min(0).optional(),
      utm_content: z.string().max(200).optional(),
      utm_term: z.string().max(200).optional(),
      fbp: z.string().max(300).optional(),
      fbc: z.string().max(600).optional(),
      /** Event id of the Lead for Meta; only made when the visitor agreed (trackers.ts). */
      event_id: z
        .string()
        .regex(/^[A-Za-z0-9-]{8,64}$/)
        .optional(),
      /** May Meta hear about this lead: agreed, refused the cookies, or never chose. */
      consent: z.enum(["yes", "refused", "none"]).optional(),
    })
    .optional(),
});

export const sendLead = createServerFn({ method: "POST" })
  .validator((data) => leadSchema.parse(data))
  .handler(async ({ data }) => {
    const {
      website,
      token,
      elapsed,
      form,
      page,
      referrer,
      utm_source,
      utm_medium,
      utm_campaign,
      behaviour,
      property,
      airport,
      guide,
      alert,
      journey,
      meta,
      ...lead
    } = data;
    // A filled honeypot means a bot: pretend it worked, but never touch the CRM.
    if (website) {
      runInBackground("record honeypot", () => recordBlock(form, "honeypot"));
      return { ok: true, track: false };
    }
    const country = getRequest()?.headers.get("cf-ipcountry") ?? undefined;
    // Always with country code (E.164): HighLevel, XMS and GOAT then match the same person.
    lead.phone = toE164(lead.phone, { country, language: lead.language });
    // The visitor waits for the checks, storing the lead and the send to HighLevel and XMS
    // Messenger (GOAT); a failed CRM send is retried at night (retryLeads).
    const [guard, duplicate] = await Promise.all([
      guardSubmission({ form, token, elapsedMs: elapsed, text: `${lead.name} ${lead.message}` }),
      isDuplicate(lead.email, form, page),
    ]);
    if (!guard.ok) return { ok: true, track: false };
    // A guide download: a temporary link to the PDF (7 days), shown at once and mailed.
    const guideLink = async () => {
      if (!guide) return null;
      const { guidePdfLink } = await import("./pms/guide-pdf.server");
      return guidePdfLink(guide.id, guide.locale).catch(() => null);
    };
    // The same request again within 2 minutes (double click): thank you, no second lead.
    // "track": whether the browser may count this as a GA4 conversion (generate_lead). Not for
    // bots, blocked or limited requests, double clicks or test leads (PMS → Aanvragen "test").
    const track = !isTestLead(lead.name, lead.email, lead.phone);
    if (duplicate)
      return { ok: true, track: false, ...(guide ? { download: await guideLink() } : {}) };
    const tags = leadTags({
      form,
      language: lead.language,
      interest: lead.interest,
      country,
      page,
      // The referrer of this page view is empty after an internal click; then the source of
      // the visitor's first visit (journey), so a Google visitor who browsed on still counts
      // as Google (organic) and not as "direct".
      referrer: referrer || journey?.referrer || undefined,
      utm_source,
      utm_medium,
      utm_campaign,
    });
    // Social style of the Meta ad set (utm_content of Bruno's 4-style campaigns): a tag in
    // HighLevel and a line in the GOAT note, so follow-up mails can speak the lead's language.
    const style = /(?:^|[^a-z])(pioneer|driver|harmonizer|analyst)(?![a-z])/i.exec(
      `${meta?.utm_content ?? ""} ${utm_campaign ?? ""}`,
    )?.[1];
    if (style) tags.push(`stijl-${style.toLowerCase()}`);
    // A visitor from a Meta ad: whether Meta may hear about the lead. Explains per lead why Ads
    // Manager shows fewer leads than HighLevel and GOAT.
    const fromMeta = Boolean(meta?.campaign_id || meta?.ad_id || meta?.fbclid || meta?.fbc);
    if (fromMeta && meta?.consent)
      tags.push(
        {
          yes: "meta-toestemming",
          refused: "meta-cookies-geweigerd",
          none: "meta-geen-cookiekeuze",
        }[meta.consent],
      );
    // Departure airport as tags as well: HighLevel, XMS Messenger and GOAT all get them.
    if (airport) {
      tags.push(`luchthaven-${airport.code}`);
      if (airport.chosen) tags.push("luchthaven-gekozen");
    }
    // Over the abuse limit: still "thank you" and stored, labelled for review in the PMS, but
    // not sent to the CRM, WhatsApp or the mailing list. A real buyer is never lost.
    if (guard.limited) tags.push(TAG_LIMITED);
    const delivery: LeadDelivery = {
      lead,
      form,
      verified: guard.verified,
      tags,
      page,
      airport,
      // The source of this visit, not of the first one ever (Facebook first, YouTube now).
      journey: withVisitSource(journey, {
        referrer,
        utm_source,
        utm_medium,
        utm_campaign,
        fbclid: meta?.fbclid,
      }),
      origin: { ...meta, utm_source, utm_medium, utm_campaign, country },
    };
    const [id, download, visitor] = await Promise.all([
      storeLead(delivery),
      guideLink(),
      knownVisitor(lead.email),
    ]);
    // The visitor waits for this, so the CRM send, the Meta Lead and the mails run side by side.
    // HighLevel (with the tags) and XMS Messenger (which hands the lead to GOAT) are sent BEFORE
    // answering. Sent "in the background" (4 Dec) they were cut off on the live host once the
    // answer had gone: only the browser's own HighLevel submission arrived, without tags and
    // never in GOAT (5 and 7 Dec). A failed send is still retried at night.
    const deliver = async () => {
      // Not stored (database down): send it on now, so it is not lost.
      if (id == null) return (await deliverLead(null, delivery)).ok;
      if (!guard.limited)
        await deliverLead(id, delivery).catch((err: unknown) =>
          console.error("deliver lead failed", err),
        );
      return true;
    };
    // The Lead for the Conversions API (docs/meta-ads.md §6): every questionnaire, and every other
    // form when the visitor came through a Meta ad. Same event id as the pixel Lead of the
    // questionnaires, with the hashed customer data the pixel lacks. Only when the visitor agreed
    // (the browser only sends an event id then), never for tests or held-back leads.
    const metaLead = async (): Promise<string | null> => {
      if (!(meta?.event_id && track && !guard.limited)) return null;
      if (!fromMeta && !form.startsWith("vragenlijst")) return null;
      const { fbcFromClick } = await import("./meta/attribution");
      const { leadExternalId } = await import("./meta/capi");
      const { sendWebLead } = await import("./meta/capi.server");
      const externalId = id != null ? await leadExternalId(id) : null;
      const req = getRequest();
      await sendWebLead({
        eventId: meta.event_id,
        at: new Date(),
        form,
        externalId,
        lead: { ...lead, country: country?.toLowerCase() ?? null },
        url: page ? `${(await import("./site-url.server")).siteUrl()}${page}` : null,
        ip: req?.headers.get("cf-connecting-ip") ?? null,
        userAgent: req?.headers.get("user-agent") ?? null,
        // Without the pixel cookie: the click id of the ad link (Meta's own format).
        fbc: meta.fbc ?? fbcFromClick(meta.fbclid, meta.clicked_at ?? Date.now()),
        fbp: meta.fbp ?? null,
      });
      return externalId;
    };
    const mails = async () => {
      if (guard.limited) return;
      const after = () =>
        afterLead({ lead, form, page, property, guide, download, alert, behaviour, country });
      // Mails and the weekly list may follow the answer only where the host keeps the work alive.
      if (canRunInBackground()) runInBackground("after lead", after);
      else await after().catch((err: unknown) => console.error("after lead failed", err));
    };
    // Lost in both places (not stored, not in HighLevel): the visitor must try again, so no
    // confirmation mail and no Lead for Meta either.
    if (id == null && !(await deliver())) return { ok: false, error: "server" };
    const [, metaExternalId] = await Promise.all([
      id == null ? true : deliver(),
      metaLead().catch((err: unknown) => {
        console.error("meta lead failed", err);
        return null;
      }),
      mails(),
    ]);
    return {
      ok: true,
      track: track && !guard.limited,
      // The number as stored (E.164), for the HighLevel form submission in the browser.
      ...(lead.phone ? { phone: lead.phone } : {}),
      ...(visitor ? { visitor } : {}),
      // Hashed lead id for the pixel's advanced matching (same external_id as the server Lead).
      ...(metaExternalId ? { metaExternalId } : {}),
      ...(guide ? { download } : {}),
      // Signed lead id: the results page asks with it who the adviser is (src/lib/adviser.server.ts).
      ...(id != null && form.startsWith("vragenlijst")
        ? { adviser: await import("./adviser.server").then((m) => m.adviserToken(id)) }
        : {}),
    };
  });

/** The visitor id of someone already on the weekly mail (favourites on a new device). */
async function knownVisitor(email: string): Promise<string | null> {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const client = supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
    const { data } = await client
      .from("mail_subscribers")
      .select("visitor_id")
      .eq("email", email.trim().toLowerCase())
      .maybeSingle();
    return (data as { visitor_id?: string } | null)?.visitor_id ?? null;
  } catch {
    return null;
  }
}

type LeadData = z.infer<typeof leadSchema>;

/** After the answer: weekly mail, property alert preferences and the confirmation mail. */
async function afterLead(input: {
  lead: Omit<
    LeadData,
    | "website"
    | "token"
    | "elapsed"
    | "form"
    | "page"
    | "referrer"
    | "utm_source"
    | "utm_medium"
    | "utm_campaign"
    | "behaviour"
    | "property"
    | "airport"
    | "guide"
    | "alert"
    | "journey"
    | "meta"
  >;
  form: string;
  page: string | undefined;
  property: LeadData["property"];
  guide: LeadData["guide"];
  download: string | null;
  alert: LeadData["alert"];
  behaviour: LeadData["behaviour"];
  country: string | undefined;
}) {
  const { lead, form, page, property, guide, download, alert, behaviour, country } = input;
  // Weekly matching homes for everyone who sent a form (agreed to the policies; one-click
  // unsubscribe in every mail). Profile from what they looked at, searched and saved.
  const { subscribe } = await import("./weekly-mail.server");
  const ids = await subscribe({
    email: lead.email,
    firstName: lead.firstName,
    lastName: lead.lastName,
    phone: lead.phone,
    country,
    locale: lead.language,
    source: form,
    snapshot: {
      views: [
        ...((behaviour?.views ?? []) as never[]),
        ...(lead.items ?? []).map((i) => ({ region: i.place.split(" · ").pop() ?? "" })),
      ],
      searches: (behaviour?.searches ?? []) as never[],
    },
  });
  // A property alert: its places and regions as the stated preferences of the weekly mail.
  if (alert && ids)
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const client = supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
      const email = lead.email.trim().toLowerCase();
      const cur = await client
        .from("mail_subscribers")
        .select("prefs")
        .eq("email", email)
        .maybeSingle();
      const prefs = ((cur.data as { prefs?: Record<string, unknown> } | null)?.prefs ?? {}) as {
        regions?: string[];
        towns?: string[];
      };
      await client
        .from("mail_subscribers")
        .update({
          prefs: {
            ...prefs,
            ...(alert.country !== "both" ? { country: alert.country } : {}),
            regions: [...new Set([...(prefs.regions ?? []), ...alert.regions])].slice(0, 8),
            towns: [...new Set([...(prefs.towns ?? []), ...alert.places])].slice(0, 12),
          },
        })
        .eq("email", email);
    } catch (err) {
      console.error("alert preferences failed", err);
    }
  // Confirmation to the visitor (contact, viewing) or their favourites list, with next steps.
  try {
    const { sendConfirmation } = await import("./confirm-mail.server");
    await sendConfirmation({
      form,
      email: lead.email,
      firstName: lead.firstName ?? lead.name.split(" ")[0] ?? "",
      locale: lead.language,
      interest: lead.interest,
      page,
      property,
      items: lead.items,
      ids,
      ...(guide && download ? { guide: { title: guide.title, url: download } } : {}),
    });
  } catch (err) {
    console.error("confirmation mail failed", err);
  }
}
