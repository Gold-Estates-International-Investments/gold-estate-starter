/**
 * Server side of the property import. The heavy work (downloading and parsing
 * XML feeds) happens in scripts/pms-import (GitHub Action); this module only
 * receives small JSON batches and writes them with the service-role client.
 *
 * Every action stays well within the Cloudflare Workers limits: a handful of
 * database calls per request and no large payloads.
 */
import { z } from "zod";

const LOCALES = ["en", "nl", "nl-be", "fr", "es", "pl", "de"] as const;

const itemSchema = z.object({
  external_ref: z.string().min(1).max(200),
  /** Original Mediaelx ID when known; only used to redirect old URLs. */
  mediaelx_id: z.number().int().positive().nullable(),
  reference: z.string().min(1).max(120),
  hash: z.string().min(8).max(80),
  /** Fingerprint of the source title + description; a change triggers a rewrite. */
  text_hash: z.string().min(8).max(80),
  operation: z.enum(["sale", "rent_long", "rent_short"]),
  condition: z.enum(["new_build", "resale"]).nullable(),
  type_code: z.string().max(80).nullable(),
  type_name: z.string().max(120).nullable(),
  country_code: z.string().min(2).max(2),
  province: z.string().max(120).nullable(),
  town: z.string().max(160).nullable(),
  area: z.string().max(200).nullable(),
  costa: z.string().max(120).nullable(),
  postal_code: z.string().max(20).nullable(),
  lat: z.number().nullable(),
  lng: z.number().nullable(),
  price: z.number().nullable(),
  currency: z.string().max(3),
  price_freq: z.string().max(20).nullable(),
  bedrooms: z.number().int().nullable(),
  bathrooms: z.number().int().nullable(),
  built_m2: z.number().nullable(),
  useful_m2: z.number().nullable(),
  plot_m2: z.number().nullable(),
  terrace_m2: z.number().nullable(),
  solarium_m2: z.number().nullable(),
  pool: z.string().max(80).nullable(),
  energy_consumption: z.string().max(20).nullable(),
  energy_emissions: z.string().max(20).nullable(),
  distance_beach_m: z.number().int().nullable(),
  video_url: z.string().max(500).nullable(),
  tour_url: z.string().max(500).nullable(),
  translations: z
    .array(
      z.object({
        locale: z.enum(LOCALES),
        title: z.string().max(300).nullable(),
        description: z.string().max(30000).nullable(),
      }),
    )
    .max(LOCALES.length),
  images: z.array(z.string().url().max(1000)).max(80),
  features: z.array(z.object({ code: z.string().max(80), name: z.string().max(160) })).max(120),
  /** Developer of a project (Dubai, db/pms/037); controls whether it is online. */
  developer: z.string().max(160).nullable().optional(),
  /** Nothing for sale right now (Alnair): kept in the PMS, not shown in searches. */
  sold: z.boolean().optional(),
  /** Selling points of a Dubai project (db/pms/037): payment plan, DLD waiver, stage, … */
  highlights: z
    .record(z.string(), z.union([z.string().max(40), z.number(), z.boolean()]))
    .optional(),
});

/**
 * Known errors in the partners' place names, corrected at every import so the nightly import
 * never brings them back. [province, wrong name, right name]; matched without capitals.
 * Example: feed 4 sends "Istanbul" for homes in Istán (above Marbella, province of Málaga).
 */
const PLACE_FIXES: Array<[RegExp, string, string]> = [[/m[aá]laga/i, "istanbul", "Istán"]];

function placeFix(i: { province: string | null; town: string | null; area: string | null }) {
  const fix = (name: string | null) => {
    if (!name) return name;
    const hit = PLACE_FIXES.find(
      ([prov, wrong]) => prov.test(i.province ?? "") && name.trim().toLowerCase() === wrong,
    );
    return hit ? hit[2] : name;
  };
  return { town: fix(i.town), area: fix(i.area) };
}

export type ImportItem = z.infer<typeof itemSchema>;

const i18n = z.record(z.enum(LOCALES), z.string().max(30000));

const projectSchema = z.object({
  mediaelx_id: z.number().int().positive(),
  name: z.string().min(1).max(200),
  slug: z.string().min(1).max(120),
  title_i18n: i18n,
  content_i18n: i18n,
  seo_title_i18n: i18n,
  seo_description_i18n: i18n,
  keywords_i18n: i18n,
  slug_i18n: z.record(z.enum(LOCALES), z.string().max(200).nullable()),
  cover_image_url: z.string().url().max(1000).nullable(),
  country_code: z.string().length(2),
  province: z.string().max(120).nullable(),
  town: z.string().max(160).nullable(),
  price_from: z.number().nullable(),
  featured: z.boolean(),
  status: z.enum(["coming_soon", "selling", "sold_out"]),
});

/** Gold Estates' own (project) properties, exported once from Mediaelx. */
const ownItemSchema = z.object({
  mediaelx_id: z.number().int().positive(),
  /** Fingerprint of the own texts; a change queues a new AI rewrite. */
  text_hash: z.string().min(8).max(80).optional(),
  reference: z.string().min(1).max(120),
  project_mediaelx_id: z.number().int().positive().nullable(),
  operation: z.enum(["sale", "rent_long", "rent_short"]),
  condition: z.enum(["new_build", "resale"]).nullable(),
  type_code: z.string().max(80).nullable(),
  type_name: z.string().max(120).nullable(),
  country_code: z.string().length(2),
  province: z.string().max(120).nullable(),
  town: z.string().max(160).nullable(),
  area: z.string().max(200).nullable(),
  lat: z.number().nullable(),
  lng: z.number().nullable(),
  price: z.number().nullable(),
  price_previous: z.number().nullable(),
  bedrooms: z.number().int().nullable(),
  bathrooms: z.number().int().nullable(),
  toilets: z.number().int().nullable(),
  built_m2: z.number().nullable(),
  useful_m2: z.number().nullable(),
  terrace_m2: z.number().nullable(),
  solarium_m2: z.number().nullable(),
  garden_m2: z.number().nullable(),
  year_built: z.number().int().nullable(),
  delivery_date: z.string().max(10).nullable(),
  floor: z.string().max(80).nullable(),
  pool: z.string().max(120).nullable(),
  parking: z.string().max(120).nullable(),
  energy_consumption: z.string().max(20).nullable(),
  energy_emissions: z.string().max(20).nullable(),
  distance_beach_m: z.number().int().nullable(),
  distance_golf_m: z.number().int().nullable(),
  distance_airport_m: z.number().int().nullable(),
  video_url: z.string().max(2000).nullable(),
  tour_url: z.string().max(1000).nullable(),
  published: z.boolean(),
  featured: z.boolean(),
  sold: z.boolean(),
  reserved: z.boolean(),
  show_in_listing: z.boolean(),
  translations: z
    .array(
      z.object({
        locale: z.enum(LOCALES),
        title: z.string().max(300).nullable(),
        description: z.string().max(30000).nullable(),
        seo_title: z.string().max(300).nullable(),
        seo_description: z.string().max(1000).nullable(),
      }),
    )
    .max(LOCALES.length),
  images: z.array(z.string().url().max(1000)).max(80),
  features: z.array(z.object({ code: z.string().max(80), name: z.string().max(160) })).max(120),
});
export type OwnItem = z.infer<typeof ownItemSchema>;

const rewriteTextSchema = z.object({
  locale: z.enum(LOCALES),
  title: z.string().min(1).max(160),
  description: z.string().min(1).max(30000),
  seo_title: z.string().min(1).max(160),
  seo_description: z.string().min(1).max(400),
});

const nearbySchema = z.object({
  kind: z.enum([
    "airport",
    "beach",
    "golf",
    "marina",
    "school",
    "shopping",
    "market",
    "hospital",
    "theme_park",
    "sight",
    "nature",
    "town",
    "train",
  ]),
  name: z.string().min(1).max(120),
  minutes: z.number().int().min(1).max(600).nullable(),
  km: z.number().min(0).max(1000).nullable(),
  mode: z.enum(["drive", "walk"]),
});

