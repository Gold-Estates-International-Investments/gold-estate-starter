/**
 * The newest Instagram posts that are online, for the page behind the bio link
 * (src/lib/bio-page.ts). The social planner (db/pms/073) fills social_posts every night, so the
 * page follows the posts by itself; nothing has to be changed in Instagram.
 */
import { ownLink, type BioPost } from "./bio-page";

const SHOWN = 4;

export async function bioPosts(): Promise<BioPost[]> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const db = supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
  const { data, error } = await db
    .from("social_posts")
    .select("kind, ref, title, link, images")
    .eq("channel", "instagram")
    .eq("voice", "bedrijf")
    .eq("status", "verstuurd")
    .lte("scheduled_at", new Date().toISOString())
    .order("scheduled_at", { ascending: false })
    .limit(SHOWN * 3);
  // The page still has its buttons without the posts.
  if (error) {
    console.error("[bio page]", error.message);
    return [];
  }
  type Row = {
    kind: string;
    ref: string;
    title: string | null;
    link: string | null;
    images: string[] | null;
  };
  const out: BioPost[] = [];
  for (const r of (data ?? []) as Row[])
    if (r.title && ownLink(r.link))
      out.push({ kind: r.kind, title: r.title, link: r.link, image: r.images?.[0] ?? null });
  return out.slice(0, SHOWN);
}
