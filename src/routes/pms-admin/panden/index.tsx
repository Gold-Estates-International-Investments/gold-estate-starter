import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  Bath,
  BedDouble,
  ImageOff,
  LayoutGrid,
  List,
  Plus,
  Rows3,
  Ruler,
  Sparkles,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { z } from "zod";
import { SiteLink, usePropertyUrlSlugs } from "@/components/pms/site-link";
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
import { MAX_PICK, requestRewrite } from "@/lib/pms/rewrite-request";

const PAGE_SIZE = 48;

const searchSchema = z.object({
  q: z.string().optional().catch(undefined),
  status: z.enum(["all", "online", "offline", "archived", "featured"]).optional().catch(undefined),
  source: z.enum(["all", "feed", "mediaelx", "manual"]).optional().catch(undefined),
  text: z.enum(["all", "pending", "queued", "done", "failed"]).optional().catch(undefined),
  page: z.number().int().min(1).optional().catch(undefined),
  sort: z
    .enum(["ref", "type", "place", "price", "beds", "m2", "status", "updated"])
    .optional()
    .catch(undefined),
  dir: z.enum(["asc", "desc"]).optional().catch(undefined),
});

type Search = z.infer<typeof searchSchema>;
type SortKey = NonNullable<Search["sort"]>;

/** Database columns per sortable column of the list (first one wins, the rest break ties). */
const SORT_COLUMNS: Record<SortKey, string[]> = {
  ref: ["reference"],
  type: ["property_types(code)", "condition"],
  place: ["town", "area"],
  price: ["price"],
  beds: ["bedrooms"],
  m2: ["built_m2"],
  status: ["published", "featured"],
  updated: ["updated_at"],
};

/** Sorts a properties query like the list: a clicked column, else the last changed first. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function applySort<Q extends { order: any }>(query: Q, search: Search): Q {
  const key = search.sort ?? "updated";
  const ascending = (search.dir ?? (search.sort ? "asc" : "desc")) === "asc";
  let q = query;
  for (const col of SORT_COLUMNS[key]) q = q.order(col, { ascending, nullsFirst: false });
  return q.order("id", { ascending: false });
}

/** Rough cost per home with Claude Opus 5.5 on the Batch API (see docs/pms/README.md). */
const COST_PER_HOME_EUR = 0.055;

/** Applies the search and filters of the list to a properties query (list and "select all"). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function applyFilters<Q extends { or: any; eq: any; is: any; not: any; in: any }>(
  query: Q,
  search: Search,
): Q {
  let q = query;
  const term = (search.q ?? "").trim();
  if (term) {
    if (/^\d+$/.test(term)) {
      q = q.or(`id.eq.${term},reference.ilike.%${term}%,legacy_reference.ilike.%${term}%`);
    } else {
      const safe = term.replace(/[%,()]/g, " ");
      q = q.or(
        `reference.ilike.%${safe}%,legacy_reference.ilike.%${safe}%,town.ilike.%${safe}%,area.ilike.%${safe}%,province.ilike.%${safe}%`,
      );
    }
  }
  const status = search.status ?? "all";
  if (status === "online") q = q.eq("published", true).is("archived_at", null);
  if (status === "offline") q = q.eq("published", false).is("archived_at", null);
  if (status === "archived") q = q.not("archived_at", "is", null);
  // Featured on the homepage (only homes that are online count there).
  if (status === "featured") q = q.eq("featured", true);
  if (search.source && search.source !== "all") q = q.eq("source", search.source);
  if (search.text && search.text !== "all") q = q.eq("text_status", search.text);
  return q;
}

/**
 * A column title you can click: sorts on that column; a second click turns the order around.
 * Numbers and dates start with the highest, text with A.
 */
