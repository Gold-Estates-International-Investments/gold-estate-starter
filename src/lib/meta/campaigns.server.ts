/**
 * Draft campaign + ad set + ad from a home in the PMS (docs/meta-ads.md §1). Everything is
 * created PAUSED through graph.server.ts (which enforces the rules) and saved in meta_drafts
 * for review. The PMS never switches a draft on: that happens after a human says yes.
 */
import { propertyHref } from "@/lib/property-urls.server";
import { siteUrl } from "@/lib/site-url.server";
import { PMS_URL_TAGS } from "./attribution";
import { destinationSpec, whatsappGreeting, type Destination } from "./destinations";
import { metaConfig } from "./config.server";
import {
  createAd,
  createAdSet,
  createCampaign,
  createCreative,
  updateObject,
} from "./graph.server";
import {
  OBJECTIVE,
  SPECIAL_AD_CATEGORY,
  SPECIAL_AD_COUNTRIES,
  campaignName,
  euroToCents,
  housingTargeting,
  typePlural,
} from "./rules";

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
}

interface PropertyForAd {
  id: number;
  reference: string;
  price: number | null;
  town: string | null;
  province: string | null;
  bedrooms: number | null;
  property_types: { code: string; name_i18n: Record<string, string> } | null;
  property_translations: Array<{
    locale: string;
    title: string | null;
    description: string | null;
  }>;
  property_images: Array<{
    position: number;
    source_url: string | null;
    storage_path: string | null;
    hidden?: boolean | null;
  }>;
}

