/**
 * Guide pages per place (Bruno, 14 Dec 2026; db/pms/098). The nightly script
 * scripts/pms-import/place-pages.mjs asks for a few places (place_candidates), reads each
 * one's own website, writes the page and checks it, then reports back (place_save): live, or
 * refused with the reason. A few per night, so the site grows gradually.
 */
import { RUBRICS } from "@/lib/rubrics";

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
}
const fail = (m: string): never => {
  throw new Error(m);
};

export const slugify = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " y ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "") || "adres";

/** The next places to write: towns with the most homes first, places with a photo first. */
export async function placeCandidates(count: number) {
  const db = await admin();
  const { partnerTowns } = await import("./partners.server");
  const towns = await partnerTowns(5);
  const rank = new Map(towns.map((t, i) => [t.town.toLowerCase(), i]));
  const r = await db
    .from("link_prospects")
    .select(
      "id, name, url, kind, place_type, page_town, page_region, page_address, page_postcode, page_phone, lat, lng, image_url, guide_written_at",
    )
    // New places, and places refused only because their site did not answer (the first test,
    // before "later" existed).
    .or("guide_status.eq.nieuw,and(guide_status.eq.afgekeurd,guide_note.like.website*)")
    .neq("status", "afgewezen")
    .not("url", "is", null)
    .not("lat", "is", null)
    .not("page_town", "is", null)
    .limit(3000);
  if (r.error) fail(r.error.message);
  type Row = {
    id: number;
    name: string;
    url: string;
    kind: string | null;
    place_type: string | null;
    page_town: string;
    page_region: string | null;
    page_address: string | null;
    page_postcode: string | null;
    page_phone: string | null;
    lat: number;
    lng: number;
    image_url: string | null;
    guide_written_at: string | null;
  };
  // A place whose site did not answer is tried again after two weeks.
  const retry = Date.now() - 14 * 86400e3;
  const rubricOf = (p: Row) =>
    p.kind === "notaris" || p.kind === "advocaat"
      ? p.kind
      : RUBRICS.find((k) => k === p.place_type);
  const list = ((r.data ?? []) as Row[])
    .map((p) => ({ ...p, rubric: rubricOf(p) }))
    .filter((p) => p.rubric && rank.has(p.page_town.toLowerCase()))
    .filter((p) => !p.guide_written_at || Date.parse(p.guide_written_at) < retry)
    // Spread over the towns: at most two per town per night, biggest towns first.
    .sort(
      (a, b) =>
        Number(!!b.image_url) - Number(!!a.image_url) ||
        rank.get(a.page_town.toLowerCase())! - rank.get(b.page_town.toLowerCase())!,
    );
  const perTown = new Map<string, number>();
  const out: Array<Row & { rubric: string; homes: number }> = [];
  for (const p of list) {
    const k = p.page_town.toLowerCase();
    if ((perTown.get(k) ?? 0) >= 2) continue;
    perTown.set(k, (perTown.get(k) ?? 0) + 1);
    out.push({ ...p, rubric: p.rubric!, homes: towns[rank.get(k)!]?.homes ?? 0 });
    if (out.length >= count) break;
  }
  return { places: out, waiting: list.length };
}

export interface PlaceSave {
  id: number;
  /** later: the site did not answer or said too little; tried again in two weeks. */
  status: "live" | "afgekeurd" | "later";
  note?: string | undefined;
  page?: Record<string, unknown> | undefined;
  imageUrl?: string | undefined;
  imageCredit?: string | undefined;
  imagePage?: string | undefined;
  /** "google" (refreshed every 25 days) or "wikimedia". */
  imageSource?: "google" | "wikimedia" | undefined;
  googlePlaceId?: string | undefined;
}

