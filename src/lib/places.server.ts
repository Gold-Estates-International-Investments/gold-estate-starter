/** The places of the website's homes (db/pms/057 site_places), kept 10 minutes in memory. */
import { rpc } from "./listings.server";
import { buildIndex, type PlaceIndex, type PlaceRow } from "./places";

let cached: { at: number; index: PlaceIndex | null } | null = null;
let pending: Promise<PlaceIndex | null> | null = null;

/** null before db/pms/057 or when the database does not answer (search works as before). */
export async function placeIndex(): Promise<PlaceIndex | null> {
  if (cached && Date.now() - cached.at < 10 * 60_000) return cached.index;
  pending ??= rpc<PlaceRow[]>("site_places")
    .then((rows) => buildIndex(rows))
    .catch((err) => {
      console.error("site_places failed:", err);
      return cached?.index ?? null;
    })
    .then((index) => {
      // A failure is tried again after a minute, not ten.
      cached = { at: index ? Date.now() : Date.now() - 9 * 60_000, index };
      pending = null;
      return index;
    });
  const { awaitShared } = await import("./shared-promise.server");
  return awaitShared(pending, async () => {
    pending = null;
    return placeIndex();
  });
}