export const importRequestSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("settings") }),
  // Content plan and mix Spain/Dubai (src/lib/pms/content-plan.server.ts), read-only.
  z.object({ action: z.literal("content_plan") }),
  // Never two articles on one day: moves the extra ones to the next free day.
  z.object({ action: z.literal("blog_fix_doubles"), dry: z.boolean().optional() }),
  // SEO data pack (src/lib/seo-data.server.ts, db/pms/092): from the GitHub task "SEO data".
  z.object({
    action: z.literal("seo_run_log"),
    source: z.string().min(2).max(40),
    ok: z.boolean(),
    items: z.number().int().min(0).optional(),
    credits: z.number().int().nullable().optional(),
    summary: z.string().max(4000).optional(),
    detail: z.unknown().optional(),
    run_url: z.string().url().max(500).nullable().optional(),
  }),
  z.object({ action: z.literal("seo_last_run"), source: z.string().min(2).max(40) }),
  z.object({
    action: z.literal("seo_facts_save"),
    source: z.string().min(2).max(40),
    rows: z
      .array(
        z.object({
          date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
          key: z.string().max(2000),
          sub: z.string().max(2000).optional(),
          data: z.record(z.string(), z.unknown()),
        }),
      )
      .max(5000),
    replace: z
      .object({
        from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      })
      .optional(),
  }),
  z.object({
    action: z.literal("seo_urls_sync"),
    urls: z
      .array(
        z.object({
          url: z.string().url().max(2000),
          lastmod: z.string().max(40).nullable().optional(),
        }),
      )
      .max(5000),
  }),
  z.object({
    action: z.literal("seo_urls_list"),
    mode: z.enum(["indexnow", "inspect"]),
    limit: z.number().int().min(1).max(10000),
  }),
  z.object({
    action: z.literal("seo_urls_save"),
    rows: z
      .array(
        z.object({
          url: z.string().url().max(2000),
          indexnow: z.boolean().optional(),
          indexnow_lastmod: z.string().max(10).nullable().optional(),
          indexed: z.boolean().nullable().optional(),
          verdict: z.string().max(60).nullable().optional(),
          coverage: z.string().max(300).nullable().optional(),
          last_crawl: z.string().max(40).nullable().optional(),
          google_canonical: z.string().max(2000).nullable().optional(),
        }),
      )
      .max(5000),
  }),
  z.object({
    action: z.literal("seo_not_indexed"),
    limit: z.number().int().min(1).max(500).optional(),
  }),
  z.object({
    action: z.literal("seo_top_pages"),
    days: z.number().int().min(7).max(120).optional(),
    limit: z.number().int().min(1).max(200).optional(),
  }),
  z.object({ action: z.literal("seo_actions_build") }),
  z.object({
    action: z.literal("gsc_save_rows"),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    compact: z.boolean(),
    first: z.boolean(),
    rows: z
      .array(
        z.object({
          query: z.string().max(2000),
          page: z.string().max(2000),
          country: z.string().max(10),
          device: z.string().max(20).optional(),
          clicks: z.number(),
          impressions: z.number(),
          ctr: z.number(),
          position: z.number(),
        }),
      )
      .max(10000),
    totals: z
      .object({
        clicks: z.number(),
        impressions: z.number(),
        position: z.number().nullable(),
        rows: z.number().int(),
      })
      .optional(),
  }),
  // Alerts (src/lib/pms/alerts.server.ts): from the GitHub workflow "Alerts".
  z.object({
    action: z.literal("alert_raise"),
    key: z.string().regex(/^[a-z0-9:_ .-]{3,120}$/i),
    title: z.string().min(1).max(200),
    detail: z.string().max(2000),
    url: z.string().url().max(500).nullable().optional(),
  }),
  z.object({
    action: z.literal("alert_resolve"),
    key: z.string().regex(/^[a-z0-9:_ .-]{3,120}$/i),
  }),
  z.object({ action: z.literal("content_check") }),
  z.object({ action: z.literal("leads_retry") }),
  z.object({ action: z.literal("leads_check") }),
  // Meta ads (docs/meta-ads.md): campaigns, figures, lead form leads, GOAT stages, Conversions API.
  z.object({ action: z.literal("meta_sync"), days: z.number().int().min(1).max(400).optional() }),
  z.object({
    action: z.literal("usage_save"),
    run: z.string().max(40).nullable().optional(),
    rows: z
      .array(
        z.object({
          task: z.string().max(40),
          model: z.string().max(60),
          calls: z.number().int().min(0),
          input_tokens: z.number().int().min(0),
          output_tokens: z.number().int().min(0),
          cache_read_tokens: z.number().int().min(0),
          web_searches: z.number().int().min(0),
          cost_usd: z.number().min(0).max(100000),
        }),
      )
      .max(50),
  }),
  z.object({ action: z.literal("leads_stats"), days: z.number().int().min(1).max(365).optional() }),
  z.object({ action: z.literal("guide_brief") }),
  z.object({
    action: z.literal("article_upsert"),
    key: z.string().regex(/^[a-z0-9-]{3,80}$/),
    topic: z.enum(["invest", "buying", "regions", "living", "events", "dubai", "news"]),
    coverQuery: z.string().min(2).max(80),
    publishAt: z.string().datetime({ offset: true }),
    translations: z
      .array(
        z.object({
          locale: z.enum(["nl", "nl-be", "en", "fr", "es", "de", "pl"]),
          title: z.string().min(3).max(300),
          slug: z.string().regex(/^[a-z0-9-]{1,200}$/),
          excerpt: z.string().max(1000),
          html: z.string().min(200).max(200000),
        }),
      )
      .min(1)
      .max(7),
  }),
  z.object({ action: z.literal("blog_refresh_candidates") }),
  z.object({ action: z.literal("blog_signal_candidates") }),
  z.object({ action: z.literal("auto_publish"), dryRun: z.boolean().optional() }),
  z.object({ action: z.literal("partner_towns"), min: z.number().int().optional() }),
  z.object({
    action: z.literal("partner_save"),
    places: z
      .array(
        z.object({
          osmId: z.string().max(40),
          kind: z.enum(["hotel", "restaurant", "attractie", "notaris", "advocaat"]),
          name: z.string().min(2).max(200),
          url: z.string().url().max(500),
          email: z.string().email().max(200).nullish(),
          phone: z.string().max(60).nullish(),
          address: z.string().max(200).nullish(),
          postcode: z.string().max(20).nullish(),
          lat: z.number(),
          lng: z.number(),
          town: z.string().max(100),
          region: z.string().max(100).nullish(),
          market: z.enum(["es", "ae"]),
          imageUrl: z
            .string()
            .url()
            .max(500)
            .regex(/^https:\/\/(upload|thumb)\.wikimedia\.org\//)
            .nullish(),
          imageCredit: z.string().max(200).nullish(),
          imagePage: z.string().url().max(500).nullish(),
        }),
      )
      .max(500),
  }),
  z.object({
    action: z.literal("outreach_due"),
    site: z.string().url().max(100),
    max: z.number().int().min(0).max(100).optional(),
  }),
  z.object({
    action: z.literal("outreach_done"),
    results: z
      .array(
        z.object({
          id: z.number().int(),
          step: z.union([z.literal(1), z.literal(2)]),
          ok: z.boolean(),
          error: z.string().max(400).optional(),
        }),
      )
      .max(100),
  }),
  z.object({
    action: z.literal("outreach_bounced"),
    emails: z.array(z.string().max(200)).max(500),
  }),
  z.object({ action: z.literal("outreach_conversations") }),
  z.object({
    action: z.literal("outreach_conversation_save"),
    seen: z
      .array(
        z.object({
          id: z.number().int(),
          replyFrom: z.string().max(200),
          repliedAt: z.string().datetime(),
          answeredAt: z.string().datetime().nullable(),
        }),
      )
      .max(500)
      .optional(),
    drafts: z
      .array(
        z.object({
          id: z.number().int(),
          step: z.enum(["answer", "followup"]),
          kind: z.enum(["ja", "vraag", "later", "neen", "overig"]).optional(),
          summary: z.string().max(600).optional(),
          todo: z.string().max(600).optional(),
          followups: z.number().int().min(0).max(3),
          sent: z.boolean(),
        }),
      )
      .max(100)
      .optional(),
    links: z
      .array(z.object({ id: z.number().int(), linkUrl: z.string().url().max(500) }))
      .max(100)
      .optional(),
  }),
  z.object({
    action: z.literal("outreach_conversation_notice"),
    ids: z.array(z.number().int()).max(500),
    failed: z.number().int().min(0),
  }),
  z.object({ action: z.literal("outreach_mailed"), days: z.number().int().max(90).optional() }),
  z.object({ action: z.literal("daily_report") }),
  z.object({
    action: z.literal("link_audit_paths"),
    offset: z.number().int().min(0).max(1000000),
  }),
  z.object({ action: z.literal("place_candidates"), count: z.number().int().min(1).max(40) }),
  z.object({
    action: z.literal("place_save"),
    items: z
      .array(
        z.object({
          id: z.number().int(),
          status: z.enum(["live", "afgekeurd", "later"]),
          note: z.string().max(500).optional(),
          page: z.record(z.string(), z.unknown()).optional(),
          imageUrl: z
            .string()
            .regex(
              /^https:\/\/((upload|thumb)\.wikimedia\.org|[a-z0-9-]+\.googleusercontent\.com)\//,
            )
            .max(1500)
            .optional(),
          imageCredit: z.string().max(300).optional(),
          imagePage: z.string().url().max(1500).optional(),
          imageSource: z.enum(["google", "wikimedia"]).optional(),
          googlePlaceId: z
            .string()
            .regex(/^[A-Za-z0-9_-]{10,300}$/)
            .optional(),
        }),
      )
      .max(40),
  }),
  z.object({ action: z.literal("place_photos_due"), max: z.number().int().min(1).max(200) }),
  z.object({
    action: z.literal("place_photos_save"),
    items: z
      .array(
        z.object({
          id: z.number().int(),
          googlePlaceId: z
            .string()
            .regex(/^[A-Za-z0-9_-]{10,300}$/)
            .optional(),
          imageUrl: z
            .string()
            .regex(/^https:\/\/[a-z0-9-]+\.googleusercontent\.com\//)
            .max(1500)
            .nullable(),
          imageCredit: z.string().max(300).optional(),
          imagePage: z.string().url().max(1500).optional(),
        }),
      )
      .max(200),
  }),
  z.object({
    action: z.literal("link_fix"),
    apply: z.boolean(),
    broken: z.array(z.string().max(500)).max(5000),
    redirects: z
      .array(
        z.object({
          path: z.string().max(500),
          to: z
            .string()
            .regex(/^\/[^"<>\s]*$/)
            .max(500),
        }),
      )
      .max(5000),
  }),
  z.object({
    action: z.literal("link_audit_save"),
    checked: z.number().int().min(0),
    redirects: z.number().int().min(0),
    autolinks: z.number().int().min(0),
    pagesWithLinks: z.number().int().min(0),
    scanned: z.number().int().min(0),
    broken: z
      .array(
        z.object({
          path: z.string().max(500),
          status: z.number().int(),
          from: z.string().max(200),
        }),
      )
      .max(5000),
  }),
  z.object({
    action: z.literal("usage_month"),
    // Left out: all tasks together (the monthly Claude cap in scripts/pms-import/usage.mjs).
    tasks: z.array(z.string().max(60)).min(1).max(20).optional(),
  }),
  z.object({ action: z.literal("guides_all") }),
  z.object({ action: z.literal("covers_list") }),
  z.object({ action: z.literal("blog_link_targets"), locale: z.string().max(8) }),
  z.object({ action: z.literal("blog_gsc_queries"), post_id: z.number().int() }),
  z.object({ action: z.literal("blog_targets_todo"), force: z.boolean().optional() }),
  z.object({ action: z.literal("boost_candidates"), limit: z.number().int().optional() }),
  z.object({
    action: z.literal("area_todo"),
    limit: z.number().int().optional(),
    towns: z.array(z.string().max(160)).max(30).optional(),
  }),
  z.object({
    action: z.literal("area_text_save"),
    facts: z.unknown(),
    rows: z
      .array(
        z.object({
          region: z.string().max(40),
          town_slug: z.string().regex(/^[a-z0-9-]{2,120}$/),
          town_name: z.string().max(160),
          locale: z.enum(["nl-be", "nl", "en", "fr", "es", "de", "pl"]),
          blocks: z.object({
            intro: z.array(z.string().max(1500)).max(4),
            meta_description: z.string().max(300),
            location: z.array(z.string().max(2000)).max(4),
            access: z.array(z.string().max(2000)).max(4),
            advantages: z.array(z.string().max(600)).max(8),
            watchouts: z.array(z.string().max(600)).max(8),
            suited: z.array(z.string().max(400)).max(6),
            not_suited: z.array(z.string().max(400)).max(6),
            faq: z.array(z.object({ q: z.string().max(300), a: z.string().max(1500) })).max(8),
            check: z.array(z.string().max(500)).max(12).optional(),
          }),
          author: z.string().max(80),
          model: z.string().max(60),
        }),
      )
      .min(1)
      .max(7),
  }),
  z.object({ action: z.literal("boost_recent"), paths: z.array(z.string().max(400)).max(50) }),
  z.object({ action: z.literal("boost_reject"), ids: z.array(z.number().int()).max(50) }),
  z.object({
    action: z.literal("boost_save"),
    row: z.object({
      path: z.string().max(400),
      locale: z.string().max(8),
      kind: z.string().max(20),
      queries: z.array(z.unknown()).max(30),
      mode: z.enum(["append", "rewrite"]),
      reason: z.string().max(2000),
      content: z.object({
        heading: z.string().max(200),
        paragraphs: z.array(z.string().max(2500)).max(8),
        faq: z.array(z.object({ q: z.string().max(300), a: z.string().max(1500) })).max(8),
        links: z.array(z.object({ label: z.string().max(120), href: z.string().max(400) })).max(8),
        title_suggestion: z.string().max(120).optional(),
        meta_suggestion: z.string().max(300).optional(),
      }),
      before: z.unknown(),
    }),
  }),
  z.object({
    action: z.literal("blog_targets_save"),
    rows: z
      .array(
        z.object({
          post_id: z.number().int(),
          country: z.enum(["es", "ae", "both"]),
          places: z.array(z.string().max(80)).max(12),
          regions: z.array(z.string().max(80)).max(6),
          kind: z.enum(["regio", "kopen", "investeren", "levensstijl"]),
        }),
      )
      .min(1)
      .max(100),
  }),
  z.object({ action: z.literal("report_get"), market: z.enum(["ae", "es"]) }),
  z.object({
    action: z.literal("report_save"),
    market: z.enum(["ae", "es"]),
    data: z
      .object({
        market: z.enum(["ae", "es"]),
        key: z.string().max(80),
        edition: z.string().max(40),
        headline: z.string().max(120),
        intro: z.string().max(3000),
        key_stats: z
          .array(
            z.object({
              value: z.string().max(40),
              label: z.string().max(80),
              source: z.string().max(200),
            }),
          )
          .length(3),
        contents: z.array(z.string().max(200)).max(14),
        specialist: z.object({
          team: z.string().max(40),
          name: z.string().max(80),
          role: z.string().max(120),
          text: z.string().max(600),
        }),
        licence: z.string().max(200),
        updated: z.string().max(40),
        /** The whole magazine (write-report.mjs), for the PDF. */
        mag: z.record(z.string(), z.unknown()).optional(),
      })
      .strict(),
  }),
  z.object({
    action: z.literal("cover_replace"),
    post_id: z.number().int(),
    query: z.string().min(3).max(80),
  }),
  z.object({ action: z.literal("social_candidates") }),
  z.object({ action: z.literal("social_accounts") }),
  z.object({ action: z.literal("social_channels") }),
  z.object({ action: z.literal("social_targets") }),
  z.object({
    action: z.literal("social_thin"),
    perWeek: z.record(z.string(), z.number().int().min(0).max(14)),
    dryRun: z.boolean(),
  }),
  z.object({ action: z.literal("social_history") }),
  z.object({
    action: z.literal("social_save"),
    dryRun: z.boolean().optional(),
    rows: z
      .array(
        z.object({
          channel: z.enum(["facebook", "instagram", "linkedin", "google"]),
          kind: z.enum(["article", "guide", "property", "carousel"]),
          ref: z.string().min(1).max(200),
          title: z.string().max(300),
          text: z.string().min(10).max(3000),
          link: z.string().url().max(600),
          images: z.array(z.string().url().max(1000)).max(10),
          scheduled_at: z.string().datetime({ offset: true }),
          voice: z.enum(["bedrijf", "eigenaar"]).optional(),
          campaign: z
            .string()
            .regex(/^sp-[a-z0-9-]{4,70}$/)
            .optional(),
        }),
      )
      .min(1)
      .max(40),
  }),
  z.object({ action: z.literal("blog_refresh_source"), post_id: z.number().int() }),
  z.object({
    action: z.literal("blog_translate_todo"),
    post_ids: z.array(z.number().int().positive()).max(200).optional(),
    limit: z.number().int().min(1).max(500).optional(),
  }),
  z.object({
    action: z.literal("blog_translation_add"),
    rows: z
      .array(
        z.object({
          post_id: z.number().int(),
          locale: z.enum(["nl", "nl-be", "en", "fr", "es", "de", "pl"]),
          title: z.string().min(3).max(300),
          slug: z
            .string()
            .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
            .max(120),
          excerpt: z.string().max(1000),
          html: z.string().min(200).max(200000),
          faq: z
            .array(z.object({ q: z.string().max(500), a: z.string().max(3000) }))
            .max(8)
            .optional(),
        }),
      )
      .min(1)
      .max(10),
  }),
  z.object({
    action: z.literal("blog_refresh_save"),
    rows: z
      .array(
        z.object({
          post_id: z.number().int(),
          locale: z.enum(["nl", "nl-be", "en", "fr", "es", "de", "pl"]),
          title: z.string().min(3).max(300),
          excerpt: z.string().max(1000),
          html: z.string().min(200).max(200000),
          summary: z.string().max(12000),
          faq: z
            .array(z.object({ q: z.string().max(500), a: z.string().max(3000) }))
            .max(8)
            .optional(),
          sources: z
            .array(z.object({ title: z.string().max(300), url: z.string().max(1000) }))
            .max(30),
        }),
      )
      .min(1)
      .max(10),
  }),
  z.object({ action: z.literal("guide_pdf_todo"), force: z.boolean().optional() }),
  z.object({
    action: z.literal("guide_pdf_link"),
    post_id: z.number().int(),
    locale: z.string().max(8),
  }),
  z.object({
    action: z.literal("guide_pdf_upload"),
    post_id: z.number().int(),
    locale: z.enum(["nl", "nl-be", "en", "fr", "es", "de", "pl"]),
  }),
  z.object({
    action: z.literal("guide_pdf_done"),
    post_id: z.number().int(),
    locale: z.enum(["nl", "nl-be", "en", "fr", "es", "de", "pl"]),
    bytes: z.number().int().min(1),
    pages: z.number().int().min(1),
  }),
  z.object({
    action: z.literal("blog_cta_todo"),
    limit: z.number().int().min(1).max(400).optional(),
  }),
  z.object({
    action: z.literal("blog_cta_save"),
    rows: z
      .array(
        z.object({
          post_id: z.number().int(),
          locale: z.enum(["nl", "nl-be", "en", "fr", "es", "de", "pl"]),
          question: z.string().min(10).max(300),
          prefill: z.string().max(300),
          country: z.enum(["es", "ae", "both"]),
          place: z.string().max(80).nullable(),
        }),
      )
      .min(1)
      .max(200),
  }),
  z.object({
    action: z.literal("weekly_mail"),
    dryRun: z.boolean().optional(),
    batch: z.number().int().min(1).max(100).optional(),
  }),
  z.object({
    action: z.literal("weekly_report"),
    results: z
      .array(
        z.object({
          logId: z.number().int(),
          messageId: z.string().max(300).optional(),
          error: z.string().max(1000).optional(),
        }),
      )
      .max(200),
  }),
  z.object({ action: z.literal("acumbamail_setup") }),
  z.object({ action: z.literal("acumbamail_sync") }),
  z.object({
    action: z.literal("gsc_sync"),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    compact: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("seo_summary"),
    limit: z.number().int().min(10).max(500).optional(),
  }),
  z.object({
    action: z.literal("photo_main_todo"),
    limit: z.number().int().min(1).max(500).optional(),
  }),
  z.object({
    action: z.literal("photo_main_save"),
    src: z.string().url().max(2000),
    webp: z.string().max(1_500_000),
  }),
  z.object({
    action: z.literal("seo_ideas_save"),
    items: z
      .array(
        z.object({
          title: z.string().max(300),
          format: z.string().max(40),
          keyword: z.string().max(200),
          language: z.string().max(20),
          why: z.string().max(1000).optional(),
        }),
      )
      .min(1)
      .max(10),
  }),
  z.object({ action: z.literal("sitemaps_refresh") }),
  z.object({
    action: z.literal("images_to_copy"),
    limit: z.number().int().min(1).max(50),
    // "alnair": the Dubai photos on files.alnair.ae (before the Alnair subscription ends).
    host: z.enum(["old-site", "alnair"]).optional(),
    // Resume after these ids, so photos that failed are not handed out again.
    after: z.number().int().optional(),
    afterProject: z.number().int().optional(),
  }),
  z.object({
    action: z.literal("guide_upsert"),
    /** Stable key of the guide (scripts/guides/content/<key>.nl.json). */
    key: z.string().regex(/^[a-z0-9-]{3,60}$/),
    sort: z.number().int().min(0).max(1000),
    topic: z.enum(["invest", "buying", "regions", "living", "events", "dubai", "news"]),
    /** Pexels search for the cover photo (only used while the guide has no cover). */
    coverQuery: z.string().min(2).max(80),
    translations: z
      .array(
        z.object({
          locale: z.enum(LOCALES),
          title: z.string().min(1).max(300),
          slug: z.string().regex(/^[a-z0-9-]{1,200}$/),
          excerpt: z.string().max(1000),
          html: z.string().max(200000),
          seo_title: z.string().max(200),
          seo_description: z.string().max(300),
          faq: z
            .array(z.object({ q: z.string().min(1).max(500), a: z.string().min(1).max(5000) }))
            .max(30),
        }),
      )
      .min(1)
      .max(7),
  }),
  z.object({
    action: z.literal("stored_images"),
    table: z.enum(["property", "project", "blog"]),
    after: z.number().int().min(0),
    limit: z.number().int().min(1).max(50),
  }),
  z.object({
    action: z.literal("alnair"),
    path: z
      .string()
      .regex(/^\/client\/v1\/(projects|developers|catalogs)(\/[A-Za-z0-9_-]{1,120})?$/),
    query: z.record(z.string(), z.string().max(200)).optional(),
  }),
  z.object({
    action: z.literal("images_copied"),
    items: z
      .array(z.object({ id: z.number().int(), path: z.string().min(3).max(200) }))
      .min(1)
      .max(50),
  }),
  z.object({
    action: z.literal("blog_upload_urls"),
    paths: z.array(z.string().regex(/^legacy\/[\w.-]{1,200}$/)).max(50),
  }),
  z.object({
    action: z.literal("blog_upsert"),
    posts: z
      .array(
        z.object({
          legacy_id: z.number().int(),
          date: z.string().max(10).nullable(),
          topic: z.enum(["invest", "buying", "regions", "living", "events", "dubai", "news"]),
          cover_path: z.string().max(300).nullable(),
          legacy_urls: z.array(z.string().max(500)).max(20),
          translations: z
            .array(
              z.object({
                locale: z.enum(LOCALES),
                title: z.string().min(1).max(300),
                slug: z.string().min(1).max(200),
                excerpt: z.string().max(1000).nullable(),
                html: z.string().max(300000),
              }),
            )
            .min(1)
            .max(7),
        }),
      )
      .min(1)
      .max(10),
  }),
  z.object({
    action: z.literal("rewrite_request_done"),
    requestedAt: z.string().max(40).optional(),
  }),
  z.object({
    action: z.literal("rewrite_progress"),
    progress: z.object({
      batch_id: z.string().max(100).nullable(),
      phase: z.enum(["submitted", "processing", "saving", "done", "failed"]),
      homes: z.number().int().min(0),
      requests: z.number().int().min(0),
      succeeded: z.number().int().min(0),
      errored: z.number().int().min(0),
      saved: z.number().int().min(0),
      started_at: z.string().max(40),
      message: z.string().max(300).nullable(),
    }),
  }),
  z.object({
    action: z.literal("rewrite_queue"),
    limit: z.number().int().min(1).max(500),
    afterId: z.number().int().min(0),
    // Hand-picked homes (PMS): rewritten whatever their text status.
    ids: z.array(z.number().int()).max(500).optional(),
  }),
  z.object({
    action: z.literal("rewrite_mark"),
    batchId: z.string().min(1).max(100),
    items: z
      .array(z.object({ id: z.number().int(), group: z.number().int() }))
      .min(1)
      .max(1000),
  }),
  z.object({ action: z.literal("rewrite_batches") }),
  z.object({ action: z.literal("rewrite_members"), batchId: z.string().min(1).max(100) }),
  z.object({
    action: z.literal("rewrite_save"),
    batchId: z.string().min(1).max(100),
    items: z
      .array(
        z.object({
          id: z.number().int(),
          text_hash: z.string().min(8).max(80),
          translations: z.array(rewriteTextSchema).length(LOCALES.length),
          nearby: z.array(nearbySchema).max(20).optional(),
        }),
      )
      .min(1)
      .max(25),
  }),
  z.object({
    action: z.literal("rewrite_fail"),
    ids: z.array(z.number().int()).min(1).max(1000),
    error: z.string().max(500),
  }),
  z.object({ action: z.literal("projects"), projects: z.array(projectSchema).min(1).max(50) }),
  z.object({ action: z.literal("own"), items: z.array(ownItemSchema).min(1).max(25) }),
  z.object({ action: z.literal("feeds") }),
  z.object({ action: z.literal("start"), feedId: z.number().int() }),
  z.object({
    action: z.literal("upsert"),
    feedId: z.number().int(),
    runId: z.number().int(),
    items: z.array(itemSchema).min(1).max(40),
  }),
  z.object({
    action: z.literal("touch"),
    feedId: z.number().int(),
    refs: z.array(z.string().max(200)).min(1).max(400),
  }),
  z.object({
    action: z.literal("finish"),
    feedId: z.number().int(),
    runId: z.number().int(),
    sourceCount: z.number().int().min(0),
    latestDate: z.string().max(10).nullable(),
    errors: z.array(z.string().max(500)).max(50),
  }),
  z.object({
    action: z.literal("stats"),
    feedId: z.number().int(),
    sourceCount: z.number().int().min(0).nullable(),
    latestDate: z.string().max(10).nullable(),
    error: z.string().max(500).nullable(),
  }),
]);
export type ImportRequest = z.infer<typeof importRequestSchema>;

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  // The generated types lag behind db/pms; keep this module schema-agnostic.
  return supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
}

/** Constant-time comparison of the bearer token with IMPORT_TOKEN. */
export function isAuthorized(header: string | null): boolean {
  const expected = process.env["IMPORT_TOKEN"];
  if (!expected || expected.length < 24 || !header?.startsWith("Bearer ")) return false;
  const given = header.slice(7);
  if (given.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < given.length; i++) diff |= given.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

function fail(message: string): never {
  throw new Error(message);
}

export async function handleImport(req: ImportRequest): Promise<unknown> {
  const db = await admin();

  switch (req.action) {
    case "feeds": {
      const { data, error } = await db
        .from("feeds")
        .select("id, name, prefix, format, url, active, auto_publish, mediaelx_partner")
        .order("id");
      if (error) fail(error.message);
      return { feeds: data };
    }

    case "start": {
      const run = await db
        .from("import_runs")
        .insert({ feed_id: req.feedId, status: "running" })
        .select("id, started_at")
        .single();
      if (run.error) fail(run.error.message);
      // Fingerprints of what we already have, so the importer only sends changes.
      const hashes: Record<string, string> = {};
      for (let from = 0; ; from += 1000) {
        const page = await db
          .from("properties")
          .select("external_ref, feed_hash")
          .eq("feed_id", req.feedId)
          .is("archived_at", null)
          .range(from, from + 999);
        if (page.error) fail(page.error.message);
        for (const r of page.data ?? []) {
          if (r.external_ref && r.feed_hash) hashes[r.external_ref] = r.feed_hash;
        }
        if (!page.data || page.data.length < 1000) break;
      }
      return { runId: run.data.id, startedAt: run.data.started_at, hashes };
    }

    case "upsert":
      return upsertBatch(db, req.feedId, req.runId, req.items);

    case "projects":
      return upsertProjects(db, req.projects);

    case "blog_upload_urls":
      return blogUploadUrls(db, req.paths);

    case "images_to_copy":
      return imagesToCopy(
        db,
        req.limit,
        req.host ?? "old-site",
        req.after ?? 0,
        req.afterProject ?? 0,
      );

    case "alnair":
      return alnairGet(req.path, req.query ?? {});

    case "stored_images":
      return storedImages(db, req.table, req.after, req.limit);

    case "images_copied":
      return imagesCopied(db, req.items);

    case "blog_upsert":
      return blogUpsert(db, req.posts);

    case "guide_upsert":
      return guideUpsert(db, req);

    case "sitemaps_refresh": {
      // Stored sitemaps (db/pms/049), so Google always gets them at once.
      const { refreshSitemaps } = await import("@/lib/sitemap.server");
      return refreshSitemaps();
    }

    case "weekly_mail": {
      // Weekly property mails (src/lib/weekly-mail.server.ts), within the daily limit.
      const { runWeekly } = await import("@/lib/weekly-mail.server");
      return runWeekly({ dryRun: req.dryRun ?? false, ...(req.batch ? { batch: req.batch } : {}) });
    }

    case "weekly_report": {
      // The GitHub Action delivered Acumbamail mails over SMTP.
      const { reportQueued } = await import("@/lib/weekly-mail.server");
      return reportQueued(req.results);
    }

    case "acumbamail_setup": {
      // Token check, list "Woningmails", SMTP webhook to this site (src/lib/acumbamail.server.ts).
      const { acumbaSetup } = await import("@/lib/acumbamail.server");
      const { siteUrl } = await import("@/lib/site-url.server");
      return acumbaSetup(siteUrl());
    }

    case "gsc_sync": {
      // One day of Search Console figures (src/lib/gsc.server.ts).
      const { gscSyncDay } = await import("@/lib/gsc.server");
      return gscSyncDay(req.date, req.compact ?? false);
    }

    case "photo_main_todo": {
      // Main photos still to be made (src/lib/photo-main.server.ts).
      const { photoMainTodo } = await import("@/lib/photo-main.server");
      return photoMainTodo(req.limit ?? 200);
    }

    case "photo_main_save": {
      const { photoMainSave } = await import("@/lib/photo-main.server");
      return photoMainSave(req.src, req.webp);
    }

    case "seo_summary": {
      const { seoSummary } = await import("@/lib/gsc.server");
      return seoSummary(req.limit);
    }

    case "seo_ideas_save": {
      const { saveIdeas } = await import("@/lib/gsc.server");
      return saveIdeas(req.items);
    }

    case "acumbamail_sync": {
      const { syncList } = await import("@/lib/acumbamail.server");
      return syncList(100);
    }

    case "leads_retry": {
      // Website leads that did not reach HighLevel yet (db/pms/018_leads.sql).
      const { retryLeads } = await import("@/lib/leads.server");
      try {
        return await retryLeads();
      } catch (err) {
        return { checked: 0, sent: 0, failed: 0, error: String(err).slice(0, 200) };
      }
    }

    case "leads_stats": {
      // Counts only, no names or addresses.
      const { leadsStats } = await import("@/lib/pms/lead-check.server");
      return leadsStats(req.days ?? 60);
    }

    case "usage_month": {
      // What these tasks cost since the 1st of this month (Brussels), for monthly budgets.
      const now = new Date();
      const brussels = new Date(now.toLocaleString("en-US", { timeZone: "Europe/Brussels" }));
      const from = new Date(Date.UTC(brussels.getFullYear(), brussels.getMonth(), 1) - 2 * 3600e3);
      let q = db.from("api_usage").select("cost_usd").gte("at", from.toISOString()).range(0, 9999);
      if (req.tasks) q = q.in("task", req.tasks);
      const r = await q;
      if (r.error) fail(r.error.message);
      const spent = ((r.data ?? []) as Array<{ cost_usd: number | string }>).reduce(
        (s, x) => s + Number(x.cost_usd),
        0,
      );
      return { spent: Math.round(spent * 100) / 100, since: from.toISOString() };
    }

    case "usage_save": {
      // What a script run cost (scripts/pms-import/usage.mjs, db/pms/083).
      const r = await db
        .from("api_usage")
        .insert(req.rows.map((row) => ({ ...row, run_id: req.run ?? null })));
      if (r.error) fail(r.error.message);
      return { saved: req.rows.length };
    }

    case "meta_sync": {
      const { syncAll } = await import("@/lib/meta/insights.server");
      return syncAll({ days: req.days ?? 7 });
    }
    case "leads_check": {
      // Are the leads that were not sent in HighLevel and GOAT after all (db/pms/065)?
      const { checkLeads } = await import("@/lib/pms/lead-check.server");
      return checkLeads();
    }

    case "blog_cta_todo": {
      // Blog articles without a question for the adviser yet (db/pms/070).
      const { blogCtaTodo } = await import("@/lib/pms/blog-cta.server");
      return blogCtaTodo(req.limit ?? 50);
    }

    case "blog_cta_save": {
      const { blogCtaSave } = await import("@/lib/pms/blog-cta.server");
      return blogCtaSave(req.rows);
    }

    case "guide_pdf_link": {
      const { guidePdfLink } = await import("@/lib/pms/guide-pdf.server");
      return { url: await guidePdfLink(req.post_id, req.locale) };
    }

    case "guide_pdf_todo": {
      // Guides whose PDF is missing or older than the text (db/pms/071).
      const { guidePdfTodo } = await import("@/lib/pms/guide-pdf.server");
      return guidePdfTodo(req.force ?? false);
    }

    case "guide_pdf_upload": {
      const { guidePdfUpload } = await import("@/lib/pms/guide-pdf.server");
      return guidePdfUpload(req.post_id, req.locale);
    }

    case "guide_pdf_done": {
      const { guidePdfDone } = await import("@/lib/pms/guide-pdf.server");
      return guidePdfDone(req.post_id, req.locale, req.bytes, req.pages);
    }

    case "auto_publish": {
      // Everything automatic that passes the quality gate goes online (src/lib/pms/auto-publish.server.ts).
      const { autoPublish } = await import("@/lib/pms/auto-publish.server");
      return autoPublish(req.dryRun ?? false);
    }

    case "partner_towns": {
      const { partnerTowns } = await import("@/lib/pms/partners.server");
      return { towns: await partnerTowns(req.min ?? 5) };
    }
    case "partner_save": {
      const { savePlaces } = await import("@/lib/pms/partners.server");
      return savePlaces(req.places);
    }
    case "outreach_due": {
      const { outreachDue } = await import("@/lib/pms/partners.server");
      return outreachDue(req.site, req.max);
    }
    case "outreach_done": {
      const { outreachDone } = await import("@/lib/pms/partners.server");
      return outreachDone(req.results);
    }
    case "outreach_bounced": {
      const { outreachBounced } = await import("@/lib/pms/partners.server");
      return outreachBounced(req.emails);
    }
    case "outreach_conversations": {
      const { outreachConversations } = await import("@/lib/pms/partners.server");
      return outreachConversations();
    }
    case "outreach_conversation_save": {
      const { conversationSave } = await import("@/lib/pms/partners.server");
      return conversationSave(req);
    }
    case "outreach_conversation_notice": {
      const { conversationNotice } = await import("@/lib/pms/partners.server");
      return conversationNotice(req.ids, req.failed);
    }
    case "link_audit_paths": {
      const { linkAuditPaths } = await import("@/lib/pms/link-audit.server");
      return linkAuditPaths(req.offset);
    }
    case "place_candidates": {
      const { placeCandidates } = await import("@/lib/pms/place-pages.server");
      return placeCandidates(req.count);
    }
    case "place_photos_due": {
      const { placePhotosDue } = await import("@/lib/pms/place-pages.server");
      return placePhotosDue(req.max);
    }
    case "place_photos_save": {
      const { placePhotosSave } = await import("@/lib/pms/place-pages.server");
      return placePhotosSave(req.items);
    }
    case "place_save": {
      const { placeSave } = await import("@/lib/pms/place-pages.server");
      return placeSave(req.items);
    }
    case "link_fix": {
      const { linkFix } = await import("@/lib/pms/link-fix.server");
      return linkFix({ apply: req.apply, broken: req.broken, redirects: req.redirects });
    }
    case "link_audit_save": {
      const { saveLinkAudit } = await import("@/lib/pms/link-audit.server");
      const { action: _a, ...res } = req;
      return saveLinkAudit(res);
    }
    case "daily_report": {
      const { dailyReport } = await import("@/lib/pms/notify.server");
      return dailyReport();
    }
    case "outreach_mailed": {
      const { outreachMailed } = await import("@/lib/pms/partners.server");
      return outreachMailed(req.days ?? 30);
    }

    case "blog_signal_candidates": {
      // Every online article with its Search Console trend, for refreshing on a signal.
      const { blogSignalCandidates } = await import("@/lib/pms/blog-refresh.server");
      return blogSignalCandidates();
    }

    case "blog_refresh_candidates": {
      // Blog articles not yet brought up to date (db/pms/072).
      const { blogRefreshCandidates } = await import("@/lib/pms/blog-refresh.server");
      return blogRefreshCandidates();
    }

    case "social_candidates": {
      // What can be posted, and what is already planned (db/pms/073).
      const { socialCandidates } = await import("@/lib/pms/social.server");
      return socialCandidates();
    }

    case "social_accounts": {
      const { socialAccountRoles } = await import("@/lib/pms/social.server");
      return socialAccountRoles();
    }

    case "social_targets": {
      const { socialTargets } = await import("@/lib/pms/social.server");
      return socialTargets();
    }
    case "social_channels": {
      const { socialChannels } = await import("@/lib/pms/social.server");
      return socialChannels();
    }

    case "social_thin": {
      const { socialThin } = await import("@/lib/pms/social.server");
      return socialThin(req.perWeek, req.dryRun);
    }

    case "social_history": {
      const { socialHistory } = await import("@/lib/pms/social.server");
      return socialHistory();
    }

    case "social_save": {
      const { socialSave } = await import("@/lib/pms/social.server");
      return socialSave(req.rows, req.dryRun ?? false);
    }

    case "report_get": {
      const { reportLanding } = await import("@/lib/reports.server");
      return reportLanding(req.market);
    }

    case "report_save": {
      const { reportSave } = await import("@/lib/reports.server");
      return reportSave(req.market, req.data);
    }

    case "blog_targets_todo": {
      const { blogTargetsTodo } = await import("@/lib/pms/blog-targets.server");
      return blogTargetsTodo(req.force ?? false);
    }

    case "blog_targets_save": {
      const { blogTargetsSave } = await import("@/lib/pms/blog-targets.server");
      return blogTargetsSave(req.rows);
    }

    case "blog_gsc_queries": {
      const r = await db.rpc("blog_gsc_queries", { _post_id: req.post_id, _days: 180 });
      return ((r.data ?? []) as Array<{ query: string }>).map((x) => x.query);
    }

    case "area_todo": {
      const { areaTodo } = await import("@/lib/pms/area-texts.server");
      return areaTodo(req.limit ?? 8, req.towns ?? []);
    }

    case "area_text_save": {
      const { areaTextSave } = await import("@/lib/pms/area-texts.server");
      return areaTextSave(req.rows, req.facts ?? null);
    }

    case "boost_candidates": {
      const { pageBoostCandidates } = await import("@/lib/pms/page-boost.server");
      return pageBoostCandidates(req.limit ?? 12);
    }

    case "boost_recent": {
      const { pageBoostRecent } = await import("@/lib/pms/page-boost.server");
      return pageBoostRecent(req.paths);
    }

    case "boost_reject": {
      const { pageBoostReject } = await import("@/lib/pms/page-boost.server");
      return pageBoostReject(req.ids);
    }

    case "boost_save": {
      const { pageBoostSave } = await import("@/lib/pms/page-boost.server");
      return pageBoostSave(req.row as Parameters<typeof pageBoostSave>[0]);
    }

    case "blog_link_targets": {
      const { blogLinkTargets } = await import("@/lib/pms/blog-refresh.server");
      return blogLinkTargets(req.locale);
    }

    case "covers_list":
      return coversList(db);

    case "cover_replace": {
      const path = await guideCover(db, `article-${req.post_id}-${Date.now()}`, req.query);
      if (!path) fail("no new photo found");
      const up = await db.from("blog_posts").update({ cover_path: path }).eq("id", req.post_id);
      if (up.error) fail(up.error.message);
      return { post_id: req.post_id, cover_path: path };
    }

    case "guides_all": {
      const { guidesAll } = await import("@/lib/pms/blog-refresh.server");
      return guidesAll();
    }

    case "blog_refresh_source": {
      const { blogRefreshSource } = await import("@/lib/pms/blog-refresh.server");
      return blogRefreshSource(req.post_id);
    }

    case "blog_translate_todo": {
      // Online articles that miss a site language (scripts/pms-import/blog-translate.mjs).
      const { blogTranslateTodo } = await import("@/lib/pms/blog-refresh.server");
      return blogTranslateTodo(req.post_ids, req.limit ?? 50);
    }

    case "blog_translation_add": {
      const { blogTranslationAdd } = await import("@/lib/pms/blog-refresh.server");
      return blogTranslationAdd(req.rows);
    }

    case "blog_refresh_save": {
      const { blogRefreshSave } = await import("@/lib/pms/blog-refresh.server");
      return blogRefreshSave(req.rows);
    }

    case "article_upsert": {
      // A new blog article by Claude, as a concept with its planned date (write-blog.mjs).
      const { articleUpsert } = await import("@/lib/pms/article-writer.server");
      const { action: _a, ...input } = req;
      return articleUpsert(input);
    }

    case "guide_brief": {
      // What buyers ask per market, anonymous (scripts/pms-import/write-guide.mjs).
      const { guideBrief } = await import("@/lib/pms/guide-brief.server");
      return guideBrief();
    }

    case "content_plan": {
      const { contentPlan } = await import("@/lib/pms/content-plan.server");
      return contentPlan();
    }

    case "seo_run_log": {
      const { seoRunLog } = await import("@/lib/seo-data.server");
      return seoRunLog(req);
    }

    case "seo_last_run": {
      const { seoLastRun } = await import("@/lib/seo-data.server");
      return seoLastRun(req.source);
    }

    case "seo_facts_save": {
      const { seoFactsSave } = await import("@/lib/seo-data.server");
      return seoFactsSave(req.source, req.rows, req.replace);
    }

    case "seo_urls_sync": {
      const { seoUrlsSync } = await import("@/lib/seo-data.server");
      return seoUrlsSync(req.urls);
    }

    case "seo_urls_list": {
      const { seoUrlsList } = await import("@/lib/seo-data.server");
      return seoUrlsList(req.mode, req.limit);
    }

    case "seo_urls_save": {
      const { seoUrlsSave } = await import("@/lib/seo-data.server");
      return seoUrlsSave(req.rows);
    }

    case "seo_not_indexed": {
      const { seoNotIndexed } = await import("@/lib/seo-data.server");
      return seoNotIndexed(req.limit ?? 50);
    }

    case "seo_top_pages": {
      const { seoTopPages } = await import("@/lib/seo-data.server");
      return seoTopPages(req.days ?? 28, req.limit ?? 20);
    }

    case "seo_actions_build": {
      const { seoActionsBuild } = await import("@/lib/seo-data.server");
      return seoActionsBuild();
    }

    case "gsc_save_rows": {
      const { gscSaveRows } = await import("@/lib/seo-data.server");
      return gscSaveRows(req);
    }

    case "blog_fix_doubles": {
      const { fixDoubleDays } = await import("@/lib/pms/content-plan.server");
      return fixDoubleDays(req.dry ?? false);
    }

    case "alert_raise": {
      const { raiseAlert } = await import("@/lib/pms/alerts.server");
      return raiseAlert({
        key: req.key,
        title: req.title,
        detail: req.detail,
        url: req.url ?? null,
      });
    }

    case "alert_resolve": {
      const { resolveAlert } = await import("@/lib/pms/alerts.server");
      return resolveAlert(req.key);
    }

    case "content_check": {
      const { contentCheck } = await import("@/lib/pms/alerts.server");
      return contentCheck();
    }

    case "settings": {
      const res = await db.from("pms_settings").select("key, value");
      if (res.error) fail(res.error.message);
      return {
        settings: Object.fromEntries(
          (res.data ?? []).map((r: { key: string; value: unknown }) => [r.key, r.value]),
        ),
      };
    }

    case "rewrite_progress": {
      const res = await db.from("pms_settings").upsert({
        key: "rewrite_progress",
        value: { ...req.progress, updated_at: new Date().toISOString() },
        updated_at: new Date().toISOString(),
      });
      if (res.error) fail(res.error.message);
      return { ok: true };
    }

    case "rewrite_request_done": {
      // Only clear the request that was handled, not one added in the meantime.
      let q = db.from("pms_settings").delete().eq("key", "rewrite_request");
      if (req.requestedAt) q = q.eq("value->>requested_at", req.requestedAt);
      const res = await q;
      if (res.error) fail(res.error.message);
      return { ok: true };
    }

    case "rewrite_queue":
      return rewriteQueue(db, req.limit, req.afterId, req.ids);

    case "rewrite_mark": {
      // One update per group keeps this to a handful of database calls.
      const byGroup = new Map<number, number[]>();
      for (const it of req.items) byGroup.set(it.group, [...(byGroup.get(it.group) ?? []), it.id]);
      for (const [group, ids] of byGroup) {
        const res = await db
          .from("properties")
          .update({
            text_status: "queued",
            text_batch_id: req.batchId,
            text_group: group,
            text_error: null,
          })
          .in("id", ids);
        if (res.error) fail(res.error.message);
      }
      return { marked: req.items.length };
    }

    case "rewrite_batches": {
      const res = await db
        .from("properties")
        .select("text_batch_id")
        .eq("text_status", "queued")
        .not("text_batch_id", "is", null)
        .limit(5000);
      if (res.error) fail(res.error.message);
      return {
        batches: [
          ...new Set((res.data ?? []).map((r: { text_batch_id: string }) => r.text_batch_id)),
        ],
      };
    }

    case "rewrite_members": {
      const members: unknown[] = [];
      for (let from = 0; ; from += 1000) {
        const res = await db
          .from("properties")
          .select("id, text_group, text_source_hash")
          .eq("text_status", "queued")
          .eq("text_batch_id", req.batchId)
          .order("id")
          .range(from, from + 999);
        if (res.error) fail(res.error.message);
        members.push(...(res.data ?? []));
        if (!res.data || res.data.length < 1000) break;
      }
      return { members };
    }

    case "rewrite_save":
      return rewriteSave(db, req.batchId, req.items);

    case "rewrite_fail": {
      const res = await db
        .from("properties")
        .update({ text_status: "failed", text_error: req.error, text_batch_id: null })
        .in("id", req.ids);
      if (res.error) fail(res.error.message);
      return { failed: req.ids.length };
    }

    case "own":
      return upsertOwn(db, req.items);

    case "touch": {
      const res = await db
        .from("properties")
        .update({ feed_seen_at: new Date().toISOString(), archived_at: null })
        .eq("feed_id", req.feedId)
        .in("external_ref", req.refs);
      if (res.error) fail(res.error.message);
      return { ok: true };
    }

    case "finish": {
      const run = await db
        .from("import_runs")
        .select("started_at, created_count, updated_count")
        .eq("id", req.runId)
        .single();
      if (run.error) fail(run.error.message);
      // Everything of this feed that was not seen in this run has left the feed.
      const removed = await db
        .from("properties")
        .update({ archived_at: new Date().toISOString() })
        .eq("feed_id", req.feedId)
        .is("archived_at", null)
        .or(`feed_seen_at.is.null,feed_seen_at.lt.${run.data.started_at}`)
        .select("id");
      if (removed.error) fail(removed.error.message);
      const live = await db
        .from("properties")
        .select("id", { count: "exact", head: true })
        .eq("feed_id", req.feedId)
        .is("archived_at", null);
      const status = req.errors.length ? "failed" : "success";
      const now = new Date().toISOString();
      await db
        .from("import_runs")
        .update({
          status,
          finished_at: now,
          removed_count: removed.data?.length ?? 0,
          error_count: req.errors.length,
          log: req.errors,
        })
        .eq("id", req.runId);
      await db
        .from("feeds")
        .update({
          last_run_at: now,
          last_status: status,
          last_count: live.count ?? 0,
          source_count: req.sourceCount,
          source_latest_date: req.latestDate,
          source_checked_at: now,
          last_error: req.errors[0] ?? null,
        })
        .eq("id", req.feedId);
      return { removed: removed.data?.length ?? 0, live: live.count ?? 0 };
    }

    case "stats": {
      const res = await db
        .from("feeds")
        .update({
          source_count: req.sourceCount,
          source_latest_date: req.latestDate,
          source_checked_at: new Date().toISOString(),
          last_error: req.error,
        })
        .eq("id", req.feedId);
      if (res.error) fail(res.error.message);
      return { ok: true };
    }
  }
}

type Db = Awaited<ReturnType<typeof admin>>;

async function idsByCode(
  db: Db,
  table: "property_types" | "features",
  rows: Array<{ code: string; name: string }>,
) {
  const unique = [...new Map(rows.map((r) => [r.code, r])).values()];
  if (!unique.length) return new Map<string, number>();
  const up = await db.from(table).upsert(
    unique.map((r) => ({ code: r.code, name_i18n: { en: r.name } })),
    { onConflict: "code", ignoreDuplicates: true },
  );
  if (up.error) fail(up.error.message);
  const sel = await db
    .from(table)
    .select("id, code")
    .in(
      "code",
      unique.map((r) => r.code),
    );
  if (sel.error) fail(sel.error.message);
  return new Map((sel.data ?? []).map((r: { id: number; code: string }) => [r.code, r.id]));
}

async function upsertBatch(db: Db, feedId: number, runId: number, items: ImportItem[]) {
  const feed = await db.from("feeds").select("auto_publish").eq("id", feedId).single();
  if (feed.error) fail(feed.error.message);

  const typeIds = await idsByCode(
    db,
    "property_types",
    items
      .filter((i) => i.type_code)
      .map((i) => ({ code: i.type_code!, name: i.type_name ?? i.type_code! })),
  );
  const featureIds = await idsByCode(
    db,
    "features",
    items.flatMap((i) => i.features),
  );

  const refs = items.map((i) => i.external_ref);
  const existing = await db
    .from("properties")
    .select("id, external_ref, text_source_hash")
    .eq("feed_id", feedId)
    .in("external_ref", refs);
  if (existing.error) fail(existing.error.message);
  const rows0 = (existing.data ?? []) as Array<{
    id: number;
    external_ref: string;
    text_source_hash: string | null;
  }>;
  const known = new Map(rows0.map((r) => [r.external_ref, r.id]));
  const knownTextHash = new Map(rows0.map((r) => [r.external_ref, r.text_source_hash]));

  const now = new Date().toISOString();
  const base = (i: ImportItem) => ({
    ...placeFix(i),
    feed_id: feedId,
    external_ref: i.external_ref,
    source: "feed",
    operation: i.operation,
    condition: i.condition,
    type_id: i.type_code ? (typeIds.get(i.type_code) ?? null) : null,
    country_code: i.country_code,
    province: i.province,
    costa: i.costa,
    postal_code: i.postal_code,
    lat: i.lat,
    lng: i.lng,
    price: i.price,
    currency: i.currency,
    price_freq: i.price_freq,
    bedrooms: i.bedrooms,
    bathrooms: i.bathrooms,
    built_m2: i.built_m2,
    useful_m2: i.useful_m2,
    plot_m2: i.plot_m2,
    terrace_m2: i.terrace_m2,
    solarium_m2: i.solarium_m2,
    pool: i.pool,
    energy_consumption: i.energy_consumption,
    energy_emissions: i.energy_emissions,
    distance_beach_m: i.distance_beach_m,
    video_url: i.video_url,
    tour_url: i.tour_url,
    mediaelx_id: i.mediaelx_id,
    feed_hash: i.hash,
    text_source_hash: i.text_hash,
    // New or changed source text: the rewrite pipeline writes fresh unique texts. A switch to
    // a new fingerprint scheme ("v2:" from the Dubai import: without price, units and
    // construction progress) is not a text change: the written texts stay.
    ...(knownTextHash.get(i.external_ref) === i.text_hash ||
    (i.text_hash.startsWith("v2:") &&
      knownTextHash.has(i.external_ref) &&
      !String(knownTextHash.get(i.external_ref) ?? "").startsWith("v2:"))
      ? {}
      : { text_status: "pending", text_batch_id: null }),
    feed_seen_at: now,
    feed_updated_at: now,
    archived_at: null,
    ...(i.developer !== undefined ? { developer: i.developer } : {}),
    ...(i.sold !== undefined ? { sold: i.sold } : {}),
    ...(i.highlights !== undefined ? { highlights: i.highlights } : {}),
  });

  // Existing properties: update data, but leave publish/featured choices made in the PMS alone.
  const updates = items
    .filter((i) => known.has(i.external_ref))
    .map((i) => ({ id: known.get(i.external_ref)!, ...base(i) }));
  // New properties: the database assigns our own ID.
  const inserts = items.filter((i) => !known.has(i.external_ref));
  // The database assigns the GE reference code; the feed/Mediaelx reference is kept as legacy.
  const insertRows = inserts.map((i) => ({
    legacy_reference: i.reference,
    published: feed.data.auto_publish,
    ...base(i),
  }));

  const idByRef = new Map(known);
  const batches: Array<Array<Record<string, unknown>>> = [updates, insertRows];
  for (const rows of batches) {
    if (!rows.length) continue;
    const upsert = (r: Array<Record<string, unknown>>) =>
      db
        .from("properties")
        .upsert(r, {
          onConflict: rows === insertRows ? "feed_id,external_ref" : "id",
          defaultToNull: false,
        })
        .select("id, external_ref");
    let res = await upsert(rows);
    // Before db/pms/039 the highlights column does not exist: save the rest.
    if (res.error && /highlights/i.test(res.error.message))
      res = await upsert(rows.map(({ highlights: _h, ...r }) => r));
    if (res.error) fail(res.error.message);
    for (const r of res.data ?? []) idByRef.set(r.external_ref, r.id);
  }
  const ids = [
    ...new Set(
      items.map((i) => idByRef.get(i.external_ref)).filter((v): v is number => Boolean(v)),
    ),
  ];

  // Feed texts are source material only (the same text is on every agency's site).
  // The website texts are written by the rewrite pipeline; see db/pms/008_text_pipeline.sql.
  const sourceTexts = items.flatMap((i) => {
    const pid = idByRef.get(i.external_ref);
    return pid
      ? i.translations.map((t) => ({
          property_id: pid,
          locale: t.locale,
          title: t.title,
          description: t.description,
          updated_at: now,
        }))
      : [];
  });
  if (sourceTexts.length) {
    const res = await db
      .from("property_source_texts")
      .upsert(sourceTexts, { onConflict: "property_id,locale" });
    if (res.error) fail(res.error.message);
  }

  // Images follow the feed, except for homes whose photos were arranged by hand in the PMS
  // (db/pms/011_nearby.sql): there the order and hidden photos are kept, new feed photos are
  // added at the end and photos that left the feed are dropped.
  const custom = new Set<number>();
  const flags = await db.from("properties").select("id").in("id", ids).eq("images_custom", true);
  if (flags.error && !/images_custom/i.test(flags.error.message)) fail(flags.error.message);
  for (const r of (flags.data ?? []) as Array<{ id: number }>) custom.add(r.id);

  const plain = ids.filter((id) => !custom.has(id));
  if (plain.length) {
    const delImg = await db.from("property_images").delete().in("property_id", plain);
    if (delImg.error) fail(delImg.error.message);
  }
  const images = items.flatMap((i) => {
    const pid = idByRef.get(i.external_ref);
    return pid && !custom.has(pid)
      ? i.images.map((url, position) => ({ property_id: pid, position, source_url: url }))
      : [];
  });
  if (custom.size) {
    const existing = await db
      .from("property_images")
      .select("id, property_id, position, source_url, storage_path")
      .in("property_id", [...custom]);
    if (existing.error) fail(existing.error.message);
    const rows = (existing.data ?? []) as Array<{
      id: number;
      property_id: number;
      position: number;
      source_url: string | null;
      storage_path: string | null;
    }>;
    const drop: number[] = [];
    for (const i of items) {
      const pid = idByRef.get(i.external_ref);
      if (!pid || !custom.has(pid)) continue;
      const feed = new Set(i.images);
      const mine = rows.filter((r) => r.property_id === pid);
      for (const r of mine)
        if (!r.storage_path && r.source_url && !feed.has(r.source_url)) drop.push(r.id);
      const known = new Set(mine.map((r) => r.source_url));
      let pos = mine
        .filter((r) => r.position < 10000)
        .reduce((m, r) => Math.max(m, r.position), -1);
      for (const url of i.images)
        if (!known.has(url)) images.push({ property_id: pid, position: ++pos, source_url: url });
    }
    for (let k = 0; k < drop.length; k += 500) {
      const res = await db
        .from("property_images")
        .delete()
        .in("id", drop.slice(k, k + 500));
      if (res.error) fail(res.error.message);
    }
  }
  if (images.length) {
    const res = await db.from("property_images").insert(images);
    if (res.error) fail(res.error.message);
  }

  const delFeat = await db.from("property_features").delete().in("property_id", ids);
  if (delFeat.error) fail(delFeat.error.message);
  const features = items.flatMap((i) => {
    const pid = idByRef.get(i.external_ref);
    return pid
      ? [
          ...new Set(
            i.features.map((f) => featureIds.get(f.code)).filter((v): v is number => Boolean(v)),
          ),
        ].map((feature_id) => ({ property_id: pid, feature_id }))
      : [];
  });
  if (features.length) {
    const res = await db.from("property_features").insert(features);
    if (res.error) fail(res.error.message);
  }

  // Keep run counters up to date (read-modify-write is fine: one importer per feed).
  const run = await db
    .from("import_runs")
    .select("created_count, updated_count")
    .eq("id", runId)
    .single();
  if (!run.error) {
    await db
      .from("import_runs")
      .update({
        created_count: run.data.created_count + inserts.length,
        updated_count: run.data.updated_count + updates.length,
      })
      .eq("id", runId);
  }
  return { created: inserts.length, updated: updates.length };
}

async function upsertProjects(db: Db, projects: Array<z.infer<typeof projectSchema>>) {
  const existing = await db
    .from("projects")
    .select("id, mediaelx_id, slug")
    .or(
      `mediaelx_id.in.(${projects.map((p) => p.mediaelx_id).join(",")}),slug.in.(${projects.map((p) => `"${p.slug}"`).join(",")})`,
    );
  if (existing.error) fail(existing.error.message);
  const byMx = new Map<number, number>();
  for (const r of existing.data ?? []) {
    const match = projects.find((p) => p.mediaelx_id === r.mediaelx_id || p.slug === r.slug);
    if (match) byMx.set(match.mediaelx_id, r.id);
  }
  const rows = projects.map((p) => ({
    ...(byMx.has(p.mediaelx_id) ? { id: byMx.get(p.mediaelx_id) } : {}),
    ...p,
    description_i18n: p.content_i18n,
    published: true,
  }));
  const updates = rows.filter((r) => "id" in r);
  const inserts = rows.filter((r) => !("id" in r));
  const ids: Record<number, number> = {};
  for (const batch of [updates, inserts]) {
    if (!batch.length) continue;
    const res = await db
      .from("projects")
      .upsert(batch, { onConflict: batch === updates ? "id" : "mediaelx_id", defaultToNull: false })
      .select("id, mediaelx_id");
    if (res.error) fail(res.error.message);
    for (const r of res.data ?? []) ids[r.mediaelx_id] = r.id;
  }
  return { projects: ids };
}

async function upsertOwn(db: Db, items: OwnItem[]) {
  const typeIds = await idsByCode(
    db,
    "property_types",
    items
      .filter((i) => i.type_code)
      .map((i) => ({ code: i.type_code!, name: i.type_name ?? i.type_code! })),
  );
  const featureIds = await idsByCode(
    db,
    "features",
    items.flatMap((i) => i.features),
  );

  const projectMx = [
    ...new Set(items.map((i) => i.project_mediaelx_id).filter((v): v is number => Boolean(v))),
  ];
  const projects = projectMx.length
    ? await db.from("projects").select("id, mediaelx_id").in("mediaelx_id", projectMx)
    : { data: [], error: null };
  if (projects.error) fail(projects.error.message);
  const projectId = new Map(
    (projects.data ?? []).map((r: { id: number; mediaelx_id: number }) => [r.mediaelx_id, r.id]),
  );

  const existing = await db
    .from("properties")
    .select("id, mediaelx_id, text_source_hash")
    .in(
      "mediaelx_id",
      items.map((i) => i.mediaelx_id),
    );
  if (existing.error) fail(existing.error.message);
  const existingRows = (existing.data ?? []) as Array<{
    id: number;
    mediaelx_id: number;
    text_source_hash: string | null;
  }>;
  const known = new Map(existingRows.map((r) => [r.mediaelx_id, r.id]));
  const knownHash = new Map(existingRows.map((r) => [r.mediaelx_id, r.text_source_hash]));
  const textHash = (i: OwnItem) => i.text_hash ?? `own:${i.mediaelx_id}`;

  const row = (i: OwnItem) => {
    const {
      translations: _t,
      images: _i,
      features: _f,
      project_mediaelx_id,
      type_code,
      type_name: _n,
      reference,
      text_hash: _h,
      ...rest
    } = i;
    return {
      ...rest,
      // The database assigns the GE reference code; the Mediaelx reference is kept as legacy,
      // written one way: "GE-ICO_2 - 5.07" (db/pms/085).
      legacy_reference: unitNumber(reference),
      source: "mediaelx",
      feed_id: null,
      project_id: project_mediaelx_id ? (projectId.get(project_mediaelx_id) ?? null) : null,
      type_id: type_code ? (typeIds.get(type_code) ?? null) : null,
      currency: "EUR",
      archived_at: null,
      // Own texts are the source for a richer AI rewrite (see rewrite.mjs);
      // new or changed texts are queued.
      text_source_hash: textHash(i),
      ...(knownHash.get(i.mediaelx_id) === textHash(i)
        ? {}
        : { text_status: "pending", text_batch_id: null }),
    };
  };
  const updates = items
    .filter((i) => known.has(i.mediaelx_id))
    .map((i) => ({ id: known.get(i.mediaelx_id)!, ...row(i) }));
  const inserts = items.filter((i) => !known.has(i.mediaelx_id)).map(row);

  const idByMx = new Map(known);
  if (updates.length) {
    const res = await db
      .from("properties")
      .upsert(updates, { onConflict: "id", defaultToNull: false })
      .select("id, mediaelx_id");
    if (res.error) fail(res.error.message);
  }
  if (inserts.length) {
    const res = await db.from("properties").insert(inserts).select("id, mediaelx_id");
    if (res.error) fail(res.error.message);
    for (const r of res.data ?? []) idByMx.set(r.mediaelx_id, r.id);
  }
  const ids = items.map((i) => idByMx.get(i.mediaelx_id)).filter((v): v is number => Boolean(v));

  const locked = await db
    .from("property_translations")
    .select("property_id, locale")
    .in("property_id", ids)
    .eq("locked", true);
  if (locked.error) fail(locked.error.message);
  const lockedKeys = new Set(
    (locked.data ?? []).map(
      (r: { property_id: number; locale: string }) => `${r.property_id}:${r.locale}`,
    ),
  );
  // Own texts are always kept as source material for the rewrite.
  const sourceTexts = items.flatMap((i) => {
    const pid = idByMx.get(i.mediaelx_id);
    return pid
      ? i.translations.map((t) => ({
          property_id: pid,
          locale: t.locale,
          title: t.title,
          description: t.description,
          updated_at: new Date().toISOString(),
        }))
      : [];
  });
  if (sourceTexts.length) {
    const res = await db
      .from("property_source_texts")
      .upsert(sourceTexts, { onConflict: "property_id,locale" });
    if (res.error) fail(res.error.message);
  }
  // Website texts: only filled for new properties, until the AI rewrite replaces them.
  const newIds = new Set(
    inserts.length
      ? [...idByMx.entries()].filter(([mx]) => !known.has(mx)).map(([, id]) => id)
      : [],
  );
  const translations = items.flatMap((i) => {
    const pid = idByMx.get(i.mediaelx_id);
    return pid && newIds.has(pid)
      ? i.translations
          .filter((t) => !lockedKeys.has(`${pid}:${t.locale}`))
          .map((t) => ({ property_id: pid, ...t, origin: "mediaelx" }))
      : [];
  });
  if (translations.length) {
    const res = await db
      .from("property_translations")
      .upsert(translations, { onConflict: "property_id,locale" });
    if (res.error) fail(res.error.message);
  }

  const delImg = await db
    .from("property_images")
    .delete()
    .in("property_id", ids)
    .is("storage_path", null);
  if (delImg.error) fail(delImg.error.message);
  const images = items.flatMap((i) => {
    const pid = idByMx.get(i.mediaelx_id);
    return pid
      ? i.images.map((url, position) => ({ property_id: pid, position, source_url: url }))
      : [];
  });
  if (images.length) {
    const res = await db.from("property_images").insert(images);
    if (res.error) fail(res.error.message);
  }

  const delFeat = await db.from("property_features").delete().in("property_id", ids);
  if (delFeat.error) fail(delFeat.error.message);
  const features = items.flatMap((i) => {
    const pid = idByMx.get(i.mediaelx_id);
    return pid
      ? [
          ...new Set(
            i.features.map((f) => featureIds.get(f.code)).filter((v): v is number => Boolean(v)),
          ),
        ].map((feature_id) => ({ property_id: pid, feature_id }))
      : [];
  });
  if (features.length) {
    const res = await db.from("property_features").insert(features);
    if (res.error) fail(res.error.message);
  }
  return { created: inserts.length, updated: updates.length };
}

/** Properties waiting for unique texts, with their facts and source texts. */
/** Our unit numbering written one way: "GE-ICO_2 - 5.07", single spaces (db/pms/085). */
function unitNumber(ref: string | null | undefined): string | null {
  if (!ref) return null;
  return ref
    .trim()
    .replace(/\s+/g, " ")
    .replace(/^(GE-[A-Z]+(?:_[0-9]+)?(?: [IVX]+)?)\s*-\s*/, "$1 - ");
}

async function rewriteQueue(db: Db, limit: number, afterId: number, ids?: number[]) {
  const columns =
    "id, reference, source, operation, condition, country_code, province, town, area, costa, lat, lng, bedrooms, bathrooms, toilets, built_m2, useful_m2, plot_m2, terrace_m2, garden_m2, solarium_m2, pool, parking, floor, year_built, delivery_date, energy_consumption, distance_beach_m, distance_golf_m, distance_airport_m, text_source_hash, property_types(code, name_i18n), projects(name), property_features(features(name_i18n)), property_source_texts(locale, title, description)";
  const run = (withDeveloper: boolean) => {
    let q = db
      .from("properties")
      .select(withDeveloper ? `${columns}, developer` : columns)
      .in("source", ["feed", "mediaelx"])
      .gt("id", afterId)
      .order("id")
      .limit(limit);
    // Only homes that are online: a Dubai project of a developer that is switched off is not
    // rewritten (no credit spent) until it is switched on (db/pms/037).
    q = ids?.length
      ? q.in("id", ids)
      : q.in("text_status", ["pending", "failed"]).is("archived_at", null).eq("published", true);
    return q;
  };
  let res = await run(true);
  // Before db/pms/037 the developer column does not exist yet.
  if (res.error && /developer/i.test(res.error.message)) res = await run(false);
  if (res.error) fail(res.error.message);
  return { items: res.data ?? [] };
}

type RewriteText = z.infer<typeof rewriteTextSchema>;

async function rewriteSave(
  db: Db,
  batchId: string,
  items: Array<{
    id: number;
    text_hash: string;
    translations: RewriteText[];
    nearby?: z.infer<typeof nearbySchema>[] | undefined;
  }>,
) {
  // Only save when the source text did not change since the batch was sent.
  const current = await db
    .from("properties")
    .select("id, text_source_hash, text_batch_id")
    .in(
      "id",
      items.map((i) => i.id),
    );
  if (current.error) fail(current.error.message);
  const ok = new Set(
    (current.data ?? [])
      .filter(
        (r: { text_source_hash: string; text_batch_id: string }) => r.text_batch_id === batchId,
      )
      .filter((r: { id: number; text_source_hash: string }) =>
        items.some((i) => i.id === r.id && i.text_hash === r.text_source_hash),
      )
      .map((r: { id: number }) => r.id),
  );
  const fresh = items.filter((i) => ok.has(i.id));
  if (!fresh.length) return { saved: 0, stale: items.length };

  // Never overwrite texts that were edited by hand in the PMS.
  const locked = await db
    .from("property_translations")
    .select("property_id, locale")
    .in(
      "property_id",
      fresh.map((i) => i.id),
    )
    .eq("locked", true);
  if (locked.error) fail(locked.error.message);
  const lockedKeys = new Set(
    (locked.data ?? []).map(
      (r: { property_id: number; locale: string }) => `${r.property_id}:${r.locale}`,
    ),
  );
  const rows = fresh.flatMap((i) =>
    i.translations
      .filter((t) => !lockedKeys.has(`${i.id}:${t.locale}`))
      .map((t) => ({ property_id: i.id, ...t, origin: "ai" })),
  );
  if (rows.length) {
    const up = await db
      .from("property_translations")
      .upsert(rows, { onConflict: "property_id,locale" });
    if (up.error) fail(up.error.message);
  }
  // "In de buurt" (db/pms/011_nearby.sql). Skipped quietly while that column does not exist.
  for (const i of fresh) {
    if (!i.nearby) continue;
    const nb = await db.from("properties").update({ nearby: i.nearby }).eq("id", i.id);
    if (nb.error) {
      if (/nearby/i.test(nb.error.message)) break;
      fail(nb.error.message);
    }
  }
  const done = await db
    .from("properties")
    .update({
      text_status: "done",
      text_generated_at: new Date().toISOString(),
      text_error: null,
      text_batch_id: null,
    })
    .in(
      "id",
      fresh.map((i) => i.id),
    );
  if (done.error) fail(done.error.message);
  // Stale ones (source changed meanwhile) go back to the queue.
  const stale = items.filter((i) => !ok.has(i.id)).map((i) => i.id);
  if (stale.length) {
    await db
      .from("properties")
      .update({ text_status: "pending", text_batch_id: null })
      .in("id", stale);
  }
  return { saved: fresh.length, stale: stale.length };
}

// ---------------------------------------------------------------------------
// Blog import (scripts/blog-import): photos to the blog-images bucket, articles to the blog
// tables (db/pms/017_blog.sql). Texts edited by hand in the PMS (locked) are never overwritten.
// ---------------------------------------------------------------------------
/**
 * Read-only pass-through to the Alnair API for the nightly Dubai import
 * (scripts/dubai-import/alnair.mjs). The key lives only in the AI Studio secret
 * ALNAIR_API_KEY; the importer never sees it. Only the listed GET paths are allowed.
 */
async function alnairGet(path: string, query: Record<string, string>) {
  const key = process.env["ALNAIR_API_KEY"];
  if (!key) fail("ALNAIR_API_KEY is not set in the AI Studio secrets.");
  const url = new URL(`https://api.alnair.ae${path}`);
  for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
  const res = await fetch(url, {
    headers: {
      "X-API-Key": key!,
      "X-CITY": "dubai",
      "Accept-Language": query["lang"] ?? "en",
      Accept: "application/json",
    },
  });
  const text = await res.text();
  let body: unknown = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = { raw: text.slice(0, 300) };
  }
  return { status: res.status, retryAfter: res.headers.get("retry-after"), body };
}

/**
 * Photos still served by the old website (gold-estates.com/media/…, the own projects from
 * Mediaelx). They disappear when the domain moves to the new site, so they are copied into
 * the PMS storage first (scripts/pms-import/copy-images.mjs). Returns the next batch with an
 * upload address per photo. Host "alnair": the Dubai photos on Alnair's servers, copied
 * before the Alnair subscription stops (they may disappear with it).
 */
async function imagesToCopy(
  db: Db,
  limit: number,
  host: "old-site" | "alnair" = "old-site",
  after = 0,
  afterProject = 0,
) {
  const hostFilter =
    host === "alnair"
      ? "source_url.ilike.https://files.alnair.ae/%,source_url.ilike.http://files.alnair.ae/%"
      : "source_url.ilike.https://gold-estates.com/%,source_url.ilike.https://www.gold-estates.com/%";
  const prefix = host === "alnair" ? "alnair" : "old-site";
  const { data, error } = await db
    .from("property_images")
    .select("id, property_id, source_url")
    .is("storage_path", null)
    .or(hostFilter)
    .gt("id", after)
    .order("id")
    .limit(limit);
  if (error) fail(error.message);
  const bucket = db.storage.from("property-images");
  const items: Array<{ id: number; source_url: string; path: string; url: string }> = [];
  for (const r of (data ?? []) as Array<{ id: number; property_id: number; source_url: string }>) {
    const ext = (
      r.source_url.split("?")[0]!.match(/\.(jpe?g|png|webp|gif)$/i)?.[1] ?? "jpg"
    ).toLowerCase();
    const path = `${r.property_id}/${prefix}-${r.id}.${ext}`;
    const up = await bucket.createSignedUploadUrl(path, { upsert: true });
    if (up.error) fail(up.error.message);
    items.push({ id: r.id, source_url: r.source_url, path, url: up.data!.signedUrl });
  }
  // Project photos (db/pms/035) still on the old website: same treatment, ids marked "p".
  if (items.length < limit) {
    const proj = await db
      .from("project_images")
      .select("id, project_id, source_url")
      .is("storage_path", null)
      .or(hostFilter)
      .gt("id", afterProject)
      .order("id")
      .limit(limit - items.length);
    // Before 035 the table does not exist: nothing to do.
    for (const r of (proj.data ?? []) as Array<{
      id: number;
      project_id: number;
      source_url: string;
    }>) {
      const ext = (
        r.source_url.split("?")[0]!.match(/\.(jpe?g|png|webp|gif)$/i)?.[1] ?? "jpg"
      ).toLowerCase();
      const path = `projects/${r.project_id}/${prefix}-${r.id}.${ext}`;
      const up = await bucket.createSignedUploadUrl(path, { upsert: true });
      if (up.error) fail(up.error.message);
      items.push({ id: -r.id, source_url: r.source_url, path, url: up.data!.signedUrl });
    }
  }
  return { items };
}

/**
 * Photos in the PMS storage, for the one-time shrink (scripts/pms-import/shrink-images.mjs):
 * per photo the public URL to read it and a signed URL to overwrite it at the same path.
 */
async function storedImages(
  db: Db,
  table: "property" | "project" | "blog",
  after: number,
  limit: number,
) {
  const source =
    table === "blog"
      ? { from: "blog_posts", col: "cover_path", bucket: "blog-images" }
      : {
          from: table === "property" ? "property_images" : "project_images",
          col: "storage_path",
          bucket: "property-images",
        };
  const { data, error } = await db
    .from(source.from)
    .select(`id, ${source.col}`)
    .not(source.col, "is", null)
    .gt("id", after)
    .order("id")
    .limit(limit);
  if (error) fail(error.message);
  const bucket = db.storage.from(source.bucket);
  const rows = (data ?? []) as unknown as Array<Record<string, unknown> & { id: number }>;
  const items: Array<{ id: number; path: string; get: string; put: string }> = [];
  for (const r of rows) {
    const path = String(r[source.col] ?? "");
    if (!path) continue;
    const up = await bucket.createSignedUploadUrl(path, { upsert: true });
    if (up.error) continue; // e.g. the file no longer exists: skip it
    items.push({
      id: r.id,
      path,
      get: bucket.getPublicUrl(path).data.publicUrl,
      put: up.data!.signedUrl,
    });
  }
  return { items, next: rows.length ? rows[rows.length - 1]!.id : null };
}

/** Marks copied photos; their homes keep these photos on later imports (images_custom). */
async function imagesCopied(db: Db, items: Array<{ id: number; path: string }>) {
  const propertyIds = new Set<number>();
  for (const item of items) {
    // Negative ids are project photos (see imagesToCopy).
    if (item.id < 0) {
      const res = await db
        .from("project_images")
        .update({ storage_path: item.path })
        .eq("id", -item.id);
      if (res.error) fail(res.error.message);
      continue;
    }
    const res = await db
      .from("property_images")
      .update({ storage_path: item.path })
      .eq("id", item.id)
      .select("property_id")
      .single();
    if (res.error) fail(res.error.message);
    propertyIds.add((res.data as { property_id: number }).property_id);
  }
  if (propertyIds.size) {
    const flag = await db
      .from("properties")
      .update({ images_custom: true })
      .in("id", [...propertyIds]);
    if (flag.error && !/images_custom/i.test(flag.error.message)) fail(flag.error.message);
  }
  return { saved: items.length };
}

async function blogUploadUrls(db: Db, paths: string[]) {
  const bucket = db.storage.from("blog-images");
  const publicBase = bucket.getPublicUrl("x").data.publicUrl.replace(/x$/, "");
  // Photos already copied are skipped.
  const existing = new Set<string>();
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await bucket.list("legacy", { limit: 1000, offset });
    if (error) fail(error.message);
    for (const f of data ?? []) existing.add(`legacy/${f.name}`);
    if (!data || data.length < 1000) break;
  }
  const uploads: Array<{ path: string; url: string }> = [];
  for (const path of paths) {
    if (existing.has(path)) continue;
    const { data, error } = await bucket.createSignedUploadUrl(path, { upsert: true });
    if (error) fail(error.message);
    uploads.push({ path, url: data!.signedUrl });
  }
  return { publicBase, uploads, skipped: paths.length - uploads.length };
}

