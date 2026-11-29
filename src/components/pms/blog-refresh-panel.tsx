import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Eye, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { usePmsAuth } from "@/lib/pms/auth";
import { db, formatDate } from "@/lib/pms/db";

/**
 * PMS → Blog: articles that Claude brought up to date (db/pms/072, GitHub "Blog refresh"), waiting
 * for approval. Per article what changed, the new text to read, and approve or reject. Approve
 * puts the new texts online in every language and gives the article today's date ("Bijgewerkt").
 */
interface Row {
  post_id: number;
  locale: string;
  title: string;
  excerpt: string | null;
  html: string;
  summary: string | null;
  sources: Array<{ title: string; url: string }>;
  created_at: string;
}

export function BlogRefreshPanel() {
  const auth = usePmsAuth();
  const qc = useQueryClient();
  const [view, setView] = useState<Row | null>(null);
  const list = useQuery({
    queryKey: ["pms", "blog-refresh"],
    queryFn: async () => {
      const r = await db
        .from("blog_refresh")
        .select("post_id, locale, title, excerpt, html, summary, sources, created_at")
        .eq("status", "te_keuren")
        .order("created_at", { ascending: true })
        .limit(400);
      if (r.error) {
        // Before 072: no panel.
        if (/blog_refresh/.test(r.error.message)) return [];
        throw r.error;
      }
      return (r.data ?? []) as Row[];
    },
  });
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["pms", "blog-refresh"] });
    void qc.invalidateQueries({ queryKey: ["pms", "blog"] });
  };
  const approve = useMutation({
    mutationFn: async (postId: number) => {
      const r = await db.rpc("approve_blog_refresh" as never, { _post_id: postId } as never);
      if (r.error) throw r.error;
    },
    onSuccess: refresh,
  });
  const reject = useMutation({
    mutationFn: async (postId: number) => {
      const r = await db
        .from("blog_refresh")
        .update({ status: "afgewezen", decided_at: new Date().toISOString() })
        .eq("post_id", postId)
        .eq("status", "te_keuren");
      if (r.error) throw r.error;
    },
    onSuccess: refresh,
  });

  const rows = list.data ?? [];
  // One line per article: the Dutch (or else English) version, with its number of languages.
  const byPost = new Map<number, Row[]>();
  for (const r of rows) byPost.set(r.post_id, [...(byPost.get(r.post_id) ?? []), r]);
  const posts = [...byPost.values()].map(
    (v) =>
      v.find((r) => r.locale === "nl") ??
      v.find((r) => r.locale === "nl-be") ??
      v.find((r) => r.locale === "en") ??
      v[0]!,
  );
  if (!posts.length) return null;

  return (
    <section className="mt-6 border border-gold bg-white" aria-labelledby="refresh-title">
      <div className="border-b border-line px-4 py-3">
        <h2 id="refresh-title" className="text-lg font-medium">
          Bijgewerkte artikels te keuren ({posts.length})
        </h2>
        <p className="mt-1 max-w-3xl text-xs text-muted-foreground">
          Claude heeft deze artikels nagekeken tegen actuele, officiële bronnen en bijgewerkt naar
          vandaag, in alle talen van het artikel. Lees de wijzigingen en keur goed: dan komt de
          nieuwe tekst online en krijgt het artikel de datum van vandaag als "Bijgewerkt".
        </p>
      </div>
      <ul>
        {posts.map((p) => (
          <li
            key={p.post_id}
            className="flex flex-wrap items-start gap-4 border-b border-line px-4 py-3 last:border-0"
          >
            <div className="min-w-0 flex-1">
              <div className="font-medium">{p.title}</div>
              <div className="text-xs text-muted-foreground">
                #{p.post_id} · {byPost.get(p.post_id)!.length} talen · klaar op{" "}
                {formatDate(p.created_at)}
              </div>
              {p.summary && (
                <p className="mt-1 whitespace-pre-line text-sm text-[#4b4e53]">{p.summary}</p>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" onClick={() => setView(p)}>
                <Eye className="size-4" /> Lees
              </Button>
              {auth.isEditor && (
                <>
                  <Button
                    size="sm"
                    disabled={approve.isPending}
                    onClick={() => approve.mutate(p.post_id)}
                  >
                    <Check className="size-4" /> Goedkeuren
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={reject.isPending}
                    onClick={() => reject.mutate(p.post_id)}
                  >
                    <X className="size-4" /> Afwijzen
                  </Button>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
      {(approve.error || reject.error) && (
        <p className="px-4 py-2 text-sm text-[#b3261e]">
          {String((approve.error ?? reject.error) as Error)}
        </p>
      )}
      <Dialog open={!!view} onOpenChange={(o) => !o && setView(null)}>
        <DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{view?.title}</DialogTitle>
          </DialogHeader>
          {view?.summary && (
            <div className="bg-[#f6f5f2] p-3 text-sm">
              <strong>Wat er veranderde</strong>
              <p className="mt-1 whitespace-pre-line">{view.summary}</p>
            </div>
          )}
          {view?.excerpt && <p className="text-sm italic">{view.excerpt}</p>}
          <div
            className="prose prose-sm max-w-none [&_h2]:mt-5 [&_h2]:text-lg [&_img]:my-3 [&_ul]:list-disc [&_ul]:pl-5"
            dangerouslySetInnerHTML={{ __html: view?.html ?? "" }}
          />
        </DialogContent>
      </Dialog>
    </section>
  );
}
