import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Check, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePmsAuth } from "@/lib/pms/auth";
import { db, formatDate } from "@/lib/pms/db";

/**
 * PMS → Blog: new articles written by Claude (scripts/pms-import/write-blog.mjs), concepts with
 * a planned date. Read one (opens the editor) or approve: approved articles go online by
 * themselves on their date (status "published" with that date). "Alles goedkeuren" approves the
 * whole list at once, each on its own date.
 */
interface Row {
  id: number;
  published_at: string | null;
  topic: string;
  blog_post_translations: Array<{ locale: string; title: string }>;
}

export function NewArticlesPanel() {
  const auth = usePmsAuth();
  const qc = useQueryClient();
  const list = useQuery({
    queryKey: ["pms", "blog-new-ai"],
    queryFn: async () => {
      const r = await db
        .from("blog_posts")
        .select("id, published_at, topic, blog_post_translations(locale, title)")
        .eq("status", "review")
        .eq("kind", "article")
        .eq("source", "ai")
        .not("published_at", "is", null)
        .order("published_at", { ascending: true })
        .limit(100);
      if (r.error) throw r.error;
      return (r.data ?? []) as Row[];
    },
  });
  const approve = useMutation({
    mutationFn: async (ids: number[]) => {
      const r = await db.from("blog_posts").update({ status: "published" }).in("id", ids);
      if (r.error) throw r.error;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["pms", "blog-new-ai"] });
      void qc.invalidateQueries({ queryKey: ["pms", "blog"] });
    },
  });
  const rows = list.data ?? [];
  if (!rows.length) return null;
  const title = (r: Row) =>
    r.blog_post_translations.find((t) => t.locale === "nl")?.title ??
    r.blog_post_translations[0]?.title ??
    `#${r.id}`;
  const live = (r: Row) => r.published_at && Date.parse(r.published_at) <= Date.now();

  return (
    <section className="mt-6 border border-gold bg-white" aria-labelledby="new-ai-title">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line px-4 py-3">
        <div>
          <h2 id="new-ai-title" className="text-lg font-medium">
            Nieuwe artikels klaar ({rows.length})
          </h2>
          <p className="mt-1 max-w-3xl text-xs text-muted-foreground">
            Geschreven door Claude, met de cijfers nagekeken bij officiële bronnen, in alle talen.
            Lees ze (potlood) en keur goed: elk artikel komt dan vanzelf online op zijn datum.
          </p>
        </div>
        {auth.isEditor && (
          <Button
            size="sm"
            disabled={approve.isPending}
            onClick={() => approve.mutate(rows.map((r) => r.id))}
          >
            <Check className="size-4" /> Alles goedkeuren volgens planning
          </Button>
        )}
      </div>
      <ul>
        {rows.map((r) => (
          <li
            key={r.id}
            className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-2.5 last:border-0"
          >
            <div className="min-w-0 flex-1">
              <div className="font-medium">{title(r)}</div>
              <div className="text-xs text-muted-foreground">
                #{r.id} · {r.blog_post_translations.length} talen ·{" "}
                {live(r)
                  ? "meteen online na goedkeuring"
                  : `gepland op ${formatDate(r.published_at!)}`}
              </div>
            </div>
            <Button size="sm" variant="outline" asChild>
              <Link to="/pms-admin/blog/$postId" params={{ postId: String(r.id) }}>
                <Pencil className="size-4" /> Lees
              </Link>
            </Button>
            {auth.isEditor && (
              <Button size="sm" disabled={approve.isPending} onClick={() => approve.mutate([r.id])}>
                <Check className="size-4" /> Goedkeuren
              </Button>
            )}
          </li>
        ))}
      </ul>
      {approve.error && (
        <p className="px-4 py-2 text-sm text-[#b3261e]">{String(approve.error as Error)}</p>
      )}
    </section>
  );
}
