// Shortlinks in the automatic Facebook and LinkedIn posts. Run: npm run test:links
import { test } from "node:test";
import assert from "node:assert/strict";
import { socialCode, withShortLink } from "@/lib/pms/social-links.server";

const LINK =
  "https://gold-estates.com/nl/gidsen/zeker-kopen?utm_source=facebook&utm_medium=social&utm_campaign=sp-fa-g-202701010700";
const post = {
  channel: "facebook",
  kind: "guide",
  title: "Zeker kopen op plan in Spanje: eigendom, vergunningen en bankgarantie",
  text: `Download de gids:\n${LINK}\n\nVolg onze pagina.`,
  link: LINK,
  campaign: "sp-fa-g-202701010700",
};

type Row = Record<string, unknown>;
function fakeDb(taken: string[], failCode?: string) {
  const rows: Row[] = [];
  const db = {
    from: () => ({
      insert: (row: Row) => ({
        select: () => ({
          single: async () => {
            if (failCode) return { data: null, error: { code: failCode, message: "down" } };
            if (taken.includes(row["code"] as string))
              return { data: null, error: { code: "23505", message: "duplicate" } };
            rows.push(row);
            return { data: { id: 7 }, error: null };
          },
        }),
      }),
    }),
  };
  return { db: db as unknown as Parameters<typeof withShortLink>[0], rows };
}

test("codes are short and readable", () => {
  assert.equal(socialCode(post.title, "guide"), "zeker-kopen-plan-spanje");
  assert.equal(
    socialCode("Costa Blanca Zuid en Costa Cálida: van …", "guide"),
    "costa-blanca-zuid-costa-calida",
  );
  assert.equal(socialCode("Een woning op Tenerife: ligging", "guide"), "woning-tenerife");
  assert.equal(socialCode("Projects", "article"), "projects-artikel");
  assert.equal(socialCode("Vier woningen uit ons aanbod", "carousel"), "vier-woningen-aanbod");
  for (const t of ["", "???", "Één", "x".repeat(80), "– – –"])
    assert.match(socialCode(t, "property"), /^[a-z0-9][a-z0-9-]{1,45}$/);
});

test("the post shows the shortlink, the full link with utm stays behind it", async () => {
  const { db, rows } = fakeDb([]);
  const r = await withShortLink(db, post);
  assert.equal(
    r.text,
    "Download de gids:\nhttps://goldestat.es/zeker-kopen-plan-spanje\n\nVolg onze pagina.",
  );
  assert.equal(r.id, 7);
  assert.equal(rows[0]?.["target_url"], LINK);
  assert.equal(rows[0]?.["add_utm"], false);
});

test("an existing code is never overwritten", async () => {
  const { db, rows } = fakeDb(["zeker-kopen-plan-spanje", "zeker-kopen-plan-spanje-2"]);
  const r = await withShortLink(db, post);
  assert.match(r.text, /goldestat\.es\/zeker-kopen-plan-spanje-3\n/);
  assert.equal(rows.length, 1);
});

test("other channels, a text without the link and a database error keep the text", async () => {
  const { db, rows } = fakeDb([]);
  for (const p of [
    { ...post, channel: "instagram" },
    { ...post, channel: "google" },
    { ...post, text: "Geen link in deze tekst." },
  ])
    assert.deepEqual(await withShortLink(db, p), { text: p.text, id: null });
  assert.equal(rows.length, 0);
  const down = await withShortLink(fakeDb([], "08006").db, post);
  assert.deepEqual(down, { text: post.text, id: null });
});
