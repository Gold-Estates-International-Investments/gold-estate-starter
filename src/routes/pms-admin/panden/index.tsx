import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { Bath, BedDouble, ImageOff, LayoutGrid, List, Plus, Rows3, Ruler } from "lucide-react";
import { useEffect, useState } from "react";
import { z } from "zod";
import { PandenTabs } from "@/components/pms/panden-tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { usePmsAuth } from "@/lib/pms/auth";
import {
  CONDITION_LABELS,
  OPERATION_LABELS,
  db,
  formatDate,
  formatEuro,
  type PropertyRow,
} from "@/lib/pms/db";
import { imageUrl, typeLabel, type PropertyImage } from "@/lib/pms/property-media";
import { SchemaHint } from "@/lib/pms/schema-hint";

const PAGE_SIZE = 48;

const searchSchema = z.object({
  q: z.string().optional().catch(undefined),
  status: z.enum(["all", "online", "offline", "archived"]).optional().catch(undefined),
  source: z.enum(["all", "feed", "mediaelx", "manual"]).optional().catch(undefined),
  page: z.number().int().min(1).optional().catch(undefined),
});

export const Route = createFileRoute("/pms-admin/panden/")({
  validateSearch: searchSchema,
  component: PropertiesPage,
});

type View = "small" | "large" | "cards";
const VIEW_KEY = "pms.properties.view";

interface Row extends PropertyRow {
  property_images: PropertyImage[];
  property_types: { code: string; name_i18n: Record<string, string> } | null;
  property_translations: Array<{ locale: string; title: string | null }>;
}

function readView(): View {
  try {
    const v = localStorage.getItem(VIEW_KEY);
    return v === "large" || v === "cards" || v === "small" ? v : "small";
  } catch {
    return "small";
  }
}

