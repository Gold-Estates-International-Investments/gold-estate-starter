import { createFileRoute } from "@tanstack/react-router";
import { isAuthorized } from "@/lib/pms/import.server";

/**
 * /api/pms/campaign-video — for the night render of the campaign videos
 * (.github/workflows/campaign-videos.yml, scripts/campaign-videos/render.mjs).
 * Bearer IMPORT_TOKEN, like /api/pms/import.
 *
 *   GET  ?slug=costa-blanca-noord   the campaign preview (homes, variants, places) as JSON
 *   PUT  ?name=<slug>/<date>/<file>.mp4   stores one rendered MP4 (raw body) in the public
 *        bucket "campaign-videos" and returns its public URL, which Meta fetches when the
 *        video is added to the ad account.
 */
const BUCKET = "campaign-videos";
const NAME = /^[a-z0-9-]{1,60}\/\d{4}-\d{2}-\d{2}\/[a-z0-9-]{1,80}\.(mp4|json)$/;
const MAX = 60 * 1024 * 1024;

async function db() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
}

export const Route = createFileRoute("/api/pms/campaign-video")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (!isAuthorized(request.headers.get("authorization")))
          return Response.json({ error: "Unauthorized" }, { status: 401 });
        const slug = new URL(request.url).searchParams.get("slug") ?? "";
        const { campaignPreview } = await import("@/lib/questionnaire.server");
        const { questionnaireBySlug } = await import("@/data/questionnaires");
        const preview = await campaignPreview(slug);
        const q = questionnaireBySlug(slug);
        if (!preview || !q) return Response.json({ error: "Unknown slug" }, { status: 404 });
        return Response.json({ region: q.regionName, ...preview });
      },
      PUT: async ({ request }) => {
        if (!isAuthorized(request.headers.get("authorization")))
          return Response.json({ error: "Unauthorized" }, { status: 401 });
        const name = new URL(request.url).searchParams.get("name") ?? "";
        if (!NAME.test(name)) return Response.json({ error: "Bad name" }, { status: 400 });
        const bytes = new Uint8Array(await request.arrayBuffer());
        if (!bytes.length || bytes.length > MAX)
          return Response.json({ error: "Bad size" }, { status: 400 });
        const json = name.endsWith(".json");
        // An MP4 starts with an "ftyp" box at byte 4.
        if (!json && String.fromCharCode(...bytes.slice(4, 8)) !== "ftyp")
          return Response.json({ error: "Not an MP4" }, { status: 400 });
        const client = await db();
        const { data: bucket } = await client.storage.getBucket(BUCKET);
        if (!bucket) {
          const made = await client.storage.createBucket(BUCKET, {
            public: true,
            fileSizeLimit: MAX,
            allowedMimeTypes: ["video/mp4", "application/json"],
          });
          if (made.error && !/exists/i.test(made.error.message))
            return Response.json({ error: made.error.message }, { status: 500 });
        }
        const up = await client.storage.from(BUCKET).upload(name, bytes, {
          contentType: json ? "application/json" : "video/mp4",
          cacheControl: "31536000",
          upsert: true,
        });
        if (up.error) return Response.json({ error: up.error.message }, { status: 500 });
        const url = client.storage.from(BUCKET).getPublicUrl(name).data.publicUrl;
        return Response.json({ ok: true, url, bytes: bytes.length });
      },
    },
  },
});
