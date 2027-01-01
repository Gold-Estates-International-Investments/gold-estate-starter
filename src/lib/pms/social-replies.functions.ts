import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** PMS → SEO & Content → Social: "Plaatsen" under a comment (src/lib/pms/social-replies.server.ts). */
export const placeSocialReply = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: { id: number; text: string }) =>
    z
      .object({ id: z.number().int().positive(), text: z.string().trim().min(2).max(1000) })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { assertEditor } = await import("./youtube.server");
    await assertEditor(context.userId);
    const { socialReplyPlace } = await import("./social-comments-run.server");
    return socialReplyPlace(data.id, data.text);
  });