/**
 * A guide written by the AI pipeline (scripts/pms-import/guides.mjs): stored as a concept
 * ("review") of kind "guide", so a person reads it before it goes online. Found again by its
 * key (kept in legacy_urls as "guide:<key>"); texts edited by hand in the PMS (locked) are
 * never overwritten. The cover photo comes from Pexels once, if the guide has none.
 */
async function guideUpsert(
  db: Db,
  req: {
    key: string;
    sort: number;
    topic: string;
    coverQuery: string;
    translations: Array<{
      locale: string;
      title: string;
      slug: string;
      excerpt: string;
      html: string;
      seo_title: string;
      seo_description: string;
      faq: Array<{ q: string; a: string }>;
    }>;
  },
) {
  const marker = `guide:${req.key}`;
  const found = await db
    .from("blog_posts")
    .select("id, cover_path, cover_url, status")
    .contains("legacy_urls", [marker])
    .limit(1);
  if (found.error) fail(found.error.message);
  type GuidePost = {
    id: number;
    cover_path: string | null;
    cover_url: string | null;
    status: string;
  };
  let post = (found.data ?? [])[0] as GuidePost | undefined;
  if (!post) {
    const { suggestedAuthorId } = await import("./authors");
    const titleOf = (l: string) => req.translations.find((t) => t.locale === l)?.title ?? "";
    const author = await suggestedAuthorId(db, req.topic, titleOf("nl") || titleOf("en"));
    const ins = await db
      .from("blog_posts")
      .insert({
        ...(author ? { author_id: author } : {}),
        kind: "guide",
        status: "review",
        topic: req.topic,
        sort_order: req.sort,
        source: "ai",
        legacy_urls: [marker],
      })
      .select("id, cover_path, cover_url, status")
      .single();
    if (ins.error) fail(ins.error.message);
    post = ins.data as GuidePost;
  }
  const id = post!.id;

  let cover: string | null = post!.cover_path ?? post!.cover_url;
  if (!cover) cover = await guideCover(db, req.key, req.coverQuery);
  if (cover && !post!.cover_path && !post!.cover_url) {
    const up = await db.from("blog_posts").update({ cover_path: cover }).eq("id", id);
    if (up.error) fail(up.error.message);
  }

  const current = await db
    .from("blog_post_translations")
    .select("locale, locked")
    .eq("post_id", id);
  if (current.error) fail(current.error.message);
  const locked = new Set(
    (current.data ?? [])
      .filter((r: { locked: boolean }) => r.locked)
      .map((r: { locale: string }) => r.locale),
  );
  const rows = req.translations
    .filter((t) => !locked.has(t.locale))
    .map((t) => ({ post_id: id, ...t, origin: "ai", locked: false }));
  for (const row of rows) {
    let res = await db.from("blog_post_translations").upsert(row, { onConflict: "post_id,locale" });
    // Slug already used by another article in this language: add the guide's number.
    if (res.error && /slug/.test(res.error.message))
      res = await db
        .from("blog_post_translations")
        .upsert({ ...row, slug: `${row.slug}-${id}` }, { onConflict: "post_id,locale" });
    if (res.error) fail(res.error.message);
  }
  return { id, status: post!.status, cover, saved: rows.length, kept: locked.size };
}

