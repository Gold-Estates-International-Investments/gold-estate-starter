/**
 * Our own first comment under a social post (db/pms/110; Bruno, 1 Jan 2027): a question for the
 * reader and, on Facebook and LinkedIn, the link. The planner writes a draft with each post. A
 * comment is placed through HighLevel some time after the post, never in the same minute, and only
 * when pms_settings "social_comments" allows it:
 *   { mode: "uit" }         nothing is placed (also when there is no setting)
 *   { mode: "nakijken" }    only comments approved in PMS → SEO & Content → Social
 *   { mode: "automatisch" } drafts too, except the ones that were skipped
 * A failed comment is never tried again by itself: it may be online after all.
 */
import { cleanPostText } from "./social-text";

type Db = import("@supabase/supabase-js").SupabaseClient;
type Ghl = (path: string, init?: RequestInit) => Promise<unknown>;
export type CommentMode = "uit" | "nakijken" | "automatisch";

// Google Business has no comments. HighLevel can't manage comments on LinkedIn profiles.
export const canComment = (channel: string, voice: string | undefined) =>
  channel !== "google" && !(channel === "linkedin" && voice === "eigenaar");

/** The comment as it may be published, or null: one question at least, no notes, no other link. */
export function cleanComment(channel: string, text: string, link: string): string | null {
  const clean = cleanPostText(channel, text, link);
  return clean && clean.length <= 1000 && clean.replaceAll(link, "").includes("?") ? clean : null;
}

/** Saves the planner's draft; a problem here never stops the post itself. */
export async function saveComment(
  db: Db,
  post: { id: number; channel: string; voice?: string | undefined; link: string; text: string },
  comment: string | undefined,
) {
  if (!comment || !canComment(post.channel, post.voice)) return;
  const clean = cleanComment(post.channel, comment, post.link);
  if (!clean) return;
  // Only the post's shortlink, never the long link (Bruno, 1 Jan 2027).
  const short = post.text.match(/https:\/\/goldestat\.es\/[a-z0-9-]+/)?.[0];
  const r = await db.from("social_comments").insert({
    post_id: post.id,
    text: clean.replaceAll(post.link, short ?? "").trim(),
  });
  if (r.error) console.error("[social comment]", r.error.message);
}

/** 12 to 50 minutes after the post, different for each post. */
export const waitMinutes = (id: number) => 12 + ((id * 17) % 39);

interface Due {
  id: number;
  text: string;
  status: string;
  social_posts: { id: number; channel: string; scheduled_at: string; ghl_post_id: string | null };
}

/** Places the comments that are due. The result holds only numbers: the run's log is public. */
export async function placeComments(db: Db, ghl: Ghl, locationId: string, now = Date.now()) {
  const out = { mode: "uit" as CommentMode, due: 0, placed: 0, waiting: 0, failed: 0 };
  const s = await db
    .from("pms_settings")
    .select("value")
    .eq("key", "social_comments")
    .maybeSingle();
  const mode = (s.data as { value?: { mode?: unknown } } | null)?.value?.mode;
  if (mode !== "nakijken" && mode !== "automatisch") return out;
  out.mode = mode;

  const r = await db
    .from("social_comments")
    .select("id, text, status, social_posts!inner(id, channel, scheduled_at, ghl_post_id)")
    .in("status", mode === "automatisch" ? ["goedgekeurd", "concept"] : ["goedgekeurd"])
    .eq("social_posts.status", "verstuurd")
    // Under an older post a first comment looks odd.
    .gte("social_posts.scheduled_at", new Date(now - 48 * 36e5).toISOString())
    .lte("social_posts.scheduled_at", new Date(now).toISOString());
  if (r.error) throw new Error(r.error.message);
  const due = ((r.data ?? []) as unknown as Due[]).filter(
    (c) =>
      c.social_posts.ghl_post_id &&
      Date.parse(c.social_posts.scheduled_at) + waitMinutes(c.social_posts.id) * 60_000 <= now,
  );
  out.due = due.length;
  if (!due.length) return out;

  // A scheduled post becomes one published post per account; the comment goes under those.
  const list = (await ghl(`/social-media-posting/${locationId}/posts/list`, {
    method: "POST",
    body: JSON.stringify({
      type: "published",
      skip: "0",
      limit: "100",
      fromDate: new Date(now - 72 * 36e5).toISOString(),
      toDate: new Date(now + 36e5).toISOString(),
      includeUsers: "false",
    }),
  })) as {
    results?: { posts?: Array<{ _id: string; parentPostId?: string; platform: string }> };
  };
  const published = list.results?.posts ?? [];
  for (const c of due) {
    const { channel, ghl_post_id } = c.social_posts;
    const posts = published.filter(
      (p) => p.platform === channel && (p.parentPostId === ghl_post_id || p._id === ghl_post_id),
    );
    if (!posts.length) {
      out.waiting++;
      continue;
    }
    // Claimed first: two runs at once never place it twice, and a change in the PMS wins.
    const claim = await db
      .from("social_comments")
      .update({ status: "bezig" })
      .eq("id", c.id)
      .eq("status", c.status)
      .eq("text", c.text)
      .select("id");
    if (claim.error || !claim.data?.length) continue;
    let error: string | null = null;
    for (const p of posts)
      try {
        await ghl(`/social-media-posting/comments/${channel}?locationId=${locationId}`, {
          method: "POST",
          body: JSON.stringify({ parentId: p._id, isParentThread: true, content: c.text }),
        });
      } catch (err) {
        error = String((err as Error)?.message ?? err).slice(0, 300);
      }
    await db
      .from("social_comments")
      .update(
        error
          ? { status: "mislukt", error }
          : { status: "geplaatst", error: null, placed_at: new Date(now).toISOString() },
      )
      .eq("id", c.id);
    if (error) out.failed++;
    else out.placed++;
  }
  return out;
}
