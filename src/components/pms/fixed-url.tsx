import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link2, RefreshCw } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { projectPath, propertyPath, type UrlSlugs } from "@/i18n";
import { db, formatDate } from "@/lib/pms/db";
import { SITE_ORIGIN } from "@/lib/seo";

type Row = { slugs: UrlSlugs; fixed_at: string | null; url_key?: string };

/**
 * The fixed address of a home or project (db/pms/089) and the button "URL bijwerken".
 * The keywords are made once from the facts and never change by themselves (not when a text
 * is rewritten). Only when a fact was wrong or really changed (type, new build / resale,
 * town): new keywords, and the old address sends visitors and Google on with one 301.
 */
export function FixedUrl({
  kind,
  id,
  reference,
  canEdit,
}: {
  kind: "property" | "project";
  id: number;
  /** The home's reference (homes only). */
  reference?: string;
  canEdit: boolean;
}) {
  const qc = useQueryClient();
  const [note, setNote] = useState("");
  const table = kind === "property" ? "property_urls" : "project_urls";
  const idCol = kind === "property" ? "property_id" : "project_id";
  const row = useQuery({
    queryKey: ["pms", table, id],
    queryFn: async () => {
      const { data, error } = await db
        .from(table)
        .select(kind === "property" ? "slugs, fixed_at" : "slugs, fixed_at, url_key")
        .eq(idCol, id)
        .maybeSingle();
      if (error) return null; // before db/pms/089
      return data as Row | null;
    },
  });
  const pathOf = (r: Row) =>
    kind === "property"
      ? propertyPath("nl-be", reference, r.slugs)
      : projectPath("nl-be", `${r.url_key}/${r.slugs["nl-be"] ?? r.slugs["en"] ?? ""}`);
  const update = useMutation({
    mutationFn: async () => {
      const fn = kind === "property" ? "property_url_refresh" : "project_url_refresh";
      const { data, error } = await db.rpc(fn, {
        [kind === "property" ? "_property_id" : "_project_id"]: id,
      });
      if (error) throw error;
      return data as { old: UrlSlugs | null; new: UrlSlugs };
    },
    onSuccess: (res) => {
      const same = JSON.stringify(res.old) === JSON.stringify(res.new);
      setNote(
        same
          ? "Niets gewijzigd: de feiten geven dezelfde URL."
          : "Bijgewerkt. De oude URL stuurt met één 301 door naar de nieuwe.",
      );
      void qc.invalidateQueries({ queryKey: ["pms"] });
    },
    onError: (err) => setNote(`Mislukt: ${String((err as Error).message ?? err)}`),
  });
  const r = row.data;
  if (!r) return null;
  const path = pathOf(r);
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
      <Link2 className="size-4 text-muted-foreground" aria-hidden="true" />
      <a
        href={`${SITE_ORIGIN}${path}`}
        target="_blank"
        rel="noopener"
        className="break-all text-muted-foreground underline-offset-4 hover:text-ink hover:underline"
      >
        {path}
      </a>
      <span className="text-xs text-muted-foreground">
        {r.fixed_at ? `vast sinds ${formatDate(r.fixed_at)}` : "wordt vast bij publicatie"}
      </span>
      {canEdit && (
        <Button
          variant="outline"
          size="sm"
          disabled={update.isPending}
          onClick={() => {
            if (
              window.confirm(
                "URL bijwerken alleen als een feit echt gewijzigd of fout was (type, nieuwbouw/herverkoop of gemeente). Nieuwe zoekwoorden worden gemaakt uit de huidige gegevens; de oude URL stuurt met één 301 door. Doorgaan?",
              )
            )
              update.mutate();
          }}
        >
          <RefreshCw className="size-4" /> URL bijwerken
        </Button>
      )}
      {note && <span className="w-full text-xs text-muted-foreground">{note}</span>}
    </div>
  );
}