/** A landscape photo from Pexels, stored in the blog-images bucket; null when not possible. */
// Pexels photos already used as a cover (pms_settings "cover_photos_used"): never the same photo
// on two articles.
async function usedPhotos(db: Db): Promise<number[]> {
  const r = await db
    .from("pms_settings")
    .select("value")
    .eq("key", "cover_photos_used")
    .maybeSingle();
  const ids = (r.data as { value?: { ids?: unknown } } | null)?.value?.ids;
  return Array.isArray(ids) ? ids.filter((x): x is number => typeof x === "number") : [];
}

export async function guideCover(db: Db, key: string, query: string): Promise<string | null> {
  const apiKey = process.env["PEXELS_API_KEY"];
  if (!apiKey) return null;
  try {
    const used = new Set(await usedPhotos(db));
    const url = new URL("https://api.pexels.com/v1/search");
    url.searchParams.set("query", query);
    url.searchParams.set("per_page", "40");
    url.searchParams.set("orientation", "landscape");
    const res = await fetch(url, { headers: { Authorization: apiKey } });
    if (!res.ok) return null;
    const body = (await res.json()) as {
      photos?: Array<{ id: number; src: { large2x?: string } }>;
    };
    const photo = body.photos?.find((p) => p.src.large2x && !used.has(p.id));
    const src = photo?.src.large2x;
    if (!photo || !src) return null;
    const img = await fetch(src);
    if (!img.ok) return null;
    const path = `guides/${key}.jpg`;
    const up = await db.storage
      .from("blog-images")
      .upload(path, await img.arrayBuffer(), { contentType: "image/jpeg", upsert: true });
    if (up.error) return null;
    await db.from("pms_settings").upsert({
      key: "cover_photos_used",
      value: { ids: [...used, photo.id].slice(-5000) },
      updated_at: new Date().toISOString(),
    });
    return path;
  } catch {
    return null;
  }
}

