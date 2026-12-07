import { useQuery } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { propertyPath, type UrlSlugs } from "@/i18n";
import { db } from "@/lib/pms/db";
import { SITE_ORIGIN } from "@/lib/seo";

/**
 * Fixed address keywords (db/pms/089) of the homes on a PMS page, in one query:
 * Map(property id → { "nl-be": "nieuwbouw-appartement-estepona", … }).
 */
export function usePropertyUrlSlugs(ids: readonly number[]) {
  const key = [...ids].sort((a, b) => a - b).join(",");
  return useQuery({
    queryKey: ["pms", "property-urls", key],
    enabled: ids.length > 0,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await db
        .from("property_urls")
        .select("property_id, slugs")
        .in("property_id", [...ids]);
      // Before db/pms/089 the table does not exist: links fall back to the reference (one 301).
      if (error) return new Map<number, UrlSlugs>();
      return new Map(
        ((data ?? []) as Array<{ property_id: number; slugs: UrlSlugs }>).map((r) => [
          r.property_id,
          r.slugs,
        ]),
      );
    },
  });
}

/**
 * "Bekijk op website": opens the home's page on the live site gold-estates.com (Flemish
 * version) at its fixed address, in a new tab, also from the AI Studio preview.
 * Only for homes that are online; sold homes keep their page too.
 */
export function SiteLink({
  reference,
  slugs,
  published,
  archived,
  compact,
}: {
  reference: string;
  /** Fixed keywords per language (usePropertyUrlSlugs); without them the reference alone. */
  slugs?: UrlSlugs | null | undefined;
  published: boolean;
  archived?: boolean;
  compact?: boolean;
}) {
  if (!published || archived) return null;
  return (
    <a
      href={`${SITE_ORIGIN}${propertyPath("nl-be", reference, slugs)}`}
      target="_blank"
      rel="noopener"
      onClick={(e) => e.stopPropagation()}
      title="Bekijk op website"
      aria-label={`${reference} bekijken op de website`}
      className={
        compact
          ? "inline-flex items-center text-muted-foreground hover:text-foreground"
          : "inline-flex h-9 items-center gap-2 border border-line bg-white px-4 text-sm hover:bg-paper"
      }
    >
      <ExternalLink className="size-4" />
      {!compact && "Bekijk op website"}
    </a>
  );
}
