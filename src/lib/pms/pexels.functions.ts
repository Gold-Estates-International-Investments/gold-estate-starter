/**
 * Photo search for profile pictures through the Pexels API (free; photos may be
 * used without payment). The API key stays on the server: PEXELS_API_KEY is a
 * Cloud secret, read inside the handler only.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export interface PexelsPhoto {
  id: number;
  /** Small square preview for the picker. */
  thumb: string;
  /** 512×512 square crop, used as the profile picture. */
  avatar: string;
  photographer: string;
  photographerUrl: string;
  pageUrl: string;
  alt: string;
}

interface PexelsApiPhoto {
  id: number;
  url: string;
  alt?: string;
  photographer: string;
  photographer_url: string;
  src: { original: string };
}

function crop(original: string, size: number): string {
  return `${original}?auto=compress&cs=tinysrgb&fit=crop&w=${size}&h=${size}`;
}

export const searchPexels = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data) =>
    z
      .object({ query: z.string().trim().min(2).max(80), page: z.number().int().min(1).max(20) })
      .parse(data),
  )
  .handler(async ({ data }): Promise<{ photos: PexelsPhoto[]; hasMore: boolean }> => {
    const key = process.env["PEXELS_API_KEY"];
    if (!key) {
      throw new Error("Zoeken is nog niet ingesteld: de Cloud-secret PEXELS_API_KEY ontbreekt.");
    }
    const url = new URL("https://api.pexels.com/v1/search");
    url.searchParams.set("query", data.query);
    url.searchParams.set("per_page", "24");
    url.searchParams.set("page", String(data.page));
    url.searchParams.set("orientation", "square");

    const res = await fetch(url, { headers: { Authorization: key } });
    if (res.status === 401 || res.status === 403) {
      throw new Error("Pexels weigert de sleutel. Controleer PEXELS_API_KEY in Cloud → Secrets.");
    }
    if (res.status === 429) {
      throw new Error(
        "Te veel zoekopdrachten bij Pexels. Probeer het over enkele minuten opnieuw.",
      );
    }
    if (!res.ok) throw new Error(`Pexels gaf een fout (${res.status}).`);

    const body = (await res.json()) as { photos?: PexelsApiPhoto[]; next_page?: string };
    const photos = (body.photos ?? []).map((p) => ({
      id: p.id,
      thumb: crop(p.src.original, 160),
      avatar: crop(p.src.original, 512),
      photographer: p.photographer,
      photographerUrl: p.photographer_url,
      pageUrl: p.url,
      alt: p.alt ?? "",
    }));
    return { photos, hasMore: Boolean(body.next_page) };
  });
