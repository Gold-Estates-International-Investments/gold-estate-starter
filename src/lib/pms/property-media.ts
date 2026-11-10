import { db } from "./db";

export interface PropertyImage {
  id: number;
  position: number;
  source_url: string | null;
  storage_path: string | null;
  /** Feed photo removed in the PMS (db/pms/011_nearby.sql). */
  hidden?: boolean;
}

/** Public URL of a property photo: the copy in Cloud Storage if there is one, else the source. */
export function imageUrl(
  img: Pick<PropertyImage, "source_url" | "storage_path"> | null | undefined,
) {
  if (!img) return null;
  if (img.storage_path)
    return db.storage.from("property-images").getPublicUrl(img.storage_path).data.publicUrl;
  return img.source_url;
}

/** Type name in English (types come from the feeds in several languages). */
export function typeLabel(
  t: { code: string; name_i18n: Record<string, string> } | null | undefined,
) {
  if (!t) return null;
  return t.name_i18n?.["en"] ?? t.code;
}
