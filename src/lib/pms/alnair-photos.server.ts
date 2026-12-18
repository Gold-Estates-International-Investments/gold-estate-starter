/**
 * Copies the Dubai photos that are still on Alnair's servers (files.alnair.ae) into our own
 * storage (bucket property-images), so the Dubai homes keep their photos after the Alnair
 * subscription stops (18 Dec 2026). Runs from PMS → Feeds, a small batch per call, because
 * GitHub Actions are not available. Photos come in at most 1600 px through wsrv.nl (same as
 * scripts/pms-import/shrink.mjs), so no image library is needed on the server.
 * Only the photos of homes that are online (published, not archived): Alnair has ~22,000
 * photos in the PMS, most of projects that are not shown, which would fill the storage.
 */
async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
}

const HOSTS =
  "source_url.ilike.https://files.alnair.ae/%,source_url.ilike.http://files.alnair.ae/%";

export interface AlnairCopyResult {
  copied: number;
  failed: Array<{ id: number; error: string }>;
  /** Cursors: continue after these ids (failed photos are not tried again in this run). */
  after: number;
  afterProject: number;
  /** Photos still on Alnair (not copied yet, including failed ones). */
  left: number;
  done: boolean;
}

async function fetchPhoto(src: string): Promise<{ body: ArrayBuffer; type: string }> {
  const viaWsrv = `https://wsrv.nl/?url=${encodeURIComponent(src)}&w=1600&h=1600&fit=inside&we&output=jpg&q=80`;
  for (const url of [viaWsrv, src]) {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": "GoldEstatesPMS/1.0" },
        signal: AbortSignal.timeout(25_000),
      });
      if (!res.ok) continue;
      const type = res.headers.get("content-type") ?? "image/jpeg";
      if (!type.startsWith("image/")) continue;
      const body = await res.arrayBuffer();
      if (body.byteLength > 500) return { body, type };
    } catch {
      // try the next address
    }
  }
  throw new Error("photo could not be read");
}

const extOf = (type: string) =>
  type.includes("png") ? "png" : type.includes("webp") ? "webp" : "jpg";

export async function countAlnairPhotos(): Promise<number> {
  const db = await admin();
  const a = await db
    .from("property_images")
    .select("id, properties!inner(published, archived_at)", { count: "exact", head: true })
    .is("storage_path", null)
    .or(HOSTS)
    .eq("properties.published", true)
    .is("properties.archived_at", null);
  if (a.error) throw new Error(a.error.message);
  const b = await db
    .from("project_images")
    .select("id", { count: "exact", head: true })
    .is("storage_path", null)
    .or(HOSTS);
  return (a.count ?? 0) + (b.error ? 0 : (b.count ?? 0));
}

export async function copyAlnairBatch(
  after: number,
  afterProject: number,
  limit: number,
): Promise<AlnairCopyResult> {
  const db = await admin();
  const bucket = db.storage.from("property-images");
  const failed: AlnairCopyResult["failed"] = [];
  let copied = 0;

  type Row = { id: number; owner: number; source_url: string; project: boolean };
  const rows: Row[] = [];
  const props = await db
    .from("property_images")
    .select("id, property_id, source_url, properties!inner(published, archived_at)")
    .is("storage_path", null)
    .or(HOSTS)
    .eq("properties.published", true)
    .is("properties.archived_at", null)
    .gt("id", after)
    .order("id")
    .limit(limit);
  if (props.error) throw new Error(props.error.message);
  for (const r of (props.data ?? []) as Array<{
    id: number;
    property_id: number;
    source_url: string;
  }>)
    rows.push({ id: r.id, owner: r.property_id, source_url: r.source_url, project: false });
  if (rows.length < limit) {
    const proj = await db
      .from("project_images")
      .select("id, project_id, source_url")
      .is("storage_path", null)
      .or(HOSTS)
      .gt("id", afterProject)
      .order("id")
      .limit(limit - rows.length);
    for (const r of (proj.data ?? []) as Array<{
      id: number;
      project_id: number;
      source_url: string;
    }>)
      rows.push({ id: r.id, owner: r.project_id, source_url: r.source_url, project: true });
  }

  const propertyIds = new Set<number>();
  await Promise.all(
    rows.map(async (r) => {
      try {
        const photo = await fetchPhoto(r.source_url);
        const path = `${r.project ? `projects/${r.owner}` : r.owner}/alnair-${r.id}.${extOf(photo.type)}`;
        const up = await bucket.upload(path, photo.body, { contentType: photo.type, upsert: true });
        if (up.error) throw new Error(`upload: ${up.error.message}`);
        const res = await db
          .from(r.project ? "project_images" : "property_images")
          .update({ storage_path: path })
          .eq("id", r.id);
        if (res.error) throw new Error(res.error.message);
        if (!r.project) propertyIds.add(r.owner);
        copied++;
      } catch (e) {
        failed.push({ id: r.id, error: e instanceof Error ? e.message : String(e) });
      }
    }),
  );
  // Copied photos stay when an import runs again later (same flag as copy-images.mjs).
  if (propertyIds.size) {
    const flag = await db
      .from("properties")
      .update({ images_custom: true })
      .in("id", [...propertyIds]);
    if (flag.error && !/images_custom/i.test(flag.error.message))
      throw new Error(flag.error.message);
  }

  for (const r of rows) {
    if (r.project) afterProject = Math.max(afterProject, r.id);
    else after = Math.max(after, r.id);
  }
  return {
    copied,
    failed,
    after,
    afterProject,
    left: await countAlnairPhotos(),
    done: rows.length === 0,
  };
}