function PropertiesPage() {
  const auth = usePmsAuth();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/pms-admin/panden/" });
  const page = search.page ?? 1;
  const status = search.status ?? "all";
  const source = search.source ?? "all";
  const [q, setQ] = useState(search.q ?? "");
  const [view, setView] = useState<View>("small");

  useEffect(() => setView(readView()), []);
  function chooseView(v: View) {
    setView(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      // Not remembered in private mode; that is fine.
    }
  }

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
    queryKey: ["pms", "properties", search.q ?? "", status, source, page],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      let query = db
        .from("properties")
        .select(
          "id, reference, legacy_reference, source, operation, condition, country_code, province, town, area, price, bedrooms, bathrooms, built_m2, published, featured, sold, reserved, archived_at, updated_at, property_images(id, position, source_url, storage_path), property_types(code, name_i18n), property_translations(locale, title)",
          { count: "exact" },
        )
        .order("updated_at", { ascending: false })
        .order("position", { referencedTable: "property_images" })
        .limit(1, { referencedTable: "property_images" })
        .in("property_translations.locale", ["nl-be", "en"])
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
      if (source !== "all") query = query.eq("source", source);

      const { data, count, error } = await query;
      if (error) throw error;
      return { rows: (data ?? []) as unknown as Row[], count: count ?? 0 };
    },
  });

  const total = list.data?.count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const rows = list.data?.rows ?? [];

  const setFilter = (patch: Record<string, string | undefined>) =>
    void navigate({ search: (s) => ({ ...s, ...patch, page: undefined }) });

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
        {auth.isEditor && (
          <Button asChild>
            <Link to="/pms-admin/panden/nieuw">
              <Plus className="size-4" /> Pand toevoegen
            </Link>
          </Button>
        )}
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Zoek op referentie (nieuw of oud), ID, plaats…"
          className="w-72 bg-white"
        />
        <select
          value={status}
          onChange={(e) =>
            setFilter({ status: e.target.value === "all" ? undefined : e.target.value })
          }
          className="h-9 border border-input bg-white px-3 text-sm"
          aria-label="Status"
        >
          <option value="all">Alle statussen</option>
          <option value="online">Online</option>
          <option value="offline">Offline</option>
          <option value="archived">Gearchiveerd</option>
        </select>
        <select
          value={source}
          onChange={(e) =>
            setFilter({ source: e.target.value === "all" ? undefined : e.target.value })
          }
          className="h-9 border border-input bg-white px-3 text-sm"
          aria-label="Bron"
        >
          <option value="all">Alle bronnen</option>
          <option value="feed">Feeds</option>
          <option value="mediaelx">Eigen projecten</option>
          <option value="manual">Zelf ingevoerd</option>
        </select>
        <div
          className="ml-auto flex border border-input bg-white"
          role="group"
          aria-label="Weergave"
        >
          {(
            [
              ["small", List, "Kleine foto's"],
              ["large", Rows3, "Grote foto's"],
              ["cards", LayoutGrid, "Kaarten"],
            ] as const
          ).map(([v, Icon, label]) => (
            <button
              key={v}
              type="button"
              title={label}
              aria-label={label}
              aria-pressed={view === v}
              onClick={() => chooseView(v)}
              className={`grid h-9 w-10 place-items-center ${view === v ? "bg-ink text-white" : "text-muted-foreground hover:text-ink"}`}
            >
              <Icon className="size-4" />
            </button>
          ))}
        </div>
      </div>

      {list.error && <SchemaHint error={list.error} />}

      {view === "cards" ? (
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {rows.map((p) => (
            <Link
              key={p.id}
              to="/pms-admin/panden/$propertyId"
              params={{ propertyId: String(p.id) }}
              className="group bg-white transition-shadow hover:shadow-lg"
            >
              <div className="relative aspect-[4/3] overflow-hidden bg-paper">
                <Thumb
                  p={p}
                  className="h-full w-full transition-transform duration-500 group-hover:scale-105"
                />
                <span className="absolute left-2 top-2">
                  <StatusBadge p={p} />
                </span>
              </div>
              <div className="p-4">
                <div className="text-xs font-semibold text-gold-ink">{p.reference}</div>
                <div className="mt-1 line-clamp-2 min-h-[2.5rem] text-sm font-semibold">
                  {titleOf(p)}
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  {[p.town, p.province].filter(Boolean).join(", ")}
                </div>
                <Facts p={p} />
                <div className="num mt-2 text-lg">{formatEuro(p.price)}</div>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <div className="mt-5 overflow-x-auto bg-white">
          <table className="w-full min-w-[900px] text-sm">
            <thead className="text-left text-xs text-muted-foreground">
              <tr className="border-b border-line">
                <th className="px-3 py-2 font-medium">Foto</th>
                <th className="px-3 py-2 font-medium">Referentie / titel</th>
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
              {rows.map((p) => (
                <tr
                  key={p.id}
                  className="cursor-pointer border-b border-line last:border-0 hover:bg-paper"
                  onClick={() =>
                    void navigate({
                      to: "/pms-admin/panden/$propertyId",
                      params: { propertyId: String(p.id) },
                    })
                  }
                >
                  <td className="px-3 py-2">
                    <div
                      className={`overflow-hidden bg-paper ${view === "large" ? "h-28 w-40" : "h-12 w-16"}`}
                    >
                      <Thumb p={p} className="h-full w-full" />
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    <Link
                      to="/pms-admin/panden/$propertyId"
                      params={{ propertyId: String(p.id) }}
                      className="font-medium hover:underline"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {p.reference}
                    </Link>
                    {p.legacy_reference && (
                      <div className="text-xs text-muted-foreground">{p.legacy_reference}</div>
                    )}
                    {view === "large" && <div className="mt-1 max-w-sm text-sm">{titleOf(p)}</div>}
                  </td>
                  <td className="px-3 py-2">
                    {typeLabel(p.property_types) ?? OPERATION_LABELS[p.operation]}
                    {p.condition ? (
                      <div className="text-xs text-muted-foreground">
                        {CONDITION_LABELS[p.condition]}
                      </div>
                    ) : null}
                  </td>
                  <td className="px-3 py-2">
                    {[p.town, p.area].filter(Boolean).join(" · ") || "—"}
                    <div className="text-xs text-muted-foreground">{p.province}</div>
                  </td>
                  <td className="num px-3 py-2 text-right">{formatEuro(p.price)}</td>
                  <td className="num px-3 py-2 text-right">{p.bedrooms ?? "—"}</td>
                  <td className="num px-3 py-2 text-right">{p.built_m2 ?? "—"}</td>
                  <td className="px-3 py-2">
                    <StatusBadge p={p} />
                  </td>
                  <td className="px-3 py-2 text-xs text-muted-foreground">
                    {formatDate(p.updated_at)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {list.data && rows.length === 0 && (
        <p className="mt-6 bg-white p-8 text-center text-sm text-muted-foreground">
          Geen panden gevonden.
        </p>
      )}

      {pages > 1 && (
        <div className="mt-5 flex items-center gap-3 text-sm">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => void navigate({ search: (s) => ({ ...s, page: page - 1 }) })}
            className="border border-input bg-white px-3 py-1 disabled:opacity-40"
          >
            Vorige
          </button>
          <span>
            Pagina {page} van {pages.toLocaleString("nl-BE")}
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

function titleOf(p: Row) {
  const t = p.property_translations ?? [];
  return (
    t.find((x) => x.locale === "nl-be")?.title ?? t.find((x) => x.locale === "en")?.title ?? "—"
  );
}

function Thumb({ p, className }: { p: Row; className: string }) {
  const url = imageUrl(p.property_images?.[0]);
  const [broken, setBroken] = useState(false);
  if (!url || broken) {
    return (
      <div className={`grid place-items-center text-muted-foreground ${className}`}>
        <ImageOff className="size-5" />
      </div>
    );
  }
  return (
    <img
      src={url}
      alt=""
      loading="lazy"
      onError={() => setBroken(true)}
      className={`object-cover ${className}`}
    />
  );
}

function Facts({ p }: { p: Row }) {
  return (
    <div className="mt-2 flex gap-3 text-xs text-muted-foreground">
      {p.bedrooms != null && (
        <span className="flex items-center gap-1">
          <BedDouble className="size-3.5" /> {p.bedrooms}
        </span>
      )}
      {p.bathrooms != null && (
        <span className="flex items-center gap-1">
          <Bath className="size-3.5" /> {p.bathrooms}
        </span>
      )}
      {p.built_m2 != null && (
        <span className="flex items-center gap-1">
          <Ruler className="size-3.5" /> {p.built_m2} m²
        </span>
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
