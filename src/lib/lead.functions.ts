/**
 * Thin server-function wrapper for the Gold Estates "Let's talk" lead form.
 *
 * Runtime helpers live in ./lead.server.ts (server-only). This file holds only
 * imports, erased types, and the createServerFn declaration so the server-fn
 * splitter never drops a sibling the handler depends on.
 */
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { leadTags } from "./lead-tags";
import { z } from "zod";
import { guardSubmission, recordBlock } from "./bot-guard.server";
import { acceptLead } from "./leads.server";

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
      await recordBlock(form, "honeypot");
      return { ok: true };
    }
    const guard = await guardSubmission({
      form,
      token,
      elapsedMs: elapsed,
      text: `${lead.name} ${lead.message}`,
    });
    if (!guard.ok) return guard.silent ? { ok: true } : { ok: false, error: guard.reason };
    // Stored first, then sent to HighLevel: a CRM hiccup never loses the lead.
    const tags = leadTags({
      form,
      language: lead.language,
      interest: lead.interest,
      country: getRequest()?.headers.get("cf-ipcountry"),
      page,
      referrer,
      utm_source,
      utm_medium,
      utm_campaign,
    });
    // Departure airport as tags as well: HighLevel, XMS Messenger and GOAT all get them.
    if (airport) {
      tags.push(`luchthaven-${airport.code}`);
      if (airport.chosen) tags.push("luchthaven-gekozen");
    }
    const result = await acceptLead(lead, form, guard.verified, tags, page, airport, journey, {
      ...meta,
      utm_source,
      utm_medium,
      utm_campaign,
      country: getRequest()?.headers.get("cf-ipcountry") ?? undefined,
    });
    // Weekly matching homes for everyone who sent a form (agreed to the policies; one-click
    // unsubscribe in every mail). Profile from what they looked at, searched and saved.
    let ids: { token: string; visitorId: string } | null = null;
    {
      const { subscribe } = await import("./weekly-mail.server");
      ids = await subscribe({
        email: lead.email,
        firstName: lead.firstName,
        lastName: lead.lastName,
        phone: lead.phone,
        country: getRequest()?.headers.get("cf-ipcountry") ?? undefined,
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
    }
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
    // A guide download: a temporary link to the PDF (7 days), shown at once and mailed.
    let download: string | null = null;
    if (result.ok && guide) {
      const { guidePdfLink } = await import("./pms/guide-pdf.server");
      download = await guidePdfLink(guide.id, guide.locale).catch(() => null);
    }
    // Confirmation to the visitor (contact, viewing) or their favourites list, with next steps.
    if (result.ok)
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
    return {
      ...result,
      ...(ids ? { visitor: ids.visitorId } : {}),
      ...(guide ? { download } : {}),
    };
  });