/** Stores a written page (live) or the reason it was refused. */
export async function placeSave(items: PlaceSave[]) {
  const db = await admin();
  let live = 0;
  let refused = 0;
  for (const it of items) {
    const cur = await db
      .from("link_prospects")
      .select("id, name, page_town, place_type, kind, guide_slug, image_url")
      .eq("id", it.id)
      .single();
    if (cur.error) fail(cur.error.message);
    const row = cur.data as {
      name: string;
      page_town: string;
      place_type: string | null;
      kind: string | null;
      guide_slug: string | null;
      image_url: string | null;
    };
    if (it.status === "later") {
      const u = await db
        .from("link_prospects")
        .update({
          guide_status: "nieuw",
          guide_note: (it.note ?? "").slice(0, 500),
          guide_written_at: new Date().toISOString(),
        } as never)
        .eq("id", it.id);
      if (u.error) fail(u.error.message);
      continue;
    }
    if (it.status === "afgekeurd") {
      const u = await db
        .from("link_prospects")
        .update({ guide_status: "afgekeurd", guide_note: (it.note ?? "").slice(0, 500) } as never)
        .eq("id", it.id);
      if (u.error) fail(u.error.message);
      refused++;
      continue;
    }
    // A free address word, unique within the town and kind.
    let slug = row.guide_slug ?? slugify(row.name);
    if (!row.guide_slug) {
      const same = await db
        .from("link_prospects")
        .select("guide_slug")
        .ilike("page_town", row.page_town)
        .like("guide_slug", `${slug}%`);
      const taken = new Set(
        ((same.data ?? []) as Array<{ guide_slug: string }>).map((x) => x.guide_slug),
      );
      for (let n = 2; taken.has(slug); n++) slug = `${slugify(row.name).slice(0, 56)}-${n}`;
    }
    const u = await db
      .from("link_prospects")
      .update({
        guide_status: "live",
        guide_slug: slug,
        guide_page: it.page,
        guide_note: null,
        guide_written_at: new Date().toISOString(),
        ...(it.imageUrl && !row.image_url
          ? {
              image_url: it.imageUrl,
              image_credit: it.imageCredit,
              image_page: it.imagePage,
              image_source: it.imageSource ?? "wikimedia",
              image_fetched_at: new Date().toISOString(),
            }
          : {}),
        ...(it.googlePlaceId ? { google_place_id: it.googlePlaceId } : {}),
      } as never)
      .eq("id", it.id);
    if (u.error) fail(u.error.message);
    live++;
  }
  return { live, refused };
}

/** For the daily report and the dashboard: how far the guide pages are. */
export async function placeCounts() {
  const db = await admin();
  const count = async (status: string) =>
    (
      await db
        .from("link_prospects")
        .select("id", { count: "exact", head: true })
        .eq("guide_status", status)
    ).count ?? 0;
  const [live, refused, waiting] = await Promise.all([
    count("live"),
    count("afgekeurd"),
    count("nieuw"),
  ]);
  return { live, refused, waiting };
}

/**
 * Photos to (re)fetch from Google Places: live pages without a photo, and Google photos older
 * than 25 days (Google allows keeping the photo address and author at most 30 days).
 */
export async function placePhotosDue(max: number) {
  const db = await admin();
  const old = new Date(Date.now() - 25 * 86400e3).toISOString();
  const r = await db
    .from("link_prospects")
    .select("id, name, page_town, lat, lng, google_place_id, image_source")
    .eq("guide_status", "live")
    .or(`image_url.is.null,and(image_source.eq.google,image_fetched_at.lt.${old})`)
    .limit(max);
  if (r.error) fail(r.error.message);
  return { places: r.data ?? [] };
}

export interface PhotoSave {
  id: number;
  googlePlaceId?: string | undefined;
  imageUrl: string | null;
  imageCredit?: string | undefined;
  imagePage?: string | undefined;
}

/** Stores fetched Google photos; null removes an expired Google photo that is gone. */
export async function placePhotosSave(items: PhotoSave[]) {
  const db = await admin();
  let saved = 0;
  for (const it of items) {
    const u = await db
      .from("link_prospects")
      .update(
        (it.imageUrl
          ? {
              image_url: it.imageUrl,
              image_credit: it.imageCredit ?? null,
              image_page: it.imagePage ?? null,
              image_source: "google",
              image_fetched_at: new Date().toISOString(),
              ...(it.googlePlaceId ? { google_place_id: it.googlePlaceId } : {}),
            }
          : { image_fetched_at: new Date().toISOString() }) as never,
      )
      .eq("id", it.id);
    if (u.error) fail(u.error.message);
    saved++;
  }
  // An expired Google photo without a new one is not kept (30-day rule).
  const old = new Date(Date.now() - 30 * 86400e3).toISOString();
  await db
    .from("link_prospects")
    .update({ image_url: null, image_credit: null, image_page: null, image_source: null } as never)
    .eq("image_source", "google")
    .lt("image_fetched_at", old);
  return { saved };
}
