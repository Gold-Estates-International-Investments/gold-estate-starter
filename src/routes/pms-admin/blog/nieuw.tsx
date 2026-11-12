import { useMutation } from "@tanstack/react-query";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { usePmsAuth } from "@/lib/pms/auth";
import { BLOG_TOPICS, blogSlug, type BlogTopic } from "@/lib/pms/blog";
import { db } from "@/lib/pms/db";
import { SchemaHint } from "@/lib/pms/schema-hint";

/** New article: starts as a draft in Flemish; the other languages follow on its page. */
export const Route = createFileRoute("/pms-admin/blog/nieuw")({
  component: NewPost,
});

function NewPost() {
  const auth = usePmsAuth();
  const navigate = useNavigate();
  const [title, setTitle] = useState("");
  const [topic, setTopic] = useState<BlogTopic>("buying");

  const create = useMutation({
    mutationFn: async () => {
      const ins = await db
        .from("blog_posts")
        .insert({ status: "draft", topic, source: "manual", created_by: auth.session?.user.id })
        .select("id")
        .single();
      if (ins.error) throw ins.error;
      const id = (ins.data as { id: number }).id;
      const tr = await db.from("blog_post_translations").insert({
        post_id: id,
        locale: "nl-be",
        title: title.trim(),
        slug: `${blogSlug(title)}-${id}`,
        html: "",
        origin: "manual",
        locked: true,
      });
      if (tr.error) throw tr.error;
      return id;
    },
    onSuccess: (id) =>
      void navigate({ to: "/pms-admin/blog/$postId", params: { postId: String(id) } }),
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (title.trim()) create.mutate();
  };

  return (
    <div className="wrap py-8 md:py-12">
      <Link
        to="/pms-admin/blog"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-ink"
      >
        <ArrowLeft className="size-4" /> Blog
      </Link>
      <h1 className="mt-4 text-4xl font-light tracking-[-0.03em] md:text-5xl">Nieuw artikel</h1>
      <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
        Begin met een titel in het Vlaams. Het artikel start als concept; tekst, foto, auteur en de
        andere talen vul je daarna aan.
      </p>
      <form onSubmit={onSubmit} className="mt-6 grid max-w-2xl gap-4 bg-white p-6">
        <div className="space-y-1.5">
          <Label htmlFor="n-title">Titel (Vlaams)</Label>
          <Input
            id="n-title"
            value={title}
            required
            placeholder="Bv. Wat kost een appartement aan de Costa Blanca in 2027?"
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="n-topic">Onderwerp</Label>
          <select
            id="n-topic"
            value={topic}
            onChange={(e) => setTopic(e.target.value as BlogTopic)}
            className="h-9 w-full border border-input bg-white px-3 text-sm"
          >
            {(Object.keys(BLOG_TOPICS) as BlogTopic[]).map((t) => (
              <option key={t} value={t}>
                {BLOG_TOPICS[t]}
              </option>
            ))}
          </select>
        </div>
        {create.error && <SchemaHint error={create.error} />}
        <div>
          <Button type="submit" disabled={create.isPending || !auth.isEditor || !title.trim()}>
            {create.isPending ? "Aanmaken…" : "Concept aanmaken"}
          </Button>
        </div>
      </form>
    </div>
  );
}
