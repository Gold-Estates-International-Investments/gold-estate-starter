/**
 * YouTube texts for a home (PMS → pand → YouTube): Claude writes the title, the opening
 * sentences, tags and hashtags in six languages, once per home; stored in property_youtube
 * (db/pms/059). Figures, link and contact are added by src/lib/youtube.ts from the PMS data.
 * Secret read at call time: ANTHROPIC_API_KEY (AI Studio → Secrets).
 */
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod/v4";
import { YT_LANGS, ytFigures, type YtFacts, type YtLang, type YtTexts } from "@/lib/youtube";
import { userAccess } from "./access.server";

const MODEL = "claude-opus-5-5";

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  // property_youtube (db/pms/059) is newer than the generated database types.
  return supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
}

export async function assertEditor(userId: string) {
  const { roles, active } = await userAccess(userId);
  if (!active || !roles.some((r) => r === "admin" || r === "employee"))
    throw new Error("Alleen beheerders en medewerkers kunnen dit.");
}

export interface YtData {
  facts: YtFacts;
  texts: Partial<Record<YtLang, YtTexts & { generated_at: string }>>;
  /** Claude can write (the ANTHROPIC_API_KEY secret is set). */
  canWrite: boolean;
}

const html = (s: string | null | undefined) =>
  (s ?? "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

async function loadFacts(propertyId: number) {
  const db = await admin();
  const { data, error } = await db
    .from("properties")
    .select(
      "reference, price, built_m2, bedrooms, bathrooms, terrace_m2, solarium_m2, pool, distance_beach_m, town, area, region, province, country_code, condition, project_id, property_types(code, name_i18n), projects(name), property_translations(locale, title, description)",
    )
    .eq("id", propertyId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Pand niet gevonden.");
  const p = data as unknown as {
    reference: string;
    price: number | null;
    built_m2: number | null;
    bedrooms: number | null;
    bathrooms: number | null;
    terrace_m2: number | null;
    solarium_m2: number | null;
    pool: string | null;
    distance_beach_m: number | null;
    town: string | null;
    area: string | null;
    region: string | null;
    province: string | null;
    country_code: string | null;
    condition: string | null;
    property_types: { code: string; name_i18n: Record<string, string> } | null;
    projects: { name: string } | null;
    property_translations: Array<{
      locale: string;
      title: string | null;
      description: string | null;
    }>;
  };
  const titles: Record<string, string> = {};
  for (const t of p.property_translations) if (t.title) titles[t.locale] = t.title;
  // The page's fixed address (db/pms/089).
  const url = await (db as unknown as import("@supabase/supabase-js").SupabaseClient)
    .from("property_urls")
    .select("slugs")
    .eq("property_id", propertyId)
    .maybeSingle();
  const urlSlugs = (url.data as { slugs: Record<string, string> } | null)?.slugs;
  const facts: YtFacts = {
    reference: p.reference,
    price: p.price == null ? null : Number(p.price),
    built_m2: p.built_m2 == null ? null : Number(p.built_m2),
    bedrooms: p.bedrooms,
    bathrooms: p.bathrooms,
    terrace_m2: p.terrace_m2 == null ? null : Number(p.terrace_m2),
    solarium_m2: p.solarium_m2 == null ? null : Number(p.solarium_m2),
    pool: p.pool,
    distance_beach_m: p.distance_beach_m == null ? null : Number(p.distance_beach_m),
    town: p.town,
    region: p.region,
    country_code: p.country_code,
    titles,
    ...(urlSlugs ? { urlSlugs } : {}),
  };
  const text =
    p.property_translations.find((t) => t.locale === "nl-be" && t.description) ??
    p.property_translations.find((t) => t.locale === "en" && t.description) ??
    p.property_translations.find((t) => t.description);
  return {
    facts,
    extra: {
      type: p.property_types?.name_i18n?.["en"] ?? p.property_types?.code ?? null,
      condition: p.condition,
      area: p.area,
      province: p.province,
      project: p.projects?.name ?? null,
      title: titles["nl-be"] ?? titles["en"] ?? null,
      description: html(text?.description).slice(0, 6000),
    },
  };
}

export async function youtubeData(propertyId: number): Promise<YtData> {
  const db = await admin();
  const [{ facts }, rows] = await Promise.all([
    loadFacts(propertyId),
    db.from("property_youtube").select("*").eq("property_id", propertyId),
  ]);
  if (rows.error && !/property_youtube/.test(rows.error.message))
    throw new Error(rows.error.message);
  const texts: YtData["texts"] = {};
  for (const r of (rows.data ?? []) as Array<YtTexts & { locale: YtLang; generated_at: string }>)
    texts[r.locale] = {
      title: r.title,
      intro: r.intro,
      tags: r.tags,
      hashtags: r.hashtags,
      generated_at: r.generated_at,
    };
  return { facts, texts, canWrite: Boolean(process.env["ANTHROPIC_API_KEY"]) };
}

const LangTexts = z.object({
  title: z.string(),
  intro: z.string(),
  tags: z.array(z.string()),
  hashtags: z.array(z.string()),
});
const Output = z.object({
  nl: LangTexts,
  fr: LangTexts,
  en: LangTexts,
  de: LangTexts,
  es: LangTexts,
  pl: LangTexts,
});

const SYSTEM = `You write YouTube texts for property videos of Gold Estates, an agency that sells homes in Spain and Dubai to buyers from Belgium, the Netherlands, France, Germany, Spain and Poland.

For each language (nl = Dutch as spoken in Flanders, fr, en, de, es, pl) write:
- title: at most 90 characters. Pattern: type with its strongest feature, "in" the town | project or name with unit number when known | Gold Estates. Example (nl): "Penthouse met zeezicht in Villajoyosa | Pure Sea 3.07 | Gold Estates".
- intro: two or three sentences that make people want to watch and visit: what the home is, where it is, what makes it special. Plain text, no emoji, no hashtags, no list.
- tags: 10 to 15 search terms in that language: town, region (e.g. Costa Blanca), type of home, "new build Spain"/"property Spain" style terms in that language, the project name when known.
- hashtags: 3 to 5, each starting with #, without spaces (e.g. #Villajoyosa #CostaBlanca #NieuwbouwSpanje).

Rules:
- Use only facts given to you. Never write a price, size, number of rooms, distance or other figure: the figures are added below your text automatically.
- Never invent features. Never mention a commission, discounts or promotions, and never name other agencies.
- Natural, warm and professional; no exaggeration beyond what the source text itself says.`;

export async function generateYoutube(propertyId: number, userId: string): Promise<YtData> {
  const key = process.env["ANTHROPIC_API_KEY"];
  if (!key)
    throw new Error(
      "Claude is nog niet gekoppeld aan de website: voeg het geheim ANTHROPIC_API_KEY toe in AI Studio → Secrets.",
    );
  const { facts, extra } = await loadFacts(propertyId);
  const client = new Anthropic({ apiKey: key });
  const response = await client.messages.parse({
    model: MODEL,
    max_tokens: 8000,
    system: SYSTEM,
    output_config: { effort: "low", format: zodOutputFormat(Output) },
    messages: [
      {
        role: "user",
        content:
          `HOME (facts from the PMS):\n${JSON.stringify(
            {
              reference: facts.reference,
              type: extra.type,
              condition: extra.condition,
              project: extra.project,
              town: facts.town,
              area: extra.area,
              province: extra.province,
              region: facts.region,
              country: facts.country_code,
              key_figures_shown_below_your_text: ytFigures("en", facts),
              website_title: extra.title,
            },
            null,
            1,
          )}\n\n` +
          `WEBSITE DESCRIPTION (for facts only, do not copy):\n${extra.description || "-"}`,
      },
    ],
  });
  if (response.stop_reason === "refusal") throw new Error("Claude weigerde deze tekst.");
  const out = response.parsed_output;
  if (!out) throw new Error("Claude gaf geen bruikbaar antwoord; probeer opnieuw.");

  const db = await admin();
  const now = new Date().toISOString();
  const rows = YT_LANGS.map((locale) => {
    const t = out[locale];
    return {
      property_id: propertyId,
      locale,
      title: t.title.replace(/\s+/g, " ").trim().slice(0, 100),
      intro: t.intro.trim(),
      tags: t.tags
        .map((x) => x.trim())
        .filter(Boolean)
        .slice(0, 20),
      hashtags: t.hashtags
        .map((h) => `#${h.replace(/^#+/, "").replace(/[^\p{L}\p{N}_]/gu, "")}`)
        .filter((h) => h.length > 2)
        .slice(0, 5),
      model: MODEL,
      generated_at: now,
      generated_by: userId,
    };
  });
  const { error } = await db.from("property_youtube").upsert(rows);
  if (error)
    throw new Error(
      /property_youtube/.test(error.message)
        ? "De tabel voor YouTube-teksten bestaat nog niet: voer eerst db/pms/059_property_youtube.sql uit."
        : error.message,
    );
  return youtubeData(propertyId);
}