/** Every article with its cover photo (for finding the same photo on two articles). */
async function coversList(db: Db) {
  const r = await db
    .from("blog_posts")
    .select(
      "id, kind, status, published_at, cover_path, cover_url, blog_post_translations(locale, title)",
    )
    .in("status", ["published", "review", "scheduled"])
    .order("published_at", { ascending: true });
  if (r.error) fail(r.error.message);
  const base = process.env["SUPABASE_URL"] ?? "";
  type Row = {
    id: number;
    kind: string;
    status: string;
    published_at: string | null;
    cover_path: string | null;
    cover_url: string | null;
    blog_post_translations: Array<{ locale: string; title: string }>;
  };
  return ((r.data ?? []) as Row[]).map((p) => ({
    id: p.id,
    kind: p.kind,
    status: p.status,
    published_at: p.published_at,
    title:
      (p.blog_post_translations.find((t) => t.locale === "nl") ?? p.blog_post_translations[0])
        ?.title ?? "",
    locales: p.blog_post_translations.map((t) => t.locale),
    image: p.cover_path
      ? `${base}/storage/v1/object/public/blog-images/${p.cover_path}`
      : p.cover_url,
  }));
}

type BlogPostInput = {
  legacy_id: number;
  date: string | null;
  topic: string;
  cover_path: string | null;
  legacy_urls: string[];
  translations: Array<{
    locale: string;
    title: string;
    slug: string;
    excerpt: string | null;
    html: string;
  }>;
};

