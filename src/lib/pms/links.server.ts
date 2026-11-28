/**
 * PMS → SEO & Content → Links: is our link still on the partner's page? Opens the page
 * (link_url) and looks for a link to gold-estates.com (db/pms/066).
 */
async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
}

export async function hasOurLink(pageUrl: string): Promise<boolean> {
  const res = await fetch(pageUrl, {
    headers: { "User-Agent": "GoldEstatesLinkCheck/1.0 (+https://gold-estates.com)" },
    redirect: "follow",
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) return false;
  const html = (await res.text()).slice(0, 3_000_000);
  return /href=["']https?:\/\/(www\.)?gold-estates\.com/i.test(html);
}

/** Checks the prospects with a link (one id, or all with status "online"). */
export async function checkLinks(id?: number) {
  const db = await admin();
  let q = db.from("link_prospects").select("id, link_url").not("link_url", "is", null);
  q = id ? q.eq("id", id) : q.eq("status", "online");
  const { data, error } = await q.limit(200);
  if (error) throw new Error(error.message);
  let ok = 0;
  let gone = 0;
  for (const row of (data ?? []) as Array<{ id: number; link_url: string }>) {
    let found = false;
    try {
      found = await hasOurLink(row.link_url);
    } catch {
      found = false;
    }
    if (found) ok++;
    else gone++;
    await db
      .from("link_prospects")
      .update({ link_ok: found, link_checked_at: new Date().toISOString() })
      .eq("id", row.id);
  }
  return { checked: (data ?? []).length, ok, gone };
}
