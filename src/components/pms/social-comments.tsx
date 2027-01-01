import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ExternalLink } from "lucide-react";
import { useState } from "react";
import { usePmsAuth } from "@/lib/pms/auth";
import { db } from "@/lib/pms/db";
import { placeSocialReply } from "@/lib/pms/social-replies.functions";

/**
 * PMS → SEO & Content → Social: our own first comment under each post (db/pms/110,
 * src/lib/pms/social-comments.server.ts). The planner writes a draft; here it is changed,
 * approved or skipped, and the whole thing is switched on or off.
 */
interface Comment {
  id: number;
  text: string;
  status: string;
  error: string | null;
  placed_at: string | null;
  social_posts: {
    channel: string;
    voice?: string;
    title: string | null;
    text: string;
    scheduled_at: string;
  };
}
const CHANNEL: Record<string, string> = {
  facebook: "Facebook",
  instagram: "Instagram",
  linkedin: "LinkedIn",
};
const STATUS: Record<string, string> = {
  concept: "Nog na te kijken",
  goedgekeurd: "Goedgekeurd, wordt na de post geplaatst",
  overgeslagen: "Overgeslagen",
  bezig: "Wordt geplaatst",
  geplaatst: "Geplaatst",
  mislukt: "Mislukt: kijk op het kanaal of ze er staat",
};
const MODES = [
  ["uit", "Uit: er wordt niets geplaatst"],
  ["nakijken", "Alleen wat hier is goedgekeurd"],
  ["automatisch", "Automatisch, behalve wat is overgeslagen"],
] as const;
const button = "min-h-11 border border-line px-4 text-sm disabled:opacity-50";

function CommentCard({ c, canEdit }: { c: Comment; canEdit: boolean }) {
  const qc = useQueryClient();
  const [text, setText] = useState(c.text);
  const open = ["concept", "goedgekeurd", "overgeslagen"].includes(c.status);
  const save = useMutation({
    mutationFn: async (status: string) => {
      const r = await db
        .from("social_comments")
        .update({ text: text.trim(), status })
        .eq("id", c.id)
        .select("id");
      if (r.error) throw r.error;
      if (!r.data?.length) throw new Error("Deze reactie wordt al geplaatst.");
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: ["pms", "social-comments"] }),
  });
  const p = c.social_posts;
  const id = `social-comment-${c.id}`;
  return (
    <li className="border border-line p-3">
      <div className="text-xs text-muted-foreground">
        {CHANNEL[p.channel] ?? p.channel}
        {p.voice === "eigenaar" ? " · jouw account" : ""} ·{" "}
        {new Date(p.scheduled_at).toLocaleString("nl-BE", {
          weekday: "short",
          day: "numeric",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
          timeZone: "Europe/Brussels",
        })}{" "}
        · {STATUS[c.status] ?? c.status}
      </div>
      <details className="mt-1 text-sm">
        <summary className="cursor-pointer font-medium">{p.title}</summary>
        <p className="mt-1 whitespace-pre-line text-xs">{p.text}</p>
      </details>
      {open && canEdit ? (
        <>
          <label htmlFor={id} className="sr-only">
            Reactie onder {p.title}
          </label>
          <textarea
            id={id}
            className="mt-2 w-full border border-line bg-white p-2 text-base sm:text-sm"
            rows={4}
            maxLength={1000}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              className={`${button} bg-ink text-white`}
              disabled={save.isPending || text.trim().length < 10}
              onClick={() => save.mutate("goedgekeurd")}
            >
              {c.status === "goedgekeurd" ? "Opslaan" : "Goedkeuren"}
            </button>
            {c.status !== "overgeslagen" && (
              <button
                type="button"
                className={button}
                disabled={save.isPending}
                onClick={() => save.mutate("overgeslagen")}
              >
                Overslaan
              </button>
            )}
          </div>
        </>
      ) : (
        <p className="mt-2 whitespace-pre-line text-sm">{c.text}</p>
      )}
      {(save.error || c.error) && (
        <p className="mt-1 text-xs text-[#b3261e]">
          {save.error ? (save.error as Error).message : c.error}
        </p>
      )}
    </li>
  );
}

