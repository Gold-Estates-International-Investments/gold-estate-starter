import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { PageBoost } from "./page-boost.server";

/** The approved "Top 3" addition for a page (db/pms/081), or null. */
export const getPageBoost = createServerFn({ method: "GET" })
  .validator((data: { path: string }) => z.object({ path: z.string().max(400) }).parse(data))
  .handler(async ({ data }): Promise<PageBoost | null> => {
    const { pageBoostFor } = await import("./page-boost.server");
    return pageBoostFor(data.path);
  });
