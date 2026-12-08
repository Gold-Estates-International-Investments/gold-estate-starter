import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { ImageOff, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { usePmsAuth } from "@/lib/pms/auth";
import {
  BLOG_STATUS,
  shownStatus,
  BLOG_TOPICS,
  blogImageUrl,
  type BlogAuthor,
  type BlogPostRow,
  type BlogStatus,
  type BlogTopic,
} from "@/lib/pms/blog";
import { db, formatDate } from "@/lib/pms/db";
import { SchemaHint } from "@/lib/pms/schema-hint";
import { BlogRefreshPanel } from "@/components/pms/blog-refresh-panel";
import { NewArticlesPanel } from "@/components/pms/new-articles-panel";
import { ContentMixPanel } from "@/components/pms/content-mix-panel";
import { RefreshEffectPanel } from "@/components/pms/refresh-effect-panel";
import { Fold } from "@/components/pms/ux";

const PAGE_SIZE = 40;
const LANGS = ["nl-be", "nl", "en", "fr", "es", "pl", "de"] as const;

const searchSchema = z.object({
  q: z.string().optional().catch(undefined),
  status: z
    .enum(["all", "draft", "review", "scheduled", "published", "archived"])
    .optional()
    .catch(undefined),
  topic: z
    .enum(["all", "invest", "buying", "regions", "living", "events", "dubai", "news"])
    .optional()
    .catch(undefined),
  page: z.number().int().min(1).optional().catch(undefined),
});

export const Route = createFileRoute("/pms-admin/blog/")({
  validateSearch: searchSchema,
  component: BlogPage,
});

interface Row extends BlogPostRow {
  blog_post_translations: Array<{ locale: string; title: string }>;
  blog_authors: Pick<BlogAuthor, "name"> | null;
}

function BlogPage() {
  const auth = usePmsAuth();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/pms-admin/blog/" });
  const page = search.page ?? 1;
  const [q, setQ] = useState(search.q ?? "");

  useEffect(() => {
    const t = setTimeout(() => {
      if ((search.q ?? "") !== q)
        void navigate({ search: (s) => ({ ...s, q: q || undefined, page: undefined }) });
    }, 300);
    return () => clearTimeout(t);
  }, [q, search.q, navigate]);

  const counts = useQuery({
    queryKey: ["pms", "blog", "counts"],
    queryFn: async () => {
      const out: Record<string, number> = {};
      for (const s of Object.keys(BLOG_STATUS)) {
        const { count, error } = await db
          .from("blog_posts")
          .select("id", { count: "exact", head: true })
          .eq("status", s);
        if (error) throw error;
        out[s] = count ?? 0;
      }
      return out;
    },
  });

  const list = useQuery({
    queryKey: ["pms", "blog", search.q ?? "", search.status ?? "all", search.topic ?? "all", page],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      let query = db
        .from("blog_posts")
        .select("*, blog_post_translations(locale, title), blog_authors(name)", { count: "exact" })
        .order("published_at", { ascending: false, nullsFirst: true })
        .order("id", { ascending: false })
        .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
      if (search.status && search.status !== "all") query = query.eq("status", search.status);
      if (search.topic && search.topic !== "all") query = query.eq("topic", search.topic);
      const term = (search.q ?? "").trim();
      if (term) {
        // Search in the titles of every language.
        const hits = await db
          .from("blog_post_translations")
          .select("post_id")
          .ilike("title", `%${term.replace(/[%,()]/g, " ")}%`)
          .limit(500);
        if (hits.error) throw hits.error;
        const ids = [...new Set((hits.data ?? []).map((h: { post_id: number }) => h.post_id))];
        if (/^\d+$/.test(term)) ids.push(Number(term));
        query = query.in("id", ids.length ? ids : [-1]);
      }
      const { data, count, error } = await query;
      if (error) throw error;
      return { rows: (data ?? []) as unknown as Row[], count: count ?? 0 };
    },
  });
  // What each article on this page is about (db/pms/079): kind and places of its lead blocks.
  const ids = (list.data?.rows ?? []).map((r) => r.id);
  const targets = useQuery({
    queryKey: ["pms", "blog-targets", ids.join(",")],
    enabled: ids.length > 0,
    queryFn: async () => {
      const r = await db
        .from("blog_targets" as never)
        .select("post_id, kind, places")
        .in("post_id", ids);
      const rows = (r.data ?? []) as Array<{ post_id: number; kind: string; places: string[] }>;
      return new Map(rows.map((x) => [x.post_id, x]));
    },
  });

  const rows = list.data?.rows ?? [];
  const pages = Math.max(1, Math.ceil((list.data?.count ?? 0) / PAGE_SIZE));
  const setFilter = (patch: Record<string, string | undefined>) =>
    void navigate({ search: (s) => ({ ...s, ...patch, page: undefined }) });
  const titleOf = (r: Row) => {
    const t = r.blog_post_translations ?? [];
    return (
      t.find((x) => x.locale === "nl-be")?.title ??
      t.find((x) => x.locale === "nl")?.title ??
      t.find((x) => x.locale === "en")?.title ??
      t[0]?.title ??
      "—"
    );
  };

  return (
    <div className="wrap py-8 md:py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label text-gold-ink">Weetjes &amp; nieuws</p>
          <h1 className="mt-2 text-4xl font-light tracking-[-0.03em] md:text-5xl">Blog</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Alle artikels van de website, in elke taal. Nieuwe artikels starten als concept; de site
            toont alleen gepubliceerde artikels vanaf hun publicatiedatum.
          </p>
        </div>
        {auth.isEditor && (
          <Button asChild>
            <Link to="/pms-admin/blog/nieuw">
              <Plus className="size-4" /> Nieuw artikel
            </Link>
          </Button>
        )}
      </div>

      {(list.error || counts.error) && <SchemaHint error={list.error ?? counts.error} />}

      {/* What waits for approval first; planning and effect folded away below. */}
      <NewArticlesPanel />
      <BlogRefreshPanel />
      <Fold title="Contentplanning Spanje / Dubai" hint="verdeling en drempel per land">
        <ContentMixPanel />
      </Fold>
      <Fold title="Effect van bijgewerkte artikels" hint="klikken voor en na">
        <RefreshEffectPanel />
      </Fold>

      <div className="mt-6 grid grid-cols-2 gap-px border border-line bg-line sm:grid-cols-5">
        {(Object.keys(BLOG_STATUS) as BlogStatus[]).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setFilter({ status: search.status === s ? undefined : s })}
            className={`bg-white px-4 py-3 text-left ${search.status === s ? "ring-2 ring-inset ring-gold" : ""}`}
          >
            <div className="label text-muted-foreground">{BLOG_STATUS[s].label}</div>
            <div className="num mt-1 text-2xl font-light">
              {counts.data ? counts.data[s]?.toLocaleString("nl-BE") : "…"}
            </div>
          </button>
        ))}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Zoek op titel (elke taal) of nummer…"
          className="w-72 bg-white"
        />
        <select
          value={search.topic ?? "all"}
          onChange={(e) =>
            setFilter({ topic: e.target.value === "all" ? undefined : e.target.value })
          }
          className="h-9 border border-input bg-white px-3 text-sm"
          aria-label="Onderwerp"
        >
          <option value="all">Alle onderwerpen</option>
          {(Object.keys(BLOG_TOPICS) as BlogTopic[]).map((t) => (
            <option key={t} value={t}>
              {BLOG_TOPICS[t]}
            </option>
          ))}
        </select>
        <span className="text-sm text-muted-foreground">
          {list.data ? `${list.data.count.toLocaleString("nl-BE")} artikels` : "Laden…"}
        </span>
      </div>

      <div className="mt-5 overflow-x-auto bg-white">
        <table className="w-full min-w-[860px] text-sm">
          <thead className="text-left text-xs text-muted-foreground">
            <tr className="border-b border-line">
              <th className="px-3 py-2 font-medium">Foto</th>
              <th className="px-3 py-2 font-medium">Titel</th>
              <th className="px-3 py-2 font-medium">Onderwerp</th>
              <th className="px-3 py-2 font-medium">Talen</th>
              <th className="px-3 py-2 font-medium">Status</th>
              <th className="px-3 py-2 font-medium">Datum</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const img = blogImageUrl(r);
              const have = new Set((r.blog_post_translations ?? []).map((t) => t.locale));
              return (
                <tr
                  key={r.id}
                  className="cursor-pointer border-b border-line last:border-0 hover:bg-paper"
                  onClick={() =>
                    void navigate({
                      to: "/pms-admin/blog/$postId",
                      params: { postId: String(r.id) },
                    })
                  }
                >
                  <td className="px-3 py-2">
                    <div className="grid h-12 w-20 place-items-center overflow-hidden bg-paper">
                      {img ? (
                        <img
                          src={img}
                          alt=""
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <ImageOff className="size-4 text-muted-foreground" />
                      )}
                    </div>
                  </td>
                  <td className="max-w-md px-3 py-2">
                    <Link
                      to="/pms-admin/blog/$postId"
                      params={{ postId: String(r.id) }}
                      className="font-medium hover:underline"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {titleOf(r)}
                    </Link>
                    <div className="text-xs text-muted-foreground">
                      {r.legacy_id ? `Oud nr. ${r.legacy_id} · ` : ""}
                      {r.blog_authors?.name ?? "Gold Estates redactie"}
                      {r.featured ? " · ★ uitgelicht" : ""}
                    </div>
                    {targets.data?.get(r.id) && (
                      <div className="text-xs text-[#73643a]">
                        Leadblok: {targets.data.get(r.id)!.kind}
                        {targets.data.get(r.id)!.places.length
                          ? ` · ${targets.data.get(r.id)!.places.slice(0, 3).join(", ")}`
                          : ""}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2">{BLOG_TOPICS[r.topic]}</td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-1">
                      {LANGS.map((l) => (
                        <span
                          key={l}
                          className={`px-1.5 py-0.5 text-[10px] font-semibold uppercase ${have.has(l) ? "bg-ink text-white" : "bg-paper text-muted-foreground/50"}`}
                        >
                          {l === "nl-be" ? "BE" : l}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    <span
                      className={`inline-block px-2 py-0.5 text-xs ${BLOG_STATUS[shownStatus(r.status, r.published_at)].cls}`}
                    >
                      {BLOG_STATUS[shownStatus(r.status, r.published_at)].label}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-xs text-muted-foreground">
                    {r.published_at ? formatDate(r.published_at) : "—"}
                  </td>
                </tr>
              );
            })}
            {list.data && rows.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                  Geen artikels gevonden.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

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
