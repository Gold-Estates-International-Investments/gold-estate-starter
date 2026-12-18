/**
 * PMS → Feeds: copy the Dubai photos from Alnair into our own storage (logic in
 * ./alnair-photos.server.ts). Admins and the "feeds" right only.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function assertFeeds(userId: string) {
  const { assertPermission } = await import("./access.server");
  await assertPermission(userId, "feeds", "Je hebt geen rechten op de feeds.");
}

export const alnairPhotosLeft = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertFeeds(context.userId);
    const { countAlnairPhotos } = await import("./alnair-photos.server");
    return { left: await countAlnairPhotos() };
  });

export const alnairPhotosCopy = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data) =>
    z
      .object({
        after: z.number().int().min(0),
        afterProject: z.number().int().min(0),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    await assertFeeds(context.userId);
    const { copyAlnairBatch } = await import("./alnair-photos.server");
    // Small batches: each photo is a download and an upload, and a request may not run long.
    return copyAlnairBatch(data.after, data.afterProject, 8);
  });
