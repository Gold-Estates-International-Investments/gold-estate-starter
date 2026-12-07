import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { shrinkImage } from "@/lib/shrink-image";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, ExternalLink, ImagePlus, Lock, Trash2 } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { blogPath, type Locale } from "@/i18n";
import { usePmsAuth } from "@/lib/pms/auth";
import {
  BLOG_STATUS,
  shownStatus,
  BLOG_TOPICS,
  blogImageUrl,
  blogSlug,
  type BlogAuthor,
  type BlogPostRow,
  type BlogStatus,
  type BlogTopic,
  type BlogTranslation,
} from "@/lib/pms/blog";
import { db, formatDate } from "@/lib/pms/db";
import { SchemaHint } from "@/lib/pms/schema-hint";

export const Route = createFileRoute("/pms-admin/blog/$postId")({
  component: BlogPostPage,
});

const LANGS: Array<[Locale, string]> = [
  ["nl-be", "BE (Vlaams)"],
  ["nl", "NL"],
  ["en", "EN"],
  ["fr", "FR"],
  ["es", "ES"],
  ["pl", "PL"],
  ["de", "DE"],
];

/** datetime-local value in the browser's time zone. */
const toLocalInput = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

function BlogPostPage() {
  const { postId } = Route.useParams();
  const id = Number(postId);
  const auth = usePmsAuth();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const refresh = () => qc.invalidateQueries({ queryKey: ["pms", "blog"] });

  const post = useQuery({
    queryKey: ["pms", "blog", "post", id],
    queryFn: async () => {
      const [p, t, a] = await Promise.all([
        db.from("blog_posts").select("*").eq("id", id).single(),
        db.from("blog_post_translations").select("*").eq("post_id", id),
        db.from("blog_authors").select("id, slug, name, role_i18n, active").order("sort_order"),
      ]);
      if (p.error) throw p.error;
      if (t.error) throw t.error;
      if (a.error) throw a.error;
      return {
        post: p.data as BlogPostRow,
        texts: (t.data ?? []) as BlogTranslation[],
        authors: (a.data ?? []) as BlogAuthor[],
      };
    },
  });

  const remove = useMutation({
    mutationFn: async () => {
      const res = await db.from("blog_posts").delete().eq("id", id);
      if (res.error) throw res.error;
    },
    onSuccess: () => {
      void refresh();
      void navigate({ to: "/pms-admin/blog" });
    },
  });

  const p = post.data?.post;
  const cover = blogImageUrl(p);
  const nlTitle =
    post.data?.texts.find((t) => t.locale === "nl-be")?.title ??
    post.data?.texts.find((t) => t.locale === "nl")?.title ??
    post.data?.texts[0]?.title;

  return (
    <div className="wrap py-8 md:py-12">
      <Link
        to="/pms-admin/blog"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-ink"
      >
        <ArrowLeft className="size-4" /> Blog
      </Link>
      {post.error && <SchemaHint error={post.error} />}
      {p && (
        <>
          <div className="mt-4 flex flex-wrap items-start gap-5">
            <div className="h-28 w-44 shrink-0 overflow-hidden bg-paper">
              {cover && <img src={cover} alt="" className="h-full w-full object-cover" />}
            </div>
            <div className="min-w-0 flex-1">
              <p className="label text-gold-ink">
                {BLOG_TOPICS[p.topic]}
                {p.legacy_id ? ` · oud nr. ${p.legacy_id}` : ""} ·{" "}
                {p.source === "import"
                  ? "van de oude site"
                  : p.source === "ai"
                    ? "door Claude"
                    : "zelf geschreven"}
              </p>
              <h1 className="mt-1 text-3xl font-light tracking-[-0.02em] md:text-4xl">
                {nlTitle ?? "Nieuw artikel"}
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                <span
                  className={`mr-2 inline-block px-2 py-0.5 text-xs ${BLOG_STATUS[shownStatus(p.status, p.published_at)].cls}`}
                >
                  {BLOG_STATUS[shownStatus(p.status, p.published_at)].label}
                </span>
                {p.published_at ? `publicatie ${formatDate(p.published_at)} · ` : ""}gewijzigd{" "}
                {formatDate(p.updated_at)}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {p.status === "published" && (
                <Button variant="outline" asChild>
                  <a
                    href={`${blogPath("nl-be")}/${p.legacy_id ?? p.id}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <ExternalLink className="size-4" /> Op de site
                  </a>
                </Button>
              )}
              {auth.isAdmin && (
                <Button
                  variant="outline"
                  className="text-destructive"
                  onClick={() =>
                    window.confirm("Dit artikel definitief verwijderen, in alle talen?") &&
                    remove.mutate()
                  }
                >
                  <Trash2 className="size-4" /> Verwijderen
                </Button>
              )}
            </div>
          </div>
          <div className="mt-8 grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
            <TextsEditor
              postId={id}
              texts={post.data!.texts}
              canEdit={auth.isEditor}
              onSaved={() => void post.refetch()}
            />
            <MetaEditor
              post={p}
              authors={post.data!.authors}
              canEdit={auth.isEditor}
              userId={auth.session?.user.id}
              onSaved={() => {
                void post.refetch();
                void refresh();
              }}
            />
          </div>
        </>
      )}
    </div>
  );
}

/**
 * What the article is about (db/pms/079): country, places, regions and kind. Filled
 * automatically from the text; can be changed here, only with choices from fixed lists (the
 * places and regions of our homes), never free text. A change is kept by later runs.
 */
const KINDS = {
  regio: "Regio of plaats",
  kopen: "Kopen en kosten",
  investeren: "Investeren",
  levensstijl: "Levensstijl en algemeen",
} as const;
type Target = {
  country: "es" | "ae" | "both";
  places: string[];
  regions: string[];
  kind: keyof typeof KINDS;
  edited?: boolean;
};
function AutoPlace({ postId, canEdit }: { postId: number; canEdit: boolean }) {
  const qc = useQueryClient();
  const target = useQuery({
    queryKey: ["pms", "blog-target", postId],
    queryFn: async () => {
      const r = await db
        .from("blog_targets" as never)
        .select("country, places, regions, kind, edited")
        .eq("post_id", postId)
        .maybeSingle();
      return (r.data ?? null) as Target | null;
    },
  });
  const known = useQuery({
    queryKey: ["pms", "site-places"],
    queryFn: async () => {
      const r = await db.rpc("site_places" as never);
      return (
        (r.data ?? []) as Array<{ name: string; country_code: string; region: string | null }>
      )
        .map((p) => ({ name: p.name, country: p.country_code, region: p.region }))
        .sort((a, b) => a.name.localeCompare(b.name));
    },
    staleTime: 10 * 60_000,
  });
  const save = useMutation({
    mutationFn: async (t: Target) => {
      const r = await db.from("blog_targets" as never).upsert({
        post_id: postId,
        country: t.country,
        places: t.places,
        regions: t.regions,
        kind: t.kind,
        edited: true,
        updated_at: new Date().toISOString(),
      } as never);
      if (r.error) throw r.error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["pms", "blog-target", postId] }),
  });
  const t: Target = target.data ?? { country: "es", places: [], regions: [], kind: "levensstijl" };
  const places = (known.data ?? []).filter((p) => t.country === "both" || p.country === t.country);
  const regions = [...new Set(places.map((p) => p.region).filter((r): r is string => !!r))].sort();
  const set = (patch: Partial<Target>) => save.mutate({ ...t, ...patch });
  const sel = "h-9 w-full border border-input bg-white px-2 text-sm";
  return (
    <div className="space-y-2 border border-line p-3">
      <Label>Leadblokken in dit artikel</Label>
      <p className="text-xs text-muted-foreground">
        Woningalert, passende woningen en de knop onder het artikel. Automatisch bepaald uit de
        tekst{target.data?.edited ? "; door jou aangepast" : ""}. Aanpassen kan hieronder.
      </p>
      {target.isLoading ? (
        <p className="text-sm">Laden…</p>
      ) : (
        <>
          <div className="grid gap-2 sm:grid-cols-2">
            <select
              className={sel}
              value={t.country}
              disabled={!canEdit}
              onChange={(e) => set({ country: e.target.value as Target["country"] })}
            >
              <option value="es">Spanje</option>
              <option value="ae">Dubai</option>
              <option value="both">Spanje en Dubai</option>
            </select>
            <select
              className={sel}
              value={t.kind}
              disabled={!canEdit}
              onChange={(e) => set({ kind: e.target.value as Target["kind"] })}
            >
              {Object.entries(KINDS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <Chips
            label="Plaatsen"
            values={t.places}
            options={places.map((p) => p.name)}
            max={6}
            canEdit={canEdit}
            onChange={(v) => set({ places: v })}
          />
          <Chips
            label="Regio's"
            values={t.regions}
            options={regions}
            max={3}
            canEdit={canEdit}
            onChange={(v) => set({ regions: v })}
          />
          {save.error && <p className="text-xs text-red-700">{String(save.error as Error)}</p>}
        </>
      )}
    </div>
  );
}

/** Chosen values as removable chips, plus a list to add one (no free text). */
function Chips({
  label,
  values,
  options,
  max,
  canEdit,
  onChange,
}: {
  label: string;
  values: string[];
  options: string[];
  max: number;
  canEdit: boolean;
  onChange: (v: string[]) => void;
}) {
  return (
    <div>
      <div className="text-xs font-medium">{label}</div>
      <div className="mt-1 flex flex-wrap gap-1.5">
        {values.map((v) => (
          <span key={v} className="inline-flex items-center gap-1 bg-paper px-2 py-0.5 text-xs">
            {v}
            {canEdit && (
              <button
                type="button"
                aria-label={`${v} weghalen`}
                onClick={() => onChange(values.filter((x) => x !== v))}
              >
                ×
              </button>
            )}
          </span>
        ))}
        {canEdit && values.length < max && (
          <select
            className="h-7 border border-input bg-white px-1 text-xs"
            value=""
            onChange={(e) => e.target.value && onChange([...values, e.target.value])}
          >
            <option value="">+ toevoegen</option>
            {options
              .filter((o) => !values.includes(o))
              .map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
          </select>
        )}
      </div>
    </div>
  );
}

function MetaEditor({
  post,
  authors,
  canEdit,
  userId,
  onSaved,
}: {
  post: BlogPostRow;
  authors: BlogAuthor[];
  canEdit: boolean;
  userId: string | undefined;
  onSaved: () => void;
}) {
  const [f, setF] = useState({
    status: post.status,
    topic: post.topic,
    author_id: post.author_id ? String(post.author_id) : "",
    featured: post.featured,
    kind: post.kind ?? "article",
    sort_order: String(post.sort_order ?? 0),
    published_at: toLocalInput(post.published_at),
    region: post.region ?? "",
  });
  const [saved, setSaved] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const save = useMutation({
    mutationFn: async () => {
      if ((f.status === "published" || f.status === "scheduled") && !f.author_id)
        throw new Error(
          "Kies eerst een auteur: elk artikel en elke gids staat op naam van een teamlid.",
        );
      // Publishing without a date publishes now.
      const publishedAt =
        f.published_at ||
        (f.status === "published" || f.status === "scheduled"
          ? new Date().toISOString().slice(0, 16)
          : "");
      const res = await db
        .from("blog_posts")
        .update({
          status: f.status,
          topic: f.topic,
          author_id: f.author_id ? Number(f.author_id) : null,
          featured: f.featured,
          // Only once db/pms/043 has run (the columns are then part of the loaded post).
          ...("kind" in post ? { kind: f.kind, sort_order: Number(f.sort_order) || 0 } : {}),
          published_at: publishedAt ? new Date(publishedAt).toISOString() : null,
          region: f.region || null,
          updated_by: userId,
        })
        .eq("id", post.id);
      if (res.error) throw res.error;
    },
    onSuccess: () => {
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
      onSaved();
    },
  });

  const upload = useMutation({
    mutationFn: async (file: File) => {
      const img = await shrinkImage(file);
      const path = `posts/${post.id}/${Date.now()}.${img.ext}`;
      const up = await db.storage
        .from("blog-images")
        .upload(path, img.blob, { contentType: img.type, upsert: true });
      if (up.error) throw up.error;
      const res = await db
        .from("blog_posts")
        .update({ cover_path: path, cover_url: null, updated_by: userId })
        .eq("id", post.id);
      if (res.error) throw res.error;
    },
    onSuccess: onSaved,
  });

  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate();
  };

  return (
    <aside className="space-y-4">
      <form onSubmit={onSubmit} className="space-y-4 bg-white p-5">
        <h2 className="label text-gold-ink">Publicatie</h2>
        <div className="space-y-1.5">
          <Label htmlFor="b-status">Status</Label>
          <select
            id="b-status"
            value={f.status}
            disabled={!canEdit}
            onChange={(e) => set("status", e.target.value as BlogStatus)}
            className="h-9 w-full border border-input bg-white px-3 text-sm"
          >
            {(Object.keys(BLOG_STATUS) as BlogStatus[]).map((s) => (
              <option key={s} value={s}>
                {BLOG_STATUS[s].label}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="b-date">Publicatiedatum</Label>
          <Input
            id="b-date"
            type="datetime-local"
            value={f.published_at}
            disabled={!canEdit}
            onChange={(e) => set("published_at", e.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            Een datum in de toekomst = gepland: de site toont het artikel pas vanaf dan.
          </p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="b-topic">Onderwerp</Label>
          <select
            id="b-topic"
            value={f.topic}
            disabled={!canEdit}
            onChange={(e) => set("topic", e.target.value as BlogTopic)}
            className="h-9 w-full border border-input bg-white px-3 text-sm"
          >
            {(Object.keys(BLOG_TOPICS) as BlogTopic[]).map((t) => (
              <option key={t} value={t}>
                {BLOG_TOPICS[t]}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="b-author">Auteur</Label>
          <select
            id="b-author"
            value={f.author_id}
            disabled={!canEdit}
            onChange={(e) => set("author_id", e.target.value)}
            className="h-9 w-full border border-input bg-white px-3 text-sm"
          >
            <option value="">Gold Estates redactie</option>
            {authors.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>
        <AutoPlace postId={post.id} canEdit={canEdit} />
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={f.featured}
            disabled={!canEdit}
            onChange={(e) => set("featured", e.target.checked)}
          />
          Uitgelicht op de homepage
        </label>
        {"kind" in post && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="b-kind">Soort</Label>
              <select
                id="b-kind"
                value={f.kind}
                disabled={!canEdit}
                onChange={(e) => set("kind", e.target.value as "article" | "guide")}
                className="h-9 w-full border border-input bg-white px-2 text-sm"
              >
                <option value="article">Artikel (Weetjes &amp; nieuws)</option>
                <option value="guide">Gids (met vragen en antwoorden)</option>
              </select>
            </div>
            {f.kind === "guide" && (
              <div className="space-y-1.5">
                <Label htmlFor="b-sort">Volgorde in Gidsen (laag eerst)</Label>
                <Input
                  id="b-sort"
                  type="number"
                  value={f.sort_order}
                  disabled={!canEdit}
                  onChange={(e) => set("sort_order", e.target.value)}
                />
              </div>
            )}
          </div>
        )}
        {save.error && <SchemaHint error={save.error} />}
        {canEdit && (
          <div className="flex items-center gap-3">
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? "Opslaan…" : "Opslaan"}
            </Button>
            {saved && <span className="text-sm text-gold-ink">Opgeslagen.</span>}
          </div>
        )}
      </form>

      <div className="space-y-3 bg-white p-5">
        <h2 className="label text-gold-ink">Omslagfoto</h2>
        {blogImageUrl(post) ? (
          <img src={blogImageUrl(post)!} alt="" className="aspect-[16/9] w-full object-cover" />
        ) : (
          <p className="text-sm text-muted-foreground">Nog geen foto.</p>
        )}
        {canEdit && (
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => fileInput.current?.click()}
              disabled={upload.isPending}
            >
              <ImagePlus className="size-4" /> {upload.isPending ? "Uploaden…" : "Andere foto"}
            </Button>
            <input
              ref={fileInput}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) upload.mutate(file);
                e.target.value = "";
              }}
            />
          </>
        )}
        {upload.error && <SchemaHint error={upload.error} />}
      </div>

      {post.legacy_urls.length > 0 && (
        <div className="bg-white p-5 text-xs">
          <h2 className="label text-gold-ink">Oude adressen (worden doorgestuurd)</h2>
          <ul className="mt-2 space-y-1 break-all text-muted-foreground">
            {post.legacy_urls.map((u) => (
              <li key={u}>{u.replace("https://gold-estates.com", "")}</li>
            ))}
          </ul>
        </div>
      )}
    </aside>
  );
}

function TextsEditor({
  postId,
  texts,
  canEdit,
  onSaved,
}: {
  postId: number;
  texts: BlogTranslation[];
  canEdit: boolean;
  onSaved: () => void;
}) {
  const [lang, setLang] = useState<Locale>(
    ((texts.find((t) => t.locale === "nl-be") ?? texts[0])?.locale as Locale) ?? "nl-be",
  );
  const [view, setView] = useState<"preview" | "html">("preview");
  const empty = (locale: string): BlogTranslation => ({
    post_id: postId,
    locale,
    title: "",
    slug: "",
    excerpt: "",
    html: "",
    seo_title: "",
    seo_description: "",
    faq: [],
    origin: "manual",
    locked: false,
  });
  const [draft, setDraft] = useState<BlogTranslation>(
    () => texts.find((t) => t.locale === lang) ?? empty(lang),
  );
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    setDraft(texts.find((t) => t.locale === lang) ?? empty(lang));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang, texts]);

  const set = (k: keyof BlogTranslation, v: string) => setDraft((d) => ({ ...d, [k]: v }));
  const exists = texts.some((t) => t.locale === lang);

  const save = useMutation({
    mutationFn: async () => {
      const row = {
        ...draft,
        // Empty questions are not saved.
        faq: (draft.faq ?? [])
          .map((f) => ({ q: f.q.trim(), a: f.a.trim() }))
          .filter((f) => f.q && f.a),
        slug: draft.slug || blogSlug(draft.title),
        origin: "manual" as const,
        locked: true,
      };
      const res = await db
        .from("blog_post_translations")
        .upsert(row, { onConflict: "post_id,locale" });
      if (res.error) throw res.error;
    },
    onSuccess: () => {
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
      onSaved();
    },
  });
  const removeLang = useMutation({
    mutationFn: async () => {
      const res = await db
        .from("blog_post_translations")
        .delete()
        .eq("post_id", postId)
        .eq("locale", lang);
      if (res.error) throw res.error;
    },
    onSuccess: onSaved,
  });

  return (
    <div className="bg-white p-5">
      <div className="flex flex-wrap gap-1">
        {LANGS.map(([code, label]) => {
          const has = texts.some((t) => t.locale === code);
          return (
            <button
              key={code}
              type="button"
              onClick={() => setLang(code)}
              className={`h-8 px-3 text-xs font-semibold ${lang === code ? "bg-ink text-white" : has ? "bg-paper" : "bg-paper text-muted-foreground/60"}`}
              title={has ? undefined : "Nog geen tekst in deze taal"}
            >
              {label}
              {has ? "" : " +"}
            </button>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        {exists
          ? `Bron: ${draft.origin === "import" ? "oude site" : draft.origin === "ai" ? "Claude" : "handmatig"}${draft.locked ? " · vergrendeld (wordt niet overschreven)" : ""}`
          : "Nog geen tekst in deze taal. Vul ze in en sla op."}
      </p>
      <form
        className="mt-4 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <div className="space-y-1.5">
          <Label htmlFor="bt-title">Titel ({draft.title.length} tekens)</Label>
          <Input
            id="bt-title"
            value={draft.title}
            disabled={!canEdit}
            onChange={(e) => set("title", e.target.value)}
          />
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="bt-slug">Adres (slug)</Label>
            <Input
              id="bt-slug"
              value={draft.slug}
              disabled={!canEdit}
              placeholder={blogSlug(draft.title)}
              onChange={(e) => set("slug", blogSlug(e.target.value))}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="bt-seo">SEO-titel ({(draft.seo_title ?? "").length}/60)</Label>
            <Input
              id="bt-seo"
              value={draft.seo_title ?? ""}
              disabled={!canEdit}
              onChange={(e) => set("seo_title", e.target.value)}
            />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="bt-excerpt">Intro (ook voor de overzichtspagina)</Label>
          <textarea
            id="bt-excerpt"
            rows={2}
            value={draft.excerpt ?? ""}
            disabled={!canEdit}
            onChange={(e) => set("excerpt", e.target.value)}
            className="w-full border border-input bg-white px-3 py-2 text-sm"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="bt-meta">
            Meta-omschrijving ({(draft.seo_description ?? "").length}/155)
          </Label>
          <Input
            id="bt-meta"
            value={draft.seo_description ?? ""}
            disabled={!canEdit}
            onChange={(e) => set("seo_description", e.target.value)}
          />
        </div>
        <FaqEditor
          faq={draft.faq ?? []}
          disabled={!canEdit}
          onChange={(faq) => setDraft((d) => ({ ...d, faq }))}
        />
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <Label htmlFor={view === "html" ? "bt-html" : undefined}>Tekst</Label>
            <div className="flex border border-line" role="tablist" aria-label="Weergave">
              {(
                [
                  ["preview", "Zoals op de site"],
                  ["html", "HTML bewerken"],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={view === k}
                  onClick={() => setView(k)}
                  className={`h-8 px-3 text-xs font-semibold ${view === k ? "bg-ink text-white" : "bg-white hover:bg-paper"}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          {view === "preview" ? (
            <div className="border border-line bg-white p-5 md:p-8">
              <h2 className="text-2xl font-light tracking-[-0.02em] md:text-3xl">
                {draft.title || "—"}
              </h2>
              {draft.html ? (
                <div
                  className="ge-prose mt-4 max-w-3xl [&_img]:my-4 [&_img]:h-auto [&_img]:max-w-full"
                  dangerouslySetInnerHTML={{ __html: draft.html }}
                />
              ) : (
                <p className="mt-4 text-sm text-muted-foreground">Nog geen tekst.</p>
              )}
            </div>
          ) : (
            <textarea
              id="bt-html"
              rows={22}
              value={draft.html}
              disabled={!canEdit}
              onChange={(e) => set("html", e.target.value)}
              className="w-full border border-input bg-white px-3 py-2 font-mono text-xs"
            />
          )}
        </div>
        {(save.error || removeLang.error) && <SchemaHint error={save.error ?? removeLang.error} />}
        {canEdit && (
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={save.isPending || !draft.title.trim()}>
              {save.isPending ? "Opslaan…" : "Opslaan en vergrendelen"}
            </Button>
            {draft.locked && (
              <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                <Lock className="size-3.5" /> Vergrendeld: geen automatische overschrijving
              </span>
            )}
            {exists && texts.length > 1 && (
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  window.confirm("De tekst in deze taal verwijderen?") && removeLang.mutate()
                }
              >
                Taal verwijderen
              </Button>
            )}
            {saved && <span className="text-sm text-gold-ink">Opgeslagen.</span>}
          </div>
        )}
      </form>
    </div>
  );
}

/**
 * Questions and answers for this language (guides; shown as "Veelgestelde vragen" and sent to
 * search engines as FAQ data). The answer may contain simple HTML (links, bold).
 */
function FaqEditor({
  faq,
  disabled,
  onChange,
}: {
  faq: Array<{ q: string; a: string }>;
  disabled: boolean;
  onChange: (faq: Array<{ q: string; a: string }>) => void;
}) {
  const update = (i: number, k: "q" | "a", v: string) =>
    onChange(faq.map((f, j) => (j === i ? { ...f, [k]: v } : f)));
  return (
    <fieldset className="space-y-2 border border-line p-3">
      <legend className="px-1 text-sm font-medium">
        Vragen en antwoorden ({faq.length}) — vooral voor gidsen
      </legend>
      {faq.map((f, i) => (
        <div key={i} className="space-y-1.5 border-b border-line pb-3 last:border-0">
          <div className="flex items-center gap-2">
            <Input
              aria-label={`Vraag ${i + 1}`}
              placeholder="Vraag"
              value={f.q}
              disabled={disabled}
              onChange={(e) => update(i, "q", e.target.value)}
            />
            {!disabled && (
              <div className="flex shrink-0 gap-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={i === 0}
                  aria-label="Omhoog"
                  onClick={() => {
                    const next = [...faq];
                    [next[i - 1], next[i]] = [next[i]!, next[i - 1]!];
                    onChange(next);
                  }}
                >
                  ↑
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label="Verwijderen"
                  onClick={() => onChange(faq.filter((_, j) => j !== i))}
                >
                  ✕
                </Button>
              </div>
            )}
          </div>
          <textarea
            aria-label={`Antwoord ${i + 1}`}
            placeholder="Antwoord"
            rows={3}
            value={f.a}
            disabled={disabled}
            onChange={(e) => update(i, "a", e.target.value)}
            className="w-full border border-input bg-white px-3 py-2 text-sm"
          />
        </div>
      ))}
      {!disabled && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onChange([...faq, { q: "", a: "" }])}
        >
          + Vraag toevoegen
        </Button>
      )}
    </fieldset>
  );
}
