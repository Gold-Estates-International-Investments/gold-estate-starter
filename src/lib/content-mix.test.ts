// Tests for the content mix (Spain vs Dubai) and the blog rhythm. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  blogSlots,
  brusselsDay,
  brusselsTime,
  doubleDays,
  planMarkets,
  seriesSlots,
  shareOf,
  spainPct,
  windowCounts,
  type MixItem,
} from "./content-mix.ts";

const NOW = "2026-12-07T13:00:00Z"; // a Monday
// What was planned on 7 Dec: six Dubai articles from 8 to 15 December (manual series).
const DUBAI_SERIES: MixItem[] = ["08", "09", "10", "11", "12", "15"].map((d) => ({
  at: `2026-12-${d}T08:00:00Z`,
  market: "ae",
}));

test("the setting: whole percentage, default 60", () => {
  assert.equal(spainPct(undefined), 60);
  assert.equal(spainPct({ es: 50 }), 50);
  assert.equal(spainPct({ es: "70" }), 70);
  assert.equal(spainPct({ es: 140 }), 100);
  assert.equal(spainPct({ es: "x" }), 60);
});

test("Brussels times: 09:00 is 08:00 UTC in winter and 07:00 UTC in summer", () => {
  assert.equal(brusselsTime("2026-12-09", "09:00"), "2026-12-09T08:00:00Z");
  assert.equal(brusselsTime("2027-06-09", "09:00"), "2027-06-09T07:00:00Z");
  assert.equal(brusselsDay("2026-12-09T23:30:00Z"), "2026-12-10");
});

test("blog slots: Monday, Wednesday, Friday 09:00, 3 weeks ahead, skipping taken days", () => {
  const taken = DUBAI_SERIES.map((i) => brusselsDay(i.at));
  const slots = blogSlots(NOW, taken);
  assert.deepEqual(
    slots.map((s) => brusselsDay(s)),
    [
      "2026-12-14",
      "2026-12-16",
      "2026-12-18",
      "2026-12-21",
      "2026-12-23",
      "2026-12-25",
      "2026-12-28",
    ],
  );
  assert.ok(slots.every((s) => s.endsWith("T08:00:00Z")));
});

test("a series never puts two articles on one day", () => {
  const taken = ["2026-12-08", "2026-12-10"];
  const s = seriesSlots("2026-12-08", 18, taken);
  assert.equal(s.length, 18);
  assert.deepEqual(doubleDays(s), []);
  assert.ok(!s.some((t) => taken.includes(brusselsDay(t))));
});

test("after the Dubai series the next articles are Spanish until the mix is right", () => {
  const slots = blogSlots(
    NOW,
    DUBAI_SERIES.map((i) => brusselsDay(i.at)),
  );
  const m = planMarkets(DUBAI_SERIES, slots, 60);
  assert.deepEqual(m.slice(0, 4), ["es", "es", "es", "es"]);
});

/** Simulates 12 weeks of the writer (each Monday it fills 3 weeks ahead) and checks every window. */
function simulate(esPct: number, start: MixItem[]) {
  const items = start.slice();
  for (let w = 0; w < 12; w++) {
    const now = new Date(Date.parse(NOW) + w * 7 * 864e5).toISOString();
    const taken = items.map((i) => brusselsDay(i.at));
    const slots = blogSlots(now, taken);
    planMarkets(items, slots, esPct).forEach((market, i) => items.push({ at: slots[i]!, market }));
  }
  return items;
}

for (const pct of [60, 50, 70]) {
  test(`over every 4 weeks the share stays within 10 points of ${pct}% (from week 5)`, () => {
    const items = simulate(pct, DUBAI_SERIES);
    assert.deepEqual(doubleDays(items.map((i) => i.at)), []);
    for (let w = 5; w <= 12; w++) {
      const end = new Date(Date.parse(NOW) + w * 7 * 864e5).toISOString();
      const share = shareOf(windowCounts(items, end))!;
      assert.ok(Math.abs(share - pct) <= 10, `window to ${end.slice(0, 10)}: ${share}% Spain`);
    }
  });
}
