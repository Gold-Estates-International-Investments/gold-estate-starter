import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { PandenTabs } from "@/components/pms/panden-tabs";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { Input } from "@/components/ui/input";
import {
  CONDITION_LABELS,
  OPERATION_LABELS,
  db,
  formatDate,
  formatEuro,
  type PropertyRow,
} from "@/lib/pms/db";
import { SchemaHint } from "@/lib/pms/schema-hint";

const PAGE_SIZE = 50;

const searchSchema = z.object({
  q: z.string().optional().catch(undefined),
  status: z.enum(["all", "online", "offline", "archived"]).optional().catch(undefined),
  page: z.number().int().min(1).optional().catch(undefined),
});

export const Route = createFileRoute("/pms-admin/panden/")({
  validateSearch: searchSchema,
  component: PropertiesPage,
});

function PropertiesPage() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/pms-admin/panden/" });
  const page = search.page ?? 1;
  const status = search.status ?? "all";
  const [q, setQ] = useState(search.q ?? "");

  // Debounce typing into the URL.
  useEffect(() => {
    const t = setTimeout(() => {
      if ((search.q ?? "") !== q) {
        void navigate({ search: (s) => ({ ...s, q: q || undefined, page: undefined }) });
      }
    }, 300);
    return () => clearTimeout(t);
  }, [q, search.q, navigate]);

  const list = useQuery({
    queryKey: ["pms", "properties", search.q ?? "", status, page],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      let query = db
        .from("properties")
        .select(
          "id, reference, legacy_reference, source, operation, condition, country_code, province, town, area, price, bedrooms, bathrooms, built_m2, published, featured, sold, reserved, archived_at, updated_at",
          { count: "exact" },
        )
        .order("updated_at", { ascending: false })
        .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

      const term = (search.q ?? "").trim();
      if (term) {
        if (/^\d+$/.test(term)) {
          query = query.or(
            `id.eq.${term},reference.ilike.%${term}%,legacy_reference.ilike.%${term}%`,
          );
        } else {
          const safe = term.replace(/[%,()]/g, " ");
          query = query.or(
            `reference.ilike.%${safe}%,legacy_reference.ilike.%${safe}%,town.ilike.%${safe}%,area.ilike.%${safe}%,province.ilike.%${safe}%`,
          );
        }
      }
      if (status === "online") query = query.eq("published", true).is("archived_at", null);
      if (status === "offline") query = query.eq("published", false).is("archived_at", null);
      if (status === "archived") query = query.not("archived_at", "is", null);

      const { data, count, error } = await query;
      if (error) throw error;
      return { rows: (data ?? []) as PropertyRow[], count: count ?? 0 };
    },
  });

  const total = list.data?.count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="wrap py-8 md:py-12">
      <PandenTabs />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl font-light tracking-[-0.03em] md:text-5xl">Panden</h1>
          <p className="text-sm text-muted-foreground">
            {list.data ? `${total.toLocaleString("nl-BE")} resultaten` : "Laden…"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Zoek op referentie (nieuw of oud), ID, plaats…"
            className="w-64 bg-white"
          />
          <select
            value={status}
            onChange={(e) =>
              void navigate({
                search: (s) => ({
                  ...s,
                  status: e.target.value === "all" ? undefined : (e.target.value as typeof status),
                  page: undefined,
                }),
              })
            }
            className="h-9 border border-input bg-white px-3 text-sm"
          >
            <option value="all">Alle</option>
            <option value="online">Online</option>
            <option value="offline">Offline</option>
            <option value="archived">Gearchiveerd</option>
          </select>
        </div>
      </div>

      {list.error && <SchemaHint error={list.error} />}

      <div className="mt-4 overflow-x-auto bg-white">
        <table className="w-full min-w-[900px] text-sm">
          <thead className="text-left text-xs text-muted-foreground">
            <tr className="border-b border-line">
              <th className="px-3 py-2 font-medium">ID</th>
              <th className="px-3 py-2 font-medium">Referentie</th>
              <th className="px-3 py-2 font-medium">Type</th>
              <th className="px-3 py-2 font-medium">Plaats</th>
              <th className="px-3 py-2 text-right font-medium">Prijs</th>
              <th className="px-3 py-2 text-right font-medium">Slk</th>
              <th className="px-3 py-2 text-right font-medium">m²</th>
              <th className="px-3 py-2 font-medium">Status</th>
              <th className="px-3 py-2 font-medium">Gewijzigd</th>
            </tr>
          </thead>
          <tbody>
            {(list.data?.rows ?? []).map((p) => (
              <tr key={p.id} className="border-b border-line last:border-0 hover:bg-paper">
                <td className="px-3 py-2 tabular-nums">{p.id}</td>
                <td className="px-3 py-2 font-medium">
                  {p.reference}
                  {p.legacy_reference && (
                    <div className="text-xs font-normal text-muted-foreground">
                      {p.legacy_reference}
                    </div>
                  )}
                </td>
                <td className="px-3 py-2">
                  {OPERATION_LABELS[p.operation]}
                  {p.condition ? ` · ${CONDITION_LABELS[p.condition]}` : ""}
                </td>
                <td className="px-3 py-2">
                  {[p.town, p.area].filter(Boolean).join(" · ") || "—"}
                  <div className="text-xs text-muted-foreground">{p.province}</div>
                </td>
                <td className="px-3 py-2 text-right tabular-nums">{formatEuro(p.price)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{p.bedrooms ?? "—"}</td>
                <td className="px-3 py-2 text-right tabular-nums">{p.built_m2 ?? "—"}</td>
                <td className="px-3 py-2">
                  <StatusBadge p={p} />
                </td>
                <td className="px-3 py-2 text-xs text-muted-foreground">
                  {formatDate(p.updated_at)}
                </td>
              </tr>
            ))}
            {list.data && list.data.rows.length === 0 && (
              <tr>
                <td colSpan={9} className="px-3 py-10 text-center text-muted-foreground">
                  Geen panden gevonden. Na de eerste import verschijnen ze hier.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {pages > 1 && (
        <div className="mt-4 flex items-center gap-3 text-sm">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => void navigate({ search: (s) => ({ ...s, page: page - 1 }) })}
            className="border border-input bg-white px-3 py-1 disabled:opacity-40"
          >
            Vorige
          </button>
          <span>
            Pagina {page} van {pages}
          </span>
          <button
            type="button"
            disabled={page >= pages}
            onClick={() => void navigate({ search: (s) => ({ ...s, page: page + 1 }) })}
            className="border border-input bg-white px-3 py-1 disabled:opacity-40"
          >
            Volgende
          </button>
        </div>
      )}
    </div>
  );
}

function StatusBadge({ p }: { p: PropertyRow }) {
  let label = p.published ? "Online" : "Offline";
  let cls = p.published ? "bg-emerald-50 text-emerald-800" : "bg-paper text-muted-foreground";
  if (p.archived_at) {
    label = "Gearchiveerd";
    cls = "bg-paper text-muted-foreground line-through";
  } else if (p.sold) {
    label = "Verkocht";
    cls = "bg-red-50 text-red-800";
  } else if (p.reserved) {
    label = "Gereserveerd";
    cls = "bg-amber-50 text-amber-800";
  }
  return (
    <span className={`inline-block px-2 py-0.5 text-xs ${cls}`}>
      {label}
      {p.featured ? " ★" : ""}
    </span>
  );
}