interface Reply {
  id: number;
  channel: string;
  voice: string;
  author: string | null;
  comment: string;
  commented_at: string;
  post_text: string | null;
  post_url: string | null;
  context: string | null;
  reply: string | null;
  status: string;
  error: string | null;
}

function ReplyCard({ r, canEdit }: { r: Reply; canEdit: boolean }) {
  const qc = useQueryClient();
  const place = useServerFn(placeSocialReply);
  const [text, setText] = useState(r.reply ?? "");
  const done = () => void qc.invalidateQueries({ queryKey: ["pms", "social-replies"] });
  const send = useMutation({
    mutationFn: async () => {
      const x = await place({ data: { id: r.id, text: text.trim() } });
      if (!x.ok) throw new Error(x.error);
    },
    onSettled: done,
  });
  const skip = useMutation({
    mutationFn: async () => {
      const x = await db.from("social_replies").update({ status: "overgeslagen" }).eq("id", r.id);
      if (x.error) throw x.error;
    },
    onSettled: done,
  });
  const busy = send.isPending || skip.isPending;
  const error = send.error ?? skip.error;
  const id = `social-reply-${r.id}`;
  return (
    <li className="border border-line p-3">
      <div className="text-xs text-muted-foreground">
        {CHANNEL[r.channel] ?? r.channel}
        {r.voice === "eigenaar" ? " · jouw account" : ""} ·{" "}
        {new Date(r.commented_at).toLocaleString("nl-BE", {
          day: "numeric",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
          timeZone: "Europe/Brussels",
        })}
        {r.post_url && (
          <>
            {" · "}
            <a
              href={r.post_url}
              target="_blank"
              rel="noopener"
              className="inline-flex items-center gap-1 underline"
            >
              Post openen <ExternalLink className="size-3" />
            </a>
          </>
        )}
      </div>
      <p className="mt-2 whitespace-pre-line text-sm">
        <strong className="font-medium">{r.author ?? "Onbekend"}:</strong> {r.comment}
      </p>
      <details className="mt-1 text-xs">
        <summary className="cursor-pointer text-muted-foreground">Post en eerdere reacties</summary>
        {r.context && <p className="mt-1 whitespace-pre-line">{r.context}</p>}
        <p className="mt-1 whitespace-pre-line text-muted-foreground">{r.post_text}</p>
      </details>
      {r.status === "mislukt" ? (
        <p className="mt-2 text-sm text-[#b3261e]">
          Plaatsen is mislukt. Kijk op het kanaal of het antwoord er staat. {r.error}
        </p>
      ) : canEdit ? (
        <>
          <label htmlFor={id} className="mt-2 block text-xs text-muted-foreground">
            {r.reply === null ? "Het voorstel volgt nog, zelf typen kan al" : "Ons antwoord"}
          </label>
          <textarea
            id={id}
            className="mt-1 w-full border border-line bg-white p-2 text-base sm:text-sm"
            rows={3}
            maxLength={1000}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              className={`${button} bg-ink text-white`}
              disabled={busy || text.trim().length < 2}
              onClick={() => send.mutate()}
            >
              {send.isPending ? "Bezig…" : "Plaatsen"}
            </button>
            <button type="button" className={button} disabled={busy} onClick={() => skip.mutate()}>
              Overslaan
            </button>
          </div>
        </>
      ) : (
        <p className="mt-2 whitespace-pre-line text-sm">{r.reply}</p>
      )}
      {error && <p className="mt-1 text-xs text-[#b3261e]">{(error as Error).message}</p>}
    </li>
  );
}

