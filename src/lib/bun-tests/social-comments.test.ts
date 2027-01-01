// Our own first comment under social posts. Run: npm run test:links
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  canComment,
  cleanComment,
  placeComments,
  saveComment,
  waitMinutes,
} from "@/lib/pms/social-comments.server";

const LINK = "https://gold-estates.com/nl/gidsen/x?utm_source=facebook&utm_campaign=sp-fa-g-1";
const NOW = Date.parse("2027-01-05T12:00:00Z");
type Db = Parameters<typeof placeComments>[0];
type Row = Record<string, unknown>;

/** A database with one setting and a list of comments; updates respect their eq-filters. */
function fake(mode: string | null, rows: Row[]) {
  const inserted: Row[] = [];
  const query = (table: string) => {
    let change: Row | null = null;
    const eq: Row = {};
    let statuses: unknown[] | null = null;
    const run = () => {
      const hit = rows.filter(
        (r) =>
          Object.entries(eq).every(([k, v]) => k.includes(".") || r[k] === v) &&
          (!statuses || statuses.includes(r["status"])),
      );
      const data = hit.map((r) => ({ ...r }));
      if (change) for (const r of hit) Object.assign(r, change);
      return { data, error: null };
    };
    const q: Record<string, unknown> = {
      select: () => q,
      update: (v: Row) => ((change = v), q),
      insert: async (v: Row) => (inserted.push(v), { error: null }),
      eq: (k: string, v: unknown) => ((eq[k] = v), q),
      in: (_: string, v: unknown[]) => ((statuses = v), q),
      gte: () => q,
      lte: () => q,
      maybeSingle: async () => ({ data: mode ? { value: { mode } } : null, error: null }),
      then: (ok: (v: unknown) => unknown) => Promise.resolve(run()).then(ok),
    };
    void table;
    return q;
  };
  return { db: { from: query } as unknown as Db, inserted };
}
const comment = (id: number, status: string, minutesAgo = 120): Row => ({
  id,
  text: `Welke streek kies jij? ${id}`,
  status,
  social_posts: {
    id,
    channel: "facebook",
    scheduled_at: new Date(NOW - minutesAgo * 60_000).toISOString(),
    ghl_post_id: `parent-${id}`,
  },
});
function highLevel(ids: number[], fail = false) {
  const placed: Row[] = [];
  const ghl = async (path: string, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as Row;
    if (path.includes("/posts/list"))
      return {
        results: {
          posts: ids.map((i) => ({
            _id: `child-${i}`,
            parentPostId: `parent-${i}`,
            platform: "facebook",
          })),
        },
      };
    if (fail) throw new Error("HighLevel 500");
    placed.push(body);
    return {};
  };
  return { ghl, placed };
}

test("nothing is placed without the setting or when it is off", async () => {
  for (const mode of [null, "uit", "iets"]) {
    const rows = [comment(1, "goedgekeurd")];
    const { ghl, placed } = highLevel([1]);
    const r = await placeComments(fake(mode, rows).db, ghl, "loc", NOW);
    assert.equal(r.mode, "uit");
    assert.equal(placed.length, 0);
    assert.equal(rows[0]?.["status"], "goedgekeurd");
  }
});

test("only approved comments, under the published post, and never twice", async () => {
  const rows = [comment(1, "goedgekeurd"), comment(2, "concept"), comment(3, "overgeslagen")];
  const { db } = fake("nakijken", rows);
  const { ghl, placed } = highLevel([1, 2, 3]);
  const r = await placeComments(db, ghl, "loc", NOW);
  assert.deepEqual(r, { mode: "nakijken", due: 1, placed: 1, waiting: 0, failed: 0 });
  assert.deepEqual(placed, [
    { parentId: "child-1", isParentThread: true, content: "Welke streek kies jij? 1" },
  ]);
  assert.equal(rows[0]?.["status"], "geplaatst");
  assert.equal(rows[1]?.["status"], "concept");
  await placeComments(db, ghl, "loc", NOW);
  assert.equal(placed.length, 1);
});

test("automatic mode also places drafts, not the skipped ones", async () => {
  const rows = [comment(1, "concept"), comment(2, "overgeslagen")];
  const { ghl, placed } = highLevel([1, 2]);
  await placeComments(fake("automatisch", rows).db, ghl, "loc", NOW);
  assert.equal(placed.length, 1);
});

test("not right after the post, and a post that is not online yet waits", async () => {
  const rows = [comment(1, "goedgekeurd", 5), comment(2, "goedgekeurd")];
  const { ghl, placed } = highLevel([1]);
  const r = await placeComments(fake("nakijken", rows).db, ghl, "loc", NOW);
  assert.equal(placed.length, 0);
  assert.equal(r.waiting, 1);
  assert.equal(rows[1]?.["status"], "goedgekeurd");
  for (let i = 1; i < 200; i++) assert.ok(waitMinutes(i) >= 12 && waitMinutes(i) <= 50);
});

test("a failure is kept and not tried again", async () => {
  const rows = [comment(1, "goedgekeurd")];
  const { db } = fake("nakijken", rows);
  const r = await placeComments(db, highLevel([1], true).ghl, "loc", NOW);
  assert.equal(r.failed, 1);
  assert.equal(rows[0]?.["status"], "mislukt");
  const again = highLevel([1]);
  await placeComments(db, again.ghl, "loc", NOW);
  assert.equal(again.placed.length, 0);
});

test("a comment asks something and holds no notes or other links", () => {
  const ok = `Kijk jij eerder naar de Costa Blanca of naar Dubai?\n${LINK}`;
  assert.equal(cleanComment("facebook", ok, LINK), ok);
  assert.equal(cleanComment("instagram", ok, LINK), null);
  assert.equal(
    cleanComment("facebook", `Alles over kopen op plan staat in de gids:\n${LINK}`, LINK),
    null,
  );
  assert.equal(cleanComment("facebook", `${ok}\nhttps://example.com`, LINK), null);
});

test("the draft gets the post's shortlink; no comment where it can't be placed", async () => {
  const { db, inserted } = fake(null, []);
  const post = { id: 9, channel: "facebook", link: LINK, text: "Lees: https://goldestat.es/a-b\n" };
  const text = `Welke streek past bij jouw plannen, en waarom?\n${LINK}`;
  await saveComment(db, post, text);
  assert.deepEqual(inserted, [
    {
      post_id: 9,
      text: "Welke streek past bij jouw plannen, en waarom?\nhttps://goldestat.es/a-b",
    },
  ]);
  // Without a shortlink: the question alone, never the long link.
  await saveComment(db, { ...post, text: "Geen shortlink" }, text);
  assert.equal(inserted.pop()?.["text"], "Welke streek past bij jouw plannen, en waarom?");
  await saveComment(db, { ...post, channel: "google" }, text);
  await saveComment(db, post, undefined);
  assert.equal(inserted.length, 1);
  assert.equal(canComment("linkedin", "eigenaar"), false);
  assert.equal(canComment("linkedin", "bedrijf"), true);
});