async function loadProperty(id: number): Promise<PropertyForAd> {
  const db = await admin();
  const { data, error } = await db
    .from("properties")
    .select(
      "id, reference, price, town, province, bedrooms, property_types(code, name_i18n), property_translations(locale, title, description), property_images(position, source_url, storage_path, hidden)",
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Pand niet gevonden.");
  return data as unknown as PropertyForAd;
}

const firstSentences = (text: string, max = 300) => {
  const plain = text
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (plain.length <= max) return plain;
  const cut = plain.slice(0, max);
  const end = cut.lastIndexOf(". ");
  return end > 80 ? cut.slice(0, end + 1) : `${cut.replace(/\s+\S*$/, "")}…`;
};

/** What the form in the PMS starts with: name, texts, link and photo, all editable. */
export async function draftDefaults(propertyId: number) {
  const p = await loadProperty(propertyId);
  const t =
    p.property_translations.find((x) => x.locale === "nl-be") ??
    p.property_translations.find((x) => x.locale === "nl") ??
    p.property_translations[0];
  const typeName = p.property_types?.name_i18n?.["en"] ?? p.property_types?.code ?? null;
  const db = await admin();
  const img = [...p.property_images]
    .filter((i) => !i.hidden)
    .sort((a, b) => a.position - b.position)[0];
  const image = img?.storage_path
    ? db.storage.from("property-images").getPublicUrl(img.storage_path).data.publicUrl
    : (img?.source_url ?? null);
  return {
    name: campaignName({
      price: p.price,
      typePlural: typePlural(typeName),
      town: p.town,
      province: p.province,
    }),
    headline: (t?.title ?? p.reference).slice(0, 80),
    primaryText: t?.description
      ? `${firstSentences(t.description)}\n\nBekijk alle foto's en vraag vrijblijvend info aan.`
      : "Bekijk alle foto's en vraag vrijblijvend info aan.",
    link: `${siteUrl()}${await propertyHref("nl-be", p.reference)}`,
    whatsappText: whatsappGreeting(p.reference, p.town),
    image,
    reference: p.reference,
  };
}

export interface DraftInput {
  propertyId: number;
  dailyBudgetEuro: number;
  destination: Destination;
  leadFormId?: string | undefined;
  /** WhatsApp: the opening message typed in the visitor's WhatsApp (with the home's reference). */
  whatsappText?: string | undefined;
  suffix?: string | undefined;
  headline: string;
  primaryText: string;
}

/** Creates campaign → ad set → creative → ad, all PAUSED, and saves the draft. */
export async function createDraftFromProperty(input: DraftInput, userId: string) {
  const cents = euroToCents(input.dailyBudgetEuro); // throws above € 50
  const d = await draftDefaults(input.propertyId);
  const c = metaConfig();
  // Throws on a missing lead form ID or WhatsApp opening message, before anything is made.
  const spec = destinationSpec({
    destination: input.destination,
    pageId: c.pageId,
    datasetId: c.datasetId,
    link: d.link,
    leadFormId: input.leadFormId,
    whatsappText: input.whatsappText ?? d.whatsappText,
  });
  const name = input.suffix?.trim()
    ? `${d.name} - ${input.suffix.trim().replace(/[[\]]/g, "")}`
    : d.name;
  const db = await admin();
  const row = {
    property_id: input.propertyId,
    name,
    daily_budget_cents: cents,
    destination: input.destination,
    lead_form_id: input.destination === "form" ? input.leadFormId : null,
    // Only for WhatsApp drafts, so the other two keep working before db/pms/087.
    ...(input.destination === "whatsapp"
      ? { whatsapp_text: input.whatsappText ?? d.whatsappText }
      : {}),
    headline: input.headline,
    primary_text: input.primaryText,
    link_url: d.link,
    image_url: d.image,
    created_by: userId,
    demo: c.demo,
  };
  const ids: Record<string, string> = {};
  try {
    const campaign = await createCampaign({
      name,
      objective: OBJECTIVE,
      status: "PAUSED",
      buying_type: "AUCTION",
      special_ad_categories: [SPECIAL_AD_CATEGORY],
      special_ad_category_country: [...SPECIAL_AD_COUNTRIES],
      // Budget on the ad set, not shared across ad sets.
      is_adset_budget_sharing_enabled: false,
    });
    ids["meta_campaign_id"] = campaign.id;
    const adset = await createAdSet({
      _campaign_name: name,
      name: `${name} - BE+NL`,
      campaign_id: campaign.id,
      status: "PAUSED",
      daily_budget: cents,
      billing_event: "IMPRESSIONS",
      bid_strategy: "LOWEST_COST_WITHOUT_CAP",
      ...spec.adset,
      targeting: housingTargeting(),
    });
    ids["meta_adset_id"] = adset.id;
    const creative = await createCreative({
      name: `${name} - creative`,
      object_story_spec: {
        page_id: c.pageId,
        ...(c.instagramId ? { instagram_user_id: c.instagramId } : {}),
        link_data: {
          link: d.link,
          message: input.primaryText,
          name: input.headline,
          ...(d.image ? { picture: d.image } : {}),
          call_to_action: spec.callToAction,
        },
      },
      ...spec.extraCreative,
      // URL tags only matter for visits to the site; harmless on the other destinations.
      url_tags: PMS_URL_TAGS,
    });
    ids["meta_creative_id"] = creative.id;
    const ad = await createAd({
      _campaign_name: name,
      name: `${name} - advertentie`,
      adset_id: adset.id,
      status: "PAUSED",
      creative: { creative_id: creative.id },
    });
    ids["meta_ad_id"] = ad.id;
    const { data, error } = await db
      .from("meta_drafts")
      .insert({ ...row, ...ids, status: c.demo ? "demo" : "created" })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return { ok: true as const, id: (data as { id: number }).id, demo: c.demo, ...ids };
  } catch (err) {
    const message = String((err as Error)?.message ?? err).slice(0, 500);
    // Half-made drafts are kept (paused) so nothing gets lost or made twice unknowingly.
    await db.from("meta_drafts").insert({ ...row, ...ids, status: "failed", error: message });
    return { ok: false as const, error: message, ...ids };
  }
}

/** Pause the campaign of a PMS draft (allowed: [PMS] name, not protected, status PAUSED only). */
export async function pauseDraft(draftId: number) {
  const db = await admin();
  const { data, error } = await db
    .from("meta_drafts")
    .select("id, name, meta_campaign_id")
    .eq("id", draftId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  const draft = data as { id: number; name: string; meta_campaign_id: string | null } | null;
  if (!draft?.meta_campaign_id) throw new Error("Concept zonder campagne.");
  const r = await updateObject("campaign", draft.meta_campaign_id, {
    _campaign_name: draft.name,
    status: "PAUSED",
  });
  await db.from("meta_drafts").update({ status: "paused" }).eq("id", draftId);
  return r;
}
