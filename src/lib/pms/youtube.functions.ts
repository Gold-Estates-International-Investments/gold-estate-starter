/** Server functions for the YouTube block of a home in the PMS (src/components/pms/youtube-panel). */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertStaff } from "./security.server";
import { assertEditor, generateYoutube, youtubeData } from "./youtube.server";

const input = (data: { propertyId: number }) =>
  z.object({ propertyId: z.number().int().positive() }).parse(data);

export const getYoutubeTexts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator(input)
  .handler(async ({ data, context }) => {
    await assertStaff(context.userId);
    return youtubeData(data.propertyId);
  });

/** Claude writes (again) the texts in all six languages; stored for this home. */
export const writeYoutubeTexts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(input)
  .handler(async ({ data, context }) => {
    await assertEditor(context.userId);
    return generateYoutube(data.propertyId, context.userId);
  });
