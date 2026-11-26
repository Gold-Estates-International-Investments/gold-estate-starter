import { ExternalLink } from "lucide-react";
import { propertyPath } from "@/i18n";
import { SITE_ORIGIN } from "@/lib/seo";

/**
 * "Bekijk op website": opens the home's page on the live site gold-estates.com (Flemish
 * version) in a new tab, also from the AI Studio preview.
 * Only for homes that are online; sold homes keep their page too.
 */
export function SiteLink({
  reference,
  published,
  archived,
  compact,
}: {
  reference: string;
  published: boolean;
  archived?: boolean;
  compact?: boolean;
}) {
  if (!published || archived) return null;
  return (
    <a
      href={`${SITE_ORIGIN}${propertyPath("nl-be", reference)}`}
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