async function blogUpsert(db: Db, posts: BlogPostInput[]) {
  const up = await db
    .from("blog_posts")
    .upsert(
      posts.map((p) => ({
        legacy_id: p.legacy_id,
        status: "published",
        topic: p.topic,
        cover_path: p.cover_path,
        published_at: p.date ? `${p.date}T09:00:00Z` : null,
        source: "import",
        legacy_urls: p.legacy_urls,
      })),
      { onConflict: "legacy_id" },
    )
    .select("id, legacy_id");
  if (up.error) fail(up.error.message);
  const idOf = new Map(
    (up.data ?? []).map((r: { id: number; legacy_id: number }) => [r.legacy_id, r.id]),
  );

  const rows = posts.flatMap((p) =>
    p.translations.map((t) => ({ post_id: idOf.get(p.legacy_id)!, ...t, origin: "import" })),
  );
  const ids = [...idOf.values()];
  // Keep hand-edited texts; make slugs unique per language.
  const current = await db
    .from("blog_post_translations")
    .select("post_id, locale, locked")
    .in("post_id", ids);
  if (current.error) fail(current.error.message);
  const locked = new Set(
    (current.data ?? [])
      .filter((r: { locked: boolean }) => r.locked)
      .map((r: { post_id: number; locale: string }) => `${r.post_id}:${r.locale}`),
  );
  const taken = await db
    .from("blog_post_translations")
    .select("post_id, locale, slug")
    .in(
      "slug",
      rows.map((r) => r.slug),
    );
  if (taken.error) fail(taken.error.message);
  const owner = new Map(
    (taken.data ?? []).map((r: { post_id: number; locale: string; slug: string }) => [
      `${r.locale}:${r.slug}`,
      r.post_id,
    ]),
  );
  const seen = new Set<string>();
  const fresh = rows
    .filter((r) => !locked.has(`${r.post_id}:${r.locale}`))
    .map((r) => {
      let slug = r.slug;
      const key = () => `${r.locale}:${slug}`;
      const other = owner.get(key());
      if ((other != null && other !== r.post_id) || seen.has(key())) {
        slug = `${r.slug}-${posts.find((p) => idOf.get(p.legacy_id) === r.post_id)!.legacy_id}`;
      }
      seen.add(key());
      return { ...r, slug };
    });
  if (fresh.length) {
    const res = await db
      .from("blog_post_translations")
      .upsert(fresh, { onConflict: "post_id,locale" });
    if (res.error) fail(res.error.message);
  }
  return { posts: ids.length, translations: fresh.length, kept: rows.length - fresh.length };
}