function SortHeader({
  col,
  label,
  search,
  right,
}: {
  col: SortKey;
  label: string;
  search: Search;
  right?: boolean;
}) {
  const active = (search.sort ?? "updated") === col;
  const first = ["price", "beds", "m2", "updated", "status"].includes(col) ? "desc" : "asc";
  const dir = active ? (search.dir ?? (search.sort ? "asc" : "desc")) : null;
  const next = active ? (dir === "asc" ? "desc" : "asc") : first;
  return (
    <th
      className={`px-3 py-2 font-medium${right ? " text-right" : ""}`}
      aria-sort={dir === "asc" ? "ascending" : dir === "desc" ? "descending" : "none"}
    >
      <Link
        to="/pms-admin/panden"
        search={
          ((s: Search) => ({
            ...s,
            sort: col === "updated" && next === "desc" ? undefined : col,
            dir: col === "updated" && next === "desc" ? undefined : (next as "asc" | "desc"),
            page: undefined,
          })) as never
        }
        className={`inline-flex items-center gap-1 hover:text-foreground${active ? " text-foreground" : ""}`}
      >
        {label}
        <span aria-hidden="true" className={active ? "" : "opacity-30"}>
          {dir === "asc" ? "↑" : dir === "desc" ? "↓" : "↕"}
        </span>
      </Link>
    </th>
  );
}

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
  const [selected, setSelected] = useState<Set<number>>(() => new Set());
  const [notice, setNotice] = useState<string | null>(null);
  const canPick = auth.isAdmin;
  const toggle = (id: number) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else if (n.size < MAX_PICK) n.add(id);
      return n;
    });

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
    queryKey: [
      "pms",
      "properties",
      search.q ?? "",
      status,
      source,
      search.text ?? "all",
      page,
      search.sort ?? "updated",
      search.dir ?? "",
    ],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      let query = db
        .from("properties")
        .select(
          "id, reference, legacy_reference, source, operation, condition, country_code, province, town, area, price, bedrooms, bathrooms, built_m2, published, featured, sold, reserved, archived_at, updated_at, property_images(id, position, source_url, storage_path), property_types(code, name_i18n), property_translations(locale, title)",
          { count: "exact" },
        )
        .order("position", { referencedTable: "property_images" })
        .limit(1, { referencedTable: "property_images" })
        .in("property_translations.locale", ["nl-be", "en"])
        .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

      query = applySort(applyFilters(query, search), search);

      const { data, count, error } = await query;
      if (error) throw error;
      return { rows: (data ?? []) as unknown as Row[], count: count ?? 0 };
    },
  });

  const total = list.data?.count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const rows = list.data?.rows ?? [];
  const urlSlugs = usePropertyUrlSlugs(rows.filter((r) => r.published).map((r) => r.id));

  const setFilter = (patch: Record<string, string | undefined>) =>
    void navigate({ search: (s) => ({ ...s, ...patch, page: undefined }) });

  const pageAll = rows.length > 0 && rows.every((r) => selected.has(r.id));
  const togglePage = () =>
    setSelected((s) => {
      const n = new Set(s);
      if (pageAll) for (const r of rows) n.delete(r.id);
      else for (const r of rows) if (n.size < MAX_PICK) n.add(r.id);
      return n;
    });

  const selectAll = useMutation({
    mutationFn: async () => {
      const { data, error } = await applyFilters(
        applySort(db.from("properties").select("id"), search),
        search,
      ).limit(MAX_PICK);
      if (error) throw error;
      return (data ?? []).map((r: { id: number }) => r.id);
    },
    onSuccess: (ids) => setSelected(new Set(ids)),
  });

  const rewrite = useMutation({
    mutationFn: async () => {
      const ids = [...selected];
      if (
        !window.confirm(
          `${ids.length} ${ids.length === 1 ? "pand" : "panden"} (opnieuw) laten herschrijven door Claude, in alle talen? Kost ongeveer € ${(ids.length * COST_PER_HOME_EUR).toFixed(2).replace(".", ",")}.\n\nTeksten die je zelf opsloeg (vergrendeld) blijven staan. Zelf ingevoerde panden zonder feed- of projecttekst worden overgeslagen.`,
        )
      )
        return null;
      return requestRewrite(ids, auth.session?.user.id);
    },
    onSuccess: (m) => {
      if (!m) return;
      setNotice(m);
      setSelected(new Set());
    },
  });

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
          <option value="featured">★ Uitgelicht</option>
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
        <select
          value={search.text ?? "all"}
          onChange={(e) =>
            setFilter({ text: e.target.value === "all" ? undefined : e.target.value })
          }
          className="h-9 border border-input bg-white px-3 text-sm"
          aria-label="Tekst"
        >
          <option value="all">Alle teksten</option>
          <option value="done">Tekst klaar (AI)</option>
          <option value="pending">Wacht op tekst</option>
          <option value="queued">Tekst bezig</option>
          <option value="failed">Tekst mislukt</option>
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
      {notice && (
        <p className="mt-4 flex items-start justify-between gap-3 bg-white p-4 text-sm">
          {notice}
          <button type="button" onClick={() => setNotice(null)} aria-label="Sluiten">
            <X className="size-4" />
          </button>
        </p>
      )}
      {canPick && rows.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          <label className="flex cursor-pointer items-center gap-2">
            <input type="checkbox" checked={pageAll} onChange={togglePage} className="pms-check" />
            Alles op deze pagina
          </label>
          {total > rows.length && (
            <button
              type="button"
              onClick={() => selectAll.mutate()}
              disabled={selectAll.isPending}
              className="text-gold-ink underline underline-offset-4"
            >
              {selectAll.isPending
                ? "Selecteren…"
                : `Alle ${Math.min(total, MAX_PICK).toLocaleString("nl-BE")} resultaten selecteren${total > MAX_PICK ? ` (max. ${MAX_PICK} per keer)` : ""}`}
            </button>
          )}
        </div>
      )}

      {view === "cards" ? (
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {rows.map((p) => (
            <Link
              key={p.id}
              to="/pms-admin/panden/$propertyId"
              params={{ propertyId: String(p.id) }}
              className={`group bg-white transition-shadow hover:shadow-lg ${selected.has(p.id) ? "ring-2 ring-gold" : ""}`}
            >
              <div className="relative aspect-[4/3] overflow-hidden bg-paper">
                <Thumb
                  p={p}
                  className="h-full w-full transition-transform duration-500 group-hover:scale-105"
                />
                <span className="absolute left-2 top-2 flex items-center gap-1">
                  <StatusBadge p={p} />
                  {auth.isEditor && <FeaturedStar p={p} />}
                </span>
                {canPick && (
                  <label
                    className="absolute right-2 top-2 grid size-8 cursor-pointer place-items-center bg-white/90"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <input
                      type="checkbox"
                      checked={selected.has(p.id)}
                      onChange={() => toggle(p.id)}
                      onClick={(e) => e.stopPropagation()}
                      className="pms-check"
                      aria-label={`${p.reference} selecteren`}
                    />
                  </label>
                )}
              </div>
              <div className="p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-gold-ink">
                  {p.reference}
                  <SiteLink
                    reference={p.reference}
                    slugs={urlSlugs.data?.get(p.id)}
                    published={p.published}
                    archived={Boolean(p.archived_at)}
                    compact
                  />
                </div>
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
                {canPick && (
                  <th className="w-10 px-3 py-2">
                    <input
                      type="checkbox"
                      checked={pageAll}
                      onChange={togglePage}
                      className="pms-check"
                      aria-label="Alles op deze pagina selecteren"
                    />
                  </th>
                )}
                <th className="px-3 py-2 font-medium">Foto</th>
                <SortHeader col="ref" label="Referentie / titel" search={search} />
                <SortHeader col="type" label="Type" search={search} />
                <SortHeader col="place" label="Plaats" search={search} />
                <SortHeader col="price" label="Prijs" search={search} right />
                <SortHeader col="beds" label="Slk" search={search} right />
                <SortHeader col="m2" label="m²" search={search} right />
                <SortHeader col="status" label="Status" search={search} />
                <SortHeader col="updated" label="Gewijzigd" search={search} />
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr
                  key={p.id}
                  className={`cursor-pointer border-b border-line last:border-0 hover:bg-paper ${selected.has(p.id) ? "bg-gold/10" : ""}`}
                  onClick={() =>
                    void navigate({
                      to: "/pms-admin/panden/$propertyId",
                      params: { propertyId: String(p.id) },
                    })
                  }
                >
                  {canPick && (
                    <td className="px-3 py-2" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={selected.has(p.id)}
                        onChange={() => toggle(p.id)}
                        className="pms-check"
                        aria-label={`${p.reference} selecteren`}
                      />
                    </td>
                  )}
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
                    </Link>{" "}
                    <SiteLink
                      reference={p.reference}
                      slugs={urlSlugs.data?.get(p.id)}
                      published={p.published}
                      archived={Boolean(p.archived_at)}
                      compact
                    />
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
                    <span className="flex items-center gap-1">
                      <StatusBadge p={p} />
                      {auth.isEditor && <FeaturedStar p={p} />}
                    </span>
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
      {selected.size > 0 && (
        <>
          <div className="h-20" aria-hidden="true" />
          <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-ink text-white shadow-2xl">
            <div className="wrap flex flex-wrap items-center gap-3 py-3">
              <span className="text-sm">
                <strong className="num">{selected.size.toLocaleString("nl-BE")}</strong>{" "}
                {selected.size === 1 ? "pand" : "panden"} geselecteerd
                {selected.size >= MAX_PICK ? ` (max. ${MAX_PICK})` : ""}
              </span>
              <button
                type="button"
                onClick={() => setSelected(new Set())}
                className="inline-flex items-center gap-1 text-xs text-white/70 underline underline-offset-4 hover:text-white"
              >
                <X className="size-3.5" /> Selectie wissen
              </button>
              <div className="ml-auto flex items-center gap-3">
                {rewrite.error && (
                  <span className="text-xs text-red-300">Niet gelukt, probeer opnieuw.</span>
                )}
                <span className="hidden text-xs text-white/60 sm:inline">
                  ± € {(selected.size * COST_PER_HOME_EUR).toFixed(2).replace(".", ",")}
                </span>
                <Button
                  onClick={() => rewrite.mutate()}
                  disabled={rewrite.isPending}
                  className="bg-gold text-ink hover:bg-gold-hi"
                >
                  <Sparkles className="size-4" />
                  {rewrite.isPending ? "Aanvragen…" : "Herschrijven met Claude"}
                </Button>
              </div>
            </div>
          </div>
        </>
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

/**
 * Star to switch "featured" (homepage selection: the featured homes come first) on or off,
 * straight from the list. Only online homes show on the homepage.
 */
function FeaturedStar({ p }: { p: PropertyRow }) {
  const qc = useQueryClient();
  const toggle = useMutation({
    mutationFn: async () => {
      const { error } = await db
        .from("properties")
        .update({ featured: !p.featured })
        .eq("id", p.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["pms", "properties"] }),
  });
  return (
    <button
      type="button"
      title={p.featured ? "Uitgelicht: klik om uit te zetten" : "Uitlichten op de homepage"}
      aria-pressed={!!p.featured}
      disabled={toggle.isPending}
      onClick={(e) => {
        e.stopPropagation();
        e.preventDefault();
        toggle.mutate();
      }}
      className={`grid size-6 place-items-center text-base leading-none ${p.featured ? "text-gold-ink" : "text-muted-foreground/50 hover:text-gold-ink"} disabled:opacity-40`}
    >
      {p.featured ? "★" : "☆"}
    </button>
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
    label = "In optie";
    cls = "bg-amber-50 text-amber-800";
  }
  return <span className={`inline-block px-2 py-0.5 text-xs ${cls}`}>{label}</span>;
}
