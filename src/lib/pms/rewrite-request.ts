import { db } from "./db";
import { startRewriteNow } from "./rewrite.functions";

/** Max. homes per hand-picked request (one batch; keeps the cost visible). */
export const MAX_PICK = 200;

/**
 * Finds properties by what someone pastes: new references (GE_…), old references, or IDs,
 * separated by spaces, commas, semicolons or new lines.
 */
export async function resolveProperties(input: string) {
  const tokens = [
    ...new Set(
      input
        .split(/[\s,;]+/)
        .map((t) => t.trim())
        .filter(Boolean),
    ),
  ].slice(0, MAX_PICK);
  if (!tokens.length) return { found: [], missing: [] };
  const ids = tokens.filter((t) => /^\d+$/.test(t));
  const refs = tokens.filter((t) => /^[\w.-]+$/.test(t));
  const list = (xs: string[]) => xs.map((x) => `"${x}"`).join(",");
  const or = [
    refs.length && `reference.in.(${list(refs)})`,
    refs.length && `legacy_reference.in.(${list(refs)})`,
    ids.length && `id.in.(${ids.join(",")})`,
  ]
    .filter(Boolean)
    .join(",");
  const { data, error } = await db
    .from("properties")
    .select("id, reference, legacy_reference, town, source")
    .or(or)
    .limit(MAX_PICK);
  if (error) throw error;
  const rows = (data ?? []) as Array<{
    id: number;
    reference: string;
    legacy_reference: string | null;
    town: string | null;
    source: string;
  }>;
  const hit = (t: string) =>
    rows.some(
      (r) =>
        r.reference?.toLowerCase() === t.toLowerCase() ||
        r.legacy_reference?.toLowerCase() === t.toLowerCase() ||
        String(r.id) === t,
    );
  return { found: rows, missing: tokens.filter((t) => !hit(t)) };
}

/**
 * Asks for these homes to be rewritten now (also when they already have an AI text).
 * Texts that were saved by hand stay locked and are not overwritten.
 */
export async function requestRewrite(ids: number[], userId: string | undefined) {
  const prev = await db
    .from("pms_settings")
    .select("value")
    .eq("key", "rewrite_request")
    .maybeSingle();
  if (prev.error) throw prev.error;
  const old = (prev.data?.value ?? null) as { limit?: number; ids?: number[] } | null;
  // Add to a pick that has not started yet; a pilot request is replaced by the pick.
  const all = [...new Set([...(old?.ids ?? []), ...ids])].slice(0, MAX_PICK);
  const res = await db.from("pms_settings").upsert({
    key: "rewrite_request",
    value: { limit: all.length, ids: all, requested_at: new Date().toISOString() },
    updated_by: userId,
    updated_at: new Date().toISOString(),
  });
  if (res.error) throw res.error;
  const r = await startRewriteNow();
  if (!r.started)
    return `${all.length} panden aangevraagd. Ze worden vannacht herschreven (direct starten kan zodra GITHUB_DISPATCH_TOKEN in AI Studio staat).`;
  return `${all.length} ${all.length === 1 ? "pand wordt" : "panden worden"} nu herschreven (${r.target}). Volg de voortgang op de pagina Teksten.`;
}