/** Comments of other people that wait for an answer. */
export function SocialReplies() {
  const auth = usePmsAuth();
  const list = useQuery({
    queryKey: ["pms", "social-replies"],
    queryFn: async () => {
      const r = await db
        .from("social_replies")
        .select("*")
        .in("status", ["concept", "mislukt"])
        .order("commented_at", { ascending: false })
        .limit(50);
      if (r.error) throw r.error;
      return (r.data ?? []) as Reply[];
    },
  });
  if (list.error) return null;
  const rows = list.data ?? [];
  return (
    <section className="border border-line bg-white p-4">
      <h3 className="font-medium">Reacties van anderen{rows.length ? ` (${rows.length})` : ""}</h3>
      <p className="mt-1 max-w-3xl text-xs text-muted-foreground">
        Elk uur overdag komen nieuwe reacties hier binnen, met een voorstel van Claude. Een antwoord
        gaat pas online als je op Plaatsen drukt. Reacties op je eigen LinkedIn-profiel beantwoord
        je op LinkedIn zelf.
      </p>
      <ul className="mt-3 grid gap-3 lg:grid-cols-2">
        {rows.map((r) => (
          <ReplyCard key={`${r.id}-${r.reply === null}`} r={r} canEdit={auth.isEditor} />
        ))}
      </ul>
      {!list.isLoading && !rows.length && (
        <p className="mt-3 text-sm text-muted-foreground">Alles is beantwoord.</p>
      )}
    </section>
  );
}

export function SocialComments() {
  const auth = usePmsAuth();
  const qc = useQueryClient();
  const mode = useQuery({
    queryKey: ["pms", "social-comments-mode"],
    queryFn: async () => {
      const r = await db
        .from("pms_settings")
        .select("value")
        .eq("key", "social_comments")
        .maybeSingle();
      if (r.error) throw r.error;
      const m = (r.data as { value?: { mode?: string } } | null)?.value?.mode;
      return MODES.some(([k]) => k === m) ? m! : "uit";
    },
  });
  const setMode = useMutation({
    mutationFn: async (m: string) => {
      const r = await db.from("pms_settings").upsert({
        key: "social_comments",
        value: { mode: m },
        updated_at: new Date().toISOString(),
      });
      if (r.error) throw r.error;
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: ["pms", "social-comments-mode"] }),
  });
  const list = useQuery({
    queryKey: ["pms", "social-comments"],
    queryFn: async () => {
      const r = await db
        .from("social_comments")
        .select(
          "id, text, status, error, placed_at, social_posts!inner(channel, voice, title, text, scheduled_at)",
        )
        .gte("social_posts.scheduled_at", new Date(Date.now() - 2 * 864e5).toISOString())
        .limit(100);
      if (r.error) throw r.error;
      return ((r.data ?? []) as unknown as Comment[]).sort((a, b) =>
        a.social_posts.scheduled_at.localeCompare(b.social_posts.scheduled_at),
      );
    },
  });
  // Before db/pms/110 has run there is nothing to show.
  if (list.error) return null;
  const rows = list.data ?? [];
  return (
    <section className="border border-line bg-white p-4">
      <h3 className="font-medium">Eigen reactie onder elke post</h3>
      <p className="mt-1 max-w-3xl text-xs text-muted-foreground">
        Bij elke post schrijft de planning een eerste reactie met een vraag, en op Facebook en
        LinkedIn ook de link. Ze komt pas een tijdje na de post online. Google Business heeft geen
        reacties, en op je eigen LinkedIn-profiel plaats je ze zelf.
      </p>
      <label className="mt-3 block text-sm">
        Plaatsen
        <select
          className="mt-1 block min-h-11 w-full max-w-md border border-line bg-white px-2 text-base sm:text-sm"
          value={mode.data ?? "uit"}
          disabled={!auth.isAdmin || mode.isLoading || setMode.isPending}
          onChange={(e) => setMode.mutate(e.target.value)}
        >
          {MODES.map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {setMode.error && (
        <p className="mt-1 text-xs text-[#b3261e]">{(setMode.error as Error).message}</p>
      )}
      <ul className="mt-3 grid gap-3 lg:grid-cols-2">
        {rows.map((c) => (
          <CommentCard key={`${c.id}-${c.text}`} c={c} canEdit={auth.isEditor} />
        ))}
      </ul>
      {!list.isLoading && !rows.length && (
        <p className="mt-3 text-sm text-muted-foreground">
          Nog geen reacties. De volgende planning schrijft ze mee.
        </p>
      )}
    </section>
  );
}
