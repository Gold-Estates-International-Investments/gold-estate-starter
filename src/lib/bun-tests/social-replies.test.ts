// Answers to comments under our posts. Run: npm run test:links
import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchComments, placeReply, unanswered } from "@/lib/pms/social-replies.server";

const NOW = Date.parse("2027-01-10T12:00:00Z");
const at = (days: number) => new Date(NOW - days * 864e5).toISOString();
const msg = (_id: string, who: string | null, days: number, extra = {}) => ({
  _id,
  author: { id: who, name: who === "page" ? "Gold Estates" : who },
  content: `tekst ${_id}`,
  publishedAt: at(days),
  ...extra,
});
const own = { id: "page", name: "Gold Estates" };

test("only what came after our own last word waits for an answer", () => {
  const ids = (x: ReturnType<typeof unanswered>) => x.map((i) => i._id);
  assert.deepEqual(ids(unanswered([msg("a", "an", 3)], own)), ["a"]);
  assert.deepEqual(ids(unanswered([msg("a", "an", 3), msg("b", "page", 2)], own)), []);
  // Our own first comment with an answer under it; HighLevel gives the newest first.
  assert.deepEqual(
    ids(unanswered([msg("a", "page", 3), msg("c", "an", 1), msg("b", "jan", 2)], own)),
    ["b", "c"],
  );
  assert.deepEqual(ids(unanswered([msg("a", "an", 3, { content: " " })], own)), []);
  // Without an id the page's name counts.
  const noId = { ...msg("a", null, 3), author: { id: null, name: "Gold Estates" } };
  assert.deepEqual(unanswered([noId], own), []);
});

test("comments are read per post and thread, old ones are left alone", async () => {
  const tree: Record<string, unknown[]> = {
    "": [
      msg("post", "page", 4, { isPost: true, previewLink: "https://x/post" }),
      msg("oldpost", "page", 200, { isPost: true }),
    ],
    post: [
      msg("first", "page", 3, { replyCount: 1 }),
      msg("done", "jan", 3, { replyCount: 1 }),
      msg("new", "piet", 1),
    ],
    first: [msg("r1", "an", 2)],
    done: [msg("r2", "page", 2)],
  };
  const asked: string[] = [];
  const ghl = async (_: string, init?: RequestInit) => {
    const p = (JSON.parse(String(init?.body)) as { parentId?: string }).parentId ?? "";
    asked.push(p);
    return { results: { comments: tree[p] ?? [] } };
  };
  const rows = await fetchComments(
    ghl,
    "loc",
    [{ platform: "facebook", originId: "1", name: "Gold Estates", role: "bedrijf" }],
    NOW,
  );
  assert.deepEqual(
    rows.map((r) => [r.comment_id, r.thread_id, r.context]),
    [
      ["r1", "first", "Gold Estates: tekst first"],
      ["new", "new", null],
    ],
  );
  assert.ok(!asked.includes("oldpost"));
});

test("an answer is placed once, under the right thread", async () => {
  const row: Record<string, unknown> = {
    id: 1,
    status: "concept",
    channel: "facebook",
    thread_id: "t",
  };
  const db = {
    from: () => {
      let change = {};
      const eq: Record<string, unknown> = {};
      const q = {
        update: (v: object) => ((change = v), q),
        eq: (k: string, v: unknown) => ((eq[k] = v), q),
        select: () => q,
        then: (ok: (v: unknown) => unknown) => {
          const hit = Object.entries(eq).every(([k, v]) => row[k] === v);
          if (hit) Object.assign(row, change);
          return Promise.resolve({ data: hit ? [{ ...row }] : [], error: null }).then(ok);
        },
      };
      return q;
    },
  } as unknown as Parameters<typeof placeReply>[0];
  const sent: unknown[] = [];
  const ghl = async (path: string, init?: RequestInit) => {
    sent.push([path, JSON.parse(String(init?.body))]);
    return {};
  };
  assert.deepEqual(await placeReply(db, ghl, "loc", 1, "Goede vraag!"), { ok: true });
  assert.deepEqual(sent, [
    [
      "/social-media-posting/comments/facebook?locationId=loc",
      { parentId: "t", isParentThread: false, content: "Goede vraag!" },
    ],
  ]);
  assert.equal(row["status"], "geplaatst");
  assert.equal((await placeReply(db, ghl, "loc", 1, "Nog eens")).ok, false);
  assert.equal(sent.length, 1);
});
