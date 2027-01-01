/**
 * Answers to comments of other people under our posts (db/pms/110; Bruno, 1 Jan 2027: he approves
 * every answer). Every hour the new comments are fetched from HighLevel; social-replies.mjs lets
 * Claude draft an answer to each; PMS → SEO & Content → Social shows them with Plaatsen, a text to
 * change, and Overslaan. Only that button places an answer, in every mode.
 * LinkedIn profiles are not possible: HighLevel can't read or answer comments there.
 */
import type { CommentMode } from "./social-comments.server";

type Db = import("@supabase/supabase-js").SupabaseClient;
type Ghl = (path: string, init?: RequestInit) => Promise<unknown>;

export interface ReplyAccount {
  platform: string;
  originId: string;
  name: string;
  role: string;
}
interface Item {
  _id: string;
  isPost?: boolean;
  author?: { id?: string | null; name?: string | null } | null;
  content?: string | null;
  replyCount?: number;
  previewLink?: string | null;
  publishedAt: string;
}
export interface NewComment {
  comment_id: string;
  thread_id: string;
  channel: string;
  voice: string;
  author: string | null;
  comment: string;
  commented_at: string;
  post_text: string;
  post_url: string | null;
  context: string | null;
}

const DAY = 864e5;

/**
 * The comments in one thread (top comment first, then its answers) that came after our own last
 * word. Our own ones are recognised by the page's id, or by its name when HighLevel gives no id.
 */
export function unanswered(thread: Item[], own: { id: string | null; name: string }): Item[] {
  const ours = (i: Item) =>
    (!!i.author?.id && i.author.id === own.id) || (!!i.author?.name && i.author.name === own.name);
  const sorted = [...thread].sort((a, b) => Date.parse(a.publishedAt) - Date.parse(b.publishedAt));
  const last = sorted.reduce((n, i, k) => (ours(i) ? k : n), -1);
  return sorted.slice(last + 1).filter((i) => (i.content ?? "").trim());
}

/** New comments of the last 30 days that still need an answer. */
export async function fetchComments(
  ghl: Ghl,
  locationId: string,
  accounts: ReplyAccount[],
  now = Date.now(),
): Promise<NewComment[]> {
  const out: NewComment[] = [];
  for (const a of accounts) {
    const list = async (parentId?: string) =>
      (
        (await ghl(`/social-media-posting/comments/${a.platform}/list?locationId=${locationId}`, {
          method: "POST",
          body: JSON.stringify({
            originIds: [a.originId],
            sortBy: "latest",
            limit: 100,
            ...(parentId ? { parentId } : {}),
          }),
        })) as { results?: { comments?: Item[] } }
      ).results?.comments ?? [];
    // Without a parent: our posts that have comments.
    const posts = (await list()).filter(
      (p) => p.isPost && Date.parse(p.publishedAt) > now - 90 * DAY,
    );
    for (const post of posts) {
      const own = { id: post.author?.id ?? null, name: post.author?.name ?? a.name };
      for (const top of (await list(post._id)).filter((c) => !c.isPost)) {
        const thread = [top, ...(top.replyCount ? await list(top._id) : [])];
        for (const c of unanswered(thread, own)) {
          if (Date.parse(c.publishedAt) < now - 30 * DAY) continue;
          const before = thread
            .filter((x) => x._id !== c._id && Date.parse(x.publishedAt) < Date.parse(c.publishedAt))
            .sort((x, y) => Date.parse(x.publishedAt) - Date.parse(y.publishedAt))
            .map((x) => `${x.author?.name ?? "?"}: ${x.content ?? ""}`)
            .join("\n");
          out.push({
            comment_id: c._id,
            thread_id: top._id,
            channel: a.platform,
            voice: a.role,
            author: c.author?.name ?? null,
            comment: (c.content ?? "").trim().slice(0, 3000),
            commented_at: c.publishedAt,
            post_text: (post.content ?? "").slice(0, 3000),
            post_url: post.previewLink ?? null,
            context: before.slice(-2000) || null,
          });
        }
      }
    }
  }
  return out;
}

/** Saves new comments; `drafts`: how many wait for a text. Only numbers: the log is public. */
export async function syncReplies(
  db: Db,
  ghl: Ghl,
  locationId: string,
  accounts: ReplyAccount[],
  mode: CommentMode,
) {
  if (mode === "uit") return { found: 0, drafts: 0 };
  const found = await fetchComments(ghl, locationId, accounts);
  if (found.length) {
    const r = await db
      .from("social_replies")
      .upsert(found, { onConflict: "comment_id", ignoreDuplicates: true });
    if (r.error) throw new Error(r.error.message);
  }
  // Names and texts of other people are not kept longer than needed.
  await db
    .from("social_replies")
    .delete()
    .lt("commented_at", new Date(Date.now() - 180 * DAY).toISOString());
  return { found: found.length, drafts: (await repliesToWrite(db)).length };
}

/** Comments without a drafted answer yet. */
export async function repliesToWrite(db: Db) {
  const r = await db
    .from("social_replies")
    .select("id, channel, voice, author, comment, post_text, context")
    .eq("status", "concept")
    .is("reply", null)
    .order("commented_at", { ascending: true })
    .limit(20);
  if (r.error) throw new Error(r.error.message);
  return r.data ?? [];
}

/** Saves the drafts; a text someone typed in the meantime is never replaced. */
export async function saveReplies(db: Db, rows: Array<{ id: number; reply: string }>) {
  let saved = 0;
  for (const row of rows) {
    const r = await db
      .from("social_replies")
      .update({ reply: row.reply.trim().slice(0, 1000) })
      .eq("id", row.id)
      .eq("status", "concept")
      .is("reply", null)
      .select("id");
    if (r.error) throw new Error(r.error.message);
    saved += r.data?.length ?? 0;
  }
  return saved;
}

/** "Plaatsen" in the PMS: places this answer now, once. */
export async function placeReply(
  db: Db,
  ghl: Ghl,
  locationId: string,
  id: number,
  text: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const claim = await db
    .from("social_replies")
    .update({ status: "bezig", reply: text })
    .eq("id", id)
    .eq("status", "concept")
    .select("channel, thread_id");
  const row = (claim.data ?? [])[0] as { channel: string; thread_id: string } | undefined;
  if (claim.error || !row)
    return { ok: false, error: "Dit antwoord is al geplaatst of overgeslagen." };
  let error: string | null = null;
  try {
    await ghl(`/social-media-posting/comments/${row.channel}?locationId=${locationId}`, {
      method: "POST",
      body: JSON.stringify({ parentId: row.thread_id, isParentThread: false, content: text }),
    });
  } catch (err) {
    error = String((err as Error)?.message ?? err).slice(0, 300);
  }
  await db
    .from("social_replies")
    .update(
      error
        ? { status: "mislukt", error }
        : { status: "geplaatst", error: null, placed_at: new Date().toISOString() },
    )
    .eq("id", id);
  return error ? { ok: false, error } : { ok: true };
}
