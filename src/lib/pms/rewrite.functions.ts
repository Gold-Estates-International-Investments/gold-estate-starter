/**
 * Starts the "PMS import" GitHub Action in rewrite mode from the PMS, so the
 * rewrite runs now instead of at night. Needs the Cloud secret
 * GITHUB_DISPATCH_TOKEN: a fine-grained GitHub token for this repository with
 * "Actions: Read and write" permission. Without it, runs start at night.
 */
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAdmin } from "./users.server";

const REPO = "Gold-Estates-International-Investments/gold-estate-starter";
const WORKFLOW = "pms-import.yml";

export const startRewriteNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const token = process.env["GITHUB_DISPATCH_TOKEN"];
    if (!token) {
      return {
        started: false,
        reason: "no-token" as const,
      };
    }
    // The live domain imports into production; every other host (vibepreview) is dev.
    const host = getRequest()?.headers.get("host") ?? "";
    const target = /(^|\.)gold-estates\.com$/i.test(host) ? "prod" : "dev";
    const res = await fetch(
      `https://api.github.com/repos/${REPO}/actions/workflows/${WORKFLOW}/dispatches`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
          "User-Agent": "GoldEstates-PMS",
        },
        body: JSON.stringify({
          ref: "main",
          inputs: { mode: "rewrite", target, rewrite_limit: "", rewrite_wait: "60" },
        }),
      },
    );
    if (res.status !== 204) {
      const text = await res.text();
      throw new Error(`GitHub weigerde de start (${res.status}): ${text.slice(0, 200)}`);
    }
    return { started: true, target };
  });
